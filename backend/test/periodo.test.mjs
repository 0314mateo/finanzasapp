import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevoEntorno, cliente, AK } from './helpers.mjs';
import { despachar } from '../src/actions.js';

const Y = new Date().getUTCFullYear();
const ok = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const mal = async (p, texto) => { try { await p; } catch (e) { assert.match(e.message, texto); return; } assert.fail('debía fallar: ' + texto); };
const f = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
let n = 0, seq = 0;
const id = () => 'p-' + (++seq);
async function nuevo(ahora = new Date(Date.UTC(Y, 3, 12, 15))) {
  const env = nuevoEntorno(); const c = cliente(env); const email = 'q' + (++n) + '@x.co';
  ok(await c.registrar(email, AK('a')));
  const persona = env.DB.raw.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  return { env, persona, api: (action, d = {}) => despachar(env, persona, { action, ...d }, ahora) };
}
const cat = async api => ok(await api('bootstrap')).config.categorias[0].n;

test('por defecto el mes es el del calendario', async () => {
  const { api } = await nuevo();
  const c = ok(await api('bootstrap')).config;
  assert.equal(c.diaMes, 1);
  const r = ok(await api('add', { id: id(), concepto: 'x', valor: 1000, categoria: await cat(api), fecha: f(Y, 4, 27) }));
  assert.equal(r.mes, 'Abril');
});

test('con día 25: del 25 en adelante el movimiento va al mes siguiente', async () => {
  const { api } = await nuevo();
  ok(await api('setPeriod', { dia: 25 }));
  assert.equal(ok(await api('bootstrap')).config.diaMes, 25);
  const c = await cat(api);
  assert.equal(ok(await api('add', { id: id(), concepto: 'a', valor: 1000, categoria: c, fecha: f(Y, 4, 24) })).mes, 'Abril');
  assert.equal(ok(await api('add', { id: id(), concepto: 'b', valor: 2000, categoria: c, fecha: f(Y, 4, 25) })).mes, 'Mayo');
  assert.equal(ok(await api('add', { id: id(), concepto: 'c', valor: 3000, categoria: c, fecha: f(Y, 5, 3) })).mes, 'Mayo');
  const mayo = ok(await api('month', { mes: 'Mayo' })).month;
  assert.equal(mayo.kpi.gastado, 5000);
  assert.equal(ok(await api('month', { mes: 'Abril' })).month.kpi.gastado, 1000);
});

test('el mes actual también sigue el período', async () => {
  const dia26 = new Date(Date.UTC(Y, 3, 26, 15));
  const { api } = await nuevo(dia26);
  assert.equal(ok(await api('bootstrap')).config.mesActual, 'Abril');
  ok(await api('setPeriod', { dia: 25 }));
  assert.equal(ok(await api('bootstrap')).config.mesActual, 'Mayo');
});

test('diciembre 25–31 pertenece a enero del año siguiente', async () => {
  const { api } = await nuevo();
  ok(await api('setPeriod', { dia: 25 }));
  const c = await cat(api);
  await mal(api('add', { id: id(), concepto: 'd', valor: 1000, categoria: c, fecha: f(Y, 12, 27) }), new RegExp('Enero de ' + (Y + 1)));
  ok(await api('newYear', { year: Y + 1 }));
  assert.equal(ok(await api('bootstrap', { year: Y + 1 })).config.diaMes, 25, 'el año nuevo hereda el día');
  const r = ok(await api('add', { year: Y + 1, id: id(), concepto: 'd', valor: 1000, categoria: c, fecha: f(Y, 12, 27) }));
  assert.equal(r.mes, 'Enero');
  assert.equal(ok(await api('month', { year: Y + 1, mes: 'Enero' })).month.kpi.gastado, 1000);
  await mal(api('add', { year: Y + 1, id: id(), concepto: 'e', valor: 1000, categoria: c, fecha: f(Y, 12, 20) }), /fecha es de/);
});

test('cambiar el día vale para todos los años de la persona', async () => {
  const { api } = await nuevo();
  ok(await api('newYear', { year: Y + 1 }));
  ok(await api('setPeriod', { dia: 15 }));
  assert.equal(ok(await api('bootstrap', { year: Y + 1 })).config.diaMes, 15);
  assert.equal(ok(await api('bootstrap', { year: Y })).config.diaMes, 15);
});

test('editar sin cambiar la fecha conserva el mes del movimiento; día inválido se rechaza', async () => {
  const { api } = await nuevo();
  const c = await cat(api);
  const r = ok(await api('add', { id: id(), concepto: 'viejo', valor: 1000, categoria: c, fecha: f(Y, 4, 28) }));   // abril con día 1
  ok(await api('setPeriod', { dia: 25 }));
  const ed = ok(await api('update', { row: r.row, concepto: 'viejo2', valor: 1500, categoria: c, fecha: f(Y, 4, 28), cuenta: '', tipo: 'Gasto' }));
  assert.equal(ed.mes, 'Abril');
  const mv = ok(await api('update', { row: r.row, concepto: 'viejo2', valor: 1500, categoria: c, fecha: f(Y, 4, 29), cuenta: '', tipo: 'Gasto' }));
  assert.equal(mv.mes, 'Mayo');
  await mal(api('setPeriod', { dia: 31 }), /entre 1 y 28/);
  await mal(api('setPeriod', { dia: 0 }), /entre 1 y 28/);
});

test('acomodar: los movimientos pasan al mes que les toca y el sueldo recibido se corre un mes (una sola vez)', async () => {
  const { api } = await nuevo();
  const c = await cat(api);
  ok(await api('add', { id: id(), concepto: 'cena', valor: 40000, categoria: c, fecha: f(Y, 11, 27) }));      // con día 1 va a noviembre
  ok(await api('add', { id: id(), concepto: 'mercado', valor: 10000, categoria: c, fecha: f(Y, 11, 10) }));
  ok(await api('addIncome', { mes: 'Noviembre', concepto: 'Salario', real: 3000000 }));                       // recibido el 25 de noviembre
  await mal(api('realign', {}), /Primero elige/);
  ok(await api('setPeriod', { dia: 25 }));
  const vista = ok(await api('realign', { aplicar: false }));
  assert.equal(vista.movs, 1);
  assert.deepEqual(vista.ingresos.map(x => [x.concepto, x.de, x.a, x.monto]), [['Salario', 'Noviembre', 'Diciembre', 3000000]]);
  assert.equal(ok(await api('month', { mes: 'Noviembre' })).month.kpi.gastado, 50000, 'la vista previa no cambia nada');
  ok(await api('realign', { aplicar: true }));
  assert.equal(ok(await api('month', { mes: 'Noviembre' })).month.kpi.gastado, 10000);
  assert.equal(ok(await api('month', { mes: 'Diciembre' })).month.kpi.gastado, 40000);
  const dic = ok(await api('month', { mes: 'Diciembre' })).month, nov = ok(await api('month', { mes: 'Noviembre' })).month;
  assert.equal(dic.ingresos.find(i => i.c === 'Salario').r, 3000000);
  assert.ok(!nov.ingresos.find(i => i.c === 'Salario' && i.r));
  const otra = ok(await api('realign', { aplicar: true }));
  assert.equal(otra.ingresosYaHechos, true);
  assert.equal(otra.ingresos.length, 0, 'no se corre dos veces');
  assert.equal(ok(await api('month', { mes: 'Diciembre' })).month.ingresos.find(i => i.c === 'Salario').r, 3000000);
});

test('acomodar pagos: los gastos fijos pagados y los aportes pasan al mes que les toca, eligiendo cuáles (una sola vez)', async () => {
  const { api } = await nuevo();
  const c = await cat(api);
  for (const mes of ['Octubre', 'Noviembre']) {
    ok(await api('addFixed', { mes, concepto: 'Arriendo', presupuesto: 1000000, categoria: c, dia: 5, alcance: 'este' }));
    ok(await api('addFixed', { mes, concepto: 'Internet', presupuesto: 90000, categoria: c, dia: 8, alcance: 'este' }));
    const m = ok(await api('month', { mes })).month;
    for (const fx of m.fijos) ok(await api('setFixed', { mes, row: fx.row, estado: 'Pagado' }));
  }
  const meta = ok(await api('addGoal', { nombre: 'Viaje', objetivo: 1000000, mensual: 0, mes: 'Noviembre', alcance: 'este' }));
  const metaRow = ok(await api('month', { mes: 'Noviembre' })).month.ahorro.find(a => a.n === 'Viaje');
  ok(await api('fixSaving', { mes: 'Noviembre', row: metaRow.row, real: 200000 }));
  await mal(api('realignPays', {}), /Primero elige/);
  ok(await api('setPeriod', { dia: 25 }));
  assert.equal(ok(await api('bootstrap')).config.pagosPend, true);
  const vista = ok(await api('realignPays', { aplicar: false }));
  assert.equal(vista.fijos.length, 4);
  assert.equal(vista.aportes.length, 1);
  assert.equal(ok(await api('month', { mes: 'Diciembre' })).month.fijosTot.pagado, 0, 'la vista previa no cambia nada');
  const dejar = vista.fijos.find(x => x.concepto === 'Internet' && x.de === 'Octubre').clave;
  ok(await api('realignPays', { aplicar: true, excluir: [dejar] }));
  const oct = ok(await api('month', { mes: 'Octubre' })).month, nov = ok(await api('month', { mes: 'Noviembre' })).month, dic = ok(await api('month', { mes: 'Diciembre' })).month;
  assert.equal(dic.fijosTot.pagado, 1090000, 'lo pagado en noviembre pasa a diciembre');
  assert.equal(nov.fijosTot.pagado, 1000000, 'lo de octubre pasa a noviembre, menos Internet que se dejó en octubre');
  assert.equal(oct.fijosTot.pagado, 90000);
  assert.equal(dic.ahorro.find(a => a.n === 'Viaje').r, 200000);
  assert.equal(nov.ahorro.find(a => a.n === 'Viaje').r, 0);
  assert.equal(ok(await api('bootstrap')).config.pagosPend, false);
  assert.equal(ok(await api('realignPays', { aplicar: true })).yaHecho, true);
});

test('cuadre: el disponible del mes más lo que falta explica el saldo en cuentas', async () => {
  const { api } = await nuevo();
  const c = await cat(api);
  ok(await api('setOpening', { cuenta: 'Banco', valor: 1000000 }));
  ok(await api('saveCard', { nombre: 'Visa', cupo: 3000000, corte: 15, pago: 30, deuda: 0 }));
  ok(await api('addIncome', { mes: 'Marzo', concepto: 'Sueldo', real: 2000000, cuenta: 'Banco' }));
  ok(await api('addIncome', { mes: 'Abril', concepto: 'Sueldo', real: 2000000, cuenta: 'Banco' }));
  ok(await api('add', { id: id(), concepto: 'mercado', valor: 300000, categoria: c, fecha: f(Y, 3, 10), cuenta: 'Banco' }));
  ok(await api('add', { id: id(), concepto: 'ropa', valor: 400000, categoria: c, fecha: f(Y, 4, 5), cuenta: 'Visa' }));
  ok(await api('payCredit', { pos: 10, monto: 150000, cuenta: 'Banco', fecha: f(Y, 4, 8), id: id() }));
  const q = ok(await api('reconcile', { mes: 'Abril' })).cuadre;
  assert.equal(q.delMes, 1600000);
  assert.equal(q.trae, 2700000, 'saldos iniciales + lo de meses anteriores');
  assert.equal(q.disponible, 4300000);
  assert.equal(q.tarjetas, 400000);
  assert.equal(q.credito, -150000);
  assert.equal(q.otros, 0);
  const cuentas = ok(await api('accounts')).cuentas;
  assert.equal(q.saldo, cuentas.lista.find(x => x.n === 'Banco').saldo + cuentas.sin.saldo);
  const m = ok(await api('month', { mes: 'Abril' })).month.kpi;
  assert.equal(m.trae, 2700000);
  assert.equal(m.saldoAhora, 4300000);
  assert.equal(m.disponible, 1600000, 'el disponible del mes sigue igual');
  assert.equal(m.libreAhora, m.saldoAhora - m.pendientes);
});
