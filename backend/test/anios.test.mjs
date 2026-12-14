import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { nuevoEntorno, cliente, AK } from './helpers.mjs';
import { D1Shim } from './d1shim.mjs';
import { despachar } from '../src/actions.js';

const ok = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const esc = JSON.parse(readFileSync(new URL('./cruce/escenario.json', import.meta.url), 'utf8'));   // año 2026 con movimientos, metas, ahorro
const imp = (c, data) => c.post('/api', { action: 'import', data }, { 'X-Importar': '1' });
async function conEscenario(email = 'a@x.co') {
  const env = nuevoEntorno(); const c = cliente(env);
  ok(await c.registrar(email, AK('a')));
  ok(await imp(c, esc));
  return { env, c };
}
const num = x => Math.round(x * 100) / 100;

test('un año nuevo arranca con el saldo final y lo ahorrado del año anterior', async () => {
  const { c } = await conEscenario();
  const cuentas26 = ok(await c.api('accounts', { year: 2026 })).cuentas;
  const anio26 = ok(await c.api('year', { year: 2026 })).year;
  const r = ok(await c.api('newYear', { year: 2027 }));
  assert.deepEqual(r.anios, [2026, 2027]);
  const b = ok(await c.api('bootstrap', { year: 2027, mes: 'Enero' }));
  assert.equal(b.config.year, 2027);
  assert.deepEqual(b.config.anios, [2026, 2027]);
  // listas copiadas
  assert.deepEqual(b.config.categorias.map(x => x.n), esc.cats.filter(x => x.n).map(x => x.n));
  assert.deepEqual(b.config.cuentas, esc.cuentas.filter(x => x.n).map(x => x.n));
  // saldos iniciales = saldos finales de 2026
  b.config.listas.cuentas.filter(x => x.n).forEach(x => assert.equal(x.ini, num(cuentas26.lista.find(y => y.n === x.n).saldo), 'ini de ' + x.n));
  // el saldo total no cambia al pasar de año
  const c27 = ok(await c.api('accounts', { year: 2027 })).cuentas;
  assert.equal(num(c27.total.saldo), num(cuentas26.total.saldo - cuentas26.sin.saldo));
  // metas: lo ahorrado en 2026 es el punto de partida; sin objetivo propio
  const anio27 = ok(await c.api('year', { year: 2027 })).year;
  anio27.metas.forEach(m => { const v = anio26.metas.find(x => x.n === m.n); assert.equal(num(m.acum), num(v.acum + 0), 'acum inicial de ' + m.n); });
  // el 2026 queda intacto
  assert.deepEqual(ok(await c.api('year', { year: 2026 })).year, anio26);
});

test('el año nuevo copia fijos (pendientes), ingresos esperados y presupuestos, pero no movimientos ni lo pagado', async () => {
  const { c } = await conEscenario();
  ok(await c.api('newYear', { year: 2027 }));
  const oct26 = ok(await c.api('month', { year: 2026, mes: 'Octubre' })).month;
  const oct27 = ok(await c.api('month', { year: 2027, mes: 'Octubre' })).month;
  assert.equal(oct27.movs.length, 0);
  assert.equal(oct27.fijos.length, oct26.fijos.length);
  assert.ok(oct27.fijos.every(f => f.estado === 'Pendiente' && f.real === null));
  assert.deepEqual(oct27.fijos.map(f => [f.c, f.p, f.cat]), oct26.fijos.map(f => [f.c, f.p, f.cat]));
  assert.deepEqual(oct27.ingresos.map(i => [i.c, i.p, i.r]), oct26.ingresos.map(i => [i.c, i.p, null]));
  assert.deepEqual(oct27.cats.map(x => [x.n, x.presVar]), oct26.cats.map(x => [x.n, x.presVar]));
  assert.ok(oct27.ahorro.every(a => a.r === 0));
  assert.deepEqual(oct27.ahorro.map(a => a.p), oct26.ahorro.map(a => a.p));
});

test('cada año acepta solo fechas de su año y no mezcla datos', async () => {
  const { c } = await conEscenario();
  ok(await c.api('newYear', { year: 2027 }));
  const cat = esc.cats[0].n;
  ok(await c.api('add', { year: 2027, id: 'n1', concepto: 'Mercado', valor: 50000, categoria: cat, fecha: '2027-01-10' }));
  const f = await c.api('add', { year: 2027, id: 'n2', concepto: 'X', valor: 1000, categoria: cat, fecha: '2026-12-31' });
  assert.equal(f.ok, false); assert.match(f.error, /2026/);
  const f2 = await c.api('add', { year: 2026, id: 'n3', concepto: 'X', valor: 1000, categoria: cat, fecha: '2027-01-02' });
  assert.equal(f2.ok, false);
  assert.equal(ok(await c.api('month', { year: 2027, mes: 'Enero' })).month.movs.length, 1);
  assert.equal(ok(await c.api('month', { year: 2026, mes: 'Enero' })).month.movs.length, esc.meses[0].movs.length);
  // un año que no existe da error claro
  const e = await c.api('month', { year: 2030, mes: 'Enero' }); assert.equal(e.ok, false);
  // crear dos veces el mismo año no se puede
  assert.equal((await c.api('newYear', { year: 2027 })).ok, false);
});

test('exportar e importar funcionan por año y no tocan los demás', async () => {
  const { c } = await conEscenario();
  ok(await c.api('newYear', { year: 2027 }));
  ok(await c.api('add', { year: 2027, id: 'n1', concepto: 'Mercado', valor: 50000, categoria: esc.cats[0].n, fecha: '2027-02-10' }));
  const d27 = ok(await c.api('export', { year: 2027 })).data;
  const d26 = ok(await c.api('export', { year: 2026 })).data;
  assert.equal(d27.year, 2027); assert.equal(d26.year, 2026);
  // reimportar 2026 no cambia 2027
  ok(await imp(c, d26));
  assert.deepEqual(ok(await c.api('export', { year: 2027 })).data, d27);
  // importar un 2028 lo crea
  ok(await imp(c, { ...d27, year: 2028 }));
  assert.deepEqual(ok(await c.api('years')).anios, [2026, 2027, 2028]);
  assert.equal(ok(await c.api('export', { year: 2028 })).data.meses[1].movs.length, 1);
});

test('borrar un año: no el único, y solo ese', async () => {
  const { c } = await conEscenario();
  assert.equal((await c.api('delYear', { year: 2026 })).ok, false);
  ok(await c.api('newYear', { year: 2027 }));
  const r = ok(await c.api('delYear', { year: 2027 }));
  assert.deepEqual(r.anios, [2026]);
  assert.equal(ok(await c.api('month', { year: 2026, mes: 'Octubre' })).month.movs.length, esc.meses[9].movs.length);
});

test('dos personas no se ven los años', async () => {
  const { env, c } = await conEscenario();
  const b = cliente(env); ok(await b.registrar('b@x.co', AK('b')));
  ok(await c.api('newYear', { year: 2027 }));
  assert.equal((await b.api('month', { year: 2027, mes: 'Enero' })).ok, false);
  assert.deepEqual(ok(await b.api('years')).anios.length, 1);
});

test('borrar la cuenta borra todos sus años', async () => {
  const { env, c } = await conEscenario();
  ok(await c.api('newYear', { year: 2027 }));
  ok(await c.post('/api/auth/delete', { ak: AK('a') }));
  for (const t of ['libros', 'cats', 'cuentas', 'metas', 'cat_plan', 'meta_plan', 'ocio_plan', 'fijos', 'ingresos', 'movs'])
    assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM ' + t).get().n, 0, t);
});

test('migración 0002: los datos de una cuenta existente pasan al libro de su año sin perder nada', async () => {
  const dir = new URL('../migrations/', import.meta.url);
  const arch = readdirSync(dir).sort();
  const DB = new D1Shim();
  DB.exec(readFileSync(new URL(arch[0], dir), 'utf8'));                       // esquema anterior (un libro por persona)
  const ins = sql => DB.exec(sql);
  ins("INSERT INTO users (id, email, ak_hash, created_at) VALUES (7, 'v@x.co', 'h', 1)");
  ins("INSERT INTO settings (user_id, year, inicio, asistente, tz) VALUES (7, 2026, 10, 'hecho', 'America/Bogota')");
  ins("INSERT INTO cats VALUES (7,0,'Casa',0),(7,1,'Ocio',1)");
  ins("INSERT INTO cuentas VALUES (7,0,'Banco',1000)");
  ins("INSERT INTO metas VALUES (7,0,'Viaje',5000)");
  ins("INSERT INTO cat_plan VALUES (7,10,0,300)");
  ins("INSERT INTO meta_plan VALUES (7,10,0,200,150,'Banco')");
  ins("INSERT INTO ocio_plan VALUES (7,10,90)");
  ins("INSERT INTO fijos (id,user_id,mes,concepto,p,cat,dia,estado,real,cuenta) VALUES (41,7,10,'Arriendo',500,'Casa',5,'Pagado',510,'Banco')");
  ins("INSERT INTO ingresos (id,user_id,mes,concepto,p,real,cuenta) VALUES (12,7,10,'Sueldo',3000,3000,'Banco')");
  ins("INSERT INTO movs (id,user_id,cid,mes,concepto,valor,cat,fecha,cuenta,tipo,destino,ahorro) VALUES (88,7,'c1',10,'Mercado',120,'Casa','2026-10-06','Banco','Gasto','',NULL)");
  DB.exec(readFileSync(new URL(arch[1], dir), 'utf8'));                       // la migración 0002
  DB.exec(readFileSync(new URL(arch[2], dir), 'utf8'));                       // y la 0003 (tarjetas y deudas), como en el despliegue
  DB.exec(readFileSync(new URL(arch[3], dir), 'utf8'));                       // y la 0004 (día en que empieza el mes)
  DB.exec(readFileSync(new URL(arch[4], dir), 'utf8'));                       // y la 0005 (acomodo de ingresos)
  DB.exec(readFileSync(new URL(arch[5], dir), 'utf8'));                       // y la 0006 (acomodo de pagos)
  DB.exec(readFileSync(new URL(arch[6], dir), 'utf8'));                       // y la 0007 (disponible con que arranca el año)
  assert.deepEqual(DB.raw.prepare('PRAGMA foreign_key_check').all(), []);
  const env = { DB, PEPPER: 'x'.repeat(40), ASSETS: {} };
  const b = ok(await despachar(env, 7, { action: 'bootstrap', mes: 'Octubre' }, new Date('2026-10-20T12:00:00Z')));
  assert.equal(b.config.year, 2026); assert.deepEqual(b.config.anios, [2026]);
  const m = b.month;
  assert.equal(m.movs.length, 1); assert.equal(m.movs[0].row, 88); assert.equal(m.movs[0].v, 120);
  assert.equal(m.fijos[0].row, 41); assert.equal(m.fijos[0].real, 510); assert.equal(m.ingresos[0].row, 12);
  assert.equal(m.ahorro[0].r, 150); assert.equal(m.ocio.base, 90);
  assert.equal(ok(await despachar(env, 7, { action: 'year' }, new Date('2026-10-20T12:00:00Z'))).year.inicio, 'Octubre');
  // y se puede seguir usando: crear 2027 y anotar
  ok(await despachar(env, 7, { action: 'newYear', year: 2027 }, new Date()));
  const c27 = ok(await despachar(env, 7, { action: 'accounts', year: 2027 }, new Date())).cuentas;
  assert.equal(c27.lista[0].ini, 1000 + 3000 - 120 - 510 - 150);                  // saldo final de 2026
  ok(await despachar(env, 7, { action: 'add', year: 2027, id: 'z', concepto: 'x', valor: 10, categoria: 'Casa', fecha: '2027-01-03' }, new Date()));
});
