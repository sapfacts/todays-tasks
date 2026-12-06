"use strict";
// Tasks tab: sidebar (smart views + categories and lists with counts), task views and rows,
// quick add with natural language, repeat controls in the editor, and the categories & lists manager.
// Shares state with renderer.js (tasks, structure, settings, today, editing, commit, openEditor…).
(function () {
  const COLORS = [["orange", "Orange"], ["red", "Red"], ["yellow", "Yellow"], ["green", "Green"], ["teal", "Teal"], ["blue", "Blue"], ["purple", "Purple"], ["pink", "Pink"], ["gray", "Gray"]];
  const SMART = [
    { id: "today", name: "Today", ico: "☀" },
    { id: "upcoming", name: "Upcoming", ico: "📅" },
    { id: "urgent", name: "Urgent", ico: "●", cls: "urgent" },
    { id: "all", name: "All tasks", ico: "☰" },
    { id: "completed", name: "Completed", ico: "✓" },
    { id: "calendar", name: "Calendar", ico: "🗓" },
    { id: "dashboard", name: "Dashboard", ico: "▦" },
  ];
  let view = "today";
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const listById = (id) => structure.lists.find((l) => l.id === id);
  const catById = (id) => structure.categories.find((c) => c.id === id);
  const listName = (id) => listById(id)?.name || "My tasks";
  const isOpen = (t) => !t.done;
  const dueToday = (t) => t.date && t.date <= today;
  const prioOk = (t) => prioFilter === null || (t.priority || 0) === prioFilter;
  const hideDone = () => !!settings.hideCompleted;

  /* ---------- sorting ---------- */
  function byDue(a, b) {
    if (a.date !== b.date) return !a.date ? 1 : !b.date ? -1 : a.date < b.date ? -1 : 1;
    if (a.start && b.start && a.start !== b.start) return a.start < b.start ? -1 : 1;
    if (!!a.start !== !!b.start) return a.start ? -1 : 1;
    return 0;
  }
  const byPrio = (a, b) => (b.urgent - a.urgent) || ((b.priority || 0) - (a.priority || 0)) || byDue(a, b);
  const byTimeFirst = (a, b) => byDue(a, b) || (b.urgent - a.urgent) || ((b.priority || 0) - (a.priority || 0));
  const sortFn = () => (settings.sortBy === "time" ? byTimeFirst : byPrio);
  const byCompleted = (a, b) => (b.completedAt || "").localeCompare(a.completedAt || "");

  /* ---------- labels ---------- */
  function dueLabel(t, withTimeOnlyToday) {
    if (!t.date) return null;
    const tmr = TaskParse.addDays(today, 1), yst = TaskParse.addDays(today, -1);
    const time = t.start ? fmtTime(t.start) : "";
    if (t.date === today) return { text: withTimeOnlyToday ? time : "Today" + (time ? " · " + time : ""), over: false };
    const over = !t.done && t.date < today;
    const day = t.date === tmr ? "Tomorrow" : t.date === yst ? "Yesterday" : shortDate(t.date);
    return { text: (over ? "Overdue · " : "") + day + (time ? " · " + time : ""), over };
  }
  const doneAt = (t) => (t.completedAt ? new Date(t.completedAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  function dayHeading(k) {
    if (k === today) return "Today";
    if (k === TaskParse.addDays(today, 1)) return "Tomorrow";
    if (k === TaskParse.addDays(today, -1)) return "Yesterday";
    return TaskParse.fromKey(k).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  }

  /* ---------- task row ---------- */
  function metaLine(t, opts) {
    const meta = el("div", "meta");
    const add = (svg, text, cls) => { const s = el("span", cls); s.innerHTML = svg; s.append(text); meta.append(s); };
    if (t.priority) meta.append(el("span", "prio p" + t.priority, PRIO[t.priority]));
    if (opts.showList) {
      const l = listById(t.listId);
      const c = el("span", "lchip c-" + (l?.color || "gray")); c.append(el("span", "sw"), l?.name || "My tasks"); meta.append(c);
    }
    const due = dueLabel(t, opts.timeOnlyToday);
    if (due && due.text) add(CLOCK_SVG, due.text, "due" + (due.over ? " over" : (startedAlready(t) ? " " : "")));
    if (t.duration) add(TIMER_SVG, fmtDuration(t.duration));
    if (t.repeat) meta.append(el("span", "rep", "🔁 " + TaskParse.describe(t.repeat)));
    if (t.reminders?.length) add(BELL_SVG, fmtReminders(t) + (t.remindType === "alarm" ? " (alarm)" : t.remindType === "sound" ? " (sound)" : ""));
    if (t.done && t.completedAt) meta.append(el("span", "doneat", "✓ Done " + doneAt(t)));
    if (t.url) {
      const a = el("a", "link"); a.href = t.url; a.title = t.url; a.innerHTML = LINK_SVG;
      a.append(el("span", "host", urlLabel(t.url)));
      a.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); window.api.openUrl(t.url); });
      meta.append(a);
    }
    return meta.childElementCount ? meta : null;
  }
  function taskRow(t, opts = {}) {
    const li = el("li", "task" + (t.done ? " done" : "") + (t.priority ? " p" + t.priority : "") + (t.urgent ? " urgent" : ""));
    li.dataset.id = t.id;
    const check = el("button", "check"); check.innerHTML = CHECK_SVG;
    check.setAttribute("aria-label", t.done ? `Mark “${t.text}” not done` : `Mark “${t.text}” done`);
    check.onclick = () => toggle(t.id);
    const body = el("div", "body"); body.title = "Click to edit";
    body.append(el("div", "text", t.text));
    const meta = metaLine(t, opts); if (meta) body.append(meta);
    if (t.notes) body.append(el("div", "notes", t.notes.split("\n")[0]));
    body.onclick = () => openEditor(t.id);
    li.append(check, body);
    if (t.image && t.thumb) {
      const th = el("button", "thumb"); th.title = "View picture note"; th.setAttribute("aria-label", "View picture note");
      th.style.backgroundImage = `url("${t.thumb}")`; th.onclick = () => openViewer(t.image); li.append(th);
    }
    if (opts.moveToToday && !t.done) {
      const mv = el("button", "icon-btn move"); mv.innerHTML = ARROW_SVG; mv.title = "Move to today"; mv.setAttribute("aria-label", "Move to today");
      mv.onclick = () => { t.date = today; commit(); }; li.append(mv);
    }
    const fl = el("button", "urg-flag" + (t.urgent ? " on" : "")); fl.append(el("span", "dot"));
    fl.title = t.urgent ? "Urgent — click to unmark" : "Mark as urgent"; fl.setAttribute("aria-pressed", String(!!t.urgent));
    fl.setAttribute("aria-label", "Urgent"); fl.onclick = () => toggleUrgent(t.id);
    const ed = el("button", "icon-btn"); ed.innerHTML = PEN_SVG; ed.title = "Edit"; ed.setAttribute("aria-label", "Edit task"); ed.onclick = () => openEditor(t.id);
    const del = el("button", "icon-btn del"); del.innerHTML = X_SVG; del.title = "Delete"; del.setAttribute("aria-label", "Delete task"); del.onclick = () => remove(t.id);
    li.append(fl, ed, del);
    return li;
  }
  function group(title, items, opts = {}) {
    const g = el("div", "grp");
    const h = el("div", "grp-head" + (opts.cls ? " " + opts.cls : ""));
    const left = el("span");
    if (opts.color) { const sw = el("span", "sw c-" + opts.color); left.append(sw); }
    left.append(title + (opts.count !== undefined ? ` · ${opts.count}` : ""));
    h.append(left);
    if (opts.action) h.append(opts.action);
    const card = el("div", "card"); const ul = el("ul");
    if (!items.length && opts.empty) { const li = el("li", "empty"); if (opts.emptyBold) li.append(el("b", "", opts.emptyBold)); li.append(opts.empty); ul.append(li); }
    for (const t of items) ul.append(taskRow(t, opts.row || {}));
    card.append(ul); g.append(h, card);
    return g;
  }
  function hiddenNote(n) {
    const d = el("div", "hidden-note small muted");
    d.append(`${n} completed ${n === 1 ? "task" : "tasks"} hidden `);
    const b = el("button", "btn ghost", "Show"); b.onclick = () => setHideCompleted(false); d.append(b);
    return d;
  }

  /* ---------- what each view contains ---------- */
  function scope(v = view) {
    if (v === "today") return tasks.filter((t) => t.date && (t.date === today || (t.date < today && !t.done)));
    if (v === "upcoming") return tasks.filter((t) => t.date && t.date > today);
    if (v === "urgent") return tasks.filter((t) => t.urgent);
    if (v === "all") return tasks;
    if (v === "completed") return tasks.filter((t) => t.done);
    if (v.startsWith("list:")) return tasks.filter((t) => t.listId === v.slice(5));
    if (v.startsWith("cat:")) { const ids = new Set(structure.lists.filter((l) => l.categoryId === v.slice(4)).map((l) => l.id)); return tasks.filter((t) => ids.has(t.listId)); }
    return tasks;
  }
  const openCount = (v) => scope(v).filter(isOpen).length;

  function renderContent(box) {
    box.replaceChildren();
    const all = scope().filter(prioOk);
    const open = all.filter(isOpen).sort(sortFn());
    const done = all.filter((t) => t.done).sort(byCompleted);
    const row = { showList: true };

    if (view === "today") {
      const over = open.filter((t) => t.date < today);
      const tod = open.filter((t) => t.date === today);
      const tdDone = done.filter((t) => t.date === today);
      if (over.length) {
        const mv = el("button", "btn ghost small", "Move all to today");
        mv.onclick = () => { tasks.forEach((t) => { if (!t.done && t.date && t.date < today) t.date = today; }); commit(); };
        box.append(group("Overdue", over, { cls: "overdue", count: over.length, action: mv, row: { ...row, moveToToday: true } }));
      }
      box.append(group("Today", hideDone() ? tod : [...tod, ...tdDone], { count: tod.length, row: { ...row, timeOnlyToday: true },
        empty: tdDone.length ? "Everything due today is done." : "Add what you want to get done today, or plan ahead with a due date.", emptyBold: tdDone.length ? "All done — nice work. " : "A clear day. " }));
      if (hideDone() && tdDone.length) box.append(hiddenNote(tdDone.length));
      return;
    }
    if (view === "upcoming") {
      const items = hideDone() ? open : [...open, ...done].sort(byDue);
      const byDay = new Map();
      for (const t of items.sort(byDue)) { if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); }
      if (!byDay.size) box.append(group("Upcoming", [], { empty: "Nothing scheduled after today. Give tasks a due date to see them here." }));
      for (const [k, list] of byDay) box.append(group(dayHeading(k), list.sort(sortFn()), { count: list.filter(isOpen).length, row }));
      return;
    }
    if (view === "completed") {
      const byDay = new Map();
      for (const t of done) { const k = t.completedAt ? todayKey(new Date(t.completedAt)) : (t.date || "—"); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(t); }
      if (!byDay.size) box.append(group("Completed", [], { empty: "Ticked-off tasks appear here with the date and time you completed them." }));
      for (const [k, list] of byDay) box.append(group(k === "—" ? "Earlier" : "Completed " + dayHeading(k).replace(/^(Today|Yesterday)$/, (m) => m.toLowerCase()), list, { count: list.length, row }));
      return;
    }
    if (view === "urgent") {
      box.append(group("Urgent", open, { cls: "overdue", count: open.length, row, empty: "Nothing urgent. Mark a task urgent with its red dot.", emptyBold: "All calm. " }));
      if (!hideDone() && done.length) box.append(group("Completed", done, { count: done.length, row }));
      else if (done.length) box.append(hiddenNote(done.length));
      return;
    }
    if (view.startsWith("list:")) {
      const l = listById(view.slice(5));
      box.append(group(l ? "To do" : "List", open, { count: open.length, row: { showList: false },
        empty: `Add items to ${l?.name || "this list"} — type and press Enter; it keeps the box ready for the next one.`, emptyBold: "Empty list. " }));
      if (done.length) {
        if (hideDone()) box.append(hiddenNote(done.length));
        else box.append(group("Completed", done, { count: done.length, row: { showList: false } }));
      }
      return;
    }
    // "all" and "cat:" → grouped by list
    const lists = view.startsWith("cat:") ? structure.lists.filter((l) => l.categoryId === view.slice(4)) : structure.lists;
    let any = false;
    for (const l of lists) {
      const its = all.filter((t) => t.listId === l.id);
      const o = its.filter(isOpen).sort(sortFn()), d = its.filter((t) => t.done).sort(byCompleted);
      const shown = hideDone() ? o : [...o, ...d];
      if (!shown.length && view === "all") continue;
      any = true;
      const go = el("button", "btn ghost small", "Open list"); go.onclick = () => setView("list:" + l.id);
      box.append(group(l.name, shown, { color: l.color, count: o.length, action: go, row: { showList: false }, empty: "No tasks yet." }));
    }
    if (!any) box.append(group("All tasks", [], { empty: "No tasks yet. Add one above." }));
  }

  /* ---------- header, sidebar, prio chips ---------- */
  function title() {
    const s = SMART.find((x) => x.id === view);
    if (s) return s.name;
    if (view.startsWith("list:")) return listById(view.slice(5))?.name || "List";
    if (view.startsWith("cat:")) return catById(view.slice(4))?.name || "Category";
    return "Tasks";
  }
  function renderHeader() {
    const all = scope();
    const open = all.filter(isOpen).length, done = all.filter((t) => t.done).length;
    const isToday = view === "today";
    $("ringBox").hidden = !isToday;
    $("dayName").textContent = isToday ? new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : title();
    const todayAll = tasks.filter((t) => t.date === today);
    const over = tasks.filter((t) => !t.done && t.date && t.date < today).length;
    if (isToday) {
      const tl = todayAll.filter(isOpen).length, tot = todayAll.length;
      const planned = todayAll.filter((t) => !t.done && t.duration).reduce((a, t) => a + t.duration, 0);
      $("summary").textContent = (tot === 0 ? "Nothing due today" : tl === 0 ? `All ${tot} done — nice work` : `${tl} of ${tot} left`)
        + (planned ? ` · about ${fmtDuration(planned)} of work` : "") + (over ? ` · ${over} overdue` : "");
      $("ringNum").textContent = String(tl + over);
      $("ringBar").style.strokeDashoffset = String(144.5 * (1 - (tot ? todayAll.filter((t) => t.done).length / tot : 0)));
    } else if (view === "calendar" || view === "dashboard") {
      $("summary").textContent = view === "calendar" ? "Days with tasks are highlighted — pick a day to see and add tasks" : "Your chosen lists and views at a glance";
    } else {
      const l = view.startsWith("list:") ? listById(view.slice(5)) : null;
      const cat = l ? catById(l.categoryId) : null;
      $("summary").textContent = (cat ? cat.name + " · " : "") + `${open} open` + (done ? ` · ${done} completed` : "");
    }
    const urg = tasks.filter((t) => t.urgent && !t.done).length;
    $("urgentCount").textContent = String(urg);
    $("urgentBtn").classList.toggle("zero", urg === 0);
    $("urgentBtn").classList.toggle("on", view === "urgent");
    $("urgentBtn").title = urg ? `${urg} urgent ${urg === 1 ? "task" : "tasks"} — click to list them` : "No urgent tasks";
    $("addInput").placeholder = addPlaceholder();
    renderTokens();
    $("tasksLayout").classList.toggle("no-side", settings.ui?.sidebar === false);
  }
  function sideItem(label, count, opts) {
    const b = el("button", "side-item " + (opts.cls || "") + (opts.color ? " c-" + opts.color : "") + (view === opts.v ? " on" : ""));
    b.type = "button";
    if (opts.ico) b.append(el("span", "ico", opts.ico));
    if (opts.color) b.append(el("span", "sw"));
    b.append(el("span", "nm", label));
    if (count !== null && count !== undefined && (count > 0 || opts.always)) b.append(el("span", "ct", String(count)));
    b.onclick = () => { setView(opts.v); if (window.matchMedia("(max-width: 719px)").matches) $("tasksLayout").classList.remove("side-open"); };
    b.setAttribute("aria-current", view === opts.v ? "page" : "false");
    return b;
  }
  /* ---------- expand / collapse (remembered) ---------- */
  const isCollapsed = (k) => (settings.ui?.collapsed || []).includes(k);
  function setCollapsed(keys, on) {
    const cur = new Set(settings.ui?.collapsed || []);
    for (const k of keys) on ? cur.add(k) : cur.delete(k);
    window.App.saveSettings({ ui: { ...(settings.ui || {}), collapsed: [...cur] } });
    renderSidebar();
  }
  function caret(key, label) {
    const b = el("button", "caret" + (isCollapsed(key) ? " shut" : ""), "▾"); b.type = "button";
    const shut = isCollapsed(key);
    b.title = (shut ? "Expand " : "Collapse ") + label; b.setAttribute("aria-label", b.title); b.setAttribute("aria-expanded", String(!shut));
    b.onclick = (e) => { e.stopPropagation(); setCollapsed([key], !shut); };
    return b;
  }
  function sideSection(key, label, bodyEl) {
    const h = el("div", "side-head");
    const left = el("span", "side-head-l"); left.append(caret(key, label), el("span", "", label));
    h.append(left);
    bodyEl.hidden = isCollapsed(key);
    return h;
  }
  function renderSidebar() {
    // Views section
    const sm = $("smartViews"); sm.replaceChildren();
    const vh = $("viewsHead"); vh.replaceChildren(...sideSection("sec:views", "Views", sm).childNodes);
    for (const s of SMART) {
      const c = s.id === "calendar" || s.id === "dashboard" ? null : s.id === "completed" ? null : openCount(s.id);
      sm.append(sideItem(s.name, c, { v: s.id, ico: s.ico, cls: s.cls || "" }));
    }
    // Lists section
    const box = $("sideLists"); box.replaceChildren();
    const lh = $("listsHeadL"); lh.replaceChildren(caret("sec:lists", "Lists"), el("span", "", "Lists"));
    box.hidden = isCollapsed("sec:lists");
    $("sideAdd").hidden = box.hidden;
    const allCatKeys = [...structure.categories.map((c) => "cat:" + c.id), "cat:none"];
    const anyOpen = allCatKeys.some((k) => !isCollapsed(k));
    const ea = $("expandAll");
    ea.textContent = anyOpen ? "⊟" : "⊞";
    ea.title = anyOpen ? "Collapse all categories" : "Expand all categories"; ea.setAttribute("aria-label", ea.title);
    ea.onclick = () => setCollapsed(allCatKeys, anyOpen);
    const catRow = (key, name, count, v) => {
      const row = el("div", "side-cat-row");
      row.append(caret(key, name));
      if (v) row.append(sideItem(name, count, { v, cls: "cat" }));
      else { const d = el("div", "side-item cat"); d.append(el("span", "nm", name)); if (count) d.append(el("span", "ct", String(count))); row.append(d); }
      return row;
    };
    const addGroup = (key, name, ls, v) => {
      const total = ls.reduce((a, l) => a + openCount("list:" + l.id), 0);
      box.append(catRow(key, name + (isCollapsed(key) && ls.length ? ` (${ls.length})` : ""), total, v));
      if (isCollapsed(key)) return;
      if (!ls.length) { box.append(el("div", "side-empty small muted", "No lists yet")); return; }
      for (const l of ls) box.append(sideItem(l.name, openCount("list:" + l.id), { v: "list:" + l.id, cls: "lst", color: l.color, always: true }));
    };
    for (const c of structure.categories) addGroup("cat:" + c.id, c.name, structure.lists.filter((l) => l.categoryId === c.id), "cat:" + c.id);
    const loose = structure.lists.filter((l) => !l.categoryId);
    if (loose.length) addGroup("cat:none", "No category", loose, null);
  }
  function renderPrioBar() {
    const bar = $("prioBar"); bar.replaceChildren();
    if (view === "dashboard" || view === "completed") { bar.hidden = true; return; }
    bar.hidden = false;
    const open = scope().filter(isOpen);
    if (!open.length) { if (prioFilter !== null) prioFilter = null; return; }
    const mk = (label, count, value, color) => {
      const b = el("button", "chip" + (prioFilter === value ? " on" : "") + (count === 0 && value !== null ? " zero" : ""));
      b.type = "button";
      if (color) { const d = el("span", "dot"); d.style.background = color; b.append(d); }
      b.append(label + " ", el("b", "", String(count)));
      b.title = value === null ? "Show all open tasks" : `List only ${label.toLowerCase()}-priority tasks`;
      b.setAttribute("aria-pressed", String(prioFilter === value));
      b.onclick = () => { prioFilter = prioFilter === value || value === null ? null : value; render(); };
      bar.append(b);
    };
    const count = (p) => open.filter((t) => (t.priority || 0) === p).length;
    mk("All open", open.length, null, null);
    mk("High", count(3), 3, "var(--p3)"); mk("Medium", count(2), 2, "var(--p2)"); mk("Low", count(1), 1, "var(--p1)"); mk("None", count(0), 0, "var(--line)");
    if (prioFilter !== null) {
      const note = el("span", "small muted prio-note", `Showing only ${prioFilter ? PRIO[prioFilter].toLowerCase() + "-priority" : "unprioritised"} tasks · `);
      const clr = el("button", "btn ghost", "Show all"); clr.type = "button"; clr.onclick = () => { prioFilter = null; render(); };
      note.append(clr); bar.append(note);
    }
  }

  let lastTray = null;
  // Global render (called by renderer.js after every change).
  window.render = function render() {
    if (view.startsWith("list:") && !listById(view.slice(5))) view = "today";
    if (view.startsWith("cat:") && !catById(view.slice(4))) view = "today";
    renderSidebar(); renderHeader(); renderPrioBar();
    $("hideDone").checked = hideDone();
    $("sortBy").value = settings.sortBy === "time" ? "time" : "priority";
    const box = $("taskContent");
    if (view === "calendar") CalView.renderCalendar(box);
    else if (view === "dashboard") CalView.renderDashboard(box);
    else renderContent(box);
    $("clearDone").hidden = !scope().some((t) => t.done) || view === "dashboard";
    $("addForm").hidden = view === "dashboard" || view === "completed" || view === "calendar";
    $("addTokens").hidden = $("addForm").hidden;
    document.querySelector(".task-main").classList.toggle("wide-view", view === "calendar" || view === "dashboard" || view === "all");
    const left = tasks.filter((t) => !t.done && t.date && t.date <= today).length;
    if (left !== lastTray) { lastTray = left; window.api.setTrayIcon(trayIcon(left)); }
    renderAddChips();
  };

  function setView(v) {
    view = v; prioFilter = null;
    window.App.saveSettings({ ui: { ...(settings.ui || {}), view: v } });
    render();
    document.querySelector("#view-tasks")?.scrollTo?.(0, 0);
  }

  /* ---------- quick add box ---------- */
  function defaultsForNew() {
    const d = { listId: view.startsWith("list:") ? view.slice(5) : (view.startsWith("cat:") ? structure.lists.find((l) => l.categoryId === view.slice(4))?.id : null) || "inbox" };
    if (view === "today") d.date = today;
    if (view === "upcoming") d.date = TaskParse.addDays(today, 1);
    if (view === "calendar") d.date = CalView.selected();
    if (view === "urgent") d.urgent = true;
    return d;
  }
  const parsedBox = () => TaskParse.parse($("addInput").value, { lists: structure.lists, today, defaultDate: defaultsForNew().date });
  function renderAddChips() {
    const box = $("addChips"); box.replaceChildren();
    if (!$("addInput").value.trim()) return;
    for (const t of parsedBox().tokens) {
      const c = el("span", "chip" + (t.kind === "urgent" ? " urgent" : ""));
      c.textContent = (t.kind === "list" ? "# " : t.kind === "date" ? "📅 " : t.kind === "time" ? "🕒 " : t.kind === "repeat" ? "🔁 " : t.kind === "remind" ? "🔔 " : "") + t.label;
      box.append(c);
    }
  }
  $("addInput").addEventListener("input", renderAddChips);

  /* ---------- add box: names where the task goes + tap-to-insert tokens ---------- */
  // "My tasks" → "#MyTasks" (the parser accepts names with or without their spaces).
  const tagOf = (name) => "#" + (/\s/.test(name) ? name.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("") : name);
  function targetList() { return listById(defaultsForNew().listId) || listById("inbox"); }
  function addPlaceholder() {
    const l = targetList(), cat = l ? catById(l.categoryId) : null;
    const where = l ? (cat ? `${cat.name} › ${l.name}` : l.name) : "My tasks";
    const when = view === "upcoming" ? " (tomorrow)" : view === "calendar" ? ` on ${shortDate(CalView.selected())}` : view === "today" ? " (today)" : "";
    return `Add to ${where}${when}… e.g. Send status report 10am !high`;
  }
  // Lists offered as #tags: the selected category's lists, the selected list's category, or all lists.
  function tagLists() {
    let catId = view.startsWith("cat:") ? view.slice(4) : view.startsWith("list:") ? listById(view.slice(5))?.categoryId : undefined;
    const ls = catId !== undefined ? structure.lists.filter((l) => (l.categoryId || null) === (catId || null)) : structure.lists;
    return ls.slice(0, 12);
  }
  function insertToken(tok) {
    const inp = $("addInput");
    let v = inp.value;
    if (tok.startsWith("#")) {
      // One list per task: replace an existing #List tag.
      const p = TaskParse.parse(v, { lists: structure.lists, today });
      if (p.listId) {
        const names = structure.lists.flatMap((l) => [l.name, l.name.replace(/\s+/g, "")]).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
        v = v.replace(new RegExp(`(^|\\s)#(${names.join("|")})(?=\\s|$)`, "i"), " ");
      }
    } else if (/^!(high|medium|low)$/.test(tok)) v = v.replace(/(^|\s)!(high|h|medium|med|m|low|l|1|2|3)(?=\s|$)/gi, " ");
    else if (tok === "!urgent" && /(^|\s)(!urgent|!!|!u)(?=\s|$)/i.test(v)) { inp.focus(); return; }
    else if (/^(today|tomorrow)$/.test(tok)) v = v.replace(/(^|\s)(today|tomorrow|tonight)(?=\s|$)/gi, " ");
    v = (v.replace(/\s+/g, " ").trim() + " " + tok).trim() + " ";
    inp.value = v.slice(0, 300);
    inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    renderAddChips();
  }
  function renderTokens() {
    const box = $("addTokens"); if (!box) return;
    box.replaceChildren();
    const add = (label, tok, cls, title) => {
      const b = el("button", "tok" + (cls ? " " + cls : ""), label); b.type = "button"; b.title = title || `Insert “${tok}”`;
      b.onmousedown = (e) => e.preventDefault();   // keep the cursor in the box
      b.onclick = () => insertToken(tok);
      box.append(b);
    };
    add("!urgent", "!urgent", "urg", "Mark as urgent");
    add("!high", "!high", "hi", "High priority"); add("!medium", "!medium", "", "Medium priority"); add("!low", "!low", "", "Low priority");
    add("today", "today", "", "Due today"); add("tomorrow", "tomorrow", "", "Due tomorrow");
    const sep = el("span", "tok-sep", "·"); box.append(sep);
    const cur = targetList()?.id;
    for (const l of tagLists()) add(tagOf(l.name), tagOf(l.name), "lst c-" + l.color + (l.id === cur ? " cur" : ""), `Put it in ${l.name}`);
  }
  function fieldsFromBox() {
    const p = parsedBox(), d = defaultsForNew();
    const f = { text: p.text.slice(0, 200), listId: p.listId || d.listId, date: p.date || d.date || null, urgent: p.urgent || !!d.urgent };
    if (p.start) f.start = p.start;
    if (p.priority) f.priority = p.priority;
    if (p.repeat) f.repeat = p.repeat;
    if (p.reminders) f.reminders = p.reminders;
    return f;
  }
  function quickAddFromBox() {
    const f = fieldsFromBox();
    if (!f.text) { $("addInput").focus(); return; }
    tasks.push(newTask(f));
    $("addInput").value = "";
    commit();
    $("addInput").focus();
    setStatus(`Added “${f.text}” to ${listName(f.listId)}${f.date ? " · due " + (f.date === today ? "today" : shortDate(f.date)) : ""}`);
  }
  function detailsFromBox() {
    const f = fieldsFromBox();
    openEditor(null, f.text);
    if (f.date) ed.date.value = f.date;
    if (f.start) ed.start.value = f.start;
    fillListSelect($("fList"), f.listId);
    setUrgentToggle(f.urgent);
    if (f.priority) $("fPriority").value = String(f.priority);
    loadRepeat(f.repeat || null, ed.date.value);
    if (f.reminders) $("remindRows").replaceChildren(...f.reminders.map((r) => reminderRow(r)));
    syncRemindState();
  }
  function clearCompletedInView() {
    const ids = new Set(scope().filter((t) => t.done).map((t) => t.id));
    if (!ids.size) return;
    tasks = tasks.filter((t) => !ids.has(t.id));
    commit();
    setStatus(`Removed ${ids.size} completed ${ids.size === 1 ? "task" : "tasks"}.`);
  }

  /* ---------- list select (editor, dashboard, calendar) ---------- */
  function fillListSelect(sel, value) {
    sel.replaceChildren();
    const groups = [...structure.categories.map((c) => [c.name, structure.lists.filter((l) => l.categoryId === c.id)]), ["No category", structure.lists.filter((l) => !l.categoryId)]];
    for (const [name, ls] of groups) {
      if (!ls.length) continue;
      const g = document.createElement("optgroup"); g.label = name;
      for (const l of ls) g.append(new Option(l.name, l.id));
      sel.append(g);
    }
    sel.value = listById(value) ? value : "inbox";
  }

  /* ---------- repeat controls in the editor ---------- */
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const repDays = {};
  for (const d of DAY_ORDER) {
    const b = el("button", "day", new Date(2023, 0, 1 + d).toLocaleDateString(undefined, { weekday: "narrow" }));
    b.type = "button"; b.title = new Date(2023, 0, 1 + d).toLocaleDateString(undefined, { weekday: "long" });
    b.onclick = () => { b.classList.toggle("on"); syncRepeatUi(); };
    repDays[d] = b; $("fRepDays").append(b);
  }
  const selectedRepDays = () => DAY_ORDER.filter((d) => repDays[d].classList.contains("on"));
  function loadRepeat(r, date) {
    const sel = $("fRepeat");
    DAY_ORDER.forEach((d) => repDays[d].classList.remove("on"));
    $("fRepUntil").value = r?.until || "";
    if (!r) sel.value = "";
    else if (r.freq === "weekday") sel.value = "weekday";
    else if (r.every === 1 && ["day", "week", "month", "year"].includes(r.freq)) sel.value = r.freq;
    else if (r.freq === "week" && r.every === 2) sel.value = "2week";
    else { sel.value = "custom"; $("fRepEvery").value = String(r.every); $("fRepUnit").value = r.freq; }
    const days = r?.days?.length ? r.days : date ? [TaskParse.fromKey(date).getDay()] : [];
    days.forEach((d) => repDays[d]?.classList.add("on"));
    syncRepeatUi();
  }
  function readRepeat(date) {
    const v = $("fRepeat").value;
    if (!v) return null;
    const until = /^\d{4}-\d{2}-\d{2}$/.test($("fRepUntil").value) ? $("fRepUntil").value : undefined;
    const dom = Number(date.slice(8));
    let r;
    if (v === "weekday") r = { freq: "weekday", every: 1 };
    else if (v === "custom") {
      const n = parseInt($("fRepEvery").value, 10);
      if (!(n >= 1 && n <= 99)) { $("fRepHint").hidden = false; $("fRepHint").textContent = "Choose a number from 1 to 99."; return undefined; }
      r = { freq: $("fRepUnit").value, every: n };
    } else r = { freq: v === "2week" ? "week" : v, every: v === "2week" ? 2 : 1 };
    if (r.freq === "week") { const d = selectedRepDays(); r.days = d.length ? d : [TaskParse.fromKey(date).getDay()]; }
    if (r.freq === "month" || r.freq === "year") r.dom = dom;
    if (until) { if (until < date) { $("fRepHint").hidden = false; $("fRepHint").textContent = "“Repeat until” must be on or after the due date."; return undefined; } r.until = until; }
    return r;
  }
  function syncRepeatUi() {
    const v = $("fRepeat").value, date = ed.date.value;
    const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
    $("fRepeat").disabled = !hasDate;
    $("fRepCustom").hidden = v !== "custom";
    const weekly = v === "week" || v === "2week" || (v === "custom" && $("fRepUnit").value === "week");
    $("fRepDays").hidden = !weekly || !hasDate;
    $("fRepUntilRow").hidden = !v || !hasDate;
    const hint = $("fRepHint");
    if (!hasDate) { hint.hidden = false; hint.textContent = "Set a due date to make the task repeat."; return; }
    if (!v) { hint.hidden = true; return; }
    if (weekly && !selectedRepDays().length) repDays[TaskParse.fromKey(date).getDay()].classList.add("on");
    const r = readRepeat(date);
    if (r === undefined) return;
    const next = TaskParse.nextDate(date, r);
    hint.hidden = false;
    hint.textContent = `${TaskParse.describe(r)} · after you tick it off, the next one is created for ${next && (!r.until || next <= r.until) ? shortDate(next) : "— (the repeat has ended)"}.`;
  }
  ["fRepeat", "fRepUnit", "fRepEvery", "fRepUntil"].forEach((id) => $(id).addEventListener("input", syncRepeatUi));
  ["fRepeat", "fRepUnit"].forEach((id) => $(id).addEventListener("change", syncRepeatUi));

  /* ---------- categories & lists manager ---------- */
  const nid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function saveStructure() { window.api.setStructure(structure); render(); }
  function colorSelect(value, onChange) {
    const s = document.createElement("select"); s.setAttribute("aria-label", "Colour");
    for (const [v, l] of COLORS) s.append(new Option(l, v));
    s.value = value; s.onchange = () => onChange(s.value); return s;
  }
  function moveIn(arr, id, dir) {
    const i = arr.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return false;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    return true;
  }
  // Lists move within their own category, so ▲/▼ always visibly moves the row.
  function moveList(id, dir) {
    const l = listById(id); if (!l) return;
    const same = structure.lists.filter((x) => (x.categoryId || null) === (l.categoryId || null));
    const k = same.findIndex((x) => x.id === id), other = same[k + dir];
    if (!other) return;
    const a = structure.lists.indexOf(l), b = structure.lists.indexOf(other);
    [structure.lists[a], structure.lists[b]] = [structure.lists[b], structure.lists[a]];
  }
  let armed = null;
  // Every handler looks things up by id in the current `structure`, because saving replaces
  // the whole structure object with the copy the app stored.
  function renderManager(focusId) {
    const body = $("lmBody");
    const scroll = body.scrollTop;
    body.replaceChildren();
    const find = (kind, id) => (kind === "cat" ? catById(id) : listById(id));
    const nameInput = (kind, obj, label) => {
      const i = document.createElement("input"); i.type = "text"; i.value = obj.name; i.maxLength = 40; i.setAttribute("aria-label", label);
      i.dataset.id = obj.id;
      const commitName = () => {
        const cur = find(kind, obj.id); if (!cur) return;
        const v = i.value.trim();
        if (!v) { i.value = cur.name; return; }
        if (v !== cur.name) { cur.name = v; saveStructure(); }
      };
      i.addEventListener("input", () => { clearTimeout(i._t); i._t = setTimeout(commitName, 400); });
      i.addEventListener("change", () => { clearTimeout(i._t); commitName(); });
      i.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(i._t); commitName(); i.blur(); } });
      return i;
    };
    const btn = (txt, title, fn, disabled) => { const b = el("button", "icon-btn", txt); b.type = "button"; b.title = title; b.setAttribute("aria-label", title); b.disabled = !!disabled; b.onclick = fn; return b; };
    const delBtn = (key, title, fn) => {
      const b = el("button", "btn danger small", armed === key ? "Click again to delete" : "Delete"); b.type = "button"; b.title = title;
      b.onclick = () => { if (armed !== key) { armed = key; renderManager(); return; } armed = null; fn(); };
      return b;
    };
    const after = (fn) => () => { flushNames(); fn(); saveStructure(); renderManager(); };
    const listRow = (l, idx, count) => {
      const r = el("div", "lm-row lst c-" + l.color);
      const cat = document.createElement("select"); cat.setAttribute("aria-label", "Category");
      cat.append(new Option("No category", ""));
      for (const c of structure.categories) cat.append(new Option(c.name, c.id));
      cat.value = l.categoryId || "";
      cat.onchange = after(() => { const cur = listById(l.id); if (cur) cur.categoryId = cat.value || null; });
      const n = tasks.filter((t) => t.listId === l.id && !t.done).length;
      r.append(el("span", "sw"), nameInput("list", l, "List name"),
        colorSelect(l.color, (v) => after(() => { const cur = listById(l.id); if (cur) cur.color = v; })()), cat,
        btn("▲", "Move up", after(() => moveList(l.id, -1)), idx === 0),
        btn("▼", "Move down", after(() => moveList(l.id, 1)), idx === count - 1),
        el("span", "lm-count", String(n)));
      if (l.id !== "inbox") r.append(delBtn("l" + l.id, `Delete the list “${l.name}” (its tasks move to My tasks)`, () => {
        flushNames();
        tasks.forEach((t) => { if (t.listId === l.id) t.listId = "inbox"; });
        structure.lists = structure.lists.filter((x) => x.id !== l.id);
        commit(); saveStructure(); renderManager();
      }));
      else r.append(el("span", "small muted", "default"));
      return r;
    };
    const nCats = structure.categories.length;
    structure.categories.forEach((c, ci) => {
      const box = el("div", "lm-cat");
      const r = el("div", "lm-row c-" + c.color);
      r.append(el("span", "sw"), nameInput("cat", c, "Category name"),
        colorSelect(c.color, (v) => after(() => { const cur = catById(c.id); if (cur) cur.color = v; })()),
        btn("▲", "Move up", after(() => moveIn(structure.categories, c.id, -1)), ci === 0),
        btn("▼", "Move down", after(() => moveIn(structure.categories, c.id, 1)), ci === nCats - 1),
        delBtn("c" + c.id, `Delete the category “${c.name}” (its lists are kept)`, () => {
          flushNames();
          structure.lists.forEach((l) => { if (l.categoryId === c.id) l.categoryId = null; });
          structure.categories = structure.categories.filter((x) => x.id !== c.id);
          saveStructure(); renderManager();
        }));
      box.append(r);
      const ls = structure.lists.filter((x) => x.categoryId === c.id);
      ls.forEach((l, i) => box.append(listRow(l, i, ls.length)));
      body.append(box);
    });
    const loose = structure.lists.filter((l) => !l.categoryId);
    if (loose.length) {
      const box = el("div", "lm-cat"); box.append(el("div", "small muted", "No category"));
      loose.forEach((l, i) => box.append(listRow(l, i, loose.length)));
      body.append(box);
    }
    body.scrollTop = scroll;
    if (focusId) requestAnimationFrame(() => { const i = body.querySelector(`input[data-id="${focusId}"]`); if (i) { i.focus(); i.select(); i.scrollIntoView({ block: "nearest" }); } });
  }
  // Save any name still being typed (e.g. before a button click or closing the dialog).
  function flushNames() {
    let changed = false;
    $("lmBody").querySelectorAll("input[data-id]").forEach((i) => {
      clearTimeout(i._t);
      const obj = catById(i.dataset.id) || listById(i.dataset.id); const v = i.value.trim();
      if (obj && v && v !== obj.name) { obj.name = v; changed = true; }
    });
    if (changed) saveStructure();
  }
  function closeManager() { flushNames(); $("listMgr").hidden = true; render(); }
  function openManager(focusId) { armed = null; renderManager(focusId); $("listMgr").hidden = false; }
  function addCategory() {
    const c = { id: nid("c"), name: "New category", color: COLORS[(structure.categories.length + 3) % COLORS.length][0] };
    structure.categories.push(c); saveStructure(); return c;
  }
  function addList(categoryId) {
    const l = { id: nid("l"), name: "New list", categoryId: categoryId ?? (view.startsWith("cat:") ? view.slice(4) : structure.categories[0]?.id || null), color: COLORS[(structure.lists.length + 4) % COLORS.length][0] };
    structure.lists.push(l); saveStructure(); return l;
  }
  $("manageLists").onclick = () => openManager();
  $("lmClose").onclick = closeManager;
  $("listMgr").addEventListener("mousedown", (e) => { if (e.target === $("listMgr")) closeManager(); });
  $("listMgr").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeManager(); } });
  $("lmAddCat").onclick = () => { flushNames(); const c = addCategory(); renderManager(c.id); };
  $("lmAddList").onclick = () => { flushNames(); const l = addList(); renderManager(l.id); };
  $("sideNewList").onclick = () => { const l = addList(); openManager(l.id); };
  $("sideNewCat").onclick = () => { const c = addCategory(); openManager(c.id); };

  /* ---------- header buttons ---------- */
  $("urgentBtn").onclick = () => setView(view === "urgent" ? "today" : "urgent");
  $("sideToggle").onclick = () => {
    if (window.matchMedia("(max-width: 719px)").matches) $("tasksLayout").classList.toggle("side-open");
    else { window.App.saveSettings({ ui: { ...(settings.ui || {}), sidebar: settings.ui?.sidebar === false } }); render(); }
  };

  document.addEventListener("appready", () => {
    const v = settings.ui?.view || "today";
    view = SMART.some((s) => s.id === v) || /^(list|cat):/.test(v) ? v : "today";
    render();
  });

  window.TaskViews = {
    setView, get view() { return view; }, scope, taskRow, group, dueLabel, sortFn, byDue, listById, catById, listName,
    fillListSelect, loadRepeat, readRepeat, syncRepeatUi, defaultsForNew, quickAddFromBox, detailsFromBox, clearCompletedInView,
    openManager, hiddenNote,
  };
})();
