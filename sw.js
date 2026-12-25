// sw.js v11 – räknarna längst ner
const CACHE = 'sterilsok-v24';
const ASSETS = ['./', './index.html', './data.js', './manifest.webmanifest', './sok.css', './sok.js', './sok-kamera.js', './sok-stad.js', './sok-ovrigt.js'];
// Textläsaren för kameran (tesseract/ och tesseract-snabb/): sparas i telefonen första gången den används och hämtas sedan därifrån.
// Byts versionen av textläsaren ändras namnet här, så att den gamla rensas bort.
const TEXTLASARE = 'textlasare-v1';
// Produktbilderna (bilder/): visas direkt från telefonen och hämtas samtidigt på nytt i bakgrunden, så att en utbytt bild syns nästa gång.
const BILDER = 'bilder-v1';
const BILDER_MAX = 3000;            // ungefär 3000 bilder (alla miniatyrer sparas i förväg, se 'tummar') (miniatyrer är 5–15 kB, stora bilder 50–150 kB); de äldsta tas bort först
// Lagersök Info som app (2026-12-25): admin-sidorna och deras underlag hämtas färska, och den senaste kopian visas utan nät.
const INFO = 'info-v1';
const BEHALL = [CACHE, TEXTLASARE, BILDER, INFO];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).catch(()=>{}));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => !BEHALL.includes(k)).map(k => caches.delete(k)))).then(()=> self.clients.claim())
  );
});

let rensaVantar = false;
function rensaBilder() {
  if (rensaVantar) return;
  rensaVantar = true;
  setTimeout(() => {
    rensaVantar = false;
    caches.open(BILDER).then(c => c.keys().then(keys => {
      const for_manga = keys.length - BILDER_MAX;
      if (for_manga > 0) return Promise.all(keys.slice(0, for_manga).map(k => c.delete(k)));   // keys() ger dem i den ordning de sparades
    })).catch(()=>{});
  }, 5000);
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const egen = url.origin === self.location.origin;
  // Hämta alltid färsk index.html och data.js
  if (egen && (url.pathname.endsWith('index.html') || url.pathname.endsWith('/') || url.pathname.endsWith('data.js'))) {
    e.respondWith(fetch(e.request, {cache:'no-store'}).then(r => {
      const clone = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, clone)).catch(()=>{});
      return r;
    }).catch(()=> caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  // Textläsaren: från telefonen om den finns där, annars från nätet (och sparas)
  if (egen && /\/tesseract(-snabb)?\//.test(url.pathname)) {
    e.respondWith(caches.open(TEXTLASARE).then(c => c.match(e.request).then(sparad => sparad || fetch(e.request).then(r => {
      if (r.ok) c.put(e.request, r.clone()).catch(()=>{});
      return r;
    }))));
    return;
  }
  // Produktbilder: direkt från telefonen, och en ny hämtning i bakgrunden
  if (egen && /\/bilder\/[^/]+\.(webp|jpe?g|png)$/i.test(url.pathname)) {
    e.respondWith(caches.open(BILDER).then(c => c.match(e.request, { ignoreSearch: true }).then(sparad => {
      const natet = fetch(e.request).then(r => {
        if (r.ok) { c.put(e.request, r.clone()).then(rensaBilder).catch(()=>{}); }
        else if (r.status === 404 && sparad) c.delete(e.request, { ignoreSearch: true }).catch(()=>{});   // bilden har tagits bort
        return r;
      });
      if (sparad) { e.waitUntil(natet.catch(()=>{})); return sparad; }
      return natet;
    })));
    return;
  }
  // Lagersök Info: underlaget (krypterat, grenen webbdata) färskt från nätet, senaste kopian utan nät (märkt så att sidan kan säga det)
  if (url.hostname === 'raw.githubusercontent.com' && url.pathname.includes('/webbdata/')) {
    const nyckel = new Request(url.origin + url.pathname);
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const k = r.clone(); caches.open(INFO).then(c => c.put(nyckel, k)).catch(()=>{}); }
      return r;
    }).catch(() => caches.open(INFO).then(c => c.match(nyckel)).then(r => {
      if (!r) return Response.error();
      const h = new Headers(r.headers); h.set('X-Lagersok-Sparad', r.headers.get('date') || '1');
      return r.blob().then(b => new Response(b, { status: 200, headers: h }));
    })));
    return;
  }
  // Lagersök Info: sidorna, admin.js, diagram.js m.fl. (allt eget utom söksidan och bilderna) färska, sparad kopia utan nät
  if (egen && /\.(html|js|css|webmanifest|png)$/.test(url.pathname) && !/\/sok[^/]*\.(js|css)$/.test(url.pathname) && !url.pathname.endsWith('sw.js')) {
    const nyckel = new Request(url.origin + url.pathname);
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const k = r.clone(); caches.open(INFO).then(c => c.put(nyckel, k)).catch(()=>{}); }
      return r;
    }).catch(() => caches.open(INFO).then(c => c.match(nyckel)).then(r => r || caches.match(e.request))));
    return;
  }
  // Söksidans egna filer (sok.css, sok*.js, 2026-12-19): färska från nätet, sparad kopia utan nät
  if (egen && /\/sok[^/]*\.(js|css)$/.test(url.pathname)) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(new Request(url.pathname), k)).catch(()=>{}); }
      return r;
    }).catch(() => caches.match(new Request(url.pathname)).then(r => r || caches.match('.' + url.pathname.slice(url.pathname.lastIndexOf('/'))))));
    return;
  }
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).catch(()=> caches.match('./index.html'))));
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data && e.data.typ === 'tummar' && Array.isArray(e.data.urler)) e.waitUntil(sparaTummar(e.data.urler));
});

// Miniatyrerna i förväg (index.html skickar listan ur bilder/lista.json): bara de som saknas, fyra åt gången.
let tummarPagar = false;
async function sparaTummar(urler) {
  if (tummarPagar) return;
  tummarPagar = true;
  try {
    const c = await caches.open(BILDER);
    const har = new Set((await c.keys()).map(r => r.url.split('?')[0]));
    const kvar = urler.filter(u => u.startsWith(self.location.origin + '/') && /\/bilder\/[^/]+_thumb\.webp$/.test(u) && !har.has(u));
    const arbetare = Array.from({ length: 4 }, async () => {
      while (kvar.length) {
        const u = kvar.shift();
        try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (err) {}
      }
    });
    await Promise.all(arbetare);
  } finally { tummarPagar = false; }
}
