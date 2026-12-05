// Gemensamt för administratörens webbsidor. Underlaget läggs upp av Lagersök Admin i grenen 'webbdata'.
const TEST = new URLSearchParams(location.search).has('test');
const DATA_BAS = 'https://raw.githubusercontent.com/sterilen/sterilen.github.io/webbdata/' + (TEST ? 'testlage/' : '');
const API_TRAD = 'https://api.github.com/repos/sterilen/sterilen.github.io/git/trees/webbdata?recursive=1';
function hamtaData(fil) {
  return fetch(DATA_BAS + fil + '?t=' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status === 404 ? 'finns inte än' : 'HTTP ' + r.status); return r.json(); });
}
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
