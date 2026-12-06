"use strict";
// World clock tab: your cities with live time, day/night, offset from you, and a slider to compare times.
(function () {
  const $ = (id) => document.getElementById(id);
  const LOCAL_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const ZONES = (() => { try { return Intl.supportedValuesOf("timeZone"); } catch { return [...new Set(window.CITY_LIST.map((c) => c[2]))]; } })();
  const cityOf = (tz) => tz === "UTC" ? "UTC" : tz.split("/").pop().replace(/_/g, " ");
  // "Austin, TX" for the US and Canada, "Paris, France" elsewhere.
  const regionShort = (region) => region.replace(/\s*\(no DST\)/, "").replace(/, (USA|Canada)$/, "");
  const cityLabel = (c) => `${c[0]}, ${regionShort(c[1])}`;

  // Lookup options: cities first (with their zone, abbreviation and difference from you), then every IANA zone.
  const options = new Map();   // label -> { tz, city? }
  for (const c of window.CITY_LIST) options.set(cityLabel(c), { tz: c[2], city: c });
  options.set("UTC", { tz: "UTC" });
  for (const tz of ZONES) { const label = `${cityOf(tz)} (${tz})`; if (!options.has(label)) options.set(label, { tz }); }
  const byName = new Map(); // plain city name -> first matching entry
  for (const c of window.CITY_LIST) if (!byName.has(c[0].toLowerCase())) byName.set(c[0].toLowerCase(), c);

  function utcText(mins) {
    if (!mins) return "UTC±0";
    const a = Math.abs(mins), h = Math.floor(a / 60), m = a % 60;
    return `UTC${mins > 0 ? "+" : "−"}${h}${m ? ":" + String(m).padStart(2, "0") : ""}`;
  }
  function hoursText(mins) {
    if (mins === 0) return "same time as you";
    const a = Math.abs(mins), h = Math.floor(a / 60), m = a % 60;
    return `${h}${m ? ":" + String(m).padStart(2, "0") : ""} h ${mins > 0 ? "ahead" : "behind"}`;
  }
  function zoneName(tz, at, style) {
    try { return new Intl.DateTimeFormat(undefined, { timeZone: tz, timeZoneName: style }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value || ""; } catch { return ""; }
  }
  // Everything shown about a zone: long name, abbreviation, UTC offset and hours from you.
  function zoneInfo(tz, at = new Date()) {
    const off = offsetMinutes(tz, at), diff = off - offsetMinutes(LOCAL_TZ, at);
    let long = zoneName(tz, at, "longGeneric") || zoneName(tz, at, "long");
    let abbr = zoneName(tz, at, "short");
    if (/^(GMT|UTC)[+−-]/.test(abbr)) abbr = "";
    return { tz, off, diff, long, abbr, utc: utcText(off), hours: hoursText(diff) };
  }
  function fillLookup() {
    const now = new Date();
    const cache = new Map();
    const info = (tz) => { if (!cache.has(tz)) cache.set(tz, zoneInfo(tz, now)); return cache.get(tz); };
    const frag = document.createDocumentFragment();
    for (const [label, o] of options) {
      const z = info(o.tz);
      const opt = document.createElement("option"); opt.value = label;
      opt.label = `${o.city ? o.tz + " · " : ""}${z.long}${z.abbr && z.abbr !== z.utc ? " (" + z.abbr + ")" : ""} · ${z.utc} · ${z.hours}`;
      frag.append(opt);
    }
    $("tzList").replaceChildren(frag);
  }
  // Built when first needed (it formats ~420 time zones), then refreshed when the box gets focus, at most once a minute.
  let filledAt = 0;
  const fillSoon = () => { if (Date.now() - filledAt > 60000) { filledAt = Date.now(); fillLookup(); } };
  $("clockSearch").addEventListener("focus", fillSoon);
  $("clockSearch").addEventListener("pointerdown", fillSoon);
  function showPreview() {
    const box = $("clockPreview"), r = resolve($("clockSearch").value);
    if (!r || !$("clockSearch").value.trim()) { box.hidden = true; return; }
    const z = zoneInfo(r.tz);
    const time = new Date().toLocaleTimeString(undefined, { timeZone: r.tz, hour: "numeric", minute: "2-digit" });
    box.replaceChildren();
    const b = document.createElement("b"); b.textContent = r.label;
    box.append(b, ` · ${time} · ${r.tz} · ${z.long}${z.abbr && z.abbr !== z.utc ? " (" + z.abbr + ")" : ""} · ${z.utc} · `);
    const d = document.createElement("span"); d.className = "pv-diff" + (z.diff ? "" : " same"); d.textContent = z.hours; box.append(d);
    box.hidden = false;
  }

  function resolve(input) {
    const q = input.trim();
    if (!q) return null;
    const lower = q.toLowerCase();
    const strip = (label) => label.replace(/\s*\(.*\)$/, "");
    if (options.has(q)) return { tz: options.get(q).tz, label: strip(q) };
    for (const [label, o] of options) if (label.toLowerCase() === lower) return { tz: o.tz, label: strip(label) };
    if (byName.has(lower)) { const c = byName.get(lower); return { tz: c[2], label: cityLabel(c) }; }
    const zone = ZONES.find((z) => z.toLowerCase() === lower || cityOf(z).toLowerCase() === lower);
    if (zone) return { tz: zone, label: cityOf(zone) };
    for (const [label, o] of options) if (label.toLowerCase().startsWith(lower)) return { tz: o.tz, label: strip(label) };
    return null;
  }

  const clocks = () => (Array.isArray(window.App.settings.clocks) ? window.App.settings.clocks : []);
  function setClocks(list) { window.App.saveSettings({ clocks: list }); fillZoneSelect(); render(); renderChecked(); }

  function offsetMinutes(tz, at) {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
      .formatToParts(at).reduce((o, p) => (o[p.type] = p.value, o), {});
    const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
    return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
  }
  function diffText(mins) {
    if (mins === 0) return "Same time as you";
    const a = Math.abs(mins), h = Math.floor(a / 60), m = a % 60;
    return `${h}${m ? ":" + String(m).padStart(2, "0") : ""} h ${mins > 0 ? "ahead" : "behind"}`;
  }

  // Compare mode: null = live "now"; otherwise a fixed moment (ms since epoch) chosen with the date/time controls.
  let fixedAt = null;
  const pad = (n) => String(n).padStart(2, "0");
  const refZone = () => $("cmpZone").value || LOCAL_TZ;
  function wallParts(tz, at) {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(at).reduce((o, x) => (o[x.type] = x.value, o), {});
    return { date: `${p.year}-${p.month}-${p.day}`, minutes: (+p.hour % 24) * 60 + +p.minute };
  }
  // The moment when the clock in `tz` shows `date` at `minutes` past midnight (handles daylight saving).
  function wallToInstant(date, minutes, tz) {
    const [y, m, d] = date.split("-").map(Number);
    const guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
    let t = guess - offsetMinutes(tz, new Date(guess)) * 60000;
    t = guess - offsetMinutes(tz, new Date(t)) * 60000;
    return t;
  }
  function syncControls(at) {
    const { date, minutes } = wallParts(refZone(), at);
    $("cmpDate").value = date;
    $("cmpTime").value = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
    $("compareSlider").value = String(Math.round(minutes / 15) % 96);
  }
  function setFixedFromControls(minutesOverride) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test($("cmpDate").value) ? $("cmpDate").value : wallParts(refZone(), new Date()).date;
    let minutes = minutesOverride;
    if (minutes === undefined) {
      const [hh, mm] = ($("cmpTime").value || "09:00").split(":").map(Number);
      minutes = hh * 60 + mm;
    }
    fixedAt = wallToInstant(date, minutes, refZone());
    render();
  }
  function fillZoneSelect() {
    const sel = $("cmpZone"), keep = sel.value;
    sel.replaceChildren();
    const add = (tz, label) => { const o = document.createElement("option"); o.value = tz; o.textContent = label; sel.append(o); };
    add(LOCAL_TZ, `Your time (${cityOf(LOCAL_TZ)})`);
    const seen = new Set([LOCAL_TZ]);
    for (const c of clocks()) if (!seen.has(c.tz)) { seen.add(c.tz); add(c.tz, c.label || cityOf(c.tz)); }
    sel.value = seen.has(keep) ? keep : LOCAL_TZ;
  }

  function render() {
    const at = new Date(fixedAt ?? Date.now());
    const shift = fixedAt === null ? 0 : 1;
    const localOff = offsetMinutes(LOCAL_TZ, at);
    $("clockLocal").textContent = `Your time zone: ${cityOf(LOCAL_TZ)} (${LOCAL_TZ})`;
    if (fixedAt === null) {
      $("compareLabel").textContent = "Now";
      if (document.activeElement?.closest?.(".compare") == null) syncControls(at);
    } else {
      const zoneName = $("cmpZone").selectedOptions[0]?.textContent || "your time";
      $("compareLabel").textContent = at.toLocaleString(undefined, { timeZone: refZone(), weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " · " + zoneName;
    }
    $("compareReset").hidden = fixedAt === null;
    document.querySelector(".compare").classList.toggle("fixed", fixedAt !== null);
    document.querySelectorAll("table.chk tr").forEach((tr, i) => { if (i) tr.classList.toggle("cur", fixedAt !== null && checked[i - 1] && Math.round(fixedAt / 60000) * 60000 === checked[i - 1].at); });

    const list = $("clockList"); list.replaceChildren();
    const rows = [{ tz: LOCAL_TZ, label: "Your time · " + cityOf(LOCAL_TZ), local: true }, ...clocks()];
    rows.forEach((c, idx) => {
      let time, date, hour, abbr;
      try {
        time = at.toLocaleTimeString(undefined, { timeZone: c.tz, hour: "numeric", minute: "2-digit", ...(shift === 0 ? { second: "2-digit" } : {}) });
        date = at.toLocaleDateString(undefined, { timeZone: c.tz, weekday: "short", month: "short", day: "numeric" });
        hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: c.tz, hour: "numeric", hourCycle: "h23" }).format(at));
        abbr = new Intl.DateTimeFormat(undefined, { timeZone: c.tz, timeZoneName: "short" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value || "";
      } catch { return; }
      const row = document.createElement("div"); row.className = "list-row clock-row";
      const dn = document.createElement("div"); const isDay = hour >= 7 && hour < 19;
      dn.className = "dn " + (isDay ? "day" : "night"); dn.textContent = isDay ? "☀" : "☾"; dn.title = isDay ? "Daytime" : "Night-time";
      const info = document.createElement("div"); info.className = "grow";
      const city = document.createElement("div"); city.className = "city ellipsis"; city.textContent = c.label || cityOf(c.tz);
      const sub = document.createElement("div"); sub.className = "sub ellipsis";
      const utc = utcText(offsetMinutes(c.tz, at));
      if (/^(GMT|UTC)[+−-]/.test(abbr)) abbr = utc;
      sub.textContent = c.local ? `${date} · ${abbr}${abbr !== utc ? " · " + utc : ""}` : `${date} · ${abbr}${abbr !== utc ? " · " + utc : ""} · ${diffText(offsetMinutes(c.tz, at) - localOff)}`;
      if (!c.local && (hour < 8 || hour >= 18)) sub.textContent += " · outside office hours";
      info.append(city, sub);
      const tm = document.createElement("div"); tm.className = "tm";
      const m = /^(.*?)\s?([AaPp]\.?\s?[Mm]\.?)$/.exec(time);
      if (m) { tm.append(m[1]); const s = document.createElement("small"); s.textContent = m[2]; tm.append(s); } else tm.textContent = time;
      row.append(dn, info, tm);
      if (!c.local) {
        const x = document.createElement("button"); x.className = "icon-btn x"; x.title = "Remove"; x.setAttribute("aria-label", `Remove ${c.label}`);
        x.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
        x.style.opacity = "";
        x.onclick = () => setClocks(clocks().filter((_, i) => i !== idx - 1));
        row.append(x);
      }
      list.append(row);
    });
    renderMap(at);
  }

  $("clockAddForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const r = resolve($("clockSearch").value);
    const hint = $("clockHint");
    if (!r) { hint.hidden = false; hint.textContent = "Couldn't find that city or time zone. Try a nearby big city or pick from the list."; return; }
    if (clocks().some((c) => c.tz === r.tz && c.label === r.label)) { hint.hidden = false; hint.textContent = `${r.label} is already in your list.`; return; }
    hint.hidden = true;
    $("clockSearch").value = ""; $("clockPreview").hidden = true;
    setClocks([...clocks(), { tz: r.tz, label: r.label }].slice(0, 40));
  });
  $("clockSearch").addEventListener("input", () => { $("clockHint").hidden = true; showPreview(); });
  /* ---------- checked times (session only, never saved) ---------- */
  let checked = []; // [{ at: ms, ref: tz }]
  function addChecked(at = fixedAt ?? Date.now()) {
    const ms = Math.round(at / 60000) * 60000;
    checked = [{ at: ms, ref: refZone() }, ...checked.filter((c) => c.at !== ms)].slice(0, 30);
    renderChecked();
  }
  function renderChecked() {
    const box = $("chkTable"); box.replaceChildren();
    $("chkClear").hidden = !checked.length;
    if (!checked.length) {
      const e = document.createElement("div"); e.className = "empty small";
      e.textContent = "Pick a date and time above, then press 📌 Add this time to keep it here and compare it across all your time zones.";
      box.append(e); return;
    }
    const zones = [{ tz: LOCAL_TZ, label: "You · " + cityOf(LOCAL_TZ) }, ...clocks().filter((c, i, a) => a.findIndex((x) => x.tz === c.tz && x.label === c.label) === i)];
    const table = document.createElement("table"); table.className = "chk";
    const head = document.createElement("tr");
    for (const z of zones) { const th = document.createElement("th"); th.textContent = z.label || cityOf(z.tz); head.append(th); }
    head.append(document.createElement("th"));
    table.append(head);
    for (const c of checked) {
      const tr = document.createElement("tr");
      if (fixedAt !== null && Math.round(fixedAt / 60000) * 60000 === c.at) tr.className = "cur";
      const at = new Date(c.at);
      const localDay = wallParts(LOCAL_TZ, at).date;
      for (const z of zones) {
        const td = document.createElement("td");
        let time = "", date = "", hour = 12;
        try {
          time = at.toLocaleTimeString(undefined, { timeZone: z.tz, hour: "numeric", minute: "2-digit" });
          date = at.toLocaleDateString(undefined, { timeZone: z.tz, weekday: "short", month: "short", day: "numeric" });
          hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: z.tz, hour: "numeric", hourCycle: "h23" }).format(at));
        } catch { continue; }
        const b = document.createElement("b"); b.textContent = time;
        const sm = document.createElement("small");
        const zDay = wallParts(z.tz, at).date;
        sm.textContent = date + (zDay !== localDay ? (zDay > localDay ? " (+1 day)" : " (−1 day)") : "");
        td.append(b, sm);
        if (hour < 7 || hour >= 21) td.className = "night"; else if (hour < 8 || hour >= 18) td.className = "off";
        td.title = hour < 8 || hour >= 18 ? "Outside office hours (8 AM–6 PM)" : "Within office hours";
        tr.append(td);
      }
      const xtd = document.createElement("td");
      const x = document.createElement("button"); x.className = "icon-btn x"; x.title = "Remove"; x.setAttribute("aria-label", "Remove this time");
      x.innerHTML = '<svg width="12" height="12" viewBox="0 0 14 14"><path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
      x.onclick = (e) => { e.stopPropagation(); checked = checked.filter((y) => y !== c); renderChecked(); };
      xtd.append(x); tr.append(xtd);
      tr.onclick = () => { fixedAt = c.at; syncControls(new Date(c.at)); render(); };
      tr.title = "Show this time above";
      table.append(tr);
    }
    box.append(table);
  }
  // Times are only added when you choose to pin them (not on every slider or date change).
  function pin(btn) {
    addChecked();
    const old = btn.dataset.text || (btn.dataset.text = btn.textContent);
    btn.textContent = "✓ Added"; btn.disabled = true;
    setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 900);
  }
  $("chkAdd").onclick = () => pin($("chkAdd"));
  $("cmpPin").onclick = () => pin($("cmpPin"));
  $("chkClear").onclick = () => { checked = []; renderChecked(); };

  $("compareSlider").addEventListener("input", (e) => {
    const minutes = Number(e.target.value) * 15;
    $("cmpTime").value = `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
    setFixedFromControls(minutes);
  });
  $("cmpDate").addEventListener("change", () => setFixedFromControls());
  $("cmpTime").addEventListener("change", () => setFixedFromControls());
  const stepDay = (n) => {
    const base = /^\d{4}-\d{2}-\d{2}$/.test($("cmpDate").value) ? $("cmpDate").value : wallParts(refZone(), new Date()).date;
    const [y, m, d] = base.split("-").map(Number);
    const nd = new Date(Date.UTC(y, m - 1, d + n));
    $("cmpDate").value = `${nd.getUTCFullYear()}-${pad(nd.getUTCMonth() + 1)}-${pad(nd.getUTCDate())}`;
    setFixedFromControls();
  };
  $("cmpPrevDay").onclick = () => stepDay(-1);
  $("cmpNextDay").onclick = () => stepDay(1);
  // Changing whose time you're setting keeps the same moment and re-expresses it in that zone.
  $("cmpZone").addEventListener("change", () => { syncControls(new Date(fixedAt ?? Date.now())); render(); });
  $("compareReset").onclick = () => { fixedAt = null; syncControls(new Date()); render(); };

  /* ---------- world map: time zone bands, day/night, cities, hover details ---------- */
  const MAP = window.WORLD_MAP;
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const mx = (lon) => ((lon + 180) / 360) * MAP.W;
  const my = (lat) => ((MAP.TOP - lat) / 360) * MAP.W;
  const rad = Math.PI / 180;
  let mapBuilt = false, mapKey = "", mapAt = new Date(), points = [], hoverPt = null;
  const showAllCities = () => window.App.settings.mapAll !== false;

  // Where on the map a clock goes: a known city, else the zone's main city from the tz database.
  function coordsFor(tz, label) {
    const l = (label || "").toLowerCase();
    const c = window.CITY_LIST.find((x) => cityLabel(x).toLowerCase() === l) || window.CITY_LIST.find((x) => x[0].toLowerCase() === l && x[2] === tz);
    if (c) return { lat: c[3], lon: c[4], name: c[0], region: c[1] };
    const z = MAP.zones[tz];
    if (z) return { lat: z[0], lon: z[1], name: label || cityOf(tz), region: z[2] };
    const c2 = window.CITY_LIST.find((x) => x[2] === tz);
    return c2 ? { lat: c2[3], lon: c2[4], name: label || c2[0], region: c2[1] } : null;
  }
  // Sun position (low-precision almanac formulas; plenty for a map).
  function subsolar(at) {
    const d = at.getTime() / 86400000 - 10957.5;
    const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
    const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
    const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad, dec = Math.asin(Math.sin(e) * Math.sin(L)) / rad;
    const gmst = 280.46061837 + 360.98564736629 * d;
    let lon = ((ra - gmst) % 360 + 540) % 360 - 180;
    return { lat: dec, lon };
  }
  function nightPath(at) {
    const s = subsolar(at), dec = Math.abs(s.lat) < 0.1 ? 0.1 * Math.sign(s.lat || 1) : s.lat;
    let d = "";
    for (let lon = -180; lon <= 180; lon += 2) {
      const lat = Math.atan(-Math.cos((lon - s.lon) * rad) / Math.tan(dec * rad)) / rad;
      d += (lon === -180 ? "M" : "L") + mx(lon).toFixed(1) + " " + my(lat).toFixed(1);
    }
    const edge = dec > 0 ? my(-90) : my(90);   // night is on the side away from the lit pole
    return { d: d + `L${MAP.W} ${edge.toFixed(1)}L0 ${edge.toFixed(1)}Z`, sun: s };
  }
  function buildMap() {
    const svg = $("worldMap");
    svg.setAttribute("viewBox", `0 0 ${MAP.W} ${MAP.H}`);
    svg.replaceChildren();
    svg.append(svgEl("rect", { class: "m-sea", x: 0, y: 0, width: MAP.W, height: MAP.H }));
    const bands = svgEl("g", { class: "m-bands" });
    const localBand = Math.round(offsetMinutes(LOCAL_TZ, new Date()) / 60);
    for (let k = -12; k <= 12; k++) {
      const x0 = Math.max(0, mx(k * 15 - 7.5)), x1 = Math.min(MAP.W, mx(k * 15 + 7.5));
      bands.append(svgEl("rect", { x: x0, y: 0, width: x1 - x0, height: MAP.H, class: (k === localBand ? "you " : "") + (k % 2 ? "odd" : "even") }));
    }
    svg.append(bands);
    svg.append(svgEl("path", { class: "m-land", d: MAP.land }));
    svg.append(svgEl("path", { class: "m-border", d: MAP.borders }));
    svg.append(svgEl("path", { class: "m-night", id: "mapNight" }));
    const labels = svgEl("g", { class: "m-blabels" });
    for (let k = -12; k <= 12; k++) {
      const t = svgEl("text", { x: Math.min(MAP.W - 18, Math.max(18, mx(k * 15))), y: MAP.H - 8, class: k === localBand ? "you" : "" });
      t.textContent = k === 0 ? "0" : (k > 0 ? "+" : "−") + Math.abs(k);
      labels.append(t);
    }
    svg.append(labels);
    svg.append(svgEl("g", { id: "mapSun" }));
    svg.append(svgEl("g", { id: "mapDots" }));
    svg.append(svgEl("g", { id: "mapLabels" }));
    svg.append(svgEl("circle", { id: "mapHover", r: 13, class: "m-hover", cx: -20, cy: -20 }));
    mapBuilt = true;
  }
  function renderMap(at) {
    if (!MAP || !$("worldMap")) return;
    mapAt = at;
    if (!mapBuilt) buildMap();
    const key = Math.floor(at.getTime() / 60000) + "|" + JSON.stringify(clocks()) + "|" + showAllCities();
    if (key !== mapKey) {
      mapKey = key;
      const n = nightPath(at);
      $("mapNight").setAttribute("d", n.d);
      const sun = $("mapSun"); sun.replaceChildren();
      if (n.sun.lat <= MAP.TOP && n.sun.lat >= MAP.BOT) {
        sun.append(svgEl("circle", { cx: mx(n.sun.lon), cy: my(n.sun.lat), r: 11, class: "m-sun" }));
        const st = svgEl("title"); st.textContent = "Where the sun is overhead"; sun.append(st);
      }
      points = [];
      const dots = $("mapDots"), labels = $("mapLabels");
      dots.replaceChildren(); labels.replaceChildren();
      const mine = new Map();   // "lat,lon" -> clock
      const local = coordsFor(LOCAL_TZ, "");
      if (local) mine.set(`${local.lat},${local.lon}`, { ...local, tz: LOCAL_TZ, you: true, name: local.name });
      for (const c of clocks()) { const p = coordsFor(c.tz, c.label); if (p) mine.set(`${p.lat},${p.lon}`, { ...p, tz: c.tz, name: c.label || p.name, mine: true }); }
      if (showAllCities()) for (const c of window.CITY_LIST) {
        const k = `${c[3]},${c[4]}`;
        if (mine.has(k)) continue;
        const p = { lat: c[3], lon: c[4], name: c[0], region: c[1], tz: c[2], label: cityLabel(c) };
        dots.append(svgEl("circle", { cx: mx(p.lon), cy: my(p.lat), r: 4, class: "m-city" }));
        points.push(p);
      }
      for (const p of mine.values()) {
        const x = mx(p.lon), y = my(p.lat);
        dots.append(svgEl("circle", { cx: x, cy: y, r: p.you ? 9 : 8, class: p.you ? "m-you" : "m-mine" }));
        const time = at.toLocaleTimeString(undefined, { timeZone: p.tz, hour: "numeric", minute: "2-digit" });
        const right = x > MAP.W - 260;
        const t = svgEl("text", { x: right ? x - 13 : x + 13, y: y + 7, class: "m-label" + (p.you ? " you" : ""), "text-anchor": right ? "end" : "start" });
        t.textContent = `${p.you ? "You · " : ""}${p.name} ${time}`;
        labels.append(t);
        points.push(p);
      }
    }
    if (hoverPt && !$("mapTip").hidden) showTip(hoverPt.p, hoverPt.e, hoverPt.band);
  }
  function svgPoint(e) {
    const svg = $("worldMap"), pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  }
  function showTip(p, e, band) {
    const tip = $("mapTip"); tip.replaceChildren();
    const add = (cls, text) => { const d = document.createElement("div"); d.className = cls; d.textContent = text; tip.append(d); return d; };
    const at = mapAt;
    if (p) {
      const z = zoneInfo(p.tz, at);
      const h = add("tt-city", p.name); if (p.region && !p.name.includes(", ")) { const r = document.createElement("span"); r.textContent = " · " + p.region.replace(/\s*\(no DST\)/, ""); h.append(r); }
      const tm = add("tt-time", at.toLocaleTimeString(undefined, { timeZone: p.tz, hour: "numeric", minute: "2-digit" }));
      const sm = document.createElement("small"); sm.textContent = " " + at.toLocaleDateString(undefined, { timeZone: p.tz, weekday: "short", month: "short", day: "numeric" }); tm.append(sm);
      add("tt-line", p.tz);
      add("tt-line", `${z.long}${z.abbr && z.abbr !== z.utc ? " (" + z.abbr + ")" : ""} · ${z.utc}`);
      add("tt-diff" + (z.diff ? "" : " same"), p.you ? "Your time zone" : z.hours.charAt(0).toUpperCase() + z.hours.slice(1));
      add("tt-hint", p.you ? "" : p.mine ? "In your clocks" : "Click to add to your clocks");
      $("mapHover").setAttribute("cx", mx(p.lon)); $("mapHover").setAttribute("cy", my(p.lat));
    } else {
      const off = band * 60, utc = new Date(at.getTime() + off * 60000);
      const time = utc.toLocaleTimeString(undefined, { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
      add("tt-city", `Time zone band ${utcText(off)}`);
      add("tt-time", time);
      add("tt-diff" + (off === offsetMinutes(LOCAL_TZ, at) ? " same" : ""), hoursText(off - offsetMinutes(LOCAL_TZ, at)).replace(/^./, (c) => c.toUpperCase()));
      add("tt-hint", "Nominal 15° band — real borders vary. Point at a city for its exact time.");
      $("mapHover").setAttribute("cx", -20);
    }
    tip.hidden = false;
    const wrap = $("mapWrap").getBoundingClientRect();
    let x = e.clientX - wrap.left + 14, y = e.clientY - wrap.top + 14;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    if (x + tw > wrap.width - 4) x = e.clientX - wrap.left - tw - 14;
    if (y + th > wrap.height - 4) y = Math.max(4, e.clientY - wrap.top - th - 14);
    tip.style.left = Math.max(4, x) + "px"; tip.style.top = y + "px";
  }
  function nearest(e) {
    const q = svgPoint(e);
    let best = null, bd = Infinity;
    for (const p of points) {
      const dx = mx(p.lon) - q.x, dy = my(p.lat) - q.y, d = dx * dx + dy * dy - (p.mine || p.you ? 150 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return { p: Math.sqrt(Math.max(0, bd)) <= 40 ? best : null, band: Math.max(-12, Math.min(12, Math.round((q.x / MAP.W * 360 - 180) / 15))), q };
  }
  $("worldMap").addEventListener("pointermove", (e) => {
    const n = nearest(e);
    hoverPt = { p: n.p, e: { clientX: e.clientX, clientY: e.clientY }, band: n.band };
    $("worldMap").style.cursor = n.p && !n.p.mine && !n.p.you ? "pointer" : "default";
    showTip(n.p, e, n.band);
  });
  $("worldMap").addEventListener("pointerleave", () => { hoverPt = null; $("mapTip").hidden = true; $("mapHover").setAttribute("cx", -20); });
  $("worldMap").addEventListener("click", (e) => {
    const { p } = nearest(e);
    if (!p || p.mine || p.you) return;
    const label = p.label || p.name;
    if (clocks().some((c) => c.tz === p.tz && c.label === label)) return;
    setClocks([...clocks(), { tz: p.tz, label }].slice(0, 40));
    mapKey = "";
  });
  $("mapAll").checked = true;
  $("mapAll").addEventListener("change", () => { window.App.saveSettings({ mapAll: $("mapAll").checked }); mapKey = ""; render(); });
  document.addEventListener("appready", () => { $("mapAll").checked = showAllCities(); });

  let timer = null;
  document.addEventListener("viewchange", (e) => {
    clearInterval(timer);
    if (e.detail === "clock") { fillSoon(); render(); timer = setInterval(() => { if (fixedAt === null) render(); }, 1000); }
  });
  // The clock list and map are drawn when the World clock tab is opened, not at start-up.
  document.addEventListener("appready", () => { fillZoneSelect(); renderChecked(); if (window.App.view === "clock") { fillSoon(); render(); } });
  window.Clock = { wallToInstant, offsetMinutes, get fixedAt() { return fixedAt; } };
})();
