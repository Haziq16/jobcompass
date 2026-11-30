import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeSection,
  catalogQuery,
  discoverView,
  discoverViewHref,
  navigation,
  pageTitle,
  visibleNavigation,
} from "../src/components/workspace/navigation";
import { legacyRedirect } from "../src/lib/legacy-routes";
import { sessionOutcome } from "../src/lib/session-outcome";
import { safeNextPath, signInHref } from "../src/lib/safe-next";
import { AppError } from "../src/lib/contracts";

test("navigation has four main places with distinct labels and icons", () => {
  const main = navigation.filter((entry) => entry.group === "main");
  assert.deepEqual(
    main.map((entry) => entry.label),
    ["Discover", "My Jobs", "Profile", "Settings"],
  );
  assert.equal(
    new Set(navigation.map((entry) => entry.label)).size,
    navigation.length,
  );
  assert.equal(
    new Set(navigation.map((entry) => entry.icon)).size,
    navigation.length,
  );
});

test("tools appear only with the matching feature access", () => {
  const labels = (access: { matches: boolean; ai: boolean }) =>
    visibleNavigation(access).map((entry) => entry.label);
  assert.deepEqual(labels({ matches: false, ai: false }), [
    "Discover",
    "My Jobs",
    "Profile",
    "Settings",
  ]);
  assert.ok(labels({ matches: true, ai: true }).includes("AI Studio"));
  assert.ok(!labels({ matches: true, ai: false }).includes("AI Studio"));
});

test("legacy and nested pages highlight their section", () => {
  const section = (path: string) => activeSection(path)?.label;
  assert.equal(section("/discover"), "Discover");
  for (const path of ["/my-jobs", "/applications/abc", "/prepare", "/apply/x"])
    assert.equal(section(path), "My Jobs", path);
  assert.equal(section("/application-profile"), "Profile");
  assert.equal(section("/settings"), "Settings");
  assert.equal(section("/assistant"), "AI Studio");
  // A prefix match must be a whole path segment.
  assert.equal(section("/jobsearch"), undefined);
});

test("page titles keep the sidebar label and name the sub-page", () => {
  assert.deepEqual(pageTitle("/applications/abc"), {
    section: "My Jobs",
    page: "Applications",
  });
  assert.deepEqual(pageTitle("/my-jobs"), { section: "My Jobs", page: null });
  assert.deepEqual(pageTitle("/application-profile"), {
    section: "Profile",
    page: "Application profile",
  });
});

test("Discover defaults to the list and keeps old view links working", () => {
  const view = (query: string, matches = true) =>
    discoverView(new URLSearchParams(query), matches);
  assert.equal(view(""), "all");
  assert.equal(view("view=list"), "all");
  assert.equal(view("view=for-you"), "for-you");
  assert.equal(view("forYou=true&sort=match"), "for-you");
  assert.equal(view("view=swipe"), "swipe");
  // Accounts without the swipe preview get the list instead of a dead end.
  assert.equal(view("view=swipe", false), "all");
  // Startups is owner-only; others fall back to the list.
  assert.equal(view("view=startups"), "all");
  assert.equal(
    discoverView(new URLSearchParams("view=startups"), true, true),
    "startups",
  );
});

test("switching views keeps the search words and drops view-only state", () => {
  const params = new URLSearchParams(
    "q=nurse&location=Leeds&page=3&remote=true&job=x",
  );
  assert.equal(
    discoverViewHref(params, "all"),
    "/discover?q=nurse&location=Leeds",
  );
  assert.equal(
    discoverViewHref(params, "swipe"),
    "/discover?q=nurse&location=Leeds&view=swipe",
  );
  assert.equal(discoverViewHref(new URLSearchParams(), "all"), "/discover");
});

test("the catalogue query follows the chosen view", () => {
  const params = new URLSearchParams("view=for-you&q=chef&job=abc");
  assert.equal(catalogQuery(params, true), "q=chef&forYou=true&sort=match");
  assert.equal(
    catalogQuery(new URLSearchParams("forYou=true&sort=latest"), false),
    "sort=latest",
  );
  assert.equal(
    catalogQuery(new URLSearchParams("sort=latest"), true),
    "sort=latest&forYou=true",
  );
});

test("legacy redirects keep query parameters", () => {
  assert.equal(
    legacyRedirect("/discover", { view: "list", q: "pilot", tag: ["a", "b"] }, [
      "view",
    ]),
    "/discover?q=pilot&tag=a&tag=b",
  );
  assert.equal(
    legacyRedirect("/discover", { view: "list" }, ["view"]),
    "/discover",
  );
  assert.equal(
    legacyRedirect("/my-jobs", { state: "saved", tab: "x" }, ["state"], {
      tab: "saved",
    }),
    "/my-jobs?tab=saved",
  );
});

test("only a missing session sends people to sign in", () => {
  assert.equal(
    sessionOutcome(new AppError("unauthenticated", 401)),
    "signed_out",
  );
  assert.equal(sessionOutcome(new AppError("forbidden", 403)), "forbidden");
  const outage = Object.assign(new Error("connect"), { code: "P1001" });
  assert.throws(() => sessionOutcome(outage), /connect/);
  assert.throws(() => sessionOutcome(new TypeError("bug")), /bug/);
});

test("sign-in returns only to same-site paths", () => {
  assert.equal(safeNextPath("/my-jobs?tab=saved"), "/my-jobs?tab=saved");
  for (const unsafe of [
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "/sign-in?next=/x",
    "/ok\nbad",
    42,
    undefined,
  ])
    assert.equal(safeNextPath(unsafe), "/discover", String(unsafe));
  assert.equal(
    signInHref("/discover?q=nurse"),
    "/sign-in?next=%2Fdiscover%3Fq%3Dnurse",
  );
  assert.equal(signInHref("//evil.example"), "/sign-in");
});
