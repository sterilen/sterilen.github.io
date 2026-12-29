// sok.js – söksidans databas och sökning (flyttat ur index.html 2026-12-19).
let lagerData = [];
// Artiklar med exakt samma namn (t.ex. samma kateter i två längder): räknas en gång när databasen lästs in
let namnRakning = null, namnRakningFor = null;
function sammaNamnAntal(a) {
    if (namnRakningFor !== lagerData) {
        namnRakning = new Map(); namnRakningFor = lagerData;
        lagerData.forEach(x => {
            if (/^\d+:\d+$/.test(x.plats) || !x.namn) return;
            const k = sokNorm(x.namn).replace(/\s+/g, ' ').trim();
            namnRakning.set(k, (namnRakning.get(k) || 0) + 1);
        });
    }
    return Math.max(0, (namnRakning.get(sokNorm(a.namn || '').replace(/\s+/g, ' ').trim()) || 1) - 1);
}
let aktivSort = 'plats';
const aktivaTyper = { forbruk: true, galler: true };
let fallande = false;


const TEMA_FARGER = { mork: '#0b1120', ljus: '#f5f8f8', bla: '#edf5ff', gron: '#eef7f1', sand: '#f7f0e3' };
const temaMeny = document.getElementById('temaMeny');
const temaKnapp = document.getElementById('temaKnapp');
const temaAlternativ = document.getElementById('temaAlternativ');
const temaVal = Array.from(document.querySelectorAll('[data-tema-val]'));

function uppdateraTemaVal() {
    const valt = document.documentElement.getAttribute('data-tema') || 'ljus';
    temaVal.forEach(knapp => {
        const aktivt = knapp.dataset.temaVal === valt;
        knapp.setAttribute('aria-checked', String(aktivt));
        knapp.tabIndex = temaMeny.classList.contains('oppet') ? 0 : -1;
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', TEMA_FARGER[valt] || TEMA_FARGER.ljus);
    document.documentElement.style.colorScheme = valt === 'mork' ? 'dark' : 'light';
}
function valjTema(tema) {
    if (!Object.prototype.hasOwnProperty.call(TEMA_FARGER, tema)) return;
    document.documentElement.setAttribute('data-tema', tema);
    try { localStorage.setItem('tema', tema); } catch (e) {}
    uppdateraTemaVal();
    stangTemaMeny(true);
}
function oppnaTemaMeny() {
    temaMeny.classList.add('oppet');
    temaKnapp.setAttribute('aria-expanded', 'true');
    temaAlternativ.setAttribute('aria-hidden', 'false');
    uppdateraTemaVal();
    const valt = temaVal.find(knapp => knapp.getAttribute('aria-checked') === 'true') || temaVal[0];
    if (valt) valt.focus();
}
function stangTemaMeny(fokusTillKnapp) {
    if (!temaMeny.classList.contains('oppet')) return;
    temaMeny.classList.remove('oppet');
    temaKnapp.setAttribute('aria-expanded', 'false');
    temaAlternativ.setAttribute('aria-hidden', 'true');
    uppdateraTemaVal();
    if (fokusTillKnapp) temaKnapp.focus();
}
function vaxlaTema() {
    if (temaMeny.classList.contains('oppet')) stangTemaMeny(false);
    else oppnaTemaMeny();
}
temaKnapp.addEventListener('click', vaxlaTema);
temaVal.forEach(knapp => knapp.addEventListener('click', () => valjTema(knapp.dataset.temaVal)));
document.addEventListener('pointerdown', event => {
    if (temaMeny.classList.contains('oppet') && !temaMeny.contains(event.target)) stangTemaMeny(false);
});
document.addEventListener('focusin', event => {
    if (temaMeny.classList.contains('oppet') && !temaMeny.contains(event.target)) stangTemaMeny(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && temaMeny.classList.contains('oppet')) {
        event.preventDefault();
        stangTemaMeny(true);
    }
});
temaAlternativ.addEventListener('keydown', event => {
    const index = temaVal.indexOf(document.activeElement);
    let target = null;
    if (event.key === 'Escape') { event.preventDefault(); stangTemaMeny(true); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') target = temaVal[(index + 1 + temaVal.length) % temaVal.length];
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') target = temaVal[(index - 1 + temaVal.length) % temaVal.length];
    if (event.key === 'Home') target = temaVal[0];
    if (event.key === 'End') target = temaVal[temaVal.length - 1];
    if (target) { event.preventDefault(); target.focus(); }
});
uppdateraTemaVal();

function ärGaller(p) { return /^\d+:\d+$/.test(p); }

function valjSort(v) {
    aktivSort = v;
    document.querySelectorAll('[data-sort]').forEach(b => b.classList.toggle('aktiv', b.dataset.sort === v));
    sökLager();
}
function valjFilter(v) {
    const annan = v === 'forbruk' ? 'galler' : 'forbruk';
    aktivaTyper[v] = !aktivaTyper[v];
    if (!aktivaTyper[v] && !aktivaTyper[annan]) aktivaTyper[annan] = true; // minst en typ måste vara vald
    document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('aktiv', aktivaTyper[b.dataset.filter]));
    sökLager();
}

window.addEventListener('DOMContentLoaded', () => {
    try {
        if (typeof window.LAGER_CSV !== 'string' || !window.LAGER_CSV.trim()) throw new Error("Hittade inte data.js - ligger den i samma mapp som index.html?");
        const rawText = window.LAGER_CSV.trim();
        lagerData = hanteraCSV(rawText);
        sokForberedIBakgrunden();
        setTimeout(() => { try { kamHamtaLart(); } catch (e) {} }, 4000);   // kamerans inlärda felläsningar (litet svar, sparas i sex timmar)
        if (window.LAGER_UPPDATERAD) document.getElementById('dbdatum').innerText = ' · Databas ' + window.LAGER_UPPDATERAD;
        try {
            const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(window.LAGER_UPPDATERAD || '');
            if (m) {
                const dagar = Math.floor((Date.now() - new Date(+m[1], +m[2] - 1, +m[3]).getTime()) / 86400000);
                if (dagar > 7) {
                    const b = document.createElement('div');
                    b.setAttribute('role', 'alert');
                    b.style.cssText = 'background:#fef2f2;color:#b91c1c;border-bottom:2px solid #fca5a5;padding:10px 14px;text-align:center;font:600 14px/1.4 system-ui,sans-serif;';
                    b.textContent = 'Databasen är ' + dagar + ' dagar gammal – plats och bulkplats kan vara fel. Kontrollera i Clockwork och meddela administratören.';
                    document.body.insertBefore(b, document.body.firstChild);
                }
            }
        } catch (e) {}
        const antalGaller = lagerData.filter(i => ärGaller(i.plats)).length;
        const tal = n => n.toLocaleString('sv-SE');
        document.getElementById('antalArtiklar').innerHTML =
            `<div class="antal-rubrik">Artiklar i databasen</div><div class="antal-rad">` +
            `<div class="antal-kort forbruk"><div class="antal-tal">${tal(lagerData.length - antalGaller)}</div><div class="antal-namn">Fabrikssterilt</div></div>` +
            `<div class="antal-kort galler"><div class="antal-tal">${tal(antalGaller)}</div><div class="antal-namn">Instrumentgaller</div></div></div>`;
    } catch (err) {
        console.error(err);
        document.getElementById('antalArtiklar').innerText = "Kunde inte ladda databasen.";
        document.getElementById('resultatOmråde').innerHTML = "<div class='error'>Fel vid inläsning av data: " + err.message + "</div>";
    }
});

function hanteraCSV(text) {
    const rader = text.split('\n');
    if (rader.length <= 1) return [];
    let resultat = [];

    for (let i = 1; i < rader.length; i++) {
        const rad = rader[i].trim();
        if (!rad) continue;

        const värden = rad.split(';');
        const hämtaCell = (index) => {
            if (!värden || värden[index] === undefined || värden[index] === null) return '';
            return String(värden[index]).trim();
        };

        resultat.push({
            artnr: hämtaCell(0) || '-',
            lev_artnr: hämtaCell(1) || '-',
            namn: hämtaCell(2) || 'Namn saknas',
            plats: hämtaCell(3) || '-',
            bulk: hämtaCell(4),
            bild: hämtaCell(5) || '',
            alt: hämtaCell(6),         // alternativa nummer (t.ex. numret på lådan), åtskilda med |
            fp: hämtaCell(7)           // antal per förpackning ur Clockworks skåplistor (Pelle 2026-12-25)
        });
    }
    return resultat;
}

function esc(t) {
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function ärRiktigPlats(p) {
    return /^[A-Z]-\d{2}-\d{2}-\d{2}$/.test(p);
}

function toggleClearButton() {
    const searchInput = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearBtn');
    clearBtn.style.display = searchInput.value.length > 0 ? 'flex' : 'none';

    if (searchInput.value.length === 0) {
        document.getElementById('resultatOmråde').innerHTML = '';
    }
}

function clearSearch() {
    const searchInput = document.getElementById('searchInput');
    searchInput.value = '';
    toggleClearButton();
    document.getElementById('resultatOmråde').innerHTML = '';
    searchInput.focus();
}

// ---------- Förlåtande sökning ----------
// 1) Först en vanlig sökning där å/ä/ö = a/a/o, versaler spelar ingen roll och bindestreck/mellanslag/punkter
//    i artikelnummer ignoreras (104-503 hittar 104503).
// 2) Om inget hittas provas ord som är felstavade (en bokstav fel, saknas, extra eller ombytt).
//    Ord med siffror i (artikelnummer) läses aldrig "ungefär", för ett fel nummer kan ge fel produkt.
function sokNorm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function sokKompakt(t) { return sokNorm(t).replace(/[^a-z0-9]/g, ''); }
// Första sökningen behöver annars förbereda alla artiklar (normaliserade namn, nummer och ljudlika former), ca 0,4 s på en telefon.
// Görs i stället i små bitar när appen inte har annat för sig, så att första sökningen (ofta från kameran) går direkt.
let sokForberedKlar = false;
function sokForberedIBakgrunden() {
    let i = 0;
    const vila = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 8 }), 30));
    const bit = (dl) => {
        const data = lagerData;
        while (i < data.length && (dl.timeRemaining() > 2 || dl.didTimeout)) {
            const slut = Math.min(data.length, i + 50);
            for (; i < slut; i++) sokForbered(data[i]);
        }
        if (i < data.length) vila(bit, { timeout: 1500 });
        else sokForberedKlar = true;
    };
    vila(bit, { timeout: 1500 });
}
function sokForbered(item) {
    if (item._n !== undefined) return;
    const altText = (item.alt || '').split('|').join(' ');
    item._r = (item.artnr + ' ' + item.lev_artnr + ' ' + item.namn + ' ' + altText).toLowerCase();
    item._n = sokNorm(item.artnr + ' ' + item.lev_artnr + ' ' + item.namn + ' ' + altText);
    item._k = [sokKompakt(item.artnr), sokKompakt(item.lev_artnr)].concat((item.alt || '').split('|').filter(Boolean).map(sokKompakt));
    item._t = item._n.split(/[^a-z0-9]+/).filter(Boolean);
    item._tf = item._t.map(sokFon);                 // ljudlika former (c=k, w=v, ph=f ...)
    item._tr = item._tf.map(sokRot);                // utan böjningsändelse
    item._ts = item._tf.map(sokSkelett);            // bara konsonanter
    item._fk = sokFon(sokKompakt(item.namn));       // hela namnet utan mellanrum, för ihopskrivna sökord
    item._pd = [sokPlatsDelar(item.plats), sokPlatsDelar(item.bulk)];   // platsen delad i delar, för sökning på hylla
}
// Skriver om ord så att sådant som låter lika blir lika: katheter/cateter -> kateter, compress -> kompress,
// dubbla bokstäver blir en, y=i, w=v, ph=f, ch/sh/tj = sj
function sokFon(w) {
    return w.replace(/ph/g, 'f').replace(/w/g, 'v').replace(/ck/g, 'k')
        .replace(/sch|sh|ch|tj|kj/g, 'sj').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k')
        .replace(/q/g, 'k').replace(/z/g, 's').replace(/x/g, 'ks').replace(/y/g, 'i')
        .replace(/th/g, 't').replace(/[hgdl]j/g, 'j').replace(/(.)\1+/g, '$1');
}
// Tar bort vanlig böjningsändelse (sprutor, sprytor, spruta -> sprut/sprit)
function sokRot(w) {
    for (const suf of ['arna', 'erna', 'orna', 'ande', 'ade', 'ar', 'er', 'or', 'en', 'et', 'na', 'a', 'e', 'n', 's']) {
        if (w.length - suf.length >= 4 && w.endsWith(suf)) return w.slice(0, -suf.length);
    }
    return w;
}
// Antal "fel" mellan två ord (ombytta grannbokstäver räknas som ett), avbryter när det blir över max
function sokAvstand(a, b, max) {
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    let prev2 = null, prev = Array.from({ length: lb + 1 }, (_, j) => j);
    for (let i = 1; i <= la; i++) {
        const cur = [i];
        let minRad = i;
        for (let j = 1; j <= lb; j++) {
            let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
            cur[j] = v; if (v < minRad) minRad = v;
        }
        if (minRad > max) return max + 1;
        prev2 = prev; prev = cur;
    }
    return prev[lb];
}
// Böjd form (handskar -> handske, sprutor -> spruta): provar att ta bort vanliga ändelser och väljer den
// längsta stammen som faktiskt finns i någon artikel.
function sokStam(w) {
    let basta = null;
    for (const suf of ['arna', 'erna', 'orna', 'ande', 'ade', 'ar', 'er', 'or', 'en', 'et', 'na', 'a', 'e', 'n', 's']) {
        if (!w.endsWith(suf) || w.length - suf.length < 4) continue;
        const stam = w.slice(0, -suf.length);
        if ((!basta || stam.length > basta.length) && lagerData.some(i => i._n.includes(stam))) basta = stam;
    }
    return basta;
}
function sokKompaktTraff(item, ord) {
    const cw = sokKompakt(ord);
    return cw.length >= 3 && (item._k[0].includes(cw) || item._k[1].includes(cw));
}
// Steg 1: som förut (exakt text), plus att bindestreck/mellanslag i nummer ignoreras
function sokOrdExakt(item, ord) { return item._r.includes(ord.toLowerCase()) || sokKompaktTraff(item, ord); }
// Steg 2: å/ä/ö räknas som a/a/o
function sokOrdTraff(item, ord) { return item._n.includes(sokNorm(ord)) || sokKompaktTraff(item, ord); }
// Hur många fel tillåts i ett ord. Nivå 2 är den mer toleranta som bara används om nivå 1 inte hittar något.
function sokMax(len, niva) {
    if (niva === 1) return len >= 9 ? 3 : (len >= 6 ? 2 : 1);
    if (niva === 2) return len >= 12 ? 4 : (len >= 8 ? 3 : (len >= 6 ? 2 : 1));
    return len >= 11 ? 5 : (len >= 8 ? 4 : (len >= 6 ? 3 : (len >= 5 ? 2 : 1)));      // nivå 3: mycket tolerant
}
// Konsonantskelett: "kateter" -> "ktr". Hittar ord där vokalerna blivit fel.
function sokSkelett(w) { return w.replace(/[aeiouy]/g, ''); }
// Poäng för hur väl ett sökord liknar något i artikeln (0 = bäst). Oändligt = ingen likhet.
// Man har oftast rätt första bokstav, så på nivå 1 måste den stämma.
function sokOrdPoang(item, ord, stam, niva) {
    const w = sokKompakt(ord);
    if (w.length < 4 || /\d/.test(w)) return Infinity;
    const wf = sokFon(w), max = sokMax(w.length, niva), rot = sokRot(wf);
    if (wf.length < 3 || new Set(wf).size < 3) return Infinity;       // t.ex. "qqqqq" ska inte ge träffar
    const forsta = niva === 1;
    const sk = niva >= 3 ? sokSkelett(wf) : '';
    let basta = (stam && item._n.includes(stam)) ? 1 : Infinity;
    for (let i = 0; i < item._tf.length && basta > 0; i++) {
        const t = item._tf[i];
        // Hela ordet
        if (Math.abs(t.length - wf.length) <= max && (!forsta || t[0] === wf[0])) {
            const d = sokAvstand(wf, t, max); if (d <= max && d < basta) basta = d;
        }
        // Samma ord utan böjningsändelse
        const tr = item._tr[i];
        if (rot.length >= 4 && tr.length >= 4 && (!forsta || tr[0] === rot[0])) {
            const rm = rot.length >= 7 ? 2 : 1;
            const d = sokAvstand(rot, tr, rm) + 0.5; if (d <= rm + 0.5 && d < basta) basta = d;
        }
        // Nivå 3: samma konsonanter (kataetr ~ kateter, hartstrumpa ~ hjärtstrumpa)
        if (sk.length >= 4) {
            const ts = item._ts[i];
            if (Math.abs(ts.length - sk.length) <= 1) {
                const dm = sk.length >= 6 ? 1 : 0, d0 = sokAvstand(sk, ts, dm);
                if (d0 <= dm && d0 + 1.5 < basta) basta = d0 + 1.5;
            }
        }
        // Del av ett sammansatt ord (gasvävskompress)
        if (w.length >= 6 && t.length > wf.length - max) {
            for (let L = wf.length - 1; L <= wf.length + 1; L++) {
                for (let st = 0; st + L <= t.length; st++) {
                    if (forsta && t[st] !== wf[0]) continue;
                    const d = sokAvstand(wf, t.substr(st, L), max) + 0.75;
                    if (d <= max + 0.75 && d < basta) basta = d;
                }
            }
        }
    }
    if (niva >= 3 && basta > 0.4 * w.length) return Infinity;        // för många fel i förhållande till ordets längd = gissa inte
    return basta;
}
// Flera sökord som egentligen är ett ord ("gas väv kompress"): prövas mot hela namnet utan mellanrum
function sokIhopPoang(item, ord, niva) {
    const wf = sokFon(sokKompakt(ord)), max = sokMax(wf.length, niva), t = item._fk;
    if (wf.length < 6 || /\d/.test(wf) || new Set(wf).size < 3) return Infinity;
    let basta = Infinity;
    for (let L = wf.length - 1; L <= wf.length + 1; L++) {
        for (let st = 0; st + L <= t.length; st++) {
            if (niva === 1 && t[st] !== wf[0]) continue;
            const d = sokAvstand(wf, t.substr(st, L), max) + 1;
            if (d <= max + 1 && d < basta) basta = d;
        }
    }
    return basta;
}
// Behåller bara de bästa träffarna (så att "infusionkran" visar infusionskranar och inte alla kanyler)
function sokBasta(par) {
    if (!par.length) return [];
    const min = Math.min(...par.map(x => x[1]));
    return par.filter(x => x[1] <= min + 1).map(x => x[0]);
}

// ---------- Sök på hylla ----------
// Skriver man en plats, helt eller bara början (E-05, E-05-04, BD-06 eller 12: för galler), visas allt som står där.
// Platsen delas i delar (E, 5, 4, 1) och jämförs från början, så E-5 och e 05 ger samma svar som E-05.
function sokPlatsDelar(t) {
    return (String(t || '').match(/[A-Za-z]+|\d+/g) || []).map(x => /^\d+$/.test(x) ? String(parseInt(x, 10)) : x.toUpperCase());
}
function sokPlatsFraga(raw) {
    const t = String(raw || '').trim();
    if (!t || t.length > 14) return null;
    if (/^\d{1,3}:\d{0,3}$/.test(t) || /^[A-Za-z]{1,3}[-\s]?\d{1,3}([-\s]?\d{1,3}){0,3}$/.test(t)) {
        const d = sokPlatsDelar(t);
        return d.length ? d : null;
    }
    return null;
}
function sokPlatsVisa(d) {                     // delarna som en vanlig plats: E-05-04 eller 12:3
    if (/^\d+$/.test(d[0])) return d.join(':') + (d.length === 1 ? ':' : '');
    return d.map((x, i) => (i && x.length < 2) ? '0' + x : x).join('-');
}
function sokPlatsTraff(item, delar) {
    return item._pd.some(pd => pd.length >= delar.length && delar.every((x, i) => pd[i] === x));
}


/* ===== SÖKHISTORIK – lokalt på enheten + statistik ===== */
const HIST_KEY = 'lagersok_hist_v1';
const HIST_MAX = 100;
const STAT_URL = "https://sterilsok-stat.pelle-holmstrom.workers.dev";
// Adress till bildtjänsten (bild_worker.js). Tom = funktionen "Lägg till / byt bild" är avstängd och syns inte.
const BILD_URL_RAW = "https://lagersok-bilder.pelle-holmstrom.workers.dev";
const BILD_URL = BILD_URL_RAW && !/^https?:\/\//i.test(BILD_URL_RAW) ? "https://" + BILD_URL_RAW : BILD_URL_RAW;   // fungerar även utan https://
function getHist(){ try{ const a = JSON.parse(localStorage.getItem(HIST_KEY)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function saveHist(arr){ try{ localStorage.setItem(HIST_KEY, JSON.stringify(arr.slice(0,HIST_MAX))); }catch(e){} }
function addHist(q, antal){
  q = String(q||'').trim(); if(!q || q.length<2) return;
  const now = Date.now();
  let h = getHist();
  h = h.filter(x=> !(x.q.toLowerCase()===q.toLowerCase() && (now - x.t)<60000));
  h.unshift({q:q, t:now, c: (typeof antal==='number'?antal:null)});
  if(h.length>HIST_MAX) h = h.slice(0,HIST_MAX);
  saveHist(h);
  renderHist();
}
function rensaHistorik(){
  if(!confirm('Rensa hela sökhistoriken på den här enheten?')) return;
  try{ localStorage.removeItem(HIST_KEY); }catch(e){}
  renderHist();
}
function taBortHistItem(ts){
  try{
    let h = getHist();
    const bort = h.find(x=> x.t === ts);                                   // samma sökning visas bara en gång, så alla förekomster tas bort
    const k = bort ? String(bort.q||'').toLowerCase() : null;
    h = h.filter(x=> x.t !== ts && (k === null || String(x.q||'').toLowerCase() !== k));
    saveHist(h);
    renderHist();
  }catch(e){}
}
function anvandHist(q){
  const inp = document.getElementById('searchInput');
  if(inp){ inp.value=q; if(typeof toggleClearButton==='function') toggleClearButton(); if(typeof sökLager==='function') sökLager(); inp.focus(); }
}
function renderHist(){
  const box = document.getElementById('histBox');
  if(!box) return;
  // Samma sökning visas bara en gång (den senaste); historiken i sig ändras inte
  const sett = new Set();
  let h = getHist().filter(x=>{ const k = String(x.q||'').toLowerCase(); if(sett.has(k)) return false; sett.add(k); return true; });
  if(!h.length){ box.hidden=true; return; }
  box.hidden=false;
  const chips = document.getElementById('histChips');
  chips.innerHTML='';
  h.slice(0,5).forEach(item=>{
    const el = document.createElement('div');
    el.className='hist-chip';
    el.title = new Date(item.t).toLocaleString('sv-SE');
    const txtSpan = document.createElement('span');
    txtSpan.textContent = item.q;
    txtSpan.style.cursor='pointer';
    txtSpan.onclick=()=>anvandHist(item.q);
    const xBtn = document.createElement('button');
    xBtn.className='hist-chip-x';
    xBtn.textContent='✕';
    xBtn.title='Ta bort';
    xBtn.onclick=(e)=>{ e.stopPropagation(); taBortHistItem(item.t); };
    el.appendChild(txtSpan);
    el.appendChild(xBtn);
    chips.appendChild(el);
  });
  const now = new Date(); now.setHours(0,0,0,0);
  const igarStart = new Date(now); igarStart.setDate(now.getDate()-1);
  const veckaStart = new Date(now); veckaStart.setDate(now.getDate()-6);
  const fem = new Set(h.slice(0,5).map(x=> x.t));                       // de senaste 5 står redan överst
  h = h.filter(x=> !fem.has(x.t));
  const idag = h.filter(x=> x.t >= now.getTime());
  const igar = h.filter(x=> x.t >= igarStart.getTime() && x.t < now.getTime());
  const vecka = h.filter(x=> x.t >= veckaStart.getTime() && x.t < igarStart.getTime());
  function fill(listId, countId, arr){
    const list = document.getElementById(listId);
    const cnt = document.getElementById(countId);
    if(!list) return;
    list.innerHTML='';
    if(cnt) cnt.textContent = '';
    if(list.parentElement) list.parentElement.hidden = !arr.length;      // tomma grupper (t.ex. Igår) visas inte
    if(!arr.length) return;
    arr.slice(0,10).forEach(item=>{
      const el = document.createElement('div');
      el.className='hist-chip';
      el.title = new Date(item.t).toLocaleString('sv-SE');
      const txtSpan = document.createElement('span');
      txtSpan.textContent = item.q;
      txtSpan.style.cursor='pointer';
      txtSpan.onclick=()=>anvandHist(item.q);
      const xBtn = document.createElement('button');
      xBtn.className='hist-chip-x';
      xBtn.textContent='✕';
      xBtn.title='Ta bort';
      xBtn.onclick=(e)=>{ e.stopPropagation(); taBortHistItem(item.t); };
      el.appendChild(txtSpan);
      el.appendChild(xBtn);
      list.appendChild(el);
    });
  }
  fill('histListIdag','histCountIdag',idag);
  fill('histListIgar','histCountIgar',igar);
  fill('histListVecka','histCountVecka',vecka);
}
// Skickar en rad till statistiken. kod i sista fältet: 0 = vanlig sökning, 1 = sökning via kameran, 2 = kameran öppnades.
// Ser sökordet ut som ett personnummer (giltigt datum och kontrollsiffra) skickas det inte till statistiken (granskningen 2026-12-24).
function liknarPnr(q){
  const s = String(q||'').replace(/[\s\-+]/g,'');
  if(!/^(\d{2})?\d{10}$/.test(s)) return false;
  const t = s.slice(-10), m = +t.slice(2,4), d = +t.slice(4,6);
  if(m<1 || m>12 || d<1 || d>91 || (d>31 && d<61)) return false;          // 61–91 = samordningsnummer
  let sum = 0;
  for(let i=0;i<9;i++){ let x = +t[i] * (i%2 ? 1 : 2); sum += x>9 ? x-9 : x; }
  return (10 - sum%10)%10 === +t[9];
}
function skickaStat(q, hasHit, kod){
  try{
    if(liknarPnr(q)) return;
    const ts = Date.now();
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Mobil' : 'Dator';
    const isPWA = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ? true : false;
    let os = 'Okänd'; const ua = navigator.userAgent;
    if(/Windows/i.test(ua)) os='Windows'; else if(/Android/i.test(ua)) os='Android'; else if(/iPhone|iPad/i.test(ua)) os='iOS'; else if(/Mac/i.test(ua)) os='macOS';
    let browser = 'Okänd'; if(/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser='Chrome'; else if(/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser='Safari'; else if(/Edg/i.test(ua)) browser='Edge'; else if(/Firefox/i.test(ua)) browser='Firefox';
    const arr = [ts, q.slice(0,80), hasHit, null, isMobile, os, isPWA, browser, kod];
    if(navigator.sendBeacon){ try{ navigator.sendBeacon(STAT_URL+'/log', JSON.stringify(arr)); return; }catch(e){} }
    fetch(STAT_URL+'/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(arr), keepalive:true}).catch(()=>{});
  }catch(e){}
}
// Sökordet som kameran just la in. Räknas som kamerasökning bara om det står kvar oförändrat när sökningen loggas.
let kamSokOrd = null;
// Samma sökord igen inom 30 sekunder (byte av sortering eller Visa-val, eller Sök tryckt en gång till) räknas inte som en ny sökning
let senastLoggad = { q: '', kod: -1, ts: 0 };
function logSearchStat(q, antal, ms){
  if(!q || q.length<2) return;
  const kod = (kamSokOrd !== null && q === kamSokOrd) ? 1 : 0;
  kamSokOrd = null;
  const nu = Date.now(), ql = q.toLowerCase();
  if (ql === senastLoggad.q && kod === senastLoggad.kod && nu - senastLoggad.ts < 30000) return;
  senastLoggad = { q: ql, kod: kod, ts: nu };
  skickaStat(q, (antal||0) > 0, kod);
}
document.addEventListener('DOMContentLoaded', ()=>{ setTimeout(renderHist, 300); });


function sökLager() {
    const loggQ = document.getElementById('searchInput').value.trim();      // sökordet så som det var när sökningen gjordes (loggen läser det inte igen senare)
    const sökord = loggQ.toLowerCase();
    const ordLista = sökord.split(/\s+/).filter(Boolean);
    const t0 = performance.now();
    const resultatOmråde = document.getElementById('resultatOmråde');
    const sortVal = aktivSort;
    resultatOmråde.innerHTML = ""; 

    if (!sökord) { document.getElementById('söktid').textContent = ''; return; }
    try { if (kamEfterMiss) kamEfterSokning(loggQ); } catch (e) {}
    // Telefon: efter sökningen flyttas sidan så att sökfältet hamnar överst och träffarna syns direkt under (loggan och rubriken scrollas bort)
    if (window.innerWidth < 700) setTimeout(() => {
        try {
            const inp = document.getElementById('searchInput');
            if (document.activeElement === inp) inp.blur();
            const y = inp.getBoundingClientRect().top + window.scrollY - 12;
            if (resultatOmråde.firstElementChild && window.scrollY < y) window.scrollTo({ top: y, behavior: 'smooth' });
        } catch (e) {}
    }, 60);

    lagerData.forEach(sokForbered);
    const platsFraga = sokPlatsFraga(document.getElementById('searchInput').value);
    let hittade = platsFraga ? lagerData.filter(item => sokPlatsTraff(item, platsFraga)) : [];
    const platsLista = hittade.length > 0;
    if (!platsLista) hittade = lagerData.filter(item => ordLista.every(ord => sokOrdExakt(item, ord)));
    let liknande = false;
    if (hittade.length === 0) hittade = lagerData.filter(item => ordLista.every(ord => sokOrdTraff(item, ord)));
    if (hittade.length === 0) {
        // Inget alls: prova böjda former och ord som är felstavade, först strängt (nivå 1), sedan toleranta (nivå 2)
        const stammar = ordLista.map(ord => { const w = sokKompakt(ord); return /\d/.test(w) ? null : sokStam(w); });
        const poangVarje = (niva) => {
            const par = [];
            lagerData.forEach(item => {
                let sum = 0;
                for (let k = 0; k < ordLista.length; k++) {
                    if (sokOrdTraff(item, ordLista[k])) continue;
                    const pk = sokOrdPoang(item, ordLista[k], stammar[k], niva);
                    if (pk === Infinity) { sum = Infinity; break; }
                    sum += pk;
                }
                if (sum !== Infinity) par.push([item, sum]);
            });
            return par;
        };
        const poangIhop = (niva) => {
            const par = [];
            if (ordLista.length < 2) return par;
            const ihop = ordLista.join('');
            lagerData.forEach(item => { const pk = sokIhopPoang(item, ihop, niva); if (pk !== Infinity) par.push([item, pk]); });
            return par;
        };
        for (const niva of [1, 2, 3]) {
            let par = poangVarje(niva);
            if (!par.length) par = poangIhop(niva);
            if (par.length) { hittade = sokBasta(par); break; }
        }
        liknande = hittade.length > 0;
        // Sista utväg: artiklar som matchar alla ord utom ett (aldrig ett nummer som inte stämmer)
        if (!hittade.length && ordLista.length >= 2) {
            const par = [];
            lagerData.forEach(item => {
                let saknas = 0, sum = 0;
                for (let k = 0; k < ordLista.length; k++) {
                    if (sokOrdTraff(item, ordLista[k])) continue;
                    const pk = /\d/.test(ordLista[k]) ? Infinity : sokOrdPoang(item, ordLista[k], stammar[k], 3);
                    if (pk === Infinity) { saknas++; if (saknas > 1 || /\d/.test(ordLista[k])) { sum = Infinity; break; } sum += 10; }
                    else sum += pk;
                }
                if (sum !== Infinity && saknas === 1) par.push([item, sum]);
            });
            const bra = sokBasta(par);
            if (bra.length && bra.length <= 80) { hittade = bra; liknande = 'delvis'; }
        }
        // Ett nummer med något extra före eller efter (0703-146-0004550590, 800106-00, K2CS120703P): visa artiklar
        // vars art.nr, lev.nr eller alternativa nummer (minst 5 tecken, med siffror) står i det som skrevs. Högst 10 artiklar.
        if (!hittade.length && ordLista.length === 1) {
            const qk = sokKompakt(ordLista[0]);
            if (qk.length >= 7 && /\d/.test(qk)) {
                const par = lagerData.filter(item => item._k.some(k => k.length >= 5 && k.length < qk.length && /\d/.test(k) && qk.includes(k)));
                if (par.length && par.length <= 10) { hittade = par; liknande = 'nummer'; }
            }
        }
    }

    const fore = hittade.length;      // antal träffar innan valet under Visa (Fabrikssterilt/Instrumentgaller) tillämpas
    hittade = hittade.filter(i => aktivaTyper[ärGaller(i.plats) ? 'galler' : 'forbruk']);

    const coll = (x, y) => x.localeCompare(y, 'sv', { numeric: true, sensitivity: 'base' });
    const dir = fallande ? -1 : 1;
    const saknas = v => !v || v === '-';

    hittade.sort((a, b) => {
        if (sortVal === 'plats') {
            // Förbrukning (A-01-01-01) först, därefter gallren (hylla:fack), sist okända platser
            const grp = p => ärRiktigPlats(p) ? 0 : (ärGaller(p) ? 1 : 2);
            const ga = grp(a.plats), gb = grp(b.plats);
            if (ga !== gb) return ga - gb;
            let c;
            if (ga === 1) {
                const [a1, a2] = a.plats.split(':').map(Number);
                const [b1, b2] = b.plats.split(':').map(Number);
                c = (a1 - b1) || (a2 - b2);
            } else {
                c = coll(a.plats, b.plats);
            }
            return (c * dir) || coll(a.namn, b.namn);
        }
        if (sortVal === 'namn') return coll(a.namn, b.namn) * dir;
        // Art.nr / Lev.nr: artiklar utan nummer (instrumentgaller) hamnar alltid sist
        const sa = saknas(a[sortVal]), sb = saknas(b[sortVal]);
        if (sa !== sb) return sa ? 1 : -1;
        if (sa && sb) return coll(a.namn, b.namn);
        return (coll(a[sortVal], b[sortVal]) * dir) || coll(a.namn, b.namn);
    });

    if (hittade.length > 0) {
        let tabellHtml = `<div class="table-responsive"><table class="result-table"><thead><tr><th>Produktinformation</th><th style="text-align: center; padding: 0 12px 4px 4px;">Plats</th></tr></thead><tbody>`;
        hittade.forEach((artikel, radNr) => {
            const gallerPlats = /^\d+:\d+$/.test(artikel.plats);
            const tvilling = gallerPlats ? 0 : sammaNamnAntal(artikel);          // andra artiklar med exakt samma namn
            const artInfo = gallerPlats ? '' : `<div class="art-info-block"><span class="art-no-wrap">Art. Nr: ${esc(artikel.artnr)}</span><span class="art-no-wrap${tvilling ? ' lev-viktig' : ''}">Lev. Art Nr: ${esc(artikel.lev_artnr)}</span>${artikel.alt ? `<span class="art-no-wrap">Även: ${esc(artikel.alt.split('|').join(' · '))}</span>` : ''}${artikel.fp ? `<span class="art-no-wrap">Förp: ${esc(artikel.fp)} st</span>` : ''}</div>${artikel.plats && artikel.plats !== '-' ? streckkod39(LAGER_ID + '/' + artikel.plats + '/') : ''}`;
            const tvillingVarning = tvilling ? `<div class="samma-namn">⚠ ${tvilling === 1 ? 'En annan artikel' : tvilling + ' andra artiklar'} har exakt samma namn – kontrollera Lev. Art Nr</div>` : '';
            const typ = gallerPlats ? 'galler' : 'forbruk';
            const typText = gallerPlats ? 'Instrumentgaller' : 'Fabrikssterilt';
            const artId = (artikel.artnr || '').toString().replace(/[^A-Za-z0-9]/g, '');
            const thumbSrc = artikel.bild ? esc(artikel.bild) : `bilder/${esc(artId)}_thumb.webp`;
            const fullSrc = artikel.bild ? esc(artikel.bild) : `bilder/${esc(artId)}.webp`;
            const namnAttr = esc(artikel.namn).replace(/"/g, '&quot;');
            const bild = artikel.bild ? null : bildIListan(artId);
            tabellHtml += `<tr class="${typ}"><td><div class="prod-rad"><div class="prod-info"><span class="typ-etikett ${typ}">${typText}</span><div class="prod-namn">${esc(artikel.namn)}</div>${tvillingVarning}</div>${artInfo}</div></td><td class="plats-td${bild === 'ingen' && !BILD_URL ? '' : ' med-bild'}"><span class="lagerplats-skylt ${typ}">${gallerPlats ? '<small>RAD:REOL</small>' : '<small>FÖRRÅD</small>'}${esc(artikel.plats)}</span>${artikel.bulk ? `<span class="lagerplats-skylt bulk"><small>BULK</small>${esc(artikel.bulk)}</span>` : ''}${bild === 'ingen' ? (BILD_URL ? bildPlusHtml(artId, namnAttr) : '') : `<img src="${bild === 'stor' ? fullSrc : thumbSrc}" data-full="${fullSrc}" data-namn="${namnAttr}" data-artnr="${esc(artId)}" alt="" class="prod-thumb" loading="${radNr < 8 ? 'eager' : 'lazy'}" width="56" height="56">`}</td></tr>`;
        });
        tabellHtml += `</tbody></table></div>`;
        resultatOmråde.innerHTML = (platsLista ? `<div class="plats-info">Visar allt som står på hylla ${esc(sokPlatsVisa(platsFraga))}: ${hittade.length} ${hittade.length === 1 ? 'artikel' : 'artiklar'}.</div>` : '') + (liknande ? `<div class="likn-info">Inga exakta träffar för "${esc(document.getElementById('searchInput').value.trim())}". ${liknande === 'delvis' ? 'Visar artiklar som matchar de flesta av orden.' : liknande === 'nummer' ? 'Visar artiklar vars nummer finns i det du skrev.' : 'Visar artiklar som liknar sökningen.'} Kontrollera att det är rätt produkt.</div>` : '') + tabellHtml;
    } else {
        const kopplaNr = (ordLista.length === 1 && ordLista[0].length >= 4 && /\d/.test(ordLista[0])) ? ordLista[0] : '';
        resultatOmråde.innerHTML = (fore > 0
            ? `<div class='error'>🔍 Det finns ${fore} ${fore === 1 ? 'träff' : 'träffar'}, men ${fore === 1 ? 'den är dold' : 'de är dolda'} av valet under Visa. Välj både Fabrikssterilt och Instrumentgaller för att se ${fore === 1 ? 'den' : 'dem'}.</div>`
            : "<div class='error'>🔍 Inga artiklar matchade din sökning i sterilförrådet.</div>") +
            (BILD_URL && kopplaNr ? `<div class="koppla-ruta">Står numret på förpackningen eller hyllan? <button type="button" class="koppla-knapp" onclick="kopplaOppna(${JSON.stringify(kopplaNr).replace(/"/g, '&quot;')})">Koppla ${esc(kopplaNr.toUpperCase())} till en artikel</button></div>` : '');
    }

    // Mät tid tills svaret är ritat på skärmen
                try{ addHist(loggQ, hittade.length); }catch(e){}
    requestAnimationFrame(() => setTimeout(() => {
        const sek = (performance.now() - t0) / 1000;
        try{ logSearchStat(loggQ, fore, sek*1000); }catch(e){}      // träff = finns i databasen, även om Visa-valet döljer den
        document.getElementById('söktid').textContent =
            `Svaret lästes in på ${sek.toFixed(3).replace('.', ',')} sekunder`;
    }, 0));
}

document.getElementById('searchInput').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') sökLager();
});

// Streckkod (Code 39) under förpackningen i träfflistan, att skanna direkt från skärmen (Pelle 2026-12-29): samma innehåll som
// den riktiga etiketten på hyllan, lager id/plats/ (t.ex. 3350/B-21-01-01/). Platsen är Clockworks plockplats som den står i data.js.
const LAGER_ID = '3350';
// Mönstren är kontrollerade mot reportlabs Code 39-tabell. Smal = 1, bred = 2,5; tyst zon 10 moduler.
const C39 = {'0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn','A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn','K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn','U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','*':'nwnnwnwnn','$':'nwnwnwnnn','/':'nwnwnnnwn','+':'nwnnnwnwn','%':'nnnwnwnwn'};
function streckkod39(text) {
    const t = String(text || '').trim().toUpperCase();
    if (!t || t.length > 20 || [...t].some(c => !C39[c] || c === '*')) return '';
    const W = 2.5, Q = 10, H = 34;
    let x = Q, staplar = '';
    for (const ch of '*' + t + '*') {
        [...C39[ch]].forEach((e, i) => {
            const b = e === 'w' ? W : 1;
            if (i % 2 === 0) staplar += `<rect x="${x}" y="0" width="${b}" height="${H}"/>`;
            x += b;
        });
        x += 1;                                   // mellanrum mellan tecknen
    }
    const bredd = x - 1 + Q;
    return `<div class="streckkod" title="Tryck för stor streckkod" role="button" tabindex="0" onclick="streckkodStor(this)"><svg viewBox="0 0 ${bredd} ${H}" style="width:min(100%,${Math.round(bredd * 2.6)}px)" role="img" aria-label="Streckkod ${esc(t)}" preserveAspectRatio="none"><rect width="${bredd}" height="${H}" fill="#fff"/><g fill="#000">${staplar}</g></svg><div class="streckkod-text">${esc(t)}</div></div>`;
}
// Liten kod i listan är för smal att skanna på en telefon: trycket visar den på hela skärmen, vriden på längden (bredare streck).
function streckkodStor(el) {
    const svg = el.querySelector('svg');
    if (!svg) return;
    const ruta = document.createElement('div');
    ruta.className = 'streckkod-stor';
    ruta.innerHTML = `<div class="streckkod-stor-in">${svg.outerHTML}<div class="streckkod-text">${el.querySelector('.streckkod-text').textContent}</div></div><div class="streckkod-stang">Tryck för att stänga</div>`;
    const s2 = ruta.querySelector('svg'); s2.removeAttribute('style');
    ruta.onclick = () => ruta.remove();
    document.body.appendChild(ruta);
}
