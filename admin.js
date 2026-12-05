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
      <form autocomplete="on"><h2>🔒 Lagersök Admin</h2><p>Skriv lösenordet för webbsidorna.</p>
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
async function hamtaData(fil) {
  const r = await fetch(DATA_BAS + fil + '?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status === 404 ? 'finns inte än' : 'HTTP ' + r.status);
  const j = await r.json();
  if (!(j && j.v === 1 && j.data)) return j;            // okrypterat (gammalt underlag)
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
  if (t) t.insertAdjacentHTML('beforeend', '<button type="button" class="sek" onclick="lasIgen()" title="Glöm lösenordet i den här webbläsaren">🔒 Lås</button>');
});
// Senaste uppladdningen per fil (ur meta-filerna, en per dator)
async function hamtaMeta() {
  const t = await fetch(API_TRAD, { headers: { Accept: 'application/vnd.github+json' } }).then(r => r.ok ? r.json() : { tree: [] });
  const pre = TEST ? 'testlage/meta_' : 'meta_';
  const filer = (t.tree || []).filter(x => x.path.startsWith(pre) && x.path.endsWith('.json')).map(x => x.path.slice(TEST ? 9 : 0));
  const meta = await Promise.all(filer.map(f => hamtaData(f).catch(() => null)));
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
function lank(sida) { return sida + (TEST ? '?test=1' : ''); }
