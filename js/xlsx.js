/* Minimal .xlsx writer (stored zip + SpreadsheetML). No dependencies, works offline. */
(function (root) {
  'use strict';
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), d = f.data, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true);
      c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + d.length;
    }
    const cs = cen.reduce((s, a) => s + a.length, 0); const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(4, 0, true); e.setUint16(6, 0, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cs, true); e.setUint32(16, off, true); e.setUint16(20, 0, true);
    const all = [...parts, ...cen, new Uint8Array(e.buffer)]; const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
    let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
  }
  function colName(i) { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  const xesc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dserial = d => { const [y, m, dd] = d.split('-').map(Number); return (Date.UTC(y, m - 1, dd) - Date.UTC(1899, 11, 30)) / 864e5; };
  const XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  // cell: string | number | {date:'YYYY-MM-DD'} | {date, sys: 1} (written as that computer writes a date: a cell that is copied into another program) | {time:'HH:MM'} | {v, warn:true} | {v, fill:'y'|'r'|'c'|'o'}
  // | {v, s: {…}} (a look of its own: looks()) | {v, fx: 'A1+B1', s} (a formula, with the value it has now)
  // o: { head: the header row's index (0; -1: none), freeze: { r, c } (the rows above / columns left of the scroll), filter: false, grid: false (no lines), heights: { row index: points },
  //      merges: ['A1:E1'], links: [[cell, a place in the workbook]], tab: 'RRGGBB' (the tab's color), zoom: 85, wide: true (printed one page wide; 'P': upright), hide: [row indexes], state: 'veryHidden', lists: [[the cells, the list's range]] (a drop-down),
  //      btns: [{ at: [column, row] (from 0), w, h (points), text, f: 'RRGGBB', z: the letters' size, name, macro: the macro it runs | go: "'a sheet'!A1" }] }
  function sheetXml(rows, widths, rtl, o, look) {
    o = o || {}; const head = o.head || 0, fr = o.freeze || { r: head + 1, c: 0 };
    const nc = rows.reduce((m, r) => Math.max(m, r.length), 1), last = colName(nc - 1) + rows.length;
    let x = XH + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      (o.code || o.tab || o.wide ? `<sheetPr${o.code ? ` codeName="${o.code}"` : ''}>${o.tab ? `<tabColor rgb="FF${o.tab}"/>` : ''}${o.wide ? '<pageSetUpPr fitToPage="1"/>' : ''}</sheetPr>` : '') +
      `<dimension ref="A1:${last}"/>` + `<sheetViews><sheetView${o.grid === false ? ' showGridLines="0"' : ''}${o.zoom ? ` zoomScale="${o.zoom}" zoomScaleNormal="${o.zoom}"` : ''} workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}>${fr.r || fr.c ? `<pane${fr.c ? ` xSplit="${fr.c}"` : ''}${fr.r ? ` ySplit="${fr.r}"` : ''} topLeftCell="${colName(fr.c || 0)}${(fr.r || 0) + 1}" activePane="${fr.c && fr.r ? 'bottomRight' : fr.r ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`;
    if (widths && widths.length) x += '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    x += '<sheetData>'; const gone = new Set(o.hide || []);
    rows.forEach((row, ri) => {
      x += `<row r="${ri + 1}"${o.heights && o.heights[ri] ? ` ht="${o.heights[ri]}" customHeight="1"` : ''}${gone.has(ri) ? ' hidden="1"' : ''}>`;
      row.forEach((c, ci) => {
        if (c == null || c === '') return; const ref = colName(ci) + (ri + 1);
        let s = 0, v = c;
        if (c && typeof c === 'object' && 'v' in c) { v = c.v; if (c.warn) s = 3; if (c.fill === 'y') s = 4; if (c.fill === 'r') s = 5; if (c.fill === 'c') s = 6; if (c.fill === 'o') s = 7; if (c.s) s = look.of(c.s); if (c.fx) { x += `<c r="${ref}"${s ? ` s="${s}"` : ''}><f>${xesc(c.fx)}</f>${typeof v === 'number' && isFinite(v) ? `<v>${v}</v>` : ''}</c>`; return; } if (v == null || v === '') { if (s) x += `<c r="${ref}" s="${s}"/>`; return; } }
        if (ri === head) x += `<c r="${ref}" t="inlineStr" s="1"><is><t>${xesc(v)}</t></is></c>`;
        else if (v && typeof v === 'object' && v.date) x += `<c r="${ref}" s="${s || (v.sys ? 8 : 2)}"><v>${dserial(v.date)}</v></c>`;
        else if (typeof v === 'number' && isFinite(v)) x += `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
        else x += `<c r="${ref}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
      });
      x += '</row>';
    });
    x += '</sheetData>'; if (rows.length > 1 && o.filter !== false) x += `<autoFilter ref="A1:${last}"/>`;
    if ((o.merges || []).length) x += `<mergeCells count="${o.merges.length}">${o.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
    if ((o.lists || []).length) x += `<dataValidations count="${o.lists.length}">${o.lists.map(([ref, from]) => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${ref}"><formula1>${xesc(from)}</formula1></dataValidation>`).join('')}</dataValidations>`;
    if ((o.links || []).length) x += `<hyperlinks>${o.links.map(([ref, loc]) => `<hyperlink ref="${ref}" location="${xesc(loc)}" display="${xesc(loc)}"/>`).join('')}</hyperlinks>`;
    if (o.wide) x += `<pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="${o.wide === 'P' ? 9 : 8}" orientation="${o.wide === 'P' ? 'portrait' : 'landscape'}" fitToHeight="0"/>`;
    if ((o.btns || []).length) x += '<drawing r:id="rId1"/>';
    return x + '</worksheet>';
  }
  // the buttons of a sheet: rounded boxes with a word, that run a macro of the workbook (they work only when Excel lets the macros run) or go to a place in it
  const NSD = 'xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', RELS = 'http://schemas.openxmlformats.org/package/2006/relationships', ODR = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  function drawing(btns) {
    const go = [...new Set(btns.map(b => b.go).filter(Boolean))], E = 12700;
    const xml = XH + `<xdr:wsDr ${NSD}>` + btns.map((b, i) => {
      const [c, r, dx, dy] = b.at, cx = Math.round(b.w * E), cy = Math.round(b.h * E), g = b.go ? go.indexOf(b.go) + 1 : 0;
      return `<xdr:oneCellAnchor><xdr:from><xdr:col>${c}</xdr:col><xdr:colOff>${Math.round((dx || 0) * E)}</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>${Math.round((dy || 0) * E)}</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/>` +
        `<xdr:sp macro="${b.macro ? '[0]!' + xesc(b.macro) : ''}" textlink=""><xdr:nvSpPr><xdr:cNvPr id="${i + 2}" name="${xesc(b.name || 'Button ' + (i + 1))}">${g ? `<a:hlinkClick r:id="rId${g}"/>` : ''}</xdr:cNvPr><xdr:cNvSpPr/></xdr:nvSpPr>` +
        `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${b.f || '1F4E78'}"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></xdr:spPr>` +
        `<xdr:txBody><a:bodyPr vertOverflow="clip" horzOverflow="clip" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="en-US" sz="${(b.z || 12) * 100}" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Calibri"/><a:cs typeface="Arial"/></a:rPr><a:t>${xesc(b.text)}</a:t></a:r></a:p></xdr:txBody></xdr:sp><xdr:clientData fPrintsWithSheet="0"/></xdr:oneCellAnchor>`;
    }).join('') + '</xdr:wsDr>';
    return { xml, rels: go.length ? XH + `<Relationships xmlns="${RELS}">${go.map((g, i) => `<Relationship Id="rId${i + 1}" Type="${ODR}/hyperlink" Target="${xesc('#' + g)}"/>`).join('')}</Relationships>` : '' };
  }
  /* the looks: the nine the app's sheets always had (their numbers are in sheetXml), and the ones a sheet asks for by itself with { v, s: {…} }, each written once:
     f fill, b bold, c the letters' color, z their size, u underlined, fn their font, n number format ('sys': the computer's own date), h center / right / left, w wrapped, rl right to left,
     bl br bt bb a side's line ('thin' | 'medium', with a color of its own: 'thin:RRGGBB'), in the space beside the words, vt at the top of the cell,
     o open (not locked: a cell copied from here does not lock the one it is pasted on) */
  const fill = c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
  const FMTS = ['<numFmt numFmtId="164" formatCode="yyyy-mm-dd"/>'];
  const FONTS = ['<font><sz val="11"/><name val="Arial"/><family val="2"/></font>', '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font>', '<font><b/><sz val="11"/><color rgb="FF8F4D00"/><name val="Arial"/><family val="2"/></font>'];
  const FILLS = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', ...['1B3DB8', 'FFF1DA', 'FFEB84', 'FF9C9C', '9DC3E6', 'F4B183'].map(fill)];
  const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const XFS = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>', '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>', '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>', '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>',
    ...[4, 5, 6, 7].map(i => `<xf numFmtId="0" fontId="0" fillId="${i}" borderId="0" xfId="0" applyFill="1"/>`), '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'];
  function looks() {
    const fmts = FMTS.slice(), fonts = FONTS.slice(), fills = FILLS.slice(), borders = BORDERS.slice(), xfs = XFS.slice(), seen = new Map(), put = (l, x) => { const i = l.indexOf(x); return i < 0 ? l.push(x) - 1 : i; };
    const fmt = c => { const q = `formatCode="${xesc(c)}"/>`; let i = fmts.findIndex(y => y.endsWith(q)); if (i < 0) i = fmts.push(`<numFmt numFmtId="${164 + fmts.length}" ${q}`) - 1; return 164 + i; };
    const side = (n, k) => { if (!k) return `<${n}/>`; const [t, c] = k.split(':'); return `<${n} style="${t}"><color rgb="FF${c || (t === 'medium' ? '0F5C57' : 'D5DAD9')}"/></${n}>`; };
    return {
      of(s) {
        const k = JSON.stringify(s); if (seen.has(k)) return seen.get(k);
        const font = s.b || s.c || s.z || s.u || s.fn ? put(fonts, `<font>${s.b ? '<b/>' : ''}${s.u ? '<u/>' : ''}<sz val="${s.z || 10}"/>${s.c ? `<color rgb="FF${s.c}"/>` : ''}<name val="${s.fn || 'Arial'}"/><family val="2"/></font>`) : 0, fl = s.f ? put(fills, fill(s.f)) : 0;
        const bd = s.bl || s.br || s.bt || s.bb ? put(borders, `<border>${side('left', s.bl)}${side('right', s.br)}${side('top', s.bt)}${side('bottom', s.bb)}<diagonal/></border>`) : 0;
        const nf = !s.n ? 0 : s.n === '0%' ? 9 : s.n === 'sys' ? 14 : fmt(s.n);
        const al = s.h || s.w || s.rl || s.vt ? `<alignment${s.h ? ` horizontal="${s.h}"` : ''} vertical="${s.vt ? 'top' : 'center'}"${s.w ? ' wrapText="1"' : ''}${s.in ? ` indent="${s.in}"` : ''}${s.rl ? ' readingOrder="2"' : ''}/>` : '';
        const i = xfs.push(`<xf numFmtId="${nf}" fontId="${font}" fillId="${fl}" borderId="${bd}" xfId="0"${nf ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${fl ? ' applyFill="1"' : ''}${bd ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1"' : ''}${s.o ? ' applyProtection="1"' : ''}${al || s.o ? `>${al}${s.o ? '<protection locked="0"/>' : ''}</xf>` : '/>'}`) - 1; seen.set(k, i); return i;
      },
      xml: () => { const n = (t, l) => `<${t} count="${l.length}">${l.join('')}</${t}>`; return XH + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + n('numFmts', fmts) + n('fonts', fonts) + n('fills', fills) + n('borders', borders) + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' + n('cellXfs', xfs) + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'; },
    };
  }
  // x: { names: [[a name of the workbook, what it stands for]], vba: the bytes of its macros (then it is an .xlsm) }
  function buildXlsx(sheets, x) {
    x = x || {}; const enc = new TextEncoder(), n = sheets.length, R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const names = []; for (const s of sheets) { let b = String(s.name).replace(/[\[\]:*?\/\\]/g, '-').slice(0, 31) || 'Sheet', nm = b, i = 2; while (names.includes(nm)) nm = b.slice(0, 28) + ' ' + (i++); names.push(nm); }
    const ct = XH + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (x.vba ? '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>' : '') + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.${x.vba ? 'ms-excel.sheet.macroEnabled' : 'openxmlformats-officedocument.spreadsheetml.sheet'}.main+xml"/>` + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + sheets.map((s, i) => (s.btns || []).length ? `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` : '').join('') + '</Types>';
    const rels = XH + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const defs = sheets.map((s, i) => { if (s.rows.length < 2 || s.filter === false) return ''; const nc = s.rows.reduce((m, r) => Math.max(m, r.length), 1); return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xesc(`'${names[i].replace(/'/g, "''")}'!$A$1:$${colName(nc - 1)}$${s.rows.length}`)}</definedName>`; }).join('') + (x.names || []).map(([n, ref]) => `<definedName name="${xesc(n)}">${xesc(ref)}</definedName>`).join('');
    const wb = XH + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}">${x.vba ? '<workbookPr codeName="ThisWorkbook"/>' : ''}<bookViews><workbookView/></bookViews><sheets>${names.map((nm, i) => `<sheet name="${xesc(nm)}" sheetId="${i + 1}"${sheets[i].state ? ` state="${sheets[i].state}"` : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${defs ? `<definedNames>${defs}</definedNames>` : ''}</workbook>`;
    const wbr = XH + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${R}/styles" Target="styles.xml"/>${x.vba ? `<Relationship Id="rId${n + 2}" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/>` : ''}</Relationships>`;
    const files = [['[Content_Types].xml', ct], ['_rels/.rels', rels], ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', wbr], ['xl/styles.xml', '']], look = looks();
    sheets.forEach((s, i) => {
      files.push([`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows, s.widths, s.rtl !== false, x.vba ? Object.assign({}, s, { code: 'Sheet' + (i + 1) }) : s, look)]); if (!(s.btns || []).length) return;
      const d = drawing(s.btns); files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, XH + `<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${ODR}/drawing" Target="../drawings/drawing${i + 1}.xml"/></Relationships>`], [`xl/drawings/drawing${i + 1}.xml`, d.xml]);
      if (d.rels) files.push([`xl/drawings/_rels/drawing${i + 1}.xml.rels`, d.rels]);
    });
    files[4][1] = look.xml();   // (after the sheets: the looks they asked for)
    return zip(files.map(([name, t]) => ({ name, data: enc.encode(t) })).concat(x.vba ? [{ name: 'xl/vbaProject.bin', data: x.vba }] : []));
  }
  const api = { buildXlsx, crc32, zip };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.XLSX = api;
})(typeof self !== 'undefined' ? self : this);
