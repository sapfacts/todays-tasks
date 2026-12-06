"use strict";
// Calendar (day / week / month) and the configurable Dashboard, both inside the Tasks tab.
(function () {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const K = TaskParse.key, F = TaskParse.fromKey, A = TaskParse.addDays;
  let selected = null;        // selected date (YYYY-MM-DD)
  const sel = () => selected || today;
  const mode = () => settings.ui?.calMode || "month";
  const showAll = () => settings.ui?.calAll === true;
  const setUi = (patch) => window.App.saveSettings({ ui: { ...(settings.ui || {}), ...patch } });
  const weekStart = (k) => A(k, -((F(k).getDay() + 6) % 7));     // Monday
  const monthStart = (k) => k.slice(0, 8) + "01";
  const monthEnd = (k) => { const d = F(k); return K(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };

  function range() {
    const k = sel();
    if (mode() === "day") return [k, k];
    if (mode() === "week") return [weekStart(k), A(weekStart(k), 6)];
    return [monthStart(k), monthEnd(k)];
  }
  // Tasks per day in [from, to], including future repeats (shown faintly, read-only).
  function byDay(from, to) {
    const map = new Map();
    const put = (k, item) => { if (!map.has(k)) map.set(k, []); map.get(k).push(item); };
    for (const t of tasks) {
      if (!t.date) continue;
      if (t.date >= from && t.date <= to && !(settings.hideCompleted && t.done)) put(t.date, { t });
      if (t.repeat && !t.done && t.date <= to) {
        for (const k of TaskParse.occurrences(t.date, t.repeat, to, 400)) if (k >= from) put(k, { t, ghost: true });
      }
    }
    for (const list of map.values()) list.sort((a, b) => (a.ghost - b.ghost) || (a.t.done - b.t.done) || TaskViews.sortFn()(a.t, b.t));
    return map;
  }

  function periodLabel() {
    const k = sel(), d = F(k);
    if (mode() === "day") return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    if (mode() === "week") {
      const [a, b] = range();
      return `${F(a).toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${F(b).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    }
    return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }
  function step(n) {
    const k = sel();
    if (mode() === "day") selected = A(k, n);
    else if (mode() === "week") selected = A(k, 7 * n);
    else { const d = F(k); selected = K(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()))); }
    render();
  }

  function cellChip(item) {
    const t = item.t;
    const c = el("div", "cal-chip" + (t.done ? " done" : "") + (t.urgent ? " urgent" : "") + (item.ghost ? " ghost" : "") + " c-" + (TaskViews.listById(t.listId)?.color || "gray"));
    c.textContent = (item.ghost ? "🔁 " : "") + (t.start && !item.ghost ? fmtTime(t.start).replace(/:00(?=\s|$)/, "") + " " : "") + t.text;
    c.title = t.text + (item.ghost ? " (future repeat)" : "");
    if (!item.ghost) c.onclick = (e) => { e.stopPropagation(); openEditor(t.id); };
    return c;
  }

  function renderCalendar(box) {
    box.replaceChildren();
    const [from, to] = range();
    // Grid covers whole weeks for the month view.
    const gFrom = mode() === "month" ? weekStart(from) : from;
    const gTo = mode() === "month" ? A(weekStart(to), 6) : to;
    const data = byDay(gFrom, gTo);

    // toolbar
    const bar = el("div", "cal-bar");
    const nav = el("div", "cal-nav");
    const prev = el("button", "btn soft", "‹"); prev.title = "Previous"; prev.setAttribute("aria-label", "Previous"); prev.onclick = () => step(-1);
    const next = el("button", "btn soft", "›"); next.title = "Next"; next.setAttribute("aria-label", "Next"); next.onclick = () => step(1);
    const tdy = el("button", "btn soft", "Today"); tdy.onclick = () => { selected = today; render(); };
    nav.append(prev, tdy, next, el("b", "cal-label", periodLabel()));
    const modes = el("div", "seg");
    for (const [m, l] of [["day", "Day"], ["week", "Week"], ["month", "Month"]]) {
      const b = el("button", mode() === m ? "on" : "", l); b.type = "button"; b.setAttribute("aria-pressed", String(mode() === m));
      b.onclick = () => { setUi({ calMode: m }); render(); }; modes.append(b);
    }
    bar.append(nav, modes);
    box.append(bar);

    // grid
    if (mode() !== "day") {
      const grid = el("div", "cal-grid " + mode());
      for (let i = 0; i < 7; i++) grid.append(el("div", "cal-dow", F(A(gFrom, i)).toLocaleDateString(undefined, { weekday: "short" })));
      for (let k = gFrom; k <= gTo; k = A(k, 1)) {
        const items = data.get(k) || [];
        const real = items.filter((x) => !x.ghost);
        const open = real.filter((x) => !x.t.done);
        const cell = el("div", "cal-cell" + (k === today ? " today" : "") + (k === sel() ? " sel" : "") + (k.slice(0, 7) !== sel().slice(0, 7) && mode() === "month" ? " out" : "") + (items.length ? " has" : ""));
        cell.tabIndex = 0;
        cell.setAttribute("role", "button");
        cell.setAttribute("aria-label", `${F(k).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}: ${open.length} open ${open.length === 1 ? "task" : "tasks"}`);
        const top = el("div", "cal-top");
        top.append(el("span", "cal-num", String(Number(k.slice(8)))));
        if (open.some((x) => x.t.urgent)) top.append(el("span", "cal-urg"));
        if (open.length) top.append(el("span", "cal-count", String(open.length)));
        else if (real.length) top.append(el("span", "cal-count done", "✓"));
        cell.append(top);
        const max = mode() === "week" ? 12 : 3;
        items.slice(0, max).forEach((x) => cell.append(cellChip(x)));
        if (items.length > max) cell.append(el("div", "cal-more", `+${items.length - max} more`));
        cell.onclick = () => { selected = k; render(); };
        cell.ondblclick = () => { selected = k; render(); $("calAdd")?.focus(); };
        cell.onkeydown = (e) => {
          const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
          if (moves[e.key]) { e.preventDefault(); selected = A(k, moves[e.key]); render(); document.querySelector(".cal-cell.sel")?.focus(); }
          if (e.key === "Enter") { e.preventDefault(); $("calAdd")?.focus(); }
        };
        grid.append(cell);
      }
      box.append(grid);
    }

    // panel: selected day, or the whole period
    const panel = el("div", "cal-panel");
    const head = el("div", "grp-head");
    const all = showAll() && mode() !== "day";
    head.append(el("span", "", all ? `All of ${mode() === "week" ? "this week" : F(sel()).toLocaleDateString(undefined, { month: "long" })}` : F(sel()).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })));
    if (mode() !== "day") {
      const tg = el("label", "toggle small"); const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = all;
      cb.onchange = () => { setUi({ calAll: cb.checked }); render(); };
      tg.append(cb, ` Show all for the ${mode()}`); head.append(tg);
    }
    panel.append(head);
    const form = el("form", "add cal-addform"); form.autocomplete = "off";
    const inp = document.createElement("input"); inp.id = "calAdd"; inp.maxLength = 300;
    inp.placeholder = `Add on ${F(sel()).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}… e.g. Client call 3pm remind 15m`;
    inp.setAttribute("aria-label", "Add a task on the selected day");
    const go = el("button", "btn", "Add"); go.type = "submit";
    form.append(inp, go);
    form.onsubmit = (e) => {
      e.preventDefault();
      const p = TaskParse.parse(inp.value, { lists: structure.lists, today, defaultDate: sel() });
      if (!p.text) return;
      tasks.push(newTask({ text: p.text.slice(0, 200), date: p.date || sel(), start: p.start || null, listId: p.listId || "inbox", urgent: !!p.urgent, priority: p.priority || 0, repeat: p.repeat || null, reminders: p.reminders || [] }));
      commit();
      setTimeout(() => $("calAdd")?.focus(), 0);
    };
    panel.append(form);
    const days = all ? [...data.keys()].filter((k) => k >= from && k <= to).sort() : [sel()];
    let shown = 0;
    for (const k of days) {
      const items = data.get(k) || [];
      if (!items.length && all) continue;
      const g = el("div", "grp");
      if (all) g.append(el("div", "grp-head small", F(k).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })));
      const card = el("div", "card"); const ul = el("ul");
      for (const x of items) {
        if (x.ghost) {
          const li = el("li", "task ghost-row");
          li.append(el("span", "ghost-ico", "🔁"));
          const b = el("div", "body"); b.append(el("div", "text", x.t.text), el("div", "meta", "Future repeat · " + TaskParse.describe(x.t.repeat)));
          b.onclick = () => openEditor(x.t.id); li.append(b); ul.append(li);
        } else ul.append(TaskViews.taskRow(x.t, { showList: true, timeOnlyToday: true }));
        shown++;
      }
      if (!items.length) { const li = el("li", "empty"); li.textContent = "Nothing on this day. Add something above."; ul.append(li); }
      card.append(ul); g.append(card); panel.append(g);
    }
    if (all && !shown) { const e = el("div", "empty", "Nothing scheduled in this period."); panel.append(e); }
    box.append(panel);
  }

  /* ---------------- Dashboard ---------------- */
  const VIEW_SOURCES = [["today", "Today"], ["overdue", "Overdue"], ["upcoming", "Upcoming"], ["urgent", "Urgent"], ["all", "All open tasks"]];
  let customizing = false;
  const uidc = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function cards() {
    if (Array.isArray(settings.dashboard)) return settings.dashboard;
    const d = [{ id: uidc(), type: "view", ref: "today", max: 8 }, { id: uidc(), type: "view", ref: "urgent", max: 5 }];
    const g = structure.lists.find((l) => l.id === "groceries") || structure.lists.find((l) => l.id !== "inbox");
    if (g) d.push({ id: uidc(), type: "list", ref: g.id, max: 8 });
    if (structure.categories[0]) d.push({ id: uidc(), type: "category", ref: structure.categories[0].id, max: 8, compact: true });
    return d;
  }
  const saveCards = (list) => window.App.saveSettings({ dashboard: list });
  function source(c) {
    if (c.type === "list") { const l = TaskViews.listById(c.ref); return l ? { title: l.name, color: l.color, items: tasks.filter((t) => t.listId === l.id), go: "list:" + l.id, add: { listId: l.id } } : null; }
    if (c.type === "category") {
      const cat = TaskViews.catById(c.ref); if (!cat) return null;
      const ls = structure.lists.filter((l) => l.categoryId === cat.id), ids = new Set(ls.map((l) => l.id));
      return { title: cat.name, color: cat.color, items: tasks.filter((t) => ids.has(t.listId)), go: "cat:" + cat.id, lists: ls, add: { listId: ls[0]?.id || "inbox" } };
    }
    const name = VIEW_SOURCES.find((v) => v[0] === c.ref)?.[1] || c.ref;
    const items = c.ref === "overdue" ? tasks.filter((t) => t.date && t.date < today && !t.done) : TaskViews.scope(c.ref);
    const add = c.ref === "today" ? { date: today } : c.ref === "urgent" ? { urgent: true } : c.ref === "upcoming" ? { date: A(today, 1) } : {};
    return { title: name, color: c.ref === "urgent" || c.ref === "overdue" ? "red" : "orange", items, go: c.ref === "overdue" ? "today" : c.ref, add };
  }
  function sourceSelect(c, onChange) {
    const s = document.createElement("select"); s.setAttribute("aria-label", "What this card shows");
    const g1 = document.createElement("optgroup"); g1.label = "Views"; VIEW_SOURCES.forEach(([v, l]) => g1.append(new Option(l, "view:" + v)));
    const g2 = document.createElement("optgroup"); g2.label = "Categories"; structure.categories.forEach((x) => g2.append(new Option(x.name, "category:" + x.id)));
    const g3 = document.createElement("optgroup"); g3.label = "Lists"; structure.lists.forEach((x) => g3.append(new Option(x.name, "list:" + x.id)));
    s.append(g1, g2, g3);
    s.value = `${c.type}:${c.ref}`;
    s.onchange = () => { const [type, ...rest] = s.value.split(":"); onChange(type, rest.join(":")); };
    return s;
  }
  function renderDashboard(box) {
    box.replaceChildren();
    const list = cards();
    const bar = el("div", "cal-bar");
    bar.append(el("span", "small muted", customizing ? "Choose what each card shows, its size and order." : "Your lists and views at a glance. Tick tasks off right here."));
    const right = el("div", "dash-acts");
    if (customizing) {
      const add = el("button", "btn soft", "＋ Add card");
      add.onclick = () => { saveCards([...list, { id: uidc(), type: "view", ref: "today", max: 8 }]); render(); };
      right.append(add);
    }
    const cz = el("button", customizing ? "btn" : "btn soft", customizing ? "Done" : "⚙ Customize");
    cz.onclick = () => { customizing = !customizing; if (!Array.isArray(settings.dashboard)) saveCards(list); render(); };
    right.append(cz);
    bar.append(right);
    box.append(bar);

    const grid = el("div", "dash");
    list.forEach((c, i) => {
      const src = source(c);
      const card = el("div", "card dash-card" + (c.size === "wide" ? " wide" : "") + " c-" + (src?.color || "gray"));
      const head = el("div", "dash-head");
      const t = el("button", "dash-title"); t.type = "button";
      t.append(el("span", "sw"), src ? src.title : "Missing list");
      if (src) t.onclick = () => TaskViews.setView(src.go);
      const open = src ? src.items.filter((x) => !x.done) : [];
      head.append(t, el("span", "dash-count" + (src && (c.ref === "urgent" || c.ref === "overdue") && open.length ? " hot" : ""), String(open.length)));
      card.append(head);
      if (customizing) {
        const cfg = el("div", "dash-cfg");
        const upd = (patch) => { const next = list.map((x) => (x.id === c.id ? { ...x, ...patch } : x)); saveCards(next); render(); };
        const maxSel = document.createElement("select"); maxSel.setAttribute("aria-label", "How many tasks to show");
        [3, 5, 8, 12, 20].forEach((n) => maxSel.append(new Option(`Show ${n}`, String(n)))); maxSel.value = String(c.max || 8);
        maxSel.onchange = () => upd({ max: Number(maxSel.value) });
        const mkCheck = (label, key) => { const l = el("label", "toggle small"); const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = !!c[key]; cb.onchange = () => upd({ [key]: cb.checked }); l.append(cb, " " + label); return l; };
        const wide = el("button", "btn soft small", c.size === "wide" ? "Make narrow" : "Make wide"); wide.onclick = () => upd({ size: c.size === "wide" ? "normal" : "wide" });
        const mv = (d) => { const j = i + d; if (j < 0 || j >= list.length) return; const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; saveCards(n); render(); };
        const l = el("button", "btn soft small", "←"); l.title = "Move earlier"; l.onclick = () => mv(-1);
        const r = el("button", "btn soft small", "→"); r.title = "Move later"; r.onclick = () => mv(1);
        const x = el("button", "btn danger small", "Remove"); x.onclick = () => { saveCards(list.filter((y) => y.id !== c.id)); render(); };
        cfg.append(sourceSelect(c, (type, ref) => upd({ type, ref })), maxSel, mkCheck("Completed", "showDone"), mkCheck("Counts only", "compact"), wide, l, r, x);
        card.append(cfg);
      }
      if (src) {
        if (c.compact && src.lists) {
          const ul = el("ul", "dash-lists");
          for (const l of src.lists) {
            const li = el("li", "c-" + l.color); const b = el("button", "dash-li"); b.type = "button";
            b.append(el("span", "sw"), el("span", "nm", l.name), el("b", "", String(tasks.filter((t) => t.listId === l.id && !t.done).length)));
            b.onclick = () => TaskViews.setView("list:" + l.id); li.append(b); ul.append(li);
          }
          card.append(ul);
        } else if (!c.compact) {
          const items = [...open.sort(TaskViews.sortFn()), ...(c.showDone ? src.items.filter((x) => x.done) : [])];
          const ul = el("ul");
          items.slice(0, c.max || 8).forEach((t) => ul.append(TaskViews.taskRow(t, { showList: c.type !== "list" })));
          if (!items.length) { const li = el("li", "empty small"); li.textContent = "Nothing here."; ul.append(li); }
          card.append(ul);
          if (items.length > (c.max || 8)) { const more = el("button", "btn ghost small dash-more", `+${items.length - (c.max || 8)} more`); more.onclick = () => TaskViews.setView(src.go); card.append(more); }
          // dynamic add right in the card
          const f = el("form", "dash-add"); f.autocomplete = "off";
          const inp = document.createElement("input"); inp.placeholder = `Add to ${src.title}…`; inp.maxLength = 300; inp.setAttribute("aria-label", `Add to ${src.title}`);
          f.append(inp);
          f.onsubmit = (e) => {
            e.preventDefault();
            const p = TaskParse.parse(inp.value, { lists: structure.lists, today, defaultDate: src.add.date });
            if (!p.text) return;
            tasks.push(newTask({ text: p.text.slice(0, 200), listId: p.listId || src.add.listId || "inbox", date: p.date || src.add.date || null, start: p.start || null, urgent: !!(p.urgent || src.add.urgent), priority: p.priority || 0, repeat: p.repeat || null, reminders: p.reminders || [] }));
            commit();
            setTimeout(() => document.querySelector(`.dash-card[data-id="${c.id}"] .dash-add input`)?.focus(), 0);
          };
          card.append(f);
        }
      }
      card.dataset.id = c.id;
      grid.append(card);
    });
    if (!list.length) grid.append(el("div", "empty", "No cards yet — press ⚙ Customize, then ＋ Add card."));
    box.append(grid);
  }

  window.CalView = { renderCalendar, renderDashboard, selected: sel, select: (k) => { selected = k; } };
})();
