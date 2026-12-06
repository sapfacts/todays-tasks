"use strict";
// Today's Tasks — offline support: keeps the app's files on the phone, serves your alarm sounds,
// and handles the buttons on reminder notifications.
const VERSION = "74ab97bf78cc";
const FILES = ["./", "alarms.js", "android-api.js", "backup-ui.js", "calview.js", "cities.js", "clock.js", "convert.js", "devtools.js", "icons/badge-96.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "index.html", "jobs.js", "manifest.webmanifest", "mobile.css", "mobile.js", "model.js", "parse.js", "prompts.js", "renderer.js", "taskviews.js", "web-native.js", "web.css", "worldmap-data.js"];
const CACHE = "tt-" + VERSION;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("tt-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function soundFromDb(name) {
  return new Promise((resolve) => {
    const r = indexedDB.open("todays-tasks", 1);
    r.onupgradeneeded = () => { for (const s of ["kv", "pictures", "sounds"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onerror = () => resolve(null);
    r.onsuccess = () => {
      try {
        const q = r.result.transaction("sounds").objectStore("sounds").get(name);
        q.onsuccess = () => resolve(q.result || null);
        q.onerror = () => resolve(null);
      } catch { resolve(null); }
    };
  });
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const scope = new URL(self.registration.scope);
  const rel = url.pathname.startsWith(scope.pathname) ? url.pathname.slice(scope.pathname.length) : url.pathname;
  const m = /^sounds\/([a-f0-9]{24}\.[a-z0-9]{2,5})$/.exec(rel);
  if (m) {
    e.respondWith(soundFromDb(m[1]).then((blob) => (blob ? new Response(blob, { headers: { "Content-Type": blob.type || "audio/mpeg" } }) : new Response("", { status: 404 }))));
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: e.request.mode === "navigate" }).then((hit) => hit
      || (e.request.mode === "navigate" ? caches.match("index.html") : null)
      || fetch(e.request))
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const taskId = e.notification.data?.taskId || "";
  const action = e.action || "open";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const c = list[0];
    if (c) { c.postMessage({ type: "notif", action, taskId }); return c.focus(); }
    return self.clients.openWindow(taskId ? `./?notif=${encodeURIComponent(action)}&task=${encodeURIComponent(taskId)}` : "./");
  }));
});
