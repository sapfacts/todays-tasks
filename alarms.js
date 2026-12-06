"use strict";
// Alarms tab: list, editor, built-in tones, your own music/video files, ringing screen with snooze.
(function () {
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, "0");
  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const DISPLAY_DAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first
  const dayShort = (i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" }); // 2023-01-01 is a Sunday
  const dayNarrow = (i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" });
  const TONES = {
    chime: "Chime", gentle: "Gentle rise", bell: "Bell", beep: "Classic beep", digital: "Digital",
  };

  let alarms = [];
  let editingId = null; // null = closed, "" = new
  let draftSound = null;
  let previewing = null;

  /* ---------------- sound player ---------------- */
  // Tones are synthesised with Web Audio; files play from the app's own sounds folder.
  const PATTERNS = {
    chime: { period: 1.8, type: "sine", notes: [[523.25, 0, 0.6], [659.25, 0.2, 0.6], [783.99, 0.4, 1.0]] },
    gentle: { period: 2.8, type: "triangle", notes: [[392, 0, 0.7], [523.25, 0.7, 0.7], [659.25, 1.4, 1.1]] },
    bell: { period: 2.2, type: "sine", notes: [[880, 0, 1.8], [1760, 0, 0.9, 0.35], [2637, 0, 0.5, 0.15]] },
    beep: { period: 1.2, type: "square", gain: 0.35, notes: [[880, 0, 0.12], [880, 0.24, 0.12], [880, 0.48, 0.12]] },
    digital: { period: 1.0, type: "square", gain: 0.3, notes: [[2000, 0, 0.08], [2000, 0.16, 0.08]] },
  };
  let audioCtx = null;
  function tonePlayer(name, volume) {
    const p = PATTERNS[name] || PATTERNS.chime;
    audioCtx = audioCtx || new AudioContext();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const master = audioCtx.createGain();
    master.gain.value = volume * (p.gain || 0.6);
    master.connect(audioCtx.destination);
    let next = audioCtx.currentTime + 0.05;
    const schedule = () => {
      while (next < audioCtx.currentTime + 1.5) {
        for (const [f, at, dur, rel = 1] of p.notes) {
          const o = audioCtx.createOscillator(), g = audioCtx.createGain();
          o.type = p.type; o.frequency.value = f;
          const t0 = next + at;
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(rel, t0 + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          o.connect(g); g.connect(master);
          o.start(t0); o.stop(t0 + dur + 0.05);
        }
        next += p.period;
      }
    };
    schedule();
    const timer = setInterval(schedule, 400);
    return { stop() { clearInterval(timer); try { master.disconnect(); } catch {} } };
  }
  function filePlayer(sound, volume, videoEl) {
    const el = sound.kind === "video" && videoEl ? videoEl : new Audio();
    let fallback = null, stopped = false;
    el.src = window.api.mediaUrl ? window.api.mediaUrl(sound.file) : `tt-media://sound/${encodeURIComponent(sound.file)}`;
    el.loop = true;
    el.volume = volume;
    if (el === videoEl) videoEl.hidden = false;
    el.onerror = () => { if (!stopped && !fallback) fallback = tonePlayer("chime", volume); };
    el.play().catch(() => { if (!stopped && !fallback) fallback = tonePlayer("chime", volume); });
    return {
      stop() {
        stopped = true;
        el.pause(); el.removeAttribute("src"); el.load();
        if (el === videoEl) videoEl.hidden = true;
        fallback?.stop();
      },
    };
  }
  function startSound(sound, volume, videoEl) {
    return sound?.type === "file" && sound.file ? filePlayer(sound, volume, videoEl) : tonePlayer(sound?.tone || "chime", volume);
  }

  /* ---------------- scheduling helpers ---------------- */
  function nextRing(a, from = new Date()) {
    if (!a.enabled) return null;
    if (a.snoozeUntil && a.snoozeUntil > from.getTime()) return new Date(a.snoozeUntil);
    const [h, m] = a.time.split(":").map(Number);
    for (let i = 0; i <= 8; i++) {
      const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m, 0, 0);
      if (d <= from) continue;
      if (a.days.length ? a.days.includes(d.getDay()) : !a.onceDate || dateKey(d) === a.onceDate) return d;
    }
    return null;
  }
  function onceDateFor(time) {
    const [h, m] = time.split(":").map(Number);
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (d <= now) d.setDate(d.getDate() + 1);
    return dateKey(d);
  }
  function untilText(d) {
    const mins = Math.max(1, Math.round((d - Date.now()) / 60000));
    const days = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    return "in " + [days && `${days} d`, h && `${h} h`, (!days && m) && `${m} min`].filter(Boolean).join(" ");
  }
  function whenText(d) {
    const today = new Date(); const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
    const t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    if (dateKey(d) === dateKey(today)) return `today at ${t}`;
    if (dateKey(d) === dateKey(tmr)) return `tomorrow at ${t}`;
    return `${d.toLocaleDateString(undefined, { weekday: "long" })} at ${t}`;
  }
  function repeatText(days) {
    if (!days.length) return "Once";
    if (days.length === 7) return "Every day";
    const s = [...days].sort().join();
    if (s === "1,2,3,4,5") return "Weekdays";
    if (s === "0,6") return "Weekends";
    return DISPLAY_DAYS.filter((d) => days.includes(d)).map(dayShort).join(", ");
  }
  function soundName(s) {
    return s?.type === "file" ? (s.kind === "video" ? "🎬 " : "🎵 ") + (s.title || "Your file") : TONES[s?.tone] || "Chime";
  }

  /* ---------------- list ---------------- */
  function render() {
    const list = $("alarmList");
    list.replaceChildren();
    const sorted = [...alarms].sort((a, b) => a.time.localeCompare(b.time));
    if (!sorted.length) {
      const e = document.createElement("div"); e.className = "empty";
      const b = document.createElement("b"); b.textContent = "No alarms yet.";
      e.append(b, "Add one to wake up, take a break or never miss a call.");
      list.append(e);
    }
    for (const a of sorted) {
      const row = document.createElement("div");
      row.className = "list-row" + (a.enabled ? "" : " alarm-off");
      const time = document.createElement("div"); time.className = "alarm-time";
      const label = window.App.fmtTime(a.time);
      const m = /^(.*?)\s?([AaPp]\.?\s?[Mm]\.?)$/.exec(label);
      if (m) { time.append(m[1]); const s = document.createElement("small"); s.textContent = m[2]; time.append(s); } else time.textContent = label;
      const info = document.createElement("div"); info.className = "alarm-info grow";
      const l = document.createElement("div"); l.className = "lbl ellipsis"; l.textContent = a.label || "Alarm";
      const sub = document.createElement("div"); sub.className = "small muted ellipsis";
      const nr = nextRing(a);
      sub.textContent = [repeatText(a.days), nr ? (a.snoozeUntil > Date.now() ? "snoozed, rings " : "rings ") + untilText(nr) : null, soundName(a.sound)].filter(Boolean).join(" · ");
      info.append(l, sub);
      time.onclick = info.onclick = () => openEditor(a.id);
      const sw = document.createElement("input"); sw.type = "checkbox"; sw.className = "switch"; sw.checked = a.enabled;
      sw.setAttribute("aria-label", `Turn ${a.label || "alarm"} ${a.enabled ? "off" : "on"}`);
      sw.onchange = () => {
        a.enabled = sw.checked; a.snoozeUntil = 0;
        if (a.enabled && !a.days.length) a.onceDate = onceDateFor(a.time);
        save();
      };
      row.append(time, info, sw);
      list.append(row);
    }
    const upcoming = alarms.map((a) => ({ a, d: nextRing(a) })).filter((x) => x.d).sort((x, y) => x.d - y.d)[0];
    $("alarmNext").textContent = upcoming ? `Next: ${upcoming.a.label || "Alarm"}, ${whenText(upcoming.d)} (${untilText(upcoming.d)})` : alarms.length ? "All alarms are off" : "No alarms set";
    const on = alarms.filter((a) => a.enabled).length;
    $("alarmBadge").hidden = !on;
    $("alarmBadge").textContent = String(on);
  }
  function save() { window.api.setAlarms(alarms); render(); }

  /* ---------------- editor ---------------- */
  const dayBtns = {};
  for (const d of DISPLAY_DAYS) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "day"; b.textContent = dayNarrow(d); b.title = dayShort(d);
    b.onclick = () => { b.classList.toggle("on"); updateRepeatHint(); };
    dayBtns[d] = b; $("aDays").append(b);
  }
  const selectedDays = () => DISPLAY_DAYS.filter((d) => dayBtns[d].classList.contains("on"));
  const setDays = (days) => DISPLAY_DAYS.forEach((d) => dayBtns[d].classList.toggle("on", days.includes(d)));
  document.querySelectorAll(".quick-days [data-q]").forEach((b) => {
    b.onclick = () => {
      setDays({ once: [], daily: [0, 1, 2, 3, 4, 5, 6], weekdays: [1, 2, 3, 4, 5], weekends: [0, 6] }[b.dataset.q]);
      updateRepeatHint();
    };
  });
  function updateRepeatHint() {
    const time = $("aTime").value;
    if (!time) { $("aRepeatHint").textContent = ""; return; }
    const probe = { enabled: true, time, days: selectedDays(), onceDate: selectedDays().length ? null : onceDateFor(time), snoozeUntil: 0 };
    const d = nextRing(probe);
    $("aRepeatHint").textContent = d ? `${repeatText(probe.days)} · next rings ${whenText(d)}` : "";
  }
  $("aTime").addEventListener("input", updateRepeatHint);

  function fillSoundSelect(selected) {
    const sel = $("aSound"); sel.replaceChildren();
    const g1 = document.createElement("optgroup"); g1.label = "Tones";
    for (const [k, v] of Object.entries(TONES)) { const o = document.createElement("option"); o.value = "tone:" + k; o.textContent = v; g1.append(o); }
    sel.append(g1);
    const files = new Map();
    for (const a of alarms) if (a.sound?.type === "file") files.set(a.sound.file, a.sound);
    if (draftSound?.type === "file") files.set(draftSound.file, draftSound);
    if (files.size) {
      const g2 = document.createElement("optgroup"); g2.label = "Your files";
      for (const s of files.values()) { const o = document.createElement("option"); o.value = "file:" + s.file; o.textContent = soundName(s); g2.append(o); }
      sel.append(g2);
    }
    sel.value = selected?.type === "file" ? "file:" + selected.file : "tone:" + (selected?.tone || "chime");
    $("aFileName").textContent = selected?.type === "file" ? selected.title : "";
  }
  function soundFromSelect() {
    const v = $("aSound").value;
    if (v.startsWith("file:")) {
      const f = v.slice(5);
      if (draftSound?.file === f) return draftSound;
      return alarms.find((a) => a.sound?.file === f)?.sound || { type: "tone", tone: "chime" };
    }
    return { type: "tone", tone: v.slice(5) || "chime" };
  }
  $("aSound").addEventListener("change", () => { stopPreview(); const s = soundFromSelect(); $("aFileName").textContent = s.type === "file" ? s.title : ""; });
  $("aChoose").onclick = async () => {
    stopPreview();
    const r = await window.api.chooseSound();
    if (r?.error) { $("aFileName").textContent = r.error; return; }
    if (!r) return;
    draftSound = { type: "file", file: r.file, title: r.title, kind: r.kind };
    fillSoundSelect(draftSound);
  };
  function stopPreview() { previewing?.stop(); previewing = null; $("aPreview").textContent = "▶ Preview"; }
  $("aPreview").onclick = () => {
    if (previewing) return stopPreview();
    previewing = startSound(soundFromSelect(), Number($("aVolume").value), null);
    $("aPreview").textContent = "■ Stop";
  };
  $("aVolume").addEventListener("input", () => { if (previewing) { stopPreview(); $("aPreview").click(); } });

  function openEditor(id) {
    const a = id ? alarms.find((x) => x.id === id) : null;
    editingId = a ? a.id : "";
    draftSound = a?.sound?.type === "file" ? a.sound : null;
    $("alarmTitle").textContent = a ? "Edit alarm" : "New alarm";
    const now = new Date(); now.setMinutes(now.getMinutes() + 60 - (now.getMinutes() % 5));
    $("aTime").value = a ? a.time : `${pad(now.getHours())}:00`;
    $("aLabel").value = a ? a.label : "";
    setDays(a ? a.days : []);
    fillSoundSelect(a ? a.sound : { type: "tone", tone: "chime" });
    $("aVolume").value = String(a ? a.volume : 0.8);
    $("aSnooze").value = String(a ? a.snoozeMin : 10);
    $("aDelete").hidden = !a;
    updateRepeatHint();
    $("alarmEditor").hidden = false;
    $("aTime").focus();
  }
  function closeEditor() { stopPreview(); editingId = null; $("alarmEditor").hidden = true; }

  $("alarmNew").onclick = () => openEditor(null);
  $("aCancel").onclick = closeEditor;
  $("aDelete").onclick = () => { alarms = alarms.filter((a) => a.id !== editingId); closeEditor(); save(); };
  $("alarmEditor").addEventListener("mousedown", (e) => { if (e.target === $("alarmEditor")) closeEditor(); });
  $("alarmForm").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeEditor(); } });
  $("alarmForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const time = $("aTime").value;
    if (!/^\d{2}:\d{2}$/.test(time)) { $("aTime").focus(); return; }
    const days = selectedDays();
    const fields = {
      time, days,
      label: $("aLabel").value.trim().slice(0, 80),
      sound: soundFromSelect(),
      volume: Math.max(0.05, Math.min(1, Number($("aVolume").value) || 0.8)),
      snoozeMin: Number($("aSnooze").value) || 10,
      enabled: true, snoozeUntil: 0,
      onceDate: days.length ? null : onceDateFor(time),
    };
    const existing = alarms.find((a) => a.id === editingId);
    if (existing) Object.assign(existing, fields);
    else alarms.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), lastFired: "", ...fields });
    closeEditor();
    save();
  });

  /* ---------------- ringing ---------------- */
  let ringing = null; // { alarm, player, timer }
  function stopRinging() {
    if (!ringing) return null;
    ringing.player.stop();
    clearTimeout(ringing.timer);
    clearInterval(ringing.clock);
    const a = ringing.alarm;
    ringing = null;
    $("ringOverlay").hidden = true;
    return a;
  }
  function ring(a) {
    const prev = stopRinging();
    if (prev) window.api.alarmDone(prev.id, false);
    stopPreview();
    $("ringLabel").textContent = a.label || "Alarm";
    const tick = () => { $("ringTime").textContent = new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
    tick();
    $("ringSnooze").textContent = `Snooze ${a.snoozeMin} min`;
    $("ringMore").textContent = soundName(a.sound);
    $("ringOverlay").hidden = false;
    const player = startSound(a.sound, a.volume, $("ringVideo"));
    ringing = {
      alarm: a, player,
      clock: setInterval(tick, 5000),
      // Stop by itself after 10 minutes so it doesn't play all day.
      timer: setTimeout(() => { const x = stopRinging(); if (x) window.api.alarmDone(x.id, true); }, 10 * 60000),
    };
    $("ringStop").focus();
  }
  $("ringStop").onclick = () => { const a = stopRinging(); if (a) window.api.alarmDone(a.id, false); };
  $("ringSnooze").onclick = () => { const a = stopRinging(); if (a) window.api.alarmSnooze(a.id, a.snoozeMin); };
  $("ringOverlay").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); $("ringStop").click(); } });

  /* ---------------- wiring ---------------- */
  window.api.onAlarmRing((a) => ring(a));
  window.api.onAlarmsChanged((list) => { alarms = Array.isArray(list) ? list.map((a) => ({ ...a, days: [...a.days] })) : []; if (editingId === null) render(); });
  document.addEventListener("appready", (e) => { alarms = (e.detail.alarms || []).map((a) => ({ ...a, days: [...a.days] })); render(); });
  setInterval(() => { if (window.App.view === "alarms" && editingId === null) render(); }, 30000);
  document.addEventListener("viewchange", (e) => { if (e.detail === "alarms") render(); });
  window.Alarms = { ring, nextRing, get list() { return alarms; } };
})();
