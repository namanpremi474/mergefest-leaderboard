import { rankBoard } from "./rank.js";

const ORG_URL = "https://github.com/IMGIITRoorkee";

export function parseProfileRoute(hash) {
  const match = String(hash ?? "").match(/^#\/u\/(.*)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).trim();
  } catch {
    return match[1].trim();
  }
}

export function mergedPrsForHandle(events, handle) {
  const target = String(handle ?? "")
    .trim()
    .toLowerCase();
  if (!target || !Array.isArray(events)) return [];

  // events is already oldest-first (see docs/data.md), so reversing gives newest-first.
  return events
    .filter((e) => e?.type === "merged" && String(e.handle ?? "").toLowerCase() === target)
    .map((e) => {
      const repo = String(e.repo ?? "");
      const pr = Number(e.pr);
      const issue = Number(e.issue);
      const prPath = Number.isFinite(pr) ? String(pr) : encodeURIComponent(String(e.pr ?? ""));
      return {
        repo,
        issue: Number.isFinite(issue) ? issue : null,
        pr: Number.isFinite(pr) ? pr : null,
        tier: String(e.tier ?? ""),
        points: Number(e.points) || 0,
        at: e.at ?? null,
        url: `${ORG_URL}/${encodeURIComponent(repo)}/pull/${prPath}`,
      };
    })
    .reverse();
}

export function findContributorProfile(snapshot, handle) {
  const target = String(handle ?? "")
    .trim()
    .toLowerCase();
  if (!target || !Array.isArray(snapshot?.contributors)) return null;

  const overall = rankBoard(snapshot.contributors, "all");
  const person = overall.find((c) => c.handle.toLowerCase() === target);
  if (!person) return null;

  const firstYearRank =
    person.year === 1
      ? (rankBoard(snapshot.contributors, "first").find((c) => c.handle.toLowerCase() === target)
          ?.rank ?? null)
      : null;

  return {
    ...person,
    overallRank: person.rank,
    firstYearRank,
    prs: mergedPrsForHandle(snapshot.events, person.handle),
  };
}
