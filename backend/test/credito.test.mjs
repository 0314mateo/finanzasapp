import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevoEntorno, cliente, AK } from './helpers.mjs';
import { despachar } from '../src/actions.js';

const Y = new Date().getUTCFullYear();
const AHORA = new Date(Date.UTC(Y, 3, 12, 15));                     // 12 de abril
const ok = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const mal = async (p, texto) => { try { await p; } catch (e) { assert.match(e.message, texto); return; } assert.fail('debía fallar: ' + texto); };
let n = 0;
async function nuevo(email = 'p' + (++n) + '@x.co') {
  const env = nuevoEntorno(); const c = cliente(env);
  ok(await c.registrar(email, AK('a')));
  const persona = env.DB.raw.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  const api = (action, d = {}) => despachar(env, persona, { action, ...d }, AHORA);
  return { env, c, persona, api };
}
let seq = 0;
const id = () => 'id-' + (++seq);
const fecha = (m, d) => `${Y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const saldo = async (api, nombre, year) => (ok(await api('accounts', year ? { year } : {})).cuentas.lista.find(x => x.n === nombre) || {}).saldo;
async function conTarjeta() {
  const t = await nuevo();
  ok(await t.api('setOpening', { cuenta: 'Banco', valor: 1000000 }));
  ok(await t.api('saveCard', { nombre: 'Visa', cupo: 2000000, corte: 15, pago: 30, deuda: 100000 }));
  return t;
}

test('tarjeta: la compra sube la deuda, el pago la baja y solo la compra cuenta como gasto', async () => {
  const { api } = await conTarjeta();
  assert.equal(await saldo(api, 'Visa'), -100000);                                // deuda inicial
  const cat = ok(await api('bootstrap', { mes: 'Abril' })).config.categorias[0].n;
  ok(await api('add', { id: id(), concepto: 'Supermercado', valor: 300000, categoria: cat, fecha: fecha(4, 5), cuenta: 'Visa' }));
  assert.equal(await saldo(api, 'Visa'), -400000);
  assert.equal(await saldo(api, 'Banco'), 1000000);                               // el banco no se mueve al comprar
  ok(await api('payCredit', { pos: 10, monto: 150000, cuenta: 'Banco', fecha: fecha(4, 10), id: id() }));
  assert.equal(await saldo(api, 'Visa'), -250000);
  assert.equal(await saldo(api, 'Banco'), 850000);
  const mes = ok(await api('month', { mes: 'Abril' })).month;
  assert.equal(mes.kpi.gastado, 300000, 'pagar la tarjeta no es un gasto');
  const t = ok(await api('credit')).credito.tarjetas[0];
  assert.equal(t.deuda, 250000); assert.equal(t.disponible, 1750000); assert.equal(t.uso, 0.125);
  assert.equal(t.proxCorte.iso, fecha(4, 15)); assert.equal(t.proxCorte.dias, 3);
  assert.equal(t.proxPago.iso, fecha(4, 30));
  // la tarjeta aparece para pagar gastos, pero no para ingresos
  const cfg = ok(await api('bootstrap')).config;
  assert.ok(cfg.cuentasGasto.includes('Visa')); assert.ok(!cfg.cuentas.includes('Visa')); assert.ok(cfg.cuentasTodas.includes('Visa'));
});

test('disponible: cuenta la deuda de la tarjeta, no cuenta los préstamos', async () => {
  const { api } = await conTarjeta();
  const antes = ok(await api('year')).year.kpi;
  assert.equal(antes.saldoIni, 1000000 - 100000);
  ok(await api('saveDebt', { tipo: 'deuda', nombre: 'Banco Pichincha', monto: 500000, cuenta: 'Banco', fecha: fecha(4, 1), id: id() }));
  const des = ok(await api('year')).year.kpi;
  assert.equal(des.saldoIni, antes.saldoIni);
  assert.equal(des.disponible, antes.disponible, 'un préstamo no es ingreso ni gasto');
});

test('deuda mía: el préstamo entra a la cuenta, los abonos la bajan y no se puede abonar de más', async () => {
  const { api } = await nuevo();
  ok(await api('saveDebt', { tipo: 'deuda', nombre: 'Papá', monto: 500000, cuenta: 'Banco', fecha: fecha(4, 1), id: id(), cuota: 100000, limite: fecha(12, 31), nota: 'sin interés' }));
  assert.equal(await saldo(api, 'Banco'), 500000); assert.equal(await saldo(api, 'Papá'), -500000);
  ok(await api('payCredit', { pos: 10, monto: 200000, cuenta: 'Banco', fecha: fecha(4, 8), id: id() }));
  const d = ok(await api('credit')).credito.deudas[0];
  assert.deepEqual([d.original, d.abonado, d.pendiente, d.pct, d.cuota, d.nota, d.saldada, d.vencida], [500000, 200000, 300000, 0.4, 100000, 'sin interés', false, false]);
  await mal(api('payCredit', { pos: 10, monto: 300001, cuenta: 'Banco', fecha: fecha(4, 9), id: id() }), /mayor que lo que debes/);
  ok(await api('payCredit', { pos: 10, monto: 300000, cuenta: 'Banco', fecha: fecha(4, 9), id: id() }));
  assert.equal(ok(await api('credit')).credito.deudas[0].saldada, true);
  assert.equal(await saldo(api, 'Banco'), 0);
  const gast = ok(await api('month', { mes: 'Abril' })).month.kpi.gastado;
  assert.equal(gast, 0, 'ni el préstamo ni los abonos son gasto');
});

test('lo que me deben: prestar baja mi cuenta, cobrar la sube; una deuda anterior arranca con su saldo', async () => {
  const { api } = await nuevo();
  ok(await api('setOpening', { cuenta: 'Efectivo', valor: 400000 }));
  ok(await api('saveDebt', { tipo: 'cobrar', nombre: 'Juan', monto: 150000, cuenta: 'Efectivo', fecha: fecha(4, 2), id: id() }));
  assert.equal(await saldo(api, 'Efectivo'), 250000); assert.equal(await saldo(api, 'Juan'), 150000);
  ok(await api('payCredit', { pos: 10, monto: 50000, cuenta: 'Banco', fecha: fecha(4, 6), id: id() }));
  assert.equal(await saldo(api, 'Banco'), 50000);
  const j = ok(await api('credit')).credito.cobrar[0];
  assert.deepEqual([j.original, j.abonado, j.pendiente], [150000, 50000, 100000]);
  await mal(api('payCredit', { pos: 10, monto: 100001, cuenta: 'Banco', fecha: fecha(4, 7), id: id() }), /mayor que lo que te deben/);
  // «ya existía»: sin cuenta, el saldo arranca desde ahí y no mueve ninguna cuenta
  ok(await api('saveDebt', { tipo: 'deuda', nombre: 'Crédito carro', monto: 8000000, cuenta: '', id: id() }));
  assert.equal(await saldo(api, 'Crédito carro'), -8000000);
  assert.equal(await saldo(api, 'Banco'), 50000);
  assert.equal(ok(await api('credit')).credito.resumen.meDeben, 100000);
  assert.equal(ok(await api('credit')).credito.resumen.deboDeudas, 8000000);
});

test('deuda vencida: avisa cuando pasó la fecha límite y aún falta pagar', async () => {
  const { api } = await nuevo();
  ok(await api('saveDebt', { tipo: 'deuda', nombre: 'Tía', monto: 1000, cuenta: '', id: id(), limite: fecha(3, 1) }));
  const d = ok(await api('credit')).credito.deudas[0];
  assert.equal(d.vencida, true); assert.ok(d.diasLimite < 0);
});

test('compra a cuotas con intereses: registra compra e intereses y calcula el avance por calendario', async () => {
  const { api } = await conTarjeta();
  const cats = ok(await api('bootstrap')).config.categorias.map(x => x.n);
  const r = ok(await api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'Nevera', categoria: cats[0], capital: 1200000, cuotas: 12, tasa: 2, fecha: fecha(1, 10) }));
  assert.ok(Math.abs(r.cuota - 113471.52) < 1, 'cuota francesa al 2 % mensual: ' + r.cuota);
  assert.equal(Math.round(r.cuota * 12 - 1200000), Math.round(r.interes));
  assert.equal(await saldo(api, 'Visa'), -(100000 + 1200000 + r.interes));
  const enero = ok(await api('month', { mes: 'Enero' })).month.movs.filter(m => /Nevera/.test(m.c));
  assert.equal(enero.length, 2); assert.ok(enero.some(m => /^Intereses/.test(m.c)));
  const p = ok(await api('credit')).credito.tarjetas[0].planes[0];
  assert.deepEqual([p.n, p.pagadas, p.restantes, p.fin], [12, 3, 9, `${Y + 1}-01-10`]);   // 10 de enero → 12 de abril: 3 cuotas cumplidas
  assert.equal(ok(await api('credit')).credito.tarjetas[0].enCuotas, p.restantes * p.cuota);
  // se borra el plan y, si se pide, también los gastos que creó
  ok(await api('delInstallment', { id: p.id, conMovs: true }));
  assert.equal(ok(await api('credit')).credito.tarjetas[0].planes.length, 0);
  assert.equal(await saldo(api, 'Visa'), -100000);
});

test('compra a cuotas sin intereses o con la cuota que dice el banco', async () => {
  const { api } = await conTarjeta();
  const cat = ok(await api('bootstrap')).config.categorias[0].n;
  const a = ok(await api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'TV', categoria: cat, capital: 900000, cuotas: 3, fecha: fecha(4, 1) }));
  assert.deepEqual([a.cuota, a.interes], [300000, 0]);
  const b = ok(await api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'Celular', categoria: cat, capital: 1000000, cuotas: 10, cuota: 112000, fecha: fecha(4, 2) }));
  assert.equal(b.interes, 120000);
  await mal(api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'x', categoria: cat, capital: 1000000, cuotas: 10, cuota: 50000, fecha: fecha(4, 2) }), /no alcanzas/);
  await mal(api('addInstallment', { id: id(), tarjeta: 'Banco', concepto: 'x', categoria: cat, capital: 1000, cuotas: 2, fecha: fecha(4, 2) }), /tarjeta/);
  // reintento con el mismo identificador (se cayó la conexión): no duplica
  const rep = id();
  ok(await api('addInstallment', { id: rep, tarjeta: 'Visa', concepto: 'Mesa', categoria: cat, capital: 100000, cuotas: 2, fecha: fecha(4, 3) }));
  assert.equal(ok(await api('addInstallment', { id: rep, tarjeta: 'Visa', concepto: 'Mesa', categoria: cat, capital: 100000, cuotas: 2, fecha: fecha(4, 3) })).duplicado, true);
  assert.equal(ok(await api('credit')).credito.tarjetas[0].planes.length, 3);
});

test('guardar las listas de Ajustes no borra tarjetas ni deudas, y los nombres no se repiten', async () => {
  const { api } = await conTarjeta();
  ok(await api('saveDebt', { tipo: 'deuda', nombre: 'Papá', monto: 10, cuenta: '', id: id() }));
  const cfg = ok(await api('bootstrap')).config;
  ok(await api('setLists', { categorias: cfg.listas.cats, cuentas: cfg.listas.cuentas, metas: cfg.listas.metas }));
  const c = ok(await api('credit')).credito;
  assert.equal(c.tarjetas.length, 1); assert.equal(c.deudas.length, 1);
  const cuentas = cfg.listas.cuentas.map(x => ({ ...x })); cuentas[3] = { n: 'visa', ini: 0 };
  await mal(api('setLists', { categorias: cfg.listas.cats, cuentas, metas: cfg.listas.metas }), /ya es una tarjeta o deuda/);
  await mal(api('saveCard', { nombre: 'Banco', cupo: 1 }), /Ya hay una cuenta/);
});

test('borrar una tarjeta o deuda: solo si no tiene movimientos', async () => {
  const { api } = await conTarjeta();
  ok(await api('saveDebt', { tipo: 'cobrar', nombre: 'Ana', monto: 10, cuenta: '', id: id() }));
  ok(await api('delCredit', { pos: 11 }));                                         // sin movimientos: se puede
  const cat = ok(await api('bootstrap')).config.categorias[0].n;
  ok(await api('add', { id: id(), concepto: 'x', valor: 5, categoria: cat, fecha: fecha(4, 1), cuenta: 'Visa' }));
  await mal(api('delCredit', { pos: 10 }), /tiene movimientos/);
  await mal(api('saveCard', { pos: 10, nombre: 'Mastercard', cupo: 1 }), /no se puede renombrar/);
  ok(await api('saveCard', { pos: 10, nombre: 'Visa', cupo: 3000000, corte: 20 }));  // cambiar cupo y fechas sí
  assert.equal(ok(await api('credit')).credito.tarjetas[0].cupo, 3000000);
});

test('año nuevo: la tarjeta sigue con su deuda, lo saldado no se copia y los planes siguen visibles', async () => {
  const { api } = await conTarjeta();
  const cat = ok(await api('bootstrap')).config.categorias[0].n;
  ok(await api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'Nevera', categoria: cat, capital: 600000, cuotas: 6, fecha: fecha(11, 20) }));
  ok(await api('saveDebt', { tipo: 'deuda', nombre: 'Saldada', monto: 100, cuenta: '', id: id() }));
  ok(await api('saveDebt', { tipo: 'cobrar', nombre: 'Pendiente', monto: 90, cuenta: '', id: id(), limite: `${Y + 1}-02-01` }));
  ok(await api('payCredit', { pos: 11, monto: 100, cuenta: 'Banco', fecha: fecha(4, 1), id: id() }));
  ok(await api('newYear', { year: Y + 1 }));
  const c = ok(await api('credit', { year: Y + 1 })).credito;
  assert.equal(c.tarjetas.length, 1);
  assert.equal(c.tarjetas[0].deuda, 100000 + 600000);                              // arrastra todo lo que se debe
  assert.equal(c.tarjetas[0].cupo, 2000000); assert.equal(c.tarjetas[0].corte, 15);
  assert.equal(c.deudas.length, 0, 'la deuda saldada se queda en el año anterior');
  assert.equal(c.cobrar.length, 1); assert.equal(c.cobrar[0].pendiente, 90); assert.equal(c.cobrar[0].limite, `${Y + 1}-02-01`);
  assert.equal(c.tarjetas[0].planes.length, 1, 'el plan de cuotas viene del año anterior');
  assert.equal(ok(await api('credit', { year: Y })).credito.deudas.length, 1);
});

test('copia completa: exportar e importar conserva tarjetas, deudas y planes', async () => {
  const a = await conTarjeta();
  const cat = ok(await a.api('bootstrap')).config.categorias[0].n;
  ok(await a.api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'Nevera', categoria: cat, capital: 600000, cuotas: 6, tasa: 1.5, fecha: fecha(2, 3) }));
  ok(await a.api('saveDebt', { tipo: 'deuda', nombre: 'Papá', monto: 400000, cuenta: 'Banco', fecha: fecha(2, 4), id: id(), cuota: 50000, nota: 'x' }));
  ok(await a.api('payCredit', { pos: 11, monto: 100000, cuenta: 'Banco', fecha: fecha(3, 4), id: id() }));
  const antes = ok(await a.api('credit')).credito;
  const datos = ok(await a.api('export')).data;
  assert.equal(datos.cuotas.length, 1);
  const b = await nuevo();
  ok(await b.api('import', { data: datos }));
  assert.deepEqual(ok(await b.api('credit')).credito, antes);
  assert.deepEqual(ok(await b.api('accounts')).cuentas, ok(await a.api('accounts')).cuentas);
  // un archivo mal armado no entra
  const malo = JSON.parse(JSON.stringify(datos)); malo.cuentas[11].tipo = 'otra';
  await mal(b.api('import', { data: malo }), /no válida/);
});

test('seguridad: nadie toca los planes ni las tarjetas de otra persona; límite de 20 especiales', async () => {
  const a = await conTarjeta();
  const cat = ok(await a.api('bootstrap')).config.categorias[0].n;
  ok(await a.api('addInstallment', { id: id(), tarjeta: 'Visa', concepto: 'Nevera', categoria: cat, capital: 600000, cuotas: 6, fecha: fecha(2, 3) }));
  const planId = ok(await a.api('credit')).credito.tarjetas[0].planes[0].id;
  const c3 = cliente(a.env); ok(await c3.registrar('intruso@x.co', AK('c')));
  await mal(despachar(a.env, a.env.DB.raw.prepare('SELECT id FROM users WHERE email = ?').get('intruso@x.co').id, { action: 'delInstallment', id: planId }, AHORA), /no existe/);
  assert.equal(ok(await a.api('credit')).credito.tarjetas[0].planes.length, 1);
  const t = await nuevo();
  for (let i = 0; i < 20; i++) ok(await t.api('saveDebt', { tipo: 'deuda', nombre: 'D' + i, monto: 1, cuenta: '', id: id() }));
  await mal(t.api('saveDebt', { tipo: 'deuda', nombre: 'D20', monto: 1, cuenta: '', id: id() }), /máximo/);
});
