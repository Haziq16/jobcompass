import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { authDb, db } from "../src/lib/db";
import { inWorkspace } from "../src/lib/workspace-context";
import { parseCatalog } from "../src/lib/catalog-provider";
import { publishCatalogBoard, saveCatalogJob } from "../src/lib/catalog";
import { decideMatch } from "../src/lib/matches";
import { collection, collectionCounts, myJobRows } from "../src/lib/my-jobs";
import { jobWorkspace } from "../src/lib/job-workspace";
import { updateStudioApplication } from "../src/lib/studio-application";
if (
  process.env.JOBCOMPASS_TEST !== "true" ||
  !process.env.DATABASE_URL?.includes("/jobcompass_test")
)
  throw new Error("Test database only");

const board = {
  id: "greenhouse:myjobs",
  platform: "greenhouse" as const,
  token: "myjobs",
  name: "My Jobs Fixture",
};
const ids: string[] = [];
beforeEach(async () => {
  process.env.APP_ACCESS = "local";
  await authDb.$executeRawUnsafe(
    'TRUNCATE TABLE "CatalogBoard", "CatalogJob", "Job", "MatchDecision", "MatchAction" CASCADE',
  );
  await authDb.catalogBoard.create({ data: board });
  await publishCatalogBoard(
    board.id,
    parseCatalog(
      {
        jobs: [1, 2, 3, 4].map((id) => ({
          id,
          title: `Role ${id}`,
          absolute_url: `https://jobs.example/myjobs/${id}`,
          location: { name: "Leeds, UK" },
          content: "A role with a description long enough to keep.",
          updated_at: new Date().toISOString(),
        })),
      },
      board,
    ),
  );
  ids.length = 0;
  for (const job of await authDb.catalogJob.findMany({
    orderBy: { title: "asc" },
  }))
    ids.push(job.id);
});
after(() => db.$disconnect());

const as = <T>(workspace: string, action: () => Promise<T>) =>
  inWorkspace(workspace, action);
async function decide(
  catalogId: string,
  state: "queued" | "saved" | "passed" | "removed",
) {
  return decideMatch({
    requestId: randomUUID(),
    catalogId,
    state,
    reason: null,
    expectedRevision: 0,
  });
}

test("a swipe decision and a shortlist save of the same posting are one row", async () => {
  await as("alice", async () => {
    await saveCatalogJob(ids[0]);
    await decide(ids[0], "saved");
    await decide(ids[1], "saved");
    await decide(ids[2], "queued");
    await decide(ids[3], "passed");
    await db.job.create({
      data: {
        title: "Manual role",
        employer: "Corner Shop",
        relatedFingerprint: "manual",
      },
    });
  });
  const rows = await as("alice", () => myJobRows());
  const merged = rows.find((r) => r.title === "Role 1")!;
  assert.deepEqual(merged.origins, ["Shortlist", "Swipe"]);
  assert.equal(merged.source, "workspace");
  assert.equal(merged.decision?.state, "saved");
  assert.equal(rows.filter((r) => r.title === "Role 1").length, 1);
  assert.deepEqual(
    collection(rows, "saved")
      .map((r) => r.title)
      .sort(),
    ["Role 1", "Role 2"],
  );
  assert.deepEqual(
    collection(rows, "queued").map((r) => r.title),
    ["Role 3"],
  );
  assert.deepEqual(
    collection(rows, "passed").map((r) => r.title),
    ["Role 4"],
  );
  assert.ok(
    rows.some((r) => r.title === "Manual role" && r.origins[0] === "Library"),
  );
  assert.equal(collectionCounts(rows).all, 5);
  // Another account sees none of it.
  assert.deepEqual(await as("bob", () => myJobRows()), []);
});

test("a removed Swipe job leaves every tab but Removed", async () => {
  await as("alice", async () => {
    await decide(ids[0], "removed");
    await decide(ids[1], "queued");
  });
  const rows = await as("alice", () => myJobRows());
  assert.deepEqual(
    collection(rows, "removed").map((r) => r.title),
    ["Role 1"],
  );
  assert.equal(collection(rows, "removed")[0].stage, "Removed");
  assert.deepEqual(
    collection(rows, "all").map((r) => r.title),
    ["Role 2"],
  );
  const counts = collectionCounts(rows);
  assert.equal(counts.removed, 1);
  assert.equal(counts.all, 1);
});

test("notes, tags and application stages survive and group Preparing → Closed", async () => {
  await as("alice", async () => {
    const one = await saveCatalogJob(ids[0]);
    await db.savedJob.update({
      where: { jobId: one.jobId },
      data: { notes: "Ask about the team", tags: ["warm"] },
    });
    const two = await saveCatalogJob(ids[1]);
    const three = await saveCatalogJob(ids[2]);
    await db.application.create({
      data: { jobId: two.jobId, status: "Rejected" },
    });
    await db.application.create({
      data: { jobId: three.jobId, status: "Interview" },
    });
    const four = await saveCatalogJob(ids[3]);
    await db.application.create({
      data: { jobId: four.jobId, status: "Preparing" },
    });
  });
  const rows = await as("alice", () => myJobRows());
  const noted = rows.find((r) => r.title === "Role 1")!;
  assert.equal(noted.notes, "Ask about the team");
  assert.deepEqual(noted.tags, ["warm"]);
  assert.deepEqual(
    collection(rows, "applications").map((r) => r.stage),
    ["Preparing", "Interview", "Closed"],
  );
  assert.deepEqual(
    collection(rows, "applications", "closed").map((r) => r.title),
    ["Role 2"],
  );
  const preparing = rows.find((r) => r.title === "Role 4")!;
  assert.equal(preparing.nextAction.kind, "handoff");
  assert.equal(preparing.nextAction.label, "Open employer form");
  // The old Applied/Interviews/Offers tabs open the matching stage.
  const legacy = await as("alice", () =>
    jobWorkspace(new URLSearchParams("tab=interviews"), false),
  );
  assert.deepEqual(
    legacy.rows.map((r) => r.title),
    ["Role 3"],
  );
  assert.equal(legacy.counts.closed, 1);
  // Search words match title, employer or place on every collection tab.
  const found = await as("alice", () =>
    jobWorkspace(new URLSearchParams("tab=all&q=role+3"), false),
  );
  assert.deepEqual(
    found.rows.map((r) => r.title),
    ["Role 3"],
  );
  const none = await as("alice", () =>
    jobWorkspace(new URLSearchParams("tab=all&q=role+nowhere"), false),
  );
  assert.equal(none.rows.length, 0);
});

test("confirming Applied twice keeps the first time and records one event", async () => {
  await as("alice", () => decide(ids[0], "queued"));
  const first = await as("alice", () =>
    updateStudioApplication("catalog", ids[0], "confirm_submission"),
  );
  const app = await authDb.application.findUniqueOrThrow({
    where: { id: first.application!.id },
  });
  await new Promise((r) => setTimeout(r, 20));
  await as("alice", () =>
    updateStudioApplication("catalog", ids[0], "confirm_submission"),
  );
  const again = await authDb.application.findUniqueOrThrow({
    where: { id: app.id },
  });
  assert.equal(again.status, "Applied");
  assert.equal(again.appliedAt?.valueOf(), app.appliedAt?.valueOf());
  assert.equal(
    await authDb.applicationEvent.count({
      where: { applicationId: app.id, status: "Applied" },
    }),
    1,
  );
  // The queued swipe job now lives under Applications, not To apply.
  const rows = await as("alice", () => myJobRows());
  assert.deepEqual(collection(rows, "queued"), []);
  assert.equal(collection(rows, "applications", "applied").length, 1);
  await assert.rejects(
    as("bob", () =>
      updateStudioApplication("workspace", again.jobId, "confirm_submission"),
    ),
  );
});
