"use strict";
// Today's Tasks for Android — phone-only touches on the shared screens.
(() => {
  const $ = (id) => document.getElementById(id);
  const N = window.Native;

  // Wording that only made sense on Windows
  const alarmNote = [...document.querySelectorAll("#view-alarms p.small.muted")].find((p) => /Start with Windows/.test(p.textContent));
  if (alarmNote) alarmNote.textContent = "Alarms ring even when the app is closed or the phone is locked. Volume follows your phone's alarm volume.";
  if ($("aChoose")) $("aChoose").textContent = "Choose a sound file…";

  // Lists drawer: tap the dimmed area to close it; picking a view closes it too.
  const layout = $("tasksLayout");
  const closeDrawer = () => { if (layout.classList.contains("side-open")) $("sideToggle").click(); };
  layout.addEventListener("click", (e) => { if (e.target === layout) closeDrawer(); });
  $("sidebar").addEventListener("click", (e) => { if (e.target.closest(".side-item[data-v], .side-item.lst, .side-item.cat")) setTimeout(closeDrawer, 120); });

  // Export to CSV lives in the Backup menu on the phone (saves a row of buttons).
  if ($("exportBtn") && $("backupMenu")) {
    $("exportBtn").hidden = true;
    const it = document.createElement("button"); it.type = "button"; it.setAttribute("role", "menuitem");
    it.append("📄 Export to CSV…"); const sm = document.createElement("small"); sm.textContent = "A spreadsheet of today's or all tasks"; it.append(sm);
    it.onclick = () => { $("backupMenu").hidden = true; $("exportBtn").click(); };
    $("backupMenu").append(it);
    $("backupBtn").textContent = "Backup & export ▾";
  }

  // Permission notes: notifications (Android 13+), exact alarms (Android 12+), full-screen alarms (Android 14+).
  const PERMS = [
    { key: "notifications", title: "Notifications are off", text: "Reminders and alarms can't show until you allow notifications.", tasks: true },
    { key: "exact", title: "Exact alarms are off", text: "Alarms and reminders may ring late until you allow “Alarms & reminders”." },
    { key: "fullScreen", which: "fullscreen", title: "Alarm screen is limited", text: "Allow full-screen notifications so a ringing alarm fills the screen, even when the phone is locked." },
  ];
  function card(p) {
    const d = document.createElement("div"); d.className = "perm-card";
    const t = document.createElement("div"); const b = document.createElement("b"); b.textContent = p.title; t.append(b, p.text);
    const x = document.createElement("button"); x.type = "button"; x.className = "btn small"; x.textContent = "Allow";
    x.onclick = () => N.openSettings(p.which || p.key);
    d.append(t, x);
    return d;
  }
  function showPerms() {
    const st = window.__perm || {};
    document.querySelectorAll(".perm-card").forEach((c) => c.remove());
    const tasksWrap = document.querySelector("#view-tasks .task-main .wrap"), alarmsWrap = document.querySelector("#view-alarms .wrap");
    for (const p of PERMS.filter((x) => st[x.key] === false).reverse()) {
      if (alarmsWrap) alarmsWrap.insertBefore(card(p), alarmsWrap.children[1] || null);
      if (p.tasks && tasksWrap) tasksWrap.insertBefore(card(p), tasksWrap.children[1] || null);
    }
  }
  document.addEventListener("tt-perm", showPerms);
  if (window.__perm) showPerms();
})();
