"use strict";
// Jobs tab: results from job boards with public feeds (filtered and sorted here, instantly),
// a preview panel with the complete listing, and one-click searches on the big job sites.
(function () {
  const $ = (id) => document.getElementById(id);
  const enc = encodeURIComponent;

  // Search pages of popular job sites. {q} keywords, {l} location. Sites can change their URLs over time.
  const SITES = [
    { id: "linkedin", name: "LinkedIn", url: (q, l, r) => `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}&location=${enc(l)}${r ? "&f_WT=2" : ""}` },
    { id: "indeed", name: "Indeed", url: (q, l, r) => `https://www.indeed.com/jobs?q=${enc(q)}&l=${enc(r && !l ? "Remote" : l)}` },
    { id: "google", name: "Google Jobs", url: (q, l, r) => `https://www.google.com/search?q=${enc(`${q} jobs ${r ? "remote " : ""}${l}`.trim())}&ibp=htl;jobs` },
    { id: "glassdoor", name: "Glassdoor", url: (q, l) => `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${enc(q)}${l ? "&locKeyword=" + enc(l) : ""}` },
    { id: "ziprecruiter", name: "ZipRecruiter", url: (q, l, r) => `https://www.ziprecruiter.com/jobs-search?search=${enc(q)}&location=${enc(r && !l ? "Remote" : l)}` },
    { id: "monster", name: "Monster", url: (q, l) => `https://www.monster.com/jobs/search?q=${enc(q)}&where=${enc(l)}` },
    { id: "dice", name: "Dice (tech)", url: (q, l) => `https://www.dice.com/jobs?q=${enc(q)}&location=${enc(l)}` },
    { id: "simplyhired", name: "SimplyHired", url: (q, l) => `https://www.simplyhired.com/search?q=${enc(q)}&l=${enc(l)}` },
    { id: "careerbuilder", name: "CareerBuilder", url: (q, l) => `https://www.careerbuilder.com/jobs?keywords=${enc(q)}&location=${enc(l)}` },
    { id: "wellfound", name: "Wellfound (startups)", url: (q) => `https://wellfound.com/jobs?keywords=${enc(q)}` },
    { id: "weworkremotely", name: "We Work Remotely", url: (q) => `https://weworkremotely.com/remote-jobs/search?term=${enc(q)}` },
    { id: "remotive", name: "Remotive", url: (q) => `https://remotive.com/remote-jobs?query=${enc(q)}` },
    { id: "jooble", name: "Jooble", url: (q, l) => `https://jooble.org/SearchResult?ukw=${enc(q)}${l ? "&rgns=" + enc(l) : ""}` },
    { id: "usajobs", name: "USAJOBS (US gov.)", url: (q, l) => `https://www.usajobs.gov/search/results/?k=${enc(q)}&l=${enc(l)}` },
    { id: "reed", name: "Reed (UK)", url: (q, l) => `https://www.reed.co.uk/jobs?keywords=${enc(q)}${l ? "&location=" + enc(l) : ""}` },
    { id: "totaljobs", name: "Totaljobs (UK)", url: (q, l) => `https://www.totaljobs.com/jobs/${enc(q.replace(/\s+/g, "-"))}${l ? "/in-" + enc(l.replace(/\s+/g, "-")) : ""}` },
    { id: "seek", name: "Seek (AU/NZ)", url: (q, l) => `https://www.seek.com.au/jobs?keywords=${enc(q)}${l ? "&where=" + enc(l) : ""}` },
    { id: "workopolis", name: "Workopolis (CA)", url: (q, l, r) => `https://www.workopolis.com/search?q=${enc(q)}&l=${enc(r && !l ? "Remote" : l)}` },
    { id: "indeedca", name: "Indeed Canada", url: (q, l, r) => `https://ca.indeed.com/jobs?q=${enc(q)}&l=${enc(r && !l ? "Remote" : l)}` },
    { id: "jobbank", name: "Job Bank (CA gov.)", url: (q, l) => `https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring=${enc(q)}&locationstring=${enc(l)}` },
    { id: "talent", name: "Talent.com (CA)", url: (q, l) => `https://ca.talent.com/jobs?k=${enc(q)}&l=${enc(l)}` },
    { id: "eluta", name: "Eluta (CA)", url: (q, l) => `https://www.eluta.ca/search?q=${enc(`${q} ${l}`.trim())}` },
    { id: "stepstone", name: "StepStone (EU)", url: (q, l) => `https://www.stepstone.de/jobs/${enc(q.replace(/\s+/g, "-"))}${l ? "/in-" + enc(l.replace(/\s+/g, "-")) : ""}` },
  ];
  const DEFAULT_SITES = ["linkedin", "indeed", "google", "glassdoor", "workopolis"];
  const NEWLY_ADDED_ON = ["workopolis"]; // ticked once for people who already had a saved list
  let srcOff = new Set();  // result sources the person switched off with the chips

  let all = [];          // every job the feeds returned for the last search
  let lastRes = null;    // { errors, sources, sourceCount }
  let shown = [];        // after keywords + filters
  let selectedId = null;
  let searchedQ = "";

  const st = () => window.App.settings.jobs || {};
  const query = () => ({ q: $("jobQ").value.trim(), l: $("jobL").value.trim(), remote: $("jobRemote").checked });
  const filters = () => ({
    posted: $("jfPosted").value, type: $("jfType").value, level: $("jfLevel").value,
    match: $("jfMatch").value, sort: $("jfSort").value, salary: $("jfSalary").checked,
    exclude: $("jfExclude").value.trim(), style: $("jfStyle").value, lang: $("jfLang").value,
    minPay: Math.max(0, Number($("jfMinPay").value) || 0), company: $("jfCompany").value.trim(), hideSaved: $("jfHideSaved").checked,
    off: [...srcOff],
  });
  function remember() {
    const checked = SITES.filter((s) => $("site-" + s.id)?.checked).map((s) => s.id);
    window.App.saveSettings({ jobs: { ...st(), ...query(), sites: checked, known: SITES.map((s) => s.id), filters: filters() } });
  }

  /* ---------- job sites ---------- */
  function renderSites() {
    const box = $("jobSites"); box.replaceChildren();
    let chosen = Array.isArray(st().sites) ? st().sites : DEFAULT_SITES;
    const known = Array.isArray(st().known) ? st().known : [];
    const fresh = NEWLY_ADDED_ON.filter((id) => !known.includes(id) && !chosen.includes(id));
    if (Array.isArray(st().sites) && fresh.length) chosen = [...chosen, ...fresh];
    for (const s of SITES) {
      const row = document.createElement("label"); row.className = "site";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "site-" + s.id; cb.checked = chosen.includes(s.id);
      cb.onchange = () => { remember(); syncSelAll(); };
      const a = document.createElement("a"); a.href = "#"; a.textContent = s.name; a.title = `Search ${s.name} here in the app (you can save jobs from it)`;
      a.onclick = (e) => { e.preventDefault(); viewSites(s.id); };
      const ext = document.createElement("a"); ext.href = "#"; ext.className = "site-ext"; ext.textContent = "↗"; ext.title = `Open ${s.name} in your web browser`;
      ext.setAttribute("aria-label", `Open ${s.name} in your web browser`);
      ext.onclick = (e) => { e.preventDefault(); openSite(s); };
      row.append(cb, a, ext); box.append(row);
    }
    if (fresh.length || !known.length) remember();
    syncSelAll();
  }
  function needQuery() {
    if (!query().q) { $("jobQ").focus(); window.App.setStatus("Type a job title or keywords first."); return true; }
    return false;
  }
  function openSite(s) {
    if (needQuery()) return;
    const { q, l, remote } = query();
    window.api.openUrl(s.url(q, l, remote));
  }
  function syncSelAll() {
    const boxes = SITES.map((s) => $("site-" + s.id)).filter(Boolean);
    const allOn = boxes.length && boxes.every((b) => b.checked);
    $("jobSelAll").textContent = allOn ? "Deselect all" : "Select all";
    $("jobSelAll").title = allOn ? "Untick every job site" : "Tick every job site";
  }
  $("jobSelAll").onclick = () => {
    const boxes = SITES.map((s) => $("site-" + s.id)).filter(Boolean);
    const on = !boxes.every((b) => b.checked);
    boxes.forEach((b) => { b.checked = on; });
    remember(); syncSelAll();
  };
  // Opens the job sites inside the app, one tab per ticked site (plus the one clicked).
  function viewSites(firstId) {
    if (needQuery()) return;
    const { q, l, remote } = query();
    const chosen = SITES.filter((s) => $("site-" + s.id).checked || s.id === firstId);
    if (!chosen.length) { window.App.setStatus("Tick the job sites you want to view."); return; }
    window.api.openJobViewer({ sites: chosen.map((s) => ({ id: s.id, name: s.name, url: s.url(q, l, remote) })), first: firstId || chosen[0].id });
  }
  $("jobViewAll").onclick = () => viewSites();
  $("jobViewTop").onclick = () => viewSites();
  $("jobOpenAll").onclick = () => {
    if (needQuery()) return;
    const chosen = SITES.filter((s) => $("site-" + s.id).checked);
    if (!chosen.length) { window.App.setStatus("Tick the job sites you want to open."); return; }
    chosen.forEach((s, i) => setTimeout(() => openSite(s), i * 250));
  };

  /* ---------- matching, filters, sorting ---------- */
  // Accent-insensitive: "integration" also finds "Intégration".
  const fold = (s) => s.normalize("NFD").replace(/\p{M}+/gu, "");
  const foldHay = (j) => j._f || (j._f = { hay: fold(j.hay), title: fold(j.title.toLowerCase()), tags: fold(j.tags.join(" ").toLowerCase()), company: fold(j.company.toLowerCase()) });
  const words = (s) => fold(s).toLowerCase().split(/[\s,;]+/).map((w) => w.replace(/^[^\p{L}\p{N}#+.]+|[^\p{L}\p{N}#+]+$/gu, "")).filter((w) => w.length > 1);
  // Short words (like "CPI", "SD", "MM") must match as whole words, so "CPI" doesn't hit "recipient".
  const hasWord = (hay, w) => (w.length <= 3 ? new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u").test(hay) : hay.includes(w));
  const savedUrls = () => new Set(tasks.filter((t) => t.url).map((t) => t.url));
  const style = (j) => (j.hybrid ? "hybrid" : j.remote ? "remote" : "onsite");
  const ageDays = (j) => (j.date ? (Date.now() - Date.parse(j.date)) / 86400000 : Infinity);

  function score(j, ws) {
    const F = foldHay(j), title = F.title, tags = F.tags;
    let s = 0;
    for (const w of ws) {
      if (title.includes(w)) s += 6;
      if (tags.includes(w)) s += 3;
      if (F.company.includes(w)) s += 1;
      const n = F.hay.split(w).length - 1;
      s += Math.min(n, 5);
    }
    if (ws.length > 1 && title.includes(ws.join(" "))) s += 10; // exact phrase in the title
    return s - Math.min(ageDays(j), 60) / 20;                   // gently prefer newer posts
  }

  // Jobs matching the keywords and location (before the optional filters) — used for the counts.
  function baseMatches() {
    const { l, remote } = query();
    const ws = words(searchedQ);
    const f = filters();
    const loc = l.toLowerCase();
    return all.filter((j) => {
      const F = foldHay(j);
      const hay = f.match === "title" ? F.title + " " + fold((j.tTitle || "").toLowerCase()) : F.hay + " " + fold((j.tTitle || "").toLowerCase());
      // Boards that search for us (j.kw) already matched the words; their short snippets may not show them.
      const ok = j.kw && f.match !== "title" ? true : f.match === "any" ? ws.some((w) => hasWord(hay, w)) : ws.every((w) => hasWord(hay, w));
      if (!ok) return false;
      if (remote && !j.remote && !j.hybrid) return false;
      if (loc && !j.locOk && !(fold(j.location.toLowerCase()).includes(fold(loc)) || (j.remote && /remote|anywhere|worldwide/.test(loc)))) return false;
      return true;
    });
  }
  function passes(j, f, skip) {
    if (skip !== "posted" && f.posted !== "any" && !(ageDays(j) <= Number(f.posted))) return false;
    if (skip !== "type" && f.type !== "any" && !j.types.includes(f.type)) return false;
    if (skip !== "level" && f.level !== "any" && !(f.level === "Mid" ? j.level === "Mid" || !j.level : j.level === f.level)) return false;
    if (skip !== "source" && f.off.includes(j.source)) return false;
    if (skip !== "style" && f.style !== "any" && style(j) !== f.style) return false;
    if (skip !== "lang" && f.lang !== "any" && (f.lang === "en" ? isForeign(j) : !isForeign(j))) return false;
    if (f.salary && !j.salary) return false;
    if (f.minPay && !(j.salaryNum >= f.minPay)) return false;
    if (f.company && !fold(j.company.toLowerCase()).includes(fold(f.company.toLowerCase()))) return false;
    if (f.hideSaved && f._saved?.has(j.url)) return false;
    if (f.exclude) {
      const ex = words(f.exclude);
      const F = foldHay(j);
      const hay = F.title + " " + F.company + " " + F.tags + " " + fold((j.tTitle || "").toLowerCase());
      if (ex.some((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function setOptionCounts(base, f) {
    const label = (sel, value, count) => {
      const o = [...$(sel).options].find((x) => x.value === value);
      if (!o) return;
      o.dataset.label = o.dataset.label || o.textContent;
      o.textContent = value === "any" ? o.dataset.label : `${o.dataset.label} (${count})`;
    };
    const p = base.filter((j) => passes(j, f, "posted"));
    for (const v of ["1", "3", "7", "14", "30"]) label("jfPosted", v, p.filter((j) => ageDays(j) <= Number(v)).length);
    const t = base.filter((j) => passes(j, f, "type"));
    for (const v of ["Full-time", "Part-time", "Contract", "Internship"]) label("jfType", v, t.filter((j) => j.types.includes(v)).length);
    const lv = base.filter((j) => passes(j, f, "level"));
    for (const v of ["Entry", "Junior", "Mid", "Senior", "Lead"]) label("jfLevel", v, lv.filter((j) => (v === "Mid" ? j.level === "Mid" || !j.level : j.level === v)).length);
    const sy = base.filter((j) => passes(j, f, "style"));
    for (const v of ["remote", "hybrid", "onsite"]) label("jfStyle", v, sy.filter((j) => style(j) === v).length);
    const lg = base.filter((j) => passes(j, f, "lang"));
    label("jfLang", "en", lg.filter((j) => !isForeign(j)).length); label("jfLang", "other", lg.filter((j) => isForeign(j)).length);
    const src = base.filter((j) => passes(j, f, "source"));
    document.querySelectorAll("#jfSources .chip").forEach((c) => { c.querySelector("b").textContent = String(src.filter((j) => j.source === c.dataset.src).length); });
  }

  function applyFilters(quiet) {
    if (!lastRes) return;
    const f = filters();
    if (f.hideSaved) f._saved = savedUrls();
    const base = baseMatches();
    setOptionCounts(base, f);
    const ws = words(searchedQ);
    shown = base.filter((j) => passes(j, f));
    if (f.sort === "newest") shown.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    else { const sc = new Map(shown.map((j) => [j.id, score(j, ws)])); shown.sort((a, b) => sc.get(b.id) - sc.get(a.id)); }
    renderList();
    translateTitles();
    if (!shown.some((j) => j.id === selectedId)) {
      selectedId = null;
      if (window.matchMedia("(min-width: 900px)").matches && shown.length) select(shown[0].id, false); else renderDetail(null);
    } else if (!quiet) renderDetail(shown.find((j) => j.id === selectedId));
  }

  /* ---------- translation ---------- */
  let trConfig = { service: "mymemory" };
  const langName = (code) => { try { return new Intl.DisplayNames(["en"], { type: "language" }).of(code); } catch { return code.toUpperCase(); } };
  const isForeign = (j) => j.lang && j.lang !== "en";
  const trOn = () => trConfig.service && trConfig.service !== "off" && (trConfig.service !== "deepl" || trConfig.hasKey);
  const browserTranslateUrl = (url) => `https://translate.google.com/translate?sl=auto&tl=en&u=${enc(url)}`;
  let titleRun = 0;
  // Translates the titles of the first results that aren't in English (cached, so repeats cost nothing).
  async function translateTitles() {
    if (!trOn() || st().translateTitles === false) return;
    const run = ++titleRun;
    const todo = shown.slice(0, 40).filter((j) => isForeign(j) && j.tTitle === undefined && !j.tFail);
    const byLang = new Map();
    for (const j of todo) { if (!byLang.has(j.lang)) byLang.set(j.lang, []); byLang.get(j.lang).push(j); }
    for (const [lang, jobs] of byLang) {
      const r = await window.api.translate({ texts: jobs.map((j) => j.title), from: lang });
      if (run !== titleRun) return;
      if (r.texts) jobs.forEach((j, i) => { j.tTitle = r.texts[i]; });
      else { jobs.forEach((j) => { j.tFail = true; }); if (r.error) window.App.setStatus(r.error); break; }
    }
    renderList();
    const cur = all.find((j) => j.id === selectedId);
    if (cur && !cur.tr) renderDetail(cur);
  }
  async function translateListing(j) {
    if (!trOn()) return;
    j.trBusy = true; j.trError = ""; renderDetail(j);
    const texts = [j.title, ...(j.blocks || []).map((b) => b.s)];
    const r = await window.api.translate({ texts, from: j.lang });
    j.trBusy = false;
    if (r.texts) { j.tr = { title: r.texts[0], blocks: (j.blocks || []).map((b, i) => ({ t: b.t, s: r.texts[i + 1] })), service: r.service }; j.tTitle = r.texts[0]; j.showOriginal = false; }
    else j.trError = r.error || "Translation failed.";
    if (selectedId === j.id) renderDetail(j);
    renderList();
  }
  async function loadTrConfig() { try { trConfig = await window.api.getTranslateConfig(); } catch {} }

  /* ---------- rendering ---------- */
  function timeAgo(iso) {
    const t = Date.parse(iso); if (!t) return "";
    const d = Math.floor((Date.now() - t) / 86400000);
    return d <= 0 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  /* Save a job as a task: its title, in Jobs › <board>, with the posting link. */
  function openSaved(j) {
    const have = tasks.find((t) => t.url === j.url);
    if (!have) return false;
    window.App.showView("tasks"); window.TaskViews.setView("list:" + have.listId);
    return true;
  }
  function saveJob(j) {
    if (tasks.some((t) => t.url === j.url)) return;
    const listId = ensureJobList(j.source);
    const title = (j.tr && !j.showOriginal ? j.tr.title : j.tTitle || j.title) || j.title;
    window.App.addTask({
      text: title.slice(0, 200), url: j.url, listId, date: null, priority: 2,
      notes: [j.company && `Company: ${j.company}`, j.location && `Location: ${j.location}`, j.salary && `Salary: ${j.salary}`,
        title !== j.title ? `Original title: ${j.title}` : "", `Found on ${j.source}${j.date ? " · posted " + new Date(j.date).toLocaleDateString() : ""}`].filter(Boolean).join("\n"),
    });
    window.App.setStatus(`Saved to Jobs › ${j.source}`);
    if ($("jfHideSaved").checked) applyFilters(true);
    else document.querySelectorAll(`#jobResults .job.item[data-id="${j.id}"] .job-save`).forEach((b) => markSaved(b, j));
    if (selectedId === j.id && !$("jfHideSaved").checked) renderDetail(j);
  }
  function markSaved(b, j) { b.textContent = "✓ Saved"; b.classList.add("saved"); b.title = `In Jobs › ${j.source} — click to open it`; }
  function renderList() {
    const box = $("jobResults"); box.replaceChildren();
    const total = all.length;
    $("jobCount").textContent = lastRes ? `${shown.length} shown${total ? ` · ${baseMatches().length} match your keywords · ${total} searched` : ""}` : "";
    if (!shown.length) {
      const e = document.createElement("div"); e.className = "empty";
      e.textContent = lastRes.errors?.length === lastRes.sourceCount ? "Couldn't reach the job boards. Check your internet connection."
        : baseMatches().length ? "No jobs match these filters. Try clearing some filters."
        : "No matching jobs in the public feeds. Try fewer keywords, \"Any word\", or the job sites below.";
      box.append(e);
    }
    for (const j of shown.slice(0, 300)) {
      const el = document.createElement("div"); el.className = "job item" + (j.id === selectedId ? " sel" : "");
      el.tabIndex = 0; el.setAttribute("role", "button"); el.dataset.id = j.id;
      const t = document.createElement("div"); t.className = "t"; t.textContent = j.tTitle || j.title;
      if (j.tTitle) t.title = `${langName(j.lang)}: ${j.title}`;
      if (ageDays(j) < 1) { const n = document.createElement("span"); n.className = "new"; n.textContent = "NEW"; t.append(n); }
      const c = document.createElement("div"); c.className = "c";
      c.textContent = [j.company, j.location || (j.remote ? "Remote" : ""), j.salary, timeAgo(j.date)].filter(Boolean).join(" · ");
      el.append(t, c);
      const chips = [isForeign(j) ? `🌐 ${langName(j.lang)}${j.tTitle ? " · translated" : ""}` : "", ...j.types, j.level, j.source].filter(Boolean);
      if (chips.length) {
        const tags = document.createElement("div"); tags.className = "tags";
        for (const tg of chips.slice(0, 5)) { const s = document.createElement("span"); s.className = "tag"; s.textContent = tg; tags.append(s); }
        el.append(tags);
      }
      const sv = document.createElement("button"); sv.type = "button"; sv.className = "job-save";
      if (tasks.some((t) => t.url === j.url)) markSaved(sv, j);
      else { sv.textContent = "＋ Save"; sv.title = `Add “${j.title}” as a task in Jobs › ${j.source}`; }
      sv.onclick = (e) => { e.stopPropagation(); if (!openSaved(j)) saveJob(j); };
      sv.onkeydown = (e) => e.stopPropagation();
      el.append(sv);
      el.onclick = () => select(j.id, true);
      el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(j.id, true); } };
      box.append(el);
    }
    const src = $("jobSources"); src.replaceChildren(); src.hidden = false;
    src.append("Sources: ");
    (lastRes.sources || []).forEach((s, i) => {
      if (i) src.append(", ");
      const a = document.createElement("a"); a.href = s.url; a.textContent = s.name;
      a.onclick = (e) => { e.preventDefault(); window.api.openUrl(s.url); };
      src.append(a);
      a.title = s.about || "";
      const err = lastRes.errors?.find((x) => x.source === s.name);
      if (err) src.append(` (unavailable: ${err.message})`); else if (lastRes.counts && s.name in lastRes.counts) src.append(` (${lastRes.counts[s.name]})`);
    });
    src.append(". Each listing links to the original posting.");
    if (lastRes.missing?.length) {
      const w = document.createElement("div"); w.className = "warn";
      w.append(`For more complete results, add the free ${lastRes.missing.join(" and ")} key${lastRes.missing.length > 1 ? "s" : ""} in `);
      const a = document.createElement("a"); a.href = "#"; a.textContent = "ⓘ Job sources"; a.onclick = (e) => { e.preventDefault(); openSources(); };
      w.append(a, ".");
      src.append(w);
    }
  }

  // Adds text to `parent`, highlighting the search words (as text nodes and <mark>, never HTML).
  function appendHighlighted(parent, text, ws) {
    if (!ws.length) { parent.append(text); return; }
    const esc = ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
    const re = new RegExp(`(${esc.join("|")})`, "gi");
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.append(text.slice(last, m.index));
      const mk = document.createElement("mark"); mk.textContent = m[0]; parent.append(mk);
      last = m.index + m[0].length;
      if (m[0].length === 0) re.lastIndex++;
    }
    if (last < text.length) parent.append(text.slice(last));
  }

  function select(id, userAction) {
    selectedId = id;
    const job = shown.find((j) => j.id === id) || all.find((j) => j.id === id);
    if (job && job.detail && !job.detailDone) {
      job.detailDone = true;
      window.api.jobDetail(job.detail).then((r) => {
        if (!r || !Array.isArray(r.blocks) || !r.blocks.length) return;
        job.blocks = r.blocks; if (r.lang) job.lang = r.lang;
        if (selectedId === job.id) { renderDetail(job); if (isForeign(job) && !job.tr && !job.trBusy && trOn()) translateListing(job); }
      }).catch(() => {});
    }
    if (job && isForeign(job) && !job.tr && !job.trBusy && !job.trError && trOn()) setTimeout(() => translateListing(job), 0);
    document.querySelectorAll("#jobResults .job.item").forEach((el) => el.classList.toggle("sel", el.dataset.id === id));
    renderDetail(shown.find((j) => j.id === id) || all.find((j) => j.id === id));
    const d = $("jobDetail");
    if (userAction && !window.matchMedia("(min-width: 900px)").matches) d.classList.add("open");
    d.scrollTop = 0;
  }

  function renderDetail(j) {
    const d = $("jobDetail"); d.replaceChildren();
    if (!j) {
      d.classList.remove("open");
      const e = document.createElement("div"); e.className = "empty";
      e.textContent = shown.length ? "Select a job to see the complete listing here." : "The complete listing appears here.";
      d.append(e); return;
    }
    const ws = words(searchedQ);
    const box = document.createElement("div"); box.className = "jd";
    const close = document.createElement("button"); close.className = "btn soft close-detail"; close.textContent = "‹ Back to results";
    close.onclick = () => d.classList.remove("open");
    const useTr = j.tr && !j.showOriginal;
    const h = document.createElement("h2"); h.textContent = useTr ? j.tr.title : j.title;
    const co = document.createElement("div"); co.className = "co"; co.textContent = j.company;
    const facts = document.createElement("div"); facts.className = "facts";
    const fact = (text, cls) => { if (!text) return; const s = document.createElement("span"); s.className = "fact" + (cls ? " " + cls : ""); s.textContent = text; facts.append(s); };
    fact("📍 " + (j.location || (j.remote ? "Remote" : "Location not stated")));
    if (j.remote && !/remote/i.test(j.location)) fact("Remote");
    j.types.forEach((t) => fact(t));
    fact(j.level && (j.level === "Lead" ? "Lead / principal" : j.level));
    fact(j.salary && "💰 " + j.salary, "money");
    if (j.date) fact("Posted " + new Date(j.date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) + ` (${timeAgo(j.date)})`);
    const acts = document.createElement("div"); acts.className = "acts";
    const apply = document.createElement("button"); apply.className = "btn soft"; apply.textContent = "Apply / view on " + j.source;
    apply.onclick = () => window.api.openUrl(j.url);
    const add = document.createElement("button"); add.className = "btn";
    const already = tasks.find((t) => t.url === j.url);
    const where = `Jobs › ${j.source}`;
    add.textContent = already ? `✓ In ${where}` : `+ Add to ${where}`;
    add.title = already ? "This job is already in your tasks — click to open it" : `Save the job title as a task in the “${j.source}” list under the Jobs category, with a link to the posting`;
    add.onclick = () => { if (!openSaved(j)) { saveJob(j); add.textContent = `✓ Added to ${where}`; add.title = "Click to open the list"; } };
    const copy = document.createElement("button"); copy.className = "btn soft"; copy.textContent = "Copy link";
    copy.onclick = async () => { try { await navigator.clipboard.writeText(j.url); copy.textContent = "Copied"; } catch { copy.textContent = "Couldn't copy"; } setTimeout(() => { copy.textContent = "Copy link"; }, 1500); };
    acts.append(apply, add, copy);
    if (j.tags.length) {
      const tags = document.createElement("div"); tags.className = "tags";
      j.tags.forEach((tg) => { const s = document.createElement("span"); s.className = "tag"; appendHighlighted(s, tg, ws); tags.append(s); });
      box.append(close, h, co, facts, tags, acts);
    } else box.append(close, h, co, facts, acts);
    if (isForeign(j)) box.append(translateBar(j));

    const body = document.createElement("div"); body.className = "body";
    let ul = null;
    for (const b of (useTr ? j.tr.blocks : j.blocks) || []) {
      if (b.t === "li") {
        if (!ul) { ul = document.createElement("ul"); body.append(ul); }
        const li = document.createElement("li"); appendHighlighted(li, b.s, ws); ul.append(li);
        continue;
      }
      ul = null;
      const el = document.createElement(b.t === "h" ? "h4" : "p");
      appendHighlighted(el, b.s, ws);
      body.append(el);
    }
    if (!body.childElementCount) { const p = document.createElement("p"); p.className = "muted"; p.textContent = "This job board didn't include a full description. Open the listing to read it."; body.append(p); }
    const src = document.createElement("div"); src.className = "src";
    src.append(`Listing from ${j.source}. Details can change — check the original posting before applying.`);
    box.append(body, src);
    d.append(box);
  }

  function translateBar(j) {
    const bar = document.createElement("div"); bar.className = "tr-bar";
    const info = document.createElement("span"); info.className = "tr-info";
    const btns = document.createElement("span"); btns.className = "tr-btns";
    const button = (label, fn, cls = "btn soft") => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = label; b.onclick = fn; btns.append(b); return b; };
    const name = langName(j.lang);
    if (j.trBusy) info.textContent = `🌐 Translating from ${name}…`;
    else if (j.tr && !j.showOriginal) {
      info.textContent = `🌐 Translated from ${name} by ${j.tr.service === "deepl" ? "DeepL" : "MyMemory"}. Machine translation can be wrong — check the original before applying.`;
      button("Show original", () => { j.showOriginal = true; renderDetail(j); });
    } else if (j.tr) {
      info.textContent = `🌐 Showing the original (${name}).`;
      button("Show English translation", () => { j.showOriginal = false; renderDetail(j); });
    } else {
      info.textContent = j.trError ? `🌐 ${j.trError}` : `🌐 This listing is in ${name}.`;
      if (j.trError) info.classList.add("bad-text");
      if (trOn()) button("Translate to English", () => translateListing(j), "btn");
    }
    button("Open translated in browser", () => window.api.openUrl(browserTranslateUrl(j.url)));
    button("Translation settings…", openTrSettings, "btn ghost");
    bar.append(info, btns);
    return bar;
  }

  /* ---------- translation settings dialog ---------- */
  async function openTrSettings() {
    await loadTrConfig();
    const c = trConfig;
    document.querySelectorAll('#trForm input[name="trService"]').forEach((r) => { r.checked = r.value === c.service; });
    $("trEmail").value = ""; $("trEmail").placeholder = c.email ? `Saved: ${c.email} (type to change)` : "you@example.com (optional)";
    $("trKey").value = ""; $("trKey").placeholder = c.hasKey ? "Key saved ✓ (type to replace)" : "Paste your DeepL API key";
    $("trClearKey").hidden = !c.hasKey;
    $("trTitles").checked = st().translateTitles !== false;
    $("trStatus").textContent = ""; $("trStatus").className = "hint";
    showUsage(c);
    syncTrFields();
    $("trDialog").hidden = false;
  }
  function showUsage(c) {
    $("trUsage").textContent = c.service === "off" ? "" : c.service === "mymemory"
      ? `Used today: ${(c.usedToday || 0).toLocaleString()} of ${(c.dailyLimit || 5000).toLocaleString()} characters.`
      : `Sent to DeepL today: ${(c.usedToday || 0).toLocaleString()} characters.`;
  }
  function syncTrFields() {
    const v = document.querySelector('#trForm input[name="trService"]:checked')?.value;
    $("trMyMemory").hidden = v !== "mymemory";
    $("trDeepl").hidden = v !== "deepl";
  }
  document.querySelectorAll('#trForm input[name="trService"]').forEach((r) => r.addEventListener("change", syncTrFields));
  async function saveTr() {
    const service = document.querySelector('#trForm input[name="trService"]:checked')?.value || "mymemory";
    const p = { service };
    if ($("trEmail").value.trim()) p.email = $("trEmail").value.trim();
    if ($("trKey").value.trim()) p.deeplKey = $("trKey").value.trim();
    const r = await window.api.setTranslateConfig(p);
    window.App.saveSettings({ jobs: { ...st(), translateTitles: $("trTitles").checked } });
    if (r?.error) { $("trStatus").textContent = r.error; $("trStatus").className = "hint bad-text"; return false; }
    trConfig = r;
    $("trKey").value = ""; $("trKey").placeholder = r.hasKey ? "Key saved ✓ (type to replace)" : "Paste your DeepL API key";
    $("trClearKey").hidden = !r.hasKey;
    showUsage(r);
    $("trStatus").textContent = r.warning || "Saved."; $("trStatus").className = "hint" + (r.warning ? " bad-text" : "");
    // Forget failed attempts so they're retried with the new settings.
    all.forEach((j) => { delete j.tFail; j.trError = ""; });
    return !r.warning;
  }
  $("trForm").addEventListener("submit", async (e) => { e.preventDefault(); if (await saveTr()) { $("trDialog").hidden = true; applyFilters(); translateTitles(); } });
  $("trTest").onclick = async () => {
    if (!(await saveTr()) && document.querySelector('#trForm input[name="trService"]:checked')?.value !== "off") return;
    $("trStatus").textContent = "Testing…";
    const r = await window.api.testTranslation();
    $("trStatus").textContent = r.ok ? `✓ Works: “${r.text}”` : r.error;
    $("trStatus").className = "hint" + (r.ok ? "" : " bad-text");
    await loadTrConfig(); showUsage(trConfig);
  };
  $("trClearKey").onclick = async () => { trConfig = await window.api.setTranslateConfig({ clearKey: true }); $("trClearKey").hidden = true; $("trKey").placeholder = "Paste your DeepL API key"; $("trStatus").textContent = "Key removed."; };
  $("trClose").onclick = () => { $("trDialog").hidden = true; };
  $("trDialog").addEventListener("mousedown", (e) => { if (e.target === $("trDialog")) $("trDialog").hidden = true; });
  $("trForm").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); $("trDialog").hidden = true; } });
  $("jfTranslate").onclick = openTrSettings;

  /* ---------- saving jobs as tasks: Category "Jobs", one list per job board ---------- */
  function ensureJobList(source) {
    const COL = { Adzuna: "green", Jooble: "blue", Arbeitsagentur: "red", Jobicy: "purple", "Remote OK": "teal", Remotive: "pink", Arbeitnow: "yellow" };
    let cat = structure.categories.find((c) => c.name.toLowerCase() === "jobs");
    let changed = false;
    if (!cat) { cat = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: "Jobs", color: "blue" }; structure.categories.push(cat); changed = true; }
    let list = structure.lists.find((l) => l.categoryId === cat.id && l.name.toLowerCase() === source.toLowerCase());
    if (!list) { list = { id: "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: source.slice(0, 40), categoryId: cat.id, color: COL[source] || "gray" }; structure.lists.push(list); changed = true; }
    if (changed) window.api.setStructure(structure);
    return list.id;
  }

  /* ---------- job sources dialog ---------- */
  let jobCfg = null;
  async function openSources() {
    jobCfg = await window.api.getJobConfig();
    renderSourcesDialog();
    $("adzId").value = ""; $("adzKey").value = ""; $("jooKey").value = "";
    $("srcStatus").textContent = ""; $("srcStatus").className = "hint";
    $("srcDialog").hidden = false;
  }
  function renderSourcesDialog() {
    const c = jobCfg, box = $("srcList"); box.replaceChildren();
    for (const s of c.sources) {
      const row = document.createElement("label"); row.className = "src-item";
      const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = s.on; cb.dataset.name = s.name;
      const nm = document.createElement("div"); nm.className = "nm"; nm.append(s.name);
      const pill = (t, cls) => { const p = document.createElement("span"); p.className = "pill" + (cls ? " " + cls : ""); p.textContent = t; nm.append(p); };
      pill(s.scope === "keyword" ? "Searches by keyword" : "Newest jobs only");
      if (s.needsKey) pill(s.ready ? "Key saved" : "Needs free key", s.ready ? "ok" : "warn");
      const ab = document.createElement("div"); ab.className = "ab"; ab.textContent = s.about;
      row.append(cb, nm, ab); box.append(row);
    }
    $("adzId").placeholder = c.hasAdzuna ? "Saved ✓ (type to replace)" : "e.g. 1a2b3c4d";
    $("adzKey").placeholder = c.hasAdzuna ? "Saved ✓ (type to replace)" : "32 letters and numbers";
    $("jooKey").placeholder = c.hasJooble ? "Saved ✓ (type to replace)" : "Paste your Jooble key";
    $("adzState").textContent = c.hasAdzuna ? "· saved" : ""; $("jooState").textContent = c.hasJooble ? "· saved" : "";
    $("adzClear").hidden = !c.hasAdzuna; $("jooClear").hidden = !c.hasJooble;
    const cc = $("adzCountries"); cc.replaceChildren();
    for (const [code, name] of Object.entries(c.allCountries).sort((a, b) => a[1].localeCompare(b[1]))) {
      const l = document.createElement("label"); const x = document.createElement("input"); x.type = "checkbox"; x.value = code; x.checked = c.countries.includes(code);
      x.onchange = () => { if ([...cc.querySelectorAll("input:checked")].length > 8) x.checked = false; };
      l.append(x, name); cc.append(l);
    }
  }
  function say(text, bad) { $("srcStatus").textContent = text; $("srcStatus").className = "hint" + (bad ? " bad-text" : ""); }
  async function saveSources() {
    const p = {
      off: [...$("srcList").querySelectorAll("input[data-name]")].filter((x) => !x.checked).map((x) => x.dataset.name),
      countries: [...$("adzCountries").querySelectorAll("input:checked")].map((x) => x.value),
    };
    if ($("adzId").value.trim() || $("adzKey").value.trim()) {
      if (!jobCfg.hasAdzuna && (!$("adzId").value.trim() || !$("adzKey").value.trim())) { say("Enter both the Adzuna Application ID and Key.", true); return false; }
      p.adzunaId = $("adzId").value; p.adzunaKey = $("adzKey").value;
    }
    if ($("jooKey").value.trim()) p.joobleKey = $("jooKey").value;
    const r = await window.api.setJobConfig(p);
    jobCfg = r;
    if (r.error) { say(r.error, true); return false; }
    $("adzId").value = ""; $("adzKey").value = ""; $("jooKey").value = "";
    renderSourcesDialog(); say("Saved.");
    return true;
  }
  async function testKey(name) {
    if (!(await saveSources())) return;
    say(`Testing ${name}…`);
    const r = await window.api.testJobSource(name);
    say(r.ok ? `✓ ${name} works (${r.count} sample jobs).` : `${name}: ${r.error}`, !r.ok);
  }
  $("jfSourcesBtn").onclick = openSources;
  $("srcForm").addEventListener("submit", async (e) => { e.preventDefault(); if (await saveSources()) { $("srcDialog").hidden = true; if (lastRes) runSearch(); } });
  $("adzTest").onclick = () => testKey("Adzuna");
  $("jooTest").onclick = () => testKey("Jooble");
  $("adzClear").onclick = async () => { jobCfg = await window.api.setJobConfig({ clear: "adzuna" }); renderSourcesDialog(); say("Adzuna key removed."); };
  $("jooClear").onclick = async () => { jobCfg = await window.api.setJobConfig({ clear: "jooble" }); renderSourcesDialog(); say("Jooble key removed."); };
  $("srcClose").onclick = () => { $("srcDialog").hidden = true; };
  $("srcDialog").addEventListener("mousedown", (e) => { if (e.target === $("srcDialog")) $("srcDialog").hidden = true; });
  $("srcForm").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); $("srcDialog").hidden = true; } });

  /* ---------- source chips (built from the boards that answered) ---------- */
  function renderSourceChips() {
    const box = $("jfSources"); box.replaceChildren();
    for (const s of lastRes?.sources || []) {
      const c = document.createElement("button"); c.type = "button"; c.className = "chip" + (srcOff.has(s.name) ? "" : " on"); c.dataset.src = s.name;
      c.title = `${s.about || s.name}\nClick to ${srcOff.has(s.name) ? "include" : "hide"} its jobs.`;
      c.setAttribute("aria-pressed", String(!srcOff.has(s.name)));
      const n = document.createElement("b"); n.textContent = "–";
      c.append(s.name + " ", n);
      c.onclick = () => { srcOff.has(s.name) ? srcOff.delete(s.name) : srcOff.add(s.name); renderSourceChips(); onFilter(); };
      box.append(c);
    }
  }

  /* ---------- search ---------- */
  let searchSeq = 0, liveSearch = 0, progTimer = 0;
  // Boards report in one by one; results are shown as they arrive (redrawn at most ~6 times a second).
  window.api.onJobsProgress((p) => {
    if (!p || p.searchId !== liveSearch) return;
    if (Array.isArray(p.jobs) && p.jobs.length) all = all.concat(p.jobs);
    lastRes.counts[p.source] = p.count;
    if (p.error) lastRes.errors.push(p.error);
    $("jobGo").textContent = `Searching… ${p.done}/${p.total}`;
    if (!progTimer) progTimer = setTimeout(() => { progTimer = 0; if (liveSearch) { applyFilters(true); progress(); } }, 160);
  });
  function progress() {
    if (!liveSearch) return;
    const answered = Object.keys(lastRes.counts).length + lastRes.errors.length;
    const waiting = lastRes.sources.map((s) => s.name).filter((n) => !(n in lastRes.counts) && !lastRes.errors.some((e) => e.source === n));
    if (!all.length && waiting.length) $("jobResults").replaceChildren(Object.assign(document.createElement("div"), { className: "empty", textContent: `Searching job boards… (${answered} of ${lastRes.sources.length} answered)` }));
    $("jobCount").title = waiting.length ? "Still waiting for: " + waiting.join(", ") : "";
  }
  async function runSearch() {
    if (needQuery()) return;
    remember();
    const id = ++searchSeq;
    liveSearch = id;
    const cfg = await window.api.getJobConfig().catch(() => null);
    const btn = $("jobGo"); btn.disabled = true; btn.textContent = "Searching…";
    all = []; selectedId = null; searchedQ = query().q;
    const srcs = (cfg?.sources || []).filter((s) => s.on && s.ready);
    lastRes = { errors: [], sources: srcs, sourceCount: srcs.length, counts: {}, missing: (cfg?.sources || []).filter((s) => s.on && !s.ready).map((s) => s.name) };
    renderSourceChips();
    $("jobResults").replaceChildren(Object.assign(document.createElement("div"), { className: "empty", textContent: "Searching job boards…" }));
    $("jobDetail").replaceChildren();
    let res = null;
    try { res = await window.api.searchJobs({ ...query(), searchId: id }); } catch { res = null; }
    if (id !== searchSeq) return;           // a newer search started meanwhile
    liveSearch = 0; clearTimeout(progTimer); progTimer = 0;
    btn.disabled = false; btn.textContent = "Search";
    if (res) {
      all = Array.isArray(res.jobs) ? res.jobs : all;
      lastRes = { errors: res.errors || [], sources: res.sources || [], sourceCount: res.sourceCount || 0, counts: res.counts || {}, missing: res.missing || [] };
    }
    renderSourceChips();
    applyFilters(true);
  }
  $("jobForm").addEventListener("submit", (e) => { e.preventDefault(); runSearch(); });

  // Filters apply instantly to the results already fetched.
  const onFilter = () => { remember(); applyFilters(); };
  ["jfPosted", "jfType", "jfLevel", "jfMatch", "jfSort", "jfSalary", "jobRemote", "jfStyle", "jfLang", "jfHideSaved"].forEach((id) => $(id).addEventListener("change", onFilter));
  let exTimer = null;
  ["jfExclude", "jfCompany", "jfMinPay"].forEach((id) => $(id).addEventListener("input", () => { clearTimeout(exTimer); exTimer = setTimeout(onFilter, 250); }));
  $("jobL").addEventListener("change", () => { if (lastRes) onFilter(); });
  $("jfClear").onclick = () => {
    $("jfPosted").value = "any"; $("jfType").value = "any"; $("jfLevel").value = "any"; $("jfMatch").value = "all";
    $("jfSalary").checked = false; $("jfExclude").value = "";
    $("jfStyle").value = "any"; $("jfLang").value = "any"; $("jfMinPay").value = ""; $("jfCompany").value = ""; $("jfHideSaved").checked = false;
    srcOff.clear(); renderSourceChips();
    onFilter();
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("jobDetail").classList.contains("open")) { $("jobDetail").classList.remove("open"); }
  });

  document.addEventListener("appready", () => {
    const s = st(), f = s.filters || {};
    $("jobQ").value = typeof s.q === "string" ? s.q : "";
    $("jobL").value = typeof s.l === "string" ? s.l : "";
    $("jobRemote").checked = !!s.remote;
    const setSel = (id, v) => { if (v && [...$(id).options].some((o) => o.value === v)) $(id).value = v; };
    setSel("jfPosted", f.posted); setSel("jfType", f.type); setSel("jfLevel", f.level); setSel("jfMatch", f.match); setSel("jfSort", f.sort);
    $("jfSalary").checked = !!f.salary;
    $("jfExclude").value = typeof f.exclude === "string" ? f.exclude : "";
    setSel("jfStyle", f.style); setSel("jfLang", f.lang);
    $("jfMinPay").value = f.minPay > 0 ? String(f.minPay) : "";
    $("jfCompany").value = typeof f.company === "string" ? f.company : "";
    $("jfHideSaved").checked = !!f.hideSaved;
    srcOff = new Set(Array.isArray(f.off) ? f.off.filter((x) => typeof x === "string") : []);
    renderSites();
    loadTrConfig();
  });
  window.Jobs = { get shown() { return shown; }, select, get all() { return all; }, openSources };
})();
