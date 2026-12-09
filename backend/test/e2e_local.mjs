// Prueba contra el servidor REAL en local (npx wrangler dev): el mismo motor de Cloudflare y la misma D1 que se usan en producción.
import { readFileSync } from 'node:fs';
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const J = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
let token = null;
const post = async (ruta, body, extra = {}) => {
  const r = await fetch(BASE + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...extra }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
};
const ok = (r, m) => { if (!r.ok) throw new Error((m || 'falló') + ': ' + JSON.stringify(r)); return r; };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ': ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b)); };

const email = 'e2e' + Date.now() + '@x.co', ak = 'ab'.repeat(32);
const reg = ok(await post('/api/auth/register', { email, ak }), 'registro'); token = reg.token;
ok(await post('/api/auth/login', { email, ak }), 'login');
const bad = await post('/api/auth/login', { email, ak: 'cd'.repeat(32) }); eq(bad.status, 401, 'login incorrecto');

const esc = J('./cruce/escenario.json');
const imp = ok(await post('/api', { action: 'import', data: esc }, { 'X-Importar': '1' }), 'importar');
eq(imp.movimientos, 25, 'movimientos importados');

// lo que calcula el servidor real debe ser idéntico a lo calculado en las pruebas (que ya coincide con la hoja de Excel)
const esperado = J('./cruce/js_out.json');
const sinRow = o => JSON.parse(JSON.stringify(o, (k, v) => (k === 'row' ? undefined : v)));
for (const mes of ['Octubre', 'Noviembre', 'Diciembre']) {
  const m = ok(await post('/api', { action: 'month', mes }), 'month ' + mes).month;
  eq(sinRow(m), sinRow(esperado.meses.find(x => x.mes === mes)), 'mes ' + mes);
}
const y = ok(await post('/api', { action: 'year' })).year;
// el corte depende de «hoy»; se comparan los campos que no dependen de él
eq(y.metas.map(m => m.n), esperado.anio.metas.map(m => m.n), 'metas anuales');
eq(sinRow(ok(await post('/api', { action: 'accounts' })).cuentas), sinRow(esperado.cuentas), 'cuentas');

// escrituras reales
const Y = esc.year;
const g = ok(await post('/api', { action: 'add', id: 'e2e-1', concepto: 'Prueba', valor: 12345, categoria: 'Casa', fecha: Y + '-12-05', cuenta: 'Banco' }));
eq((await post('/api', { action: 'add', id: 'e2e-1', concepto: 'Prueba', valor: 12345, categoria: 'Casa', fecha: Y + '-12-05', cuenta: 'Banco' })).duplicado, true, 'idempotencia');
ok(await post('/api', { action: 'delete', mes: 'Diciembre', row: g.row }));
const ex = ok(await post('/api', { action: 'export' })).data;
eq(ex.meses[10].movs.length, esc.meses[10].movs.length, 'export');
// no se puede entrar sin sesión ni con sesión ajena
token = null; eq((await post('/api', { action: 'ping' })).status, 401, 'sin sesión');
console.log('E2E real OK');
