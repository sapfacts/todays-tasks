"use strict";
// Today's Tasks for Android — the app's "main process", running inside the app's WebView.
// It provides the same window.api the Windows app's preload gives the screens, backed by the
// native Android layer (window.Native, see MainActivity/Bridge.java): file storage, exact alarms,
// notifications, the alarm screen, file pickers and web requests.
(() => {
  const M = window.TaskModel, TP = window.TaskParse;
  const N = window.Native;   // Java bridge
  const MISSED_GRACE_MIN = 60;
  const BASE = new URL(".", location.href).href;   // the app's own pages and sounds (https://app.local/ on Android)

  let tasks = [], alarms = [], settings = M.sanitizeSettings({}), structure = M.sanitizeStructure(M.DEFAULT_STRUCTURE);
  const listeners = {};
  const on = (ev) => (cb) => { (listeners[ev] = listeners[ev] || []).push(cb); };
  const emit = (ev, ...a) => (listeners[ev] || []).forEach((cb) => { try { cb(...a); } catch (e) { console.error(e); } });

  /* ---------- async calls into Java: Native.call(id, action, json) → __native.resolve(id, json) ---------- */
  let seq = 0;
  const pending = new Map();
  function call(action, arg = {}) {
    return new Promise((resolve) => {
      const id = "c" + ++seq;
      pending.set(id, resolve);
      N.call(id, action, JSON.stringify(arg));
    });
  }

  /* ---------- storage ---------- */
  function load() {
    let raw = null;
    try { raw = JSON.parse(N.readData() || "null"); } catch { raw = null; }
    tasks = M.sanitize(raw?.tasks);
    settings = M.sanitizeSettings(raw?.settings || {});
    alarms = M.sanitizeAlarms(raw?.alarms);
    structure = M.sanitizeStructure(raw?.structure || M.DEFAULT_STRUCTURE);
    fixTaskLists();
    if (M.spawnRepeats(tasks)) saveNow();
  }
  function fixTaskLists() {
    const ids = new Set(structure.lists.map((l) => l.id));
    for (const t of tasks) if (!ids.has(t.listId)) t.listId = "inbox";
  }
  let saveTimer = 0;
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 150); }
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = 0;
    N.writeData(JSON.stringify({ version: 5, settings, structure, alarms, tasks }));
    schedule();
  }

  /* ---------- what the phone should wake up for: reminders, snoozes and alarms ---------- */
  const startDate = (t) => { const [y, mo, d] = t.date.split("-").map(Number), [h, mi] = t.start.split(":").map(Number); return new Date(y, mo - 1, d, h, mi); };
  const hm = (d) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  function reminderDue(t, r) {
    if (r.at) { const [d, x] = r.at.split("T"); const [y, mo, da] = d.split("-").map(Number), [h, mi] = x.split(":").map(Number); return new Date(y, mo - 1, da, h, mi).getTime(); }
    return t.start && t.date ? startDate(t).getTime() - r.min * 60000 : null;
  }
  function reminderBody(t, r) {
    const parts = [];
    if (t.date && t.start) {
      const s = startDate(t), today = M.todayKey();
      parts.push((t.date === today ? "Today " : s.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " ") + hm(s));
    } else if (t.date) parts.push(t.date === M.todayKey() ? "Due today" : "Due " + TP.fromKey(t.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
    if (r && !r.at) parts.push(M.minutesLabel(r.min));
    if (!r) parts.push("Snoozed reminder");
    const l = structure.lists.find((x) => x.id === t.listId);
    if (l) parts.push(l.name);
    return parts.join(" · ");
  }
  function nextAlarmAt(a, from = new Date()) {
    if (!a.enabled) return null;
    if (a.snoozeUntil > from.getTime()) return { at: a.snoozeUntil, snooze: true };
    const [h, m] = a.time.split(":").map(Number);
    for (let i = 0; i <= 8; i++) {
      const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m);
      if (d <= from) continue;
      const key = `${M.todayKey(d)} ${a.time}`;
      if (a.lastFired === key) continue;
      if (a.days.length ? a.days.includes(d.getDay()) : !a.onceDate || M.todayKey(d) === a.onceDate) return { at: d.getTime(), snooze: false };
    }
    return null;
  }
  function schedule() {
    const now = Date.now(), out = [];
    for (const t of tasks) {
      if (t.done) continue;
      const base = { kind: "reminder", taskId: t.id, title: t.text.slice(0, 120), type: t.remindType || "popup", urgent: !!t.urgent };
      if (t.snoozedUntil) out.push({ ...base, key: "s|" + t.id, at: Math.max(t.snoozedUntil, now + 1500), body: reminderBody(t, null), snooze: true });
      for (const r of t.reminders) {
        const fk = M.reminderKey(t, r);
        if (t.fired.includes(fk)) continue;
        const due = reminderDue(t, r);
        if (due === null || due < now - MISSED_GRACE_MIN * 60000) continue;   // too late to be useful
        out.push({ ...base, key: "r|" + t.id + "|" + fk, fired: fk, at: Math.max(due, now + 1500), body: reminderBody(t, r) });
      }
    }
    for (const a of alarms) {
      const n = nextAlarmAt(a); if (!n) continue;
      out.push({
        kind: "alarm", key: "a|" + a.id, alarmId: a.id, at: n.at, snooze: n.snooze, title: a.label || "Alarm", time: a.time, days: a.days,
        onceDate: a.onceDate, sound: a.sound, volume: a.volume, snoozeMin: a.snoozeMin,
      });
    }
    out.sort((x, y) => x.at - y.at);
    N.setSchedule(JSON.stringify(out.slice(0, 80)));
  }

  /* ---------- CSV ---------- */
  function buildCsv(list) {
    const header = ["Due date", "Start time", "Expected time (min)", "Category", "List", "Urgent", "Priority", "Task", "Notes", "Link", "Picture file", "Reminder", "Repeat", "Status", "Completed at"];
    const listOf = (t) => structure.lists.find((l) => l.id === t.listId);
    const catOf = (t) => structure.categories.find((c) => c.id === listOf(t)?.categoryId);
    const remindLabel = (t) => t.reminders.map((r) => (r.at ? r.at.replace("T", " ") : M.minutesLabel(r.min))).join("; ");
    const rows = list.map((t) => [
      t.date || "", t.start || "", t.duration || "", catOf(t)?.name || "", listOf(t)?.name || "", t.urgent ? "Yes" : "", ["", "Low", "Medium", "High"][t.priority || 0], t.text, t.notes, t.url, t.image || "",
      remindLabel(t), t.repeat ? TP.describe(t.repeat) : "", t.done ? "Done" : "Open",
      t.completedAt ? new Date(t.completedAt).toLocaleString(undefined, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "",
    ]);
    return "﻿" + [header, ...rows].map((r) => r.map(M.csvCell).join(",")).join("\r\n") + "\r\n";
  }

  /* ---------- small in-app sheets (choices and pictures) ---------- */
  function askChoice(title, message, buttons) {
    return new Promise((resolve) => {
      const ov = document.createElement("div"); ov.className = "overlay a-sheet-ov";
      const box = document.createElement("div"); box.className = "dialog a-sheet"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
      const h = document.createElement("h3"); h.textContent = title;
      const p = document.createElement("p"); p.className = "hint"; p.textContent = message; p.style.whiteSpace = "pre-line";
      const acts = document.createElement("div"); acts.className = "a-sheet-acts";
      const done = (v) => { ov.remove(); sheetClose = null; resolve(v); };
      buttons.forEach((b, i) => {
        const x = document.createElement("button"); x.type = "button"; x.className = "btn" + (b.soft ? " soft" : ""); x.textContent = b.label;
        x.onclick = () => done(b.value); acts.append(x);
        if (i === 0) setTimeout(() => x.focus(), 30);
      });
      box.append(h, p, acts); ov.append(box);
      ov.addEventListener("mousedown", (e) => { if (e.target === ov) done(null); });
      sheetClose = () => done(null);
      document.body.append(ov);
    });
  }
  let sheetClose = null;
  function showPicture(url) {
    const ov = document.createElement("div"); ov.className = "a-pic";
    const img = document.createElement("img"); img.src = url; img.alt = "Picture note";
    const x = document.createElement("button"); x.type = "button"; x.className = "a-pic-x"; x.textContent = "✕"; x.setAttribute("aria-label", "Close");
    ov.append(img, x);
    const close = () => { ov.remove(); sheetClose = null; };
    ov.onclick = close; sheetClose = close;
    document.body.append(ov);
  }

  /* ---------- window.api (same shape as the Windows preload) ---------- */
  window.api = {
    getState: async () => { await ready; return { tasks, settings, alarms, structure }; },
    setTasks(next) {
      const prev = new Map(tasks.map((t) => [t.id, t.fired]));
      const before = tasks;
      tasks = M.sanitize(next).map((t) => {
        const valid = new Set(t.reminders.map((r) => M.reminderKey(t, r)));
        return { ...t, fired: [...new Set([...t.fired, ...(prev.get(t.id) || [])])].filter((k) => valid.has(k)) };
      });
      M.stampChanges(before, tasks);
      fixTaskLists();
      const spawned = M.spawnRepeats(tasks);
      save();
      if (spawned) emit("tasks", tasks);
    },
    setStructure(st) { structure = M.sanitizeStructure(st); fixTaskLists(); save(); emit("structure", structure); },
    onStructureChanged: on("structure"),
    onTaskView: on("taskView"),
    setSettings(s) { settings = M.sanitizeSettings(s); save(); },
    setTrayIcon() {},
    async exportCsv() {
      const scope = await askChoice("Export to CSV", "Which tasks do you want to export?", [{ label: "Today's tasks", value: "today" }, { label: "All tasks", value: "all" }, { label: "Cancel", value: null, soft: true }]);
      if (!scope) return { saved: false };
      const today = M.todayKey();
      const list = tasks.filter((t) => (scope === "today" ? t.date === today : true))
        .sort((a, b) => (a.date || "9").localeCompare(b.date || "9") || (a.start || "99").localeCompare(b.start || "99"));
      const r = await call("saveFile", { name: scope === "today" ? `Tasks ${today}.csv` : `All tasks ${today}.csv`, mime: "text/csv", text: buildCsv(list) });
      return r?.saved ? { saved: true, count: list.length, name: r.name } : { saved: false, error: r?.error };
    },
    exportPrompts: async () => ({ saved: false }),
    importPrompts: async () => null,
    openUrl(url) { const u = M.cleanUrl(url); if (u) N.openUrl(u); },
    saveImage: async (dataUrl) => (await call("saveImage", { dataUrl }))?.name || null,
    getImage: async (name) => (M.IMAGE_NAME_RE.test(name || "") ? (await call("getImage", { name }))?.dataUrl || null : null),
    async openImage(name) { const u = await window.api.getImage(name); if (u) showPicture(u); },
    // alarms
    setAlarms(list) { alarms = M.sanitizeAlarms(list); save(); },
    chooseSound: async () => (await call("pickSound", {})) || null,
    alarmDone() {},
    alarmSnooze(id, minutes) {
      if (String(id).startsWith("task:")) {   // an alarm-type task reminder rang in the app (web version)
        const t = tasks.find((x) => x.id === String(id).slice(5));
        if (t) { t.snoozedUntil = Date.now() + Math.max(1, Math.min(60, minutes | 0)) * 60000; save(); emit("tasks", tasks); }
        return;
      }
      const a = alarms.find((x) => x.id === id);
      if (!a || ![5, 10, 15, 30].includes(minutes)) return;
      a.enabled = true; a.snoozeUntil = Date.now() + minutes * 60000; save(); emit("alarms", alarms);
    },
    mediaUrl: (file) => `${BASE}sounds/${encodeURIComponent(file)}`,
    // web data
    async getRates() {
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem("tt-rates") || "null"); } catch {}
      if (cached && Date.now() - cached.fetched < 6 * 3600000) return cached;
      try {
        const r = await call("http", { url: "https://open.er-api.com/v6/latest/USD" });
        const j = JSON.parse(r?.text || "null");
        if (j?.result !== "success" || typeof j.rates !== "object") throw new Error("bad data");
        const rates = {};
        for (const [k, v] of Object.entries(j.rates)) if (/^[A-Z]{3}$/.test(k) && typeof v === "number" && v > 0) rates[k] = v;
        if (!rates.USD) throw new Error("bad data");
        const out = { rates, updated: (Number(j.time_last_update_unix) || Date.now() / 1000) * 1000, fetched: Date.now(), source: "open.er-api.com" };
        try { localStorage.setItem("tt-rates", JSON.stringify(out)); } catch {}
        return out;
      } catch { return cached ? { ...cached, stale: true } : null; }
    },
    // Jobs and translation are Windows-only for now.
    searchJobs: async () => ({ jobs: [], errors: [], sources: [], sourceCount: 0 }),
    openJobViewer() {}, jobDetail: async () => null, onJobsProgress() {},
    getJobConfig: async () => ({ sources: [], countries: [], allCountries: {} }), setJobConfig: async () => ({}), testJobSource: async () => ({ ok: false }),
    translate: async () => ({ error: "Not available on Android." }), getTranslateConfig: async () => ({}), setTranslateConfig: async () => ({}), testTranslation: async () => ({ ok: false }),
    // backup & import
    async exportBackup() {
      const pictures = {};
      for (const t of tasks) if (t.image && !pictures[t.image]) { const u = await window.api.getImage(t.image); if (u) pictures[t.image] = u; }
      const r = await call("saveFile", { name: `Today's Tasks backup ${M.todayKey()}.json`, mime: "application/json", text: JSON.stringify(M.makeBackup({ settings, structure, alarms, tasks }, { device: "Android", pictures })) });
      return r?.saved ? { saved: true, count: tasks.length, name: r.name } : { saved: false, error: r?.error };
    },
    async importBackup() {
      const r = await call("openFile", { mimes: ["application/json", "text/plain", "application/octet-stream"] });
      if (!r || r.cancelled) return null;
      if (r.error) return { error: r.error };
      const b = M.readBackup(r.text);
      if (b.error) return { error: b.error };
      const from = [b.device, b.exportedAt && new Date(b.exportedAt).toLocaleString()].filter(Boolean).join(", ");
      const mode = await askChoice("Import a backup",
        `This backup has ${b.data.tasks.length} task${b.data.tasks.length === 1 ? "" : "s"}${from ? ` (from ${from})` : ""}.\n\nMerge keeps everything on this phone and adds what's new; for a task on both, the most recently edited copy wins.\nReplace swaps everything here for the backup.`,
        [{ label: "Merge", value: "merge" }, { label: "Replace everything", value: "replace", soft: true }, { label: "Cancel", value: null, soft: true }]);
      if (!mode) return null;
      for (const [name, url] of Object.entries(b.pictures)) await call("putImage", { name, dataUrl: url });
      let msg;
      if (mode === "replace") { ({ tasks, structure, alarms } = b.data); settings = { ...b.data.settings, jobs: settings.jobs }; msg = `Replaced with the backup: ${tasks.length} tasks.`; }
      else { const m = M.mergeData({ tasks, structure, alarms, settings }, b.data); ({ tasks, structure, alarms, settings } = m.data); msg = M.describeMerge(m.stats); }
      const have = new Set(JSON.parse((await call("listImages", {}))?.names || "[]"));
      for (const t of tasks) if (t.image && !have.has(t.image)) { t.image = null; t.thumb = null; }
      fixTaskLists(); M.spawnRepeats(tasks); saveNow();
      sessionStorage.setItem("tt-flash", msg);
      location.reload();   // the screens re-read everything
      return { ok: true, message: msg };
    },
    // events
    onTasksChanged: on("tasks"),
    onFocusInput: on("focus"),
    onOpenTask: on("openTask"),
    onAlarmRing: on("ring"),      // ringing is done by Android's own alarm screen
    onAlarmsChanged: on("alarms"),
    onShowView: on("showView"),
  };

  /* ---------- calls from Java ---------- */
  window.__native = {
    resolve(id, json) { const f = pending.get(id); if (!f) return; pending.delete(id); let v = null; try { v = JSON.parse(json); } catch {} f(v); },
    // Java changed the saved data (a notification's Done/Snooze, an alarm that rang): re-read it.
    changed() {
      clearTimeout(saveTimer); saveTimer = 0;
      load(); schedule();
      emit("tasks", tasks); emit("alarms", alarms);
    },
    openTask(id) { emit("showView", "tasks"); setTimeout(() => emit("openTask", id), 50); },
    showView(v) { emit("showView", v); },
    // Web version: ring in the app, and save now before the data is edited outside the screens.
    ring(a) { emit("ring", a); },
    flush() { if (saveTimer) saveNow(); },
    // Back button: close whatever is open; returns true if something was closed.
    back() {
      if (sheetClose) { sheetClose(); return true; }
      // Menus first, then the top-most open dialog (closed with its own Cancel / Close button).
      const menu = [...document.querySelectorAll(".menu")].find((m) => !m.hidden);
      if (menu) { menu.hidden = true; return true; }
      const overlays = [...document.querySelectorAll(".overlay")].filter((o) => !o.hidden && getComputedStyle(o).display !== "none");
      if (overlays.length) {
        const top = overlays[overlays.length - 1];
        const btn = top.querySelector("#fCancel, #sketchCancel, #lmClose, #aCancel, #ringStop, [id$='Cancel'], [id$='Close']");
        if (btn) btn.click(); else top.hidden = true;
        return true;
      }
      const lay = document.getElementById("tasksLayout");
      if (lay && lay.classList.contains("side-open") && getComputedStyle(document.getElementById("sidebar")).position === "fixed") { document.getElementById("sideToggle").click(); return true; }
      if (window.App?.view && window.App.view !== "tasks") { window.App.showView("tasks"); return true; }
      return false;
    },
    insets(top, bottom) {
      document.documentElement.style.setProperty("--safe-top", top + "px");
      document.documentElement.style.setProperty("--safe-bottom", bottom + "px");
    },
    permissions(json) { try { window.__perm = JSON.parse(json); document.dispatchEvent(new CustomEvent("tt-perm")); } catch {} },
  };

  // Android hands the data over at once; the web version reads it from the phone's browser storage first.
  const ready = Promise.resolve(N.readDataAsync ? N.readDataAsync() : null).then(() => load());
  document.addEventListener("DOMContentLoaded", async () => {
    await ready;
    schedule();
    const f = sessionStorage.getItem("tt-flash");
    if (f) { sessionStorage.removeItem("tt-flash"); setTimeout(() => window.App?.setStatus(f), 600); }
  });
})();
