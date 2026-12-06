"use strict";
// Quick-add parsing and repeat (recurrence) maths for Today's Tasks.
// Works as a plain script in the windows (window.TaskParse) and as a Node module in the main process.
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return key(d); };
  const dow = (k) => fromKey(k).getDay();
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const DAY_RE = "(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)";
  const dayIndex = (w) => DAYS.findIndex((d) => d.startsWith(w.toLowerCase().slice(0, 3)));
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MON_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const monIndex = (m) => MONTHS.indexOf(m.toLowerCase().slice(0, 3));
  const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

  /* ---------------- repeat rules ----------------
     { freq: "day" | "weekday" | "week" | "month" | "year", every: n, days?: [0-6], dom?: 1-31, until?: "YYYY-MM-DD" } */
  function nextDate(k, r) {
    const every = Math.max(1, r.every || 1);
    if (r.freq === "day") return addDays(k, every);
    if (r.freq === "weekday") { let n = addDays(k, 1); while ([0, 6].includes(dow(n))) n = addDays(n, 1); return n; }
    if (r.freq === "week") {
      const days = Array.isArray(r.days) && r.days.length ? r.days : [dow(k)];
      const weekStart = (x) => addDays(x, -((dow(x) + 6) % 7)); // Monday
      for (let i = 1; i <= 7; i++) {
        const c = addDays(k, i);
        if (days.includes(dow(c))) return weekStart(c) !== weekStart(k) && every > 1 ? addDays(c, (every - 1) * 7) : c;
      }
    }
    if (r.freq === "month") {
      const d = fromKey(k), dom = r.dom || d.getDate();
      const m = d.getMonth() + every, y = d.getFullYear() + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
      return key(new Date(y, mm, Math.min(dom, daysInMonth(y, mm))));
    }
    if (r.freq === "year") {
      const d = fromKey(k), dom = r.dom || d.getDate(), y = d.getFullYear() + every;
      return key(new Date(y, d.getMonth(), Math.min(dom, daysInMonth(y, d.getMonth()))));
    }
    return null;
  }
  // First date on or after `k` that fits the rule (used when a repeat is set without a date).
  function firstDate(k, r) {
    if (r.freq === "weekday" && [0, 6].includes(dow(k))) return nextDate(k, r);
    if (r.freq === "week" && Array.isArray(r.days) && r.days.length && !r.days.includes(dow(k))) return nextDate(addDays(k, -1), { ...r, every: 1 });
    return k;
  }
  // Dates after `start` up to `to` (inclusive), for showing future repeats in the calendar.
  function occurrences(start, r, to, max = 120) {
    const out = [];
    let k = start;
    for (let i = 0; i < max; i++) {
      k = nextDate(k, r);
      if (!k || k > to || (r.until && k > r.until)) break;
      out.push(k);
    }
    return out;
  }
  function describe(r) {
    if (!r) return "";
    const n = r.every || 1;
    const names = (r.days || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAYS[d].slice(0, 3).replace(/^./, (c) => c.toUpperCase()));
    let s = r.freq === "weekday" ? "Every weekday"
      : r.freq === "day" ? (n === 1 ? "Daily" : `Every ${n} days`)
      : r.freq === "week" ? (n === 1 ? "Weekly" : `Every ${n} weeks`) + (names.length ? ` on ${names.join(", ")}` : "")
      : r.freq === "month" ? (n === 1 ? "Monthly" : `Every ${n} months`)
      : r.freq === "year" ? (n === 1 ? "Yearly" : `Every ${n} years`) : "";
    if (r.until) s += ` until ${fromKey(r.until).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    return s;
  }

  /* ---------------- quick add ----------------
     "Buy eggs tomorrow 9am #Groceries !urgent !high every week remind 15m" */
  function parse(input, opts = {}) {
    const lists = opts.lists || [];
    const todayK = opts.today || key(new Date());
    let s = " " + String(input || "") + " ";
    const out = { tokens: [] };
    const cut = (m) => { s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); };
    const tok = (kind, label) => out.tokens.push({ kind, label });
    const take = (re, fn) => { const m = re.exec(s); if (m && fn(m) !== false) { cut(m); return true; } return false; };

    // #List (longest matching list name)
    const hashAt = s.search(/(^|\s)#\S/);
    if (hashAt >= 0) {
      const start = s.indexOf("#", hashAt);
      const after = s.slice(start + 1).toLowerCase();
      // "#My tasks" and "#MyTasks" both work (names are also matched without their spaces).
      const cands = [];
      for (const l of lists) for (const form of new Set([l.name.toLowerCase(), l.name.toLowerCase().replace(/\s+/g, "")])) {
        if (form && after.startsWith(form) && /^(\s|$|[,.;!])/.test(after.slice(form.length))) cands.push({ l, len: form.length });
      }
      const hit = cands.sort((a, b) => b.len - a.len)[0];
      if (hit) { out.listId = hit.l.id; tok("list", hit.l.name); s = s.slice(0, start) + " " + s.slice(start + 1 + hit.len); }
    }
    // !urgent and priority
    take(/\s(!!|!urgent|!u)(?=\s)/i, () => { out.urgent = true; tok("urgent", "Urgent"); });
    take(/\s!(high|h|3|medium|med|m|2|low|l|1)(?=\s)/i, (m) => {
      const v = m[1].toLowerCase();
      out.priority = /^(high|h|3)$/.test(v) ? 3 : /^(medium|med|m|2)$/.test(v) ? 2 : 1;
      tok("priority", ["", "Low", "Medium", "High"][out.priority] + " priority");
    });
    // repeat (+ until)
    let rep = null;
    take(new RegExp(`\\s(?:repeat\\s+)?every\\s+(?:(other)\\s+)?(?:(\\d+)\\s+)?(day|days|weekday|weekdays|week|weeks|month|months|year|years|${DAY_RE}(?:\\s*(?:,|and|&)\\s*${DAY_RE})*)(?=\\s)`, "i"), (m) => {
      const every = m[1] ? 2 : m[2] ? Number(m[2]) : 1;
      const w = m[3].toLowerCase();
      if (/^weekdays?$/.test(w)) rep = { freq: "weekday", every: 1 };
      else if (/^days?$/.test(w)) rep = { freq: "day", every };
      else if (/^weeks?$/.test(w)) rep = { freq: "week", every };
      else if (/^months?$/.test(w)) rep = { freq: "month", every };
      else if (/^years?$/.test(w)) rep = { freq: "year", every };
      else rep = { freq: "week", every, days: [...new Set(w.split(/\s*(?:,|and|&)\s*/).map(dayIndex).filter((x) => x >= 0))] };
    });
    if (!rep) take(/\s(daily|weekly|monthly|yearly|annually|weekdays)(?=\s)/i, (m) => {
      const w = m[1].toLowerCase();
      rep = { freq: w === "daily" ? "day" : w === "weekly" ? "week" : w === "monthly" ? "month" : w === "weekdays" ? "weekday" : "year", every: 1 };
    });
    // reminder ("remind 15m", "remind me 1 hour before")
    take(/\sremind(?:\s+me)?\s+(\d+)\s*(m|min|mins|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?)(?:\s+before)?(?=\s)/i, (m) => {
      const u = m[2][0].toLowerCase(), n = Number(m[1]);
      const min = n * (u === "m" ? 1 : u === "h" ? 60 : u === "d" ? 1440 : 10080);
      if (min > 40320) return false;
      out.remindMin = min; tok("remind", `Remind ${m[1]}${u === "m" ? " min" : u === "h" ? " h" : u === "d" ? " d" : " wk"} before`);
    });
    // "until <date>" for a repeat (read before the due date so it isn't taken as one)
    let until = null;
    const yearFor = (mi, d, y) => (y ? Number(y) : (() => { const t = fromKey(todayK); return key(new Date(t.getFullYear(), mi, d)) < todayK ? t.getFullYear() + 1 : t.getFullYear(); })());
    take(new RegExp(`\\suntil\\s+(?:(\\d{4})-(\\d{2})-(\\d{2})|${MON_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?|(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON_RE}(?:,?\\s+(\\d{4}))?)(?=\\s)`, "i"), (m) => {
      if (m[1]) until = `${m[1]}-${m[2]}-${m[3]}`;
      else if (m[4]) { const mi = monIndex(m[4]), d = Number(m[5]); until = key(new Date(yearFor(mi, d, m[6]), mi, d)); }
      else { const mi = monIndex(m[8]), d = Number(m[7]); until = key(new Date(yearFor(mi, d, m[9]), mi, d)); }
    });
    // date
    let date = null;
    take(/\s(?:on\s+|due\s+|by\s+)?(today|tonight|tod)(?=\s)/i, (m) => { date = todayK; if (/tonight/i.test(m[1]) && !out.start) out.start = "20:00"; });
    if (!date) take(/\s(?:on\s+|due\s+|by\s+)?(tomorrow|tmrw|tmr)(?=\s)/i, () => { date = addDays(todayK, 1); });
    if (!date) take(/\s(?:on\s+|due\s+|by\s+)?next\s+week(?=\s)/i, () => { let k = addDays(todayK, 1); while (dow(k) !== 1) k = addDays(k, 1); date = k; });
    if (!date) take(/\sin\s+(\d+|a|an|one|two|three)\s+(day|days|week|weeks|month|months)(?=\s)/i, (m) => {
      const n = ({ a: 1, an: 1, one: 1, two: 2, three: 3 })[m[1].toLowerCase()] || Number(m[1]);
      const u = m[2][0].toLowerCase();
      if (u === "d") date = addDays(todayK, n);
      else if (u === "w") date = addDays(todayK, 7 * n);
      else { const d = fromKey(todayK); date = key(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), daysInMonth(d.getFullYear(), d.getMonth() + n)))); }
    });
    if (!date) take(/\s(?:on\s+|due\s+|by\s+)?(\d{4})-(\d{2})-(\d{2})(?=\s)/, (m) => { date = `${m[1]}-${m[2]}-${m[3]}`; });
    const fixYear = (mi, d) => {
      const t = fromKey(todayK); let y = t.getFullYear();
      if (d > daysInMonth(y, mi)) return false;
      if (key(new Date(y, mi, d)) < todayK) y++;
      date = key(new Date(y, mi, d));
    };
    if (!date) take(new RegExp(`\\s(?:on\\s+|due\\s+|by\\s+)?${MON_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?(?=\\s)`, "i"), (m) => {
      if (m[3]) { date = key(new Date(Number(m[3]), monIndex(m[1]), Number(m[2]))); return; }
      return fixYear(monIndex(m[1]), Number(m[2]));
    });
    if (!date) take(new RegExp(`\\s(?:on\\s+|due\\s+|by\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON_RE}(?:,?\\s+(\\d{4}))?(?=\\s)`, "i"), (m) => {
      if (m[3]) { date = key(new Date(Number(m[3]), monIndex(m[2]), Number(m[1]))); return; }
      return fixYear(monIndex(m[2]), Number(m[1]));
    });
    if (!date) take(new RegExp(`\\s(?:on\\s+|due\\s+|by\\s+)?(?:next\\s+|this\\s+)?${DAY_RE}(?=\\s)`, "i"), (m) => {
      const want = dayIndex(m[1]); let k = addDays(todayK, 1);
      while (dow(k) !== want) k = addDays(k, 1);
      date = k;
    });
    // until (after the date words, so "until dec 31" isn't read as the due date)
    // time
    take(/\s(?:at\s+|@)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)/i, (m) => {
      let h = Number(m[1]); if (h < 1 || h > 12) return false;
      const pm = /^p/i.test(m[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0;
      out.start = `${pad(h)}:${m[2] || "00"}`;
    }) || take(/\s(?:at\s+|@)([01]?\d|2[0-3]):([0-5]\d)(?=\s)|\s([01]\d|2[0-3]):([0-5]\d)(?=\s)/, (m) => {
      out.start = `${pad(Number(m[1] ?? m[3]))}:${m[2] ?? m[4]}`;
    }) || take(/\s(?:at\s+)?(noon|midday|midnight)(?=\s)/i, (m) => { out.start = /mid/i.test(m[1]) && /night/i.test(m[1]) ? "00:00" : "12:00"; });

    if (rep) {
      if (until) rep.until = until;
      if (rep.freq === "month" || rep.freq === "year") rep.dom = Number((date || todayK).slice(8));
      out.repeat = rep;
      if (!date) date = firstDate(todayK, rep);
      tok("repeat", describe(rep));
    }
    if (date) { out.date = date; tok("date", date === todayK ? "Today" : date === addDays(todayK, 1) ? "Tomorrow" : fromKey(date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })); }
    if (out.start) {
      const [h, mi] = out.start.split(":").map(Number);
      tok("time", new Date(2000, 0, 1, h, mi).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
      if (!out.date) {
        // A time with no date belongs to the day being added to (the calendar's selected day), else today.
        out.date = opts.defaultDate || todayK;
        out.tokens.push({ kind: "date", label: out.date === todayK ? "Today" : fromKey(out.date).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) });
      }
    }
    if (out.remindMin !== undefined) {
      if (out.start) out.reminders = [{ min: out.remindMin }];
      else if (out.date) { // no time: remind at 9:00 on the day minus the offset
        const d = fromKey(out.date); d.setHours(9, 0, 0, 0); d.setMinutes(d.getMinutes() - out.remindMin);
        out.reminders = [{ at: `${key(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` }];
      }
      delete out.remindMin;
    }
    out.text = s.replace(/\s+/g, " ").trim();
    return out;
  }

  const api = { parse, nextDate, firstDate, occurrences, describe, key, fromKey, addDays };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TaskParse = api;
})(typeof window !== "undefined" ? window : this);
