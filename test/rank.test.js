import assert from "node:assert/strict";
import test from "node:test";
import { filterByHandle, paginateBoard, rankBoard, splitPodium } from "../js/rank.js";

const person = (handle, year, points, lastPointsAt = null) => ({
  handle,
  year,
  points,
  lastPointsAt,
  solved: { easy: 0, medium: 0, hard: 0 },
});

test("more points ranks higher", () => {
  const rows = rankBoard(
    [person("a", 1, 15, "2026-12-16"), person("b", 2, 60, "2026-12-17")],
    "all",
  );
  assert.deepEqual(
    rows.map((r) => [r.rank, r.handle]),
    [
      [1, "b"],
      [2, "a"],
    ],
  );
});

test("a tie goes to whoever got there first", () => {
  const rows = rankBoard(
    [person("late", 1, 30, "2026-12-20T10:00:00Z"), person("early", 1, 30, "2026-12-18T10:00:00Z")],
    "all",
  );
  assert.deepEqual(
    rows.map((r) => r.handle),
    ["early", "late"],
  );
});

test("people without points are listed last, without a rank", () => {
  const rows = rankBoard(
    [person("zed", 1, 0), person("a", 1, 15, "2026-12-16"), person("bob", 2, 0)],
    "all",
  );
  assert.deepEqual(
    rows.map((r) => [r.rank, r.handle]),
    [
      [1, "a"],
      [null, "bob"],
      [null, "zed"],
    ],
  );
});

test("the 1st-year board ranks 1st years among themselves", () => {
  const rows = rankBoard(
    [person("senior", 2, 90, "2026-12-16"), person("fresher", 1, 30, "2026-12-17")],
    "first",
  );
  assert.deepEqual(
    rows.map((r) => [r.rank, r.handle]),
    [[1, "fresher"]],
  );
});

test("bad numbers in the data count as zero", () => {
  const [row] = rankBoard([{ handle: "a", year: "1", points: "45", solved: { easy: "x" } }], "all");
  assert.equal(row.points, 45);
  assert.deepEqual(row.solved, { easy: 0, medium: 0, hard: 0 });
});

test("search matches part of a handle regardless of case and keeps ranks", () => {
  const ranked = rankBoard(
    [
      person("alice", 2, 90, "2026-12-16"),
      person("bob", 1, 60, "2026-12-17"),
      person("Riya_K", 2, 30, "2026-12-18"),
    ],
    "all",
  );
  assert.deepEqual(
    filterByHandle(ranked, "  riya ").map((r) => [r.rank, r.handle]),
    [[3, "Riya_K"]],
  );
  assert.equal(filterByHandle(ranked, "").length, 3);
  assert.deepEqual(filterByHandle(ranked, "nobody"), []);
});

test("search works on the 1st-year board and keeps unranked people unranked", () => {
  const ranked = rankBoard(
    [
      person("senior", 2, 90, "2026-12-16"),
      person("fresher1", 1, 45, "2026-12-17"),
      person("fresher2", 1, 30, "2026-12-18"),
      person("fresher_zero", 1, 0),
    ],
    "first",
  );
  assert.deepEqual(
    filterByHandle(ranked, "fresher2").map((r) => [r.rank, r.handle]),
    [[2, "fresher2"]],
  );
  assert.deepEqual(
    filterByHandle(ranked, "zero").map((r) => [r.rank, r.handle]),
    [[null, "fresher_zero"]],
  );
});

test("paginates first, middle, and last pages while keeping original ranks", () => {
  const ranked = rankBoard(
    Array.from({ length: 120 }, (_, i) => person(`u${i + 1}`, 1, 1000 - i, "2026-12-16")),
    "all",
  );

  const p1 = paginateBoard(ranked, 1, 50);
  assert.equal(p1.totalPages, 3);
  assert.equal(p1.items.length, 50);
  assert.deepEqual([p1.items[0].rank, p1.items[49].rank], [1, 50]);

  const p2 = paginateBoard(ranked, 2, 50);
  assert.deepEqual([p2.items[0].rank, p2.items[49].rank], [51, 100]);

  const p3 = paginateBoard(ranked, 3, 50);
  assert.equal(p3.items.length, 20);
  assert.deepEqual([p3.items[0].rank, p3.items[19].rank], [101, 120]);
});

test("handles empty board, exact 50 boundary, and 51st person on page 2", () => {
  assert.deepEqual(paginateBoard([], 1, 50), { items: [], page: 1, totalPages: 1, total: 0 });

  const fifty = rankBoard(
    Array.from({ length: 50 }, (_, i) => person(`u${i}`, 1, 100 - i, "2026-12-16")),
    "all",
  );
  assert.equal(paginateBoard(fifty, 1, 50).totalPages, 1);

  const fiftyOne = rankBoard(
    [
      ...Array.from({ length: 50 }, (_, i) => person(`u${i}`, 1, 100 - i, "2026-12-16")),
      person("zero_pts", 1, 0),
    ],
    "all",
  );
  const page2 = paginateBoard(fiftyOne, 2, 50);
  assert.equal(page2.totalPages, 2);
  assert.deepEqual(
    page2.items.map((r) => [r.rank, r.handle]),
    [[null, "zero_pts"]],
  );
});

test("clamps out-of-range, negative, fractional, and non-numeric page values", () => {
  const ranked = rankBoard(
    Array.from({ length: 75 }, (_, i) => person(`u${i}`, 1, 100 - i, "2026-12-16")),
    "all",
  );

  assert.equal(paginateBoard(ranked, 0, 50).page, 1);
  assert.equal(paginateBoard(ranked, -4, 50).page, 1);
  assert.equal(paginateBoard(ranked, 99, 50).page, 2);
  assert.equal(paginateBoard(ranked, 2.9, 50).page, 2);
  assert.equal(paginateBoard(ranked, "abc", 50).page, 1);
});

test("the podium follows the selected board's tie-break at third place", () => {
  const people = [
    person("senior", 2, 90),
    person("first", 1, 60),
    person("late", 1, 30, "2026-12-20"),
    person("early", 1, 30, "2026-12-18"),
  ];
  const winners = (board) =>
    splitPodium(rankBoard(people, board), "over").places.map((c) => c.handle);
  assert.deepEqual(winners("all"), ["senior", "first", "early"]);
  assert.deepEqual(winners("first"), ["first", "early", "late"]);
});

test("the podium only includes ranked contributors", () => {
  const people = [person("a", 1, 0), person("b", 2, 15)];
  const rows = rankBoard(people, "all");
  assert.deepEqual(splitPodium(rows, "over"), { places: [rows[0]], rows: [rows[1]] });
  const first = rankBoard(people, "first");
  assert.deepEqual(splitPodium(first, "over"), { places: [], rows: first });
  assert.deepEqual(splitPodium([], "over"), { places: [], rows: [] });
});

test("only final standings move the top three out of the paginated table", () => {
  const ranked = rankBoard(
    Array.from({ length: 54 }, (_, i) => person(`u${i}`, 1, 100 - i)),
    "all",
  );
  assert.deepEqual(splitPodium(ranked, "live"), { places: [], rows: ranked });
  const { places, rows } = splitPodium(ranked, "over");
  assert.deepEqual(
    places.map((c) => c.rank),
    [1, 2, 3],
  );
  const first = paginateBoard(rows, 1).items;
  const second = paginateBoard(rows, 2).items;
  assert.equal(first[0].rank, 4);
  assert.equal(second[0].rank, 54);
  assert.deepEqual([...places, ...first, ...second], ranked);
});
