// diagram.js – diagrammen på webbsidorna (egen kod, inget bibliotek). Används av adminsidorna (före admin.js) och statistik.html.
// staplar(el, [[etikett, tal], …], färg, enhet, ljusSista = true, { medel: n, medelNamn })
// ytdiagram(el, [[etikett, tal], …], färg, enhet, ljusSista = true)
// minidiagram(el, [tal, …], färg, titel)
// Text för skärmläsare: rubriken på kortet och en sammanfattning av värdena (2026-12-19).
function _dgEtikett(el, varden, enhet, mx, imx, snitt) {
  const k = el.closest && el.closest('.kort, .ruta, section, div');
  const rub = (k && k.querySelector('h2, h3') && k.querySelector('h2, h3').textContent.trim()) || 'Diagram';
  if (!varden.length) return rub + ': inga värden';
  return `${rub}: ${varden.length} värden från ${varden[0][0]} till ${varden[varden.length - 1][0]}` +
    (mx > 0 ? `, högst ${_dgTal(mx)} ${enhet || ''} (${varden[imx][0]})` : '') + (snitt > 0 ? `, snitt ${_dgTal(snitt)}` : '') + '.';
}
function _dgEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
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
// Övergång mellan vyer (Pelle 2026-12-25): webbläsarens View Transitions (mjuk övertoning) där det finns och rörelse är tillåten, annars direkt.
const _dgRorelse = () => !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function overgang(fn) {                 // väntar högst 600 ms på en hämtning, så att sidan aldrig står still länge
  if (!document.startViewTransition || !_dgRorelse()) return fn();
  try { const vt = document.startViewTransition(() => Promise.race([Promise.resolve(fn()).catch(() => {}), new Promise(r => setTimeout(r, 600))]));
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(q => q && q.catch(() => {})); }   // ett nytt byte avbryter det förra: inget fel
  catch (e) { return fn(); }
}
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
  // Långa etiketter (t.ex. specialiteter på gd.html) som inte får plats bredvid varandra lutas i stället för att tryckas ihop (Pelle 2026-12-21)
  const kort = t => { t = String(t ?? ''); return t.length > 14 ? t.slice(0, 13) + '…' : t; };
  const etBredd = Math.max(0, ...varden.map(x => kort(x[0]).length)) * 6.3;
  const luta = Math.max(1, Math.ceil(34 / b)) === 1 && etBredd > b - 6;
  const NED = luta ? Math.ceil(etBredd * Math.sin(40 * Math.PI / 180)) + 16 : 24;
  let s = `<svg viewBox="0 0 ${W} ${H + NED}" width="${W}" height="${H + NED}" role="img" aria-label="${_dgEsc(_dgEtikett(el, varden, enhet, mx, imx, snitt))}" class="dg" style="display:block;max-width:100%;overflow:visible">` +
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
    if (luta) s += `<text x="${x + w / 2 + 4}" y="${H + 14}" text-anchor="end" font-size="11" fill="var(--dim)" transform="rotate(-40 ${x + w / 2 + 4} ${H + 14})">${_dgEsc(kort(et))}</text>`;
    else if ((n - 1 - i) % varannan === 0) s += `<text x="${x + w / 2}" y="${H + 16}" text-anchor="middle" font-size="11" fill="var(--dim)">${_dgEsc(et)}</text>`;
  });
  let medel = null;
  const mfarg = val.medelFarg || (/varn|d97706|orange/i.test(farg) ? 'var(--text)' : 'var(--varn)');   // linjen syns mot staplarna
  if (val.medel && tal.length > val.medel) {                    // glidande medel över val.medel staplar (pågående stapel räknas inte)
    medel = tal.map((_, i) => { if (i < val.medel - 1 || (ljusSista && i === tal.length - 1)) return null;
      const d = tal.slice(i - val.medel + 1, i + 1); return d.reduce((a, x) => a + x, 0) / d.length; });
    const pk = medel.map((m, i) => m == null ? null : [v + i * b + b / 2, yv(m)]).filter(Boolean);
    if (pk.length > 1) s += `<path d="${_dgMjuk(pk)}" fill="none" stroke="${mfarg}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="dg-linje"/>`;
  } else if (snitt > 0 && hela.length > 2) {
    const ys = yv(snitt);
    s += `<line x1="${v}" x2="${W}" y1="${ys}" y2="${ys}" stroke="var(--text)" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="6 4"/>`;
  }
  s += `<rect class="dg-yta" x="${v}" y="0" width="${W - v}" height="${H}" fill="transparent"/></svg>`;
  const sista = varden.length ? varden[varden.length - 1] : null;
  const rad = varden.length ? `<div class="dg-rad"><span class="dg-valt" hidden></span>` +
    (medel ? `<span><i class="dg-medel" style="border-top-color:${mfarg}"></i>medel ${val.medel} ${_dgEsc(val.medelNamn || 'dagar')} <b>${_dgTal(medel.filter(x => x != null).pop() || 0)}</b></span>` : '') +
    (snitt > 0 && hela.length > 2 ? `<span>${medel ? '' : '<i class="dg-snitt"></i>'}snitt <b>${_dgTal(snitt)}</b></span>` : '') +
    (mx > 0 ? `<span>högst <b>${_dgTal(mx)}</b> <small>${_dgEsc(varden[imx][0])}</small></span>` : '') +
    (sista && ljusSista ? `<span>pågår <b>${_dgTal(+sista[1] || 0)}</b> <small>${_dgEsc(sista[0])}</small></span>` : '') + `</div>` : '';
  el.innerHTML = rad + `<div class="dg-ram">${s}<div class="dg-tips" hidden></div></div>`;
  const svg = el.querySelector('svg'), tips = el.querySelector('.dg-tips'), ram = el.querySelector('.dg-ram');
  let aktiv = null;
  const visa = ev => {
    const rr = svg.getBoundingClientRect(), sk = W / rr.width, x = (ev.clientX - rr.left) * sk;
    const i = Math.floor((x - v) / b);
    if (i < 0 || i >= varden.length) { gom(); return; }
    if (aktiv) aktiv.classList.remove('dg-vald');
    aktiv = svg.querySelector(`path.stapel[data-i="${i}"]`); if (aktiv) aktiv.classList.add('dg-vald');
    _dgVisa(el, tips, ram, ev, varden[i][0], _dgTal(+varden[i][1] || 0), enhet, medel && medel[i] != null ? 'medel ' + _dgTal(medel[i]) : '',
      (v + i * b + b / 2) / sk, yv(+varden[i][1] || 0) / sk);
  };
  const gom = () => { tips.hidden = true; if (aktiv) aktiv.classList.remove('dg-vald'); aktiv = null; _dgValtBort(el); };
  svg.addEventListener('pointermove', visa);
  svg.addEventListener('pointerdown', visa);
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') gom(); });
  if (typeof exportRegistrera === 'function') exportRegistrera(el, varden, ['', enhet || 'Antal']);
}

// Det valda värdet: med mus en liten ljus ruta vid stapeln; vid tryck (telefon) i raden överst i stället, så att inget skymmer diagrammet.
function _dgVisa(el, tips, ram, ev, etikett, tal, enhet, extra, cx, cy) {
  const txt = `<small>${_dgEsc(etikett)}</small> <b>${tal}</b> ${_dgEsc(enhet || '')}${extra ? ` <small>· ${_dgEsc(extra)}</small>` : ''}`;
  if (ev.pointerType && ev.pointerType !== 'mouse') {
    tips.hidden = true;
    const p = el.querySelector('.dg-valt'); if (p) { p.innerHTML = txt; p.hidden = false; }
    el.classList.add('dg-harval');
    return;
  }
  tips.innerHTML = txt; tips.hidden = false;
  const rw = ram.clientWidth, tw = tips.offsetWidth;
  tips.style.left = Math.max(0, Math.min(rw - tw, cx - tw / 2)) + 'px';
  tips.style.top = Math.max(0, cy - tips.offsetHeight - 8) + 'px';
}
document.addEventListener('pointerdown', e => document.querySelectorAll('.dg-harval').forEach(el => {   // tryck utanför: tillbaka till raden
  if (el.contains(e.target)) return;
  _dgValtBort(el); el.querySelectorAll('.dg-vald').forEach(x => x.classList.remove('dg-vald'));
  el.querySelectorAll('.dg-lod').forEach(l => l.setAttribute('visibility', 'hidden'));
}));
function _dgValtBort(el) { const p = el.querySelector('.dg-valt'); if (p) p.hidden = true; el.classList.remove('dg-harval'); }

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
  let s = `<svg viewBox="0 0 ${W} ${H + 24}" width="${W}" height="${H + 24}" role="img" aria-label="${_dgEsc(_dgEtikett(el, varden, enhet, mx, imx, snitt))}" class="dg" style="display:block;max-width:100%;overflow:visible">` +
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
    if ((n - 1 - i) % varannan === 0) s += `<text x="${x}" y="${H + 16}" text-anchor="middle" font-size="11" fill="var(--dim)">${_dgEsc(varden[i][0])}</text>`;
  });
  s += `</svg>`;
  const sista = varden[n - 1];
  el.innerHTML = `<div class="dg-rad"><span class="dg-valt" hidden></span>` + (snitt > 0 && hela.length > 1 ? `<span>snitt <b>${_dgTal(snitt)}</b></span>` : '') +
    (mx > 0 ? `<span>högst <b>${_dgTal(mx)}</b> <small>${_dgEsc(varden[imx][0])}</small></span>` : '') +
    (ljusSista ? `<span>pågår <b>${_dgTal(+sista[1] || 0)}</b> <small>${_dgEsc(sista[0])}</small></span>` : '') + `</div>` +
    `<div class="dg-ram">${s}<div class="dg-tips" hidden></div></div>`;
  const svg = el.querySelector('svg'), tips = el.querySelector('.dg-tips'), ram = el.querySelector('.dg-ram'), lod = svg.querySelector('.dg-lod');
  const gom = () => { tips.hidden = true; _dgValtBort(el); lod.setAttribute('visibility', 'hidden'); svg.querySelectorAll('.dg-punkt.dg-vald').forEach(c => c.classList.remove('dg-vald')); };
  const visa = ev => {
    const rr = svg.getBoundingClientRect(), sk = W / rr.width, x = (ev.clientX - rr.left) * sk;
    const i = n > 1 ? Math.round((x - v - kant) / b) : 0;
    if (i < 0 || i >= n) { gom(); return; }
    svg.querySelectorAll('.dg-punkt.dg-vald').forEach(c => c.classList.remove('dg-vald'));
    const c = svg.querySelector(`.dg-punkt[data-i="${i}"]`); if (c) c.classList.add('dg-vald');
    lod.setAttribute('x1', xv(i)); lod.setAttribute('x2', xv(i)); lod.setAttribute('visibility', 'visible');
    _dgVisa(el, tips, ram, ev, varden[i][0], _dgTal(tal[i]), enhet, '', xv(i) / sk, yv(tal[i]) / sk - 4);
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
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="36" preserveAspectRatio="none" class="md" role="img" aria-label="${_dgEsc(titel || '')}">` +
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${farg}" stop-opacity=".28"/><stop offset="1" stop-color="${farg}" stop-opacity="0"/></linearGradient></defs>` +
    `<path d="${linje}L${px(tal.length - 1)},${H}L${px(0)},${H}Z" fill="url(#${id})"/>` +
    `<path d="${linje}" fill="none" stroke="${farg}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` +
    (titel ? `<title>${_dgEsc(titel)}</title>` : '') + `</svg>`;
}


// ---- Kalender (2026-12-19, samma stil på PCI/PACE, vagnarna och genomräckningen) ----
// kalender(el, o): o = { titel, ar, man, kolumner (5 = mån–fre, 7 = hela veckan), enhet ('vardagar avlästa'),
//   status(iso, Date) -> { k: 'ok' | 'nej' | 'gul' | 'gra', t: kort text i rutan, tips: text när man trycker },
//   forklaring: [[k, text], …], fran: 'ÅÅÅÅ-MM-DD' (första månaden man kan bläddra till), byt(ar, man) (anropas vid bläddring) }
// Rutorna: grönt/rött/gult med färgad vänsterkant, grått dämpat; i dag har blå ram. (Årsremsan borttagen 2026-12-20, Pelle.)
const _KAL_MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const _KAL_VD = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
function _kalIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function _kalVecka(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y) / 864e5 + 1) / 7); }
function _kalRakna(o, ar, man, tom) {         // [ok, räknade] för en månad, bara dagar t.o.m. tom
  let ok = 0, tot = 0; const d = new Date(ar, man, 1, 12);
  while (d.getMonth() === man) {
    const k = _kalIso(d);
    if (k <= tom && (o.kolumner === 7 || (d.getDay() > 0 && d.getDay() < 6))) { const s = o.status(k, d) || {}; if (s.k === 'ok') { ok++; tot++; } else if (s.k === 'nej' || s.k === 'gul') tot++; }
    d.setDate(d.getDate() + 1);
  }
  return [ok, tot];
}
function kalender(el, o) {
  el._kal = o; el.classList.add('kalv');
  const idag = _kalIso(new Date()), kol = o.kolumner || 7, forsta = new Date(o.ar, o.man, 1, 12), nasta = new Date(o.ar, o.man + 1, 1, 12);
  const rub = ['Mån', 'Tis', 'Ons', 'Tor', 'Fre', 'Lör', 'Sön'].slice(0, kol);
  let g = `<div class="kgrid k${kol}" style="grid-template-columns:30px repeat(${kol},minmax(0,1fr))"><div></div>` + rub.map(x => `<div class="h">${x}</div>`).join('');
  const m = new Date(forsta); m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  while (m < nasta) {
    const sistaKol = new Date(m); sistaKol.setDate(sistaKol.getDate() + kol - 1);
    if (sistaKol < forsta) { m.setDate(m.getDate() + 7); continue; }
    g += `<div class="v">v${_kalVecka(m)}</div>`;
    for (let i = 0; i < kol; i++) {
      const d = new Date(m); d.setDate(d.getDate() + i);
      if (d.getMonth() !== o.man) { g += '<div class="c tom"></div>'; continue; }
      const k = _kalIso(d), s = o.status(k, d) || { k: 'gra' };
      g += `<div class="c ${s.k}${k === idag ? ' idag' : ''}" data-k="${k}"${s.tips ? ` title="${_dgEsc(s.tips)}" tabindex="0"` : ''}><b>${d.getDate()}</b><small>${s.t ? _dgEsc(s.t) : '&nbsp;'}</small></div>`;
    }
    m.setDate(m.getDate() + 7);
  }
  g += '</div>';
  if (el._kalSteg) { g = g.replace('class="kgrid ', 'class="kgrid ' + (el._kalSteg > 0 ? 'kin-fram ' : 'kin-bak ')); el._kalSteg = 0; }   // glider in åt bläddringsriktningen
  const [ok, tot] = _kalRakna(o, o.ar, o.man, idag);
  const fm = o.fran ? (+o.fran.slice(0, 4)) * 12 + (+o.fran.slice(5, 7) - 1) : 0, n = new Date(), nu = o.ar * 12 + o.man;
  el.innerHTML = `<div class="kh"><h2>${_dgEsc(o.titel || '')}</h2><span class="chip"><b>${ok}</b> av ${tot} ${_dgEsc(o.enhet || '')}</span>` +
    `<div class="nav"><button type="button" class="sek" data-steg="-1" aria-label="Föregående månad"${nu <= fm ? ' disabled' : ''}>‹</button>` +
    `<button type="button" class="sek" data-steg="1" aria-label="Nästa månad"${nu >= n.getFullYear() * 12 + n.getMonth() ? ' disabled' : ''}>›</button></div></div>` +
    `<div class="kmanad">${_KAL_MAN[o.man]} ${o.ar}</div>` +
    `<div class="leg">${(o.forklaring || []).map(([k, t]) => `<span><i class="${k}"></i>${_dgEsc(t)}</span>`).join('')}<span><i class="idag"></i>i dag</span></div>` +
    g + `<div class="kdetalj" hidden></div>`;
  const byt = (ar, man) => { o.ar = ar; o.man = man; if (o.byt) o.byt(ar, man); kalender(el, o); };
  el.querySelectorAll('.nav button').forEach(b => b.onclick = () => { el._kalSteg = +b.dataset.steg; let mm = o.man + (+b.dataset.steg), aa = o.ar; if (mm < 0) { mm = 11; aa--; } if (mm > 11) { mm = 0; aa++; } byt(aa, mm); });
  const det = el.querySelector('.kdetalj');
  el.querySelectorAll('.c[title]').forEach(c => { const visa = () => { const d = new Date(c.dataset.k + 'T12:00:00');
    det.textContent = _KAL_VD[d.getDay()] + ' ' + d.getDate() + ' ' + _KAL_MAN[d.getMonth()] + ': ' + c.getAttribute('title'); det.hidden = false;
    el.querySelectorAll('.c.vald').forEach(x => x.classList.remove('vald')); c.classList.add('vald'); };
    c.onclick = visa; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); visa(); } }; });
  if (typeof exportRegistrera === 'function') {          // månadens dagar till Excel
    const rader = []; const d = new Date(o.ar, o.man, 1, 12);
    while (d.getMonth() === o.man) { const k = _kalIso(d), st = o.status(k, d) || {}; if (st.k !== 'gra') rader.push([k, st.t || '', st.tips || '']); d.setDate(d.getDate() + 1); }
    exportRegistrera(el.querySelector('.kgrid'), rader, ['Datum', 'Läge', 'Detaljer']);
  }
}
