"use strict";
// Convert tab: common unit categories, live currency rates and number bases.
(function () {
  const $ = (id) => document.getElementById(id);

  // Linear units: [id, label, factor to the category's base unit]
  const CATS = {
    length: { label: "Length", base: "m", units: [
      ["nm", "Nanometre (nm)", 1e-9], ["um", "Micrometre (µm)", 1e-6], ["mm", "Millimetre (mm)", 1e-3], ["cm", "Centimetre (cm)", 1e-2],
      ["m", "Metre (m)", 1], ["km", "Kilometre (km)", 1e3], ["in", "Inch (in)", 0.0254], ["ft", "Foot (ft)", 0.3048],
      ["yd", "Yard (yd)", 0.9144], ["mi", "Mile (mi)", 1609.344], ["nmi", "Nautical mile (nmi)", 1852], ["ly", "Light-year (ly)", 9.4607304725808e15],
    ], def: ["km", "mi"] },
    mass: { label: "Weight", base: "kg", units: [
      ["mg", "Milligram (mg)", 1e-6], ["g", "Gram (g)", 1e-3], ["kg", "Kilogram (kg)", 1], ["t", "Metric tonne (t)", 1000],
      ["ct", "Carat (ct)", 2e-4], ["oz", "Ounce (oz)", 0.028349523125], ["lb", "Pound (lb)", 0.45359237], ["st", "Stone (st)", 6.35029318],
      ["ust", "US ton (short)", 907.18474], ["ukt", "UK ton (long)", 1016.0469088],
    ], def: ["kg", "lb"] },
    temperature: { label: "Temperature", special: true, units: [
      ["c", "Celsius (°C)"], ["f", "Fahrenheit (°F)"], ["k", "Kelvin (K)"], ["r", "Rankine (°R)"],
    ], def: ["c", "f"] },
    volume: { label: "Volume", base: "L", units: [
      ["ml", "Millilitre (mL)", 1e-3], ["l", "Litre (L)", 1], ["m3", "Cubic metre (m³)", 1000], ["cm3", "Cubic centimetre (cm³)", 1e-3],
      ["in3", "Cubic inch (in³)", 0.016387064], ["ft3", "Cubic foot (ft³)", 28.316846592],
      ["tsp", "Teaspoon (US)", 0.00492892159375], ["tbsp", "Tablespoon (US)", 0.01478676478125], ["floz", "Fluid ounce (US)", 0.0295735295625],
      ["cup", "Cup (US)", 0.2365882365], ["pt", "Pint (US)", 0.473176473], ["qt", "Quart (US)", 0.946352946], ["gal", "Gallon (US)", 3.785411784],
      ["ukfloz", "Fluid ounce (UK)", 0.0284130625], ["ukpt", "Pint (UK)", 0.56826125], ["ukgal", "Gallon (UK)", 4.54609], ["bbl", "Barrel (oil)", 158.987294928],
    ], def: ["l", "gal"] },
    area: { label: "Area", base: "m²", units: [
      ["mm2", "Square millimetre (mm²)", 1e-6], ["cm2", "Square centimetre (cm²)", 1e-4], ["m2", "Square metre (m²)", 1], ["ha", "Hectare (ha)", 1e4],
      ["km2", "Square kilometre (km²)", 1e6], ["in2", "Square inch (in²)", 0.00064516], ["ft2", "Square foot (ft²)", 0.09290304],
      ["yd2", "Square yard (yd²)", 0.83612736], ["ac", "Acre (ac)", 4046.8564224], ["mi2", "Square mile (mi²)", 2589988.110336],
    ], def: ["m2", "ft2"] },
    speed: { label: "Speed", base: "m/s", units: [
      ["ms", "Metres per second (m/s)", 1], ["kmh", "Kilometres per hour (km/h)", 1 / 3.6], ["mph", "Miles per hour (mph)", 0.44704],
      ["kn", "Knot (kn)", 1852 / 3600], ["fts", "Feet per second (ft/s)", 0.3048], ["mach", "Mach (at sea level)", 340.29],
    ], def: ["kmh", "mph"] },
    time: { label: "Time", base: "s", units: [
      ["ns", "Nanosecond (ns)", 1e-9], ["us", "Microsecond (µs)", 1e-6], ["ms", "Millisecond (ms)", 1e-3], ["s", "Second (s)", 1],
      ["min", "Minute (min)", 60], ["h", "Hour (h)", 3600], ["d", "Day", 86400], ["wk", "Week", 604800],
      ["mo", "Month (avg.)", 2629800], ["yr", "Year (365.25 d)", 31557600],
    ], def: ["h", "min"] },
    data: { label: "Data size", base: "B", units: [
      ["bit", "Bit (b)", 0.125], ["B", "Byte (B)", 1], ["KB", "Kilobyte (KB)", 1e3], ["MB", "Megabyte (MB)", 1e6], ["GB", "Gigabyte (GB)", 1e9],
      ["TB", "Terabyte (TB)", 1e12], ["PB", "Petabyte (PB)", 1e15], ["KiB", "Kibibyte (KiB)", 1024], ["MiB", "Mebibyte (MiB)", 1048576],
      ["GiB", "Gibibyte (GiB)", 1073741824], ["TiB", "Tebibyte (TiB)", 1099511627776],
    ], def: ["GB", "GiB"] },
    rate: { label: "Data speed", base: "bit/s", units: [
      ["bps", "Bits per second (bps)", 1], ["kbps", "Kilobits per second (kbps)", 1e3], ["mbps", "Megabits per second (Mbps)", 1e6],
      ["gbps", "Gigabits per second (Gbps)", 1e9], ["Bps", "Bytes per second (B/s)", 8], ["KBps", "Kilobytes per second (KB/s)", 8e3],
      ["MBps", "Megabytes per second (MB/s)", 8e6], ["GBps", "Gigabytes per second (GB/s)", 8e9],
    ], def: ["mbps", "MBps"] },
    energy: { label: "Energy", base: "J", units: [
      ["j", "Joule (J)", 1], ["kj", "Kilojoule (kJ)", 1e3], ["cal", "Calorie (cal)", 4.184], ["kcal", "Kilocalorie (kcal / food Calorie)", 4184],
      ["wh", "Watt-hour (Wh)", 3600], ["kwh", "Kilowatt-hour (kWh)", 3.6e6], ["btu", "British thermal unit (BTU)", 1055.05585262],
      ["therm", "Therm (US)", 105480400], ["ev", "Electronvolt (eV)", 1.602176634e-19], ["ftlb", "Foot-pound (ft·lbf)", 1.3558179483314],
    ], def: ["kcal", "kj"] },
    power: { label: "Power", base: "W", units: [
      ["w", "Watt (W)", 1], ["kw", "Kilowatt (kW)", 1e3], ["mw", "Megawatt (MW)", 1e6], ["hp", "Horsepower (mechanical)", 745.69987158227],
      ["ps", "Horsepower (metric, PS)", 735.49875], ["btuh", "BTU per hour", 0.29307107017], ["ftlbs", "Foot-pound per second", 1.3558179483314],
    ], def: ["kw", "hp"] },
    pressure: { label: "Pressure", base: "Pa", units: [
      ["pa", "Pascal (Pa)", 1], ["kpa", "Kilopascal (kPa)", 1e3], ["mpa", "Megapascal (MPa)", 1e6], ["bar", "Bar", 1e5], ["mbar", "Millibar (mbar)", 100],
      ["atm", "Atmosphere (atm)", 101325], ["psi", "Pound per sq. inch (psi)", 6894.757293168], ["mmhg", "mm of mercury (mmHg)", 133.322387415],
      ["inhg", "Inch of mercury (inHg)", 3386.388640341], ["torr", "Torr", 101325 / 760],
    ], def: ["bar", "psi"] },
    angle: { label: "Angle", base: "°", units: [
      ["deg", "Degree (°)", 1], ["rad", "Radian (rad)", 180 / Math.PI], ["grad", "Gradian (gon)", 0.9], ["arcmin", "Arcminute (′)", 1 / 60],
      ["arcsec", "Arcsecond (″)", 1 / 3600], ["turn", "Turn", 360],
    ], def: ["deg", "rad"] },
    frequency: { label: "Frequency", base: "Hz", units: [
      ["hz", "Hertz (Hz)", 1], ["khz", "Kilohertz (kHz)", 1e3], ["mhz", "Megahertz (MHz)", 1e6], ["ghz", "Gigahertz (GHz)", 1e9], ["rpm", "Revolutions per minute (rpm)", 1 / 60],
    ], def: ["ghz", "mhz"] },
    force: { label: "Force", base: "N", units: [
      ["n", "Newton (N)", 1], ["kn", "Kilonewton (kN)", 1e3], ["lbf", "Pound-force (lbf)", 4.4482216152605], ["kgf", "Kilogram-force (kgf)", 9.80665], ["dyn", "Dyne (dyn)", 1e-5],
    ], def: ["n", "lbf"] },
    screen: { label: "Screen & CSS", base: "px", units: [
      ["px", "Pixel (px, CSS)", 1], ["pt", "Point (pt)", 96 / 72], ["pc", "Pica (pc)", 16], ["rem", "rem / em (16 px base)", 16],
      ["in", "Inch (in)", 96], ["cm", "Centimetre (cm)", 96 / 2.54], ["mm", "Millimetre (mm)", 96 / 25.4], ["q", "Quarter-millimetre (Q)", 96 / 101.6],
      ["twip", "Twip (Word/RTF)", 96 / 1440], ["emu", "EMU (Office)", 96 / 914400],
    ], def: ["px", "rem"], note: "CSS units at 96 px per inch and a 16 px root font size." },
    fuel: { label: "Fuel economy", special: true, units: [
      ["l100", "Litres per 100 km"], ["kml", "Kilometres per litre"], ["mpgus", "Miles per gallon (US)"], ["mpguk", "Miles per gallon (UK)"],
    ], def: ["l100", "mpgus"] },
    currency: { label: "Currency", special: true, units: [], def: ["USD", "EUR"] },
    base: { label: "Number base", special: true, units: [
      ["2", "Binary (base 2)"], ["8", "Octal (base 8)"], ["10", "Decimal (base 10)"], ["16", "Hexadecimal (base 16)"], ["36", "Base 36"],
    ], def: ["10", "16"] },
  };

  /* ---------- special conversions ---------- */
  const TEMP_TO_K = { c: (v) => v + 273.15, f: (v) => (v - 32) * 5 / 9 + 273.15, k: (v) => v, r: (v) => v * 5 / 9 };
  const TEMP_FROM_K = { c: (k) => k - 273.15, f: (k) => (k - 273.15) * 9 / 5 + 32, k: (k) => k, r: (k) => k * 9 / 5 };
  // Fuel economy via km per litre
  const KML_PER = { mpgus: 1.609344 / 3.785411784, mpguk: 1.609344 / 4.54609 };
  const FUEL_TO_KML = { l100: (v) => 100 / v, kml: (v) => v, mpgus: (v) => v * KML_PER.mpgus, mpguk: (v) => v * KML_PER.mpguk };
  const FUEL_FROM_KML = { l100: (k) => 100 / k, kml: (k) => k, mpgus: (k) => k / KML_PER.mpgus, mpguk: (k) => k / KML_PER.mpguk };

  let rates = null; // { rates: {USD:1, EUR:...}, updated, source }
  let cat = "length";

  function parseNum(s) {
    s = String(s).trim().replace(/\s/g, "");
    if (!s) return NaN;
    if (/^-?[\d.,]+$/.test(s) && s.includes(",") && !s.includes(".")) {
      // "1,5" -> 1.5 but "1,000" -> 1000
      s = /,\d{3}$/.test(s) && !/,\d{3},?\d{1,2}$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
    } else s = s.replace(/,/g, "");
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
  }
  function fmt(n) {
    if (!Number.isFinite(n)) return "–";
    if (n === 0) return "0";
    const a = Math.abs(n);
    if (a >= 1e15 || a < 1e-6) return n.toExponential(6).replace(/\.?0+e/, "e");
    return n.toLocaleString(undefined, { maximumSignificantDigits: 10 });
  }

  function convert(v, from, to) {
    const c = CATS[cat];
    if (cat === "temperature") return TEMP_FROM_K[to](TEMP_TO_K[from](v));
    if (cat === "fuel") return v === 0 ? NaN : FUEL_FROM_KML[to](FUEL_TO_KML[from](v));
    if (cat === "currency") { if (!rates) return NaN; return (v / rates.rates[from]) * rates.rates[to]; }
    const f = c.units.find((u) => u[0] === from)[2], t = c.units.find((u) => u[0] === to)[2];
    return (v * f) / t;
  }
  function convertBase(text, from, to) {
    const digits = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, Number(from));
    let s = text.trim().toLowerCase().replace(/[\s_]/g, "");
    const neg = s.startsWith("-"); if (neg) s = s.slice(1);
    s = s.replace(/^0[xbo]/, "");
    if (!s || [...s].some((ch) => !digits.includes(ch)) || s.length > 200) return null;
    let n = 0n;
    for (const ch of s) n = n * BigInt(from) + BigInt(digits.indexOf(ch));
    const out = n.toString(Number(to)).toUpperCase();
    return (neg && n !== 0n ? "-" : "") + out;
  }

  function unitList() {
    if (cat !== "currency") return CATS[cat].units.map((u) => [u[0], u[1]]);
    if (!rates) return [["USD", "USD"], ["EUR", "EUR"]];
    let names; try { names = new Intl.DisplayNames(undefined, { type: "currency" }); } catch { names = null; }
    return Object.keys(rates.rates).sort().map((code) => [code, `${code} – ${names?.of(code) || code}`]);
  }

  function fillUnits(keep) {
    const units = unitList();
    const saved = window.App.settings.convert?.[cat];
    const [df, dt] = keep || saved || CATS[cat].def;
    for (const [id, def] of [["convFrom", df], ["convTo", dt]]) {
      const sel = $(id); sel.replaceChildren();
      for (const [v, l] of units) { const o = document.createElement("option"); o.value = v; o.textContent = l; sel.append(o); }
      sel.value = units.some((u) => u[0] === def) ? def : units[0][0];
    }
    if ($("convFrom").value === $("convTo").value && units.length > 1) $("convTo").value = units[1][0];
  }

  function remember() {
    const convert = { ...(window.App.settings.convert || {}), _cat: cat, [cat]: [$("convFrom").value, $("convTo").value] };
    window.App.saveSettings({ convert });
  }

  function update() {
    const from = $("convFrom").value, to = $("convTo").value, raw = $("convValue").value;
    const unitShort = (id) => (cat === "currency" ? id : (unitList().find((u) => u[0] === id)?.[1] || id).replace(/^.*\((.*)\)$/, "$1"));
    const allBody = $("convAll"); allBody.replaceChildren();
    $("convNote").textContent = "";
    if (cat === "base") {
      const r = convertBase(raw, from, to);
      $("convResult").textContent = r ?? "Not a valid number in that base";
      $("convFormula").textContent = "";
      for (const [id, label] of unitList()) {
        const tr = document.createElement("tr"); if (id === to) tr.className = "cur";
        const a = document.createElement("td"); a.textContent = label;
        const b = document.createElement("td"); b.textContent = convertBase(raw, from, id) ?? "–";
        tr.append(a, b); tr.onclick = () => { $("convTo").value = id; remember(); update(); };
        allBody.append(tr);
      }
      return;
    }
    const v = parseNum(raw);
    if (cat === "currency" && !rates) {
      $("convResult").textContent = "Loading exchange rates…";
      $("convFormula").textContent = "";
      return;
    }
    const r = convert(v, from, to);
    $("convResult").replaceChildren(fmt(r));
    if (Number.isFinite(r)) { const s = document.createElement("small"); s.textContent = unitShort(to); $("convResult").append(s); }
    const one = convert(1, from, to);
    $("convFormula").textContent = Number.isNaN(v) ? "Type a number to convert."
      : cat === "temperature" || cat === "fuel" ? `${fmt(v)} ${unitShort(from)} = ${fmt(r)} ${unitShort(to)}`
      : `1 ${unitShort(from)} = ${fmt(one)} ${unitShort(to)}`;
    for (const [id, label] of unitList()) {
      if (id === from) continue;
      const tr = document.createElement("tr"); if (id === to) tr.className = "cur";
      const a = document.createElement("td"); a.textContent = label;
      const b = document.createElement("td"); b.textContent = Number.isNaN(v) ? "–" : fmt(convert(v, from, id));
      tr.append(a, b); tr.onclick = () => { $("convTo").value = id; remember(); update(); };
      allBody.append(tr);
    }
    if (CATS[cat].note) $("convNote").textContent = CATS[cat].note;
    if (cat === "currency" && rates) {
      const when = new Date(rates.updated).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      const note = $("convNote");
      note.append(`Rates updated ${when}${rates.stale ? " (offline, using saved rates)" : ""}. `);
      const a = document.createElement("a"); a.href = "https://www.exchangerate-api.com"; a.textContent = "Rates by Exchange Rate API";
      a.style.color = "var(--accent)";
      a.onclick = (e) => { e.preventDefault(); window.api.openUrl("https://www.exchangerate-api.com"); };
      note.append(a, ". For information only, not for trading.");
    }
  }

  async function loadRates() {
    if (rates) return;
    const r = await window.api.getRates();
    if (r?.rates) { rates = r; if (cat === "currency") { fillUnits(); update(); } }
    else if (cat === "currency") { $("convResult").textContent = "Couldn't load exchange rates. Check your internet connection."; }
  }

  function selectCat(id) {
    const tool = (window.DevTools || []).find((t) => t.id === id);
    document.querySelectorAll("#convCats .chip, #devCats .chip").forEach((c) => c.classList.toggle("on", c.dataset.cat === id));
    $("convUnits").hidden = !!tool;
    $("devPanel").hidden = !tool;
    if (tool) {
      const p = $("devPanel"); p.replaceChildren();
      const h = document.createElement("h3"); h.className = "dv-title"; h.textContent = tool.label; p.append(h);
      tool.build(p);
      return;
    }
    cat = id;
    $("convValue").inputMode = id === "base" ? "text" : "decimal";
    if (id === "base" && !/^[0-9a-z]+$/i.test($("convValue").value.trim())) $("convValue").value = "255";
    fillUnits();
    update();
    if (id === "currency") loadRates();
  }

  for (const [id, c] of Object.entries(CATS)) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.cat = id; b.textContent = c.label;
    b.onclick = () => { selectCat(id); remember(); };
    $("convCats").append(b);
  }
  for (const t of window.DevTools || []) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.cat = t.id; b.textContent = t.label;
    b.onclick = () => { selectCat(t.id); window.App.saveSettings({ convert: { ...(window.App.settings.convert || {}), _cat: t.id } }); };
    $("devCats").append(b);
  }
  $("convValue").addEventListener("input", update);
  $("convFrom").addEventListener("change", () => { remember(); update(); });
  $("convTo").addEventListener("change", () => { remember(); update(); });
  $("convSwap").onclick = () => { const f = $("convFrom").value; $("convFrom").value = $("convTo").value; $("convTo").value = f; remember(); update(); };
  $("convCopy").onclick = async () => {
    const text = $("convResult").textContent;
    try { await navigator.clipboard.writeText(text); $("convCopy").textContent = "Copied"; } catch { $("convCopy").textContent = "Couldn't copy"; }
    setTimeout(() => { $("convCopy").textContent = "Copy result"; }, 1500);
  };
  document.addEventListener("appready", () => {
    const savedCat = window.App.settings.convert?._cat;
    selectCat(CATS[savedCat] || (window.DevTools || []).some((t) => t.id === savedCat) ? savedCat : "length");
  });
  window.Convert = { convert: (c, v, f, t) => { const prev = cat; cat = c; const r = c === "base" ? convertBase(String(v), f, t) : convert(v, f, t); cat = prev; return r; }, parseNum, fmt };
})();
