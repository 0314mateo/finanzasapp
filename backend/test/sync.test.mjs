import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nuevoEntorno, cliente, AK } from './helpers.mjs';

// v32: el año siguiente arranca solo donde termina el anterior, y una transferencia puede sacar o devolver plata de una meta
const ok = r => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const esc = JSON.parse(readFileSync(new URL('./cruce/escenario.json', import.meta.url), 'utf8'));   // año 2026
const imp = (c, data) => c.post('/api', { action: 'import', data }, { 'X-Importar': '1' });
const num = x => Math.round(x * 100) / 100;

async function dosAnios() {
  const env = nuevoEntorno(); const c = cliente(env);
  ok(await c.registrar('s@x.co', AK('a')));
  ok(await imp(c, esc));
  ok(await c.api('newYear', { year: 2027 }));
  return c;
}
const saldos = async (c, year) => Object.fromEntries(ok(await c.api('accounts', { year })).cuentas.lista.map(f => [f.n, f]));
const metas = async (c, year) => Object.fromEntries(ok(await c.api('year', { year })).year.metas.map(m => [m.n, m]));
const ini27 = async c => Object.fromEntries(ok(await c.api('bootstrap', { year: 2027, mes: 'Enero' })).config.listas.cuentas.filter(x => x.n).map(x => [x.n, x.ini]));

test('un cambio en un año actualiza solo el saldo inicial del año siguiente', async () => {
  const c = await dosAnios();
  const antes = (await saldos(c, 2026)).Banco.saldo;
  ok(await c.api('add', { year: 2026, id: 's1', concepto: 'Algo', valor: 30000, categoria: 'Casa', fecha: '2026-12-05', cuenta: 'Banco', tipo: 'Gasto' }));
  assert.equal(num((await saldos(c, 2026)).Banco.saldo), num(antes - 30000));
  assert.equal(num((await ini27(c)).Banco), num(antes - 30000));
  // borrar el gasto también se refleja
  const dic = ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month;
  const g = dic.movs.find(x => x.c === 'Algo');
  ok(await c.api('delete', { year: 2026, mes: 'Diciembre', row: g.row }));
  assert.equal(num((await ini27(c)).Banco), num(antes));
  // el saldo total del 1 de enero es el del 31 de diciembre
  const t26 = ok(await c.api('accounts', { year: 2026 })).cuentas, t27 = ok(await c.api('accounts', { year: 2027 })).cuentas;
  assert.equal(num(t27.total.saldo), num(t26.total.saldo - t26.sin.saldo));
});

test('préstamos y deudas creados después pasan al año siguiente; los saldados se quitan', async () => {
  const c = await dosAnios();
  ok(await c.api('saveDebt', { year: 2026, tipo: 'cobrar', nombre: 'Willy', monto: 100000, cuenta: 'Banco', fecha: '2026-12-10', id: 'p1' }));
  ok(await c.api('saveDebt', { year: 2026, tipo: 'cobrar', nombre: 'Ana', monto: 50000, cuenta: '', fecha: '2026-12-10', id: 'p2' }));
  let s27 = await saldos(c, 2027);
  assert.equal(s27.Willy.saldo, 100000); assert.equal(s27.Willy.tipo, 'cobrar');
  assert.equal(s27.Ana.saldo, 50000);
  // Ana paga todo en 2026: deja de pasar a 2027
  const ana = ok(await c.api('credit', { year: 2026 })).credito.cobrar.find(x => x.n === 'Ana');
  ok(await c.api('payCredit', { year: 2026, pos: ana.pos, monto: 50000, cuenta: 'Banco', fecha: '2026-12-11', id: 'c1' }));
  s27 = await saldos(c, 2027);
  assert.equal(s27.Ana, undefined);
  assert.equal(s27.Willy.saldo, 100000);
});

test('una transferencia puede sacar plata de una meta y devolverla, sin tocar el disponible', async () => {
  const c = await dosAnios();
  const m0 = (await metas(c, 2026)).Vacaciones.acum;
  const disp0 = ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month.kpi.disponible;
  ok(await c.api('saveDebt', { year: 2026, tipo: 'cobrar', nombre: 'Willy', monto: 1, cuenta: '', fecha: '2026-12-01', id: 'p0' }));
  const r = ok(await c.api('add', { year: 2026, id: 't1', concepto: 'Préstamo', valor: 20000, categoria: 'Otros', fecha: '2026-12-10', tipo: 'Transferencia', cuenta: 'Banco', destino: 'Willy', ahorro: 1 }));
  assert.equal(num((await metas(c, 2026)).Vacaciones.acum), num(m0 - 20000));
  assert.equal(ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month.kpi.disponible, disp0);
  // el año siguiente arranca con la meta ya rebajada
  assert.equal(num((await metas(c, 2027)).Vacaciones.acum), num(m0 - 20000));
  // quitar la marca al editar la deja como estaba
  ok(await c.api('update', { year: 2026, mes: 'Diciembre', row: r.row, concepto: 'Préstamo', valor: 20000, categoria: 'Otros', fecha: '2026-12-10', tipo: 'Transferencia', cuenta: 'Banco', destino: 'Willy', ahorro: '' }));
  assert.equal(num((await metas(c, 2026)).Vacaciones.acum), num(m0));
  ok(await c.api('update', { year: 2026, mes: 'Diciembre', row: r.row, concepto: 'Préstamo', valor: 20000, categoria: 'Otros', fecha: '2026-12-10', tipo: 'Transferencia', cuenta: 'Banco', destino: 'Willy', ahorro: '1' }));
  // Willy devuelve en 2027 y vuelve a la meta
  ok(await c.api('add', { year: 2027, id: 't2', concepto: 'Devuelve', valor: 20000, categoria: 'Otros', fecha: '2027-01-10', tipo: 'Transferencia', cuenta: 'Willy', destino: 'Banco', ahorro: 1 }));
  const anio27 = ok(await c.api('year', { year: 2027, mes: 'Enero' })).year;
  const v = anio27.metas.find(m => m.n === 'Vacaciones');
  if (anio27.corteN >= 1) assert.equal(num(v.acum), num(m0));
  // borrar la transferencia no toca los aportes del mes
  const ah0 = ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month.ahorro.map(a => a.r);
  ok(await c.api('delete', { year: 2026, mes: 'Diciembre', row: r.row }));
  assert.deepEqual(ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month.ahorro.map(a => a.r), ah0);
});

test('el número de versión que ve la persona coincide con el del caché y el del paquete', () => {
  const app = readFileSync(new URL('../../web/app.js', import.meta.url), 'utf8').match(/APP_VERSION = '(\d+)'/)[1];
  const sw = readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8').match(/finanzas-v(\d+)'/)[1];
  const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version.split('.')[0];
  assert.equal(app, sw); assert.equal(app, pkg);
});

test('enero arranca con el disponible con que cerró diciembre, aunque haya ahorro guardado en otra cuenta', async () => {
  const c = await dosAnios();
  // aporte a una meta que pasa de Banco a Efectivo (otra cuenta propia)
  ok(await c.api('addSaving', { year: 2026, mes: 'Diciembre', row: 31 + 1, monto: 70000, cuenta: 'Banco', destino: 'Efectivo', fecha: '2026-12-09', id: 'a1' }));
  const dic = ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month.kpi;
  const ene = ok(await c.api('month', { year: 2027, mes: 'Enero' })).month.kpi;
  assert.equal(num(ene.trae), num(dic.saldoAhora));
  // el cuadre de diciembre lo muestra como ahorro guardado en tus cuentas, no como una transferencia sin origen
  const qd = ok(await c.api('reconcile', { year: 2026, mes: 'Diciembre' })).cuadre;
  assert.ok(qd.ahorroEnCuentas >= 70000); assert.equal(qd.otros, 0);
  // y el de enero explica la diferencia con lo que viene del año anterior
  const qe = ok(await c.api('reconcile', { year: 2027, mes: 'Enero' })).cuadre;
  assert.equal(qe.otros, 0);
  assert.equal(num(qe.saldo - qe.disponible), num(qe.anterior));
  // si se borra el año anterior, el que queda vuelve a arrancar con sus saldos iniciales
  ok(await c.api('delYear', { year: 2026 }));
  const e2 = ok(await c.api('month', { year: 2027, mes: 'Enero' })).month.kpi;
  const ini = Object.values(await ini27(c)).reduce((a, x) => a + x, 0);
  assert.equal(num(e2.trae), num(ini));
});

test('empezar de cero borra lo registrado en todos los años y conserva la configuración', async () => {
  const c = await dosAnios();
  ok(await c.api('saveDebt', { year: 2026, tipo: 'cobrar', nombre: 'Willy', monto: 1000, cuenta: 'Banco', fecha: '2026-12-10', id: 'p1' }));
  ok(await c.api('add', { year: 2027, id: 'g27', concepto: 'Algo', valor: 1000, categoria: 'Casa', fecha: '2027-01-05', cuenta: 'Banco', tipo: 'Gasto' }));
  const antes = ok(await c.api('bootstrap', { year: 2026, mes: 'Diciembre' })).config;
  assert.equal((await c.api('resetData', { confirmar: 'no' })).ok, false);           // sin la palabra no hace nada
  ok(await c.api('resetData', { confirmar: 'BORRAR' }));
  for (const year of [2026, 2027]) {
    const A = ok(await c.api('accounts', { year })).cuentas;
    assert.ok(A.lista.every(f => f.saldo === 0 && f.ini === 0), JSON.stringify(A.lista));
    assert.equal(A.lista.find(f => f.n === 'Willy'), undefined);
    for (const mes of ['Enero', 'Diciembre']) {
      const m = ok(await c.api('month', { year, mes })).month;
      assert.equal(m.movs.length, 0);
      assert.ok(m.fijos.every(f => f.estado === 'Pendiente' && f.real === null));
      assert.ok(m.ingresos.every(i => i.r === null || i.r === 0));
      assert.equal(m.kpi.saldoAhora, 0);
    }
    assert.ok(ok(await c.api('year', { year })).year.metas.every(g => g.acum === 0));
  }
  // la configuración sigue igual
  const despues = ok(await c.api('bootstrap', { year: 2026, mes: 'Diciembre' })).config;
  assert.deepEqual(despues.categorias, antes.categorias);
  assert.deepEqual(despues.cuentas, antes.cuentas);
  assert.deepEqual(despues.listas.metas.map(x => x.n), antes.listas.metas.map(x => x.n));
});

test('un año sin disponible inicial calculado lo toma solo al abrirlo', async () => {
  const env = nuevoEntorno(); const c = cliente(env);
  ok(await c.registrar('t@x.co', AK('a')));
  ok(await imp(c, esc));
  ok(await c.api('newYear', { year: 2027 }));
  const dic = ok(await c.api('month', { year: 2026, mes: 'Diciembre' })).month.kpi.saldoAhora;
  env.DB.exec('UPDATE libros SET trae_ini = NULL');                                      // como un año creado antes de la v34
  const ene = ok(await c.api('month', { year: 2027, mes: 'Enero' })).month.kpi.trae;
  assert.equal(num(ene), num(dic));
});
