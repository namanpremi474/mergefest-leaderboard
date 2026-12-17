import { config } from "./config.js";

const mockFiles = {
  full: "mock/snapshot.json",
  empty: "mock/empty.json",
};

export function pickSource(hostname, search) {
  if (config.liveHosts.includes(hostname)) {
    return { mock: false };
  }
  const params = new URLSearchParams(search);
  const name = Object.hasOwn(mockFiles, params.get("mock")) ? params.get("mock") : "full";
  const phase = ["before", "live", "over"].includes(params.get("phase"))
    ? params.get("phase")
    : "live";
  return { mock: true, url: mockFiles[name], phase };
}

export function phaseAt(now) {
  if (now < new Date(config.start).getTime()) return "before";
  if (now <= new Date(config.end).getTime()) return "live";
  return "over";
}

export function isStale(generatedAt, phase, now = Date.now()) {
  if (phase !== "live" || !generatedAt) return false;
  const then = new Date(generatedAt).getTime();
  const current = new Date(now).getTime();
  if (!Number.isFinite(then) || !Number.isFinite(current)) return false;
  return current - then > 30 * 60_000;
}

export async function loadStandings(source, phase) {
  if (source.mock) {
    return fetchJson(source.url);
  }
  // Once the event is over the bot freezes the final standings, and those are the official ones.
  if (phase === "over") {
    try {
      return await fetchJson(config.finalUrl);
    } catch {
      // not written yet; fall back to the live copy
    }
  }
  return fetchJson(config.snapshotUrl);
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (res.status === 503) {
    throw new Error("The leaderboard is warming up. Try again in a minute.");
  }
  if (!res.ok) {
    throw new Error(`Couldn't load the leaderboard (HTTP ${res.status}).`);
  }
  const data = await res.json();
  if (!data || !Array.isArray(data.contributors)) {
    throw new Error("The leaderboard data looks wrong.");
  }
  return data;
}
