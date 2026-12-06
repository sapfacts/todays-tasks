"use strict";
// Developer & computer tools for the Convert tab. Everything runs locally; nothing is sent anywhere.
(function () {
  /* ---------------- tiny DOM helpers ---------------- */
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") e.className = v;
      else if (k === "on") for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn);
      else if (k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
    return e;
  }
  const field = (label, control, extra) => el("label", { class: "dv-field" }, el("span", {}, label), control, extra || null);
  const select = (options, value) => {
    const s = el("select", { class: "input" });
    for (const [v, l] of options) s.append(el("option", { value: v, textContent: l }));
    if (value !== undefined) s.value = value;
    return s;
  };
  function copyBtn(get) {
    const b = el("button", { type: "button", class: "btn soft dv-copy", textContent: "Copy" });
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(typeof get === "function" ? get() : get); b.textContent = "Copied"; }
      catch { b.textContent = "Couldn't copy"; }
      setTimeout(() => { b.textContent = "Copy"; }, 1200);
    };
    return b;
  }
  // Renders [label, value] rows, each with a Copy button.
  function rows(container, list) {
    container.replaceChildren();
    for (const r of list) {
      if (!r) continue;
      if (r.heading) { container.append(el("div", { class: "dv-sub", textContent: r.heading })); continue; }
      const [label, value, note] = r;
      const v = String(value ?? "");
      container.append(el("div", { class: "dv-row" },
        el("div", { class: "dv-k", textContent: label }),
        el("div", { class: "dv-v mono", textContent: v || "–" }, note ? el("small", { textContent: note }) : null),
        v ? copyBtn(v) : el("span")));
    }
  }
  const msg = (box, text, bad = true) => box.replaceChildren(el("div", { class: "dv-msg" + (bad ? " bad" : ""), textContent: text }));
  const utf8 = (s) => new TextEncoder().encode(s);
  const fromUtf8 = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
  const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  const pad = (n, w = 2) => String(n).padStart(w, "0");

  /* ================= 1. Epoch / Unix time ================= */
  const EPOCH_FILETIME_MS = 11644473600000n; // 1601-01-01 -> 1970-01-01
  const EPOCH_TICKS_MS = 62135596800000n;   // 0001-01-01 -> 1970-01-01
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 86400000 + 1) / 7);
  }
  function relative(ms) {
    const diff = (ms - Date.now()) / 1000, a = Math.abs(diff);
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
    const units = [["year", 31557600], ["month", 2629800], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]];
    for (const [u, s] of units) if (a >= s || u === "second") return rtf.format(Math.round(diff / s), u);
  }
  // Returns { ns: BigInt nanoseconds since 1970 } from what was typed.
  function parseEpoch(raw, mode) {
    const s = raw.trim().replace(/[_,\s](?=\d)/g, "");
    if (!s) return null;
    const isNum = /^-?\d+(\.\d+)?$/.test(s);
    const num = (scaleNs) => {
      const [i, f = ""] = s.replace("-", "").split(".");
      const sign = s.startsWith("-") ? -1n : 1n;
      const frac = f ? BigInt(Math.round(Number("0." + f) * Number(scaleNs))) : 0n;
      return sign * (BigInt(i) * scaleNs + frac);
    };
    if (mode === "auto") {
      if (!isNum) mode = "date";
      else {
        const digits = s.replace("-", "").split(".")[0].length;
        mode = digits <= 11 ? "s" : digits <= 14 ? "ms" : digits <= 17 ? "us" : "ns";
      }
    }
    switch (mode) {
      case "s": return isNum ? { ns: num(1000000000n), mode } : null;
      case "ms": return isNum ? { ns: num(1000000n), mode } : null;
      case "us": return isNum ? { ns: num(1000n), mode } : null;
      case "ns": return isNum ? { ns: num(1n), mode } : null;
      case "filetime": return /^\d+$/.test(s) ? { ns: (BigInt(s) - EPOCH_FILETIME_MS * 10000n) * 100n, mode } : null;
      case "ticks": return /^\d+$/.test(s) ? { ns: (BigInt(s) - EPOCH_TICKS_MS * 10000n) * 100n, mode } : null;
      case "excel": return isNum ? { ns: BigInt(Math.round((Number(s) - 25569) * 86400000)) * 1000000n, mode } : null;
      case "julian": return isNum ? { ns: BigInt(Math.round((Number(s) - 2440587.5) * 86400000)) * 1000000n, mode } : null;
      case "mac": return isNum ? { ns: num(1000000000n) + 978307200n * 1000000000n, mode } : null;
      case "date": {
        const t = Date.parse(s);
        return Number.isFinite(t) ? { ns: BigInt(t) * 1000000n, mode } : null;
      }
    }
    return null;
  }
  const MODE_NAMES = { s: "seconds", ms: "milliseconds", us: "microseconds", ns: "nanoseconds", date: "a date", filetime: "Windows FILETIME", ticks: ".NET ticks", excel: "an Excel date", julian: "a Julian date", mac: "Apple/Cocoa time" };

  function buildEpoch(root) {
    const input = el("input", { class: "input mono", placeholder: "e.g. 1767225600, 1767225600000 or 2026-12-31T23:00:00Z" });
    const mode = select([["auto", "Auto-detect"], ["s", "Unix seconds"], ["ms", "Unix milliseconds"], ["us", "Unix microseconds"], ["ns", "Unix nanoseconds"],
      ["date", "Date / ISO 8601 text"], ["filetime", "Windows FILETIME / LDAP"], ["ticks", ".NET DateTime ticks"], ["excel", "Excel serial date"], ["julian", "Julian date"], ["mac", "Apple Cocoa (2001) seconds"]], "auto");
    const zones = [["local", "Your time zone"], ["UTC", "UTC"]];
    for (const c of window.App.settings.clocks || []) zones.push([c.tz, c.label || c.tz]);
    const zone = select(zones, "local");
    const picker = el("input", { type: "datetime-local", class: "input", step: "1" });
    const out = el("div", { class: "dv-out" });
    const now = el("button", { type: "button", class: "btn", textContent: "Now" });
    let live = null;
    const liveBtn = el("button", { type: "button", class: "btn soft", textContent: "Live clock" });
    now.onclick = () => { input.value = String(Math.floor(Date.now() / 1000)); mode.value = "auto"; update(); };
    liveBtn.onclick = () => {
      if (live) { clearInterval(live); live = null; liveBtn.textContent = "Live clock"; return; }
      liveBtn.textContent = "Stop live"; mode.value = "auto";
      const tick = () => { if (!document.body.contains(root)) { clearInterval(live); live = null; return; } input.value = String(Math.floor(Date.now() / 1000)); update(); };
      tick(); live = setInterval(tick, 1000);
    };
    picker.addEventListener("change", () => {
      if (!picker.value) return;
      const t = new Date(picker.value); // datetime-local is your local time
      input.value = String(Math.floor(t.getTime() / 1000)); mode.value = "s"; update();
    });
    function update() {
      const r = parseEpoch(input.value, mode.value);
      if (!input.value.trim()) return msg(out, "Type a timestamp or date, or press Now.", false);
      if (!r) return msg(out, `That doesn't look like ${MODE_NAMES[mode.value] || "a timestamp"}.`);
      const ms = Number(r.ns / 1000000n);
      const d = new Date(ms);
      if (!Number.isFinite(d.getTime())) return msg(out, "That date is out of range.");
      const tz = zone.value === "local" ? undefined : zone.value;
      const fmt = (opts) => d.toLocaleString(undefined, { ...opts, timeZone: tz });
      const offsetMin = -d.getTimezoneOffset();
      const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${offsetMin >= 0 ? "+" : "-"}${pad(Math.floor(Math.abs(offsetMin) / 60))}:${pad(Math.abs(offsetMin) % 60)}`;
      const doy = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 86400000) + 1;
      const filetime = BigInt(ms) * 10000n + EPOCH_FILETIME_MS * 10000n;
      const ticks = BigInt(ms) * 10000n + EPOCH_TICKS_MS * 10000n;
      rows(out, [
        { heading: `Read as ${MODE_NAMES[r.mode]}` },
        ["Date & time", fmt({ dateStyle: "full", timeStyle: "long" }), zone.value === "local" ? "your time zone" : zone.selectedOptions[0].textContent],
        ["Relative", relative(ms)],
        ["ISO 8601 (UTC)", d.toISOString()],
        ["ISO 8601 (local)", localIso],
        ["RFC 2822 / HTTP date", d.toUTCString()],
        { heading: "Unix time" },
        ["Seconds", (r.ns / 1000000000n).toString()],
        ["Milliseconds", (r.ns / 1000000n).toString()],
        ["Microseconds", (r.ns / 1000n).toString()],
        ["Nanoseconds", r.ns.toString()],
        { heading: "Other formats" },
        ["Windows FILETIME / LDAP", filetime.toString(), "100 ns since 1601-01-01"],
        [".NET DateTime ticks", ticks.toString(), "100 ns since 0001-01-01"],
        ["Excel serial date", (ms / 86400000 + 25569).toFixed(6).replace(/\.?0+$/, ""), "UTC, 1900 date system"],
        ["Julian date", (ms / 86400000 + 2440587.5).toFixed(6)],
        ["Apple Cocoa seconds", String(Math.floor(ms / 1000) - 978307200), "since 2001-01-01"],
        ["Hex seconds", "0x" + (r.ns / 1000000000n).toString(16).toUpperCase()],
        { heading: "Calendar" },
        ["Day of week / year", `${fmt({ weekday: "long" })} · day ${doy} of ${d.getFullYear()}`],
        ["ISO week", `${d.getFullYear()}-W${pad(isoWeek(d))}`],
      ]);
    }
    input.addEventListener("input", update); mode.addEventListener("change", update); zone.addEventListener("change", update);
    root.append(
      el("div", { class: "dv-grid" }, field("Timestamp or date", input), field("Input is", mode)),
      el("div", { class: "dv-grid" }, field("Or pick a date & time (your time)", picker), field("Show date in", zone)),
      el("div", { class: "dv-btns" }, now, liveBtn),
      out);
    now.click();
  }

  /* ================= 2. Duration ================= */
  function buildDuration(root) {
    const input = el("input", { class: "input mono", value: "93784", inputmode: "decimal" });
    const unit = select([["ms", "milliseconds"], ["s", "seconds"], ["min", "minutes"], ["h", "hours"], ["d", "days"], ["iso", "ISO 8601 (e.g. P1DT2H)"], ["clock", "hh:mm:ss"]], "s");
    const out = el("div", { class: "dv-out" });
    const F = { ms: 1, s: 1000, min: 60000, h: 3600000, d: 86400000 };
    function parseIso(s) {
      const m = /^P(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(s.trim());
      if (!m || s.trim().toUpperCase() === "P" || /T$/i.test(s.trim())) return NaN;
      const [, w = 0, d = 0, h = 0, mi = 0, se = 0] = m.map((x) => (x === undefined ? 0 : x));
      return ((+w * 7 + +d) * 86400 + +h * 3600 + +mi * 60 + +se) * 1000;
    }
    function update() {
      let ms;
      if (unit.value === "iso") ms = parseIso(input.value);
      else if (unit.value === "clock") {
        const p = input.value.trim().split(":").map(Number);
        ms = p.length >= 2 && p.length <= 4 && p.every((x) => Number.isFinite(x) && x >= 0) ? p.reverse().reduce((a, v, i) => a + v * [1000, 60000, 3600000, 86400000][i], 0) : NaN;
      } else ms = window.Convert.parseNum(input.value) * F[unit.value];
      if (!Number.isFinite(ms)) return msg(out, "Type a duration.");
      const neg = ms < 0; let r = Math.abs(Math.round(ms));
      const d = Math.floor(r / 86400000); r %= 86400000;
      const h = Math.floor(r / 3600000); r %= 3600000;
      const m = Math.floor(r / 60000); r %= 60000;
      const s = Math.floor(r / 1000), msr = r % 1000;
      const human = [d && `${d} d`, h && `${h} h`, m && `${m} min`, (s || msr) && `${s}${msr ? "." + pad(msr, 3) : ""} s`].filter(Boolean).join(" ") || "0 s";
      const iso = "P" + (d ? d + "D" : "") + (h || m || s || msr ? "T" + (h ? h + "H" : "") + (m ? m + "M" : "") + (s || msr ? s + (msr ? "." + pad(msr, 3).replace(/0+$/, "") : "") + "S" : "") : (d ? "" : "T0S"));
      const fmt = window.Convert.fmt, abs = Math.abs(ms);
      rows(out, [
        ["Readable", (neg ? "−" : "") + human],
        ["Clock (h:mm:ss)", (neg ? "-" : "") + `${d * 24 + h}:${pad(m)}:${pad(s)}${msr ? "." + pad(msr, 3) : ""}`],
        ["ISO 8601", (neg ? "-" : "") + iso],
        { heading: "Totals" },
        ["Milliseconds", fmt(abs)], ["Seconds", fmt(abs / 1000)], ["Minutes", fmt(abs / 60000)], ["Hours", fmt(abs / 3600000)],
        ["Days", fmt(abs / 86400000)], ["Weeks", fmt(abs / 604800000)],
      ]);
    }
    input.addEventListener("input", update); unit.addEventListener("change", update);
    root.append(el("div", { class: "dv-grid" }, field("Duration", input), field("Unit", unit)), out);
    update();
  }

  /* ================= 3. Encode / decode ================= */
  const HTML_ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", euro: "€", pound: "£", yen: "¥", cent: "¢", deg: "°", times: "×", divide: "÷", bull: "•", middot: "·", para: "¶", sect: "§" };
  const b64encode = (bytes) => { let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
  const b64decode = (s) => { s = s.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const bin = atob(s); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
  const CODECS = {
    "b64-enc": ["Base64 encode", (s) => b64encode(utf8(s))],
    "b64-dec": ["Base64 decode", (s) => fromUtf8(b64decode(s))],
    "b64url-enc": ["Base64URL encode", (s) => b64encode(utf8(s)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")],
    "b64url-dec": ["Base64URL decode", (s) => fromUtf8(b64decode(s))],
    "url-enc": ["URL encode (component)", (s) => encodeURIComponent(s)],
    "url-dec": ["URL decode", (s) => decodeURIComponent(s.replace(/\+/g, " "))],
    "urlfull-enc": ["URL encode (whole URL)", (s) => encodeURI(s)],
    "html-enc": ["HTML escape", (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")],
    "html-dec": ["HTML unescape", (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") { const c = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return c >= 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m; }
      return HTML_ENT[e.toLowerCase()] ?? m;
    })],
    "hex-enc": ["Text → hex (UTF-8)", (s) => toHex(utf8(s))],
    "hex-dec": ["Hex → text", (s) => { const h = s.replace(/0x|[\s:,-]/gi, ""); if (!/^([0-9a-f]{2})*$/i.test(h)) throw new Error("Hex must be pairs of 0-9 / A-F."); return fromUtf8(Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16))); }],
    "bin-enc": ["Text → binary (UTF-8)", (s) => [...utf8(s)].map((b) => b.toString(2).padStart(8, "0")).join(" ")],
    "bin-dec": ["Binary → text", (s) => { const b = s.replace(/[^01]/g, ""); if (!b || b.length % 8) throw new Error("Binary must be groups of 8 bits."); return fromUtf8(Uint8Array.from(b.match(/.{8}/g), (x) => parseInt(x, 2))); }],
    "uni-enc": ["Unicode escape (\\uXXXX)", (s) => [...s].map((ch) => { const c = ch.codePointAt(0); return c < 128 && c >= 32 ? ch : c > 0xffff ? `\\u{${c.toString(16).toUpperCase()}}` : "\\u" + c.toString(16).toUpperCase().padStart(4, "0"); }).join("")],
    "uni-dec": ["Unicode unescape", (s) => s.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, a, b, c) => String.fromCodePoint(parseInt(a || b || c, 16)))],
    "codepoints": ["Text → code points", (s) => [...s].map((ch) => "U+" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join(" ")],
    "rot13": ["ROT13", (s) => s.replace(/[a-z]/gi, (c) => String.fromCharCode((c <= "Z" ? 65 : 97) + ((c.charCodeAt(0) - (c <= "Z" ? 65 : 97) + 13) % 26)))],
    "reverse": ["Reverse text", (s) => [...s].reverse().join("")],
  };
  function buildEncode(root) {
    const inp = el("textarea", { class: "input mono dv-text", placeholder: "Paste text here…", spellcheck: false });
    const mode = select(Object.entries(CODECS).map(([k, v]) => [k, v[0]]), "b64-enc");
    const out = el("textarea", { class: "input mono dv-text", readOnly: true });
    const err = el("div", { class: "dv-msg bad", hidden: true });
    const info = el("div", { class: "small muted" });
    function update() {
      err.hidden = true;
      try { out.value = inp.value ? CODECS[mode.value][1](inp.value) : ""; }
      catch (e) { out.value = ""; err.hidden = false; err.textContent = "Can't convert: " + String(e.message || "invalid input").replace(/^Failed to execute 'atob' on 'Window': /, "").replace(/\.+$/, "") + "."; }
      info.textContent = inp.value ? `Input ${[...inp.value].length} characters, ${utf8(inp.value).length} bytes · output ${[...out.value].length} characters` : "";
    }
    const swap = el("button", { type: "button", class: "btn soft", textContent: "⇅ Use output as input" });
    swap.onclick = () => { inp.value = out.value; update(); };
    inp.addEventListener("input", update); mode.addEventListener("change", update);
    root.append(field("Conversion", mode), field("Input", inp), err, field("Output", out), el("div", { class: "dv-btns" }, copyBtn(() => out.value), swap), info);
    update();
  }

  /* ================= 4. Hashes ================= */
  // MD5 (RFC 1321) – for checksums only, not for security.
  function md5(bytes) {
    const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;
    const len = bytes.length, nBlocks = ((len + 8) >> 6) + 1;
    const words = new Uint32Array(nBlocks * 16);
    for (let i = 0; i < len; i++) words[i >> 2] |= bytes[i] << ((i % 4) * 8);
    words[len >> 2] |= 0x80 << ((len % 4) * 8);
    words[nBlocks * 16 - 2] = (len * 8) >>> 0;
    words[nBlocks * 16 - 1] = Math.floor(len / 0x20000000);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let blk = 0; blk < nBlocks; blk++) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + words[blk * 16 + g]) >>> 0;
        A = D; D = C; C = B;
        const s = S[(i >> 4) * 4 + (i % 4)];
        B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
      }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    return [a0, b0, c0, d0].map((x) => toHex([x & 255, (x >>> 8) & 255, (x >>> 16) & 255, x >>> 24])).join("");
  }
  let CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) { CRC_TABLE = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; } }
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
  }
  async function hashes(bytes) {
    const sha = async (alg) => toHex(new Uint8Array(await crypto.subtle.digest(alg, bytes)));
    return [["MD5", md5(bytes), "checksums only — not secure"], ["SHA-1", await sha("SHA-1"), "legacy"], ["SHA-256", await sha("SHA-256")],
      ["SHA-384", await sha("SHA-384")], ["SHA-512", await sha("SHA-512")], ["CRC-32", crc32(bytes)]];
  }
  function buildHash(root) {
    const inp = el("textarea", { class: "input mono dv-text", placeholder: "Text to hash (UTF-8)…", spellcheck: false });
    const upper = el("input", { type: "checkbox" });
    const file = el("input", { type: "file", hidden: true });
    const fileBtn = el("button", { type: "button", class: "btn soft", textContent: "Hash a file…" });
    const compare = el("input", { class: "input mono", placeholder: "Paste an expected hash to check it (optional)" });
    const out = el("div", { class: "dv-out" });
    let lastList = [], source = "";
    const show = () => {
      const want = compare.value.trim().toLowerCase();
      const list = lastList.map(([k, v, n]) => [k, upper.checked ? v.toUpperCase() : v, want && v === want ? "✓ matches" : n]);
      rows(out, [{ heading: source }, ...list]);
      if (want && !lastList.some(([, v]) => v === want)) out.append(el("div", { class: "dv-msg bad", textContent: "The expected hash doesn't match any of these." }));
      else if (want) out.append(el("div", { class: "dv-msg", textContent: "✓ The expected hash matches." }));
    };
    let seq = 0;
    async function run(bytes, label) {
      const my = ++seq;
      const list = await hashes(bytes);
      if (my !== seq) return;
      lastList = list; source = label; show();
    }
    inp.addEventListener("input", () => run(utf8(inp.value), `Text · ${utf8(inp.value).length} bytes`));
    upper.addEventListener("change", show); compare.addEventListener("input", show);
    fileBtn.onclick = () => file.click();
    file.addEventListener("change", async () => {
      const f = file.files[0]; file.value = "";
      if (!f) return;
      if (f.size > 500 * 1024 * 1024) return msg(out, "That file is over 500 MB — too large to hash here.");
      msg(out, `Reading ${f.name}…`, false);
      run(new Uint8Array(await f.arrayBuffer()), `File: ${f.name} · ${f.size.toLocaleString()} bytes`);
    });
    root.append(field("Input", inp), el("div", { class: "dv-btns" }, fileBtn, el("label", { class: "toggle" }, upper, " Uppercase")), file, field("Verify", compare), out);
    run(utf8(""), "Text · 0 bytes");
  }

  /* ================= 5. Color ================= */
  function parseColor(s) {
    s = s.trim().toLowerCase();
    let m;
    if ((m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s))) {
      let h = m[1]; if (h.length <= 4) h = [...h].map((c) => c + c).join("");
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
    }
    const nums = (x) => x.split(/[\s,\/]+/).filter(Boolean);
    if ((m = /^rgba?\((.*)\)$/.exec(s)) || /^\d+[\s,]+\d+[\s,]+\d+/.test(s)) {
      const p = nums(m ? m[1] : s).map((v, i) => (v.endsWith("%") ? (parseFloat(v) / 100) * (i < 3 ? 255 : 1) : parseFloat(v)));
      if (p.length < 3 || p.slice(0, 3).some((x) => !(x >= 0 && x <= 255))) return null;
      return { r: Math.round(p[0]), g: Math.round(p[1]), b: Math.round(p[2]), a: p[3] !== undefined ? Math.min(1, Math.max(0, p[3])) : 1 };
    }
    if ((m = /^hsla?\((.*)\)$/.exec(s))) {
      const p = nums(m[1]); const h = parseFloat(p[0]), sa = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
      if (![h, sa, l].every(Number.isFinite)) return null;
      const k = (n) => (n + h / 30) % 12, a = sa * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
      return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255), a: p[3] !== undefined ? parseFloat(p[3]) : 1 };
    }
    return null;
  }
  function buildColor(root) {
    const inp = el("input", { class: "input mono", value: "#e0662f", placeholder: "#1e90ff, rgb(30,144,255) or hsl(210,100%,56%)" });
    const pick = el("input", { type: "color", value: "#e0662f", class: "dv-picker", title: "Pick a color" });
    const sw = el("div", { class: "dv-swatch" }, el("span", { textContent: "Aa on white" }), el("span", { textContent: "Aa on black" }));
    const out = el("div", { class: "dv-out" });
    function update() {
      const c = parseColor(inp.value);
      if (!c) return msg(out, "Type a color as HEX, rgb() or hsl().");
      const { r, g, b, a } = c;
      const hex = "#" + toHex([r, g, b]);
      pick.value = hex;
      sw.style.background = hex;
      const R = r / 255, G = g / 255, B = b / 255, max = Math.max(R, G, B), min = Math.min(R, G, B), dl = max - min;
      let h = 0; if (dl) h = max === R ? ((G - B) / dl) % 6 : max === G ? (B - R) / dl + 2 : (R - G) / dl + 4;
      h = Math.round(h * 60 + 360) % 360;
      const l = (max + min) / 2, s = dl ? dl / (1 - Math.abs(2 * l - 1)) : 0, v = max, sv = max ? dl / max : 0;
      const k = 1 - max, cm = (x) => (k === 1 ? 0 : Math.round(((1 - x - k) / (1 - k)) * 100));
      const lum = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      const L = 0.2126 * lum(R) + 0.7152 * lum(G) + 0.0722 * lum(B);
      const cw = (1.05 / (L + 0.05)), cb = ((L + 0.05) / 0.05);
      const grade = (x) => `${x.toFixed(2)} : 1 — ${x >= 7 ? "AAA" : x >= 4.5 ? "AA" : x >= 3 ? "AA large text only" : "fails"}`;
      sw.children[0].style.color = "#fff"; sw.children[1].style.color = "#000";
      rows(out, [
        ["HEX", hex.toUpperCase() + (a < 1 ? toHex([Math.round(a * 255)]).toUpperCase() : "")],
        ["RGB", a < 1 ? `rgba(${r}, ${g}, ${b}, ${+a.toFixed(3)})` : `rgb(${r}, ${g}, ${b})`],
        ["HSL", a < 1 ? `hsla(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%, ${+a.toFixed(3)})` : `hsl(${h}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`],
        ["HSV / HSB", `${h}°, ${Math.round(sv * 100)}%, ${Math.round(v * 100)}%`],
        ["CMYK", `${cm(R)}%, ${cm(G)}%, ${cm(B)}%, ${Math.round(k * 100)}%`],
        ["Integer (0xRRGGBB)", String((r << 16) | (g << 8) | b)],
        ["Contrast with white text", grade(cw)],
        ["Contrast with black text", grade(cb)],
      ]);
    }
    pick.addEventListener("input", () => { inp.value = pick.value; update(); });
    inp.addEventListener("input", update);
    root.append(el("div", { class: "dv-grid dv-color" }, field("Color", inp), pick), sw, out);
    update();
  }

  /* ================= 6. JWT decoder ================= */
  function buildJwt(root) {
    const inp = el("textarea", { class: "input mono dv-text", placeholder: "Paste a JSON Web Token (eyJ…)", spellcheck: false });
    const out = el("div", { class: "dv-out" });
    function update() {
      const t = inp.value.trim().replace(/^Bearer\s+/i, "");
      if (!t) return msg(out, "Paste a token to decode it. It's decoded here only — nothing is sent anywhere.", false);
      const parts = t.split(".");
      if (parts.length < 2) return msg(out, "A JWT has parts separated by dots (header.payload.signature).");
      let header, payload;
      try { header = JSON.parse(fromUtf8(b64decode(parts[0]))); payload = JSON.parse(fromUtf8(b64decode(parts[1]))); }
      catch { return msg(out, "Couldn't decode this token — check it was copied completely."); }
      out.replaceChildren();
      const now = Date.now() / 1000;
      const claim = (k, label) => {
        if (typeof payload[k] !== "number") return null;
        const d = new Date(payload[k] * 1000);
        return [label, d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "long" }), relative(d.getTime())];
      };
      const status = typeof payload.exp === "number" ? (payload.exp < now ? "⚠ Expired" : "✓ Not expired") : "No expiry (exp) claim";
      const info = el("div", { class: "dv-out" });
      rows(info, [
        ["Status", status + (typeof payload.nbf === "number" && payload.nbf > now ? " · not valid yet (nbf)" : "")],
        ["Algorithm", header.alg || "–"], ["Type", header.typ || "–"],
        claim("exp", "Expires (exp)"), claim("iat", "Issued (iat)"), claim("nbf", "Not before (nbf)"),
        payload.iss ? ["Issuer (iss)", payload.iss] : null, payload.sub ? ["Subject (sub)", payload.sub] : null,
        payload.aud ? ["Audience (aud)", Array.isArray(payload.aud) ? payload.aud.join(", ") : payload.aud] : null,
      ]);
      const pre = (title, obj) => { const txt = JSON.stringify(obj, null, 2); return el("div", {}, el("div", { class: "dv-sub" }, title, " ", copyBtn(txt)), el("pre", { class: "dv-pre mono", textContent: txt })); };
      out.append(info, pre("Header", header), pre("Payload", payload),
        el("div", { class: "small muted", textContent: "The signature is not verified — don't trust a token's contents just because it decodes." }));
    }
    inp.addEventListener("input", update);
    root.append(field("Token", inp), out);
    update();
  }

  /* ================= 7. UUID & random ================= */
  function randomInt(max) { // unbiased 0..max-1
    const lim = Math.floor(0x100000000 / max) * max, buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= lim);
    return buf[0] % max;
  }
  function buildUuid(root) {
    const count = el("input", { type: "number", class: "input", value: "5", min: "1", max: "100" });
    const upper = el("input", { type: "checkbox" }), noDash = el("input", { type: "checkbox" }), braces = el("input", { type: "checkbox" });
    const list = el("textarea", { class: "input mono dv-text", readOnly: true });
    const gen = el("button", { type: "button", class: "btn", textContent: "Generate UUIDs" });
    const generate = () => {
      const n = Math.max(1, Math.min(100, parseInt(count.value, 10) || 1));
      list.value = Array.from({ length: n }, () => { let u = crypto.randomUUID(); if (noDash.checked) u = u.replace(/-/g, ""); if (upper.checked) u = u.toUpperCase(); return braces.checked ? `{${u}}` : u; }).join("\n");
    };
    gen.onclick = generate;
    [upper, noDash, braces].forEach((x) => x.addEventListener("change", generate));
    const check = el("input", { class: "input mono", placeholder: "Paste a UUID / GUID to check it" });
    const checkOut = el("div", { class: "dv-out" });
    check.addEventListener("input", () => {
      const v = check.value.trim().replace(/^\{|\}$/g, "");
      if (!v) return checkOut.replaceChildren();
      const m = /^([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})$/i.exec(v);
      if (!m) return msg(checkOut, "Not a valid UUID (32 hex digits, optionally with dashes).");
      const ver = parseInt(m[3][0], 16), varNib = parseInt(m[4][0], 16);
      const variant = varNib >= 14 ? "reserved" : varNib >= 12 ? "Microsoft" : varNib >= 8 ? "RFC 4122 / 9562" : "NCS (old)";
      const names = { 1: "time-based", 2: "DCE security", 3: "name-based (MD5)", 4: "random", 5: "name-based (SHA-1)", 6: "reordered time", 7: "Unix-time based", 8: "custom" };
      const extra = [];
      if (ver === 7) extra.push(["Created", new Date(parseInt(m[1] + m[2], 16)).toISOString()]);
      if (v.replace(/-/g, "") === "0".repeat(32)) extra.push(["Note", "This is the nil UUID"]);
      rows(checkOut, [["Valid", "Yes"], ["Version", `${ver} — ${names[ver] || "unknown"}`], ["Variant", variant], ["Canonical", `${m[1]}-${m[2]}-${m[3]}-${m[4]}-${m[5]}`.toLowerCase()], ...extra]);
    });

    // Random passwords / strings
    const len = el("input", { type: "number", class: "input", value: "20", min: "4", max: "256" });
    const sets = { lower: ["a–z", "abcdefghijklmnopqrstuvwxyz"], upper: ["A–Z", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"], digits: ["0–9", "0123456789"], symbols: ["Symbols", "!@#$%^&*()-_=+[]{};:,.?/~"] };
    const boxes = Object.fromEntries(Object.keys(sets).map((k) => [k, el("input", { type: "checkbox", checked: true })]));
    const noLook = el("input", { type: "checkbox" });
    const pwOut = el("div", { class: "dv-out" });
    const pwGen = el("button", { type: "button", class: "btn", textContent: "Generate password" });
    pwGen.onclick = () => {
      let chars = Object.keys(sets).filter((k) => boxes[k].checked).map((k) => sets[k][1]).join("");
      if (noLook.checked) chars = chars.replace(/[Il1O0o|]/g, "");
      if (!chars) return msg(pwOut, "Tick at least one character set.");
      const n = Math.max(4, Math.min(256, parseInt(len.value, 10) || 20));
      const pw = Array.from({ length: n }, () => chars[randomInt(chars.length)]).join("");
      const bits = Math.round(n * Math.log2(chars.length));
      rows(pwOut, [["Password", pw, `${bits} bits of entropy — ${bits >= 100 ? "very strong" : bits >= 70 ? "strong" : bits >= 50 ? "fair" : "weak"}`]]);
    };
    root.append(
      el("div", { class: "dv-sub", textContent: "UUID / GUID generator (v4, random)" }),
      el("div", { class: "dv-grid" }, field("How many", count), el("div", { class: "dv-checks" },
        el("label", { class: "toggle" }, upper, " Uppercase"), el("label", { class: "toggle" }, noDash, " No dashes"), el("label", { class: "toggle" }, braces, " {Braces}"))),
      el("div", { class: "dv-btns" }, gen, copyBtn(() => list.value)), list,
      field("Check a UUID", check), checkOut,
      el("div", { class: "dv-sub", textContent: "Random password" }),
      el("div", { class: "dv-grid" }, field("Length", len), el("div", { class: "dv-checks" },
        ...Object.entries(sets).map(([k, [label]]) => el("label", { class: "toggle" }, boxes[k], " " + label)), el("label", { class: "toggle" }, noLook, " No look-alikes (Il1O0)"))),
      el("div", { class: "dv-btns" }, pwGen), pwOut);
    generate(); pwGen.click();
  }

  /* ================= 8. Text case & counts ================= */
  function splitWords(s) {
    return s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  }
  function buildCase(root) {
    const inp = el("textarea", { class: "input dv-text", value: "Get user account details", spellcheck: false });
    const out = el("div", { class: "dv-out" });
    function update() {
      const s = inp.value, w = splitWords(s), lw = w.map((x) => x.toLowerCase());
      const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
      const small = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "of", "on", "or", "the", "to", "via", "with"]);
      rows(out, [
        ["camelCase", lw.map((x, i) => (i ? cap(x) : x)).join("")],
        ["PascalCase", lw.map(cap).join("")],
        ["snake_case", lw.join("_")],
        ["CONSTANT_CASE", lw.join("_").toUpperCase()],
        ["kebab-case", lw.join("-")],
        ["dot.case", lw.join(".")],
        ["path/case", lw.join("/")],
        ["Title Case", lw.map((x, i) => (i && small.has(x) ? x : cap(x))).join(" ")],
        ["Sentence case", cap(lw.join(" "))],
        ["lower case", s.toLowerCase()],
        ["UPPER CASE", s.toUpperCase()],
        { heading: "Counts" },
        ["Characters", `${[...s].length} (${[...s.replace(/\s/g, "")].length} without spaces)`],
        ["Words", String(s.trim() ? s.trim().split(/\s+/).length : 0)],
        ["Lines", String(s ? s.split(/\r?\n/).length : 0)],
        ["Bytes (UTF-8)", String(utf8(s).length)],
      ]);
    }
    inp.addEventListener("input", update);
    root.append(field("Text or identifier", inp), out);
    update();
  }

  /* ================= 9. IPv4 subnet ================= */
  const ipToInt = (s) => { const p = s.split("."); if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0; };
  const intToIp = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  const bin32 = (n) => n.toString(2).padStart(32, "0").match(/.{8}/g).join(".");
  function buildIp(root) {
    const inp = el("input", { class: "input mono", value: "192.168.1.10/24", placeholder: "e.g. 10.0.0.5/16, 172.16.4.1 255.255.240.0, or 3232235786" });
    const out = el("div", { class: "dv-out" });
    function update() {
      const s = inp.value.trim();
      if (s.includes(":")) return msg(out, "IPv6 isn't supported here yet — type an IPv4 address.");
      let ip, prefix = 32;
      const m = /^([\d.]+)\s*(?:\/\s*(\d{1,2})|\s+([\d.]+))?$/.exec(s);
      if (/^\d+$/.test(s) && +s <= 0xffffffff) ip = +s >>> 0;
      else if (m) {
        ip = ipToInt(m[1]);
        if (m[2] !== undefined) prefix = +m[2];
        else if (m[3]) {
          const mask = ipToInt(m[3]);
          const inv = ~mask >>> 0;
          // A valid mask is all ones followed by all zeros, so its inverse + 1 is a power of two.
          if (mask === null || (inv & (inv + 1)) !== 0) return msg(out, "That subnet mask isn't valid.");
          prefix = mask === 0 ? 0 : mask.toString(2).replace(/0+$/, "").length;
        }
      }
      if (ip == null || prefix > 32) return msg(out, "Type an IPv4 address, optionally with /prefix or a subnet mask.");
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      const net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
      const total = 2 ** (32 - prefix);
      const usable = prefix >= 31 ? total : total - 2;
      const first = prefix >= 31 ? net : net + 1, last = prefix >= 31 ? bc : bc - 1;
      const a = ip >>> 24, b = (ip >>> 16) & 255;
      const kind = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ? "Private (RFC 1918)"
        : a === 127 ? "Loopback" : a === 169 && b === 254 ? "Link-local" : a === 100 && b >= 64 && b <= 127 ? "Carrier-grade NAT (shared)"
        : a >= 224 && a <= 239 ? "Multicast" : a >= 240 ? "Reserved" : a === 0 ? "\"This\" network" : "Public";
      const cls = a < 128 ? "A" : a < 192 ? "B" : a < 224 ? "C" : a < 240 ? "D (multicast)" : "E (reserved)";
      rows(out, [
        ["Address", intToIp(ip)], ["CIDR", `${intToIp(net)}/${prefix}`],
        ["Subnet mask", intToIp(mask)], ["Wildcard mask", intToIp(~mask >>> 0)],
        ["Network address", intToIp(net)], ["Broadcast address", prefix >= 31 ? "– (none for /31 and /32)" : intToIp(bc)],
        ["Usable host range", usable > 0 ? `${intToIp(first)} – ${intToIp(last)}` : "–"],
        ["Usable hosts", usable.toLocaleString(), `${total.toLocaleString()} addresses in total`],
        ["Type", kind], ["Historic class", cls],
        { heading: "Other forms" },
        ["Integer", String(ip)], ["Hex", "0x" + ip.toString(16).toUpperCase().padStart(8, "0")],
        ["Binary", bin32(ip)], ["Mask in binary", bin32(mask)],
        ["Reverse DNS", `${[...intToIp(ip).split(".")].reverse().join(".")}.in-addr.arpa`],
      ]);
    }
    inp.addEventListener("input", update);
    root.append(field("IPv4 address / CIDR", inp), out);
    update();
  }

  /* ================= 10. chmod ================= */
  function buildChmod(root) {
    const inp = el("input", { class: "input mono", value: "755", placeholder: "e.g. 644, 0755, rwxr-xr-x" });
    const whoNames = ["Owner", "Group", "Others"], perm = ["Read", "Write", "Execute"];
    const boxes = whoNames.map(() => perm.map(() => el("input", { type: "checkbox" })));
    const special = ["setuid", "setgid", "sticky"].map(() => el("input", { type: "checkbox" }));
    const grid = el("div", { class: "dv-chmod" }, el("span"), ...perm.map((p) => el("b", { textContent: p })),
      ...whoNames.flatMap((w, i) => [el("b", { textContent: w }), ...boxes[i].map((b) => el("label", { class: "dv-cb" }, b))]));
    const specials = el("div", { class: "dv-checks" }, ...["Set user ID", "Set group ID", "Sticky bit"].map((l, i) => el("label", { class: "toggle" }, special[i], " " + l)));
    const out = el("div", { class: "dv-out" });
    const err = el("div", { class: "dv-msg bad", hidden: true });
    const getBits = () => {
      let n = 0;
      special.forEach((b, i) => { if (b.checked) n |= 1 << (11 - i); });
      boxes.forEach((row, i) => row.forEach((b, j) => { if (b.checked) n |= 1 << (8 - (i * 3 + j)); }));
      return n;
    };
    const setBits = (n) => {
      special.forEach((b, i) => { b.checked = !!(n & (1 << (11 - i))); });
      boxes.forEach((row, i) => row.forEach((b, j) => { b.checked = !!(n & (1 << (8 - (i * 3 + j)))); }));
    };
    function symbolic(n) {
      let s = "";
      for (let i = 0; i < 3; i++) {
        const r = n & (1 << (8 - i * 3)), w = n & (1 << (7 - i * 3)), x = n & (1 << (6 - i * 3));
        const sp = n & (1 << (11 - i));
        s += (r ? "r" : "-") + (w ? "w" : "-") + (sp ? (i === 2 ? (x ? "t" : "T") : (x ? "s" : "S")) : (x ? "x" : "-"));
      }
      return s;
    }
    function show() {
      const n = getBits();
      const oct = (n > 511 ? n.toString(8).padStart(4, "0") : n.toString(8).padStart(3, "0"));
      const describe = whoNames.map((w, i) => `${w}: ${perm.filter((_, j) => n & (1 << (8 - (i * 3 + j)))).map((p) => p.toLowerCase()).join(", ") || "none"}`).join(" · ");
      const ugo = ["u", "g", "o"].map((w, i) => w + "=" + ["r", "w", "x"].filter((_, j) => n & (1 << (8 - (i * 3 + j)))).join("")).join(",");
      rows(out, [["Octal", oct], ["Symbolic", symbolic(n)], ["ls -l style", "-" + symbolic(n)], ["Command", `chmod ${oct} file`], ["Symbolic command", `chmod ${ugo} file`], ["Meaning", describe]]);
    }
    function fromInput() {
      err.hidden = true;
      const s = inp.value.trim().replace(/^-/, "");
      let n = null;
      if (/^[0-7]{3,4}$/.test(s)) n = parseInt(s, 8);
      else if (/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(s)) {
        n = 0;
        [...s].forEach((c, i) => {
          const who = Math.floor(i / 3), pos = i % 3;
          if (c !== "-" && c !== "S" && c !== "T") n |= 1 << (8 - i);
          if (pos === 2 && /[sStT]/.test(c)) n |= 1 << (11 - who);
        });
      }
      if (n === null) { err.hidden = false; err.textContent = "Type an octal mode (like 755) or a symbolic one (like rwxr-xr-x)."; return; }
      setBits(n); show();
    }
    inp.addEventListener("input", fromInput);
    [...boxes.flat(), ...special].forEach((b) => b.addEventListener("change", () => { const n = getBits(); inp.value = n > 511 ? n.toString(8).padStart(4, "0") : n.toString(8).padStart(3, "0"); show(); }));
    root.append(field("Permissions", inp), err, grid, specials, out);
    fromInput();
  }

  /* ================= 11. JSON ================= */
  function buildJson(root) {
    const inp = el("textarea", { class: "input mono dv-text tall", placeholder: '{"paste": "JSON here"}', spellcheck: false });
    const out = el("textarea", { class: "input mono dv-text tall", readOnly: true });
    const status = el("div", { class: "dv-msg", hidden: true });
    const sortKeys = el("input", { type: "checkbox" });
    const sortDeep = (v) => (Array.isArray(v) ? v.map(sortDeep) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])])) : v);
    function parse() {
      status.hidden = false;
      try {
        const v = JSON.parse(inp.value);
        status.className = "dv-msg"; status.textContent = `✓ Valid JSON · ${Array.isArray(v) ? `array of ${v.length}` : typeof v === "object" && v ? `object with ${Object.keys(v).length} keys` : typeof v}`;
        return { ok: true, v: sortKeys.checked ? sortDeep(v) : v };
      } catch (e) {
        const m = /position (\d+)/.exec(e.message || "");
        let where = "";
        if (m) { const before = inp.value.slice(0, +m[1]); where = ` (line ${before.split("\n").length}, column ${before.length - before.lastIndexOf("\n")})`; }
        status.className = "dv-msg bad"; status.textContent = "✗ Invalid JSON" + where + ": " + String(e.message).replace(/^JSON\.parse: /, "");
        return { ok: false };
      }
    }
    const act = (fn) => () => { const r = parse(); if (r.ok) out.value = fn(r.v); };
    const btns = el("div", { class: "dv-btns" },
      el("button", { type: "button", class: "btn", textContent: "Format", on: { click: act((v) => JSON.stringify(v, null, 2)) } }),
      el("button", { type: "button", class: "btn soft", textContent: "Format (tabs)", on: { click: act((v) => JSON.stringify(v, null, "\t")) } }),
      el("button", { type: "button", class: "btn soft", textContent: "Minify", on: { click: act((v) => JSON.stringify(v)) } }),
      el("button", { type: "button", class: "btn soft", textContent: "Text → JSON string", on: { click: () => { status.hidden = true; out.value = JSON.stringify(inp.value); } } }),
      el("button", { type: "button", class: "btn soft", textContent: "JSON string → text", on: { click: () => { const r = parse(); if (r.ok) out.value = typeof r.v === "string" ? r.v : JSON.stringify(r.v, null, 2); } } }),
      el("label", { class: "toggle" }, sortKeys, " Sort keys"));
    inp.addEventListener("input", () => { if (inp.value.trim()) act((v) => JSON.stringify(v, null, 2))(); else { status.hidden = true; out.value = ""; } });
    root.append(field("Input", inp), btns, status, field("Output", out), el("div", { class: "dv-btns" }, copyBtn(() => out.value)));
  }

  window.DevTools = [
    { id: "dev-epoch", label: "Epoch / Unix time", build: buildEpoch },
    { id: "dev-duration", label: "Duration", build: buildDuration },
    { id: "dev-encode", label: "Encode / decode", build: buildEncode },
    { id: "dev-hash", label: "Hash / checksum", build: buildHash },
    { id: "dev-color", label: "Color", build: buildColor },
    { id: "dev-jwt", label: "JWT decoder", build: buildJwt },
    { id: "dev-uuid", label: "UUID & password", build: buildUuid },
    { id: "dev-case", label: "Text case", build: buildCase },
    { id: "dev-ip", label: "IP subnet", build: buildIp },
    { id: "dev-chmod", label: "chmod", build: buildChmod },
    { id: "dev-json", label: "JSON", build: buildJson },
  ];
  window.DevToolsTest = { md5, crc32, parseEpoch, parseColor, CODECS, splitWords, ipToInt };
})();
