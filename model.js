// Today's Tasks — shared data model (Windows main process and the Android app).
// Pure functions only: checking/cleaning saved data, repeats, edit stamps, backups and merging.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./parse"));
  else root.TaskModel = factory(root.TaskParse);
})(typeof self !== "undefined" ? self : this, function (TP) {
"use strict";
const APP_NAME = "Today's Tasks";
function randHex(bytes) {
  const a = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}
const newId = (prefix) => prefix + Date.now().toString(36) + randHex(3);

const COLORS = new Set(["orange", "red", "yellow", "green", "teal", "blue", "purple", "pink", "gray"]);

const REMIND_TYPES = new Set(["popup", "sound", "alarm"]);

const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const IMAGE_NAME_RE = /^[a-z0-9]{16,40}\.(png|jpg)$/;

const THUMB_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

const SOUND_NAME_RE = /^[a-f0-9]{24}\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba|mp4|m4v|webm|mov|ogv)$/;

const TONES = new Set(["chime", "gentle", "bell", "beep", "digital"]);

const MAX_TASKS = 5000;

const AT_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

const MAX_REMIND_MIN = 40320; // 4 weeks

const reminderKey = (t, r) => (r.at ? `a:${r.at}` : `m:${r.min}@${t.date}T${t.start}`);

const DEFAULT_STRUCTURE = {
  categories: [{ id: "personal", name: "Personal", color: "orange" }, { id: "shopping", name: "Shopping", color: "green" }, { id: "home", name: "Home", color: "blue" }],
  lists: [
    { id: "inbox", name: "My tasks", categoryId: "personal", color: "orange" },
    { id: "groceries", name: "Groceries", categoryId: "shopping", color: "green" },
    { id: "holiday", name: "Holiday", categoryId: "personal", color: "teal" },
    { id: "diy", name: "DIY", categoryId: "home", color: "blue" },
  ],
};

function sanitizeStructure(st) {
  const cats = [], lists = [], seen = new Set();
  for (const c of Array.isArray(st?.categories) ? st.categories : []) {
    if (!c || !ID_RE.test(c.id || "") || seen.has("c" + c.id) || typeof c.name !== "string" || !c.name.trim()) continue;
    seen.add("c" + c.id);
    cats.push({ id: c.id, name: c.name.trim().slice(0, 40), color: COLORS.has(c.color) ? c.color : "gray" });
    if (cats.length >= 50) break;
  }
  const catIds = new Set(cats.map((c) => c.id));
  for (const l of Array.isArray(st?.lists) ? st.lists : []) {
    if (!l || !ID_RE.test(l.id || "") || seen.has("l" + l.id) || typeof l.name !== "string" || !l.name.trim()) continue;
    seen.add("l" + l.id);
    lists.push({ id: l.id, name: l.name.trim().slice(0, 40), categoryId: catIds.has(l.categoryId) ? l.categoryId : null, color: COLORS.has(l.color) ? l.color : "gray" });
    if (lists.length >= 200) break;
  }
  if (!lists.some((l) => l.id === "inbox")) lists.unshift({ id: "inbox", name: "My tasks", categoryId: cats[0]?.id || null, color: "orange" });
  return { categories: cats, lists };
}

function sanitizeReminders(t, start) {
  let list = Array.isArray(t.reminders) ? t.reminders : [];
  if (!Array.isArray(t.reminders) && Number.isInteger(t.remind)) list = [{ min: t.remind }]; // from version 1.6 and earlier
  const out = [], seen = new Set();
  for (const r of list) {
    if (out.length >= 3 || !r) continue;
    let c = null;
    if (typeof r.at === "string" && AT_RE.test(r.at)) c = { at: r.at };
    else if (start && Number.isInteger(r.min) && r.min >= 0 && r.min <= MAX_REMIND_MIN) c = { min: r.min };
    if (!c) continue;
    const k = c.at ? "a" + c.at : "m" + c.min;
    if (seen.has(k)) continue;
    seen.add(k); out.push(c);
  }
  return out.sort((a, b) => (a.at || "").localeCompare(b.at || "") || (b.min ?? -1) - (a.min ?? -1));
}


function sanitizeRepeat(r) {
  if (!r || typeof r !== "object" || !["day", "weekday", "week", "month", "year"].includes(r.freq)) return null;
  const out = { freq: r.freq, every: Number.isInteger(r.every) && r.every >= 1 && r.every <= 99 ? r.every : 1 };
  if (r.freq === "week" && Array.isArray(r.days)) out.days = [...new Set(r.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if ((r.freq === "month" || r.freq === "year") && Number.isInteger(r.dom) && r.dom >= 1 && r.dom <= 31) out.dom = r.dom;
  if (typeof r.until === "string" && DATE_RE.test(r.until)) out.until = r.until;
  return out;
}

const isoOrNull = (v) => (typeof v === "string" && v.length < 40 && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);

function sanitizeTask(t) {
  if (!t || typeof t.id !== "string" || typeof t.text !== "string") return null;
  const date = typeof t.date === "string" && DATE_RE.test(t.date) ? t.date : null;
  const start = date && typeof t.start === "string" && TIME_RE.test(t.start) ? t.start : null;
  const duration = Number.isInteger(t.duration) && t.duration > 0 && t.duration <= 1440 ? t.duration : null;
  const reminders = sanitizeReminders(t, start);
  const base = { date, start };
  const valid = new Set(reminders.map((r) => reminderKey(base, r)));
  let fired = Array.isArray(t.fired) ? t.fired.filter((k) => typeof k === "string" && valid.has(k)) : [];
  if (!Array.isArray(t.fired) && t.reminded === true && Number.isInteger(t.remind)) fired = [...valid]; // migrate old "reminded" flag
  return {
    id: t.id.slice(0, 40),
    text: t.text.slice(0, 200),
    date,
    done: t.done === true,
    completedAt: t.done === true ? isoOrNull(t.completedAt) : null,
    createdAt: isoOrNull(t.createdAt),
    updatedAt: isoOrNull(t.updatedAt),
    listId: typeof t.listId === "string" && ID_RE.test(t.listId) ? t.listId : "inbox",
    urgent: t.urgent === true,
    repeat: date ? sanitizeRepeat(t.repeat) : null,
    spawned: t.spawned === true,
    remindType: REMIND_TYPES.has(t.remindType) ? t.remindType : "popup",
    snoozedUntil: Number.isFinite(t.snoozedUntil) && t.snoozedUntil > 0 ? t.snoozedUntil : 0,
    notes: typeof t.notes === "string" ? t.notes.slice(0, 8000) : "",
    priority: Number.isInteger(t.priority) && t.priority >= 0 && t.priority <= 3 ? t.priority : 0,
    start,
    duration,
    reminders,
    fired: [...new Set(fired)].slice(0, 10),
    url: cleanUrl(t.url),
    image: typeof t.image === "string" && IMAGE_NAME_RE.test(t.image) && typeof t.thumb === "string" && t.thumb.length < 60000 && THUMB_RE.test(t.thumb) ? t.image : null,
    thumb: null,
  };
}

function sanitizeTaskFull(t) {
  const c = sanitizeTask(t);
  if (c && c.image) c.thumb = t.thumb;
  return c;
}

function cleanUrl(u) {
  if (typeof u !== "string" || !u || u.length > 2000) return "";
  try {
    const x = new URL(u);
    return x.protocol === "https:" || x.protocol === "http:" ? x.href : "";
  } catch { return ""; }
}

const sanitize = (list) => (Array.isArray(list) ? list.map(sanitizeTaskFull).filter(Boolean).slice(-MAX_TASKS) : []);

const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

function sanitizeSettings(s) {
  const out = { hideCompleted: s?.hideCompleted === true, sortBy: s?.sortBy === "time" ? "time" : "priority", mapAll: s?.mapAll !== false };
  out.clocks = Array.isArray(s?.clocks)
    ? s.clocks.filter((c) => c && typeof c.tz === "string" && /^[A-Za-z0-9_+\-/]{1,60}$/.test(c.tz)).slice(0, 40).map((c) => ({ tz: c.tz, label: str(c.label, 60) }))
    : [];
  out.convert = {};
  if (s?.convert && typeof s.convert === "object") {
    for (const [k, v] of Object.entries(s.convert).slice(0, 30)) {
      if (k === "_cat" && typeof v === "string") out.convert._cat = v.slice(0, 20);
      else if (/^[a-z]{2,12}$/.test(k) && Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "string" && x.length <= 10)) out.convert[k] = v;
    }
  }
  out.prompts = sanitizePrompts(s?.prompts);
  const ui = s?.ui || {};
  out.ui = {
    view: str(ui.view, 60) || "today",
    calMode: ["day", "week", "month"].includes(ui.calMode) ? ui.calMode : "month",
    calAll: ui.calAll === true,
    sidebar: ui.sidebar !== false,
    quickList: typeof ui.quickList === "string" && ID_RE.test(ui.quickList) ? ui.quickList : "inbox",
    collapsed: Array.isArray(ui.collapsed) ? [...new Set(ui.collapsed.filter((k) => typeof k === "string" && /^[\w:-]{1,60}$/.test(k)))].slice(0, 200) : [],
  };
  out.dashboard = Array.isArray(s?.dashboard)
    ? s.dashboard.filter((c) => c && ID_RE.test(c.id || "") && ["list", "category", "view"].includes(c.type) && typeof c.ref === "string" && c.ref.length <= 40).slice(0, 24)
      .map((c) => ({ id: c.id, type: c.type, ref: c.ref, max: [3, 5, 8, 12, 20].includes(c.max) ? c.max : 8, showDone: c.showDone === true, compact: c.compact === true, size: c.size === "wide" ? "wide" : "normal" }))
    : null;
  const j = s?.jobs || {};
  const f = j.filters && typeof j.filters === "object" ? j.filters : {};
  const pick = (v, allowed, d) => (allowed.includes(v) ? v : d);
  out.jobs = {
    q: str(j.q, 100), l: str(j.l, 80), remote: j.remote === true,
    sites: Array.isArray(j.sites) ? j.sites.filter((x) => typeof x === "string" && /^[a-z]{2,20}$/.test(x)).slice(0, 40) : undefined,
    known: Array.isArray(j.known) ? j.known.filter((x) => typeof x === "string" && /^[a-z]{2,20}$/.test(x)).slice(0, 60) : undefined,
    translateTitles: j.translateTitles !== false,
    filters: {
      posted: pick(f.posted, ["any", "1", "3", "7", "14", "30"], "any"),
      type: pick(f.type, ["any", "Full-time", "Part-time", "Contract", "Internship"], "any"),
      level: pick(f.level, ["any", "Entry", "Junior", "Mid", "Senior", "Lead"], "any"),
      match: pick(f.match, ["all", "any", "title"], "all"),
      sort: pick(f.sort, ["newest", "best"], "best"),
      salary: f.salary === true,
      exclude: str(f.exclude, 100),
      style: pick(f.style, ["any", "remote", "hybrid", "onsite"], "any"),
      lang: pick(f.lang, ["any", "en", "other"], "any"),
      minPay: Number.isFinite(Number(f.minPay)) && Number(f.minPay) > 0 ? Math.min(Math.round(Number(f.minPay)), 10000000) : 0,
      company: str(f.company, 60),
      hideSaved: f.hideSaved === true,
      off: Array.isArray(f.off) ? f.off.filter((x) => typeof x === "string" && x.length < 30).slice(0, 12) : [],
    },
  };
  return out;
}


function sanitizePrompts(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((p) => p && typeof p.label === "string" && typeof p.text === "string" && p.label.trim() && p.text.trim())
    .slice(0, 300)
    .map((p, i) => ({
      id: typeof p.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(p.id) ? p.id : `my-imp${i}-${randHex(3)}`,
      group: str(p.group, 40).trim() || "My prompts",
      label: str(p.label, 80).trim(),
      text: str(p.text, 8000),
    }));
}


function sanitizeAlarm(a) {
  if (!a || typeof a.id !== "string" || typeof a.time !== "string" || !TIME_RE.test(a.time)) return null;
  const days = Array.isArray(a.days) ? [...new Set(a.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  let sound = { type: "tone", tone: "chime" };
  if (a.sound?.type === "file" && typeof a.sound.file === "string" && SOUND_NAME_RE.test(a.sound.file)) {
    sound = { type: "file", file: a.sound.file, title: str(a.sound.title, 120) || "Your file", kind: a.sound.kind === "video" ? "video" : "audio" };
  } else if (a.sound?.type === "tone" && TONES.has(a.sound.tone)) sound = { type: "tone", tone: a.sound.tone };
  return {
    id: a.id.slice(0, 40),
    time: a.time,
    label: str(a.label, 80),
    days,
    onceDate: !days.length && typeof a.onceDate === "string" && DATE_RE.test(a.onceDate) ? a.onceDate : null,
    enabled: a.enabled === true,
    sound,
    volume: typeof a.volume === "number" && a.volume >= 0.05 && a.volume <= 1 ? a.volume : 0.8,
    snoozeMin: [5, 10, 15, 30].includes(a.snoozeMin) ? a.snoozeMin : 10,
    snoozeUntil: Number.isFinite(a.snoozeUntil) && a.snoozeUntil > 0 ? a.snoozeUntil : 0,
    lastFired: typeof a.lastFired === "string" ? a.lastFired.slice(0, 20) : "",
  };
}

const sanitizeAlarms = (list) => (Array.isArray(list) ? list.map(sanitizeAlarm).filter(Boolean).slice(0, 100) : []);


function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function minutesLabel(m) {
  if (m === 0) return "At start";
  if (m % 10080 === 0) return `${m / 10080} week${m === 10080 ? "" : "s"} before`;
  if (m % 1440 === 0) return `${m / 1440} day${m === 1440 ? "" : "s"} before`;
  if (m >= 60) return `${Math.floor(m / 60)} h${m % 60 ? " " + (m % 60) + " min" : ""} before`;
  return `${m} min before`;
}


function csvCell(v) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheet apps from running it as a formula
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}


/* ---------- repeats: ticking off a repeating task creates its next occurrence ---------- */
// Adds the next occurrence of every completed repeating task to `tasks` (in place). Returns true if any were added.
function spawnRepeats(tasks, today = todayKey()) {
  const born = [];
  for (const t of tasks) {
    if (!t.done || !t.repeat || t.spawned || !t.date) continue;
    t.spawned = true;
    let next = TP.nextDate(t.date, t.repeat), guard = 0;
    while (next && next < today && guard++ < 2000) next = TP.nextDate(next, t.repeat); // don't create stale overdue copies
    if (!next || (t.repeat.until && next > t.repeat.until)) continue;
    const shift = Math.round((TP.fromKey(next) - TP.fromKey(t.date)) / 86400000);
    const now = new Date().toISOString();
    born.push({
      ...t, id: newId("t"),
      date: next, done: false, completedAt: null, spawned: false, fired: [], snoozedUntil: 0, createdAt: now, updatedAt: now,
      reminders: t.reminders.map((r) => (r.at ? { at: TP.addDays(r.at.slice(0, 10), shift) + r.at.slice(10) } : { ...r })),
    });
  }
  if (born.length) tasks.push(...born);
  return born.length > 0;
}

/* ---------- edit stamps (used to decide which copy is newer when merging) ---------- */
const VOLATILE = new Set(["updatedAt", "fired", "snoozedUntil", "thumb"]);
const fingerprint = (t) => JSON.stringify(Object.keys(t).filter((k) => !VOLATILE.has(k)).sort().map((k) => [k, t[k]]));
// Sets updatedAt on tasks that are new or changed compared with `prev`.
function stampChanges(prev, next) {
  const old = new Map(prev.map((t) => [t.id, t]));
  const now = new Date().toISOString();
  for (const t of next) {
    const p = old.get(t.id);
    if (!p) t.updatedAt = t.updatedAt || now;
    else if (fingerprint(p) !== fingerprint(t)) t.updatedAt = now;
    else t.updatedAt = p.updatedAt || t.updatedAt || null;
  }
  return next;
}

/* ---------- backups ---------- */
// A backup holds everything: tasks (with picture thumbnails), lists, alarms (built-in tones; your own
// sound files stay on the device they were added on), settings, and optionally the full pictures.
function makeBackup(data, { device = "", pictures = {} } = {}) {
  return {
    app: APP_NAME, type: "backup", version: 1, exportedAt: new Date().toISOString(), device: String(device).slice(0, 40),
    data: { version: 5, settings: data.settings, structure: data.structure, alarms: data.alarms, tasks: data.tasks },
    pictures,
  };
}
// Reads a backup file's text. Returns { data, pictures } or { error }.
function readBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return { error: "That file isn't a Today's Tasks backup (it couldn't be read)." }; }
  const d = raw && raw.type === "backup" && raw.data ? raw.data : raw && Array.isArray(raw.tasks) ? raw : null;   // also accepts a plain tasks.json
  if (!d || !Array.isArray(d.tasks)) return { error: "That file isn't a Today's Tasks backup." };
  const pictures = {};
  if (raw.pictures && typeof raw.pictures === "object") {
    for (const [name, url] of Object.entries(raw.pictures).slice(0, 2000)) {
      if (IMAGE_NAME_RE.test(name) && typeof url === "string" && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url) && url.length < 17e6) pictures[name] = url;
    }
  }
  return {
    data: {
      tasks: sanitize(d.tasks), alarms: sanitizeAlarms(d.alarms), settings: sanitizeSettings(d.settings || {}),
      structure: sanitizeStructure(d.structure || DEFAULT_STRUCTURE),
    },
    pictures, exportedAt: isoOrNull(raw.exportedAt), device: str(raw.device, 40),
  };
}

/* ---------- merging two copies of the data ---------- */
// Keeps everything from both. For the same task on both devices the most recently edited copy wins
// (a completed copy wins over an open one edited earlier). Lists and categories with the same name are
// treated as the same list. Your own settings are kept; extra world clocks from the backup are added.
// Note: a task deleted on one device comes back if the other device still has it.
function mergeData(local, incoming) {
  const out = {
    structure: { categories: local.structure.categories.map((c) => ({ ...c })), lists: local.structure.lists.map((l) => ({ ...l })) },
    tasks: local.tasks.map((t) => ({ ...t })), alarms: local.alarms.map((a) => ({ ...a })),
    settings: { ...local.settings, clocks: [...(local.settings.clocks || [])] },
  };
  const stats = { added: 0, updated: 0, same: 0, lists: 0, categories: 0, alarms: 0, clocks: 0 };
  const lc = (s) => String(s || "").trim().toLowerCase();
  // categories: same id or same name → same category
  const catMap = new Map();
  for (const c of incoming.structure.categories) {
    const hit = out.structure.categories.find((x) => x.id === c.id) || out.structure.categories.find((x) => lc(x.name) === lc(c.name));
    if (hit) catMap.set(c.id, hit.id);
    else {
      const id = out.structure.categories.some((x) => x.id === c.id) ? newId("c") : c.id;
      out.structure.categories.push({ ...c, id }); catMap.set(c.id, id); stats.categories++;
    }
  }
  // lists: same id, or same name in the same category → same list
  const listMap = new Map();
  for (const l of incoming.structure.lists) {
    const cat = l.categoryId ? catMap.get(l.categoryId) || null : null;
    const hit = out.structure.lists.find((x) => x.id === l.id && (lc(x.name) === lc(l.name) || x.id === "inbox"))
      || out.structure.lists.find((x) => lc(x.name) === lc(l.name) && (x.categoryId || null) === cat);
    if (hit) listMap.set(l.id, hit.id);
    else {
      const id = out.structure.lists.some((x) => x.id === l.id) ? newId("l") : l.id;
      out.structure.lists.push({ ...l, id, categoryId: cat }); listMap.set(l.id, id); stats.lists++;
    }
  }
  // tasks
  const byId = new Map(out.tasks.map((t, i) => [t.id, i]));
  const stamp = (t) => Date.parse(t.updatedAt || t.completedAt || t.createdAt || 0) || 0;
  for (const t0 of incoming.tasks) {
    const t = { ...t0, listId: listMap.get(t0.listId) || "inbox" };
    if (!byId.has(t.id)) { byId.set(t.id, out.tasks.length); out.tasks.push(t); stats.added++; continue; }
    const i = byId.get(t.id), mine = out.tasks[i];
    if (fingerprint(mine) === fingerprint(t)) {
      mine.fired = [...new Set([...(mine.fired || []), ...(t.fired || [])])].slice(0, 10);
      stats.same++; continue;
    }
    const theirsNewer = stamp(t) > stamp(mine) || (t.done && !mine.done && stamp(t) >= stamp(mine) - 1000);
    if (theirsNewer) { out.tasks[i] = { ...t, fired: [...new Set([...(mine.fired || []), ...(t.fired || [])])].slice(0, 10) }; stats.updated++; }
    else stats.same++;
  }
  // alarms: add the ones this device doesn't have
  for (const a of incoming.alarms) {
    if (out.alarms.some((x) => x.id === a.id)) continue;
    const dup = out.alarms.some((x) => x.time === a.time && lc(x.label) === lc(a.label) && JSON.stringify(x.days) === JSON.stringify(a.days));
    if (dup) continue;
    // a sound file only exists on the device it was added on
    out.alarms.push({ ...a, sound: a.sound?.type === "file" ? { type: "tone", tone: "chime" } : a.sound, snoozeUntil: 0 }); stats.alarms++;
  }
  // world clocks
  for (const c of incoming.settings.clocks || []) {
    if (out.settings.clocks.some((x) => x.tz === c.tz && lc(x.label) === lc(c.label))) continue;
    if (out.settings.clocks.length >= 40) break;
    out.settings.clocks.push(c); stats.clocks++;
  }
  out.tasks = out.tasks.slice(-MAX_TASKS);
  out.structure = sanitizeStructure(out.structure);
  return { data: out, stats };
}
function describeMerge(st) {
  const parts = [];
  if (st.added) parts.push(`${st.added} new task${st.added === 1 ? "" : "s"}`);
  if (st.updated) parts.push(`${st.updated} updated`);
  if (st.lists) parts.push(`${st.lists} new list${st.lists === 1 ? "" : "s"}`);
  if (st.categories) parts.push(`${st.categories} new categor${st.categories === 1 ? "y" : "ies"}`);
  if (st.alarms) parts.push(`${st.alarms} alarm${st.alarms === 1 ? "" : "s"}`);
  if (st.clocks) parts.push(`${st.clocks} world clock${st.clocks === 1 ? "" : "s"}`);
  return parts.length ? "Merged: " + parts.join(", ") + "." : "Nothing new — everything in the backup was already here.";
}

return {
  APP_NAME, COLORS, REMIND_TYPES, ID_RE, DATE_RE, TIME_RE, AT_RE, IMAGE_NAME_RE, THUMB_RE, SOUND_NAME_RE, TONES, MAX_TASKS, MAX_REMIND_MIN,
  DEFAULT_STRUCTURE, randHex, newId, reminderKey, isoOrNull, cleanUrl, str, todayKey, minutesLabel, csvCell,
  sanitizeStructure, sanitizeReminders, sanitizeRepeat, sanitizeTask, sanitizeTaskFull, sanitize, sanitizeSettings, sanitizePrompts,
  sanitizeAlarm, sanitizeAlarms, spawnRepeats, stampChanges, makeBackup, readBackup, mergeData, describeMerge,
};
});
