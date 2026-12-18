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
      <form autocomplete="on"><h2>🔒 Lagersök Info</h2><p>Skriv lösenordet för webbsidorna.</p>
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
  const j = await r.json();
  if (!(j && j.v === 1 && j.data)) return j;            // okrypterat (gammalt underlag)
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
const STAT_NYCKEL = 'Dce0nlyz!Dce0nlyz!';
const LAS_NYCKEL = 'fKF5Dibk8LXQbBvP';
function dagNyckel(d) { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
async function hamtaEtikettlogg(dagar) {
  const r = await fetch(STAT_URL + '/etikettlogg?dagar=' + dagar, { headers: { 'x-las-key': LAS_NYCKEL } });
  if (!r.ok) throw new Error('svar ' + r.status);
  return (await r.json()).rader || [];
}
async function hamtaPafyllning(dagar) {
  const r = await fetch(STAT_URL + '/pafyllning?dagar=' + dagar, { headers: { 'x-las-key': LAS_NYCKEL } });
  if (!r.ok) throw new Error('svar ' + r.status);
  return (await r.json()).dagar || {};
}
async function hamtaSokningar(dagar) {
  const ev = []; let fore = null, forerad = null;
  for (let varv = 0; varv < 200; varv++) {
    let adr = STAT_URL + '/stats?dagar=' + dagar + '&sida=1';
    if (fore !== null) adr += '&fore=' + fore + '&forerad=' + forerad;
    const r = await fetch(adr, { headers: { 'X-Admin-Key': STAT_NYCKEL } });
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
// Enkelt stapeldiagram i SVG. varden: [[etikett, tal], ...]
// Diagrammet ritas i rutans verkliga bredd (inte uppskalat), så att text och staplar behåller sin storlek på stora skärmar.
// Ritas om när fönstrets bredd ändras. Pelle 2026-12-18: 'lite stort och klumpigt'.
const _staplarRitade = new Set();
let _staplarVantar = null;
window.addEventListener('resize', () => {
  clearTimeout(_staplarVantar);
  _staplarVantar = setTimeout(() => _staplarRitade.forEach(el => {
    if (!el.isConnected) { _staplarRitade.delete(el); return; }
    if (el._staplar && Math.abs((el.clientWidth || 0) - el._staplar.bredd) > 20) staplar(el, ...el._staplar.arg);
  }), 200);
});
function staplar(el, varden, farg, enhet, ljusSista = true) {
  const bredd = el.clientWidth || 520;
  el._staplar = { arg: [varden, farg, enhet, ljusSista], bredd };
  _staplarRitade.add(el);
  const W = Math.max(300, Math.min(bredd, 1400)), H = 140, n = varden.length, mx = Math.max(1, ...varden.map(x => x[1]));
  const steg = Math.pow(10, Math.floor(Math.log10(mx))), topp = Math.ceil(mx / steg) * steg;
  const v = Math.max(22, 10 + 6.5 * String(Math.round(topp)).length), b = (W - v - 10) / n;   // plats för axelns siffror
  let s = `<svg viewBox="0 0 ${W} ${H + 24}" width="${W}" height="${H + 24}" role="img" style="display:block;max-width:100%">`;
  for (let i = 0; i <= 2; i++) { const y = 6 + (H - 6) * i / 2; s += `<line x1="${v}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--kant)"/><text x="${v - 4}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--dim)">${Math.round(topp * (1 - i / 2))}</text>`; }
  varden.forEach(([et, tal], i) => {
    const w = Math.min(b * .64, 22), x = v + i * b + (b - w) / 2, h = (H - 6) * tal / topp;
    s += `<rect class="stapel" x="${x}" y="${H - h}" width="${w}" height="${h}" rx="3" fill="${farg}" opacity="${ljusSista && i === n - 1 ? .55 : 1}"><title>${esc(et)}: ${tal} ${esc(enhet || '')}</title></rect>`;
    if ((n - 1 - i) % Math.max(1, Math.ceil(36 / b)) === 0) s += `<text x="${x + w / 2}" y="${H + 15}" text-anchor="middle" font-size="11" fill="var(--dim)">${esc(et)}</text>`;
  });
  el.innerHTML = s + '</svg>';
  if (typeof exportRegistrera === 'function') exportRegistrera(el, varden, ['', enhet || 'Antal']);
}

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
