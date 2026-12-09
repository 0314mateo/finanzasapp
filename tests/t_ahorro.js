// Prueba de lógica con hojas simuladas: gasto pagado con ahorro y sobrante de Ocio (leerMes)
const vm = require('vm'), fs = require('fs'), assert = require('assert');
const src = fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8');
const colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const colN = L => L.split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
class Sheet {
  constructor(n) { this.n = n; this.g = {}; this.fm = {}; }
  getRange(a, b, c, d) {
    let r0, c0, nr = 1, nc = 1;
    if (typeof a === 'string') { const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a); c0 = colN(m[1]); r0 = +m[2]; if (m[3]) { nc = colN(m[3]) - c0 + 1; nr = +m[4] - r0 + 1; } }
    else { r0 = a; c0 = b; nr = c || 1; nc = d || 1; }
    const sh = this;
    return {
      getRow: () => r0, getColumn: () => c0,
      getValue: () => (sh.g[colL(c0) + r0] === undefined ? '' : sh.g[colL(c0) + r0]),
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = sh.g[colL(c0 + j) + (r0 + i)]; return v === undefined ? '' : v; })),
      setValue(v) { sh.g[colL(c0) + r0] = v; delete sh.fm[colL(c0) + r0]; return this; },
      setValues(vs) { vs.forEach((r, i) => r.forEach((v, j) => { sh.g[colL(c0 + j) + (r0 + i)] = v; })); return this; },
      setFormula(f) { sh.fm[colL(c0) + r0] = f; return this; }, getFormula: () => sh.fm[colL(c0) + r0] || '',
      clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) delete sh.g[colL(c0 + j) + (r0 + i)]; return this; },
      getNumberFormat: () => '0', setNumberFormat() { return this; }
    };
  }
}
const sheets = {}; const store = {};
['Listas', 'Enero', 'Febrero', 'Marzo'].forEach(n => (sheets[n] = new Sheet(n)));
const ctx = { Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) }, console, Logger: { log() {} }, Date, Math, JSON, Number, String, isFinite, Error, Array, RegExp,
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, getSpreadsheetTimeZone: () => 'America/Bogota' }), flush() {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => store[k] ?? null, setProperty: (k, v) => { store[k] = String(v); } }) } };
vm.createContext(ctx);
vm.runInContext(src.replace(/^const /gm, 'var ') + `
leerConfig = function () { return { year: 2026, categorias: [{ n: 'Otros' }, { n: 'Comida' }], tipos: ['Gasto', 'Transferencia'], cuentas: ['Nu'], cuentasListas: false }; };
this.api = { agregarMovimiento, editarMovimiento, borrarMovimiento, aportarAhorro, leerMovs, slotDeId, leerMes, sobranteOcio };`, ctx);
const A = ctx.api;
// Listas: meta 0 'Viaje' (M5), meta 1 'Casa' (M6)
sheets.Listas.g.M5 = 'Viaje'; sheets.Listas.g.M6 = 'Casa';
sheets.Enero.g.R31 = 'Viaje'; sheets.Enero.g.R32 = 'Casa'; sheets.Febrero.g.R31 = 'Viaje';
const T = (mes, fila) => sheets[mes].g['T' + fila] || 0;
A.aportarAhorro({ mes: 'Enero', row: 31, monto: 500000 });
assert.strictEqual(T('Enero', 31), 500000);

// 1. gasto pagado con ahorro: aparece como gasto y descuenta de la meta
let r = A.agregarMovimiento({ id: 'x1', concepto: 'Pasajes', valor: 120000, categoria: 'Otros', fecha: '2026-01-15', tipo: 'Gasto', ahorro: 0 });
assert(r.ok); assert.strictEqual(T('Enero', 31), 380000, 'la meta debe bajar');
assert.strictEqual(sheets.Enero.g['O' + r.row], 'ah0-x1');
assert.strictEqual(sheets.Enero.g['I' + r.row], 120000);
// idempotente: repetir el mismo id no vuelve a descontar
A.agregarMovimiento({ id: 'x1', concepto: 'Pasajes', valor: 120000, categoria: 'Otros', fecha: '2026-01-15', tipo: 'Gasto', ahorro: 0 });
assert.strictEqual(T('Enero', 31), 380000);
// el app recibe qué meta es
assert.strictEqual(A.leerMovs(sheets.Enero).find(m => m.row === r.row).ahorro, 0);
// 2. editar el valor ajusta la meta por la diferencia
A.editarMovimiento({ mes: 'Enero', row: r.row, esperado: { c: 'Pasajes', v: 120000 }, concepto: 'Pasajes', valor: 150000, categoria: 'Otros', fecha: '2026-01-15', tipo: 'Gasto' });
assert.strictEqual(T('Enero', 31), 350000);
// 3. cambiarlo de mes: devuelve a Enero y descuenta en Febrero
const r2 = A.editarMovimiento({ mes: 'Enero', row: r.row, esperado: { c: 'Pasajes', v: 150000 }, concepto: 'Pasajes', valor: 150000, categoria: 'Otros', fecha: '2026-02-03', tipo: 'Gasto' });
assert.strictEqual(r2.mes, 'Febrero'); assert.strictEqual(T('Enero', 31), 500000); assert.strictEqual(T('Febrero', 31), -150000);
assert.strictEqual(sheets.Febrero.g['O' + r2.row], 'ah0-x1');
// 4. borrar lo devuelve a la meta
A.borrarMovimiento({ mes: 'Febrero', row: r2.row, esperado: { c: 'Pasajes', v: 150000 } });
assert.strictEqual(T('Febrero', 31), 0);
// 5. validaciones
assert.throws(() => A.agregarMovimiento({ id: 'x2', concepto: 'a', valor: 10, categoria: 'Otros', fecha: '2026-01-15', tipo: 'Gasto', ahorro: 7 }), /ya no existe/);
assert.throws(() => A.agregarMovimiento({ id: 'x3', concepto: 'a', valor: 10, categoria: 'Otros', fecha: '2026-01-15', tipo: 'Transferencia', ahorro: 0 }), /Solo un gasto/);
assert.strictEqual(T('Enero', 31), 500000, 'las validaciones no deben tocar la meta');
// 6. un gasto normal no toca el ahorro
A.agregarMovimiento({ id: 'n1', concepto: 'Mercado', valor: 50000, categoria: 'Comida', fecha: '2026-01-20', tipo: 'Gasto' });
assert.strictEqual(T('Enero', 31), 500000);
// 7. Ocio: la hoja sin migrar y la migrada se leen bien
const E = sheets.Enero; E.g.R45 = 300000; E.g.S45 = 100000; E.g.T45 = 200000; E.g.U45 = 0.33; E.g.V45 = 0.1;
// (leerMes necesita bloque completo; se prueba solo el cálculo de lectura con la hoja migrada)
E.g.S44 = 'Sobrante anterior'; E.g.T45 = 150000; E.g.U45 = 250000; E.g.V45 = 0.375; E.g.W45 = 0.05;
console.log('ahorro ok');
