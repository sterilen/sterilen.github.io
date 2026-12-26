// sok-ovrigt.js – hjälp, utan nät, bildlistan och artikelbilder med bidrag (flyttat ur index.html 2026-12-19).
// ======================= HJÄLP =======================
// Visar hjälp som passar enheten: telefon/platta (pekskärm) eller dator.

// ---- Utan nät (2026-12-19): en rad överst när telefonen eller datorn saknar anslutning ----
function natVisa() {
    var b = document.getElementById('natBanner');
    if (navigator.onLine !== false) { if (b) b.remove(); return; }
    if (!b) {
        b = document.createElement('div'); b.id = 'natBanner'; b.className = 'nat-banner'; b.setAttribute('role', 'status');
        document.body.insertBefore(b, document.body.firstChild);
    }
    b.textContent = 'Ingen anslutning – visar sparade uppgifter' + (window.LAGER_UPPDATERAD ? ' (databasen från ' + window.LAGER_UPPDATERAD + ')' : '') + '. Bilder som inte visats förut kan saknas.';
}
window.addEventListener('online', natVisa);
window.addEventListener('offline', natVisa);
window.addEventListener('DOMContentLoaded', natVisa);

// ---- Bildlistan (bilder/lista.json, skrivs av flödet Bildlista): vilka artiklar som har bild ----
// Utan listan (inte hämtad än, eller fel) provas miniatyren som förut.
var BILDLISTA = null;
function bildIListan(id) {
    if (!BILDLISTA || !id) return null;
    if (BILDLISTA.t.has(id)) return 'tumme';
    if (BILDLISTA.s.has(id)) return 'stor';
    return 'ingen';
}
function bildPlusHtml(id, namnAttr) {
    return `<button type="button" class="bild-plus" data-artnr="${esc(id)}" data-namn="${namnAttr}" aria-label="Lägg till bild"><span>📷</span><small>Lägg till bild</small></button>`;
}
// Miniatyrerna sparas i förväg i datorn/telefonen (sw.js), en gång, inte på mobildata.
function forhandsladdaTummar() {
    try {
        var c = navigator.connection || {};
        if (c.saveData || c.type === 'cellular' || /(^|-)2g$/.test(c.effectiveType || '')) return;
        if (!BILDLISTA || !navigator.serviceWorker) return;
        var urler = Array.from(BILDLISTA.t, function (id) { return new URL('bilder/' + id + '_thumb.webp', location.href).href; });
        navigator.serviceWorker.ready.then(function (reg) { if (reg.active) reg.active.postMessage({ typ: 'tummar', urler: urler }); });
    } catch (e) {}
}
fetch('bilder/lista.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j || !Array.isArray(j.t)) return;
    BILDLISTA = { t: new Set(j.t), s: new Set(j.s || []) };
    setTimeout(forhandsladdaTummar, 3000);
}).catch(function () {});

// ---- Artikelbilder: miniatyr (_thumb.webp) -> stor bild (.webp) ----
function visaBild(src, titel, artnr) {
    var lager = document.getElementById('bildLager');
    var img = document.getElementById('bildStor');
    var tit = document.getElementById('bildTitel');
    var ny = document.getElementById('bildNyKnapp');
    if (!lager || !img) return;
    img.src = src;
    if (tit) tit.textContent = titel || '';
    if (ny) { ny.dataset.artnr = artnr || ''; ny.dataset.namn = titel || ''; ny.hidden = !(BILD_URL && artnr); }
    lager.hidden = false;
}
function stangBild() {
    var lager = document.getElementById('bildLager');
    var img = document.getElementById('bildStor');
    if (lager) lager.hidden = true;
    if (img) img.removeAttribute('src');
}
document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { var b = document.getElementById('bildLager'); if (b && !b.hidden) stangBild(); }
});
// Klick/tryck på miniatyr (delegerat, fungerar på dator och telefon)
document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('img.prod-thumb') : null;
    if (t) {
        e.preventDefault();
        visaBild(t.getAttribute('data-full') || t.getAttribute('src'), t.getAttribute('data-namn') || '', t.getAttribute('data-artnr') || '');
        return;
    }
    var p = e.target && e.target.closest ? e.target.closest('button.bild-plus') : null;
    if (p) { e.preventDefault(); oppnaBidrag(p.getAttribute('data-artnr') || '', p.getAttribute('data-namn') || '', false); }
});
// Saknas miniatyren: prova stora bilden (visas ändå i 56x56). Saknas den också: visa en "Lägg till bild"-ruta (om bidrag är på), annars ingenting.
document.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains('prod-thumb')) return;
    var full = t.getAttribute('data-full') || '';
    if (!t.dataset.steg && full && t.getAttribute('src') !== full) {
        t.dataset.steg = '1';
        t.src = full;
    } else if (BILD_URL && t.getAttribute('data-artnr')) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'bild-plus';
        b.setAttribute('data-artnr', t.getAttribute('data-artnr'));
        b.setAttribute('data-namn', t.getAttribute('data-namn') || '');
        b.setAttribute('aria-label', 'Lägg till bild');
        b.innerHTML = '<span>📷</span><small>Lägg till bild</small>';
        t.replaceWith(b);
    } else {
        var td = t.closest ? t.closest('td.plats-td') : null;
        if (td) td.classList.remove('med-bild');
        t.remove();
    }
}, true);

// ======================= BIDRA MED BILDER =======================
// Personlig kod (sparas på enheten) -> ta/välj bild -> bilden krymps till 1600 px JPEG i webbläsaren -> skickas till inkorgen.
// Inget publiceras förrän det godkänts i uppdateringsprogrammet. Tom BILD_URL stänger av allt.
var bidrag = { artnr: '', namn: '', ersatt: false, blob: null };
function lagraLokalt(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
function lasLokalt(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
function bidragMsg(text, typ) { var m = document.getElementById('bidragMsg'); m.textContent = text || ''; m.className = 'bidrag-msg' + (typ ? ' ' + typ : ''); }
function bidragSteg(steg) {
    document.getElementById('bidragKod').hidden = steg !== 'kod';
    document.getElementById('bidragFoto').hidden = steg !== 'foto';
    document.getElementById('bidragByt').hidden = steg !== 'foto';
    if (steg === 'kod') { var f = document.getElementById('bidragKodFalt'); f.value = ''; setTimeout(function () { try { f.focus(); } catch (e) {} }, 50); }
}
// ===== Koppla ett nummer (på förpackningen/hyllan) till en artikel: förslag som godkänns i uppdateringsprogrammet =====
let kopplaArt = null;
function kopplaMsg(text, typ) { const m = document.getElementById('kopplaMsg'); m.textContent = text || ''; m.className = 'bidrag-msg' + (typ ? ' ' + typ : ''); }
function kopplaSteg(steg) {
    document.getElementById('kopplaKod').hidden = steg !== 'kod';
    document.getElementById('kopplaForm').hidden = steg !== 'form';
    if (steg === 'kod') { const f = document.getElementById('kopplaKodFalt'); f.value = ''; setTimeout(() => { try { f.focus(); } catch (e) {} }, 50); }
}
function kopplaOppna(nr) {
    if (!BILD_URL) return;
    try { stangKamera(); } catch (e) {}
    kopplaArt = null;
    document.getElementById('kopplaNr').value = String(nr || '').toUpperCase();
    document.getElementById('kopplaSok').value = '';
    document.getElementById('kopplaLista').innerHTML = '';
    document.getElementById('kopplaValt').textContent = '';
    document.getElementById('kopplaSkicka').disabled = true;
    kopplaMsg('');
    kopplaSteg(lasLokalt('bildkod') ? 'form' : 'kod');
    document.getElementById('kopplaLager').hidden = false;
}
function kopplaStang() { document.getElementById('kopplaLager').hidden = true; }
function kopplaSok() {
    const ord = document.getElementById('kopplaSok').value.trim().split(/\s+/).filter(Boolean);
    const lista = document.getElementById('kopplaLista');
    lista.innerHTML = '';
    if (!ord.length) return;
    lagerData.forEach(sokForbered);
    const bara = lagerData.filter(i => !ärGaller(i.plats));
    let traff = bara.filter(i => ord.every(o => sokOrdTraff(i, o)));
    if (!traff.length) {
        // Felstavat eller ljudlikt (katheter/kateter): samma förlåtande sökning som i huvudsökningen
        for (const niva of [1, 2, 3]) {
            const par = [];
            bara.forEach(i => {
                let sum = 0;
                for (const o of ord) {
                    if (sokOrdTraff(i, o)) continue;
                    const w = sokKompakt(o);
                    const pk = /\d/.test(w) ? Infinity : sokOrdPoang(i, o, sokStam(w), niva);
                    if (pk === Infinity) { sum = Infinity; break; }
                    sum += pk;
                }
                if (sum !== Infinity) par.push([i, sum]);
            });
            if (par.length) { traff = sokBasta(par); break; }
        }
    }
    traff = traff.slice(0, 8);
    if (!traff.length) { lista.innerHTML = '<p class="bidrag-under">Ingen träff. Prova färre eller andra ord.</p>'; return; }
    traff.forEach(i => {
        const b = document.createElement('button'); b.type = 'button';
        b.innerHTML = esc(i.namn) + '<small>Art. ' + esc(i.artnr) + (i.lev_artnr && i.lev_artnr !== '-' ? ' · Lev. ' + esc(i.lev_artnr) : '') + ' · ' + esc(i.plats) + '</small>';
        b.onclick = () => {
            kopplaArt = i;
            lista.querySelectorAll('button').forEach(x => x.classList.remove('vald')); b.classList.add('vald');
            document.getElementById('kopplaValt').textContent = 'Vald: ' + i.namn + ' (Art. ' + i.artnr + ')';
            document.getElementById('kopplaSkicka').disabled = false;
        };
        lista.appendChild(b);
    });
}
document.getElementById('kopplaSok').addEventListener('input', kopplaSok);
document.getElementById('kopplaByt').addEventListener('click', () => { lagraLokalt('bildkod', null); lagraLokalt('bildnamn', null); kopplaMsg(''); kopplaSteg('kod'); });
document.getElementById('kopplaKodKnapp').addEventListener('click', async () => {
    const kod = document.getElementById('kopplaKodFalt').value.trim().toUpperCase();
    if (kod.length < 3) { kopplaMsg('Skriv ditt användarnamn (fyra tecken).', 'fel'); return; }
    try {
        const r = await fetch(BILD_URL.replace(/\/$/, '') + '/kodkoll', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kod: kod }) });
        if (r.status === 429) { kopplaMsg('För många försök. Vänta en stund och försök igen.', 'fel'); return; }
        if (r.status === 401) { kopplaMsg('Användarnamnet finns inte eller är avstängt. Kontrollera stavningen eller kontakta den som sköter sökappen.', 'fel'); return; }
        const d = await r.json();
        lagraLokalt('bildkod', kod); lagraLokalt('bildnamn', d.namn || '');
        kopplaMsg(''); kopplaSteg('form');
    } catch (e) { kopplaMsg('Kunde inte kontrollera användarnamnet. Kontrollera nätet och försök igen.', 'fel'); }
});
document.getElementById('kopplaSkicka').addEventListener('click', async () => {
    const nr = document.getElementById('kopplaNr').value.trim().replace(/\s+/g, ' ');
    if (nr.replace(/[^A-Za-z0-9]/g, '').length < 4) { kopplaMsg('Numret är för kort.', 'fel'); return; }
    if (!kopplaArt) { kopplaMsg('Välj vilken artikel numret hör till.', 'fel'); return; }
    if (!kamNummerIndex) kamByggIndex();
    const redan = kamNummerIndex.exakt.get(kamNorm(nr));
    if (redan && redan.length) { kopplaMsg('Numret finns redan i databasen: ' + redan[0].namn + '. Sök på det i stället.', 'fel'); return; }
    const knapp = document.getElementById('kopplaSkicka'); knapp.disabled = true; kopplaMsg('Skickar...');
    try {
        const r = await fetch(BILD_URL.replace(/\/$/, '') + '/koppling', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-kod': lasLokalt('bildkod') }, body: JSON.stringify({ alt: nr, artnr: kopplaArt.artnr }) });
        if (r.status === 401) { lagraLokalt('bildkod', null); lagraLokalt('bildnamn', null); kopplaSteg('kod'); kopplaMsg('Ditt användarnamn gäller inte längre. Skriv in det igen eller kontakta den som sköter sökappen.', 'fel'); return; }
        if (r.status === 429) { kopplaMsg('Du har skickat många förslag, försök igen senare.', 'fel'); knapp.disabled = false; return; }
        if (!r.ok) { kopplaMsg('Kunde inte skicka. Försök igen.', 'fel'); knapp.disabled = false; return; }
        kopplaMsg('Tack! Förslaget granskas innan det blir sökbart för alla.', 'ok');
        setTimeout(kopplaStang, 1800);
    } catch (e) { kopplaMsg('Kunde inte skicka. Kontrollera nätet och försök igen.', 'fel'); knapp.disabled = false; }
});
function oppnaBidrag(artnr, namn, ersatt) {
    if (!BILD_URL) return;
    stangBild();
    bidrag = { artnr: artnr, namn: namn, ersatt: !!ersatt, blob: null };
    document.getElementById('bidragRubrik').textContent = ersatt ? 'Föreslå ny bild' : 'Lägg till bild';
    document.getElementById('bidragUnder').textContent = (namn ? namn + ' · ' : '') + 'Art. Nr ' + artnr;
    document.getElementById('bidragErsatt').hidden = !ersatt;
    beskarNollaBild();
    document.getElementById('bidragSkicka').disabled = true;
    bidragMsg('');
    bidragSteg(lasLokalt('bildkod') ? 'foto' : 'kod');
    document.getElementById('bidragLager').hidden = false;
}
function stangBidrag() {
    document.getElementById('bidragLager').hidden = true;
    beskarNollaBild();
    bidrag.blob = null;
}
// ---- Zooma och beskära: kvadratisk ruta, bilden ritas i en canvas. Det som syns i rutan blir den skickade bilden (1200x1200, vit bakgrund).
var besk = { bm: null, w: 1, h: 1, z: 1, x: 0, y: 0 };   // x, y: bildens mitt relativt rutans mitt, i rutstorlekar
function beskarNollaBild() {
    if (besk.bm && besk.bm.close) { try { besk.bm.close(); } catch (e) {} }
    besk.bm = null; besk.z = 1; besk.x = 0; besk.y = 0;
    var d = document.getElementById('bidragBeskar'); if (d) d.hidden = true;
}
function beskarRita(duk, storlek, stod) {
    var g = duk.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, storlek, storlek);
    if (!besk.bm) return;
    var s0 = 1 / Math.max(besk.w, besk.h);
    var iw = besk.w * s0 * besk.z, ih = besk.h * s0 * besk.z;
    g.drawImage(besk.bm, (0.5 + besk.x - iw / 2) * storlek, (0.5 + besk.y - ih / 2) * storlek, iw * storlek, ih * storlek);
    if (stod) {   // hjälplinjer (tredjedelar) syns bara på skärmen, inte i den skickade bilden
        g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = Math.max(1, storlek / 360);
        for (var i = 1; i < 3; i++) {
            g.beginPath(); g.moveTo(storlek * i / 3, 0); g.lineTo(storlek * i / 3, storlek); g.stroke();
            g.beginPath(); g.moveTo(0, storlek * i / 3); g.lineTo(storlek, storlek * i / 3); g.stroke();
        }
    }
}
function beskarKlampa() {
    besk.z = Math.min(5, Math.max(1, besk.z));
    var s0 = 1 / Math.max(besk.w, besk.h);
    var iw = besk.w * s0 * besk.z, ih = besk.h * s0 * besk.z;
    var mx = 0.5 + iw / 2 - 0.15, my = 0.5 + ih / 2 - 0.15;   // minst 15 % av bilden måste ligga kvar i rutan
    besk.x = Math.min(mx, Math.max(-mx, besk.x));
    besk.y = Math.min(my, Math.max(-my, besk.y));
}
function beskarUppdatera() {
    beskarKlampa();
    beskarRita(document.getElementById('bidragDuk'), 720, true);
    document.getElementById('bidragZoom').value = besk.z;
}
async function beskarSkapaBlob() {
    var c = document.createElement('canvas'); c.width = 1200; c.height = 1200;
    beskarRita(c, 1200, false);
    return await new Promise(function (ok, fel) { c.toBlob(function (b) { b ? ok(b) : fel(new Error('jpeg')); }, 'image/jpeg', 0.85); });
}
function beskarStartaReglage() {
    var duk = document.getElementById('bidragDuk'), zoom = document.getElementById('bidragZoom');
    var pek = {};   // aktiva pekare: id -> {x, y}
    function antal() { return Object.keys(pek).length; }
    function avstand() { var k = Object.keys(pek); var a = pek[k[0]], b = pek[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; }
    duk.addEventListener('pointerdown', function (e) {
        if (!besk.bm) return;
        try { duk.setPointerCapture(e.pointerId); } catch (x) {}
        pek[e.pointerId] = { x: e.clientX, y: e.clientY };
    });
    duk.addEventListener('pointermove', function (e) {
        if (!pek[e.pointerId] || !besk.bm) return;
        var r = duk.getBoundingClientRect();
        if (antal() >= 2) {
            var f0 = avstand();
            pek[e.pointerId] = { x: e.clientX, y: e.clientY };
            besk.z *= avstand() / f0;
        } else {
            besk.x += (e.clientX - pek[e.pointerId].x) / r.width;
            besk.y += (e.clientY - pek[e.pointerId].y) / r.height;
            pek[e.pointerId] = { x: e.clientX, y: e.clientY };
        }
        beskarUppdatera();
    });
    function slapp(e) { delete pek[e.pointerId]; }
    duk.addEventListener('pointerup', slapp);
    duk.addEventListener('pointercancel', slapp);
    duk.addEventListener('wheel', function (e) {
        if (!besk.bm) return;
        e.preventDefault();
        besk.z *= Math.exp(-e.deltaY * 0.0015);
        beskarUppdatera();
    }, { passive: false });
    zoom.addEventListener('input', function () { besk.z = parseFloat(zoom.value) || 1; beskarUppdatera(); });
    document.getElementById('bidragNollstall').addEventListener('click', function () { besk.z = 1; besk.x = 0; besk.y = 0; beskarUppdatera(); });
}
// Krymper och rättvänder bilden: längsta sidan 1600 px, vit bakgrund, JPEG. Positionsdata och annan dold bildinfo försvinner.
async function krympBild(fil) {
    var bm;
    try { bm = await createImageBitmap(fil, { imageOrientation: 'from-image' }); }
    catch (e) {
        bm = await new Promise(function (ok, fel) {
            var u = URL.createObjectURL(fil), im = new Image();
            im.onload = function () { URL.revokeObjectURL(u); ok(im); };
            im.onerror = function () { URL.revokeObjectURL(u); fel(new Error('bild')); };
            im.src = u;
        });
    }
    var w = bm.width || bm.naturalWidth, h = bm.height || bm.naturalHeight;
    var k = Math.min(1, 1600 / Math.max(w, h));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bm, 0, 0, c.width, c.height);
    if (bm.close) { try { bm.close(); } catch (e) {} }
    return await new Promise(function (ok, fel) { c.toBlob(function (b) { b ? ok(b) : fel(new Error('jpeg')); }, 'image/jpeg', 0.85); });
}
document.addEventListener('DOMContentLoaded', function () {
    var nyKnapp = document.getElementById('bildNyKnapp');
    if (!nyKnapp) return;
    if (BILD_URL) nyKnapp.hidden = false;
    nyKnapp.addEventListener('click', function () { oppnaBidrag(nyKnapp.dataset.artnr || '', nyKnapp.dataset.namn || '', true); });
    var fil = document.getElementById('bidragFil');                 // öppnar kameran direkt (capture)
    var galleri = document.getElementById('bidragFilGalleri');      // öppnar bildväljaren
    document.getElementById('bidragTa').addEventListener('click', function () { fil.value = ''; fil.click(); });
    document.getElementById('bidragValj').addEventListener('click', function () { galleri.value = ''; galleri.click(); });
    async function bildVald(inp) {
        if (!inp.files || !inp.files[0]) return;
        bidragMsg('Förbereder bilden…');
        document.getElementById('bidragSkicka').disabled = true;
        try {
            var liten = await krympBild(inp.files[0]);   // rättvänd, högst 1600 px
            beskarNollaBild();
            var bm;
            try { bm = await createImageBitmap(liten); }
            catch (e2) {
                bm = await new Promise(function (ok, fel) {
                    var u = URL.createObjectURL(liten), im = new Image();
                    im.onload = function () { URL.revokeObjectURL(u); ok(im); };
                    im.onerror = function () { URL.revokeObjectURL(u); fel(new Error('bild')); };
                    im.src = u;
                });
            }
            besk.bm = bm; besk.w = bm.width || bm.naturalWidth; besk.h = bm.height || bm.naturalHeight;
            besk.z = 1; besk.x = 0; besk.y = 0;
            bidrag.blob = liten;
            document.getElementById('bidragBeskar').hidden = false;
            beskarUppdatera();
            document.getElementById('bidragSkicka').disabled = false;
            bidragMsg('');
        } catch (e) {
            bidrag.blob = null;
            bidragMsg('Bilden gick inte att läsa. Prova en annan bild.', 'fel');
        }
    }
    beskarStartaReglage();
    fil.addEventListener('change', function () { bildVald(fil); });
    galleri.addEventListener('change', function () { bildVald(galleri); });
    document.getElementById('bidragSkicka').addEventListener('click', async function () {
        if (!bidrag.blob) return;
        var knapp = this; knapp.disabled = true; bidragMsg('Skickar…');
        try {
            var skick = besk.bm ? await beskarSkapaBlob() : bidrag.blob;
            var r = await fetch(BILD_URL.replace(/\/$/, '') + '/bild', { method: 'POST', body: skick,
                headers: { 'Content-Type': 'image/jpeg', 'x-kod': lasLokalt('bildkod'), 'x-artnr': bidrag.artnr, 'x-ersatt': bidrag.ersatt ? '1' : '0' } });
            if (r.status === 401) { lagraLokalt('bildkod', null); lagraLokalt('bildnamn', null); bidragSteg('kod'); bidragMsg('Ditt användarnamn gäller inte längre. Skriv in det igen eller kontakta den som sköter sökappen.', 'fel'); return; }
            if (!r.ok) throw new Error(String(r.status));
            document.getElementById('bidragFoto').hidden = true; document.getElementById('bidragByt').hidden = true;
            bidragMsg('Tack' + (lasLokalt('bildnamn') ? ', ' + lasLokalt('bildnamn') : '') + '! Bilden granskas innan den visas i sökappen.', 'ok');
            setTimeout(function () { if (!document.getElementById('bidragLager').hidden) stangBidrag(); }, 3500);
        } catch (e) {
            bidragMsg('Kunde inte skicka. Kontrollera nätet och försök igen.', 'fel');
            knapp.disabled = false;
        }
    });
    async function provaKod() {
        var kod = document.getElementById('bidragKodFalt').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (kod.length < 3) { bidragMsg('Skriv ditt användarnamn (fyra tecken).', 'fel'); return; }
        bidragMsg('Kontrollerar…');
        try {
            var r = await fetch(BILD_URL.replace(/\/$/, '') + '/kodkoll', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kod: kod }) });
            if (r.status === 429) { bidragMsg('För många försök. Vänta en stund och försök igen.', 'fel'); return; }
            if (r.status === 401) { bidragMsg('Användarnamnet finns inte eller är avstängt. Kontrollera stavningen eller kontakta den som sköter sökappen.', 'fel'); return; }
            if (!r.ok) throw new Error(String(r.status));
            var d = await r.json();
            lagraLokalt('bildkod', kod); lagraLokalt('bildnamn', d.namn || '');
            bidragMsg(''); bidragSteg('foto');
        } catch (e) { bidragMsg('Kunde inte kontrollera användarnamnet. Kontrollera nätet och försök igen.', 'fel'); }
    }
    document.getElementById('bidragKodKnapp').addEventListener('click', provaKod);
    document.getElementById('bidragKodFalt').addEventListener('keydown', function (e) { if (e.key === 'Enter') provaKod(); });
    document.getElementById('bidragByt').addEventListener('click', function () { lagraLokalt('bildkod', null); lagraLokalt('bildnamn', null); bidragMsg(''); bidragSteg('kod'); });
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var b = document.getElementById('bidragLager'); if (b && !b.hidden) stangBidrag(); } });

function hjalpArTelefon() {
    try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
}
function hjalpArIphone() {
    const ua = navigator.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function hjalpText() {
    const telefon = hjalpArTelefon();
    const harKamera = !!document.getElementById('kameraKnapp') && document.getElementById('kameraKnapp').classList.contains('finns');
    const dot = (farg) => `<span class="prick" style="background:${farg}"></span>`;
    let h = '';
    h += `<h3>Så söker du</h3>
        <p>Skriv produktens namn, vårt artikelnummer eller leverantörens artikelnummer (REF) i sökfältet och tryck ${telefon ? 'på <b>Sök</b>' : 'på <b>Sök</b> eller Enter'}. Skriver du flera ord måste alla finnas i artikeln.</p>
        <ul>
          <li>Det går bra att skriva med eller utan å, ä och ö, och bindestreck i artikelnummer spelar ingen roll.</li>
          <li>Vill du se allt som står på en hylla skriver du platsen eller bara början på den, till exempel <b>E-05</b> (hela hyllraden), <b>E-05-04</b> eller <b>12:</b> för alla galler på hylla 12. Bulkplatser fungerar på samma sätt: skriv till exempel <b>BG5</b>, <b>BG-05</b> eller <b>BPA-27</b> så visas allt som står på den bulkplatsen. Det går bra med eller utan bindestreck och nolla.</li>
          <li>Om du stavat lite fel eller skrivit en böjd form (handskar i stället för handske) visas liknande artiklar i en <b>gul ruta</b>. Kontrollera då att det är rätt produkt.</li>
          <li>Siffror måste vara helt rätt. Ett artikelnummer med en siffra fel ger inga träffar, för att du inte ska få fel produkt.</li>
          <li>Under träfflistan står hur snabbt svaret kom.</li>
        </ul>`;
    h += `<h3>Sökhistorik</h3>
        <p>Under sökfältet finns rutan <b>Sökhistorik</b>. Den visar dina <b>senaste 5</b> sökningar som knappar: tryck på en för att söka igen, eller på ✕ för att ta bort den. Tryck på rubriken för att fälla ut rutan och se äldre sökningar sorterade på <b>Idag</b>, <b>Igår</b> och <b>Senaste 7 dagarna</b> (högst 10 i varje grupp; samma sökning visas bara en gång). Knappen <b>Rensa</b> uppe till höger i rutan tar bort hela historiken efter en kontrollfråga. Historiken sparas bara på den här ${telefon ? 'telefonen' : 'datorn'} och skickas ingenstans.</p>`;
    h += `<h3>Visa och sortera</h3>
        <p><b>Visa</b> väljer om du vill se Fabrikssterilt, Instrumentgaller eller båda. Minst en måste vara vald. <b>Sortera</b> ordnar träffarna efter plats, namn, artikelnummer eller leverantörens nummer.</p>`;
    h += `<h3>Bilder på artiklar</h3>
        <p>Har en artikel en bild visas en liten miniatyr till vänster om namnet. ${telefon ? '<b>Tryck</b>' : '<b>Klicka</b>'} på miniatyren för att se bilden större, med artikelns namn överst. Stäng med <b>✕</b>, genom att ${telefon ? 'trycka' : 'klicka'} utanför bilden${telefon ? '' : ' eller med Esc'}. ${BILD_URL ? 'Saknas bilden visas en streckad ruta där du kan lägga till en.' : 'Saknas bilden visas ingen ruta alls.'}</p>`;
    if (BILD_URL) {
        h += `<h3>Lägg till eller byt bild</h3>
        <p>Du kan bidra med bilder om du har ett konto (be den som sköter sökappen att lägga upp ditt användarnamn). ${telefon ? 'Tryck' : 'Klicka'} på den streckade rutan 📷 vid en artikel som saknar bild, eller öppna bilden och välj <b>Föreslå ny bild</b> för att byta en befintlig. Första gången skriver du ditt användarnamn (fyra tecken). Det sparas på ${telefon ? 'telefonen' : 'datorn'}. Sedan väljer du <b>📷 Ta bild</b> för att fota direkt eller <b>🖼️ Välj från galleriet</b> för en bild du redan har. Därefter kan du <b>zooma och beskära</b> bilden: dra för att flytta den och använd reglaget eller nyp med två fingrar för att zooma. Det som syns i den kvadratiska rutan är det som skickas. <b>Återställ</b> visar hela bilden igen, och du kan välja en annan bild innan du trycker på <b>Skicka</b>.</p>
        <ul>
          <li>Bra ljus och en enfärgad bakgrund, gärna vit.</li>
          <li>Hela förpackningen rakt framifrån, skarp bild.</li>
          <li>Inga personer eller patientuppgifter i bilden.</li>
        </ul>
        <p>Bilden kontrolleras innan den visas i sökappen. Den nuvarande bilden ligger kvar tills den nya är godkänd.</p>`;
    }
    h += `<h3>Förpackning</h3>
        <p>Vid artikelnumren står <b>Förp: N st</b> när Clockwork vet hur många som finns i en förpackning, till exempel hur många handskar det är i en ask.</p>`;
    h += `<h3>Platsrutorna</h3>
        <ul>
          <li>${dot('#7fb046')}<b>Grön</b>: fabrikssterilt, med hyllplats som <b>E-05-04-01</b>.</li>
          <li>${dot('#4687b0')}<b>Blå</b>: instrumentgaller, med plats som <b>12:3</b> (rad:reol – första siffran är raden, andra är reolen).</li>
          <li>${dot('#b04671')}<b>Rosa, märkt BULK</b>: bulkplats. Den visas alltid bredvid hyllplatsen när artikeln också finns i bulk.</li>
        </ul>`;
    if (harKamera) {
        h += `<h3>Läsa av en förpackning med kameran</h3>
        <ol>
          <li>Tryck på kameraknappen 📷 bredvid Sök. Första gången frågar ${telefon ? 'telefonen' : 'webbläsaren'} om kameran får användas.</li>
          <li>Håll ${telefon ? 'telefonen' : 'etiketten'} stilla en bit från ${telefon ? 'paketet eller hyllskylten' : 'kameran'} så att numret hamnar i den vita rutan. Knappen <b>Stor ruta / Liten ruta</b> uppe till höger byter storlek på rutan: den lilla är snabbast, den stora är lättare att träffa med. Valet sparas. Det kan vara numret efter <b>REF</b>, <b>Artnr</b> eller <b>Lev.artnr</b>.</li>
          <li>${telefon ? 'Skärmen låses i stående läge medan kameran är öppen (Android). På iPhone kan webbläsaren inte låsa skärmen, så där kan du slå på <b>Lås stående riktning</b> i Kontrollcenter. ' : ''}Håll paketet så att texten går någorlunda vågrätt, lite sned går bra.</li>
          <li>Appen läser texten flera gånger i sekunden. När den hittar ett nummer som finns i databasen söker den direkt. Står både artikelnumret och leverantörens nummer på etiketten går den direkt till artikeln. Hittas flera olika artiklar, eller något som bara liknar, väljer du rätt.</li>
          <li><b>Serieläge:</b> när knappen <b>Serie: På</b> är vald stänger kameran inte vid träff. Produkten (namn, plats och bulkplats) visas i 10 sekunder, sedan fortsätter kameran scanna nästa produkt, så du slipper tangentbordet när du har många att läsa av. <b>Nästa</b> hoppar över väntetiden och <b>Öppna i sökning</b> söker på produkten som vanligt. Samma produkt räknas inte två gånger så länge den hålls kvar framför kameran.</li>
        </ol>
        <p>Tänk på: första gången hämtas textläsaren (cirka 8 MB), så det behövs nät. Det går bäst med bra ljus och en skarp bild. Streckkoder läses inte, bara tryckt text. Om kameran inte startar kan du välja <b>Ta en bild istället</b>.</p>`;
    }
    if (telefon) {
        if (hjalpArIphone()) {
            h += `<h3>Lägg appen på hemskärmen (iPhone)</h3>
            <p>Öppna sidan i Safari, tryck på dela-ikonen (rutan med pilen uppåt) och välj <b>Lägg till på hemskärmen</b>. Då startar den som en vanlig app.</p>`;
        } else {
            h += `<h3>Lägg appen på startskärmen (Android)</h3>
            <p>Öppna sidan i Chrome, tryck på menyn (tre punkter) och välj <b>Lägg till på startskärmen</b> eller <b>Installera app</b>. Då startar den som en vanlig app.</p>`;
        }
    } else {
        h += `<h3>Installera på datorn</h3>
        <p>I Chrome eller Edge kan du trycka på installationsikonen längst till höger i adressfältet för att få en egen ikon för appen.</p>`;
    }
    h += `<h3>Fredagsquiz 🏆</h3>
        <p>På fredagar kl. 12–20 syns pokalen 🏆 under hjälpknappen. Quizet har 10 frågor om var saker står, artikelnummer, bilder, veckans siffror i förrådet och en bonusfråga om hela förrådet. Du har 15 sekunder på dig per fråga och får mer poäng ju snabbare du svarar rätt. Varje gång kommer nya frågor. Skriver du ditt namn kommer du med på veckans lista, där ditt bästa resultat räknas. Den som vinner flest veckor under året blir årets quizmästare.</p>`;
    h += `<h3>Färgteman</h3>
        <p>Knappen med färgpaletten uppe till höger växlar mellan olika färgteman. Valet sparas på den här ${telefon ? 'telefonen' : 'datorn'}.</p>
        <h3>Start, uppdateringar och utan nät</h3>
        <p>När appen startar visas en startbild en kort stund. Appen sparar sig själv, databasen och bildernas miniatyrer, startar direkt från den sparade kopian och fungerar även utan täckning efter första besöket. Saknas nät visas en gul rad överst. Nyare version och ny databas hämtas i bakgrunden, och sidan laddas om av sig själv om du inte har börjat söka. Längst ner står när databasen senast uppdaterades. Databasen uppdateras automatiskt från Clockwork. Är den äldre än en vecka visas en röd varning högst upp, och då kan plats och bulkplats vara fel. Meddela i så fall administratören.</p>`;
    return h;
}
function visaHjalp() {
    document.getElementById('hjalpInnehall').innerHTML = hjalpText();
    document.getElementById('hjalpLager').hidden = false;
    document.querySelector('.hjalp-ruta').scrollTop = 0;
}
function stangHjalp() { document.getElementById('hjalpLager').hidden = true; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') stangHjalp(); });
