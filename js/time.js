export function formatDateTime(ms) {
  const time = new Date(ms).getTime();
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatUpdated(generatedAt, now = Date.now()) {
  const then = new Date(generatedAt).getTime();
  const current = new Date(now).getTime();
  if (!Number.isFinite(then) || !Number.isFinite(current)) return "";

  const minutes = Math.floor(Math.max(0, current - then) / 60_000);
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Updated ${hours} ${hours === 1 ? "hour" : "hours"} ago`;

  return `Updated ${formatDateTime(then)}`;
}
