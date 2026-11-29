import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeFilters,
  countLabel,
  dateSignal,
  locationLabel,
  rowSignal,
  sortMeaning,
  timeAgo,
} from "../src/lib/catalog-display";

const now = Date.parse("2026-11-29T12:00:00Z");
const base = {
  publishedAt: null,
  firstSeen: "2026-11-27T12:00:00Z",
  discoveredAfterBaseline: true,
  salaryText: null,
};

test("one count, scoped to what is on screen", () => {
  assert.equal(
    countLabel(67035, 1, 30, true),
    "Showing 1–30 of 67,035 jobs matching your search",
  );
  assert.equal(countLabel(3005, 1, 30, false), "Showing 1–30 of 3,005 jobs");
  assert.equal(
    countLabel(45, 2, 30, true),
    "Showing 31–45 of 45 jobs matching your search",
  );
  assert.equal(
    countLabel(1, 1, 30, true),
    "Showing 1–1 of 1 job matching your search",
  );
  assert.equal(countLabel(0, 1, 30, true), "No jobs match this search");
  assert.equal(countLabel(0, 1, 30, false), "No jobs yet");
  // A stale deep link past the last page still says how many exist.
  assert.equal(countLabel(10, 9, 30, false), "10 jobs");
});

test("missing location and remote scope are stated, never guessed", () => {
  assert.equal(
    locationLabel({ location: null, remote: null }),
    "Location not stated",
  );
  assert.equal(
    locationLabel({ location: "  ", remote: false }),
    "Location not stated",
  );
  assert.equal(
    locationLabel({ location: null, remote: true }),
    "Remote · region not stated",
  );
  assert.equal(
    locationLabel({ location: "Remote", remote: true }),
    "Remote · region not stated",
  );
  assert.equal(
    locationLabel({ location: "EU only", remote: true }),
    "Remote · EU only",
  );
  assert.equal(
    locationLabel({ location: "Leeds, UK", remote: false }),
    "Leeds, UK",
  );
});

test("dates say posted only when the feed supplies one", () => {
  assert.equal(
    dateSignal({ ...base, publishedAt: "2026-11-26T12:00:00Z" }, now),
    "Posted 3 days ago",
  );
  assert.equal(dateSignal(base, now), "Found 2 days ago");
  assert.equal(
    dateSignal({ ...base, discoveredAfterBaseline: false }, now),
    "First indexed 2 days ago",
  );
  assert.equal(timeAgo("2026-11-29T11:48:00Z", now), "12 min ago");
  assert.equal(timeAgo("2026-11-29T11:00:00Z", now), "1 hour ago");
  assert.equal(timeAgo("2026-11-29T12:00:30Z", now), "just now");
});

test("rows carry one useful signal that tells repeated titles apart", () => {
  assert.equal(
    rowSignal({ ...base, salaryText: " £40,000 " }, false, now),
    "£40,000",
  );
  assert.equal(rowSignal(base, false, now), "Found 2 days ago");
  assert.equal(
    rowSignal(
      {
        ...base,
        salaryText: "£40,000",
        recommendation: { reasons: ["Title matches Nurse"] },
      },
      true,
      now,
    ),
    "Title matches Nurse",
  );
  assert.equal(
    rowSignal({ ...base, recommendation: { reasons: [] } }, true, now),
    "Found 2 days ago",
  );
});

test("active filters become removable chips; unknown values are kept readable", () => {
  const chips = activeFilters(
    new URLSearchParams(
      "employer=Example Health&since=7d&freshness=found&platform=lever-eu&remote=true&q=nurse",
    ),
  );
  assert.deepEqual(chips, [
    { key: "employer", label: "Company: Example Health" },
    { key: "since", label: "Last 7 days (found)" },
    { key: "platform", label: "Source: Lever EU" },
    { key: "remote", label: "Remote roles" },
  ]);
  assert.deepEqual(
    activeFilters(new URLSearchParams("since=forever&remote=false")),
    [],
  );
  assert.deepEqual(activeFilters(new URLSearchParams("platform=newboard")), [
    { key: "platform", label: "Source: newboard" },
  ]);
});

test("every sort explains its order", () => {
  for (const sort of ["match", "relevance", "latest", "found", "unknown"])
    assert.match(sortMeaning(sort), /first/);
});
