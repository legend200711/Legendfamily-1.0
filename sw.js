// Legendary Twelve service worker: caches the app so it opens instantly and works offline.
const CACHE = "legendary-twelve-v42";
const DICT = ["dict_1.json","dict_2.json","dict_3.json","dict_4.json","dict_5.json","dict_6.json","dict_7.json","dict_8.json","dict_9.json","dict_10.json","lang_freq.json","lang_ant.json","lang_pron_1.json","lang_pron_2.json"].concat(Array.from({length:16},(_,i)=>"topics_"+(i+1)+".json"));
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).then(() => Promise.allSettled(DICT.map(f => c.add(f))))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== "lt-remind").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => e.request.mode === "navigate" ? caches.match("./index.html") : Response.error()))
  );
});

// Best-effort background reminders (installed Android/Chrome apps only; the browser decides if and when this runs).
self.addEventListener("periodicsync", e => { if (e.tag === "lt-remind") e.waitUntil(remind()); });
async function remind() {
  try {
    const c = await caches.open("lt-remind"), key = new URL("remind.json", self.registration.scope).href;
    const r = await c.match(key); if (!r) return;
    const d = await r.json(); if (!d.notif) return;
    const t = new Date(), y = t.getFullYear(), H = 3600000;
    if (d.bday && t.getMonth() + 1 === d.bday.m && t.getDate() === d.bday.d && d.lastB !== y) {
      await self.registration.showNotification("Happy birthday" + (d.name ? ", " + d.name : "") + "! 🎂", { body: "All twelve of us are thinking of you. Open the app when you want to say hi.", tag: "lt-bday", icon: "icon-192.png" });
      d.lastB = y;
    } else if (Date.now() - (d.lastSeen || 0) > 26 * H && Date.now() - (d.lastN || 0) > 48 * H) {
      await self.registration.showNotification(d.who || "The Legendary Twelve", { body: "Thinking of you. Open whenever you want to talk.", tag: "lt-checkin", icon: "icon-192.png" });
      d.lastN = Date.now();
    }
    await c.put(key, new Response(JSON.stringify(d)));
  } catch (err) {}
}
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow("./")));
});
