/* MYRYRA service worker: MIKA notices + an offline page where notes can still be taken (kept in this device's localStorage, synced by the capture bar). No caching. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

// Offline: page navigations that fail show a small message instead of a browser error (nothing is cached).
const OFFLINE_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MYRYRA · sem conexão</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070b1a;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px}main{width:100%;max-width:420px}input{box-sizing:border-box;width:100%;height:48px;margin-top:16px;border-radius:12px;border:1px solid #334155;background:#0f172a;color:#fff;padding:0 14px;font-size:16px}button{margin-top:10px;min-height:44px;padding:0 20px;border:0;border-radius:12px;background:#7c3aed;color:#fff;font-weight:600;font-size:15px}.ghost{background:transparent;border:1px solid #475569}p{color:#cbd5e1}#ok{color:#6ee7b7}</style></head>
<body><main><h1>Você está sem conexão</h1><p>Mesmo assim, pode anotar. Fica guardado neste aparelho e a MIKA salva quando a internet voltar.</p>
<form id="f"><input id="t" maxlength="300" placeholder="O que você quer lembrar ou fazer?" autocomplete="off" autofocus><button>Anotar</button></form><p id="ok" role="status"></p>
<button class="ghost" onclick="location.reload()">Tentar de novo</button></main>
<script>
var en=(document.cookie.match(/(?:^|; )myryra_lang=([^;]*)/)||[])[1]==="en";
if(en){document.documentElement.lang="en";document.querySelector("h1").textContent="You're offline";document.querySelector("p").textContent="You can still take notes. They stay on this device and MIKA saves them when you're back online.";document.getElementById("t").placeholder="What do you want to remember or do?";document.querySelector("#f button").textContent="Save note";document.querySelector(".ghost").textContent="Try again";}
document.getElementById("f").onsubmit=function(e){e.preventDefault();var i=document.getElementById("t"),v=i.value.trim();if(!v)return;var q=[];try{q=JSON.parse(localStorage.getItem("myryra:capture-queue")||"[]")}catch(x){}
q.push({text:v.slice(0,300),kind:"auto",at:Date.now()});try{localStorage.setItem("myryra:capture-queue",JSON.stringify(q.slice(-50)));document.getElementById("ok").textContent=(en?"Saved on this device ✓ (":"Guardado no aparelho ✓ (")+q.length+")";i.value="";}catch(x){document.getElementById("ok").textContent=en?"Couldn't save on this device.":"Não foi possível guardar neste aparelho.";}};
window.addEventListener("online",function(){location.reload()});
</script></body></html>`;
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

// The push service replaced this device's address: save the new one, or notices would stop silently.
self.addEventListener("pushsubscriptionchange", event => {
  event.waitUntil((async () => {
    const key = event.oldSubscription && event.oldSubscription.options.applicationServerKey;
    const sub = event.newSubscription || (key ? await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }) : null);
    if (sub) await fetch("/api/push/subscribe", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
  })().catch(() => undefined)); // the app checks again when it is opened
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
