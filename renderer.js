"use strict";
const $ = (id) => document.getElementById(id);
const CHECK_SVG = '<svg viewBox="0 0 12 12"><path d="M2.2 6.3l2.4 2.4 5.2-5.4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const X_SVG = '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const PEN_SVG = '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M9.5 2.5l2 2L5 11H3V9l6.5-6.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const ARROW_SVG = '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 7h8M7.5 3.5L11 7l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CLOCK_SVG = '<svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 3.4V6l1.8 1.1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
const TIMER_SVG = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.5h6M3 10.5h6M3.5 1.5c0 2.5 5 2.5 5 4.5s-5 2-5 4.5M8.5 1.5c0 2.5-5 2.5-5 4.5s5 2 5 4.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
const BELL_SVG = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 8.5V5.5a3 3 0 016 0v3l1 1H2l1-1zM5 10.5h2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const LINK_SVG = '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M5 7a2.2 2.2 0 003.1 0l1.7-1.7a2.2 2.2 0 00-3.1-3.1l-.6.6M7 5a2.2 2.2 0 00-3.1 0L2.2 6.7a2.2 2.2 0 003.1 3.1l.6-.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
const NOTE_SVG ='<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 3h7M2.5 6h7M2.5 9h4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';

let tasks = [];
let structure = { categories: [], lists: [] };
let settings = { hideCompleted: false, sortBy: "priority" };
let prioFilter = null; // null = all, or 0..3
const PRIO = { 3: "High", 2: "Medium", 1: "Low", 0: "None" };
let editing = null; // { id } for an existing task, { id: null } for a new one

const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let today = todayKey();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Completed tasks are kept for 90 days (for the Completed view and the calendar), then tidied away.
function prune() {
  const cutoff = Date.now() - 90 * 86400000;
  const ck = todayKey(new Date(cutoff));
  tasks = tasks.filter((t) => !(t.done && ((t.completedAt && Date.parse(t.completedAt) < cutoff) || (!t.completedAt && t.date && t.date < ck)))).slice(-5000);
}

function commit() { prune(); window.api.setTasks(tasks); render(); }

/* ---------- formatting ---------- */
function fmtTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
function fmtDuration(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}
function fmtRemindMin(m) {
  if (m === 0) return "At start";
  if (m % 10080 === 0) return `${m / 10080} wk before`;
  if (m % 1440 === 0) return `${m / 1440} d before`;
  if (m >= 60) return `${Math.floor(m / 60)} h${m % 60 ? " " + (m % 60) + " min" : ""} before`;
  return `${m} min before`;
}
function fmtRemindAt(at) {
  const [d, hm] = at.split("T");
  const [y, mo, da] = d.split("-").map(Number), [h, mi] = hm.split(":").map(Number);
  const dt = new Date(y, mo - 1, da, h, mi);
  const t = dt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return d === today ? t : `${dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} ${t}`;
}
const fmtReminders = (t) => (t.reminders || []).filter((r) => r.at || t.start).map((r) => (r.at ? fmtRemindAt(r.at) : fmtRemindMin(r.min))).join(", ");
function shortDate(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function urlLabel(url) {
  try { const u = new URL(url); return u.hostname.replace(/^www\./, "") + (u.pathname.length > 1 ? u.pathname : ""); }
  catch { return url; }
}
// Accepts "example.com/page" or a full http(s) address; returns "" for empty, null when invalid.
function normalizeUrl(s) {
  s = s.trim();
  if (!s) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".") && u.hostname !== "localhost") return null;
    return u.href.slice(0, 2000);
  } catch { return null; }
}
function startedAlready(t) {
  if (!t.start || t.done || t.date !== today) return false;
  const [h, m] = t.start.split(":").map(Number);
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}

/* ---------- ordering: timed tasks by start time, then untimed in the order added ---------- */
function byTime(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.start && b.start) return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
  if (a.start) return -1;
  if (b.start) return 1;
  return 0;
}
function byPriority(a, b) { return (b.priority || 0) - (a.priority || 0) || byTime(a, b); }
const sorter = () => (settings.sortBy === "time" ? byTime : byPriority);
const ordered = (list) => [...list.filter((t) => !t.done).sort(sorter()), ...list.filter((t) => t.done).sort(sorter())];

/* ---------- actions (views and rows live in taskviews.js) ---------- */
function newTask(fields) {
  return {
    id: uid(), text: "", date: null, done: false, notes: "", start: null, duration: null, reminders: [], fired: [],
    url: "", image: null, thumb: null, priority: 0, listId: "inbox", urgent: false, repeat: null, remindType: "popup",
    createdAt: new Date().toISOString(), completedAt: null, ...fields,
  };
}
function toggle(id) {
  const t = tasks.find((x) => x.id === id);
  if (!t) return;
  t.done = !t.done;
  t.completedAt = t.done ? new Date().toISOString() : null;
  commit();
}
function toggleUrgent(id) { const t = tasks.find((x) => x.id === id); if (t) { t.urgent = !t.urgent; commit(); } }
function remove(id) { tasks = tasks.filter((t) => t.id !== id); commit(); }

function saveSettings(patch) {
  Object.assign(settings, patch);
  window.api.setSettings(settings);
}

function setHideCompleted(v) {
  settings.hideCompleted = v;
  window.api.setSettings(settings);
  render();
}

/* ---------- editor ---------- */
const ed = {
  overlay: $("editor"), form: $("editForm"), title: $("editTitle"),
  text: $("fText"), date: $("fDate"), start: $("fStart"), hours: $("fHours"), mins: $("fMins"),
  hint: $("remindHint"), notes: $("fNotes"), del: $("fDelete"),
  url: $("fUrl"), urlHint: $("urlHint"),
  picPreview: $("picPreview"), picDraw: $("picDraw"), picAdd: $("picAdd"), picRemove: $("picRemove"), picFile: $("picFile"), picHint: $("picHint"),
};
let lastFocus = null;
let edPic = null; // { image, thumb } shown in the editor, or null

/* ---------- reminder rows in the editor (up to 3) ---------- */
const REMIND_PRESETS = [0, 1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440, 2880, 4320, 10080];
const presetLabel = (m) => m === 0 ? "At the start time"
  : m < 60 ? `${m} minute${m === 1 ? "" : "s"} before`
  : m % 10080 === 0 ? `${m / 10080} week before`
  : m % 1440 === 0 ? `${m / 1440} day${m === 1440 ? "" : "s"} before`
  : m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"} before` : `${m / 60} hours before`;
// A sensible first time for a "date & time" reminder: 15 min before the start, else 9:00 on the task's day,
// moved to the next quarter hour if that has already passed.
function defaultAt() {
  const pad2 = (n) => String(n).padStart(2, "0");
  const day = ed.date.value || today;
  let d = new Date(`${day}T${ed.start.value || "09:00"}`);
  if (ed.start.value) d = new Date(d.getTime() - 15 * 60000);
  if (!(d > new Date())) { d = new Date(); d.setSeconds(0, 0); d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15); }
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
function reminderRow(r) {
  const row = document.createElement("div"); row.className = "rrow";
  const sel = document.createElement("select");
  const g1 = document.createElement("optgroup"); g1.label = "Before the start time";
  for (const m of REMIND_PRESETS) g1.append(new Option(presetLabel(m), "m" + m));
  g1.append(new Option("Custom time before…", "custom"));
  const g2 = document.createElement("optgroup"); g2.label = "At a set time";
  g2.append(new Option("On a date & time…", "at"));
  sel.append(g1, g2);
  const custom = document.createElement("div"); custom.className = "rcustom";
  const num = Object.assign(document.createElement("input"), { type: "number", min: "1", max: "999", step: "1", className: "", ariaLabel: "Amount" });
  const unit = document.createElement("select");
  unit.append(new Option("minutes before", "1"), new Option("hours before", "60"), new Option("days before", "1440"), new Option("weeks before", "10080"));
  const at = Object.assign(document.createElement("input"), { type: "datetime-local", ariaLabel: "Remind me at" });
  const del = document.createElement("button");
  del.type = "button"; del.className = "icon-btn del"; del.title = "Remove this reminder"; del.setAttribute("aria-label", "Remove reminder");
  del.innerHTML = X_SVG;
  del.onclick = () => { row.remove(); syncRemindState(); };
  const showParts = () => {
    custom.replaceChildren();
    if (sel.value === "custom") custom.append(num, unit);
    else if (sel.value === "at") custom.append(at);
    custom.hidden = !custom.childElementCount;
    syncRemindState();
  };
  sel.addEventListener("change", () => {
    if (sel.value === "at" && !at.value) at.value = defaultAt();
    if (sel.value === "custom" && !num.value) { num.value = "25"; unit.value = "1"; }
    showParts();
  });
  // Fill from an existing reminder
  if (r?.at) { sel.value = "at"; at.value = r.at; }
  else if (r && REMIND_PRESETS.includes(r.min)) sel.value = "m" + r.min;
  else if (r) {
    sel.value = "custom";
    const u = r.min % 10080 === 0 ? 10080 : r.min % 1440 === 0 ? 1440 : r.min % 60 === 0 ? 60 : 1;
    unit.value = String(u); num.value = String(r.min / u);
  } else sel.value = ed.start.value ? "m15" : "at";
  if (sel.value === "at" && !at.value) at.value = defaultAt();
  row.append(sel, del, custom);
  row._read = () => {
    if (sel.value === "at") return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at.value) ? { at: at.value.slice(0, 16) } : null;
    if (sel.value === "custom") {
      const n = Math.round(Number(num.value)), u = Number(unit.value);
      return n > 0 && n * u <= 40320 ? { min: n * u } : null;
    }
    return { min: Number(sel.value.slice(1)) };
  };
  row._sel = sel;
  showParts();
  return row;
}
function remindRows() { return [...$("remindRows").children]; }
function syncRemindState() {
  const hasStart = !!ed.start.value;
  const rows = remindRows();
  let msg = "";
  for (const row of rows) {
    for (const o of row._sel.querySelectorAll("optgroup:first-child option")) o.disabled = !hasStart;
    if (!hasStart && row._sel.value !== "at") msg = "Reminders before the start need a start time — set one, or choose “On a date & time…”.";
  }
  const read = rows.map((r) => r._read());
  if (!msg && read.some((x) => x === null)) msg = "Check the reminder time — custom reminders can be up to 4 weeks before.";
  if (!msg) {
    const past = read.filter(Boolean).some((r) => {
      if (r.at) return new Date(r.at) < new Date();
      if (!hasStart || !ed.date.value) return false;
      return new Date(`${ed.date.value}T${ed.start.value}`).getTime() - r.min * 60000 < Date.now();
    });
    if (past) msg = "One reminder time has already passed, so it won't go off.";
  }
  ed.hint.textContent = msg;
  ed.hint.hidden = !msg;
  $("remindAdd").hidden = rows.length >= 3;
}
$("remindAdd").addEventListener("click", () => {
  if (remindRows().length >= 3) return;
  const row = reminderRow(null);
  $("remindRows").append(row);
  syncRemindState();
  row._sel.focus();
});
ed.date.addEventListener("change", syncRemindState);

function showEditorPic() {
  ed.picPreview.hidden = !edPic;
  ed.picRemove.hidden = !edPic;
  ed.picDraw.textContent = edPic ? "Draw on it…" : "Draw…";
  ed.picAdd.textContent = edPic ? "Replace…" : "Add image…";
  if (edPic) ed.picPreview.style.backgroundImage = `url("${edPic.thumb}")`;
}

function openEditor(id, presetText = "") {
  const t = id ? tasks.find((x) => x.id === id) : null;
  if (id && !t) return;
  editing = { id: t ? t.id : null };
  lastFocus = document.activeElement;
  ed.title.textContent = t ? "Edit task" : "New task";
  const defaults = t ? {} : (window.TaskViews?.defaultsForNew() || {});
  ed.text.value = t ? t.text : presetText;
  ed.date.value = t ? t.date || "" : defaults.date || "";
  TaskViews.fillListSelect($("fList"), t ? t.listId : defaults.listId || "inbox");
  setUrgentToggle(t ? t.urgent : !!defaults.urgent);
  TaskViews.loadRepeat(t?.repeat || null, ed.date.value);
  $("fRemindType").value = t?.remindType || "popup";
  const di = $("fDoneInfo");
  di.hidden = !(t && t.done);
  if (t && t.done) di.textContent = "✓ Completed " + (t.completedAt ? new Date(t.completedAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  ed.start.value = t?.start || "";
  ed.hours.value = t?.duration ? Math.floor(t.duration / 60) || "" : "";
  ed.mins.value = t?.duration ? t.duration % 60 || "" : "";
  ed.notes.value = t?.notes || "";
  $("fPriority").value = String(t?.priority || 0);
  $("fPrompt").value = "";
  ed.url.value = t?.url || "";
  ed.urlHint.hidden = true;
  ed.del.hidden = !t;
  $("remindRows").replaceChildren(...((t?.reminders) || []).map((r) => reminderRow(r)));
  syncRemindState();
  edPic = t && t.image && t.thumb ? { image: t.image, thumb: t.thumb } : null;
  showEditorPic();
  ed.overlay.hidden = false;
  ed.form.scrollTop = 0;
  requestAnimationFrame(() => { ed.text.focus(); ed.text.select(); });
}

function closeEditor() {
  editing = null;
  ed.overlay.hidden = true;
  render();
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}

function saveEditor() {
  const text = ed.text.value.trim().slice(0, 200);
  if (!text) { ed.text.focus(); return; }
  const url = normalizeUrl(ed.url.value);
  if (url === null) { ed.urlHint.hidden = false; ed.url.focus(); return; }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(ed.date.value) ? ed.date.value : null;
  const start = date && /^\d{2}:\d{2}$/.test(ed.start.value) ? ed.start.value : null;
  const repeat = date ? TaskViews.readRepeat(date) : null;
  if (repeat === undefined) return; // invalid custom repeat, hint shown
  const listId = $("fList").value || "inbox";
  const urgent = $("fUrgent").getAttribute("aria-pressed") === "true";
  const remindType = $("fRemindType").value;
  const h = Math.max(0, Math.min(23, parseInt(ed.hours.value, 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(ed.mins.value, 10) || 0));
  const duration = h * 60 + m || null;
  // Keep valid reminders; "before" reminders need a start time.
  const seen = new Set();
  const reminders = remindRows().map((r) => r._read()).filter((r) => r && (r.at || start))
    .filter((r) => { const k = r.at ? "a" + r.at : "m" + r.min; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  const notes = ed.notes.value.replace(/\r\n/g, "\n").trim().slice(0, 8000);
  const priority = Math.max(0, Math.min(3, parseInt($("fPriority").value, 10) || 0));
  const fields = { text, date, start, duration, reminders, notes, url, priority, listId, urgent, repeat, remindType, image: edPic?.image || null, thumb: edPic?.thumb || null };

  if (editing?.id) {
    const t = tasks.find((x) => x.id === editing.id);
    if (t) {
      Object.assign(t, fields); // reminder "already shown" marks are tied to the timing, so changed times re-arm automatically
    }
  } else {
    tasks.push(newTask(fields));
    $("addInput").value = "";
  }
  editing = null;
  ed.overlay.hidden = true;
  commit();
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}

ed.start.addEventListener("input", syncRemindState);
function setUrgentToggle(on) { $("fUrgent").setAttribute("aria-pressed", String(!!on)); }
$("fUrgent").addEventListener("click", () => setUrgentToggle($("fUrgent").getAttribute("aria-pressed") !== "true"));
ed.date.addEventListener("change", () => { TaskViews.syncRepeatUi(); if (!ed.date.value) ed.start.value = ""; syncRemindState(); });
ed.url.addEventListener("input", () => { ed.urlHint.hidden = true; });
ed.form.addEventListener("submit", (e) => { e.preventDefault(); saveEditor(); });
$("fCancel").onclick = closeEditor;
ed.del.onclick = () => { const id = editing?.id; editing = null; ed.overlay.hidden = true; if (id) remove(id); };
ed.overlay.addEventListener("mousedown", (e) => { if (e.target === ed.overlay) closeEditor(); });
ed.form.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.preventDefault(); closeEditor(); }
  if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); saveEditor(); }
});

/* ---------- picture notes ---------- */
const MAX_SIDE = 1600;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("unreadable image"));
    img.src = src;
  });
}
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
function makeThumb(img) {
  const c = document.createElement("canvas"); c.width = c.height = 120;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 120, 120);
  const s = Math.max(120 / img.width, 120 / img.height); // cover
  const w = img.width * s, h = img.height * s;
  g.drawImage(img, (120 - w) / 2, (120 - h) / 2, w, h);
  return c.toDataURL("image/jpeg", 0.82);
}
// Scales the picture down if needed, stores it in the app's folder and shows it in the editor.
async function attachPicture(src, { isDrawing = false } = {}) {
  try {
    const img = await loadImage(src);
    const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const full = isDrawing ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9);
    const name = await window.api.saveImage(full);
    if (!name) throw new Error("save failed");
    edPic = { image: name, thumb: makeThumb(c) };
    showEditorPic();
  } catch (e) {
    ed.picHint.textContent = "Couldn't add that picture. Try a PNG or JPEG.";
  }
}

ed.picAdd.onclick = () => ed.picFile.click();
ed.picFile.addEventListener("change", async () => {
  const f = ed.picFile.files[0];
  ed.picFile.value = "";
  if (f && f.type.startsWith("image/")) attachPicture(await readFileAsDataUrl(f));
});
ed.picRemove.onclick = () => { edPic = null; showEditorPic(); };
ed.picPreview.onclick = () => edPic && openViewer(edPic.image);
ed.picDraw.onclick = async () => {
  let bg = null;
  if (edPic) bg = await window.api.getImage(edPic.image);
  openSketch(bg);
};

// Paste a screenshot or drop an image file while the editor is open.
document.addEventListener("paste", async (e) => {
  if (ed.overlay.hidden || !sk.overlay.hidden) return;
  const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === "file" && i.type.startsWith("image/"));
  if (!item) return; // normal text paste
  e.preventDefault();
  attachPicture(await readFileAsDataUrl(item.getAsFile()));
});
ed.form.addEventListener("dragover", (e) => {
  if ([...e.dataTransfer.items].some((i) => i.kind === "file")) { e.preventDefault(); ed.form.classList.add("drop"); }
});
ed.form.addEventListener("dragleave", (e) => { if (e.target === ed.form) ed.form.classList.remove("drop"); });
ed.form.addEventListener("drop", async (e) => {
  e.preventDefault(); ed.form.classList.remove("drop");
  const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/"));
  if (f) attachPicture(await readFileAsDataUrl(f));
});
// Never let a dropped file navigate the window away.
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

/* ---------- sketch pad ---------- */
const sk = {
  overlay: $("sketchPad"), canvas: $("sketchCanvas"), tools: $("sketchTools"),
  color: "#1f1d1a", size: 4, mode: "pen", bg: null, strokes: [], current: null,
};
const skCtx = sk.canvas.getContext("2d");

function openSketch(bgDataUrl) {
  sk.strokes = []; sk.current = null; sk.bg = null;
  sk.overlay.hidden = false;
  sk.overlay.focus();
  if (bgDataUrl) loadImage(bgDataUrl).then((img) => { sk.bg = img; redrawSketch(); }).catch(() => redrawSketch());
  redrawSketch();
}
function closeSketch() { sk.overlay.hidden = true; }

function redrawSketch() {
  const { width: W, height: H } = sk.canvas;
  skCtx.globalCompositeOperation = "source-over";
  skCtx.globalAlpha = 1;
  skCtx.fillStyle = "#fff"; skCtx.fillRect(0, 0, W, H);
  if (sk.bg) {
    const s = Math.min(W / sk.bg.width, H / sk.bg.height);
    const w = sk.bg.width * s, h = sk.bg.height * s;
    skCtx.drawImage(sk.bg, (W - w) / 2, (H - h) / 2, w, h);
  }
  for (const st of sk.strokes) drawStroke(st);
}
function drawStroke(st) {
  if (!st.points.length) return;
  skCtx.save();
  skCtx.lineCap = "round"; skCtx.lineJoin = "round";
  skCtx.lineWidth = st.size;
  skCtx.strokeStyle = st.mode === "erase" ? "#fff" : st.color;
  skCtx.globalAlpha = st.mode === "highlight" ? 0.35 : 1;
  skCtx.beginPath();
  skCtx.moveTo(st.points[0].x, st.points[0].y);
  if (st.points.length === 1) skCtx.lineTo(st.points[0].x + 0.01, st.points[0].y);
  for (let i = 1; i < st.points.length; i++) skCtx.lineTo(st.points[i].x, st.points[i].y);
  skCtx.stroke();
  skCtx.restore();
}
function canvasPoint(e) {
  const r = sk.canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (sk.canvas.width / r.width), y: (e.clientY - r.top) * (sk.canvas.height / r.height) };
}
sk.canvas.addEventListener("pointerdown", (e) => {
  sk.canvas.setPointerCapture(e.pointerId);
  const pressure = e.pointerType === "pen" && e.pressure ? 0.5 + e.pressure : 1;
  sk.current = { color: sk.color, size: (sk.mode === "erase" ? 30 : sk.size) * pressure, mode: sk.mode, points: [canvasPoint(e)] };
  sk.strokes.push(sk.current);
  redrawSketch();
});
sk.canvas.addEventListener("pointermove", (e) => {
  if (!sk.current) return;
  sk.current.points.push(canvasPoint(e));
  redrawSketch();
});
const endStroke = () => { sk.current = null; };
sk.canvas.addEventListener("pointerup", endStroke);
sk.canvas.addEventListener("pointercancel", endStroke);

sk.tools.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.color) {
    sk.color = b.dataset.color;
    if (sk.mode === "erase") sk.mode = "pen";
    sk.tools.querySelectorAll(".swatch").forEach((s) => s.classList.toggle("on", s === b));
  } else if (b.dataset.size || b.dataset.mode) {
    sk.mode = b.dataset.mode || "pen";
    if (b.dataset.size) sk.size = Number(b.dataset.size);
  } else return;
  sk.tools.querySelectorAll(".tool[data-size],.tool[data-mode]").forEach((t) =>
    t.classList.toggle("on", (t.dataset.mode || "pen") === sk.mode && (sk.mode === "erase" || Number(t.dataset.size) === sk.size)));
});
$("sketchUndo").onclick = () => { sk.strokes.pop(); redrawSketch(); };
$("sketchClear").onclick = () => { sk.strokes = []; sk.bg = null; redrawSketch(); };
$("sketchCancel").onclick = closeSketch;
$("sketchDone").onclick = async () => {
  const data = sk.canvas.toDataURL("image/png");
  closeSketch();
  await attachPicture(data, { isDrawing: true });
};
sk.overlay.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSketch(); }
  if (e.key === "z" && e.ctrlKey) { e.preventDefault(); sk.strokes.pop(); redrawSketch(); }
});
sk.overlay.tabIndex = -1;

/* ---------- picture viewer ---------- */
let viewerName = null;
async function openViewer(name) {
  const data = await window.api.getImage(name);
  if (!data) { setStatus("That picture is missing."); return; }
  viewerName = name;
  $("viewerImg").src = data;
  $("viewer").hidden = false;
  $("viewerClose").focus();
}
function closeViewer() { $("viewer").hidden = true; $("viewerImg").removeAttribute("src"); viewerName = null; }
$("viewerClose").onclick = closeViewer;
$("viewerOpen").onclick = () => { if (viewerName) window.api.openImage(viewerName); };
$("viewer").addEventListener("mousedown", (e) => { if (e.target === $("viewer")) closeViewer(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("viewer").hidden) { e.preventDefault(); e.stopPropagation(); closeViewer(); }
}, true);

/* ---------- tray icon with the number of tasks left ---------- */
function trayIcon(left) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#e0662f"; g.beginPath(); g.roundRect(2, 2, 60, 60, 16); g.fill();
  g.fillStyle = "#fff"; g.strokeStyle = "#fff";
  if (left === 0) {
    g.lineWidth = 8; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(17, 33); g.lineTo(28, 44); g.lineTo(48, 21); g.stroke();
  } else {
    const label = left > 99 ? "99+" : String(left);
    g.font = `800 ${label.length > 2 ? 26 : label.length > 1 ? 36 : 44}px "Segoe UI", sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(label, 32, 35);
  }
  return c.toDataURL("image/png");
}

/* ---------- prompt templates in notes ---------- */
let promptApi = null;
(function setUpPrompts() {
  const sel = $("fPrompt");
  const BUILTIN = window.PROMPTS || [];
  const mine = () => (Array.isArray(settings.prompts) ? settings.prompts : []);
  const allPrompts = () => [...mine(), ...BUILTIN];
  const opt = (value, text) => { const o = document.createElement("option"); o.value = value; o.textContent = text; return o; };
  const fillDate = () => new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

  // The picker in the task editor: your prompts first, then the built-in ones, then the manage actions.
  function fillPicker() {
    sel.replaceChildren(opt("", "✍ Write a prompt…"));
    const groups = new Map();
    const add = (p, label) => {
      if (!groups.has(label)) { const g = document.createElement("optgroup"); g.label = label; groups.set(label, g); sel.append(g); }
      groups.get(label).append(opt(p.id, p.label));
    };
    for (const p of mine()) add(p, "★ " + (p.group || "My prompts"));
    for (const p of BUILTIN) add(p, p.group);
    const g = document.createElement("optgroup"); g.label = "Your prompts";
    g.append(opt("__save", "＋ Save these notes as a new prompt…"), opt("__manage", "⚙ Manage my prompts…"));
    sel.append(g);
  }

  sel.addEventListener("change", () => {
    const v = sel.value;
    sel.value = "";
    if (v === "__manage") return openManager();
    if (v === "__save") return openManager({ newFromNotes: true });
    const p = allPrompts().find((x) => x.id === v);
    if (!p) return;
    const title = ed.text.value.trim() || "[describe the task]";
    const link = normalizeUrl(ed.url.value) || "[link, if any]";
    const text = p.text.replaceAll("{task}", title).replaceAll("{link}", link).replaceAll("{date}", fillDate());
    const ta = ed.notes;
    const before = ta.value.slice(0, ta.selectionStart), after = ta.value.slice(ta.selectionEnd);
    const sep = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    ta.value = (before + sep + text + after).slice(0, 8000);
    const caret = Math.min(ta.value.length, (before + sep).length);
    ta.focus();
    // Select the first [placeholder] so it can be typed over straight away.
    const ph = ta.value.indexOf("[", caret);
    if (ph >= 0) { const end = ta.value.indexOf("]", ph); ta.setSelectionRange(ph, end >= 0 ? end + 1 : ph); }
    else ta.setSelectionRange(caret, caret);
    ta.scrollTop = 0;
  });
  $("fCopyNotes").addEventListener("click", async () => {
    const btn = $("fCopyNotes");
    try { await navigator.clipboard.writeText(ed.notes.value); btn.textContent = "Copied"; }
    catch { btn.textContent = "Couldn't copy"; }
    setTimeout(() => { btn.textContent = "Copy"; }, 1500);
  });

  /* ---------- My prompts manager ---------- */
  const pm = { overlay: $("promptMgr"), form: $("pmForm"), pick: $("pmPick"), group: $("pmGroup"), label: $("pmLabel"), text: $("pmText"), status: $("pmStatus"), del: $("pmDelete") };
  let editingPromptId = null; // id of one of my prompts being edited, or null for a new one
  let delArmed = false;
  const say = (m, bad) => { pm.status.textContent = m; pm.status.className = "hint" + (bad ? " bad-text" : ""); };

  function fillManagerPick(selectId) {
    pm.pick.replaceChildren(opt("__new", "＋ New prompt"));
    if (mine().length) {
      const g = document.createElement("optgroup"); g.label = `My prompts (${mine().length})`;
      for (const p of [...mine()].sort((a, b) => (a.group + a.label).localeCompare(b.group + b.label))) g.append(opt(p.id, `${p.group ? p.group + " · " : ""}${p.label}`));
      pm.pick.append(g);
    }
    const byGroup = new Map();
    for (const p of BUILTIN) {
      if (!byGroup.has(p.group)) { const g = document.createElement("optgroup"); g.label = `Copy a built-in · ${p.group}`; byGroup.set(p.group, g); pm.pick.append(g); }
      byGroup.get(p.group).append(opt("builtin:" + p.id, p.label));
    }
    const dl = $("pmGroups"); dl.replaceChildren();
    for (const g of new Set(["My prompts", "Developer", "Solution Architect", "Dev Lead", "General", ...mine().map((p) => p.group).filter(Boolean)])) dl.append(opt(g, g));
    pm.pick.value = selectId || "__new";
  }
  function loadPick() {
    delArmed = false; pm.del.textContent = "Delete";
    const v = pm.pick.value;
    if (v === "__new") { editingPromptId = null; pm.group.value = pm.group.value || "My prompts"; pm.label.value = ""; pm.text.value = ""; pm.del.hidden = true; say(""); pm.label.focus(); return; }
    if (v.startsWith("builtin:")) {
      const b = BUILTIN.find((x) => "builtin:" + x.id === v);
      editingPromptId = null; pm.del.hidden = true;
      pm.group.value = b.group; pm.label.value = b.label + " (my version)"; pm.text.value = b.text;
      say("This is a copy of a built-in prompt — change it and press Save to keep it as yours.");
      return;
    }
    const p = mine().find((x) => x.id === v);
    if (!p) return;
    editingPromptId = p.id; pm.del.hidden = false;
    pm.group.value = p.group; pm.label.value = p.label; pm.text.value = p.text;
    say("");
  }
  function openManager(opts = {}) {
    fillManagerPick();
    loadPick();
    if (opts.newFromNotes) {
      pm.group.value = "My prompts";
      pm.label.value = (ed.text.value.trim() || "").slice(0, 80);
      // Put the placeholders back so the prompt works for other tasks too.
      let t = ed.notes.value;
      const title = ed.text.value.trim();
      if (title) t = t.split(title).join("{task}");
      const link = normalizeUrl(ed.url.value);
      if (link) t = t.split(link).join("{link}");
      pm.text.value = t;
      say(pm.text.value ? "Your notes are filled in below. Give the prompt a name and press Save." : "Your notes are empty — type the prompt text below.");
    }
    pm.overlay.hidden = false;
    (pm.label.value ? pm.text : pm.label).focus();
  }
  function closeManager() { pm.overlay.hidden = true; if (!ed.overlay.hidden) ed.notes.focus(); }

  pm.pick.addEventListener("change", loadPick);
  $("pmNew").onclick = () => { pm.pick.value = "__new"; loadPick(); };
  $("pmClose").onclick = closeManager;
  pm.overlay.addEventListener("mousedown", (e) => { if (e.target === pm.overlay) closeManager(); });
  pm.form.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeManager(); }
    if (e.key === "Enter" && e.ctrlKey) { e.preventDefault(); pm.form.requestSubmit(); }
  });
  pm.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const label = pm.label.value.trim().slice(0, 80), text = pm.text.value.replace(/\r\n/g, "\n").trim().slice(0, 8000);
    const group = pm.group.value.trim().slice(0, 40) || "My prompts";
    if (!label) { say("Give the prompt a name.", true); pm.label.focus(); return; }
    if (!text) { say("Type the prompt text.", true); pm.text.focus(); return; }
    let list = [...mine()];
    if (editingPromptId) list = list.map((p) => (p.id === editingPromptId ? { ...p, group, label, text } : p));
    else {
      if (list.length >= 300) { say("You've reached the limit of 300 prompts. Delete some first.", true); return; }
      editingPromptId = "my-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id: editingPromptId, group, label, text });
    }
    saveSettings({ prompts: list });
    fillPicker(); fillManagerPick(editingPromptId); pm.del.hidden = false;
    say(`Saved “${label}”. It's now in the ✍ prompt list under ★ ${group}.`);
  });
  pm.del.onclick = () => {
    if (!editingPromptId) return;
    if (!delArmed) { delArmed = true; pm.del.textContent = "Click again to delete"; return; }
    const gone = mine().find((p) => p.id === editingPromptId);
    saveSettings({ prompts: mine().filter((p) => p.id !== editingPromptId) });
    fillPicker(); fillManagerPick(); loadPick();
    say(`Deleted “${gone?.label || "prompt"}”.`);
  };
  $("pmExport").onclick = async () => {
    if (!mine().length) { say("You don't have any prompts of your own to export yet.", true); return; }
    const r = await window.api.exportPrompts(mine());
    if (r?.saved) say(`Exported ${mine().length} prompts to ${r.name}.`);
    else if (r?.error) say("Couldn't save the file: " + r.error, true);
  };
  $("pmImport").onclick = async () => {
    const r = await window.api.importPrompts();
    if (!r) return;
    if (r.error) { say(r.error, true); return; }
    const list = [...mine()];
    const key = (p) => (p.label + "\u0000" + p.text).toLowerCase();
    const have = new Set(list.map(key));
    let added = 0;
    for (const p of r.prompts) {
      if (list.length >= 300) break;
      if (have.has(key(p))) continue;
      have.add(key(p));
      list.push({ ...p, id: "my-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) });
      added++;
    }
    saveSettings({ prompts: list });
    fillPicker(); fillManagerPick(); loadPick();
    say(added ? `Imported ${added} prompt${added === 1 ? "" : "s"}${r.prompts.length - added ? ` (${r.prompts.length - added} already there or over the limit)` : ""}.` : "Nothing new to import — those prompts are already in your list.");
  };
  $("myPromptsBtn").onclick = () => openManager();
  document.addEventListener("appready", fillPicker);
  fillPicker();
  promptApi = { refresh: fillPicker, open: openManager };
})();

/* ---------- tabs ---------- */
let currentView = "tasks";
function showView(name) {
  currentView = name;
  document.querySelectorAll("#tabs button").forEach((b) => {
    const on = b.dataset.view === name;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll("section.view").forEach((v) => { v.hidden = v.id !== "view-" + name; });
  document.dispatchEvent(new CustomEvent("viewchange", { detail: name }));
}
$("tabs").addEventListener("click", (e) => { const b = e.target.closest("button[data-view]"); if (b) showView(b.dataset.view); });

// Shared helpers for the other tools (alarms, clock, convert, jobs).
window.App = {
  get settings() { return settings; },
  saveSettings,
  setStatus: (m) => setStatus(m),
  showView,
  get view() { return currentView; },
  addTask(fields) { tasks.push(newTask(fields)); commit(); },
  todayKey,
  fmtTime,
  refreshPrompts: () => promptApi.refresh(),
  openPromptManager: (o) => promptApi.open(o),
};

/* ---------- wiring ---------- */
$("addForm").addEventListener("submit", (e) => { e.preventDefault(); TaskViews.quickAddFromBox(); });
$("addDetails").onclick = () => TaskViews.detailsFromBox();
$("hideDone").addEventListener("change", (e) => setHideCompleted(e.target.checked));
$("sortBy").addEventListener("change", (e) => { saveSettings({ sortBy: e.target.value === "time" ? "time" : "priority" }); render(); });
$("exportBtn").onclick = async () => {
  const r = await window.api.exportCsv();
  if (r?.saved) setStatus(`Saved ${r.count} ${r.count === 1 ? "task" : "tasks"} to ${r.name}`);
  else if (r?.error) setStatus("Couldn't save the file: " + r.error);
};
$("clearDone").onclick = () => TaskViews.clearCompletedInView();

let statusTimer = null;
function setStatus(msg) {
  $("status").textContent = msg;
  const toast = $("toast");
  toast.textContent = msg;
  toast.hidden = currentView === "tasks" || !msg;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $("status").textContent = ""; toast.hidden = true; }, 5000);
}
window.api.onShowView((v) => { if (["tasks", "alarms", "clock", "convert", "jobs"].includes(v)) showView(v); });
window.api.onTaskView((v) => { showView("tasks"); TaskViews.setView(v); });
window.api.onStructureChanged((st) => { structure = st; if (!editing) render(); });

window.api.onTasksChanged((next) => {
  tasks = Array.isArray(next) ? next.map((t) => ({ ...t })) : [];
  today = todayKey();
  if (!editing) render();
});
window.api.onFocusInput(() => { if (!editing) $("addInput").focus(); });
window.api.onOpenTask((id) => { if (!editing) openEditor(id); });

function checkDay() { const k = todayKey(); if (k !== today) { today = k; } if (!editing) render(); }
setInterval(checkDay, 30000); // also refreshes "started" highlighting
document.addEventListener("visibilitychange", checkDay);

// Wait for every script on the page (alarms, clock, convert, jobs) before handing out the saved state.
const domReady = new Promise((r) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", r, { once: true }) : r()));
Promise.all([window.api.getState(), domReady]).then(([s]) => {
  tasks = s.tasks.map((x) => ({ ...x }));
  structure = s.structure || structure;
  settings = { ...settings, ...s.settings };
  render();
  document.dispatchEvent(new CustomEvent("appready", { detail: s }));
});
