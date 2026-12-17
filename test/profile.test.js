import assert from "node:assert/strict";
import test from "node:test";
import { findContributorProfile, mergedPrsForHandle, parseProfileRoute } from "../js/profile.js";

const snapshot = {
  contributors: [
    {
      handle: "Senior_A",
      year: 2,
      points: 90,
      solved: { easy: 0, medium: 1, hard: 1 },
      lastPointsAt: "2026-12-20T10:00:00.000Z",
    },
    {
      handle: "Fresher_Late",
      year: 1,
      points: 60,
      solved: { easy: 2, medium: 1, hard: 0 },
      lastPointsAt: "2026-12-21T12:00:00.000Z",
    },
    {
      handle: "Fresher_Early",
      year: 1,
      points: 60,
      solved: { easy: 0, medium: 0, hard: 1 },
      lastPointsAt: "2026-12-19T08:00:00.000Z",
    },
    {
      handle: "Fresher_Zero",
      year: 1,
      points: 0,
      solved: { easy: 0, medium: 0, hard: 0 },
      lastPointsAt: null,
    },
  ],
  events: [
    {
      type: "merged",
      handle: "Fresher_Early",
      points: 60,
      at: "2026-12-19T08:00:00.000Z",
      repo: "demo-map",
      issue: 12,
      pr: 104,
      tier: "hard",
    },
    {
      type: "adjustment",
      handle: "Fresher_Early",
      points: 10,
      at: "2026-12-22T09:00:00.000Z",
    },
    {
      type: "merged",
      handle: "fresher_late",
      points: 15,
      at: "2026-12-18T10:00:00.000Z",
      repo: "demo-game",
      issue: 4,
      pr: 88,
      tier: "easy",
    },
    {
      type: "merged",
      handle: "Fresher_Late",
      points: 15,
      at: "2026-12-20T15:00:00.000Z",
      repo: "demo-map",
      issue: 7,
      pr: 95,
      tier: "easy",
    },
    {
      type: "merged",
      handle: "Fresher_Late",
      points: 30,
      at: "2026-12-21T12:00:00.000Z",
      repo: "demo-calendar",
      issue: 9,
      pr: 112,
      tier: "medium",
    },
  ],
};

test("parseProfileRoute extracts decoded handles from #/u/<handle> and ignores other hashes", () => {
  assert.equal(parseProfileRoute("#/u/riya_k"), "riya_k");
  assert.equal(parseProfileRoute("#/u/Riya%20K"), "Riya K");
  assert.equal(parseProfileRoute("#/u/"), "");
  assert.equal(parseProfileRoute("#/u/%E0%A4%A"), "%E0%A4%A");
  assert.equal(parseProfileRoute(""), null);
  assert.equal(parseProfileRoute("#"), null);
  assert.equal(parseProfileRoute("#/other"), null);
});

test("findContributorProfile ignores case and returns null for unknown or empty handles", () => {
  const profile = findContributorProfile(snapshot, "senior_a");
  assert.ok(profile);
  assert.equal(profile.handle, "Senior_A");
  assert.equal(profile.overallRank, 1);
  assert.equal(profile.firstYearRank, null);

  assert.equal(findContributorProfile(snapshot, "nobody"), null);
  assert.equal(findContributorProfile(snapshot, "   "), null);
  assert.equal(findContributorProfile(null, "senior_a"), null);
});

test("ranks match the overall and 1st-year boards, including ties and zero-point contributors", () => {
  const early = findContributorProfile(snapshot, "fresher_early");
  const late = findContributorProfile(snapshot, "FRESHER_LATE");
  const zero = findContributorProfile(snapshot, "fresher_zero");

  assert.equal(early.overallRank, 2);
  assert.equal(early.firstYearRank, 1);

  assert.equal(late.overallRank, 3);
  assert.equal(late.firstYearRank, 2);

  assert.equal(zero.overallRank, null);
  assert.equal(zero.firstYearRank, null);
  assert.deepEqual(zero.prs, []);
});

test("mergedPrsForHandle filters out adjustments, ignores case, sorts newest first, and builds PR links", () => {
  const earlyPrs = mergedPrsForHandle(snapshot.events, "FRESHER_EARLY");
  assert.equal(earlyPrs.length, 1);
  assert.deepEqual(earlyPrs[0], {
    repo: "demo-map",
    issue: 12,
    pr: 104,
    tier: "hard",
    points: 60,
    at: "2026-12-19T08:00:00.000Z",
    url: "https://github.com/IMGIITRoorkee/demo-map/pull/104",
  });

  const latePrs = mergedPrsForHandle(snapshot.events, "fresher_late");
  assert.deepEqual(
    latePrs.map((p) => [p.pr, p.repo, p.tier, p.points]),
    [
      [112, "demo-calendar", "medium", 30],
      [95, "demo-map", "easy", 15],
      [88, "demo-game", "easy", 15],
    ],
  );

  assert.deepEqual(mergedPrsForHandle(undefined, "fresher_late"), []);
});
