// Quest log: reads quest.json and builds the page.
// The data file is the single source of truth. Every stat, level and quest
// bar is *derived* from the list of events, so you only ever add events.

const DATA_URL = "quest.json";
// Narrower ASCII bars on phones so they never run off the page.
const NARROW = window.matchMedia("(max-width: 40rem)").matches;
const BAR_WIDTH = NARROW ? 18 : 30;
const QUEST_BAR_WIDTH = NARROW ? 14 : 20;

// ---------- small helpers ----------

// Build DOM nodes with textContent only, so text from the data file can never
// be run as HTML (this is what protects against XSS, cross-site scripting).
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else node.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function safeUrl(url) {
  try {
    const u = new URL(url);
    return ["https:", "http:", "mailto:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Dates may be "2026", "2026-09" or "2026-12-02": show only the precision we know.
function formatDate(d) {
  const [y, m, day] = String(d).split("-");
  if (day) return `${MONTHS[Number(m) - 1]} ${Number(day)}, ${y}`;
  if (m) return `${MONTHS[Number(m) - 1]} ${y}`;
  return y;
}

function parseDay(d) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day);
}

function daysBetween(a, b) {
  return Math.round((b - a) / 86400000);
}

function asciiBar(fraction, width = BAR_WIDTH) {
  const f = Math.max(0, Math.min(1, fraction));
  const filled = Math.round(f * width);
  return `[${"#".repeat(filled)}${".".repeat(width - filled)}]`;
}

const fmt = (n) => n.toLocaleString("en-CA");

// ---------- XP and levels ----------

function eventXP(ev, rules) {
  switch (ev.type) {
    case "dsa": return rules.dsa[ev.difficulty] ?? 0;
    case "application": return rules.application;
    case "interview": return rules.interview;
    case "offer": return rules.offer;
    case "outreach": return rules.outreach;
    case "gym": return rules.gym;
    case "run": return Math.round((ev.km ?? 0) * rules.run_per_km);
    case "ship":
    case "achievement": return ev.xp ?? 0;
    default: return 0;
  }
}

// Reaching level L takes 50 * L * (L - 1) XP: 0, 100, 300, 600, 1000, 1500...
// Each level costs 100 XP more than the last, so levels slow down over time.
const levelFloor = (L) => 50 * L * (L - 1);

function levelFor(xp) {
  let L = 1;
  while (levelFloor(L + 1) <= xp) L++;
  return { level: L, floor: levelFloor(L), next: levelFloor(L + 1) };
}

// ---------- derived stats ----------

function computeStats(events, seasonStart) {
  const inSeason = (ev) => ev.date.length === 10 && ev.date >= seasonStart;
  const s = {
    dsa: 0, dsa_easy: 0, dsa_medium: 0, dsa_hard: 0,
    applications: 0, applications_summer_2027: 0, interviews: 0, offers: 0,
    outreach: 0, gym: 0, run_km: 0, longest_run_km: 0, shipped: 0,
    ships: new Set(),
  };
  for (const ev of events) {
    if (ev.type === "ship") s.ships.add(ev.id);
    if (!inSeason(ev)) continue;
    switch (ev.type) {
      case "dsa": s.dsa++; s[`dsa_${ev.difficulty}`]++; break;
      case "application":
        s.applications++;
        if (ev.track === "summer-2027") s.applications_summer_2027++;
        break;
      case "interview": s.interviews++; break;
      case "offer": s.offers++; break;
      case "outreach": s.outreach++; break;
      case "gym": s.gym++; break;
      case "run":
        s.run_km += ev.km ?? 0;
        s.longest_run_km = Math.max(s.longest_run_km, ev.km ?? 0);
        break;
      case "ship": s.shipped++; break;
    }
  }
  return s;
}

function metricValue(metric, stats) {
  if (metric.startsWith("ship:")) return stats.ships.has(metric.slice(5)) ? 1 : 0;
  return stats[metric] ?? 0;
}

function describe(ev) {
  switch (ev.type) {
    case "dsa": return `Solved ${ev.name} (${ev.difficulty})`;
    case "application": return `Applied to ${ev.company}${ev.role ? `, ${ev.role}` : ""}`;
    case "interview": return `Interview with ${ev.company}${ev.round ? `, ${ev.round}` : ""}`;
    case "offer": return `Offer from ${ev.company}`;
    case "outreach": return `Message to ${ev.to}${ev.about ? ` about ${ev.about}` : ""}`;
    case "gym": return `Gym session${ev.workout ? `: ${ev.workout}` : ""}`;
    case "run": return `Ran ${ev.km} km`;
    case "ship":
    case "achievement": return ev.title;
    default: return ev.title ?? ev.type;
  }
}

// ---------- rendering ----------

function renderHeader(data) {
  const { profile } = data;
  document.title = `${profile.name}'s quest log`;
  document.getElementById("name").textContent = `${profile.name}'s quest log`;
  document.getElementById("summary").textContent = profile.summary;
  const links = document.getElementById("links");
  for (const link of profile.links ?? []) {
    const href = safeUrl(link.url);
    if (href) links.append(el("a", { href, rel: "me" }, link.label));
  }
}

function renderLevel(totalXP, season, updated) {
  const { level, floor, next } = levelFor(totalXP);
  document.getElementById("stamp").replaceChildren(
    el("span", {}, el("span", { class: "word" }, "Level"), el("span", { class: "num" }, level)),
  );
  document.getElementById("xp-line").textContent =
    `Level ${level}, ${fmt(totalXP)} XP. ${fmt(next - totalXP)} XP to level ${level + 1}.`;
  document.getElementById("xp-bar").textContent =
    asciiBar((totalXP - floor) / (next - floor));

  const start = parseDay(season.start);
  const end = parseDay(season.end);
  const today = parseDay(updated);
  const day = Math.max(1, daysBetween(start, today) + 1);
  const total = daysBetween(start, end) + 1;
  document.getElementById("season-line").textContent =
    `${season.name}, day ${day} of ${total}. ${season.goal}`;
}

function renderStats(stats) {
  const rows = [
    ["NeetCode problems solved", stats.dsa,
      stats.dsa ? `${stats.dsa_easy} easy, ${stats.dsa_medium} medium, ${stats.dsa_hard} hard` : ""],
    ["Summer 2027 applications sent", stats.applications_summer_2027, ""],
    ["Interviews", stats.interviews, ""],
    ["Outreach messages sent", stats.outreach, ""],
    ["Gym sessions", stats.gym, ""],
    ["Kilometres run", Math.round(stats.run_km * 10) / 10,
      stats.longest_run_km ? `longest ${stats.longest_run_km} km` : ""],
    ["Projects shipped", stats.shipped, ""],
  ];
  document.getElementById("stats").replaceChildren(
    el("tbody", {}, rows.map(([label, value, detail]) =>
      el("tr", {},
        el("td", {}, label),
        el("td", { class: "num" }, value),
        el("td", { class: "detail" }, detail),
      ),
    )),
  );
}

function renderQuests(quests, stats, updated) {
  const today = parseDay(updated);
  const list = document.getElementById("quests");
  list.replaceChildren(...quests.map((q) => {
    const value = metricValue(q.metric, stats);
    const done = value >= q.target;
    const daysLeft = daysBetween(today, parseDay(q.due));
    const progress = q.target === 1
      ? (done ? "Done" : "Not yet")
      : `${fmt(Math.min(value, q.target))} / ${fmt(q.target)}`;
    return el("li", {},
      el("div", { class: "q-title" }, q.title),
      el("div", { class: "q-meta" },
        el("span", { class: "bar" }, `${asciiBar(value / q.target, QUEST_BAR_WIDTH)} ${progress}`),
        done
          ? el("span", { class: "done" }, "Complete")
          : el("span", { class: "due" },
              daysLeft >= 0 ? `due ${formatDate(q.due)}, ${daysLeft} days left` : `was due ${formatDate(q.due)}`),
      ),
    );
  }));
}

function renderLog(events, rules) {
  const sorted = [...events].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  document.getElementById("log").replaceChildren(
    el("tbody", {}, sorted.map((ev) =>
      el("tr", {},
        el("td", { class: "date" }, formatDate(ev.date)),
        el("td", {}, describe(ev)),
        el("td", { class: "xp" }, `+${fmt(eventXP(ev, rules))}`),
      ),
    )),
  );
}

function renderProjects(projects) {
  document.getElementById("projects").replaceChildren(...projects.map((p) => {
    const href = p.url ? safeUrl(p.url) : null;
    return el("article", { class: "project" },
      el("h3", {}, href ? el("a", { href }, p.name) : p.name),
      el("p", { class: "when" },
        p.status === "building" ? el("span", { class: "status-building" }, "Building now") : "Shipped",
        p.when ? `, ${p.when}` : ""),
      el("p", {}, p.summary),
      p.stack?.length ? el("p", { class: "stack" }, `Built with ${p.stack.join(", ")}`) : null,
    );
  }));
}

function renderRules(rules) {
  const rows = [
    ["NeetCode problem", `${rules.dsa.easy} easy, ${rules.dsa.medium} medium, ${rules.dsa.hard} hard`],
    ["Application sent", rules.application],
    ["Interview", rules.interview],
    ["Offer", rules.offer],
    ["Outreach message", rules.outreach],
    ["Gym session", rules.gym],
    ["Running", `${rules.run_per_km} per km`],
    ["Shipped project or past achievement", "set per entry"],
  ];
  document.getElementById("rules").replaceChildren(
    el("tbody", {}, rows.map(([what, xp]) => el("tr", {}, el("td", {}, what), el("td", { class: "num" }, xp)))),
  );
}

// ---------- main ----------

async function main() {
  const sheet = document.querySelector(".sheet");
  try {
    const res = await fetch(DATA_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`${DATA_URL} returned ${res.status}`);
    const data = await res.json();
    const rules = data.xp_rules;
    const totalXP = data.events.reduce((sum, ev) => sum + eventXP(ev, rules), 0);
    const stats = computeStats(data.events, data.season.start);

    renderHeader(data);
    renderLevel(totalXP, data.season, data.updated);
    renderStats(stats);
    renderQuests(data.quests, stats, data.updated);
    renderLog(data.events, rules);
    renderProjects(data.projects);
    renderRules(rules);
    document.getElementById("updated").textContent = `Last updated ${formatDate(data.updated)}.`;
  } catch (err) {
    sheet.prepend(el("p", { class: "error" },
      `Couldn't load ${DATA_URL} (${err.message}). Open this page through a web server, not by double-clicking the file.`));
    console.error(err);
  } finally {
    sheet.removeAttribute("aria-busy");
  }
}

main();
