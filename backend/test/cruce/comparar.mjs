import { readFileSync } from 'node:fs';
const J = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const js = J('./js_out.json'), hoja = J('./hoja_out.json');
let fallas = 0, comparados = 0;
function cmp(a, b, ruta) {
  if (typeof a === 'number' && typeof b === 'number') { comparados++; if (Math.abs(a - b) > 0.01) { fallas++; console.log('DIFERENTE', ruta, 'servidor=', a, 'hoja=', b); } return; }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) { fallas++; console.log('LARGO', ruta, a.length, b.length); }
    a.forEach((x, i) => cmp(x, b[i], ruta + '[' + i + ']')); return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of Object.keys(b)) cmp(a[k], b[k], ruta + '.' + k); return; }
  comparados++;
  if (a !== b && !(a == null && (b === null || b === ''))) { fallas++; console.log('DIFERENTE', ruta, JSON.stringify(a), JSON.stringify(b)); }
}
hoja.meses.forEach((m, i) => {
  const s = js.meses[i];
  const camposMes = { kpi: s.kpi, cats: s.cats, sinClasificar: s.sinClasificar, totalPres: s.totalPres, totalReal: s.totalReal, ingresos: s.ingresos,
    fijosTot: s.fijosTot, ahorro: s.ahorro.map(({ n, p, r, dif, pc, pIngreso }) => ({ n, p, r, dif, pc, pIngreso })), ahorroTot: s.ahorroTot, ocio: { base: s.ocio.base, real: s.ocio.real } };
  cmp(camposMes, m, s.mes);
});
cmp(js.anio, hoja.anio, 'anual');
cmp(js.cuentas, hoja.cuentas, 'cuentas');
console.log(`comparados ${comparados} valores · diferencias ${fallas}`);
process.exit(fallas ? 1 : 0);
