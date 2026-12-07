/* MYRYRA service worker: MIKA notices + an offline message. No caching, no offline data. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

// Offline: page navigations that fail show a small message instead of a browser error (nothing is cached).
const OFFLINE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MYRYRA · sem conexão</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070b1a;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px}button{margin-top:16px;min-height:44px;padding:0 20px;border:0;border-radius:12px;background:#7c3aed;color:#fff;font-weight:600;font-size:15px}p{color:#cbd5e1}</style></head>
<body><main><h1>Você está sem conexão</h1><p>A MIKA volta assim que a internet voltar. Seus dados estão seguros.</p><button onclick="location.reload()">Tentar de novo</button></main></body></html>`;
self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => new Response(OFFLINE_HTML, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = typeof data.title === "string" ? data.title : "MIKA";
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/hoje";
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/myka-transparente.png",
    badge: "/myka-transparente.png",
    tag: typeof data.tag === "string" ? data.tag : undefined,
    data: { url },
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const path = event.notification.data && typeof event.notification.data.url === "string" && event.notification.data.url.startsWith("/") ? event.notification.data.url : "/hoje";
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) { if (c.url.startsWith(self.location.origin) && "focus" in c) { c.navigate(target); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
