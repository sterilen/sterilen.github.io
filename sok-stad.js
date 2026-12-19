// sok-stad.js – städning via QR på hyllraden (flyttat ur index.html 2026-12-19).
// ======================= STÄDNING (QR på hyllraden) =======================
// Kameran läser QR-koden på en hyllrad (adress med ?stad=E). Då öppnas en ruta där man skriver sitt namn och trycker Klar.
// Registreringen skickas till samma tjänst som statistiken (POST /stad) och visas i fliken STÄDNING i Lagersök Admin.
(function () {
    const URL_STAD = (typeof STAT_URL !== 'undefined' ? STAT_URL : 'https://sterilsok-stat.pelle-holmstrom.workers.dev').replace(/\/$/, '') + '/stad';
    const JSQR_CDN = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
    const $ = id => document.getElementById(id);

    function isoVecka(d) {
        const t = new Date(d); t.setHours(0, 0, 0, 0);
        t.setDate(t.getDate() + 3 - (t.getDay() + 6) % 7);
        const v1 = new Date(t.getFullYear(), 0, 4);
        const v = 1 + Math.round(((t - v1) / 86400000 - 3 + (v1.getDay() + 6) % 7) / 7);
        return t.getFullYear() + '-W' + String(v).padStart(2, '0');
    }
    function lasLista(nyckel) { try { const l = JSON.parse(localStorage.getItem(nyckel) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
    function sparaLista(nyckel, l) { try { localStorage.setItem(nyckel, JSON.stringify(l)); } catch (e) {} }

    // Vilken rad står i QR-koden? Godtar adressen ?stad=E (eller ?rad=E) och texten "STÄDNING:E".
    function stadParse(txt) {
        if (!txt) return null;
        txt = String(txt).trim();
        let m = txt.match(/[?&#](?:stad|rad)=([A-Za-z0-9]{1,8})(?![A-Za-z0-9])/);
        if (m) return m[1].toUpperCase();
        m = txt.match(/^ST[ÄA]DNING\s*[:=]\s*([A-Za-z0-9]{1,8})$/i);
        return m ? m[1].toUpperCase() : null;
    }
    window.stadParse = stadParse;

    // ---- ruta för namn ----
    let aktuellRad = '', stangTimer = null;
    function meddela(text, typ) { const m = $('stadMeddelande'); m.textContent = text || ''; m.className = 'stad-meddelande' + (typ ? ' ' + typ : ''); }
    function oppnaStad(rad) {
        clearTimeout(stangTimer);
        aktuellRad = rad;
        $('stadRad').textContent = rad;
        $('stadVecka').textContent = 'Vecka ' + isoVecka(new Date()).split('-W')[1];
        const dl = $('stadNamnLista'); dl.innerHTML = '';
        lasLista('stad_namn').forEach(n => { const o = document.createElement('option'); o.value = n; dl.appendChild(o); });
        let sen = ''; try { sen = localStorage.getItem('stad_senaste_namn') || ''; } catch (e) {}
        $('stadNamn').value = sen;
        $('stadKlar').disabled = false; $('stadKlar').textContent = 'Klar';
        meddela('');
        $('stadLager').hidden = false;
        setTimeout(() => { const f = $('stadNamn'); f.focus(); f.select(); }, 60);
    }
    function stangStad() { clearTimeout(stangTimer); $('stadLager').hidden = true; }
    window.oppnaStad = oppnaStad;

    // ---- skicka (med kö om nätet saknas) ----
    async function post(p) {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
        try { return await fetch(URL_STAD, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p), signal: ctl.signal }); }
        finally { clearTimeout(t); }
    }
    async function skickaKo() {
        let ko = lasLista('stad_ko');
        while (ko.length) {
            try { const r = await post(ko[0]); if (!r.ok && r.status >= 500) break; } catch (e) { break; }
            ko.shift(); sparaLista('stad_ko', ko);
        }
    }
    async function klar() {
        const vem = $('stadNamn').value.trim();
        if (!vem) { meddela('Skriv ditt namn', 'fel'); $('stadNamn').focus(); return; }
        const nu = new Date();
        const p = { rad: aktuellRad, plats: aktuellRad, vem: vem, vecka: isoVecka(nu), datum: nu.toISOString(), tid: nu.toISOString(), kalla: 'app' };
        $('stadKlar').disabled = true; $('stadKlar').textContent = 'Sparar...'; meddela('');
        let sparat = false, ko = false;
        try {
            const r = await post(p);
            if (!r.ok) throw new Error('Servern svarade ' + r.status);
            sparat = true;
        } catch (e) {
            if (e instanceof TypeError || e.name === 'AbortError') ko = true;   // inget nät: spara i telefonen och skicka senare
            else { meddela('Kunde inte spara: ' + e.message, 'fel'); $('stadKlar').disabled = false; $('stadKlar').textContent = 'Försök igen'; return; }
        }
        if (ko) { const k = lasLista('stad_ko'); k.push(p); sparaLista('stad_ko', k.slice(-50)); }
        sparaLista('stad_namn', [vem, ...lasLista('stad_namn').filter(x => x !== vem)].slice(0, 10));
        try { localStorage.setItem('stad_senaste_namn', vem); } catch (e) {}
        meddela(sparat ? '✓ Rad ' + aktuellRad + ' markerad som städad' : '✓ Sparad i telefonen, skickas när nätet är tillbaka', 'ok');
        $('stadKlar').textContent = 'Klar ✓';
        if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
        stangTimer = setTimeout(stangStad, 1800);
    }
    $('stadKlar').addEventListener('click', klar);
    $('stadAvbryt').addEventListener('click', stangStad);
    $('stadNamn').addEventListener('keydown', e => { if (e.key === 'Enter') klar(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('stadLager').hidden) stangStad(); });
    window.addEventListener('online', () => { skickaKo(); });
    setTimeout(skickaKo, 3000);

    // ---- QR-läsning i kameran ----
    let qrAktiv = false, qrTimer = null, qrDet = null, qrCanvas = null;
    async function qrForbered() {
        if (qrDet) return qrDet;
        if ('BarcodeDetector' in window) {
            try {
                const f = await BarcodeDetector.getSupportedFormats();
                if (f.indexOf('qr_code') >= 0) { qrDet = { bd: new BarcodeDetector({ formats: ['qr_code'] }) }; return qrDet; }
            } catch (e) {}
        }
        if (!window.jsQR) {
            try { await kamLaddaSkript('jsQR.js'); }            // helst en lokal kopia bredvid index.html
            catch (e) { await kamLaddaSkript(JSQR_CDN); }
        }
        qrDet = { js: true }; return qrDet;
    }
    window.qrStopp = function () { qrAktiv = false; clearTimeout(qrTimer); };
    window.qrStart = async function () {
        if (qrAktiv) return;
        qrAktiv = true;
        let det;
        try { det = await qrForbered(); } catch (e) { qrAktiv = false; return; }   // QR-läsaren kunde inte hämtas, textläsningen fungerar ändå
        const v = $('kameraVideo');
        const tick = async () => {
            if (!qrAktiv) return;
            let text = null;
            try {
                if (v.videoWidth && !v.paused) {
                    if (det.bd) { const r = await det.bd.detect(v); if (r.length) text = r[0].rawValue; }
                    else {
                        const s = Math.min(1, 720 / v.videoWidth), w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
                        if (!qrCanvas) { qrCanvas = document.createElement('canvas'); }
                        if (qrCanvas.width !== w || qrCanvas.height !== h) { qrCanvas.width = w; qrCanvas.height = h; }
                        const cx = qrCanvas.getContext('2d', { willReadFrequently: true });
                        cx.drawImage(v, 0, 0, w, h);
                        const k = window.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
                        if (k) text = k.data;
                    }
                }
            } catch (e) {}
            if (!qrAktiv) return;
            const forr = text ? (window.forradParse && window.forradParse(text)) : null;
            if (forr) {
                qrAktiv = false;
                try { kamAktiv = false; } catch (e) {}
                if (navigator.vibrate) navigator.vibrate(100);
                stangKamera();
                window.oppnaNarvaro(forr);
                return;
            }
            const rad = text ? stadParse(text) : null;
            if (rad) {
                qrAktiv = false;
                try { kamAktiv = false; } catch (e) {}
                if (navigator.vibrate) navigator.vibrate(100);
                stangKamera();
                oppnaStad(rad);
                return;
            }
            qrTimer = setTimeout(tick, 150);
        };
        tick();
    };

    // ---- QR scannad med telefonens vanliga kameraapp: sidan öppnas med ?stad=E ----
    try {
        const rad = new URLSearchParams(location.search).get('stad');
        if (rad && /^[A-Za-z0-9]{1,8}$/.test(rad)) {
            oppnaStad(rad.toUpperCase());
            history.replaceState(null, '', location.pathname + location.hash);
        }
    } catch (e) {}
})();

// ======================= BESÖK I FÖRRÅD (QR i förrådet) =======================
// QR-koden i förrådet är adressen till appen med ?forrad=ID. Scannas den med telefonens kamera (eller appens egen läsare)
// registreras besöket direkt med personens användarnamn (samma som för bilder). Visas i fliken NÄRVARO i Lagersök Admin.
(function () {
    const $ = id => document.getElementById(id);
    let aktuellt = '', stangT = null;
    const lasK = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
    const sparaK = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
    const bas = () => (typeof BILD_URL !== 'undefined' ? BILD_URL : '').replace(/\/$/, '');
    function forradParse(txt) {
        if (!txt) return null;
        const m = String(txt).trim().match(/[?&#]forrad=([A-Za-z0-9]{1,12})(?![A-Za-z0-9])/i);
        return m ? m[1].toUpperCase() : null;
    }
    window.forradParse = forradParse;
    function msg(text, typ) { const m = $('narvaroMsg'); m.textContent = text || ''; m.className = 'bidrag-msg' + (typ ? ' ' + typ : ''); }
    function steg(s) {
        $('narvaroKod').hidden = s !== 'kod';
        $('narvaroKnappar').hidden = s !== 'klar';
        if (s === 'kod') { const f = $('narvaroKodFalt'); f.value = ''; setTimeout(() => { try { f.focus(); } catch (e) {} }, 60); }
    }
    window.stangNarvaro = function () { clearTimeout(stangT); $('narvaroLager').hidden = true; };
    function tidText(ms) { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    async function registrera() {
        $('narvaroResultat').textContent = ''; $('narvaroIgen').hidden = true; msg('Registrerar...');
        steg('vanta');
        try {
            const r = await fetch(bas() + '/narvaro', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-kod': lasK('bildkod') }, body: JSON.stringify({ forrad: aktuellt }) });
            if (r.status === 401) { sparaK('bildkod', null); sparaK('bildnamn', null); steg('kod'); msg('Användarnamnet gäller inte. Skriv det igen eller kontakta den som sköter sökappen.', 'fel'); return; }
            if (r.status === 429) { steg('klar'); $('narvaroIgen').hidden = false; msg('För många försök. Vänta en stund.', 'fel'); return; }
            const d = await r.json().catch(() => ({}));
            if (!r.ok || !d.ok) { steg('klar'); msg(d.fel ? d.fel.charAt(0).toUpperCase() + d.fel.slice(1) + '.' : 'Kunde inte registrera besöket.', 'fel'); $('narvaroIgen').hidden = r.status >= 500; return; }
            const vad = d.forradnamn ? d.forradnamn + ' (' + d.forrad + ')' : 'förråd ' + d.forrad;
            $('narvaroRubrik').textContent = '✓ Besök registrerat';
            $('narvaroResultat').textContent = (d.namn ? d.namn + ', ' : '') + vad;
            msg(d.dubbel ? 'Du registrerades nyss kl ' + tidText(d.tid) + '.' : 'Kl ' + tidText(d.tid) + '. Tack!', 'ok');
            steg('klar');
            if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
        } catch (e) {
            steg('klar'); $('narvaroIgen').hidden = false; msg('Kunde inte nå tjänsten. Kontrollera nätet och försök igen.', 'fel');
        }
    }
    window.oppnaNarvaro = function (forrad) {
        if (!bas()) return;
        clearTimeout(stangT);
        try { stangKamera(); } catch (e) {}
        try { stangBild(); } catch (e) {}
        aktuellt = forrad;
        $('narvaroRubrik').textContent = 'Registrera besök';
        $('narvaroUnder').textContent = 'Förråd ' + forrad;
        $('narvaroResultat').textContent = ''; msg('');
        $('narvaroLager').hidden = false;
        if (lasK('bildkod')) registrera(); else steg('kod');
    };
    $('narvaroIgen').addEventListener('click', registrera);
    $('narvaroKodKnapp').addEventListener('click', async () => {
        const kod = $('narvaroKodFalt').value.trim().toUpperCase();
        if (kod.length < 3) { msg('Skriv ditt användarnamn (fyra tecken).', 'fel'); return; }
        msg('Kontrollerar...');
        try {
            const r = await fetch(bas() + '/kodkoll', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kod: kod }) });
            if (r.status === 429) { msg('För många försök. Vänta en stund och försök igen.', 'fel'); return; }
            if (r.status === 401) { msg('Användarnamnet finns inte eller är avstängt. Kontrollera stavningen.', 'fel'); return; }
            const d = await r.json();
            sparaK('bildkod', kod); sparaK('bildnamn', d.namn || '');
            registrera();
        } catch (e) { msg('Kunde inte kontrollera användarnamnet. Kontrollera nätet och försök igen.', 'fel'); }
    });
    $('narvaroKodFalt').addEventListener('keydown', e => { if (e.key === 'Enter') $('narvaroKodKnapp').click(); });
    // QR scannad med telefonens kameraapp: sidan öppnas med ?forrad=ID
    try {
        const f = new URLSearchParams(location.search).get('forrad');
        if (f && /^[A-Za-z0-9]{1,12}$/.test(f)) {
            history.replaceState(null, '', location.pathname + location.hash);
            setTimeout(() => window.oppnaNarvaro(f.toUpperCase()), 300);
        }
    } catch (e) {}
})();
