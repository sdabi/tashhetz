// מאפשר לאפליקציה להיפתח גם בלי רשת. קודם מנסים את הרשת, כך שכל עדכון ב-GitHub מגיע לבד,
// ואם אין קליטה (או שהיא איטית) משתמשים בעותק השמור.
const CACHE = "tashchetz", SDK = "firebase-sdk";
const FILES = ["./", "app.js", "board.js", "cloud.js", "config.js", "library.js", "local.js", "puzzles.json", "vision.js", "words.js", "worker.js", "style.css", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) { // לא משתנה, אז מספיק להוריד פעם אחת
    e.respondWith(caches.open(SDK).then(async c => {
      const hit = await c.match(e.request); if (hit) return hit;
      const res = await fetch(e.request); if (res.ok) await c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = () => c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: "no-cache" }).then(async res => { if (res.ok) await c.put(e.request, res.clone()); return res; });
    e.waitUntil(net.catch(() => {}));
    const slow = new Promise(ok => setTimeout(ok, 2500)).then(saved);
    try { return await Promise.race([net, slow.then(r => r || net)]); } catch { return (await saved()) || Response.error(); }
  })());
});
