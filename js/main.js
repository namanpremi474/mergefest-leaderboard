import { config } from "./config.js";
import { isStale, loadStandings, phaseAt, pickSource } from "./data.js";
import { findContributorProfile, parseProfileRoute } from "./profile.js";
import { filterByHandle, PAGE_SIZE, paginateBoard, rankBoard, splitPodium } from "./rank.js";
import { formatDateTime, formatUpdated } from "./time.js";
import { sprintTotals } from "./totals.js";

const $ = (id) => document.getElementById(id);
const status = $("status");
const statusAnnouncement = $("statusAnnouncement");
const staleWarning = $("staleWarning");
const countdown = $("countdown");
const clock = $("clock");
const totals = $("totals");
const tabs = $("tabs");
const podium = $("podium");
const searchWrap = $("searchWrap");
const searchInput = $("search");
const tableWrap = $("tableWrap");
const rowsEl = $("rows");
const message = $("message");
const note = $("note");
const pager = $("pager");
const countdownText = $("countdownText");
const profileEl = $("profile");

const source = pickSource(location.hostname, location.search);
let snapshot = null;
let error = "";
let board = "all";
let page = Math.max(1, Math.floor(Number(new URLSearchParams(location.search).get("page"))) || 1);
let lastStatusAnnouncement = "";
let hasRenderedStatus = false;
let boardScrollY = 0;
let wasProfile = parseProfileRoute(location.hash) !== null;
let enteredFromBoard = false;

if (source.mock) {
  $("previewBanner").hidden = false;
}
document.querySelectorAll("[data-home]").forEach((a) => (a.href = config.homeUrl));
const rulesUrl = `${config.homeUrl.replace(/\/?$/, "/")}#rules`;
document.querySelectorAll("[data-rules]").forEach((a) => (a.href = rulesUrl));
function phase() {
  return source.mock ? source.phase : phaseAt(Date.now());
}

function escape(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&" + "#39;" };
  return String(value).replace(/[&<>"']/g, (c) => map[c]);
}

function drawClock() {
  const left = Math.max(0, Math.floor((new Date(config.start).getTime() - Date.now()) / 1000));
  const parts = [
    [Math.floor(left / 86400), "days"],
    [Math.floor(left / 3600) % 24, "hours"],
    [Math.floor(left / 60) % 60, "minutes"],
    [left % 60, "seconds"],
  ];
  clock.innerHTML = parts
    .map(([n, unit]) => `<div><b>${String(n).padStart(2, "0")}</b><span>${unit}</span></div>`)
    .join("");
}

function updateCountdownLabel() {
  const left = Math.max(0, Math.floor((new Date(config.start).getTime() - Date.now()) / 1000));

  const days = Math.floor(left / 86400);
  const hours = Math.floor((left % 86400) / 3600);
  const minutes = Math.floor((left % 3600) / 60);

  const formatUnit = (value, unit) => `${value} ${unit}${value === 1 ? "" : "s"}`;

  const parts = [];

  if (days > 0) parts.push(formatUnit(days, "day"));
  if (days > 0 || hours > 0) parts.push(formatUnit(hours, "hour"));
  if (days > 0 || hours > 0 || minutes > 0) {
    parts.push(formatUnit(minutes, "minute"));
  }

  countdownText.textContent = parts.length
    ? `Starts in ${parts.join(", ")}`
    : "Starts in less than a minute";
}

function showMessage(text) {
  tableWrap.hidden = true;
  message.hidden = false;
  message.textContent = text;
}

// the data has no names, so the first letter of the handle stands in
function initial(handle) {
  return handle.charAt(0).toUpperCase();
}


function contributor(c) {
  const handle = escape(c.handle);
  const profile = `https://github.com/${encodeURIComponent(c.handle)}`;

  // Preserve mock-user initials and real GitHub avatars.
  const profileRoute = `#/u/${encodeURIComponent(c.handle)}`;
  // mock handles aren't real accounts, so no avatars for them
  return source.mock
    ? `<span class="avatar" aria-hidden="true">${escape(initial(c.handle))}</span><a href="${profileRoute}">${handle}</a>`
    : `<img src="${profile}.png?size=64" alt="" loading="lazy"><a href="${profileRoute}">${handle}</a>`;
}

function place(c) {
  const podiumRanks = {
    1: { className: "first", medal: "🥇" },
    2: { className: "second", medal: "🥈" },
    3: { className: "third", medal: "🥉" },
  };

  const achievement = podiumRanks[c.rank];
  const rankDisplay = achievement
    ? `<span class="rank-badge">
        <span class="rank-medal" aria-hidden="true">${achievement.medal}</span>
      </span>`
    : c.rank;

  return `<li class="${achievement ? achievement.className : ""}">
    <div class="who">${contributor(c)}</div>
    <span>${c.points} pts</span>
    <strong>${rankDisplay}</strong>
  </li>`;
}

function row(c) {
  const podiumRanks = {
    1: { className: "first", medal: "🥇" },
    2: { className: "second", medal: "🥈" },
    3: { className: "third", medal: "🥉" },
  };

  const achievement = podiumRanks[c.rank];
  const rankDisplay = achievement
    ? `<span class="rank-badge">
        <span class="rank-medal" aria-hidden="true">${achievement.medal}</span>
      </span>`
    : (c.rank ?? "–");

  return `<tr class="${achievement ? achievement.className : ""}">
    <td class="num rank">${rankDisplay}</td>
    <td><div class="who">${contributor(c)}</div></td>
    <td class="num year">${c.year === 1 ? "1st" : "2nd"}</td>
    <td class="num">${c.solved.easy}</td>
    <td class="num">${c.solved.medium}</td>
    <td class="num">${c.solved.hard}</td>
    <td class="num points">${c.points}</td>
  </tr>`;
}

function attachAvatarFallback(container, handleText, extraClass = "") {
  container.querySelectorAll("img").forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        const fallback = document.createElement("span");
        fallback.className = extraClass ? `avatar ${extraClass}` : "avatar";
        fallback.setAttribute("aria-hidden", "true");
        fallback.textContent = initial(handleText || img.nextElementSibling?.textContent || "");
        img.replaceWith(fallback);
      },
      { once: true },
    );
  });
}

function prRow(pr) {
  const tier = escape(pr.tier);
  const dateText = pr.at ? escape(formatDateTime(pr.at)) : "–";
  const issueText = pr.issue !== null ? `#${pr.issue}` : "–";
  const prText = pr.pr !== null ? `#${pr.pr}` : "PR";
  return `<tr>
    <td class="repo">${escape(pr.repo)}</td>
    <td class="num pr-issue">${issueText}</td>
    <td class="pr-tier"><span class="tier tier-${tier}">${tier}</span></td>
    <td class="num points">+${pr.points}</td>
    <td class="pr-date">${dateText}</td>
    <td class="num pr-link-cell"><a class="pr-link" href="${escape(pr.url)}" target="_blank" rel="noopener noreferrer">${prText} ↗</a></td>
  </tr>`;
}

function renderProfile(handle) {
  const person = findContributorProfile(snapshot, handle);
  const backLink = `<a class="back-link" href="#">← Back to leaderboard</a>`;

  if (!person) {
    document.title = "Not found · MergeFest 2026";
    const label = handle ? `Contributor "${escape(handle)}" not found.` : "Contributor not found.";
    profileEl.innerHTML = `${backLink}<p class="message">${label}</p>`;
    return;
  }

  document.title = `${person.handle} · MergeFest 2026`;
  const escapedHandle = escape(person.handle);
  const githubUrl = `https://github.com/${encodeURIComponent(person.handle)}`;
  const avatar = source.mock
    ? `<span class="avatar avatar-lg" aria-hidden="true">${escape(initial(person.handle))}</span>`
    : `<img class="avatar-lg-img" src="${githubUrl}.png?size=96" alt="" width="56" height="56">`;

  const rankItems = [
    `<div class="stat-item"><dt>Overall rank</dt><dd>${person.overallRank ? `#${person.overallRank}` : "–"}</dd></div>`,
  ];
  if (person.year === 1) {
    rankItems.push(
      `<div class="stat-item"><dt>1st-year rank</dt><dd>${person.firstYearRank ? `#${person.firstYearRank}` : "–"}</dd></div>`,
    );
  }

  const prsHtml = person.prs.length
    ? `<div class="table-wrap">
        <table class="board pr-table">
          <thead>
            <tr>
              <th>Project</th>
              <th class="num">Issue</th>
              <th>Difficulty</th>
              <th class="num">Points</th>
              <th>Date</th>
              <th class="num">PR</th>
            </tr>
          </thead>
          <tbody>${person.prs.map(prRow).join("")}</tbody>
        </table>
      </div>`
    : `<p class="message">No merged pull requests yet.</p>`;

  profileEl.innerHTML = `
    ${backLink}
    <div class="profile-card">
      <div class="profile-identity">
        ${avatar}
        <div>
          <h2 class="profile-handle">${escapedHandle}</h2>
          <p class="profile-meta">${person.year === 1 ? "1st year" : "2nd year"} · <a href="${githubUrl}" target="_blank" rel="noopener noreferrer">GitHub profile ↗</a></p>
        </div>
      </div>
      <dl class="profile-stats" aria-label="Contributor stats">
        ${rankItems.join("")}
        <div class="stat-item"><dt>Total points</dt><dd class="stat-points">${person.points.toLocaleString("en-IN")}</dd></div>
        <div class="stat-item"><dt>Easy</dt><dd>${person.solved.easy}</dd></div>
        <div class="stat-item"><dt>Medium</dt><dd>${person.solved.medium}</dd></div>
        <div class="stat-item"><dt>Hard</dt><dd>${person.solved.hard}</dd></div>
      </dl>
    </div>
    <h3 class="section-title">Merged pull requests (${person.prs.length})</h3>
    ${prsHtml}
  `;
  attachAvatarFallback(profileEl, person.handle, "avatar-lg");
}

function syncPageUrl(nextPage) {
  const url = new URL(location.href);
  if (nextPage <= 1) {
    url.searchParams.delete("page");
  } else {
    url.searchParams.set("page", String(nextPage));
  }
  history.replaceState(null, "", url);
}

function pageButtons(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("…");
    out.push(sorted[i]);
  }
  return out;
}

function renderPager(current, totalPages) {
  const active = document.activeElement;
  const focusedNav = active && pager.contains(active) ? active.dataset.nav : null;
  const focusedPage = active && pager.contains(active) ? active.dataset.page : null;

  if (totalPages <= 1) {
    pager.hidden = true;
    pager.innerHTML = "";
    return;
  }

  pager.hidden = false;

  const nums = pageButtons(current, totalPages)
    .map((p) =>
      p === "…"
        ? `<span class="gap" aria-hidden="true">…</span>`
        : `<button type="button" data-page="${p}"${p === current ? ' aria-current="page"' : ""}>${p}</button>`,
    )
    .join("");

  pager.innerHTML = `
    <button type="button" data-nav="prev" data-page="${current - 1}" aria-label="Previous page"${current === 1 ? " disabled" : ""}>←</button>
    ${nums}
    <button type="button" data-nav="next" data-page="${current + 1}" aria-label="Next page"${current === totalPages ? " disabled" : ""}>→</button>
  `;

  if (focusedNav) {
    const target = pager.querySelector(`button[data-nav="${focusedNav}"]:not(:disabled)`);
    const fallback = pager.querySelector('button[aria-current="page"]');
    (target || fallback)?.focus({ preventScroll: true });
  } else if (focusedPage) {
    const target = pager.querySelector(
      `button[data-page="${focusedPage}"]:not([data-nav]):not(:disabled)`,
    );
    const fallback = pager.querySelector('button[aria-current="page"]');
    (target || fallback)?.focus({ preventScroll: true });
  }
}

function announceStatus(text) {
  if (!text || text === lastStatusAnnouncement) return;

  statusAnnouncement.textContent = text;
  lastStatusAnnouncement = text;
}

function renderStatus(p) {
  const label = p === "over" ? "Final standings." : "Live.";
  const updated = snapshot?.generatedAt ? formatUpdated(snapshot.generatedAt) : "";

  let visibleText = label;

  if (updated) visibleText += ` ${updated}.`;

  if (error) {
    visibleText += " Showing the last copy we loaded.";
  }

  status.textContent = visibleText;

  const announcement = error ? `${label} ${error} Showing the last copy we loaded.` : label;

  if (!hasRenderedStatus) {
    hasRenderedStatus = true;

    if (!lastStatusAnnouncement) {
      lastStatusAnnouncement = announcement;
      return;
    }
  }

  announceStatus(announcement);
}

function render() {
  const p = phase();
  const profileHandle = parseProfileRoute(location.hash);
  const isProfile = profileHandle !== null;

  countdown.hidden = p !== "before";
  totals.hidden = p === "before" || !snapshot || isProfile;
  tabs.hidden = p === "before" || isProfile;
  searchWrap.hidden = p === "before" || isProfile;

  if (p === "before") {
    hasRenderedStatus = true;
    updateCountdownLabel();
    document.title = "Leaderboard · MergeFest 2026";
    status.textContent = "Goes live when the sprint starts on 15 December.";
    staleWarning.hidden = true;
    podium.hidden = true;
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    profileEl.hidden = true;
    return;
  }
  if (!snapshot) {
    document.title = "Leaderboard · MergeFest 2026";
    podium.hidden = true;
    pager.hidden = true;
    searchWrap.hidden = true;
    profileEl.hidden = true;
    status.textContent = error || "Loading the latest standings…";
    if (error) announceStatus(error);
    staleWarning.hidden = true;
    showMessage(error ? "Couldn't load the standings." : "Loading…");
    return;
  }

  renderStatus(p);
  staleWarning.hidden = !isStale(snapshot.generatedAt, p);

  if (snapshot.tiers?.easy && snapshot.tiers?.medium && snapshot.tiers?.hard) {
    const { easy, medium, hard } = snapshot.tiers;
    note.innerHTML = `Easy ${escape(easy.points)}, medium ${escape(medium.points)}, hard ${escape(hard.points)} points · ties go to whoever got there first · <a href="${escape(rulesUrl)}">Full rules</a>`;
  }

  if (isProfile) {
    podium.hidden = true;
    tableWrap.hidden = true;
    pager.hidden = true;
    message.hidden = true;
    profileEl.hidden = false;
    renderProfile(profileHandle);
    return;
  }

  document.title = "Leaderboard · MergeFest 2026";
  profileEl.hidden = true;
  const stats = sprintTotals(snapshot);

  totals.querySelectorAll("[data-total]").forEach((el) => {
    el.textContent = stats[el.dataset.total].toLocaleString("en-IN");
  });

  const ranked = rankBoard(snapshot.contributors, board);
  const { places, rows } = splitPodium(ranked, p);
  podium.hidden = !places.length;
  renderContributors(podium, places.map(place).join(""));

  if (!ranked.length) {
    pager.hidden = true;
    searchWrap.hidden = true;
    showMessage("No one on this board yet.");
    return;
  }

  const query = searchInput.value.trim();
  searchWrap.hidden = !rows.length;
  const filtered = filterByHandle(rows, query);
  if (rows.length && !filtered.length) {
    pager.hidden = true;
    showMessage(
      filterByHandle(places, query).length
        ? "Matches are shown on the podium."
        : `No contributors matching "${query}".`,
    );
    return;
  }

  const sliced = paginateBoard(filtered, page, PAGE_SIZE);
  if (sliced.page !== page) {
    page = sliced.page;
    syncPageUrl(page);
  }

  message.hidden = true;
  tableWrap.hidden = !rows.length;
  renderContributors(rowsEl, sliced.items.map(row).join(""));
  renderPager(sliced.page, sliced.totalPages);
}

function renderContributors(container, html) {
  container.innerHTML = html;
  attachAvatarFallback(container);
}

async function refresh() {
  if (phase() === "before") return render();
  try {
    snapshot = await loadStandings(source, phase());
    error = "";
  } catch (e) {
    error =
      e instanceof TypeError ? "Couldn't reach the leaderboard. Check your connection." : e.message;
  }
  render();
}

const tabButtons = [...tabs.querySelectorAll("button")];

function selectTab(button) {
  board = button.dataset.board;
  page = 1;
  syncPageUrl(1);
  tabButtons.forEach((b) => {
    const selected = b === button;
    b.setAttribute("aria-selected", String(selected));
    b.tabIndex = selected ? 0 : -1;
  });
  tableWrap.setAttribute("aria-labelledby", button.id);
  render();
}

tabButtons.forEach((button) => {
  button.addEventListener("click", () => selectTab(button));
});

tabs.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const i = tabButtons.indexOf(document.activeElement);
  if (i === -1) return;
  const last = tabButtons.length - 1;
  const moves = {
    ArrowRight: i === last ? 0 : i + 1,
    ArrowLeft: i === 0 ? last : i - 1,
    Home: 0,
    End: last,
  };
  if (!Object.hasOwn(moves, e.key)) return;
  e.preventDefault();
  const next = tabButtons[moves[e.key]];
  next.focus();
  selectTab(next);
});

pager.addEventListener("click", (e) => {
  const button = e.target.closest("button[data-page]");
  if (!button || button.disabled) return;
  page = Number(button.dataset.page);
  syncPageUrl(page);
  render();
  const barHeight = document.querySelector(".bar")?.offsetHeight ?? 0;
  const top = tableWrap.getBoundingClientRect().top + window.scrollY - barHeight - 12;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
});

const isMobile = window.matchMedia("(max-width: 600px)");
const syncSearchPlaceholder = () => {
  searchInput.placeholder = isMobile.matches ? "Search by handle" : "Search by handle (press /)";
};
syncSearchPlaceholder();
isMobile.addEventListener("change", syncSearchPlaceholder);

searchInput.addEventListener("input", () => {
  page = 1;
  syncPageUrl(1);
  render();
});

document.addEventListener("keydown", (e) => {
  const active = document.activeElement;
  const isTyping =
    active &&
    (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.tagName === "SELECT" ||
      active.isContentEditable);

  if (e.key === "/" && !isTyping && !searchWrap.hidden) {
    e.preventDefault();
    searchInput.focus();
  } else if (e.key === "Escape" && (active === searchInput || searchInput.value)) {
    searchInput.value = "";
    page = 1;
    syncPageUrl(1);
    render();
  }
});

let lastPhase = phase();
setInterval(() => {
  if (phase() === "before") drawClock();
  if (phase() !== lastPhase) {
    lastPhase = phase();
    refresh();
  }
}, 1000);

setInterval(() => {
  if (snapshot) staleWarning.hidden = !isStale(snapshot.generatedAt, phase());
  if (snapshot && phase() !== "before") renderStatus(phase());
  if (phase() === "before") {
    updateCountdownLabel();
  }
}, 60_000);

setInterval(() => {
  if (phase() === "live" && !source.mock) refresh();
}, config.refreshMs);

document.addEventListener("click", (e) => {
  if (e.target.closest(".back-link")) {
    e.preventDefault();
    if (enteredFromBoard) {
      history.back();
    } else {
      location.hash = "";
    }
    return;
  }
  const link = e.target.closest('a[href^="#/u/"]');
  if (link && !wasProfile) {
    boardScrollY = window.scrollY;
    enteredFromBoard = true;
  }
});

window.addEventListener("hashchange", () => {
  const isProfile = parseProfileRoute(location.hash) !== null;
  if (!wasProfile && isProfile) {
    enteredFromBoard = true;
  }
  render();
  if (wasProfile && !isProfile) {
    enteredFromBoard = false;
    window.scrollTo({ top: boardScrollY });
  } else {
    window.scrollTo({ top: 0 });
  }
  wasProfile = isProfile;
});

drawClock();

if (phase() === "before") {
  updateCountdownLabel();
}

refresh();
