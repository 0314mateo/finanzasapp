import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevoEntorno, cliente, AK } from './helpers.mjs';

const Y = new Date().getFullYear();
async function usuario(env, email = 'a@x.co', ak = AK('a')) { const c = cliente(env); const r = await c.registrar(email, ak); assert.ok(r.ok, JSON.stringify(r)); return c; }
const sinRow = o => JSON.parse(JSON.stringify(o, (k, v) => (k === 'row' ? undefined : v)));
const ok = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };

test('registro, entrada y rechazos', async () => {
  const env = nuevoEntorno();
  const c = cliente(env);
  assert.equal((await c.api('ping')).status, 401);
  ok(await c.registrar('Ana@Correo.co', AK('a')));
  assert.equal((await cliente(env).registrar('ana@correo.co', AK('b'))).ok, false);          // correo repetido (sin importar mayúsculas)
  assert.equal((await cliente(env).registrar('mal', AK('b'))).ok, false);
  assert.equal((await cliente(env).registrar('b@x.co', 'corta')).ok, false);
  const d = cliente(env);
  assert.equal((await d.entrar('ana@correo.co', AK('b'))).status, 401);
  ok(await d.entrar('ana@correo.co', AK('a')));
  ok(await d.api('ping'));
  await d.post('/api/auth/logout');
  assert.equal((await d.api('ping')).status, 401);
});

test('freno a intentos repetidos', async () => {
  const env = nuevoEntorno();
  await usuario(env);
  const c = cliente(env, '9.9.9.9');
  for (let i = 0; i < 8; i++) assert.equal((await c.entrar('a@x.co', AK('e'))).status, 401);
  assert.equal((await c.entrar('a@x.co', AK('a'))).status, 429);                              // ya bloqueado, aunque acierte
});

test('la base de datos no guarda la clave en claro', async () => {
  const env = nuevoEntorno();
  await usuario(env, 'a@x.co', AK('a'));
  const h = env.DB.raw.prepare('SELECT ak_hash FROM users').get().ak_hash;
  assert.notEqual(h, AK('a'));
  assert.match(h, /^[0-9a-f]{64}$/);
});

test('bootstrap entrega la configuración inicial', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  const r = ok(await c.api('bootstrap'));
  assert.equal(r.config.year, Y);
  assert.equal(r.config.asistente, 'pendiente');
  assert.deepEqual(r.config.metas, ['Fondo de emergencia', 'Meta de ahorro 2']);
  assert.equal(r.config.categorias.length, 12);
  assert.equal(r.config.listas.cats.length, 20);
  assert.equal(r.month.kpi.disponible, 0);
});

test('gasto: se registra, no se duplica y se refleja en el mes', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  ok(await c.api('addIncome', { mes: 'Marzo', concepto: 'Sueldo', real: 3000000 }));
  const a = ok(await c.api('add', { id: 'g1', concepto: 'Mercado', valor: 200000, categoria: 'Casa', fecha: Y + '-03-05', cuenta: 'Banco', tipo: 'Gasto' }));
  const b = ok(await c.api('add', { id: 'g1', concepto: 'Mercado', valor: 200000, categoria: 'Casa', fecha: Y + '-03-05', cuenta: 'Banco', tipo: 'Gasto' }));
  assert.equal(b.duplicado, true); assert.equal(b.row, a.row);
  const m = ok(await c.api('month', { mes: 'Marzo' })).month;
  assert.equal(m.movs.length, 1);
  assert.equal(m.kpi.gastado, 200000);
  assert.equal(m.kpi.disponible, 2800000);
  assert.equal(m.cats.find(x => x.n === 'Casa').real, 200000);
  assert.equal((await c.api('add', { id: 'g2', concepto: 'x', valor: -5, categoria: 'Casa', fecha: Y + '-03-05' })).ok, false);
  assert.equal((await c.api('add', { id: 'g3', concepto: 'x', valor: 5, categoria: 'NoExiste', fecha: Y + '-03-05' })).ok, false);
  assert.equal((await c.api('add', { id: 'g4', concepto: 'x', valor: 5, categoria: 'Casa', fecha: (Y - 1) + '-03-05' })).ok, false);
});

test('editar y borrar un movimiento (con control de cambios)', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  const a = ok(await c.api('add', { id: 'g1', concepto: 'Cine', valor: 50000, categoria: 'Entretenimiento', fecha: Y + '-04-10', tipo: 'Gasto' }));
  assert.equal((await c.api('update', { mes: 'Abril', row: a.row, esperado: { c: 'Otro', v: 1 }, concepto: 'Cine', valor: 60000, categoria: 'Entretenimiento', fecha: Y + '-04-10' })).ok, false);
  const e = ok(await c.api('update', { mes: 'Abril', row: a.row, esperado: { c: 'Cine', v: 50000 }, concepto: 'Cine', valor: 60000, categoria: 'Entretenimiento', fecha: Y + '-05-02', tipo: 'Gasto' }));
  assert.equal(e.mes, 'Mayo'); assert.equal(e.movido, true);
  assert.equal(ok(await c.api('month', { mes: 'Abril' })).month.movs.length, 0);
  const mayo = ok(await c.api('month', { mes: 'Mayo' })).month;
  assert.equal(mayo.movs[0].v, 60000);
  ok(await c.api('delete', { mes: 'Mayo', row: a.row, esperado: { c: 'Cine', v: 60000 } }));
  assert.equal(ok(await c.api('month', { mes: 'Mayo' })).month.movs.length, 0);
});

test('gastos fijos: alta en varios meses, pago, edición y borrado', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  const r = ok(await c.api('addFixed', { mes: 'Enero', alcance: 'todos', concepto: 'Arriendo', presupuesto: 1000000, categoria: 'Casa', dia: 5, cuenta: 'Banco' }));
  assert.equal(r.meses, 12);
  assert.equal((await c.api('addFixed', { mes: 'Enero', alcance: 'todos', concepto: 'arriendo', presupuesto: 1, categoria: 'Casa' })).ok, false);
  let m = ok(await c.api('month', { mes: 'Febrero' })).month;
  assert.equal(m.fijos.length, 1); assert.equal(m.fijosTot.pendiente, 1000000);
  ok(await c.api('setFixed', { mes: 'Febrero', row: m.fijos[0].row, estado: 'Pagado', real: 950000 }));
  m = ok(await c.api('month', { mes: 'Febrero' })).month;
  assert.equal(m.fijosTot.pagado, 950000); assert.equal(m.kpi.gastado, 950000);
  ok(await c.api('editFixed', { mes: 'Febrero', row: m.fijos[0].row, alcance: 'siguientes', concepto: 'Arriendo', presupuesto: 1100000, categoria: 'Casa', dia: 5, cuenta: 'Banco' }));
  assert.equal(ok(await c.api('month', { mes: 'Marzo' })).month.fijos[0].p, 1100000);
  assert.equal(ok(await c.api('month', { mes: 'Enero' })).month.fijos[0].p, 1000000);
  const d = await c.api('delFixed', { mes: 'Febrero', row: m.fijos[0].row, alcance: 'todos' });
  assert.equal(d.conservados, 1);                                                       // el pagado se conserva
});

test('ahorro: aportes, gasto pagado con ahorro, editar y borrar', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  ok(await c.api('addIncome', { mes: 'Mayo', concepto: 'Sueldo', real: 4000000 }));
  ok(await c.api('setPlan', { tipo: 'meta', nombre: 'Fondo de emergencia', valor: 500000, mes: 'Enero', alcance: 'todos' }));
  ok(await c.api('addSaving', { mes: 'Mayo', row: 31, monto: 500000, cuenta: 'Banco' }));
  let m = ok(await c.api('month', { mes: 'Mayo' })).month;
  assert.equal(m.ahorro[0].r, 500000); assert.equal(m.ahorro[0].cuenta, 'Banco'); assert.equal(m.kpi.disponible, 3500000);
  // gasto pagado con ahorro: cuenta como gasto del mes, baja la meta y no cambia «disponible»
  const g = ok(await c.api('add', { id: 'v1', concepto: 'Reparación', valor: 120000, categoria: 'Casa', fecha: Y + '-05-10', tipo: 'Gasto', ahorro: 0 }));
  m = ok(await c.api('month', { mes: 'Mayo' })).month;
  assert.equal(m.ahorro[0].r, 380000); assert.equal(m.kpi.gastado, 120000); assert.equal(m.kpi.disponible, 3500000);
  assert.equal(m.movs[0].ahorro, 0);
  assert.equal(m.movs[0].id, 'ah0-v1');
  ok(await c.api('update', { mes: 'Mayo', row: g.row, esperado: { c: 'Reparación', v: 120000 }, concepto: 'Reparación', valor: 100000, categoria: 'Casa', fecha: Y + '-05-10', tipo: 'Gasto' }));
  assert.equal(ok(await c.api('month', { mes: 'Mayo' })).month.ahorro[0].r, 400000);
  ok(await c.api('update', { mes: 'Mayo', row: g.row, concepto: 'Reparación', valor: 100000, categoria: 'Casa', fecha: Y + '-06-01', tipo: 'Gasto' }));
  assert.equal(ok(await c.api('month', { mes: 'Mayo' })).month.ahorro[0].r, 500000);
  assert.equal(ok(await c.api('month', { mes: 'Junio' })).month.ahorro[0].r, -100000);
  ok(await c.api('delete', { mes: 'Junio', row: g.row }));
  assert.equal(ok(await c.api('month', { mes: 'Junio' })).month.ahorro[0].r, 0);
  assert.equal((await c.api('add', { id: 'v2', concepto: 'x', valor: 5, categoria: 'Casa', fecha: Y + '-05-10', ahorro: 7 })).ok, false);          // meta inexistente
  // una transferencia sí puede sacar plata de una meta (v32): no es aporte, así que el ahorro del mes no cambia
  const t3 = ok(await c.api('add', { id: 'v3', concepto: 'x', valor: 5, categoria: 'Casa', fecha: Y + '-05-10', tipo: 'Transferencia', cuenta: 'Banco', destino: 'Efectivo', ahorro: 0 }));
  assert.equal(ok(await c.api('month', { mes: 'Mayo' })).month.ahorro[0].r, 500000);
  ok(await c.api('delete', { mes: 'Mayo', row: t3.row }));
  // aporte que pasa a otra cuenta: queda como transferencia hacia esa cuenta
  ok(await c.api('addSaving', { mes: 'Mayo', row: 32, monto: 200000, cuenta: 'Efectivo', destino: 'Banco', id: 'ap1', fecha: Y + '-05-15' }));
  const cu = ok(await c.api('accounts')).cuentas;
  assert.equal(cu.lista.find(x => x.n === 'Banco').rec, 200000);
});

test('Ocio: sobrante que pasa al mes siguiente, monto propio y mes de inicio', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  ok(await c.api('setOcio', { mes: 'Enero', monto: 300000, alcance: 'todos' }));
  ok(await c.api('add', { id: 'o1', concepto: 'Cine', valor: 200000, categoria: 'Entretenimiento', fecha: Y + '-01-10' }));
  ok(await c.api('add', { id: 'o2', concepto: 'Cena', valor: 350000, categoria: 'Personal', fecha: Y + '-02-10' }));
  const ene = ok(await c.api('month', { mes: 'Enero' })).month.ocio, feb = ok(await c.api('month', { mes: 'Febrero' })).month.ocio, mar = ok(await c.api('month', { mes: 'Marzo' })).month.ocio;
  assert.deepEqual([ene.sobrante, feb.sobrante, mar.sobrante], [0, 100000, 50000]);
  assert.equal(feb.pres, 400000); assert.equal(feb.rest, 50000); assert.equal(ene.auto, false);
  ok(await c.api('setStart', { mes: 'Marzo' }));
  assert.equal(ok(await c.api('month', { mes: 'Marzo' })).month.ocio.sobrante, 0);
  ok(await c.api('setOcio', { mes: 'Enero', monto: null, alcance: 'todos' }));
  assert.equal(ok(await c.api('month', { mes: 'Enero' })).month.ocio.auto, true);
});

test('cada persona solo ve lo suyo', async () => {
  const env = nuevoEntorno();
  const a = await usuario(env, 'a@x.co', AK('a')), b = await usuario(env, 'b@x.co', AK('b'));
  const m = ok(await a.api('add', { id: 'g1', concepto: 'Privado', valor: 1000, categoria: 'Casa', fecha: Y + '-03-05' }));
  assert.equal(ok(await b.api('month', { mes: 'Marzo' })).month.movs.length, 0);
  assert.equal((await b.api('delete', { mes: 'Marzo', row: m.row })).ok, false);
  assert.equal(ok(await a.api('month', { mes: 'Marzo' })).month.movs.length, 1);
  ok(await b.api('add', { id: 'g1', concepto: 'Mío', valor: 5, categoria: 'Casa', fecha: Y + '-03-05' }));               // mismo id en otra cuenta: no choca
  assert.equal(ok(await a.api('month', { mes: 'Marzo' })).month.movs[0].c, 'Privado');
});

test('listas: no deja quitar lo que ya se usa; meta: borrado con confirmación', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  ok(await c.api('add', { id: 'g1', concepto: 'x', valor: 10, categoria: 'Casa', fecha: Y + '-03-05', cuenta: 'Banco' }));
  const cfg = ok(await c.api('bootstrap')).config.listas;
  const sinCasa = { categorias: cfg.cats.map(x => (x.n === 'Casa' ? { n: 'Hogar' } : x)), cuentas: cfg.cuentas, metas: cfg.metas };
  const r = await c.api('setLists', sinCasa);
  assert.equal(r.ok, false); assert.match(r.error, /Casa/);
  ok(await c.api('setLists', { categorias: cfg.cats.map(x => (x.n === 'Moto' ? { n: 'Moto grande' } : x)), cuentas: cfg.cuentas.map(x => (x.n === 'Efectivo' ? { n: 'Efectivo', ini: 50000 } : x)), metas: cfg.metas }));
  assert.equal(ok(await c.api('accounts')).cuentas.lista.find(x => x.n === 'Efectivo').saldo, 50000);
  ok(await c.api('addSaving', { mes: 'Marzo', row: 31, monto: 100000, cuenta: 'Banco' }));
  const p = ok(await c.api('delGoal', { nombre: 'Fondo de emergencia' }));
  assert.equal(p.pendiente, true);
  ok(await c.api('delGoal', { nombre: 'Fondo de emergencia', forzar: true }));
  assert.deepEqual(ok(await c.api('bootstrap')).config.metas, ['Meta de ahorro 2']);
  const n = ok(await c.api('addGoal', { nombre: 'Viaje', objetivo: 3000000, mensual: 250000, mes: 'Marzo', alcance: 'siguientes' }));
  assert.equal(n.meses, 10);
  const y = ok(await c.api('year')).year;
  assert.equal(y.metas.find(m => m.n === 'Viaje').obj, 3000000);
});

test('exportar e importar son simétricos y reemplazan lo anterior', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  ok(await c.api('addIncome', { mes: 'Mayo', concepto: 'Sueldo', real: 4000000, presupuesto: 4000000, cuenta: 'Banco' }));
  ok(await c.api('addFixed', { mes: 'Mayo', alcance: 'este', concepto: 'Internet', presupuesto: 90000, categoria: 'Facturas', dia: 3, cuenta: 'Banco' }));
  ok(await c.api('add', { id: 'a1', concepto: 'Mercado', valor: 100000, categoria: 'Casa', fecha: Y + '-05-05', cuenta: 'Banco' }));
  ok(await c.api('setPlan', { tipo: 'meta', nombre: 'Fondo de emergencia', valor: 300000, mes: 'Enero', alcance: 'todos' }));
  ok(await c.api('addSaving', { mes: 'Mayo', row: 31, monto: 300000, cuenta: 'Banco' }));
  ok(await c.api('add', { id: 'a2', concepto: 'Repuesto', valor: 40000, categoria: 'Casa', fecha: Y + '-05-06', ahorro: 0 }));
  ok(await c.api('setOcio', { mes: 'Mayo', monto: 250000 }));
  const antes = ok(await c.api('export')).data;
  const otro = await usuario(env, 'b@x.co', AK('b'));
  ok(await otro.post('/api', { action: 'import', data: antes }, { 'X-Importar': '1' }));
  const despues = ok(await otro.api('export')).data;
  assert.deepEqual(despues, antes);
  for (const mes of ['Mayo', 'Junio']) assert.deepEqual(sinRow(ok(await otro.api('month', { mes })).month), sinRow(ok(await c.api('month', { mes })).month));
  assert.deepEqual(ok(await otro.api('year')).year, ok(await c.api('year')).year);
  assert.deepEqual(ok(await otro.api('accounts')).cuentas, ok(await c.api('accounts')).cuentas);
  // reimportar reemplaza (no duplica)
  ok(await otro.post('/api', { action: 'import', data: antes }, { 'X-Importar': '1' }));
  assert.equal(ok(await otro.api('month', { mes: 'Mayo' })).month.movs.length, 2);
});

test('cambiar contraseña y borrar cuenta', async () => {
  const env = nuevoEntorno();
  const c = await usuario(env);
  assert.equal((await c.post('/api/auth/password', { ak: AK('e'), nak: AK('f') })).ok, false);
  ok(await c.post('/api/auth/password', { ak: AK('a'), nak: AK('f') }));
  assert.equal((await cliente(env).entrar('a@x.co', AK('a'))).status, 401);
  const d = cliente(env); ok(await d.entrar('a@x.co', AK('f')));
  ok(await d.api('add', { id: 'g1', concepto: 'x', valor: 10, categoria: 'Casa', fecha: Y + '-03-05' }));
  ok(await d.post('/api/auth/delete', { ak: AK('f') }));
  assert.equal((await d.api('ping')).status, 401);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM movs').get().n, 0);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM cats').get().n, 0);
});

test('código de invitación y registro cerrado', async () => {
  const env = nuevoEntorno();
  env.CODIGO_INVITACION = 'abrete-sesamo';
  const c = cliente(env);
  const r = await c.registrar('a@x.co', AK('a'));
  assert.equal(r.ok, false); assert.match(r.error, /invitaci/i);
  assert.equal((await c.post('/api/auth/register', { email: 'a@x.co', ak: AK('a'), codigo: 'abrete-sesamo' })).ok, true);
  const env2 = nuevoEntorno(); env2.REGISTRO = 'cerrado';
  assert.equal((await cliente(env2).registrar('b@x.co', AK('b'))).ok, false);
});
