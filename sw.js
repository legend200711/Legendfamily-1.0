// Legendary Twelve service worker: always shows the newest version when online, and works offline.
const VERSION = 49; // raise this together with VER in index.html
const CACHE = "legendary-twelve-v" + VERSION, DATA = "lt-data-v1", KEEP = [CACHE, DATA, "lt-remind"];
// Big word and topic files hardly ever change, so they live in their own cache and are not downloaded again with every update.
// If one of them does change, raise the number in DATA.
const FILES = ["dict_1.json","dict_2.json","dict_3.json","dict_4.json","dict_5.json","dict_6.json","dict_7.json","dict_8.json","dict_9.json","dict_10.json","lang_freq.json","lang_ant.json","lang_pron_1.json","lang_pron_2.json"].concat(Array.from({length:16},(_,i)=>"topics_"+(i+1)+".json"));
const isData = u => /\/(?:dict|lang|topics)_[\w]+\.json$/.test(u.pathname);
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
self.addEventListener("install", e => {
  // "reload" skips the browser's own saved copy, which can be the previous version
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => /^legendary-twelve-v/.test(k) && k !== CACHE), data = await caches.open(DATA);
    for (const k of old) {
      const c = await caches.open(k);
      for (const r of await c.keys()) if (isData(new URL(r.url)) && !(await data.match(r))) { const x = await c.match(r); if (x) await data.put(r, x); }
    }
    await Promise.all((await caches.keys()).filter(k => !KEEP.includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
    // Versions before 49 can't refresh themselves, so refresh them once from here.
    if (old.some(k => +k.split("-v")[1] < 49)) self.clients.matchAll({ type: "window" }).then(l => l.forEach(w => w.navigate(w.url).catch(() => {})));
  })());
});
self.addEventListener("message", e => { if (e.data === "fill") e.waitUntil(fill()); });
async function fill() {
  const c = await caches.open(DATA);
  for (const f of FILES) try { if (!(await c.match(f))) await c.add(f); } catch (err) {}
}
async function page(req) {
  const c = await caches.open(CACHE), saved = () => c.match("./index.html");
  const net = fetch(req.url, { cache: "no-cache" }).then(async r => { if (r.ok) await c.put("./index.html", r.clone()); return r; });
  net.catch(() => {});
  // On a very slow connection, open the saved copy rather than wait.
  const slow = new Promise(r => setTimeout(r, 5000)).then(saved).then(x => x || net);
  try { const r = await Promise.race([net, slow]); if (r.ok) return r; return (await saved()) || r; } catch (err) { return (await saved()) || Response.error(); }
}
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (e.request.mode === "navigate") { e.respondWith(page(e.request)); return; }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(isData(u) ? DATA : CACHE).then(c => c.put(e.request, copy))); }
    return res;
  })));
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
