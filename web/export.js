/* Finanzas · exportar a Excel (.xlsx) sin librerías: arma el archivo (un zip sin comprimir) directamente en el celular. */
'use strict';
const Xlsx = (() => {
  const enc = new TextEncoder();
  const TABLA = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  function zip(archivos) {                       // método «almacenado» (sin comprimir): válido para Excel, Sheets y LibreOffice
    const partes = [], central = []; let pos = 0;
    const u16 = n => new Uint8Array([n & 255, (n >>> 8) & 255]);
    const u32 = n => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
    const juntar = (...a) => { const l = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(l); let p = 0; a.forEach(x => { o.set(x, p); p += x.length; }); return o; };
    archivos.forEach(f => {
      const nombre = enc.encode(f.name), datos = f.data, crc = crc32(datos);
      const cab = juntar(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(datos.length), u32(datos.length), u16(nombre.length), u16(0), nombre);
      partes.push(cab, datos);
      central.push(juntar(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(datos.length), u32(datos.length), u16(nombre.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(pos), nombre));
      pos += cab.length + datos.length;
    });
    const dir = juntar(...central);
    return juntar(...partes, dir, u32(0x06054b50), u16(0), u16(0), u16(archivos.length), u16(archivos.length), u32(dir.length), u32(pos), u16(0));
  }

  const xml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  // estilos: 0 normal · 1 negrita · 2 miles (#,##0) · 3 porcentaje (0,0 %) · 4 negrita con borde inferior
  const ESTILOS = { b: 1, n: 2, p: 3, h: 4 };

  function celda(v, r, c) {
    const ref = col(c) + (r + 1);
    let s = 0;
    if (v && typeof v === 'object' && !(v instanceof Date)) { s = ESTILOS[v.s] || 0; v = v.v; }
    if (v === null || v === undefined || v === '') return s ? `<c r="${ref}" s="${s}"/>` : '';
    if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
    return `<c r="${ref}"${s ? ` s="${s}"` : ''} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  }
  function hoja(h) {
    const anchos = (h.widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    const filas = h.rows.map((fila, r) => `<row r="${r + 1}">${fila.map((v, c) => celda(v, r, c)).join('')}</row>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${h.rows.length > 1 ? '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>' : '/>'}</sheetViews>${anchos ? `<cols>${anchos}</cols>` : ''}<sheetData>${filas}</sheetData></worksheet>`;
  }
  const nombreHoja = (n, usados) => { let b = String(n).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31) || 'Hoja', x = b, i = 2; while (usados.has(x.toLowerCase())) x = b.slice(0, 28) + ' ' + i++; usados.add(x.toLowerCase()); return x; };

  function libro(hojas) {
    const usados = new Set(), nombres = hojas.map(h => nombreHoja(h.name, usados));
    const enteros = s => enc.encode(s);
    const archivos = [
      { name: '[Content_Types].xml', data: enteros(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`) },
      { name: '_rels/.rels', data: enteros('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
      { name: 'xl/workbook.xml', data: enteros(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`) },
      { name: 'xl/_rels/workbook.xml.rels', data: enteros(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
      { name: 'xl/styles.xml', data: enteros('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/></cellXfs></styleSheet>') },
      ...hojas.map((h, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enteros(hoja(h)) }))
    ];
    return zip(archivos);
  }

  function descargar(nombre, bytes, tipo) {
    const blob = new Blob([bytes], { type: tipo || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  // ---- armado del libro de Finanzas a partir del «export» del servidor (+ el resumen anual, si se tiene)
  function libroFinanzas(datos, anio) {
    const H = (...c) => c.map(v => ({ v, s: 'h' }));
    const N = v => ({ v: v === null || v === undefined ? null : Number(v), s: 'n' });
    const P = v => ({ v: Number(v) || 0, s: 'p' });
    const movs = [H('Mes', 'Fecha', 'Concepto', 'Categoría', 'Valor', 'Cuenta / origen', 'Tipo', 'Cuenta destino', 'Pagado con ahorro de')];
    const fijos = [H('Mes', 'Gasto fijo', 'Categoría', 'Día', 'Valor esperado', 'Estado', 'Valor pagado', 'Cuenta')];
    const ings = [H('Mes', 'Ingreso', 'Esperado', 'Recibido', 'Cuenta')];
    const ahorro = [H('Mes', 'Meta', 'Planeado', 'Aportado', 'Cuenta de origen')];
    const pres = [H('Mes', 'Categoría', 'Presupuesto variable')];
    datos.meses.forEach(m => {
      m.movs.slice().sort((a, b) => (a.f < b.f ? -1 : 1)).forEach(x => movs.push([m.mes, x.f, x.c, x.cat, N(x.v), x.cuenta, x.tipo, x.destino, x.ahorro === null || x.ahorro === undefined ? '' : (datos.metas[x.ahorro]?.n || '')]));
      m.fijos.forEach(f => fijos.push([m.mes, f.c, f.cat, f.dia, N(f.p), f.estado, N(f.real), f.cuenta]));
      m.ingresos.forEach(i => ings.push([m.mes, i.c, N(i.p), N(i.r), i.cuenta]));
      Object.keys(m.metaPlan).forEach(n => { const v = m.metaPlan[n]; if (v.p || v.r) ahorro.push([m.mes, n, N(v.p), N(v.r), v.cuenta]); });
      Object.keys(m.catPlan).forEach(n => { if (m.catPlan[n]) pres.push([m.mes, n, N(m.catPlan[n])]); });
    });
    const listas = [H('Categorías', '¿Cuenta como ocio?', '', 'Cuentas', 'Saldo inicial', '', 'Metas', 'Objetivo del año')];
    const propias = datos.cuentas.filter(x => x.n && !x.tipo);                       // las tarjetas y deudas van en su propia hoja
    for (let i = 0; i < 20; i++) {
      const c = datos.cats[i] || {}, u = propias[i] || {}, t = datos.metas[i] || {};
      if (c.n || u.n || t.n) listas.push([c.n || '', c.n ? (c.ocio ? 'Sí' : 'No') : '', '', u.n || '', u.n ? N(u.ini) : '', '', t.n || '', t.n ? N(t.obj) : '']);
    }
    const hojas = [
      { name: 'Movimientos', rows: movs, widths: [12, 12, 34, 20, 14, 18, 14, 18, 22] },
      { name: 'Gastos fijos', rows: fijos, widths: [12, 28, 20, 6, 15, 12, 15, 18] },
      { name: 'Ingresos', rows: ings, widths: [12, 28, 15, 15, 18] },
      { name: 'Ahorro por meta', rows: ahorro, widths: [12, 28, 15, 15, 18] },
      { name: 'Presupuestos', rows: pres, widths: [12, 22, 20] },
      { name: 'Listas', rows: listas, widths: [22, 18, 3, 20, 16, 3, 24, 18] }
    ];
    const especiales = datos.cuentas.filter(x => x.n && x.tipo);
    if (especiales.length) {
      const nombreTipo = { tarjeta: 'Tarjeta de crédito', deuda: 'Yo debo', cobrar: 'Me deben' };
      hojas.push({ name: 'Tarjetas y deudas', rows: [H('Nombre', 'Tipo', 'Saldo al empezar el año', 'Cupo', 'Día de corte', 'Día de pago', 'Cuota mensual', 'Fecha límite', 'Nota'),
        ...especiales.map(x => [x.n, nombreTipo[x.tipo] || x.tipo, N(x.ini), N(x.cupo), x.corte || '', x.pago || '', N(x.cuota), x.limite || '', x.nota || ''])], widths: [24, 18, 20, 14, 12, 12, 14, 14, 30] });
    }
    if ((datos.cuotas || []).length) {
      hojas.push({ name: 'Compras a cuotas', rows: [H('Tarjeta', 'Compra', 'Fecha', 'Valor', 'Cuotas', 'Cuota mensual', 'Intereses'),
        ...datos.cuotas.map(x => [x.tarjeta, x.c, x.f, N(x.capital), x.n, N(x.cuota), N(x.interes)])], widths: [22, 28, 12, 14, 8, 14, 14] });
    }
    if (anio) {
      const r = [H('Mes', 'Ingreso esperado', 'Ingreso real', 'Gasto presupuestado', 'Gasto real', 'Ahorro planeado', 'Ahorro real', 'Disponible', '% ahorro', '% ejecución', 'Estado')];
      anio.meses.forEach(m => r.push([m.mes, N(m.ingPres), N(m.ingReal), N(m.gastPres), N(m.gastReal), N(m.ahPres), N(m.ahReal), N(m.disp), P(m.pAhorro), P(m.pEjec), m.estado]));
      hojas.unshift({ name: 'Resumen mensual', rows: r, widths: [12, 17, 15, 19, 14, 16, 14, 14, 10, 12, 18] });
    }
    return libro(hojas);
  }
  return { libro, zip, crc32, descargar, libroFinanzas };
})();
if (typeof module !== 'undefined') module.exports = Xlsx;
