// sok-quiz.js – Fredagsquiz (Pelle 2026-12-25).
// Öppnar 2027-01-01 (Pelle 2026-12-25). Varje omgång räknas anonymt i /quiz/spel (start, slut, antal rätt, poäng, rätt per frågetyp) till statistiken på quiz.html.
// Veckofrågor (Pelle 2026-12-25; 5 av 12 i stället för 3 av 10 sedan 2026-12-26): 5 av frågorna gäller den pågående veckan, ur quiz.json i webbdata (programmet räknar den; bara antal,
// inga leverantörsnamn, inga sökord). Saknas filen eller är den från en annan vecka blir alla frågor om förrådet.
// Knappen 🏆 Quiz syns bara fredagar 12–20 (svensk tid) och kollas varje minut, som Gunilla-knappen i programmet.
// 12 frågor (FRAGOR; samma tal som QUIZ_FRAGOR i sterilsok-stat, annars nekas resultatet) om förrådet ur databasen (data.js) och bildlistan, 4 svar, 15 sekunder per fråga; snabbare rätt svar ger fler poäng (högst 100).
// Nya frågor varje gång (övning lär ut platserna), bästa resultatet per namn och vecka räknas. Topplistan finns i sterilsok-stat (/quiz):
// bara namn (förnamn eller smeknamn), poäng och antal rätt sparas. ?quiztest visar knappen när som helst men skickar inget.
(function () {
    'use strict';
    var FRAGOR = 12, SEK = 15, MAX = 100, FRAN = '2027-01-01';
    var URL_V = 'https://raw.githubusercontent.com/sterilen/sterilen.github.io/webbdata/quiz.json', VECKOFRAGOR = 5;
    var URL_Q = (typeof STAT_URL !== 'undefined' ? STAT_URL : 'https://sterilsok-stat.pelle-holmstrom.workers.dev').replace(/\/$/, '') + '/quiz';
    var TEST = /[?&]quiztest\b/.test(location.search);

    function sthlm() {
        var p = {};
        new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
            .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
        return { dag: p.year + '-' + p.month + '-' + p.day, tim: +p.hour + (+p.minute) / 60, fredag: p.weekday === 'Fri' };
    }
    function oppet() { var n = sthlm(); return n.dag >= FRAN && n.fredag && n.tim >= 12 && n.tim < 20; }
    function rakna(o) {   // anonymt; skickas bara när quizet är öppet (inte i provläget)
        if (!oppet()) return;
        try { fetch(URL_Q + '/spel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o), keepalive: true }).catch(function () {}); } catch (e) {}
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function las(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
    function spara(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

    // ---- stil ----
    var css = document.createElement('style');
    css.textContent = [
        '.quiz-knapp{position:absolute;top:12px;left:60px;width:40px;height:40px;padding:0;justify-content:center;border-radius:50%;border:1px solid var(--kant,#cbd5e1);background:var(--accent,#226f71);color:var(--accent-text,#fff);font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;box-shadow:0 2px 7px rgba(15,23,42,.15);animation:quizPuls 2.4s ease-in-out infinite}',
        '.quiz-knapp[hidden]{display:none}',
        '@keyframes quizPuls{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}',
        '@media (prefers-reduced-motion:reduce){.quiz-knapp{animation:none}}',
        '.quiz-lager{position:fixed;inset:0;z-index:950;background:rgba(15,23,42,.65);display:flex;align-items:flex-end;justify-content:center}',
        '.quiz-lager[hidden]{display:none}',
        '.quiz-ruta{width:100%;max-width:560px;max-height:92%;overflow-y:auto;background:var(--yta,#fff);color:var(--text,#0f172a);border-radius:20px 20px 0 0;padding:18px 18px 26px;box-shadow:0 -10px 30px rgba(0,0,0,.25)}',
        '@media (min-width:700px){.quiz-lager{align-items:center}.quiz-ruta{border-radius:20px}}',
        '.quiz-topp{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}',
        '.quiz-topp h2{font-size:21px;font-weight:800;margin:0}',
        '.quiz-stang{width:40px;height:40px;border-radius:50%;border:none;background:var(--yta-dim,#f1f5f9);color:var(--text,#0f172a);font-size:18px;cursor:pointer;flex:0 0 auto}',
        '.quiz-info{color:var(--text-dim,#5c727c);font-size:14px;line-height:1.45;margin:4px 0 12px}',
        '.quiz-stor{display:block;width:100%;padding:14px;border-radius:14px;border:none;background:var(--accent,#226f71);color:var(--accent-text,#fff);font-size:17px;font-weight:800;cursor:pointer;margin-top:10px}',
        '.quiz-stor.sek{background:var(--yta-dim,#edf3f4);color:var(--text,#14272e)}',
        '.quiz-rad{display:flex;justify-content:space-between;font-size:13px;color:var(--text-dim,#5c727c);margin-bottom:6px}',
        '.quiz-tid{height:8px;border-radius:4px;background:var(--yta-dim,#edf3f4);overflow:hidden;margin-bottom:14px}',
        '.quiz-tid i{display:block;height:100%;background:var(--accent,#226f71);width:100%}',
        '.quiz-fraga{font-size:18px;font-weight:800;line-height:1.35;margin:0 0 12px}',
        '.quiz-fraga small{display:block;font-size:21px;font-weight:800;line-height:1.3;color:inherit;margin-bottom:6px}',   // artikelnamnet stort (Pelle 2026-12-26)
        '.quiz-fraga.med-del .q{font-size:16px;font-weight:700;color:var(--text-dim,#5c727c)}',
        '.quiz-fraga.liten-del small{font-size:13px;font-weight:600;color:var(--text-dim,#5c727c);margin-bottom:4px}',
        '.quiz-bild{display:block;max-width:100%;max-height:200px;margin:0 auto 12px;border-radius:12px;background:#fff;object-fit:contain}',
        '.quiz-svar{display:grid;gap:8px}',
        '.quiz-svar button{text-align:left;padding:12px 14px;border-radius:12px;border:2px solid var(--kant,#d8e3e6);background:var(--yta,#fff);color:var(--text,#14272e);font-size:15px;font-weight:650;line-height:1.3;cursor:pointer;min-height:48px}',
        '.quiz-svar button.ratt{border-color:#2f8a4a;background:#e3f5e8;color:#14361f}',
        '.quiz-svar button.fel{border-color:#b83a3a;background:#fbe4e4;color:#4a1414}',
        '.quiz-svar button:disabled{cursor:default}',
        '.quiz-poang{font-size:44px;font-weight:900;text-align:center;margin:6px 0 0}',
        '.quiz-under{text-align:center;color:var(--text-dim,#5c727c);margin-bottom:10px}',
        '.quiz-kul{text-align:center;font-size:16px;font-weight:700;line-height:1.4;margin:4px 8px 14px}',
        '.quiz-namn{width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:2px solid var(--kant,#d8e3e6);background:var(--yta,#fff);color:var(--text,#14272e);font-size:16px}',
        '.quiz-fel{color:var(--error-text,#9b2828);font-size:14px;margin-top:6px;min-height:1em}',
        '.quiz-flikar{display:flex;gap:6px;margin:14px 0 8px}',
        '.quiz-flikar button{flex:1;padding:8px;border-radius:10px;border:1px solid var(--kant,#d8e3e6);background:var(--yta,#fff);color:var(--text,#14272e);font-weight:700;cursor:pointer}',
        '.quiz-flikar button.aktiv{background:var(--accent,#226f71);color:var(--accent-text,#fff);border-color:var(--accent,#226f71)}',
        '.quiz-lista{list-style:none;margin:0;padding:0}',
        '.quiz-lista li{display:flex;justify-content:space-between;gap:10px;padding:8px 4px;border-bottom:1px solid var(--kant,#d8e3e6);font-size:15px}',
        '.quiz-lista li.jag{font-weight:800;color:var(--accent,#226f71)}',
        '.quiz-lista li span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.quiz-tom{color:var(--text-dim,#5c727c);padding:10px 4px;font-size:14px}'
    ].join('\n');
    document.head.appendChild(css);

    // ---- frågorna ----
    function blanda(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function valj(a, n, utom) {
        var ut = [], sett = {};
        (utom || []).forEach(function (x) { sett[x] = 1; });
        blanda(a.slice()).some(function (x) { if (!sett[x]) { sett[x] = 1; ut.push(x); } return ut.length >= n; });
        return ut;
    }
    function kortNamn(n) { n = String(n || '').replace(/^[\s,.;:\-]+/, '').trim(); return n.length > 70 ? n.slice(0, 68) + '…' : n; }
    function riktig(p) { return typeof ärRiktigPlats === 'function' ? ärRiktigPlats(p) : /^[A-Z]-\d{2}-\d{2}-\d{2}$/.test(p || ''); }

    function byggFragor() {
        var data = (typeof lagerData !== 'undefined' && lagerData) ? lagerData : [];
        var pool = data.filter(function (a) { return a && a.namn && riktig(a.plats); });
        if (pool.length < 20) return null;
        var namnUnik = {}, platsUnik = {};
        pool.forEach(function (a) { namnUnik[a.namn] = (namnUnik[a.namn] || 0) + 1; platsUnik[a.plats] = (platsUnik[a.plats] || 0) + 1; });
        pool = pool.filter(function (a) { return namnUnik[a.namn] === 1 && platsUnik[a.plats] === 1; });
        var allaPlatser = pool.map(function (a) { return a.plats; });
        var allaNamn = pool.map(function (a) { return a.namn; });
        var medBild = (typeof BILDLISTA !== 'undefined' && BILDLISTA && BILDLISTA.t) ? pool.filter(function (a) { return BILDLISTA.t.has(String(a.artnr)); }) : [];
        var medRef = pool.filter(function (a) { return a.lev_artnr && String(a.lev_artnr).length >= 4 && String(a.lev_artnr) !== String(a.artnr); });
        var anvanda = {};
        function ny(lista) {
            for (var f = 0; f < 50; f++) { var a = lista[Math.floor(Math.random() * lista.length)]; if (a && !anvanda[a.artnr]) { anvanda[a.artnr] = 1; return a; } }
            return lista[0];
        }
        // svåra platser: hellre samma hylla (bokstav) som rätt svar
        function narPlatser(ratt) {
            var samma = allaPlatser.filter(function (p) { return p[0] === ratt[0] && p !== ratt; });
            var v = valj(samma, 3, [ratt]);
            return v.length === 3 ? v : valj(allaPlatser, 3, [ratt]);
        }
        var typer = ['plats', 'plats', 'plats', 'artikel', 'artikel', 'ref'];
        var bilder = Math.min(3, medBild.length >= 4 ? 3 : 0);
        for (var b = 0; b < bilder; b++) typer.push('bild');
        var vecka = veckoFragor(veckoData).slice(0, VECKOFRAGOR);
        var antal = FRAGOR - 1 - vecka.length;
        while (typer.length < antal) typer.push('plats');
        typer = blanda(typer).slice(0, antal);
        if (!medRef.length) typer = typer.map(function (t) { return t === 'ref' ? 'plats' : t; });
        var ut = typer.map(function (t) {
            var a;
            if (t === 'plats') {
                a = ny(pool);
                return { typ: 'plats', fraga: 'Var står den?', del: kortNamn(a.namn), svar: blanda([a.plats].concat(narPlatser(a.plats))), ratt: a.plats };
            }
            if (t === 'artikel') {
                a = ny(pool);
                return { typ: 'artikel', fraga: 'Vilken artikel står på ' + a.plats + '?', svar: blanda([a.namn].concat(valj(allaNamn, 3, [a.namn]))).map(kortNamn), ratt: kortNamn(a.namn) };
            }
            if (t === 'ref') {
                a = ny(medRef);
                return { typ: 'ref', fraga: 'Vilken artikel har REF ' + a.lev_artnr + '?', svar: blanda([a.namn].concat(valj(allaNamn, 3, [a.namn]))).map(kortNamn), ratt: kortNamn(a.namn) };
            }
            a = ny(medBild);
            var andra = valj(medBild.map(function (x) { return x.namn; }), 3, [a.namn]);
            if (andra.length < 3) andra = valj(allaNamn, 3, [a.namn]);
            return { typ: 'bild', fraga: 'Vad är det här?', bild: 'bilder/' + encodeURIComponent(a.artnr) + '_thumb.webp', svar: blanda([a.namn].concat(andra)).map(kortNamn), ratt: kortNamn(a.namn) };
        });
        ut = blanda(ut.concat(vecka));
        ut.push(bonus(data, pool, medBild));
        return ut;
    }
    // ---- frågor om den pågående veckan (quiz.json) ----
    function steg(n) { return n < 30 ? 1 : n < 60 ? 5 : n < 300 ? 10 : n < 1500 ? 50 : 100; }
    // felsvaren ligger olika mycket över och under, så att rätt svar inte alltid är det näst minsta (Pelle 2026-12-26)
    var FAKTORER = [[1.4, 1.9, 2.6], [0.55, 1.5, 2.1], [0.35, 0.6, 1.5], [0.3, 0.5, 0.72], [1.3, 1.7, 2.3], [0.45, 1.4, 1.9], [0.5, 0.75, 1.4], [0.4, 0.6, 0.8]];
    function ungefar(n) {                   // rätt svar avrundat och tre felsvar en bit ifrån
        var st = steg(n), r = Math.max(st, Math.round(n / st) * st), alt = [r], f = FAKTORER[Math.floor(Math.random() * FAKTORER.length)].concat([0.75, 1.3, 2.8]);
        for (var i = 0; i < f.length && alt.length < 4; i++) { var x = Math.max(st, Math.round(r * f[i] / st) * st); if (alt.indexOf(x) < 0) alt.push(x); }
        for (var k = 1; alt.length < 4; k++) if (alt.indexOf(r + k * st) < 0) alt.push(r + k * st);
        var fmt = function (x) { return (st > 1 ? 'Ungefär ' : '') + x.toLocaleString('sv-SE'); };
        return { svar: alt.sort(function (a, b) { return a - b; }).map(fmt), ratt: fmt(r) };
    }
    function stor(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
    function hela(dag, till) {              // veckodagar före i dag (i dag pågår)
        var idag = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'][new Date(till + 'T12:00:00').getDay()];
        var i = (dag || []).findIndex(function (x) { return x[0] === idag; });
        return i < 0 ? (dag || []).slice() : dag.slice(0, i);
    }
    function flestDag(dag) {                // vilken dag hade flest (bara om det finns 4 hela dagar och en klar etta)
        if (!dag || dag.length < 4) return null;
        var d = dag.slice(-4), s = d.slice().sort(function (a, b) { return b[1] - a[1]; });
        if (!s[0][1] || s[0][1] === s[1][1]) return null;
        return { svar: d.map(function (x) { return stor(x[0]); }), ratt: stor(s[0][0]) };
    }
    function veckoFragor(v) {
        if (!v) return [];
        var f = [], q = function (fraga, s) { if (s) f.push({ typ: 'vecka', del: 'Den här veckan', fraga: fraga, svar: s.svar, ratt: s.ratt }); };
        var g = v.gd, b = v.best, till = v.till;
        if (g && g.topp && g.topp.length >= 4 && g.topp[0][1] > g.topp[1][1]) {
            var andra = blanda(g.topp.slice(1)).slice(0, 3).map(function (x) { return x[0]; });
            q('Vilken grunddukning har plockats mest?', { svar: blanda([g.topp[0][0]].concat(andra)), ratt: g.topp[0][0] });
        }
        if (g && g.tot >= 20) q('Ungefär hur många grunddukningar har plockats?', ungefar(g.tot));
        if (g) q('Vilken dag plockades flest grunddukningar?', flestDag(hela(g.dag, till)));
        if (b && b.mottagna >= 10) q('Ungefär hur många beställningar har tagits emot?', ungefar(b.mottagna));
        if (b && b.i_tid != null) {
            var r = b.i_tid, alt = [r];
            [-27, -14, 12, -41, 23].forEach(function (d) { var x = Math.min(100, Math.max(0, r + d)); if (alt.length < 4 && alt.indexOf(x) < 0) alt.push(x); });
            if (alt.length === 4) q('Hur stor andel av beställningarna som kommit fram kom i tid?', { svar: alt.sort(function (a, b) { return a - b; }).map(function (x) { return x + ' %'; }), ratt: r + ' %' });
        }
        if (v.pci && v.pci.dagar >= 3) {
            var opts = [v.pci.avlasta].concat(blanda(Array.from({ length: v.pci.dagar + 1 }, function (_, i) { return i; }).filter(function (i) { return i !== v.pci.avlasta; })).slice(0, 3));
            q('Hur många av veckans vardagar före i dag har PCI/PACE-förrådet lästs av?', { svar: opts.sort(function (a, b) { return a - b; }).map(String), ratt: String(v.pci.avlasta) });
        }
        if (v.gr && v.gr.salar >= 10) {
            var hd = hela(v.gr.dag, till).filter(function (x) { return x[1] > 0; });
            if (hd.length) {
                var dg = hd[Math.floor(Math.random() * hd.length)], n = dg[1], al = [n];
                [-2, -4, 3, -6, 1, -1].forEach(function (d) { var x = n + d; if (al.length < 4 && x >= 0 && x <= v.gr.salar && al.indexOf(x) < 0) al.push(x); });
                q('Hur många av de ' + v.gr.salar + ' salarna (201–212, 401–412) lästes av i ' + dg[0] + 's?', { svar: al.sort(function (a, b) { return a - b; }).map(String), ratt: String(n) });
            }
        }
        if (v.et && v.et.tot >= 50) q('Ungefär hur många etiketter har skrivits ut?', ungefar(v.et.tot));
        if (v.sok && v.sok.tot >= 20) q('Ungefär hur många sökningar har gjorts i Lagersök?', ungefar(v.sok.tot));
        if (v.sok) q('Vilken dag söktes det mest i Lagersök?', flestDag(hela(v.sok.dag, till)));
        if (v.rest && v.rest.artiklar >= 3) q('Ungefär hur många artiklar är restade just nu?', ungefar(v.rest.artiklar));
        return blanda(f);
    }
    // sista frågan: något om hela förrådet, räknat ur databasen. Många slags frågor, några lite knasiga (Pelle 2026-12-26), så att
    // svaret inte går att lära sig utantill. Varje fråga räknas fram ur databasen; går en inte att ställa provas nästa.
    function storUngefar(n) {               // stora tal: två värdesiffror ('Ungefär 150 000')
        var avr = function (x) { var p = Math.pow(10, Math.max(0, String(Math.round(x)).length - 2)); return Math.max(p, Math.round(x / p) * p); };
        var r = avr(n), alt = [r];
        FAKTORER[Math.floor(Math.random() * FAKTORER.length)].concat([0.7, 1.3, 3.2]).forEach(function (f) { var x = avr(r * f); if (alt.length < 4 && alt.indexOf(x) < 0) alt.push(x); });
        var fmt = function (x) { return 'Ungefär ' + x.toLocaleString('sv-SE'); };
        return { svar: alt.sort(function (a, b) { return a - b; }).map(fmt), ratt: fmt(r) };
    }
    function bonus(data, pool, medBild) {
        pool = pool || data.filter(function (a) { return a && a.namn && riktig(a.plats); });
        var namn = data.filter(function (a) { return a && a.namn; }).map(function (a) { return String(a.namn); });
        var hyllor = {};
        data.forEach(function (a) { if (a && riktig(a.plats)) hyllor[a.plats[0]] = (hyllor[a.plats[0]] || 0) + 1; });
        var hyllLista = Object.keys(hyllor);
        var DEL = '🎲 Bonusfråga om hela förrådet';
        var B = function (fraga, s) { return s ? { typ: 'bonus', del: DEL, fraga: fraga, svar: s.svar, ratt: s.ratt } : null; };
        var raknaOrd = function (ord) { var re = new RegExp('(^|[^a-zåäö])' + ord, 'i'); return namn.filter(function (n) { return re.test(n); }).length; };
        var olika = function (lista, varde) {            // fyra med olika värden, största först i 'ratt'
            if (lista.length < 4) return null;
            for (var f = 0; f < 30; f++) {
                var ix = valj(lista.map(function (_, i) { return i; }), 4), v = ix.map(function (i) { return lista[i]; }), tal = v.map(varde);
                if (v.length === 4 && tal.every(function (x, i) { return tal.indexOf(x) === i; })) {
                    var i = tal.indexOf(Math.max.apply(null, tal));
                    return { v: v, ratt: v[i] };
                }
            }
            return null;
        };
        var gen = [
            function () {                                    // hur många på en slumpad hylla
                var h = hyllLista.filter(function (x) { return hyllor[x] >= 15; });
                if (!h.length) return null;
                var x = h[Math.floor(Math.random() * h.length)];
                return B('Hur många artiklar står på hylla ' + x + '?', ungefar(hyllor[x]));
            },
            function () {                                    // fyra slumpade hyllor
                var o = olika(hyllLista, function (x) { return hyllor[x]; });
                return o && B('Vilken av de här hyllorna har flest artiklar?', { svar: o.v.map(function (x) { return 'Hylla ' + x; }).sort(), ratt: 'Hylla ' + o.ratt });
            },
            function () {                                    // ett vanligt ord i namnen
                var ord = blanda(['handske', 'kompress', 'spruta', 'kateter', 'sutur', 'nål', 'tejp', 'förband', 'drapering', 'skalpell', 'slang',
                                  'filter', 'påse', 'rock', 'mössa', 'skydd', 'kanyl', 'tub', 'sond', 'clips', 'borste', 'duk']);
                for (var i = 0; i < ord.length; i++) { var n = raknaOrd(ord[i]); if (n >= 5) return B('Hur många artiklar har ”' + ord[i] + '” i namnet?', ungefar(n)); }
                return null;
            },
            function () {                                    // längst namn (knasig)
                var kort = pool.filter(function (a) { return a.namn.length <= 68; });
                var o = olika(kort, function (a) { return a.namn.trim().length; });
                return o && B('Vilken av de här artiklarna har längst namn?', { svar: blanda(o.v.map(function (a) { return kortNamn(a.namn); })), ratt: kortNamn(o.ratt.namn) });
            },
            function () {                                    // vilken bokstav börjar flest namn på
                var b = {};
                namn.forEach(function (n) { var c = n.trim().charAt(0).toUpperCase(); if (/[A-ZÅÄÖ]/.test(c)) b[c] = (b[c] || 0) + 1; });
                var l = Object.keys(b).sort(function (x, y) { return b[y] - b[x]; });
                if (l.length < 8 || b[l[0]] === b[l[1]]) return null;
                return B('Vilken bokstav börjar flest artikelnamn på?', { svar: [l[0]].concat(valj(l.slice(1, 12), 3)).sort(), ratt: l[0] });
            },
            function () {                                    // alla namn efter varandra (knasig)
                var tecken = namn.reduce(function (s, n) { return s + n.length; }, 0);
                return tecken > 1000 ? B('Om alla artikelnamn skrevs efter varandra – ungefär hur många bokstäver och tecken blir det?', storUngefar(tecken)) : null;
            },
            function () {                                    // vanligaste ordet
                var o = {};
                namn.forEach(function (n) {
                    var sett = {};
                    (n.toLowerCase().match(/[a-zåäöé]{5,}/g) || []).forEach(function (w) { if (!sett[w]) { sett[w] = 1; o[w] = (o[w] || 0) + 1; } });
                });
                var l = Object.keys(o).sort(function (x, y) { return o[y] - o[x]; });
                if (l.length < 20 || o[l[0]] === o[l[1]]) return null;
                return B('Vilket ord finns i flest artikelnamn?', { svar: blanda([l[0]].concat(valj(l.slice(4, 25), 3))).map(stor), ratt: stor(l[0]) });
            },
            function () {                                    // storlekar
                var st = blanda(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
                for (var i = 0; i < st.length; i++) {
                    var re = new RegExp('(^|[^A-Za-z])' + st[i] + '([^A-Za-z]|$)'), n = namn.filter(function (x) { return re.test(x); }).length;
                    if (n >= 4) return B('Hur många artiklar har storlek ' + st[i] + ' i namnet?', ungefar(n));
                }
                return null;
            },
            function () {                                    // bilder
                return medBild && medBild.length >= 20 ? B('Ungefär hur många artiklar har en bild i Lagersök?', ungefar(medBild.length)) : null;
            },
            function () {                                    // långa namn (knasig)
                var n = namn.filter(function (x) { return x.length > 50; }).length;
                return n >= 5 ? B('Hur många artiklar har ett namn som är längre än 50 tecken?', ungefar(n)) : null;
            },
            function () {                                    // störst förpackning (när databasen har förpackningen)
                var med = pool.filter(function (a) { return parseInt(a.fp, 10) > 0 && a.namn.length <= 68; });
                if (med.length < 8) return null;
                var o = olika(med, function (a) { return parseInt(a.fp, 10); });
                return o && B('Vilken av de här kommer i störst förpackning?', { svar: blanda(o.v.map(function (a) { return kortNamn(a.namn); })), ratt: kortNamn(o.ratt.namn) });
            },
            function () {                                    // hela databasen
                return B('Hur många artiklar finns i Lagersök?', storUngefar(data.length));
            }
        ];
        var ordning = blanda(gen.slice());
        for (var i = 0; i < ordning.length; i++) {
            try { var q = ordning[i](); if (q && q.svar && q.svar.length === 4 && q.svar.indexOf(q.ratt) >= 0) return q; } catch (e) {}
        }
        return gen[gen.length - 1]();
    }

    if (/[?&]quiztest/.test(location.search)) window.__quizBonus = function () { var d = lagerData || []; return bonus(d, null, []); };   // för prov

    // ---- rutan ----
    var lager, ruta, knapp, spel = null, timer = null, senast = null, flik = 'vecka';
    function bygg() {
        if (lager) return;
        lager = document.createElement('div');
        lager.className = 'quiz-lager'; lager.hidden = true;
        lager.innerHTML = '<div class="quiz-ruta" role="dialog" aria-modal="true" aria-labelledby="quizRubrik"></div>';
        lager.addEventListener('click', function (e) { if (e.target === lager && !(spel && spel.pagar)) stang(); });
        document.body.appendChild(lager);
        ruta = lager.firstChild;
    }
    function topp(rubrik, stangbar) {
        return '<div class="quiz-topp"><h2 id="quizRubrik">' + rubrik + '</h2>' + (stangbar === false ? '' : '<button type="button" class="quiz-stang" data-q="stang" aria-label="Stäng">✕</button>') + '</div>';
    }
    function oppna() { bygg(); lager.hidden = false; start(); hamtaVecka(); }
    var veckoData = null;
    function hamtaVecka() {
        fetch(URL_V + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) { veckoData = d && d.vecka === isoVecka(sthlm().dag) ? d : null; }).catch(function () {});
    }
    function isoVecka(dag) {
        var p = dag.split('-'), t = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])), vd = t.getUTCDay() || 7;
        t.setUTCDate(t.getUTCDate() + 4 - vd);
        var ar = t.getUTCFullYear();
        return ar + '-V' + String(Math.ceil(((t - Date.UTC(ar, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0');
    }
    function stang() { clearInterval(timer); spel = null; if (lager) lager.hidden = true; }

    function start() {
        clearInterval(timer); spel = null;
        ruta.innerHTML = topp('🏆 Fredagsquiz') +
            '<p class="quiz-info">' + FRAGOR + ' frågor om förrådet. Du har 15 sekunder på dig per fråga – ju snabbare rätt svar, desto fler poäng (högst 100 per fråga). ' +
            'Några frågor gäller den här veckan. Spela hur många gånger du vill: ditt bästa resultat i veckan räknas. Öppet fredagar 12–20.</p>' +
            '<button type="button" class="quiz-stor" data-q="spela">Starta</button>' +
            '<button type="button" class="quiz-stor sek" data-q="lista">Topplistan</button>' +
            (TEST && !oppet() ? '<p class="quiz-info">Provläge: resultatet skickas inte.' + (sthlm().dag < FRAN ? ' Quizet öppnar fredagen 1 januari 2027.' : '') + '</p>' : '');
    }
    function spela() {
        var f = byggFragor();
        if (!f) { ruta.innerHTML = topp('🏆 Fredagsquiz') + '<p class="quiz-info">Databasen är inte inläst än. Försök igen om en stund.</p>'; return; }
        spel = { fragor: f, i: 0, poang: 0, ratt: 0, pagar: true, dag: sthlm().dag, typer: {} };
        rakna({ steg: 'start' });
        // förladda bilderna
        f.forEach(function (q) { if (q.bild) { var im = new Image(); im.src = q.bild; } });
        visaFraga();
    }
    function visaFraga() {
        var q = spel.fragor[spel.i];
        ruta.innerHTML = topp('Fråga ' + (spel.i + 1) + ' av ' + FRAGOR) +
            '<div class="quiz-rad"><span>' + spel.poang + ' poäng</span><span id="quizSek">' + SEK + ' s</span></div>' +
            '<div class="quiz-tid"><i id="quizStapel"></i></div>' +
            (q.bild ? '<img class="quiz-bild" src="' + esc(q.bild) + '" alt="">' : '') +
            '<p class="quiz-fraga' + (q.del && q.typ !== 'vecka' ? ' med-del' : ' liten-del') + '">' + (q.del ? '<small>' + esc(q.del) + '</small><span class="q">' + esc(q.fraga) + '</span>' : esc(q.fraga)) + '</p>' +
            '<div class="quiz-svar">' + q.svar.map(function (s, n) { return '<button type="button" data-svar="' + n + '">' + esc(s) + '</button>'; }).join('') + '</div>';
        var t0 = Date.now();
        spel.t0 = t0; spel.svarat = false;
        clearInterval(timer);
        timer = setInterval(function () {
            var kvar = Math.max(0, SEK - (Date.now() - t0) / 1000);
            var st = document.getElementById('quizStapel'), sk = document.getElementById('quizSek');
            if (st) st.style.width = (kvar / SEK * 100) + '%';
            if (sk) sk.textContent = Math.ceil(kvar) + ' s';
            if (kvar <= 0) svara(-1);
        }, 100);
    }
    function svara(n) {
        if (!spel || spel.svarat) return;
        spel.svarat = true; clearInterval(timer);
        var q = spel.fragor[spel.i], sek = (Date.now() - spel.t0) / 1000;
        var knappar = ruta.querySelectorAll('.quiz-svar button');
        var rattN = q.svar.indexOf(q.ratt);
        knappar.forEach(function (b, i) { b.disabled = true; if (i === rattN) b.classList.add('ratt'); else if (i === n) b.classList.add('fel'); });
        var ty = spel.typer[q.typ] = spel.typer[q.typ] || [0, 0];
        ty[1]++;
        if (n === rattN) {
            ty[0]++;
            spel.ratt++;
            spel.poang += Math.max(50, Math.round(MAX - 50 * Math.min(1, sek / SEK)));
        }
        setTimeout(function () {
            if (!spel) return;
            spel.i++;
            if (spel.i < FRAGOR) visaFraga(); else klar();
        }, n === rattN ? 900 : 1800);
    }
    // kommentar efter antal rätt (Pelle 2026-12-25), en av flera på måfå
    var KOMMENTARER = [
        [12, ['Fullt hus! Du ÄR förrådet. 🏆', 'Tolv av tolv. Har du sovit på hyllan?', 'Perfekt! Lagersök kan ta ledigt i dag.', 'Felfritt. Skåpen bugar när du går förbi.']],
        [10, ['Nästan perfekt – en liten restnotering bara.', 'Så nära! Resten var säkert felmärkt.', 'Grymt! Du hittar i förrådet med förbundna ögon.']],
        [8, ['Riktigt bra! Du hittar oftare än du letar.', 'Stabilt. Ungefär som en full GD-vagn.', 'Snyggt jobbat! Lite finputs, sen är du quizmästare.']],
        [6, ['Godkänt! Men kanske ett varv till i förrådet?', 'Halvvägs där – som en delleverans.', 'Helt okej. Hyllorna är lite förvånade, men nöjda.']],
        [3, ['Hmm, är du ny här? Välkommen! 👋', 'Några rätt – resten är restnoterade.', 'Det där var en promenad i fel gång. Försök igen!']],
        [1, ['Lite rätt är bättre än inget. Lagersök hjälper dig gärna!', 'Ojdå. Har någon flyttat alla hyllor?', 'Förrådet är stort. Nästa vecka sitter det!']],
        [0, ['Noll rätt – det kräver nästan skicklighet. 😄', 'Inga rätt, men full poäng för modet!', 'Du har uppenbarligen bättre saker för dig än att memorera hyllplatser.']]
    ];
    function kommentar(ratt) {
        for (var i = 0; i < KOMMENTARER.length; i++) if (ratt >= KOMMENTARER[i][0]) { var k = KOMMENTARER[i][1]; return k[Math.floor(Math.random() * k.length)]; }
        return '';
    }
    function klar() {
        spel.pagar = false;
        rakna({ steg: 'slut', ratt: spel.ratt, poang: spel.poang, typer: spel.typer });
        var namn = las('quizNamn');
        var stangt = !oppet();
        ruta.innerHTML = topp('Klart!') +
            '<div class="quiz-poang">' + spel.poang + '</div>' +
            '<div class="quiz-under">poäng · ' + spel.ratt + ' av ' + FRAGOR + ' rätt</div>' +
            '<p class="quiz-kul">' + esc(kommentar(spel.ratt)) + '</p>' +
            (stangt ? '<p class="quiz-info">' + (TEST ? 'Provläge: resultatet skickas inte.' : 'Quizet har stängt för i dag, så resultatet kommer inte med på listan.') + '</p>' +
                '<button type="button" class="quiz-stor" data-q="spela">Spela igen</button>' :
            '<label class="quiz-info" for="quizNamn">Ditt namn på topplistan (förnamn eller smeknamn):</label>' +
            '<input id="quizNamn" class="quiz-namn" maxlength="20" autocomplete="off" value="' + esc(namn) + '">' +
            '<div class="quiz-fel" id="quizFel"></div>' +
            '<button type="button" class="quiz-stor" data-q="skicka">Skicka till topplistan</button>' +
            '<button type="button" class="quiz-stor sek" data-q="spela">Spela igen utan att skicka</button>');
    }
    function skicka() {
        var f = document.getElementById('quizNamn'), fel = document.getElementById('quizFel');
        var namn = (f.value || '').replace(/\s+/g, ' ').trim().slice(0, 20);
        if (!namn) { fel.textContent = 'Skriv ett namn.'; return; }
        spara('quizNamn', namn);
        var b = ruta.querySelector('[data-q="skicka"]'); b.disabled = true; b.textContent = 'Skickar…';
        fetch(URL_Q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ namn: namn, poang: spel.poang, ratt: spel.ratt, dag: spel.dag }) })
            .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
            .then(function (s) {
                if (!s.ok) { fel.textContent = s.j.error || 'Kunde inte skicka.'; b.disabled = false; b.textContent = 'Skicka till topplistan'; return; }
                visaLista({ vecka: s.j.vecka, topp: s.j.topp, plats: s.j.plats });
            })
            .catch(function () { fel.textContent = 'Ingen anslutning – försök igen.'; b.disabled = false; b.textContent = 'Skicka till topplistan'; });
    }
    function visaLista(direkt) {
        ruta.innerHTML = topp('🏆 Topplistan') + '<p class="quiz-tom">Hämtar…</p>';
        var klart = function (d) {
            senast = d;
            var jag = las('quizNamn').toLowerCase();
            var rad = function (namn, hoger, i) { return '<li' + (namn.toLowerCase() === jag ? ' class="jag"' : '') + '><span>' + (i + 1) + '. ' + esc(namn) + '</span><span>' + hoger + '</span></li>'; };
            var vecka = (d.topp || []).map(function (r, i) { return rad(r.namn, r.poang + ' p', i); }).join('');
            var ar = (d.ar || []).map(function (r, i) { return rad(r.namn, r.vinster + (r.vinster === 1 ? ' vinst' : ' vinster'), i); }).join('');
            ruta.innerHTML = topp('🏆 Topplistan') +
                (direkt && direkt.plats ? '<p class="quiz-info">Du kom på plats ' + direkt.plats + ' den här veckan.</p>' : '') +
                (d.forra ? '<p class="quiz-info">Förra vinnaren: <b>' + esc(d.forra.namn) + '</b> (' + d.forra.poang + ' p, vecka ' + esc(String(d.forra.vecka).slice(-2)) + ')</p>' : '') +
                '<div class="quiz-flikar"><button type="button" data-flik="vecka"' + (flik === 'vecka' ? ' class="aktiv"' : '') + '>Veckan</button>' +
                '<button type="button" data-flik="ar"' + (flik === 'ar' ? ' class="aktiv"' : '') + '>Quizmästare ' + esc(String(d.vecka || '').slice(0, 4)) + '</button></div>' +
                (flik === 'vecka' ? (vecka ? '<ol class="quiz-lista">' + vecka + '</ol>' : '<p class="quiz-tom">Ingen har spelat den här veckan än.</p>') :
                    (ar ? '<ol class="quiz-lista">' + ar + '</ol>' : '<p class="quiz-tom">Flest veckovinster under året. Ingen vinnare än.</p>')) +
                '<button type="button" class="quiz-stor" data-q="spela">' + (spel ? 'Spela igen' : 'Spela') + '</button>';
        };
        fetch(URL_Q).then(function (r) { return r.json(); }).then(klart)
            .catch(function () { if (senast) klart(senast); else ruta.innerHTML = topp('🏆 Topplistan') + '<p class="quiz-tom">Kunde inte hämta topplistan (ingen anslutning?).</p>'; });
    }
    document.addEventListener('click', function (e) {
        if (!lager || lager.hidden || !lager.contains(e.target)) return;
        var t = e.target.closest('[data-q],[data-svar],[data-flik]');
        if (!t) return;
        if (t.dataset.svar != null) return svara(+t.dataset.svar);
        if (t.dataset.flik) { flik = t.dataset.flik; return visaLista(); }
        var q = t.dataset.q;
        if (q === 'stang') stang();
        else if (q === 'spela') spela();
        else if (q === 'lista') visaLista();
        else if (q === 'skicka') skicka();
    });
    document.addEventListener('keydown', function (e) {
        if (!lager || lager.hidden) return;
        if (e.key === 'Escape' && !(spel && spel.pagar)) stang();
        if (e.key === 'Enter' && e.target && e.target.id === 'quizNamn') skicka();
        if (spel && spel.pagar && !spel.svarat && /^[1-4]$/.test(e.key)) svara(+e.key - 1);
    });

    // ---- knappen: syns fredagar 07–20, kollas varje minut ----
    function knappVisa() {
        if (!knapp) {
            var c = document.querySelector('.container');
            if (!c) return;
            knapp = document.createElement('button');
            knapp.type = 'button'; knapp.className = 'quiz-knapp'; knapp.id = 'quizKnapp';
            knapp.setAttribute('aria-label', 'Fredagsquiz'); knapp.title = 'Fredagsquiz – öppet fredagar 12–20';
            knapp.innerHTML = '<span aria-hidden="true">🏆</span>';
            knapp.addEventListener('click', oppna);
            c.appendChild(knapp);
        }
        knapp.hidden = !(oppet() || TEST);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', knappVisa); else knappVisa();
    setInterval(knappVisa, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) knappVisa(); });
    window.quizOppna = oppna;
})();
