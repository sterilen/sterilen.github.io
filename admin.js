// Gemensamt för administratörens webbsidor. Underlaget läggs upp av Lagersök Admin i grenen 'webbdata'.
const TEST = new URLSearchParams(location.search).has('test');
const DATA_BAS = 'https://raw.githubusercontent.com/sterilen/sterilen.github.io/webbdata/' + (TEST ? 'testlage/' : '');
const API_TRAD = 'https://api.github.com/repos/sterilen/sterilen.github.io/git/trees/webbdata?recursive=1';
// Underlaget är krypterat (AES-256-GCM, nyckel ur lösenordet med PBKDF2-SHA256). Lösenordet sätts i programmet under
// INSTÄLLNINGAR → Webbsidor. Nyckeln (aldrig lösenordet) sparas i webbläsaren: för fliken, eller på enheten om man vill.
const NYCKEL_LAGER = 'lagersok_webbnyckel';
let NYCKEL = null, FRAGA = null;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const tillB64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
async function nyckelUrLager(salt) {
  for (const lager of [sessionStorage, localStorage]) {
    try { const n = JSON.parse(lager.getItem(NYCKEL_LAGER) || 'null'); if (n && n.salt === salt) return crypto.subtle.importKey('raw', b64(n.raw), 'AES-GCM', true, ['decrypt']); } catch (e) {}
  }
  return null;
}
async function dekryptera(kuvert, nyckel) {
  const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(kuvert.iv) }, nyckel, b64(kuvert.data));
  if (kuvert.z) {                                      // packat med gzip före krypteringen (från 2026-12-26: ca 10 gånger mindre att hämta)
    if (typeof DecompressionStream === 'undefined') throw new Error('Webbläsaren är för gammal för att packa upp underlaget – uppdatera telefonen eller webbläsaren.');
    return JSON.parse(await new Response(new Blob([klar]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  }
  return JSON.parse(new TextDecoder().decode(klar));
}
function fragaLosen(kuvert) {
  if (FRAGA) return FRAGA;
  FRAGA = new Promise(klar => {
    const d = document.createElement('div');
    d.id = 'las';
    d.innerHTML = `<style>#las{position:fixed;inset:0;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;z-index:99;padding:16px}
      #las form{background:var(--kort);border:1px solid var(--kant);border-top:3px solid var(--lila);border-radius:14px;padding:22px;width:min(380px,100%);box-shadow:0 10px 40px rgba(15,23,42,.18)}
      #las h2{font-size:18px;margin:0 0 4px}#las p{margin:0 0 14px;color:var(--dim);font-size:14px}#las input[type=password]{width:100%;margin-bottom:10px}
      #las .fel{color:var(--rod);font-size:14px;min-height:20px;margin:6px 0}#las button{width:100%}</style>
      <form autocomplete="on"><h2>🔒 Sterilcentrum i siffror</h2><p>Skriv lösenordet för webbsidorna.</p>
      <input type="text" name="username" value="Lagersök Admin" autocomplete="username" hidden>
      <input type="password" id="losen" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Lösenord" required>
      <label class="bock" style="margin-right:14px"><input type="checkbox" id="visa"> Visa tecknen</label>
      <label class="bock"><input type="checkbox" id="kom"> Kom ihåg på den här enheten</label>
      <div class="fel" id="lasfel"></div><button type="submit">Lås upp</button></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), fel = d.querySelector('#lasfel'), knapp = d.querySelector('button');
    setTimeout(() => d.querySelector('#losen').focus(), 50);
    d.querySelector('#visa').onchange = e => { d.querySelector('#losen').type = e.target.checked ? 'text' : 'password'; };
    f.onsubmit = async e => {
      e.preventDefault(); fel.textContent = ''; knapp.disabled = true; knapp.textContent = 'Kontrollerar…';
      try {
        const bas = await crypto.subtle.importKey('raw', new TextEncoder().encode(d.querySelector('#losen').value.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
        const n = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(kuvert.salt), iterations: kuvert.varv }, bas, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
        await dekryptera(kuvert, n);                    // fel lösenord ger fel här
        const spar = JSON.stringify({ salt: kuvert.salt, raw: tillB64(await crypto.subtle.exportKey('raw', n)) });
        try { (d.querySelector('#kom').checked ? localStorage : sessionStorage).setItem(NYCKEL_LAGER, spar); } catch (e2) {}
        d.remove(); FRAGA = null; klar(n);
      } catch (e2) { fel.textContent = 'Fel lösenord. Stora och små bokstäver räknas. Tryck Visa tecknen för att se vad du skrev.'; knapp.disabled = false; knapp.textContent = 'Lås upp'; }
    };
  });
  return FRAGA;
}
async function hamtaData(fil, fraga = true) {
  const r = await fetch(DATA_BAS + fil + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 404 ? 'finns inte än' : 'HTTP ' + r.status);
  if (r.headers.get('X-Lagersok-Sparad')) utanNat(r.headers.get('X-Lagersok-Sparad'));   // appen utan nät: senaste sparade kopian
  const j = await r.json();
  if (!(j && j.v === 1 && j.data)) return j;            // okrypterat (gammalt underlag)
  if (j.z && typeof DecompressionStream === 'undefined') throw new Error('Webbläsaren är för gammal för att packa upp underlaget – uppdatera telefonen eller webbläsaren.');
  if (!fraga) {                                        // statusfiler: bara om de har samma nyckel som underlaget (en dator
    if (!NYCKEL || NYCKEL.salt !== j.salt) return null; // som inte startats sedan lösenordet byttes har kvar den gamla)
    try { return await dekryptera(j, await NYCKEL.n); } catch (e) { return null; }
  }
  if (!NYCKEL || NYCKEL.salt !== j.salt) NYCKEL = { salt: j.salt, n: (await nyckelUrLager(j.salt)) || (await fragaLosen(j)) };
  try { return await dekryptera(j, NYCKEL.n); }
  catch (e) {                                          // nytt lösenord sedan nyckeln sparades: fråga igen
    NYCKEL = { salt: j.salt, n: await fragaLosen(j) };
    return dekryptera(j, NYCKEL.n);
  }
}
function lasIgen() { try { sessionStorage.removeItem(NYCKEL_LAGER); localStorage.removeItem(NYCKEL_LAGER); } catch (e) {} location.reload(); }
document.addEventListener('DOMContentLoaded', () => {
  const t = document.querySelector('.topp');
  if (typeof exportKnappar === 'function') exportKnappar();          // Excel och PDF på statistiksidorna (export.js)
  // Lås-knappen bara på startsidan (info.html): den glömmer lösenordet för alla sidor
  if (t && /\/(info(\.html)?)?$/.test(location.pathname)) t.insertAdjacentHTML('beforeend', '<button type="button" class="sek" onclick="lasIgen()" title="Glöm lösenordet i den här webbläsaren">🔒 Lås</button>');
});
// Fillistan i webbdata kommer från GitHubs API, som utan inloggning tillåter 60 frågor i timmen per adress (hela sjukhuset
// delar troligen en). Svaret sparas därför i webbläsaren i 5 minuter, och nekar GitHub används det senaste sparade svaret.
const TRAD_LAGER = 'lagersok_webbdata_trad', TRAD_MAX_MS = 5 * 60 * 1000;
async function hamtaTrad() {
  let sparad = null;
  try { sparad = JSON.parse(localStorage.getItem(TRAD_LAGER) || 'null'); } catch (e) {}
  if (sparad && sparad.tree && Date.now() - sparad.t < TRAD_MAX_MS) return sparad;
  try {
    const r = await fetch(API_TRAD, { headers: { Accept: 'application/vnd.github+json' } });
    if (r.ok) {
      const j = await r.json();
      const ut = { t: Date.now(), tree: (j.tree || []).filter(x => x.path.endsWith('.json')).map(x => ({ path: x.path })) };
      try { localStorage.setItem(TRAD_LAGER, JSON.stringify(ut)); } catch (e) {}
      return ut;
    }
  } catch (e) {}
  return sparad && sparad.tree ? sparad : { tree: [] };
}
// Senaste uppladdningen per fil (ur meta-filerna, en per dator)
async function hamtaMeta() {
  const t = await hamtaTrad();
  const pre = TEST ? 'testlage/meta_' : 'meta_';
  const filer = (t.tree || []).filter(x => x.path.startsWith(pre) && x.path.endsWith('.json')).map(x => x.path.slice(TEST ? 9 : 0));
  if (!NYCKEL) await hamtaData('restorder.json').catch(() => null);   // lösenordet prövas mot underlaget, inte mot en statusfil
  const meta = await Promise.all(filer.map(f => hamtaData(f, false).catch(() => null)));
  const per = {}; const datorer = [];
  for (const m of meta.filter(Boolean)) {
    datorer.push(m);
    for (const [f, tid] of Object.entries(m.filer || {})) if (!per[f] || per[f].tid < tid) per[f] = { tid, dator: m.dator };
  }
  datorer.sort((a, b) => (b.tid || '').localeCompare(a.tid || ''));
  return { per, datorer };
}
// Underlag som saknar det sidan behöver räknas som saknat (granskningen 2026-12-24): annars kraschar hela översikten
// på en enda konstig fil och alla rutor försvinner. giltig(d, 'rader') → d om d.rader är en lista, annars null.
function giltig(d, ...nycklar) {
  if (!d || typeof d !== 'object') return null;
  for (const k of nycklar) { const v = d[k]; if (v == null || (k !== 'dagar' && k !== 'per' && typeof v !== 'object')) return null; }
  return d;
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function sedan(iso) {
  if (!iso) return '–';
  const d = new Date(iso), min = Math.round((Date.now() - d) / 60000);
  const kl = d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  if (min < 1) return 'nyss (' + kl + ')';
  if (min < 60) return min + ' min sedan (' + kl + ')';
  if (min < 1440 && d.getDate() === new Date().getDate()) return 'i dag ' + kl;
  return d.toLocaleDateString('sv-SE') + ' ' + kl;
}
function testRad() { if (TEST) document.querySelectorAll('.topp .rubrik small').forEach(e => e.insertAdjacentHTML('beforeend', ' · <b style="color:var(--rod)">TESTLÄGE</b>')); }
function lank(sida) { const [s, h] = sida.split('#'); return s + (TEST ? '?test=1' : '') + (h ? '#' + h : ''); }

// ---------------------------------------------------------------- statistiktjänsten (samma läsnycklar som statistik.html)
const STAT_URL = 'https://sterilsok-stat.pelle-holmstrom.workers.dev';
// Läsnyckeln står inte längre i koden (Pelle 2026-12-19/21): programmet lägger upp den krypterad i nycklar.json, så den fås först
// efter lösenordet. Den sparas i webbläsaren (lasnyckel) så att statistik.html, som inte har lösenordet, kan använda den.
let _lasNyckel = null;
async function lasNyckel() {
  if (_lasNyckel) return _lasNyckel;
  try { const n = await hamtaData('nycklar.json'); _lasNyckel = (n && n.las) || ''; } catch (e) { _lasNyckel = ''; }
  try { if (_lasNyckel) localStorage.setItem('lasnyckel', _lasNyckel); } catch (e) {}
  return _lasNyckel;
}
function dagNyckel(d) { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
async function hamtaEtikettlogg(dagar) {
  const r = await fetch(STAT_URL + '/etikettlogg?dagar=' + dagar, { headers: { 'x-las-key': await lasNyckel() } });
  if (!r.ok) throw new Error('svar ' + r.status);
  return (await r.json()).rader || [];
}
async function hamtaPafyllning(dagar) {
  const r = await fetch(STAT_URL + '/pafyllning?dagar=' + dagar, { headers: { 'x-las-key': await lasNyckel() } });
  if (!r.ok) throw new Error('svar ' + r.status);
  return (await r.json()).dagar || {};
}
async function hamtaSokningar(dagar) {
  const ev = []; let fore = null, forerad = null;
  const nyckel = await lasNyckel();
  for (let varv = 0; varv < 200; varv++) {
    let adr = STAT_URL + '/stats?dagar=' + dagar + '&sida=1';
    if (fore !== null) adr += '&fore=' + fore + '&forerad=' + forerad;
    const r = await fetch(adr, { headers: { 'X-Las-Key': nyckel } });
    if (!r.ok) throw new Error('svar ' + r.status);
    const d = await r.json();
    for (const e of (d.events || [])) ev.push(e);
    if (!d.mer || d.fore == null || d.forerad == null) break;
    fore = d.fore; forerad = d.forerad;
  }
  return rensaSok(ev.filter(e => e[8] !== 2));    // som statistik.html: kamera-öppningar räknas inte, upprepningar en gång
}
function kompakt(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); }
function rensaSok(ev) {
  const enh = e => [e[4], e[5], e[7]].join('|');
  const steg1 = [], senast = new Map();
  [...ev].sort((a, b) => a[0] - b[0]).forEach(e => {
    const q = kompakt(e[1]); if (!q) return;
    const n = enh(e), i = senast.get(n);
    if (i !== undefined) {
      const f = steg1[i], fq = kompakt(f[1]);
      if (e[0] - f[0] <= 30000 && (q.startsWith(fq) || fq.startsWith(q)) && Math.min(q.length, fq.length) >= 2) {
        const behall = (q.length > fq.length || (e[2] && !f[2])) ? e : f;
        const ny = behall.slice(); ny[0] = e[0]; ny[2] = !!(f[2] || e[2]); steg1[i] = ny; return;
      }
    }
    senast.set(n, steg1.length); steg1.push(e.slice());
  });
  const ut = [], sedd = new Map();
  steg1.forEach(e => {
    const n = enh(e) + '#' + kompakt(e[1]), t = sedd.get(n); sedd.set(n, e[0]);
    if (t !== undefined && e[0] - t <= 600000) {
      if (e[2]) { for (let j = ut.length - 1; j >= 0; j--) if (enh(ut[j]) + '#' + kompakt(ut[j][1]) === n) { ut[j][2] = true; break; } }
      return;
    }
    ut.push(e);
  });
  return ut;
}
// ISO-vecka: [år, vecka]
function isoVecka(d) {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dag = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - dag);
  const ar = d.getUTCFullYear(); return [ar, Math.ceil(((d - Date.UTC(ar, 0, 1)) / 864e5 + 1) / 7)];
}
// Mejlfunktionens läge (mejl.html och rutan på info.html; Pelle 2026-12-20): { hamt, vecka, samlat }, var och en { f: 'gron'|'gul'|'rod'|'gra', t }.
// Hämtningen ur Gmail ska gå en gång i timmen vardagar 04.40–18.40 (GitHub hoppar över en del; programmet startar den efter 3 timmar).
// Grön om den senaste lyckade hämtningen är högst 3,5 timmar efter den senaste tiden en körning borde ha gått, gul upp till 6, annars röd.
function mejlVecka(d) { const [y, w] = isoVecka(d); return y + '-V' + String(w).padStart(2, '0'); }
function mejlLage(m, nu = new Date()) {
  const gra = t => ({ f: 'gra', t });
  if (!m) return { hamt: gra('Underlaget är inte uppladdat än'), vecka: gra('Underlaget är inte uppladdat än'), samlat: gra('Inte uppladdat än') };
  const h = m.hamtning || {}, ok = h.senast_ok ? new Date(h.senast_ok) : null;
  let bor = null;                                         // senaste tidpunkten en körning borde ha gått
  for (let i = 0, d = new Date(nu); i < 9 && !bor; i++, d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 23, 59)) {
    const v = d.getDay(), start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 4, 40), slut = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 40);
    if (v > 0 && v < 6 && d >= start) bor = d < slut ? d : slut;
  }
  const efter = ok && bor ? (bor - ok) / 36e5 : Infinity;
  let hamt;
  if (h.fel) hamt = { f: 'rod', t: 'Senaste körningen misslyckades (' + h.fel + ')' + (ok ? ', senast lyckad ' + sedan(h.senast_ok) : '') };
  else if (!ok) hamt = { f: 'rod', t: 'Ingen lyckad hämtning sparad' };
  else if (efter <= 3.5) hamt = { f: 'gron', t: 'Fungerar · senast hämtat ' + sedan(h.senast_ok) };
  else if (efter <= 6) hamt = { f: 'gul', t: 'Ingen hämtning på ' + Math.floor((nu - ok) / 36e5) + ' timmar (GitHub har hoppat över körningar)' };
  else hamt = { f: 'rod', t: 'Ingen hämtning sedan ' + sedan(h.senast_ok) + ' – följesedlarna kommer inte in' };
  const b = m.bev || {}, s = b.senast || {}, vk = mejlVecka(nu);
  let vecka;
  if (!b.aktiv) vecka = gra('Avstängt i programmet');
  else if (s.vecka === vk) {
    const alder = s.tid ? (nu - new Date(s.tid)) / 36e5 : 99;
    if (s.status === 'skickad') vecka = { f: 'gron', t: 'Veckans mejl skickat ' + sedan(s.tid) + (s.antal != null ? ' (' + s.antal + ' försenade)' : '') };
    else if (s.status === 'inget') vecka = { f: 'gron', t: 'Inget försenat i veckan, inget mejl behövdes' };
    else if (s.status === 'misslyckad') vecka = { f: 'rod', t: 'Veckans mejl misslyckades' + (s.fel ? ': ' + s.fel : '') };
    else vecka = alder < 2 ? { f: 'gul', t: 'Veckans mejl skickas just nu' } : { f: 'rod', t: 'Veckans mejl lämnades till GitHub men har inte skickats' };
  } else if (nu.getDay() === 1 && nu.getHours() < 10) vecka = { f: 'gul', t: 'Väntar på veckans utskick (måndag morgon)' };
  else vecka = { f: 'rod', t: 'Veckans mejl har inte skickats' };
  const ordn = ['gra', 'gron', 'gul', 'rod'];         // det sämsta av de två
  return { hamt, vecka, samlat: ordn.indexOf(hamt.f) >= ordn.indexOf(vecka.f) ? hamt : vecka };
}
// Enkelt stapeldiagram i SVG. varden: [[etikett, tal], ...]
// Diagrammet ritas i rutans verkliga bredd (inte uppskalat), så att text och staplar behåller sin storlek på stora skärmar.
// Ritas om när fönstrets bredd ändras. Pelle 2026-12-18: 'lite stort och klumpigt'.
// Diagrammen (staplar, ytdiagram, minidiagram) ligger i diagram.js, som laddas före admin.js (även på statistiksidan).

// En liten karamell efter Promeduc, var namnet än står på sidorna (tabeller, listor, diagram). Pelle 2026-12-16.
(function () {
  const KARAMELL = ' 🍬';
  function strossla(rot) {
    const w = document.createTreeWalker(rot, NodeFilter.SHOW_TEXT, { acceptNode: n =>
      /promeduc/i.test(n.nodeValue) && !n.nodeValue.includes('🍬') && n.parentNode && !/^(SCRIPT|STYLE|TEXTAREA|OPTION|TITLE)$/.test(n.parentNode.nodeName)
        ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const noder = [];
    while (w.nextNode()) noder.push(w.currentNode);
    noder.forEach(n => { n.nodeValue = n.nodeValue.replace(/promeduc(?:\s+(?:medical|surgical|ab|sverige|sweden|scandinavia|nordic))*/gi, m => m + KARAMELL); });
  }
  let vantar = false;
  new MutationObserver(() => { if (!vantar) { vantar = true; requestAnimationFrame(() => { vantar = false; strossla(document.body); }); } })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  document.addEventListener('DOMContentLoaded', () => strossla(document.body));
})();


// ---- Lagersök Info som app (2026-12-25) ----
// Samma service worker som söksidan (sw.js, samma adress så att den inte byts ut): sidorna och underlaget sparas i telefonen
// och visas utan nät, med en rad överst som säger det.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js?v=12').catch(() => {}); });
}
function utanNat(datum) {
  if (document.getElementById('utan-nat')) return;
  const d = new Date(datum), nar = isNaN(d) ? '' : ' (hämtat ' + d.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }) + ')';
  const el = document.createElement('div');
  el.id = 'utan-nat';
  el.textContent = 'Utan nät – visar det som hämtades senast' + nar + '.';
  el.style.cssText = 'position:sticky;top:0;z-index:50;background:#fef3c7;color:#92400e;padding:7px 12px;font-size:13px;text-align:center;border-bottom:1px solid #fcd34d';
  (document.body || document.documentElement).prepend(el);
}
