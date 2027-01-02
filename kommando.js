// Kommandokön (Pelle 2027-01-02): webben lägger kommandon i statistiktjänsten, programmet kör dem och svarar med ett kvitto.
// Nyckeln är bildtjänstens adminnyckel (samma som i programmet, datorer.html och quiz.html), sparad i webbläsaren som 'quizAdminNyckel'.
// Kräver admin.js (STAT_URL, TEST).
const BILD_ADMIN = 'https://lagersok-bilder.pelle-holmstrom.workers.dev';

function adminNyckel(fraga) {
  let k = ''; try { k = localStorage.getItem('quizAdminNyckel') || ''; } catch (e) {}
  if (!k && fraga) {
    k = (prompt('Bildtjänstens adminnyckel (samma som i programmet):') || '').trim();
    if (k) try { localStorage.setItem('quizAdminNyckel', k); } catch (e) {}
  }
  return k;
}
function glomNyckel() { try { localStorage.removeItem('quizAdminNyckel'); } catch (e) {} }

async function adminAnrop(bas, sokv, metod, data, rå) {
  const k = adminNyckel(true);
  if (!k) throw new Error('ingen nyckel');
  const url = bas + sokv + (bas === STAT_URL && TEST ? (sokv.includes('?') ? '&' : '?') + 'test=1' : '');
  const r = await fetch(url, { method: metod || 'GET', headers: Object.assign({ 'X-Admin-Key': k }, data ? { 'Content-Type': 'application/json' } : {}),
                              body: data ? JSON.stringify(data) : undefined, cache: 'no-store' });
  if (r.status === 401) { glomNyckel(); throw new Error('nyckeln godtogs inte, skriv in den igen'); }
  if (!r.ok) throw new Error('svar ' + r.status);
  return rå ? r.blob() : r.json();
}

// Skickar ett kommando och följer kvittot: cb({status: 'ny'|'pagar'|'klar'|'fel', svar, av}) tills det är klart (högst 50 min).
async function skickaKommando(kommando, cb, dator) {
  const d = await adminAnrop(STAT_URL, '/admin/kommando', 'POST', { kommando, dator: dator || 'huvuddator' });
  cb({ status: 'ny', svar: 'Väntar på att programmet hämtar kommandot (inom en minut)…', id: d.id });
  foljKvitto(d.id, cb);
  return d.id;
}
const _folj = new Map();
function foljKvitto(id, cb) {
  if (_folj.has(id)) return;                 // följs redan (t.ex. av knappen som skickade det)
  _folj.set(id, { cb, start: Date.now() });
  if (_folj.size === 1) setTimeout(_foljVarv, 4000);
}
async function _foljVarv() {
  if (!_folj.size) return;
  try {
    const d = await adminAnrop(STAT_URL, '/admin/kommando', 'GET');
    const per = new Map((d.kommandon || []).map(k => [k.id, k]));
    for (const [id, f] of [..._folj]) {
      const k = per.get(id);
      if (k && k.status !== 'ny') f.cb({ status: k.status, svar: k.svar || '', av: k.av || '', id });
      if ((k && (k.status === 'klar' || k.status === 'fel')) || Date.now() - f.start > 50 * 60000) _folj.delete(id);
    }
  } catch (e) {}
  if (_folj.size) setTimeout(_foljVarv, 5000);
}
const KOMMANDO_IKON = { ny: '⏳', pagar: '⚙️', klar: '✓', fel: '✗' };
