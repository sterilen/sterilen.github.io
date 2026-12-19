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
    if (el._staplar && Math.abs((el.clientWidth || 0) - el._staplar.bredd) > 20) (el._staplar.fn || staplar)(el, ...el._staplar.arg);
  }), 200);
});
// Stapeldiagram (SVG). Putsat 2026-12-19: runda steg på axeln, rundade stapeltoppar med svag tonad fyllning, streckad snittlinje,
// högsta värdet utskrivet, en rad med snitt och högsta överst och en egen ruta med värdet när man pekar eller trycker (fungerar på telefon).
let _dgNr = 0;
function _dgSteg(mx) {                                  // runda steg (1, 2, 2,5, 5 × 10^n), ungefär fyra intervall
  const ra = Math.max(mx, 1) / 4, pot = Math.pow(10, Math.floor(Math.log10(ra)));
  const st = [1, 2, 2.5, 5, 10].map(f => f * pot).find(x => x >= ra);
  return { steg: st, topp: st * Math.ceil(Math.max(mx, 1) / st) };
}
function _dgTal(x) { return (Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString('sv-SE'); }
function staplar(el, varden, farg, enhet, ljusSista = true, val = {}) {
  const bredd = el.clientWidth || 520;
  el._staplar = { arg: [varden, farg, enhet, ljusSista, val], bredd, fn: staplar };
  _staplarRitade.add(el);
  const id = 'dg' + (++_dgNr);
  const W = Math.max(280, Math.min(bredd, 1400)), H = 150, n = varden.length || 1;
  const tal = varden.map(x => +x[1] || 0), mx = Math.max(0, ...tal);
  const { steg, topp } = _dgSteg(mx);
  const v = Math.max(26, 12 + 6.5 * _dgTal(topp).length), TOP = 14, b = (W - v - 6) / n;
  const yv = t => TOP + (H - TOP) * (1 - t / topp);
  const hela = ljusSista && tal.length > 1 ? tal.slice(0, -1) : tal;             // pågående dag/vecka räknas inte in i snittet
  const snitt = hela.length ? hela.reduce((a, x) => a + x, 0) / hela.length : 0;
  const imx = tal.indexOf(mx);
  let s = `<svg viewBox="0 0 ${W} ${H + 24}" width="${W}" height="${H + 24}" role="img" class="dg" style="display:block;max-width:100%;overflow:visible">` +
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${farg}"/><stop offset="1" stop-color="${farg}" stop-opacity=".72"/></linearGradient></defs>`;
  for (let y = 0; y <= topp + 1e-9; y += steg) {
    const yy = yv(y);
    s += `<line x1="${v}" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--kant)" ${y ? 'stroke-dasharray="3 4"' : ''}/>` +
         `<text x="${v - 6}" y="${yy + 4}" text-anchor="end" font-size="11" fill="var(--dim)">${_dgTal(y)}</text>`;
  }
  const varannan = Math.max(1, Math.ceil(34 / b));
  varden.forEach(([et, t0], i) => {
    const t = +t0 || 0, w = Math.max(2, Math.min(b * .66, 26)), x = v + i * b + (b - w) / 2, y = yv(t), h = H - y, r = Math.min(4, w / 2, h);
    const d = h > 0 ? `M${x},${H}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${H}Z` : '';
    if (d) s += `<path class="stapel" data-i="${i}" d="${d}" fill="url(#${id})" opacity="${ljusSista && i === n - 1 ? .5 : 1}" style="animation-delay:${Math.min(i * 12, 400)}ms"/>`;
    if (i === imx && t > 0 && b >= 14) s += `<text x="${x + w / 2}" y="${y - 4}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${_dgTal(t)}</text>`;
    if ((n - 1 - i) % varannan === 0) s += `<text x="${x + w / 2}" y="${H + 16}" text-anchor="middle" font-size="11" fill="var(--dim)">${esc(et)}</text>`;
  });
  let medel = null;
  if (val.medel && tal.length > val.medel) {                    // glidande medel över val.medel staplar (pågående stapel räknas inte)
    medel = tal.map((_, i) => { if (i < val.medel - 1 || (ljusSista && i === tal.length - 1)) return null;
      const d = tal.slice(i - val.medel + 1, i + 1); return d.reduce((a, x) => a + x, 0) / d.length; });
    const pk = medel.map((m, i) => m == null ? null : [v + i * b + b / 2, yv(m)]).filter(Boolean);
    if (pk.length > 1) s += `<path d="${_dgMjuk(pk)}" fill="none" stroke="var(--varn)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="dg-linje"/>`;
  } else if (snitt > 0 && hela.length > 2) {
    const ys = yv(snitt);
    s += `<line x1="${v}" x2="${W}" y1="${ys}" y2="${ys}" stroke="var(--text)" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="6 4"/>`;
  }
  s += `<rect class="dg-yta" x="${v}" y="0" width="${W - v}" height="${H}" fill="transparent"/></svg>`;
  const sista = varden.length ? varden[varden.length - 1] : null;
  const rad = varden.length ? `<div class="dg-rad">` +
    (medel ? `<span><i class="dg-medel"></i>medel ${val.medel} ${esc(val.medelNamn || 'dagar')} <b>${_dgTal(medel.filter(x => x != null).pop() || 0)}</b></span>` : '') +
    (snitt > 0 && hela.length > 2 ? `<span>${medel ? '' : '<i class="dg-snitt"></i>'}snitt <b>${_dgTal(snitt)}</b></span>` : '') +
    (mx > 0 ? `<span>högst <b>${_dgTal(mx)}</b> <small>${esc(varden[imx][0])}</small></span>` : '') +
    (sista && ljusSista ? `<span>pågår <b>${_dgTal(+sista[1] || 0)}</b> <small>${esc(sista[0])}</small></span>` : '') + `</div>` : '';
  el.innerHTML = rad + `<div class="dg-ram">${s}<div class="dg-tips" hidden></div></div>`;
  const svg = el.querySelector('svg'), tips = el.querySelector('.dg-tips'), ram = el.querySelector('.dg-ram');
  let aktiv = null;
  const visa = ev => {
    const rr = svg.getBoundingClientRect(), sk = W / rr.width, x = (ev.clientX - rr.left) * sk;
    const i = Math.floor((x - v) / b);
    if (i < 0 || i >= varden.length) { gom(); return; }
    if (aktiv) aktiv.classList.remove('dg-vald');
    aktiv = svg.querySelector(`path.stapel[data-i="${i}"]`); if (aktiv) aktiv.classList.add('dg-vald');
    tips.innerHTML = `<small>${esc(varden[i][0])}</small><b>${_dgTal(+varden[i][1] || 0)}</b> ${esc(enhet || '')}` +
      (medel && medel[i] != null ? `<small>medel ${_dgTal(medel[i])}</small>` : '');
    tips.hidden = false;
    const cx = (v + i * b + b / 2) / sk, rw = ram.clientWidth, tw = tips.offsetWidth;
    tips.style.left = Math.max(0, Math.min(rw - tw, cx - tw / 2)) + 'px';
    tips.style.top = Math.max(0, yv(+varden[i][1] || 0) / sk - tips.offsetHeight - 8) + 'px';
  };
  const gom = () => { tips.hidden = true; if (aktiv) aktiv.classList.remove('dg-vald'); aktiv = null; };
  svg.addEventListener('pointermove', visa);
  svg.addEventListener('pointerdown', visa);
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') gom(); });
  if (typeof exportRegistrera === 'function') exportRegistrera(el, varden, ['', enhet || 'Antal']);
}

// Mjuk kurva genom punkter (monoton, så att den aldrig slår över eller under punkterna).
function _dgMjuk(p) {
  if (p.length < 3) return 'M' + p.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L');
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], c = m[i + 1] / d[i], h = a * a + c * c; if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * c * d[i]; } }
  let s = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) { const dx = (p[i + 1][0] - p[i][0]) / 3;
    s += `C${(p[i][0] + dx).toFixed(1)},${(p[i][1] + m[i] * dx).toFixed(1)} ${(p[i + 1][0] - dx).toFixed(1)},${(p[i + 1][1] - m[i + 1] * dx).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`; }
  return s;
}

// Ytdiagram: mjuk linje med tonad yta och punkter, för månader och andra tidsserier med få punkter. Samma rad överst och samma
// värderuta som staplar (en lodrät linje visar var man pekar). Sista punkten ljusare om perioden pågår.
function ytdiagram(el, varden, farg, enhet, ljusSista = true) {
  const bredd = el.clientWidth || 520;
  el._staplar = { arg: [varden, farg, enhet, ljusSista], bredd, fn: ytdiagram };
  _staplarRitade.add(el);
  const id = 'dg' + (++_dgNr), W = Math.max(280, Math.min(bredd, 1400)), H = 150, n = varden.length;
  if (!n) { el.innerHTML = ''; return; }
  const tal = varden.map(x => +x[1] || 0), mx = Math.max(0, ...tal), { steg, topp } = _dgSteg(mx);
  const v = Math.max(26, 12 + 6.5 * _dgTal(topp).length), TOP = 16, kant = 14, b = n > 1 ? (W - v - 2 * kant) / (n - 1) : 0;
  const xv = i => v + kant + i * b, yv = t => TOP + (H - TOP) * (1 - t / topp);
  const hela = ljusSista && n > 1 ? tal.slice(0, -1) : tal, snitt = hela.length ? hela.reduce((a, x) => a + x, 0) / hela.length : 0, imx = tal.indexOf(mx);
  const pk = tal.map((t, i) => [xv(i), yv(t)]), linje = _dgMjuk(pk);
  let s = `<svg viewBox="0 0 ${W} ${H + 24}" width="${W}" height="${H + 24}" role="img" class="dg" style="display:block;max-width:100%;overflow:visible">` +
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${farg}" stop-opacity=".26"/><stop offset="1" stop-color="${farg}" stop-opacity=".02"/></linearGradient></defs>`;
  for (let y = 0; y <= topp + 1e-9; y += steg) { const yy = yv(y);
    s += `<line x1="${v}" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--kant)" ${y ? 'stroke-dasharray="3 4"' : ''}/><text x="${v - 6}" y="${yy + 4}" text-anchor="end" font-size="11" fill="var(--dim)">${_dgTal(y)}</text>`; }
  s += `<line class="dg-lod" x1="0" x2="0" y1="${TOP - 6}" y2="${H}" stroke="var(--dim)" stroke-dasharray="3 3" visibility="hidden"/>`;
  s += `<path class="dg-yta-fyll" d="${linje}L${xv(n - 1).toFixed(1)},${H}L${xv(0).toFixed(1)},${H}Z" fill="url(#${id})"/>`;
  s += `<path class="dg-linje" d="${linje}" fill="none" stroke="${farg}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const varannan = Math.max(1, Math.ceil(34 / Math.max(b, 1)));
  pk.forEach(([x, y], i) => {
    s += `<circle class="dg-punkt" data-i="${i}" cx="${x}" cy="${y}" r="4" fill="${farg}" stroke="var(--kort)" stroke-width="2" opacity="${ljusSista && i === n - 1 ? .5 : 1}"/>`;
    if (i === imx && tal[i] > 0) s += `<text x="${x}" y="${y - 9}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${_dgTal(tal[i])}</text>`;
    if ((n - 1 - i) % varannan === 0) s += `<text x="${x}" y="${H + 16}" text-anchor="middle" font-size="11" fill="var(--dim)">${esc(varden[i][0])}</text>`;
  });
  s += `</svg>`;
  const sista = varden[n - 1];
  el.innerHTML = `<div class="dg-rad">` + (snitt > 0 && hela.length > 1 ? `<span>snitt <b>${_dgTal(snitt)}</b></span>` : '') +
    (mx > 0 ? `<span>högst <b>${_dgTal(mx)}</b> <small>${esc(varden[imx][0])}</small></span>` : '') +
    (ljusSista ? `<span>pågår <b>${_dgTal(+sista[1] || 0)}</b> <small>${esc(sista[0])}</small></span>` : '') + `</div>` +
    `<div class="dg-ram">${s}<div class="dg-tips" hidden></div></div>`;
  const svg = el.querySelector('svg'), tips = el.querySelector('.dg-tips'), ram = el.querySelector('.dg-ram'), lod = svg.querySelector('.dg-lod');
  const gom = () => { tips.hidden = true; lod.setAttribute('visibility', 'hidden'); svg.querySelectorAll('.dg-punkt.dg-vald').forEach(c => c.classList.remove('dg-vald')); };
  const visa = ev => {
    const rr = svg.getBoundingClientRect(), sk = W / rr.width, x = (ev.clientX - rr.left) * sk;
    const i = n > 1 ? Math.round((x - v - kant) / b) : 0;
    if (i < 0 || i >= n) { gom(); return; }
    svg.querySelectorAll('.dg-punkt.dg-vald').forEach(c => c.classList.remove('dg-vald'));
    const c = svg.querySelector(`.dg-punkt[data-i="${i}"]`); if (c) c.classList.add('dg-vald');
    lod.setAttribute('x1', xv(i)); lod.setAttribute('x2', xv(i)); lod.setAttribute('visibility', 'visible');
    tips.innerHTML = `<small>${esc(varden[i][0])}</small><b>${_dgTal(tal[i])}</b> ${esc(enhet || '')}`;
    tips.hidden = false;
    const cx = xv(i) / sk, rw = ram.clientWidth, tw = tips.offsetWidth;
    tips.style.left = Math.max(0, Math.min(rw - tw, cx - tw / 2)) + 'px';
    tips.style.top = Math.max(0, yv(tal[i]) / sk - tips.offsetHeight - 12) + 'px';
  };
  svg.addEventListener('pointermove', visa); svg.addEventListener('pointerdown', visa);
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') gom(); });
  if (typeof exportRegistrera === 'function') exportRegistrera(el, varden, ['', enhet || 'Antal']);
}

// Minidiagram (linje med tonad yta) för rutorna på info-sidan: trenden i en blick. Sista punkten markeras.
function minidiagram(el, tal, farg, titel) {
  if (!el || !tal || tal.length < 2) return;
  const W = 120, H = 30, mx = Math.max(1, ...tal), mn = Math.min(0, ...tal), id = 'md' + (++_dgNr);
  const px = i => 2 + (W - 4) * i / (tal.length - 1), py = t => 3 + (H - 6) * (1 - (t - mn) / (mx - mn || 1));
  const linje = tal.map((t, i) => (i ? 'L' : 'M') + px(i).toFixed(1) + ',' + py(t).toFixed(1)).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="36" preserveAspectRatio="none" class="md" role="img" aria-label="${esc(titel || '')}">` +
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${farg}" stop-opacity=".28"/><stop offset="1" stop-color="${farg}" stop-opacity="0"/></linearGradient></defs>` +
    `<path d="${linje}L${px(tal.length - 1)},${H}L${px(0)},${H}Z" fill="url(#${id})"/>` +
    `<path d="${linje}" fill="none" stroke="${farg}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` +
    (titel ? `<title>${esc(titel)}</title>` : '') + `</svg>`;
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
