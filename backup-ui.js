"use strict";
// Backup menu (Tasks tab): save everything to a file, or import a backup and merge it in.
// Works the same in the Windows app and the Android app.
(() => {
  const $ = (id) => document.getElementById(id);
  const btn = $("backupBtn"), menu = $("backupMenu");
  if (!btn || !menu) return;
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.onclick = (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden));
    if (!menu.hidden) menu.querySelector("button")?.focus();
  };
  document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); });
  menu.addEventListener("keydown", (e) => {
    const items = [...menu.querySelectorAll("button")], i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { close(); btn.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  $("backupSave").onclick = async () => {
    close();
    const r = await window.api.exportBackup();
    if (r?.saved) window.App.setStatus(`Backup saved: ${r.count} task${r.count === 1 ? "" : "s"}${r.name ? " in " + r.name : ""}`);
    else if (r?.error) window.App.setStatus(`Couldn't save the backup (${r.error}).`);
  };
  $("backupImport").onclick = async () => {
    close();
    const r = await window.api.importBackup();
    if (r?.error) window.App.setStatus(r.error);
    else if (r?.message) window.App.setStatus(r.message);
  };
})();
