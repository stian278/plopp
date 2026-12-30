/* Lagrer spillet på enheten. Det åpnes alltid fra lageret, også uten nett.
   Er det nett, hentes en ny versjon i bakgrunnen og brukes neste gang spillet åpnes. */
const LAGER = "plopp-1";
const FILER = ["./", "manifest.webmanifest", "ikoner/ikon-180.png", "ikoner/ikon-192.png", "ikoner/ikon-512.png"];

self.addEventListener("install", e => e.waitUntil((async () => {
  const lager = await caches.open(LAGER);
  await lager.addAll(FILER.map(f => new Request(f, { cache: "reload" })));
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith("plopp-") && n !== LAGER) await caches.delete(n);
  await self.clients.claim();
})()));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url), rot = new URL("./", self.registration.scope);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const forside = e.request.mode === "navigate" && (url.pathname === rot.pathname || url.pathname === rot.pathname + "index.html");
  const nokkel = forside ? rot.href : url.origin + url.pathname;
  if (!forside && !FILER.some(f => new URL(f, rot).href === nokkel)) return;      // andre filer går rett til nettet
  const lagret = caches.open(LAGER).then(l => l.match(nokkel));
  const nytt = fetch(nokkel, { cache: "no-cache" }).then(async svar => {
    if (svar.ok && !svar.redirected) await (await caches.open(LAGER)).put(nokkel, svar.clone());
    return svar;
  });
  e.waitUntil(nytt.catch(() => { }));
  e.respondWith(lagret.then(l => l || nytt));
});
