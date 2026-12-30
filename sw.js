/* Lagrer appen på enheten, så den virker uten nett. Den åpnes alltid fra lageret.
   Er det nett, ser den etter en ny versjon i bakgrunnen og sier fra til appen, som laster seg på nytt fra startsiden.
   Nye filer appen trenger, må inn i FILER. */
const LAGER = "plopp-2";
const FILER = ["./", "stemme/stemme.json", "stemme/stemme.bin", "manifest.webmanifest", "ikoner/ikon-180.png", "ikoner/ikon-192.png", "ikoner/ikon-512.png"];

/* Alle filene byttes samlet, ellers kunne gamle og nye blitt blandet */
async function hentAlt() {
  const svar = await Promise.all(FILER.map(f => fetch(new Request(f, { cache: "no-cache" }))));
  if (svar.some(s => !s.ok || s.redirected)) throw new Error("Fikk ikke hentet alle filene");
  const lager = await caches.open(LAGER), merke = s => s && (s.headers.get("etag") || s.headers.get("last-modified"));
  const ny = (await Promise.all(FILER.map(async (f, i) => { const l = await lager.match(f); return !l || merke(l) !== merke(svar[i]); }))).some(Boolean);
  if (!ny) return false;
  const klare = await Promise.all(svar.map(async s => {      // alt lastes helt ned før noe byttes, så et brudd på nettet ikke gir en halv versjon
    const h = new Headers({ "cache-control": "no-cache" });      // ellers kan nettleseren bruke en gammel fil fra sitt eget minne
    for (const k of ["content-type", "etag", "last-modified"]) if (s.headers.has(k)) h.set(k, s.headers.get(k));
    return new Response(await s.blob(), { headers: h });
  }));
  await Promise.all(FILER.map((f, i) => lager.put(f, klare[i])));
  return true;
}
async function seEtterNy() { if (await hentAlt()) for (const c of await self.clients.matchAll()) c.postMessage("ny versjon"); }

/* «se» kommer når appen hentes fram igjen, og hvert kvarter mens den er framme. «hent» kommer fra knappen på siden for voksne */
self.addEventListener("message", e => {
  if (e.data === "se") e.waitUntil(seEtterNy().catch(() => { }));
  if (e.data === "hent") e.waitUntil(hentAlt().then(ny => e.source.postMessage(ny ? "hentet ny" : "har siste"), () => e.source.postMessage("fikk ikke hentet")));
});

self.addEventListener("install", e => e.waitUntil(hentAlt().then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith("plopp-") && n !== LAGER) await caches.delete(n);      // Knopp ligger på samme nettadresse, og lageret der skal være i fred
  await self.clients.claim();
})()));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url), rot = new URL("./", self.registration.scope);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const forside = e.request.mode === "navigate" && [rot.pathname, rot.pathname + "index.html"].includes(url.pathname);
  const nokkel = forside ? rot.href : url.origin + url.pathname;
  if (!forside && !FILER.some(f => new URL(f, rot).href === nokkel)) return;
  e.respondWith(caches.open(LAGER).then(l => l.match(nokkel)).then(l => l || fetch(e.request)));
  if (forside) e.waitUntil(new Promise(ok => setTimeout(ok, 1500)).then(seEtterNy).catch(() => { }));      // venter til siden er ferdig lastet
});
