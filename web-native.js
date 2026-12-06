"use strict";
// Today's Tasks — web version (runs offline in Chrome on the phone, added to the home screen).
// Stands in for the Android app's Java layer (window.Native): storage in the browser's IndexedDB,
// reminders and alarms while the app is open, notifications through the service worker,
// file pickers and downloads. The shared screens and android-api.js run on top of it unchanged.
(() => {
  /* ---------- IndexedDB: data, pictures, sounds (shared with sw.js) ---------- */
  const DB_NAME = "todays-tasks", DB_VER = 1;
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => { for (const s of ["kv", "pictures", "sounds"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, mode), st = tx.objectStore(store);
      const req = fn(st);
      tx.oncomplete = () => res(req && "result" in req ? req.result : undefined);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  }
  const get = (s, k) => idb(s, "readonly", (st) => st.get(k));
  const put = (s, k, v) => idb(s, "readwrite", (st) => st.put(v, k));
  const keys = (s) => idb(s, "readonly", (st) => st.getAllKeys());

  const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
  let cache = null, chain = Promise.resolve();
  const native = () => window.__native;

  /* ---------- edits made outside the screens (a reminder that fired, a notification button) ---------- */
  function edit(fn) {
    native()?.flush();
    let root;
    try { root = JSON.parse(cache || "null"); } catch { root = null; }
    if (!root || !fn(root)) return;
    window.Native.writeData(JSON.stringify(root));
    native()?.changed();
  }
  const findIn = (root, arr, id) => (root[arr] || []).find((x) => x && x.id === id);
  const nowIso = () => new Date().toISOString();
  const completeTask = (id) => edit((r) => { const t = findIn(r, "tasks", id); if (!t || t.done) return false; t.done = true; t.completedAt = nowIso(); t.updatedAt = nowIso(); t.snoozedUntil = 0; return true; });
  const snoozeTask = (id, min) => edit((r) => { const t = findIn(r, "tasks", id); if (!t) return false; t.snoozedUntil = Date.now() + min * 60000; return true; });

  /* ---------- reminders and alarms (while the app is open) ---------- */
  let schedule = [], timer = 0;
  const firedNow = new Set();
  function arm() {
    clearTimeout(timer);
    const next = schedule.filter((e) => !firedNow.has(e.key + "@" + e.at)).reduce((m, e) => (!m || e.at < m.at ? e : m), null);
    if (!next) return;
    timer = setTimeout(check, Math.max(500, Math.min(next.at - Date.now(), 60000)));   // re-check at least every minute
  }
  function check() {
    const now = Date.now();
    for (const e of schedule) {
      const k = e.key + "@" + e.at;
      if (e.at <= now + 500 && !firedNow.has(k)) { firedNow.add(k); try { fire(e); } catch (err) { console.error(err); } }
    }
    arm();
  }
  setInterval(check, 15000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });

  function fire(e) {
    if (e.kind === "alarm") {
      edit((r) => {
        const a = findIn(r, "alarms", e.alarmId); if (!a) return false;
        if (e.snooze) a.snoozeUntil = 0;
        else { const d = new Date(e.at); a.lastFired = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${a.time}`; }
        if (!a.days || !a.days.length) a.enabled = false;
        return true;
      });
      native()?.ring({ id: e.alarmId, label: e.title, snoozeMin: e.snoozeMin || 10, sound: e.sound || { type: "tone", tone: "chime" }, volume: e.volume ?? 0.8 });
      notify(e.title || "Alarm", "It's " + new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }), "alarm:" + e.alarmId, null);
      return;
    }
    edit((r) => {
      const t = findIn(r, "tasks", e.taskId); if (!t) return false;
      if (e.snooze) t.snoozedUntil = 0;
      if (e.fired) { t.fired = Array.isArray(t.fired) ? t.fired : []; if (!t.fired.includes(e.fired)) t.fired.push(e.fired); }
      return true;
    });
    if (e.type === "alarm") native()?.ring({ id: "task:" + e.taskId, label: e.title, snoozeMin: 10, sound: { type: "tone", tone: "beep" }, volume: 0.8 });
    else if (e.type === "sound") chime();
    notify((e.urgent ? "🔴 " : "") + e.title, e.body || "Reminder", "task:" + e.taskId, e.taskId);
    window.App?.setStatus(`⏰ ${e.title}${e.body ? " — " + e.body : ""}`);
  }
  async function notify(title, body, tag, taskId) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try {
      const reg = await navigator.serviceWorker?.ready;
      const opts = { body, tag, renotify: true, requireInteraction: true, icon: "icons/icon-192.png", badge: "icons/badge-96.png", data: { taskId } };
      if (taskId) opts.actions = [{ action: "done", title: "Mark as done" }, { action: "snooze", title: "Snooze 10 min" }];
      if (reg) await reg.showNotification(title, opts); else new Notification(title, opts);
    } catch (err) { console.warn("notification failed", err); }
  }
  function chime() {
    try {
      const ac = new AudioContext(), t0 = ac.currentTime;
      [[523.25, 0], [659.25, 0.2], [783.99, 0.4]].forEach(([f, at]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ac.destination);
        g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.4, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.8);
        o.start(t0 + at); o.stop(t0 + at + 0.85);
      });
      setTimeout(() => ac.close(), 2000);
    } catch {}
  }
  // Notification buttons (handled by sw.js, passed on here; or via the address when the app was closed)
  function notifAction(action, taskId) {
    if (!taskId) return;
    if (action === "done") { completeTask(taskId); window.App?.setStatus("Marked as done"); }
    else if (action === "snooze") { snoozeTask(taskId, 10); window.App?.setStatus("Snoozed for 10 minutes"); }
    else native()?.openTask(taskId);
  }
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "notif") notifAction(e.data.action, e.data.taskId); });

  /* ---------- pickers and downloads ---------- */
  function pickFile(accept) {
    return new Promise((resolve) => {
      const i = document.createElement("input");
      i.type = "file"; i.accept = accept; i.style.display = "none";
      i.onchange = () => { resolve(i.files[0] || null); i.remove(); };
      i.oncancel = () => { resolve(null); i.remove(); };
      document.body.append(i);
      i.click();
    });
  }
  function download(name, mime, text) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const readAsDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const SOUND_EXT = /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba|mp4|m4v|webm|mov|ogv)$/i, VIDEO_EXT = /\.(mp4|m4v|webm|mov|ogv)$/i;
  const IMG_NAME = /^[a-z0-9]{16,40}\.(png|jpg)$/;

  async function handle(action, a) {
    switch (action) {
      case "saveFile": download(a.name, a.mime, a.text); return { saved: true, name: a.name + " (in Downloads)" };
      case "openFile": {
        const f = await pickFile(".json,application/json,text/plain");
        if (!f) return { cancelled: true };
        if (f.size > 200 * 1024 * 1024) return { error: "That file is too large to be a backup." };
        return { text: await f.text(), name: f.name };
      }
      case "pickSound": {
        const f = await pickFile("audio/*,video/*");
        if (!f) return null;
        const m = f.name.match(SOUND_EXT);
        if (!m) return { error: "That file type isn't supported." };
        if (f.size > 300 * 1024 * 1024) return { error: "That file is too large (over 300 MB)." };
        const name = hex(12) + m[0].toLowerCase();
        await put("sounds", name, f);
        return { file: name, title: f.name.slice(0, 120), kind: VIDEO_EXT.test(f.name) ? "video" : "audio" };
      }
      case "saveImage": case "putImage": {
        const mm = /^data:image\/(png|jpeg);base64,/.exec(a.dataUrl || "");
        if (!mm || a.dataUrl.length > 17e6) return null;
        const name = action === "putImage" && IMG_NAME.test(a.name || "") ? a.name : hex(12) + (mm[1] === "png" ? ".png" : ".jpg");
        if (action === "putImage" && (await get("pictures", name))) return { name };
        await put("pictures", name, a.dataUrl);
        return { name };
      }
      case "getImage": return IMG_NAME.test(a.name || "") ? { dataUrl: (await get("pictures", a.name)) || null } : null;
      case "listImages": return { names: JSON.stringify(await keys("pictures")) };
      case "http": {
        const u = new URL(a.url);
        if (u.protocol !== "https:" || u.hostname !== "open.er-api.com") return { error: "not allowed" };
        const r = await fetch(u, { headers: { Accept: "application/json" } });
        return { status: r.status, text: await r.text() };
      }
    }
    return null;
  }

  /* ---------- window.Native ---------- */
  window.Native = {
    readData: () => cache,
    async readDataAsync() {
      try { cache = (await get("kv", "data")) ?? null; } catch (e) { console.error("storage unavailable", e); cache = null; }
      return cache;
    },
    writeData(s) { cache = s; chain = chain.then(() => put("kv", "data", s)).catch((e) => { console.error(e); window.App?.setStatus("Couldn't save — is the phone's storage full?"); }); },
    setSchedule(json) {
      try { schedule = JSON.parse(json).filter((e) => e && e.key && e.at > 0); } catch { schedule = []; }
      check();
    },
    openUrl(u) { window.open(u, "_blank", "noopener"); },
    openSettings(which) {
      if (which === "notifications" && "Notification" in window) Notification.requestPermission().then(sendPerms);
    },
    call(id, action, json) {
      let a = {};
      try { a = JSON.parse(json || "{}"); } catch {}
      handle(action, a).then((r) => native()?.resolve(id, JSON.stringify(r ?? null)), (e) => native()?.resolve(id, JSON.stringify({ error: String(e?.message || e) })));
    },
  };

  function sendPerms() {
    const n = "Notification" in window ? Notification.permission === "granted" : true;
    native()?.permissions(JSON.stringify({ notifications: n }));
  }

  /* ---------- start-up ---------- */
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((e) => console.warn("offline install failed", e));
  navigator.storage?.persist?.().catch(() => {});
  document.addEventListener("appready", () => {
    sendPerms();
    // A notification button pressed while the app was closed opens it as ?notif=done&task=…
    const q = new URLSearchParams(location.search);
    if (q.get("notif") && q.get("task")) { notifAction(q.get("notif"), q.get("task")); history.replaceState(null, "", location.pathname); }
    // Wording for the web version
    const note = [...document.querySelectorAll("#view-alarms p.small.muted")][0];
    if (note) note.textContent = "Alarms and reminders ring while Today's Tasks is open on the screen (Android doesn't let web apps ring when closed). Keep it open on a charger overnight for wake-up alarms.";
    // Phone Back button: close dialogs / return to Tasks before leaving the app.
    history.pushState({ tt: 1 }, "");
    window.addEventListener("popstate", () => {
      if (native()?.back()) history.pushState({ tt: 1 }, "");
      else history.back();
    });
  });
})();
