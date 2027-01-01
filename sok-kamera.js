// sok-kamera.js – kameraläget: läser REF-nummer med textläsaren (flyttat ur index.html 2026-12-19).
// ======================= KAMERALÄGE =======================
// Läser texten på förpackningen med kameran och letar efter ett nummer som finns i databasen
// (leverantörens artikelnummer, "REF", eller vårt eget artikelnummer). Textläsaren (Tesseract.js)
// hämtas först när man trycker på kameraknappen, ligger mappen tesseract bredvid sidan används den, annars behövs nät första gången (ca 8 MB).
const TESS_JS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const TESS_SPRAK = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int';
// Snabba språkmodellen (tessdata_fast, 2 MB) ligger bredvid sidan. Läser 2–3 gånger fortare per bild än den noggranna,
// men missar lite oftare liten text. Läsare 1 kör den snabba, läsare 2 (på kraftfullare telefoner) den noggranna; den som hittar först vinner.
const TESS_SNABB = new URL('tesseract-snabb/', location.href).href;
let kamNummerIndex = null;
// Snabbare avläsning: inga ordlistor (numren är inga ord), bara de tecken som kan förekomma i artikelnummer,
// och bara ren text som svar (ingen hOCR/TSV/blockdata som annars byggs för varje bild).
const KAM_INIT = { load_system_dawg: '0', load_freq_dawg: '0', load_punc_dawg: '0', load_number_dawg: '0', load_unambig_dawg: '0', load_bigram_dawg: '0' };
const KAM_TECKEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-./|:,()';
let kamArbetare = [];                               // textläsare: { w: arbetare, psm: senast inställt sidläge }. Nr 2 startas i bakgrunden på kraftfullare telefoner.
let kamLokal = false, kamGen = 0;
let kamStrom = null, kamWorker = null, kamWorkerLovar = null;
let kamAktiv = false, kamVarv = 0;
// Textläsarna startas om när kameran stängs och de har läst många bilder: arbetsminnet i Tesseract växer för varje bild
// och läsningen blir långsammare ju längre appen varit öppen (Pelle 2026-12-31). Nästa gång kameran öppnas startas nya (några sekunder).
const KAM_OMSTART_BILDER = 300;
let kamLasta = 0, kamTessGen = 0;

function kamNorm(t) {
    return String(t || '').toUpperCase().replace(',', '.').replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, '');
}
// Tecken som textläsaren ofta förväxlar
function kamFuzz(t) {
    return t.replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/[B3]/g, '8').replace(/Z/g, '2');
}
function kamByggIndex() {
    const exakt = new Map(), fuzz = new Map(), slim = new Map();
    const lagg = (m, nyckel, art) => { if (!m.has(nyckel)) m.set(nyckel, []); m.get(nyckel).push(art); };
    (typeof lagerData !== 'undefined' ? lagerData : []).forEach(a => {
        [a.artnr, a.lev_artnr].concat((a.alt || '').split('|')).forEach(v => {
            const n = kamNorm(v);
            if (n.length < 4 || n === '-') return;
            // Vissa nummer är registrerade med prefix och mellanslag, t.ex. "PN 470500".
            // Då räcker det att numret efter mellanslaget, eller hela utan mellanslag, hittas.
            const nycklar = new Set([n, n.replace(/\s+/g, '')]);
            const ord = n.split(/\s+/);
            if (ord.length > 1 && ord[ord.length - 1].length >= 4) nycklar.add(ord[ord.length - 1]);
            nycklar.forEach(k => {
                if (k.length < 4) return;
                lagg(exakt, k, a); lagg(fuzz, kamFuzz(k), { n: k, a });
                // Utan bindestreck, punkt och snedstreck, så att "AB-123" på förpackningen hittar "AB123" i databasen och tvärtom
                const sl = k.replace(/[-./]/g, '');
                if (sl !== k && sl.length >= 5) { if (!slim.has(sl)) slim.set(sl, new Set()); slim.get(sl).add(k); }
                else if (sl === k && sl.length >= 5) { if (!slim.has(sl)) slim.set(sl, new Set()); slim.get(sl).add(k); }
            });
        });
    });
    kamNummerIndex = { exakt, fuzz, slim };
}
// text -> { exakta: [nummer], osakra: [nummer] }
function kameraHittaNummer(text) {
    if (!kamNummerIndex) kamByggIndex();
    const { exakt, fuzz, slim } = kamNummerIndex;
    const exakta = new Set(), osakra = new Set();
    const ord = String(text || '').split(/[\s:;()\[\]*"'<>=_]+/).filter(Boolean);
    // Träff på ett nummer som bara skiljer sig i bindestreck, punkt eller snedstreck. Ger databasens egen stavning.
    const slimTraff = (v) => {
        const sl = v.replace(/[-./]/g, '');
        if (sl.length < 5 || !/\d/.test(sl)) return false;
        const m = slim.get(sl);
        if (!m || m.size > 3) return false;
        let ok = false;
        m.forEach(x => { if (exakt.has(x)) { exakta.add(x); ok = true; } });
        return ok;
    };
    for (let i = 0; i + 1 < ord.length; i++) {       // två ord i följd, t.ex. "DAR 630" eller "REF 852.01"
        const par = kamNorm(ord[i]) + kamNorm(ord[i + 1]);
        if (par.length >= 4 && exakt.has(par)) exakta.add(par);
        else slimTraff(par);
    }
    ord.forEach(o => {
        const n = kamNorm(o);
        if (n.length < 4) return;
        const varianter = [n, n.replace(/-\d{1,2}$/, '')];                  // Intuitive skriver "470015-08"
        if (/^[|!]/.test(o)) varianter.push('I' + n);                        // litet i läses ofta som |
        if (/^REF./.test(n)) varianter.push(n.slice(3));                     // "REF470015"
        let traff = false;
        varianter.forEach(v => { if (v.length >= 4 && exakt.has(v)) { exakta.add(v); traff = true; } });
        if (!traff) varianter.forEach(v => { if (slimTraff(v)) traff = true; });
        if (!traff && /\d/.test(n) && n.length >= 5) {
            varianter.forEach(v => { const f = fuzz.get(kamFuzz(v)); if (f && v.length >= 5) f.forEach(x => osakra.add(x.n)); });
        }
    });
    exakta.forEach(x => osakra.delete(x));
    // Inlärda felläsningar: andra har valt ett visst nummer när kameran läst just den här texten (bara förslag, väljs aldrig automatiskt)
    const larda = [];
    if (!exakta.size && kamLart.size) {
        ord.forEach(o => {
            const l = kamLart.get(kamNorm(o));
            if (l && exakt.has(l.n) && !larda.some(x => x.n === l.n)) larda.push({ t: kamNorm(o), n: l.n, a: l.a });
        });
        larda.forEach(x => osakra.delete(x.n));
    }
    return { exakta: [...exakta], osakra: [...osakra], larda };
}

// Rutans storlek: liten (snabbast, standard) eller stor. Valet sparas på enheten.
// ===== Serieläge: vid träff visas produkten i 10 sekunder, sedan fortsätter kameran scanna nästa produkt =====
const KAM_SERIE_MS = 10000;
let kamSerieTimer = null, kamSerieSista = null, kamSerieBorta = 0;
function kamSerie() { try { return localStorage.getItem('kamSerie') === '1'; } catch (e) { return false; } }
function kamSerieKnapp() { const b = document.getElementById('kameraSerie'); if (b) b.textContent = kamSerie() ? '⟳ Serie: På' : '⟳ Serie: Av'; }
function kamVaxlaSerie() {
    try { localStorage.setItem('kamSerie', kamSerie() ? '0' : '1'); } catch (e) {}
    kamSerieKnapp();
}
window.addEventListener('DOMContentLoaded', kamSerieKnapp);
function kamSerieNyckel(nr) {
    return ((kamNummerIndex && kamNummerIndex.exakt.get(nr)) || []).map(a => a.artnr + '|' + a.lev_artnr + '|' + a.plats).sort().join(';');
}
function kamSerieVisa(nr) {
    kamAktiv = false;
    clearTimeout(kamSerieTimer);
    const artiklar = (kamNummerIndex && kamNummerIndex.exakt.get(nr)) || [];
    kamSerieSista = kamSerieNyckel(nr); kamSerieBorta = 0;
    try { kamSokOrd = String(nr).trim(); logSearchStat(String(nr).trim(), artiklar.length, 0); } catch (e) {}
    const sk = (klass, rubrik, plats) => `<div class="serie-skylt ${klass}"><small>${rubrik}</small>${esc(plats)}</div>`;
    const kort = artiklar.slice(0, 3).map(a => {
        const galler = /^\d+:\d+$/.test(a.plats);
        return `<div class="serie-kort"><div class="serie-namn">${esc(a.namn)}</div>` +
            `<div class="serie-info">${galler ? 'Instrumentgaller' : 'Fabrikssterilt'}${galler ? '' : ' · Art.nr ' + esc(a.artnr) + (a.lev_artnr && a.lev_artnr !== '-' ? ' · Lev.nr ' + esc(a.lev_artnr) : '')}</div>` +
            `<div class="serie-plats">${sk(galler ? 'galler' : '', galler ? 'RAD:REOL' : 'FÖRRÅD', a.plats)}${a.bulk ? sk('bulk', 'BULK', a.bulk) : ''}</div></div>`;
    }).join('');
    kamStatus('✓ Hittad: ' + nr);
    kamBotten(kort +
        '<div class="serie-rad"><div class="serie-bar"><i id="serieBar"></i></div>' +
        '<button type="button" class="kamera-igen" onclick="kamSerieOppna()">Öppna i sökning</button>' +
        '<button type="button" class="kamera-igen" onclick="kamSerieNasta()">Nästa ›</button></div>');
    kamSerieSistaNr = nr;
    const bar = document.getElementById('serieBar');
    if (bar) { bar.style.transition = 'none'; bar.style.width = '100%'; void bar.offsetWidth; bar.style.transition = 'width ' + KAM_SERIE_MS + 'ms linear'; bar.style.width = '0%'; }
    kamSerieTimer = setTimeout(kamSerieNasta, KAM_SERIE_MS);
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
}
let kamSerieSistaNr = '';
function kamSerieNasta() {
    clearTimeout(kamSerieTimer);
    if (document.getElementById('kameraLager').hidden) return;
    kamBotten(''); kamStatus('');
    kamStart();
}
function kamSerieOppna() {            // hoppar ur serieläget för just den här produkten och söker på den
    clearTimeout(kamSerieTimer);
    kamValjNormal(kamSerieSistaNr);
}
function kamRutaSatt(storlek) {
    const lager = document.getElementById('kameraLager');
    lager.dataset.ruta = storlek;
    document.getElementById('kameraRuta').textContent = storlek === 'stor' ? '⤡ Liten ruta' : '⤢ Stor ruta';
    try { localStorage.setItem('kamRuta', storlek); } catch (e) {}
}
function kamVaxlaRuta() {
    kamRutaSatt(document.getElementById('kameraLager').dataset.ruta === 'stor' ? 'liten' : 'stor');
}
(function () {
    let s = 'liten'; try { if (localStorage.getItem('kamRuta') === 'stor') s = 'stor'; } catch (e) {}
    window.addEventListener('DOMContentLoaded', () => kamRutaSatt(s));
})();
function kamStatus(t) { document.getElementById('kameraStatus').textContent = t; }
function kamBotten(html) { document.getElementById('kameraBotten').innerHTML = html || ''; }

// Textläsaren ligger helst i mappen "tesseract" bredvid index.html (då behövs inget internet och inget kan blockeras).
// Saknas mappen hämtas den från internet som reserv.
function kamLaddaSkript(src) {
    return new Promise((ok, fel) => {
        const sc = document.createElement('script');
        sc.src = src; sc.onload = ok; sc.onerror = () => { sc.remove(); fel(new Error('nät')); };
        document.head.appendChild(sc);
    });
}
// Skapar en textläsare. Lokala filer först (om mappen tesseract finns), annars internet.
async function kamSkapaWorker(snabb) {
    let w = null;
    if (snabb) {
        try {
            const opt = { langPath: TESS_SNABB, cachePath: 'snabb', gzip: true };   // egen cache, annars blandas modellerna ihop
            if (kamLokal) { const bas = new URL('tesseract/', location.href).href; opt.workerPath = bas + 'worker.min.js'; opt.corePath = bas; }
            w = await Tesseract.createWorker('eng', 1, opt, KAM_INIT);
        } catch (e) { w = null; }       // modellen kunde inte hämtas: den noggranna används i stället
    }
    if (!w && kamLokal) {
        const bas = new URL('tesseract/', location.href).href;   // måste vara fullständiga adresser (arbetaren startas från en blob)
        try {
            w = await Tesseract.createWorker('eng', 1, { workerPath: bas + 'worker.min.js', corePath: bas, langPath: bas + 'lang', gzip: true }, KAM_INIT);
        } catch (e) { w = null; }       // filer saknas eller är trasiga: använd internet i stället
    }
    if (!w) w = await Tesseract.createWorker('eng', 1, { langPath: TESS_SPRAK, gzip: true }, KAM_INIT);
    try { await w.setParameters({ tessedit_char_whitelist: KAM_TECKEN, preserve_interword_spaces: '1' }); } catch (e) {}
    return w;
}
// Läsare nummer 2 arbetar parallellt med nummer 1 så att dubbelt så många bilder hinner läsas. Bara på telefoner med minst 4 kärnor och tillräckligt minne.
async function kamLaddaExtra() {
    try {
        if ((navigator.hardwareConcurrency || 2) < 4) return;
        if (navigator.deviceMemory && navigator.deviceMemory < 3) return;
        const tg = kamTessGen;
        // Också den snabba modellen (Pelle 2027-01-01: snabbt i 4–5 sökningar, sedan långsamt). Den noggranna modellen är flera gånger
        // långsammare och tog telefonens kraft från läsare 1 när den blivit klar i bakgrunden, så att alla läsningar gick trögt.
        const w = await kamSkapaWorker(true);
        if (tg !== kamTessGen || !kamArbetare.length) { try { w.terminate(); } catch (e) {} return; }   // läsarna har startats om under tiden
        kamArbetare.push({ w, psm: null });
    } catch (e) {}
}
function laddaTesseract() {
    if (kamWorkerLovar) return kamWorkerLovar;
    kamWorkerLovar = (async () => {
        if (!window.Tesseract) {
            try { await kamLaddaSkript('tesseract/tesseract.min.js'); kamLokal = true; }
            catch (e) { await kamLaddaSkript(TESS_JS); }
        }
        const tg = kamTessGen;
        kamWorker = await kamSkapaWorker(true);   // snabba modellen
        if (tg !== kamTessGen) { try { kamWorker.terminate(); } catch (e) {} throw new Error('omstartad'); }
        kamArbetare = [{ w: kamWorker, psm: null }];
        try { localStorage.setItem('kamAnvand', '1'); } catch (e) {}
        setTimeout(kamLaddaExtra, 500);
        return kamWorker;
    })().catch(e => { kamWorkerLovar = null; throw e; });
    return kamWorkerLovar;
}

// Gör bilden gråskala och drar ut kontrasten, det gör det lättare att läsa grå text på vitt papper
function kamForbattra(canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const bild = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = bild.data, hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; d[i] = g; hist[g]++; }
    const tot = d.length / 4;
    let lag = 0, hog = 255, sum = 0;
    for (let v = 0; v < 256; v++) { sum += hist[v]; if (sum >= tot * 0.02) { lag = v; break; } }
    sum = 0;
    for (let v = 255; v >= 0; v--) { sum += hist[v]; if (sum >= tot * 0.02) { hog = v; break; } }
    const spann = Math.max(hog - lag, 40);
    for (let i = 0; i < d.length; i += 4) {
        const g = Math.max(0, Math.min(255, ((d[i] - lag) * 255 / spann) | 0));
        d[i] = d[i + 1] = d[i + 2] = g;
    }
    ctx.putImageData(bild, 0, 0);
    // Skärpa: hur kraftiga kanterna är (medel av kvadrerade skillnaden mot grannpunkten till höger och nedanför). Suddiga bilder får lågt värde.
    const W = canvas.width, H = canvas.height;
    let kant = 0, n = 0;
    for (let y = 0; y < H - 1; y += 2) {
        for (let x = 0; x < W - 1; x += 2) {
            const i = (y * W + x) * 4;
            const gx = d[i] - d[i + 4], gy = d[i] - d[i + W * 4];
            kant += gx * gx + gy * gy;          // kvadraten: skarpa kanter väger tungt, utsmetade nästan inget
            n++;
        }
    }
    canvas.kamSkarpa = n ? kant / n : 0;
    return canvas;
}

// Tar en bild ur videon. hel=true: hela bilden, annars bara rutan på skärmen.
function kamTaBild(hel, duk) {
    const v = document.getElementById('kameraVideo');
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (!hel) {
        // Rutan på skärmen omräknad till bildpunkter i videon (videon fyller skärmen med object-fit: cover)
        const ram = document.querySelector('.kamera-ram').getBoundingClientRect();
        const vr = v.getBoundingClientRect();
        const skala = Math.max(vr.width / vw, vr.height / vh);
        const offX = (vr.width - vw * skala) / 2, offY = (vr.height - vh * skala) / 2;
        sx = Math.max(0, (ram.left - vr.left - offX) / skala);
        sy = Math.max(0, (ram.top - vr.top - offY) / skala);
        sw = Math.min(vw - sx, ram.width / skala);
        sh = Math.min(vh - sy, ram.height / skala);
    }
    const mal = Math.min(1, (hel ? 850 : 700) / Math.max(sw, sh));   // mindre bild går snabbare att läsa
    // En duk per läsare som används om och om igen (en ny för varje bild fyllde minnet, särskilt på iPhone, och gjorde läsningen långsammare
    // ju längre appen var öppen; Pelle 2026-12-31). willReadFrequently: bildpunkterna läses varje gång, så duken hålls i vanligt minne.
    const c = duk || document.createElement('canvas');
    const bw = Math.max(1, Math.round(sw * mal)), bh = Math.max(1, Math.round(sh * mal));
    if (c.width !== bw) c.width = bw;
    if (c.height !== bh) c.height = bh;
    c.getContext('2d', { willReadFrequently: true }).drawImage(v, sx, sy, sw, sh, 0, 0, bw, bh);
    return kamForbattra(c);
}

async function kamLas(canvas, psm, ent) {
    ent = ent || kamArbetare[0];
    if (ent.psm !== psm) { await ent.w.setParameters({ tessedit_pageseg_mode: String(psm) }); ent.psm = psm; }
    kamLasta++;
    const { data } = await ent.w.recognize(canvas, {}, { text: true });
    return data.text || '';
}

function kamVisaVal(exakta, osakra, larda) {
    larda = larda || [];
    const rad = (nr, lart) => {
        const art = (kamNummerIndex.exakt.get(nr) || [])[0];
        const varfor = lart ? `<small class="kamera-lart">Valts ${lart.a} gånger när kameran läst ${esc(lart.t)}</small>` : '';
        return `<button type="button" class="kamera-val" data-nr="${esc(nr)}" data-osaker="${exakta.length ? '' : '1'}">${esc(nr)}${art ? `<small>${esc(art.namn)} · ${esc(art.plats)}</small>` : ''}${varfor}</button>`;
    };
    kamStatus(exakta.length ? 'Flera träffar, välj rätt' : 'Menade du något av dessa?');
    const visade = new Set(exakta);
    larda.forEach(x => visade.add(x.n));
    kamBotten(exakta.map(n => rad(n)).concat(larda.map(x => rad(x.n, x)))
        .concat(osakra.filter(n => kamNummerIndex.exakt.has(n) && !visade.has(n)).map(n => rad(n))).join('') +
        '<button type="button" class="kamera-igen" onclick="kamStart()">Läs av igen</button>');
    document.querySelectorAll('.kamera-val').forEach(b => b.onclick = () => { if (b.dataset.osaker) kamLarDig(b.dataset.nr); kamValj(b.dataset.nr); });
}

function kamValj(nr) {
    if (kamSerie()) { kamSerieVisa(nr); return; }
    kamValjNormal(nr);
}
function kamValjNormal(nr) {
    stangKamera();
    const inp = document.getElementById('searchInput');
    inp.value = nr;
    kamSokOrd = String(nr).trim();
    toggleClearButton();
    sökLager();
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
}

// Tar emot text och avgör vad som ska hända. Ger true om vi är klara.
// Osäkra träffar (t.ex. 3 som lästs i stället för 8) samlas och visas först om inget säkert nummer dyker upp.
let kamOsakra = new Set();
let kamKand = new Map();
// Samlar nummer som ser ut som artikelnummer men inte finns i databasen, så de kan föreslås som koppling
function kamSamlaKand(text) {
    if (!kamNummerIndex) kamByggIndex();
    String(text || '').split(/[\s:;()\[\]*"'<>=_|]+/).forEach(o => {
        const n = kamNorm(o);
        if (n.length < 5 || n.length > 20 || !/\d/.test(n) || !/^[A-Z0-9][A-Z0-9\-./]*$/.test(n)) return;
        if (/^\d+$/.test(n) && n.length < 6) return;
        if (/^\d{1,4}[-./]\d{1,2}[-./]\d{1,4}$/.test(n) || /^SO\d+$/.test(n)) return;
        if (kamNummerIndex.exakt.has(n)) return;
        kamKand.set(n, (kamKand.get(n) || 0) + 1);
    });
}
function kamIngenTraff(omFil) {
    const kand = [...kamKand.entries()].filter(e => e[1] >= (omFil ? 1 : 2)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0]);
    kamEfterMiss = { kand: new Map(kamKand), tid: Date.now() };   // söker man sedan själv på rätt nummer lär sig kameran av det
    kamStatus('Hittade inget nummer som finns i databasen');
    let h = omFil ? '<button type="button" class="kamera-igen" onclick="document.getElementById(\'kameraFil\').click()">Ta en ny bild</button>'
                  : '<button type="button" class="kamera-igen" onclick="kamStart()">Försök igen</button>';
    if (BILD_URL) {
        kand.forEach(n => { h += `<button type="button" class="kamera-igen" data-kopp="${esc(n)}">Koppla ${esc(n)}…</button>`; });
        h += '<button type="button" class="kamera-igen" data-kopp="">Koppla ett nummer…</button>';
    }
    kamBotten(h);
    document.querySelectorAll('#kameraBotten [data-kopp]').forEach(b => b.onclick = () => kopplaOppna(b.dataset.kopp));
}
// ===== Inlärning av felläsningar =====
// När någon väljer ett föreslaget nummer, eller själv söker på rätt nummer efter att kameran inte hittade något, sparas
// vad kameran läste och vilket nummer som valdes. Först när samma koppling gjorts minst 3 gånger, på minst två telefoner eller två dagar,
// visas den som förslag för alla. Inget väljs automatiskt. Kopplingarna kan ses och tas bort på statistiksidan.
let kamLart = new Map(), kamEfterMiss = null;
const KAM_LART_URL = STAT_URL.replace(/\/$/, '') + '/kam';
function kamEnhet() {
    try {
        let id = localStorage.getItem('kamEnhet');
        if (!id) { id = Math.random().toString(36).slice(2, 10); localStorage.setItem('kamEnhet', id); }
        return id;
    } catch (e) { return 'okand'; }
}
function kamAvstand(a, b) {                     // Levenshtein, för korta nummer
    if (Math.abs(a.length - b.length) > 2) return 9;
    let f = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const n = [i];
        for (let j = 1; j <= b.length; j++) n[j] = Math.min(f[j] + 1, n[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        f = n;
    }
    return f[b.length];
}
function kamArNara(t, nr) {
    if (t === nr || t.length < 5 || t.length > 20) return false;
    if (/^\d{6,8}[-+]?\d{4}$/.test(t)) return false;          // ser ut som ett personnummer: sparas aldrig
    return kamAvstand(kamFuzz(t), kamFuzz(nr)) <= 2;
}
function kamLarDig(nr, kand) {
    try {
        nr = kamNorm(nr);
        kand = kand || kamKand;
        let bast = null;
        kand.forEach((antal, t) => {
            if (!kamArNara(t, nr)) return;
            const d = kamAvstand(kamFuzz(t), kamFuzz(nr));
            if (!bast || d < bast.d || (d === bast.d && antal > bast.antal)) bast = { t, d, antal };
        });
        if (!bast) return;
        const kropp = JSON.stringify({ t: bast.t, n: nr, e: kamEnhet() });
        fetch(KAM_LART_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: kropp, keepalive: true }).catch(() => {});
    } catch (e) {}
}
function kamEfterSokning(q) {                     // anropas av sökningen: rätt nummer efter en kameraläsning utan träff
    const m = kamEfterMiss;
    if (!m || Date.now() - m.tid > 180000) return;
    const n = kamNorm(q);
    if (!kamNummerIndex) kamByggIndex();
    if (!kamNummerIndex.exakt.has(n)) return;
    kamEfterMiss = null;
    kamLarDig(n, m.kand);
}
async function kamHamtaLart() {
    try {
        const c = JSON.parse(localStorage.getItem('kamLart') || 'null');
        if (c && c.lista) kamLart = new Map(c.lista.map(x => [x[0], { n: x[1], a: x[2] }]));
        if (c && Date.now() - c.tid < 6 * 3600000) return;
    } catch (e) {}
    try {
        const r = await fetch(KAM_LART_URL);
        if (!r.ok) return;
        const d = await r.json();
        if (!Array.isArray(d.lart)) return;
        kamLart = new Map(d.lart.map(x => [x[0], { n: x[1], a: x[2] }]));
        try { localStorage.setItem('kamLart', JSON.stringify({ tid: Date.now(), lista: d.lart })); } catch (e) {}
    } catch (e) {}
}

function kamHantera(text, slutgiltig) {
    try { kamSamlaKand(text); } catch (e) {}
    const r = kameraHittaNummer(text);
    // Står både artikelnummer och leverantörens nummer på etiketten ger de två träffar på samma artikel. Då är det ingen fråga om val.
    if (r.exakta.length > 1) {
        const nyckel = nr => (kamNummerIndex.exakt.get(nr) || []).map(a => a.artnr + '|' + a.lev_artnr + '|' + a.plats).sort().join(';');
        const k0 = nyckel(r.exakta[0]);
        if (k0 && r.exakta.every(nr => nyckel(nr) === k0)) r.exakta = [r.exakta[0]];
    }
    if (kamSerie() && kamSerieSista) {
        // Samma produkt står kvar framför kameran efter visningen: räkna den inte en gång till.
        if (r.exakta.length && r.exakta.every(nr => kamSerieNyckel(nr) === kamSerieSista)) { kamSerieBorta = 0; return false; }
        if (!r.exakta.length && ++kamSerieBorta >= 6) kamSerieSista = null;   // produkten är borta, nästa får scannas
    }
    if (r.exakta.length === 1) { kamValj(r.exakta[0]); return true; }
    if (r.exakta.length > 1) { kamAktiv = false; kamVisaVal(r.exakta, []); return true; }
    if (r.larda.length) { kamAktiv = false; kamVisaVal([], [...kamOsakra, ...r.osakra], r.larda); return true; }
    r.osakra.forEach(n => kamOsakra.add(n));
    if (kamOsakra.size && slutgiltig) { kamAktiv = false; kamVisaVal([], [...kamOsakra]); return true; }
    return false;
}

async function kamStart() {
    kamAktiv = true; kamVarv = 0; kamOsakra = new Set(); kamKand = new Map();
    const gen = ++kamGen;                           // gamla varv som fortfarande väntar på svar ska inte blanda sig i ett nytt
    kamBotten('');
    kamStatus('');   // instruktionen står redan i rutan ovanför (kamera-titel)
    const klart = Date.now() + (kamSerie() ? 180000 : 60000);   // serieläget scannar längre mellan produkterna
    // Oftast bara rutan (snabbast), varannan gång hela bilden ifall numret står utanför rutan
    const upplagg = [[false, 6], [true, 11], [false, 11], [true, 6], [false, 6], [false, 11]];
    // Suddiga bilder (telefonen rör sig) läses inte: textläsaren skulle ändå inte hitta något och upptas en halv sekund.
    // Jämförs med den skarpaste bilden på senare tid, för rutan och hela bilden var för sig. Högst 6 bilder i rad hoppas över.
    const skarpMax = { true: 0, false: 0 };
    let hoppade = 0;
    const lopp = async (ent) => {                   // en läsare = ett varv; med två läsare tas två bilder samtidigt
        const duk = { true: document.createElement('canvas'), false: document.createElement('canvas') };
        while (kamAktiv && gen === kamGen && Date.now() < klart) {
            const [hel, psm] = upplagg[kamVarv % upplagg.length];
            const bild = kamTaBild(hel, duk[hel]);
            if (!bild) { await new Promise(r => setTimeout(r, 300)); continue; }
            const sk = bild.kamSkarpa || 0;
            skarpMax[hel] = Math.max(skarpMax[hel] * 0.93, sk);
            if (sk < skarpMax[hel] * 0.5 && hoppade < 6) { hoppade++; await new Promise(r => setTimeout(r, 50)); continue; }
            hoppade = 0;
            kamVarv++;
            let text = '';
            try { text = await kamLas(bild, psm, ent); } catch (e) { if (gen === kamGen && kamAktiv) kamStatus('Textläsningen misslyckades'); return; }
            if (!kamAktiv || gen !== kamGen) return;
            if (kamHantera(text, false)) return;
            if (kamAktiv && kamVarv >= 12 && kamOsakra.size) { kamAktiv = false; kamVisaVal([], [...kamOsakra]); return; }
            await new Promise(r => setTimeout(r, 20));
        }
    };
    await Promise.all(kamArbetare.slice(0, 2).map((ent, i) => new Promise(r => setTimeout(r, i * 150)).then(() => lopp(ent))));
    if (gen !== kamGen) return;
    if (kamAktiv && kamOsakra.size) { kamAktiv = false; kamVisaVal([], [...kamOsakra]); return; }
    if (kamAktiv) {
        kamAktiv = false;
        kamIngenTraff(false);
    }
}

// Försöker låsa skärmen i stående läge medan kameran är öppen (fungerar på Android; iPhone tillåter det inte i webbläsare)
async function kamLasSkarm() {
    try {
        const o = screen.orientation;
        if (!o || !o.lock) return;
        try { await o.lock('portrait'); kamLast = true; return; } catch (e) {}
        // Chrome på Android kräver ofta helskärm för att få låsa
        const el = document.documentElement;
        if (el.requestFullscreen && !document.fullscreenElement) {
            await el.requestFullscreen(); kamHelskarm = true;
            await o.lock('portrait'); kamLast = true;
        }
    } catch (e) {}
}
let kamLast = false, kamHelskarm = false;
function kamLosSkarm() {
    try { if (kamLast) screen.orientation.unlock(); } catch (e) {}
    try { if (kamHelskarm && document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    kamLast = false; kamHelskarm = false;
}

async function oppnaKamera() {
    const lager = document.getElementById('kameraLager');
    if (lager.hidden) { try { skickaStat('kamera', false, 2); } catch (e) {} }   // bara när kameran öppnas, inte vid "Försök igen"
    lager.hidden = false;
    kamLasSkarm();
    // Medan kameran startar: bygg nummerregistret och förbered sökningen, så att det går direkt när numret är läst
    setTimeout(() => { try { if (!kamNummerIndex) kamByggIndex(); if (!sokForberedKlar) lagerData.forEach(sokForbered); sokForberedKlar = true; } catch (e) {} }, 0);
    kamBotten('');
    kamStatus('Startar kameran...');
    try {
        kamStrom = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    } catch (e) {
        kamStatus('Kameran kunde inte startas. Tillåt kameran för sidan i webbläsarens inställningar.');
        kamBotten('<button type="button" class="kamera-igen" onclick="document.getElementById(\'kameraFil\').click()">Ta en bild istället</button>');
        return;
    }
    const video = document.getElementById('kameraVideo');
    video.srcObject = kamStrom;
    try { await video.play(); } catch (e) {}
    try { const sp = kamStrom.getVideoTracks()[0]; sp.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); } catch (e) {}
    kamStatus('Hämtar textläsaren... (första gången tar det en stund)');
    try { await laddaTesseract(); }
    catch (e) {
        kamStatus('Kunde inte hämta textläsaren. Kontrollera nätet och försök igen.');
        kamBotten('<button type="button" class="kamera-igen" onclick="oppnaKamera()">Försök igen</button>');
        return;
    }
    if (document.getElementById('kameraLager').hidden) return;
    kamStart();
}

function stangKamera() {
    kamAktiv = false;
    clearTimeout(kamSerieTimer); kamSerieSista = null; kamSerieBorta = 0;
    document.getElementById('kameraLager').hidden = true;
    kamLosSkarm();
    if (kamStrom) { kamStrom.getTracks().forEach(t => t.stop()); kamStrom = null; }
    const v = document.getElementById('kameraVideo'); if (v) v.srcObject = null;
    if (kamLasta >= KAM_OMSTART_BILDER && kamWorkerLovar) kamTessOmstart();
}
function kamTessOmstart() {
    const gamla = kamArbetare;
    kamTessGen++; kamArbetare = []; kamWorker = null; kamWorkerLovar = null; kamLasta = 0;
    // Vänta tills en läsning som pågår när kameran stängdes är klar, avsluta sedan de gamla läsarna
    setTimeout(() => gamla.forEach(e => { try { e.w.terminate(); } catch (x) {} }), 3000);
}

// Reserv: en vanlig bild från kameraappen (om live-kameran inte går att använda)
document.getElementById('kameraFil').addEventListener('change', async (e) => {
    const fil = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!fil) return;
    kamStatus('Läser bilden...');
    try {
        await laddaTesseract();
        const bm = await createImageBitmap(fil);
        const mal = Math.min(1, 1800 / Math.max(bm.width, bm.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bm.width * mal); c.height = Math.round(bm.height * mal);
        c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
        kamForbattra(c);
        kamOsakra = new Set(); kamKand = new Map();
        for (const psm of [11, 6]) { if (kamHantera(await kamLas(c, psm), psm === 6)) return; }
        kamIngenTraff(true);
    } catch (err) { kamStatus('Kunde inte läsa bilden'); }
});

document.addEventListener('visibilitychange', () => { if (document.hidden) stangKamera(); });

// Knappen visas bara på enheter med kamera och pekskärm (alltså inte på vanliga datorer)
(async function visaKameraOmFinns() {
    const knapp = document.getElementById('kameraKnapp');
    if (!knapp || !navigator.mediaDevices) return;
    try {
        // Kolla om enheten har kamera - fungerar även på datorer
        let harKamera = false;
        try {
            if (navigator.mediaDevices.enumerateDevices) {
                const enheter = await navigator.mediaDevices.enumerateDevices();
                harKamera = enheter.some(d => d.kind === 'videoinput');
            }
        } catch (e) {}
        // Fallback: om enumerateDevices inte ger svar (kräver ibland tillåtelse),
        // visa knappen om getUserMedia finns - oppnaKamera() hanterar felet snyggt
        if (!harKamera && navigator.mediaDevices.getUserMedia) {
            harKamera = true;
        }
        if (harKamera) {
            knapp.classList.add('finns');
            let anvand = false; try { anvand = localStorage.getItem('kamAnvand') === '1'; } catch (e) {}
            if (anvand) setTimeout(() => { laddaTesseract().catch(() => {}); }, 2500);
        }
    } catch (e) {}
})();
