// Same order the bot uses: points, then whoever reached them first, then handle.
function compare(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (a.lastPointsAt !== b.lastPointsAt) {
    if (!a.lastPointsAt) return 1;
    if (!b.lastPointsAt) return -1;
    return a.lastPointsAt < b.lastPointsAt ? -1 : 1;
  }
  return a.handle.toLowerCase().localeCompare(b.handle.toLowerCase());
}

export function rankBoard(contributors, board) {
  const people = contributors
    .map((c) => ({
      handle: String(c.handle),
      year: Number(c.year),
      points: Number(c.points) || 0,
      lastPointsAt: c.lastPointsAt ?? null,
      solved: {
        easy: Number(c.solved?.easy) || 0,
        medium: Number(c.solved?.medium) || 0,
        hard: Number(c.solved?.hard) || 0,
      },
    }))
    .filter((c) => board !== "first" || c.year === 1)
    .sort(compare);

  // Everyone who registered is listed. People still on 0 come last, in handle order, without a
  // rank, so a 0-point tie doesn't look like a placing.
  return people.map((c, i) => ({ ...c, rank: c.points > 0 ? i + 1 : null }));
}

export function filterByHandle(rows, query) {
  const q = String(query ?? "")
    .trim()
    .toLowerCase();
  if (!q) return rows;
  return rows.filter((c) => c.handle.toLowerCase().includes(q));
}

export const PAGE_SIZE = 50;

export function paginateBoard(rows, page = 1, pageSize = PAGE_SIZE) {
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const parsed = Math.floor(Number(page));
  const currentPage = Number.isFinite(parsed) ? Math.min(Math.max(1, parsed), totalPages) : 1;
  const start = (currentPage - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    page: currentPage,
    totalPages,
    total,
  };
}

export function splitPodium(ranked, phase) {
  if (phase !== "over") return { places: [], rows: ranked };
  const places = ranked.slice(0, 3).filter((c) => c.rank !== null);
  return { places, rows: ranked.slice(places.length) };
}
