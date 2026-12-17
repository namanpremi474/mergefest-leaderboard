import assert from "node:assert/strict";
import test from "node:test";
import { config } from "../js/config.js";
import { isStale, pickSource } from "../js/data.js";

test("local runs and the published copy use mock data", () => {
  assert.deepEqual(pickSource("localhost", ""), {
    mock: true,
    url: "mock/snapshot.json",
    phase: "live",
  });
  assert.deepEqual(pickSource("someone.github.io", "?mock=empty&phase=before"), {
    mock: true,
    url: "mock/empty.json",
    phase: "before",
  });
});

test("unknown mock names fall back to the full mock", () => {
  assert.equal(pickSource("localhost", "?mock=../../secret").url, "mock/snapshot.json");
  assert.equal(pickSource("localhost", "?mock=toString").url, "mock/snapshot.json");
});

test("the live site always loads real data, whatever the URL says", () => {
  config.liveHosts.push("mergefest.test");
  try {
    assert.deepEqual(pickSource("mergefest.test", "?mock=full&phase=over"), { mock: false });
  } finally {
    config.liveHosts.pop();
  }
});

test("both mock files have the same shape as the bot's data", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const file of ["mock/snapshot.json", "mock/empty.json"]) {
    const data = JSON.parse(await readFile(file, "utf8"));
    assert.equal(data.version, 1, file);
    assert.ok(Array.isArray(data.contributors) && data.contributors.length > 0, file);
    for (const c of data.contributors) {
      assert.deepEqual(Object.keys(c).sort(), [
        "handle",
        "lastPointsAt",
        "points",
        "solved",
        "year",
      ]);
    }
  }
});

test("isStale only warns when live and snapshot is more than 30 minutes old", () => {
  const base = Date.parse("2026-12-15T12:00:00.000Z");
  assert.equal(isStale(base, "live", base + 10 * 60_000), false);
  assert.equal(isStale(base, "live", base + 30 * 60_000), false);
  assert.equal(isStale(base, "live", base + 30 * 60_000 + 1), true);
  assert.equal(isStale(base, "before", base + 60 * 60_000), false);
  assert.equal(isStale(base, "over", base + 60 * 60_000), false);
  assert.equal(isStale(null, "live", base), false);
});
