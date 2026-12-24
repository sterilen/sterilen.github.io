// Export av statistiksidorna till Excel (.xlsx) och PDF (via utskrift).
// Excel: ett blad "Översikt" med nyckeltalen (korten med stora siffror), sedan ett blad per tabell, diagram och lista på sidan.
// Diagram och listor anmäler sina siffror med exportRegistrera(element, rader) när de ritas; tabellerna läses direkt ur sidan.
// Excel-filen skapas helt i webbläsaren (ingen fil hämtas från nätet).
const EXPORT_DATA = new Map();      // element -> {rader: [[etikett, värde], …], kolumner: ['Etikett', 'Värde']}

function exportRegistrera(el, rader, kolumner) {
  if (el) EXPORT_DATA.set(el, { rader: rader.map(r => [r[0], r[1]]), kolumner: kolumner || ['', 'Antal'] });
}

function _exportRubrik(el) {
  // närmaste rubrik ovanför elementet inom samma kort (h2/h3 eller fet rubrikrad)
  let n = el;
  for (let varv = 0; n && varv < 6; varv++) {
    let s = n.previousElementSibling;
    while (s) {
      const h = s.matches && s.matches('h1,h2,h3,.dim[style*="font-weight:700"]') ? s : (s.querySelector ? s.querySelector('h2,h3') : null);
      if (h && h.textContent.trim()) {   // utan etiketter i rubriken (t.ex. "bokslut" på årsöversikten)
        const c = h.cloneNode(true); c.querySelectorAll('.bokslut, .etikett, .badge, small').forEach(x => x.remove());
        return (c.textContent.trim() || h.textContent.trim()).replace(/\s+/g, ' ');
      }
      s = s.previousElementSibling;
    }
    n = n.parentElement;
  }
  return 'Data';
}

function _exportSynlig(el) { return !!(el.offsetParent || el.getClientRects().length); }

function _exportBlad() {
  const blad = [];
  // 1. Nyckeltal: kort med en stor siffra
  const tal = [];
  document.querySelectorAll('.kort .stor').forEach(s => {
    if (!_exportSynlig(s)) return;
    const k = s.closest('.kort'), under = [...k.querySelectorAll('.under')].map(u => u.textContent.trim()).filter(Boolean);
    tal.push([under[0] || '', s.textContent.trim(), under.slice(1).join(' · ')]);
  });
  if (tal.length) blad.push(['Översikt', [['Nyckeltal', 'Värde', 'Kommentar'], ...tal]]);
  // 2. Tabeller
  document.querySelectorAll('table').forEach(t => {
    if (!_exportSynlig(t)) return;
    const rader = [...t.rows].map(r => [...r.cells].map(c => {
      const txt = c.cloneNode(true); txt.querySelectorAll('.andring').forEach(a => a.remove());
      return txt.textContent.replace(/\s+/g, ' ').trim();
    }));
    if (rader.length) blad.push([_exportRubrik(t), rader]);
  });
  // 3. Diagram och listor som anmält sina siffror
  EXPORT_DATA.forEach((d, el) => {
    if (!el.isConnected || !_exportSynlig(el) || !d.rader.length) return;
    blad.push([_exportRubrik(el), [d.kolumner, ...d.rader]]);
  });
  return blad;
}

function _exportTal(v) {
  if (typeof v !== 'string') return v;
  const s = v.replace(/ | /g, ' ').trim();
  if (/^-?\d{1,3}( \d{3})*(,\d+)?$/.test(s) || /^-?\d+(,\d+)?$/.test(s)) return Number(s.replace(/ /g, '').replace(',', '.'));
  return v;
}

// ---- egen liten xlsx-skrivare (inget bibliotek från nätet: fungerar även där CDN:er är spärrade) ----
const _crcTab = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function _crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = _crcTab[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function _zip(filer) {       // [[namn, text]] -> Blob (zip utan komprimering)
  const enc = new TextEncoder(), delar = [], central = []; let pos = 0;
  const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
  for (const [namn, text] of filer) {
    const n = enc.encode(namn), d = enc.encode(text), crc = _crc32(d);
    const hdr = [0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)];
    delar.push(new Uint8Array(hdr), n, d);
    central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(d.length), ...u32(d.length),
      ...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(pos)]), n);
    pos += hdr.length + n.length + d.length;
  }
  const cLen = central.reduce((a, x) => a + x.length, 0);
  const slut = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(filer.length), ...u16(filer.length), ...u32(cLen), ...u32(pos), ...u16(0)]);
  return new Blob([...delar, ...central, slut], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const _xml = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
function _kol(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function _xlsx(blad) {     // [[namn, rader, fetRader(Set)]] -> Blob
  const fil = [];
  blad.forEach(([, rader, fet], b) => {
    const bredd = [];
    rader.forEach(r => r.forEach((v, c) => { bredd[c] = Math.min(60, Math.max(bredd[c] || 8, String(v == null ? '' : v).length + 2)); }));
    let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    if (bredd.length) x += '<cols>' + bredd.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    x += '<sheetData>';
    rader.forEach((r, i) => {
      const st = fet && fet.has(i) ? ' s="1"' : '';
      x += `<row r="${i + 1}">` + r.map((v, c) => {
        const ref = _kol(c) + (i + 1);
        if (v == null || v === '') return '';
        return typeof v === 'number' && isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${_xml(v)}</t></is></c>`;
      }).join('') + '</row>';
    });
    fil.push([`xl/worksheets/sheet${b + 1}.xml`, x + '</sheetData></worksheet>']);
  });
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return _zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      blad.map((_, b) => `<Override PartName="/xl/worksheets/sheet${b + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}"><sheets>` +
      blad.map(([n], b) => `<sheet name="${_xml(n)}" sheetId="${b + 1}" r:id="rId${b + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      blad.map((_, b) => `<Relationship Id="rId${b + 1}" Type="${ns}/worksheet" Target="worksheets/sheet${b + 1}.xml"/>`).join('') +
      `<Relationship Id="rId${blad.length + 1}" Type="${ns}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'],
    ...fil,
  ]);
}

async function exportExcel() {
  try {
    const namn = new Set();
    const titel = ((document.querySelector('.topp h1') || {}).textContent || document.title).trim();
    const info = [[titel], ['Exporterad ' + new Date().toLocaleString('sv-SE')]];
    const period = document.querySelector('.topp select');
    if (period && period.selectedIndex >= 0) info.push(['Val: ' + period.options[period.selectedIndex].text]);
    let blad = _exportBlad().map(([rubrik, rader]) => [rubrik, rader.map(r => r.map(_exportTal)), new Set([0])]);
    if (!blad.length) blad = [['Översikt', [['Inga siffror att exportera på sidan.']], new Set()]];
    blad = blad.map(([rubrik, rader, fet], i) => {
      let n = String(rubrik).replace(/[\[\]:*?\/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Blad';
      let m = n, k = 2; while (namn.has(m.toLowerCase())) m = n.slice(0, 26) + ' ' + k++;
      namn.add(m.toLowerCase());
      if (i === 0) { const f = new Set([0]); fet.forEach(x => f.add(x + info.length + 1)); return [m, info.concat([[]], rader), f]; }
      return [m, rader, fet];
    });
    const fil = titel.replace(/^Lagersök( Info)? – /, '').replace(/[^\wåäöÅÄÖ -]/g, '').trim().replace(/\s+/g, '_') + '_' + new Date().toISOString().slice(0, 10) + '.xlsx';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(_xlsx(blad)); a.download = fil;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) {
    alert('Kunde inte skapa Excel-filen (' + e.message + ').');
  }
}

function _exportRadFyll() {
  const r = document.getElementById('exportRad');
  // Tabellernas rubrikrad upprepas överst på varje utskriven sida (den måste ligga i thead).
  document.querySelectorAll('table').forEach(t => {
    if (t.tHead) return;
    const f = t.rows[0];
    if (f && f.cells.length && [...f.cells].every(c => c.tagName === 'TH')) t.createTHead().appendChild(f);
  });
  if (r && document.getElementById('utskriftInfo')) { r.textContent = ''; return; }   // sidan har en egen rad (statistiken)
  if (r) {
    const period = document.querySelector('.topp select');
    r.textContent = (period && period.selectedIndex >= 0 ? 'Val: ' + period.options[period.selectedIndex].text + ' · ' : '') + 'utskriven ' + new Date().toLocaleString('sv-SE');
  }
}
function exportPdf() { _exportRadFyll(); window.print(); }
window.addEventListener('beforeprint', _exportRadFyll);

function exportKnappar(efter) {
  const t = document.querySelector('.topp');
  if (!t || document.getElementById('exportExcel')) return;
  const html = '<button type="button" class="sek" id="exportExcel" onclick="exportExcel()" title="Ladda ner sidans siffror som Excel-fil">⬇ Excel</button>' +
    (document.getElementById('skrivUt') ? '' : '<button type="button" class="sek" id="exportPdf" onclick="exportPdf()" title="Skriv ut eller välj Spara som PDF">🖨 PDF</button>') +
    '<div class="utskriftinfo" id="exportRad"></div>';
  if (efter) efter.insertAdjacentHTML('afterend', html); else t.insertAdjacentHTML('beforeend', html);
}

// ---- Stapelvärden: håll musen över en stapel (dator) eller tryck på den (mobil), så visar en liten bubbla värdet direkt.
// Gäller staplar i SVG-diagram (<title> i stapeln, admin.js staplar) och kolumndiagram (.kol .c med title, statistik.html).
// Texten flyttas till data-tips första gången, så att webbläsarens egen (fördröjda) ruta inte visas ovanpå.
(function () {
  let bubbla = null, tid = null;
  const gom = () => { if (bubbla) bubbla.style.display = 'none'; };
  function tips(n) {
    if (n.dataset && n.dataset.tips) return n.dataset.tips;
    const t = n.querySelector && n.querySelector(':scope > title');
    if (t && t.textContent.trim()) { n.dataset.tips = t.textContent.trim(); t.remove(); return n.dataset.tips; }
    if (n.classList && n.classList.contains('c') && n.closest('.kol') && n.getAttribute('title')) {
      n.dataset.tips = n.getAttribute('title'); n.removeAttribute('title'); return n.dataset.tips;
    }
    return '';
  }
  function textFor(el, x) {
    for (let n = el, varv = 0; n && n !== document.body && varv < 5; n = n.parentNode, varv++) {
      if (n.nodeType !== 1) continue;
      const t = tips(n);
      if (t) return t;
    }
    const svg = el.closest && el.closest('svg');          // bredvid en låg stapel: stapeln vars mitt ligger närmast i sidled
    if (!svg) return '';
    svg.querySelectorAll('title').forEach(t => tips(t.parentNode));
    let bast = '', avst = 1e9;
    svg.querySelectorAll('[data-tips]').forEach(n => {
      const r = n.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x);
      if (d < avst && d <= Math.max(14, r.width)) { avst = d; bast = n.dataset.tips; }
    });
    return bast;
  }
  function visa(txt, x, y, ms) {
    if (!bubbla) {
      bubbla = document.createElement('div');
      bubbla.style.cssText = 'position:fixed;z-index:50;background:#0f172a;color:#fff;font:600 13px system-ui,sans-serif;padding:6px 10px;' +
        'border-radius:8px;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.25);max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      document.body.appendChild(bubbla);
      addEventListener('scroll', gom, { passive: true });
    }
    if (bubbla.textContent !== txt) bubbla.textContent = txt;
    bubbla.style.display = 'block';
    const r = bubbla.getBoundingClientRect();
    bubbla.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x - r.width / 2)) + 'px';
    bubbla.style.top = Math.max(6, y - r.height - 14) + 'px';
    clearTimeout(tid); if (ms) tid = setTimeout(gom, ms);
  }
  document.addEventListener('click', e => {                 // tryck (mobil) eller klick
    const txt = e.target.closest && e.target.closest('svg, .kol') ? textFor(e.target, e.clientX) : '';
    txt ? visa(txt, e.clientX, e.clientY, 4000) : gom();
  });
  document.addEventListener('mousemove', e => {             // hovring med mus
    if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;
    const txt = e.target.closest && e.target.closest('svg, .kol') ? textFor(e.target, e.clientX) : '';
    txt ? visa(txt, e.clientX, e.clientY, 0) : gom();
  }, { passive: true });
})();
