// Acciones de la API. Mismo contrato que tenía Code.gs (Apps Script), pero sobre una base de datos real.
import { MESES, MAXN, num, txt, hoy, periodo, leerMes, leerAnio, leerConfig, leerCuentas, leerCredito, leerCuadre, esEsp, ahorradoAlCierre, disponibleCierre } from './calc.js';
import { Fallo, fallo, cargarAjustes, cargarListas, cargarTodo, cargarPlanes } from './db.js';

const MAX_FIJOS = 20, MAX_INGRESOS = 10, MAX_MOVS = 400;

// ------------------------------------------------------------------ utilidades
export function limpiarTexto(s, max) {                 // evita que un texto empiece como fórmula al exportarlo a una hoja
  return txt(s).replace(/^[=+\-@\s]+/, '').trim().slice(0, max || 80);
}
const mismoNombre = (a, b) => txt(a).trim().toLowerCase() === txt(b).trim().toLowerCase();

function mesNum(nombre) {
  const i = MESES.indexOf(txt(nombre));
  if (i < 0) fallo('Mes no válido');
  return i + 1;
}
function mesesObjetivo(mes, alcance) {                 // 'todos' | 'siguientes' (desde ese mes) | solo ese mes
  const k = mesNum(mes);
  if (alcance === 'todos') return Array.from({ length: 12 }, (_, i) => i + 1);
  if (alcance === 'siguientes') return Array.from({ length: 13 - k }, (_, i) => k + i);
  return [k];
}
function fechaPartes(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(iso));
  if (!m) fallo('Fecha inválida');
  const y = Number(m[1]), mes = Number(m[2]), d = Number(m[3]);
  const t = new Date(Date.UTC(y, mes - 1, d));
  if (t.getUTCMonth() !== mes - 1 || t.getUTCDate() !== d) fallo('Fecha inválida');
  return { y, mes, d, iso: txt(iso) };
}
const nombresCats = D => D.cats.filter(c => c.n).map(c => c.n);
const nombresCuentas = D => D.cuentas.filter(c => c.n).map(c => c.n);

function cuentaValida(D, c) {
  const v = txt(c);
  if (v === '') return '';
  if (nombresCuentas(D).indexOf(v) < 0) fallo('Cuenta no válida: ' + v);
  return v;
}
function slotMeta(D, v) {
  if (v === undefined || v === null || v === '') return null;
  const slot = Number(v);
  if (!(slot >= 0 && slot < MAXN.metas) || slot !== Math.floor(slot)) fallo('Meta de ahorro no válida');
  if (!D.metas[slot] || !D.metas[slot].n) fallo('Esa meta ya no existe');
  return slot;
}
const slotDeId = id => { const m = /^ah([0-7])-/.exec(txt(id)); return m ? Number(m[1]) : null; };

// ------------------------------------------------------------------ movimientos
function validarMovimiento(req, D, opc) {
  const valor = Number(req.valor);
  if (!isFinite(valor) || valor <= 0) fallo('El valor debe ser mayor que 0');
  if (valor > 1e10) fallo('Valor demasiado grande');
  const cat = txt(req.categoria);
  if (nombresCats(D).indexOf(cat) < 0) fallo('Categoría no válida: ' + cat);
  const tipo = txt(req.tipo) || 'Gasto';
  if (['Gasto', 'Transferencia'].indexOf(tipo) < 0) fallo('Tipo no válido');
  const cuenta = txt(req.cuenta);
  const cuentas = nombresCuentas(D);
  if (cuenta !== '' && cuentas.indexOf(cuenta) < 0) fallo('Cuenta no válida');
  let destino = txt(req.destino);
  if (destino !== '' && cuentas.indexOf(destino) < 0) fallo('Cuenta de destino no válida');
  if (tipo === 'Transferencia' && cuentas.length >= 2 && opc && opc.sinOrigen) {
    if (destino === '') fallo('Indica la cuenta de destino');
  } else if (tipo === 'Transferencia' && cuentas.length >= 2) {
    if (cuenta === '' || destino === '') fallo('En una transferencia indica la cuenta de origen y la de destino');
    if (cuenta === destino) fallo('El origen y el destino no pueden ser la misma cuenta');
  }
  if (tipo !== 'Transferencia') destino = '';
  const p = fechaPartes(req.fecha);
  const per = periodo(p, D.st.dia);
  if (opc && opc.mesFijo) { p.mes = opc.mesFijo; }          // edición sin cambiar la fecha: el movimiento conserva su mes
  else {
    if (per.y !== D.st.year) fallo(per.y === p.y ? 'La fecha es de ' + p.y + ' y el libro es de ' + D.st.year
      : 'Esa fecha pertenece a ' + MESES[per.m - 1] + ' de ' + per.y + ' (tu mes empieza el día ' + D.st.dia + '). Cámbiate a ese año para registrarla');
    p.mes = per.m;
  }
  const concepto = limpiarTexto(req.concepto, 80) || cat;
  return { valor, cat, tipo, cuenta, destino, p, concepto };
}

// sumar (delta > 0) o descontar (delta < 0) a lo aportado a una meta en un mes
const sqlAporte = (db, uid, mes, pos, delta) => db.prepare(
  "INSERT INTO meta_plan (libro, mes, pos, plan, real, cuenta) VALUES (?, ?, ?, 0, ?, '') " +
  'ON CONFLICT (libro, mes, pos) DO UPDATE SET real = real + excluded.real').bind(uid, mes, pos, delta);

async function agregarMovimiento(db, uid, req, D, opc) {
  const m = validarMovimiento(req, D, opc);
  const id = limpiarTexto(req.id, 40);
  if (!id) fallo('Falta el identificador del movimiento');
  let slot = null;
  if (req.ahorro !== undefined && req.ahorro !== null && req.ahorro !== '') {
    slot = Number(req.ahorro);
    if (!(slot >= 0 && slot < MAXN.metas) || slot !== Math.floor(slot)) fallo('Meta de ahorro no válida');
    if (!D.metas[slot] || !D.metas[slot].n) fallo('Esa meta ya no existe');
  }
  const dup = await db.prepare('SELECT id, mes FROM movs WHERE libro = ? AND cid = ?').bind(uid, id).first();
  if (dup) return { ok: true, duplicado: true, mes: MESES[dup.mes - 1], row: dup.id };
  const n = await db.prepare('SELECT COUNT(*) AS n FROM movs WHERE libro = ? AND mes = ?').bind(uid, m.p.mes).first();
  if (n.n >= MAX_MOVS) fallo('En ' + MESES[m.p.mes - 1] + ' ya hay ' + MAX_MOVS + ' movimientos, que es el máximo');
  const stmts = [db.prepare(
    'INSERT INTO movs (libro, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(uid, id, m.p.mes, m.concepto, m.valor, m.cat, m.p.iso, m.cuenta, m.tipo, m.destino, slot)];
  if (slot !== null && m.tipo === 'Gasto') stmts.push(sqlAporte(db, uid, m.p.mes, slot, -m.valor));   // en una transferencia la meta se ajusta sola (calc: ajusteMeta)
  const r = await db.batch(stmts);
  return { ok: true, mes: MESES[m.p.mes - 1], row: r[0].meta.last_row_id };
}

async function filaMov(db, uid, req) {
  const row = Number(req.row);
  const r = await db.prepare('SELECT * FROM movs WHERE libro = ? AND id = ?').bind(uid, row).first();
  if (!r || (req.mes && r.mes !== mesNum(req.mes))) fallo('Fila fuera del registro');
  const e = req.esperado;
  if (e && (txt(r.concepto) !== txt(e.c) || Math.abs(num(r.valor) - Number(e.v)) > 0.5)) {
    fallo('Ese movimiento cambió; actualiza la pantalla e inténtalo de nuevo');
  }
  return r;
}

async function editarMovimiento(db, uid, req, D) {
  const ant = await filaMov(db, uid, req);
  const m = validarMovimiento(req, D, txt(req.fecha) === txt(ant.fecha) ? { mesFijo: ant.mes } : undefined);
  const antTransf = ant.tipo === 'Transferencia';
  const slot = antTransf || ant.ahorro === null || ant.ahorro === undefined ? null : ant.ahorro;        // gasto pagado con ahorro
  if (slot !== null && m.tipo !== 'Gasto') fallo('Un gasto pagado con ahorro sigue siendo un gasto');
  // transferencia que saca o devuelve plata de una meta: se puede marcar o desmarcar al editar
  let slotT = slot !== null ? slot : (antTransf ? (ant.ahorro === undefined ? null : ant.ahorro) : null);
  if (m.tipo === 'Transferencia' && Object.prototype.hasOwnProperty.call(req, 'ahorro')) slotT = slotMeta(D, req.ahorro);
  if (m.tipo !== 'Transferencia' && slot === null) slotT = null;
  const stmts = [db.prepare(
    'UPDATE movs SET mes = ?, concepto = ?, valor = ?, cat = ?, fecha = ?, cuenta = ?, tipo = ?, destino = ?, ahorro = ? WHERE libro = ? AND id = ?')
    .bind(m.p.mes, m.concepto, m.valor, m.cat, m.p.iso, m.cuenta, m.tipo, m.destino, slotT, uid, ant.id)];
  if (slot !== null) {
    if (m.p.mes === ant.mes) { if (ant.valor !== m.valor) stmts.push(sqlAporte(db, uid, ant.mes, slot, ant.valor - m.valor)); }
    else { stmts.push(sqlAporte(db, uid, ant.mes, slot, ant.valor)); stmts.push(sqlAporte(db, uid, m.p.mes, slot, -m.valor)); }
  }
  await db.batch(stmts);
  return m.p.mes === ant.mes ? { ok: true, mes: MESES[m.p.mes - 1], row: ant.id } : { ok: true, mes: MESES[m.p.mes - 1], row: ant.id, movido: true };
}

async function borrarMovimiento(db, uid, req) {
  const ant = await filaMov(db, uid, req);
  const stmts = [db.prepare('DELETE FROM movs WHERE libro = ? AND id = ?').bind(uid, ant.id)];
  if (ant.ahorro !== null && ant.ahorro !== undefined && ant.tipo !== 'Transferencia') stmts.push(sqlAporte(db, uid, ant.mes, ant.ahorro, ant.valor));
  await db.batch(stmts);
  return { ok: true };
}

// ------------------------------------------------------------------ gastos fijos
async function marcarFijo(db, uid, req, D) {
  const f = await db.prepare('SELECT id, mes FROM fijos WHERE libro = ? AND id = ?').bind(uid, Number(req.row)).first();
  if (!f || f.mes !== mesNum(req.mes)) fallo('Esa fila no tiene un gasto fijo');
  if (['Pagado', 'Pendiente'].indexOf(req.estado) < 0) fallo('Estado no válido');
  const real = req.real === null || req.real === undefined || req.real === '' ? null : Number(req.real);
  let nuevoReal = null;
  if (req.estado === 'Pagado' && real !== null) {
    if (!isFinite(real) || real < 0) fallo('Valor pagado no válido');
    nuevoReal = real;
  }
  if (req.cuenta !== undefined) {
    await db.prepare('UPDATE fijos SET estado = ?, real = ?, cuenta = ? WHERE libro = ? AND id = ?').bind(req.estado, nuevoReal, cuentaValida(D, req.cuenta), uid, f.id).run();
  } else {
    await db.prepare('UPDATE fijos SET estado = ?, real = ? WHERE libro = ? AND id = ?').bind(req.estado, nuevoReal, uid, f.id).run();
  }
  return { ok: true };
}

function validarFijo(req, D) {
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) fallo('Falta el nombre del gasto fijo');
  const p = Number(req.presupuesto);
  if (!isFinite(p) || p < 0 || p > 1e10) fallo('Valor no válido');
  const cat = txt(req.categoria);
  if (nombresCats(D).indexOf(cat) < 0) fallo('Categoría no válida: ' + cat);
  const dia = req.dia === null || req.dia === undefined || req.dia === '' ? null : Number(req.dia);
  if (dia !== null && (!isFinite(dia) || dia < 1 || dia > 31 || Math.floor(dia) !== dia)) fallo('El día debe estar entre 1 y 31');
  return { concepto, p, cat, dia, cuenta: cuentaValida(D, req.cuenta) };
}

async function fijosDe(db, uid) {
  return (await db.prepare('SELECT id, mes, concepto, estado FROM fijos WHERE libro = ?').bind(uid).all()).results;
}

async function agregarFijo(db, uid, req, D) {
  const f = validarFijo(req, D);
  const todos = await fijosDe(db, uid);
  const stmts = []; let hechos = 0, saltados = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(k => {
    const delMes = todos.filter(x => x.mes === k);
    if (delMes.some(x => mismoNombre(x.concepto, f.concepto)) || delMes.length >= MAX_FIJOS) { saltados++; return; }
    stmts.push(db.prepare("INSERT INTO fijos (libro, mes, concepto, p, cat, dia, estado, real, cuenta) VALUES (?, ?, ?, ?, ?, ?, 'Pendiente', NULL, ?)")
      .bind(uid, k, f.concepto, f.p, f.cat, f.dia, f.cuenta));
    hechos++;
  });
  if (!hechos && !req.suave) fallo('No se agregó: ya existe ese gasto fijo o no hay filas libres');
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: hechos, saltados };
}

async function editarFijo(db, uid, req, D) {
  const f = validarFijo(req, D);
  const origen = await db.prepare('SELECT * FROM fijos WHERE libro = ? AND id = ?').bind(uid, Number(req.row)).first();
  if (!origen || origen.mes !== mesNum(req.mes)) fallo('Esa fila no tiene un gasto fijo');
  const todos = await fijosDe(db, uid);
  const stmts = [];
  mesesObjetivo(req.mes, req.alcance).forEach(k => {
    const fila = k === origen.mes ? origen : todos.find(x => x.mes === k && mismoNombre(x.concepto, origen.concepto));
    if (!fila) return;
    stmts.push(db.prepare('UPDATE fijos SET concepto = ?, p = ?, cat = ?, dia = ?, cuenta = ? WHERE libro = ? AND id = ?')
      .bind(f.concepto, f.p, f.cat, f.dia, f.cuenta, uid, fila.id));
  });
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: stmts.length };
}

async function borrarFijo(db, uid, req) {
  const origen = await db.prepare('SELECT * FROM fijos WHERE libro = ? AND id = ?').bind(uid, Number(req.row)).first();
  if (!origen || origen.mes !== mesNum(req.mes)) fallo('Esa fila no tiene un gasto fijo');
  const todos = await fijosDe(db, uid);
  const stmts = []; let pagados = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(k => {
    const fila = k === origen.mes ? origen : todos.find(x => x.mes === k && mismoNombre(x.concepto, origen.concepto));
    if (!fila) return;
    if (fila.estado === 'Pagado') { pagados++; return; }           // un pago registrado no se borra
    stmts.push(db.prepare('DELETE FROM fijos WHERE libro = ? AND id = ?').bind(uid, fila.id));
  });
  if (!stmts.length && pagados) fallo('Ese gasto ya está pagado: márcalo como pendiente antes de quitarlo');
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: stmts.length, conservados: pagados };
}

async function copiarFijos(db, uid, req) {
  const desde = mesNum(req.desde);
  const todos = (await db.prepare('SELECT mes, concepto, p, cat, dia, cuenta FROM fijos WHERE libro = ?').bind(uid).all()).results;
  const fijos = todos.filter(f => f.mes === desde);
  if (!fijos.length) fallo('En ' + req.desde + ' no hay gastos fijos para copiar');
  const destinos = req.alcance === 'siguiente' ? (desde < 12 ? [desde + 1] : [])
    : Array.from({ length: 12 }, (_, i) => i + 1).filter(k => k !== desde);
  const stmts = []; const conDatos = []; let hechos = 0;
  destinos.forEach(k => {
    if (todos.some(f => f.mes === k)) { conDatos.push(MESES[k - 1]); return; }      // no se pisa lo que ya hay
    fijos.forEach(f => stmts.push(db.prepare("INSERT INTO fijos (libro, mes, concepto, p, cat, dia, estado, real, cuenta) VALUES (?, ?, ?, ?, ?, ?, 'Pendiente', NULL, ?)")
      .bind(uid, k, f.concepto, f.p, f.cat, f.dia, f.cuenta)));
    hechos++;
  });
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: hechos, conDatos };
}

// ------------------------------------------------------------------ ingresos
async function fijarIngreso(db, uid, req, D) {
  const i = await db.prepare('SELECT id, mes FROM ingresos WHERE libro = ? AND id = ?').bind(uid, Number(req.row)).first();
  if (!i || i.mes !== mesNum(req.mes)) fallo('Fila fuera de los ingresos');
  const real = Number(req.real);
  if (!isFinite(real) || real < 0) fallo('Valor no válido');
  if (req.cuenta !== undefined) await db.prepare('UPDATE ingresos SET real = ?, cuenta = ? WHERE libro = ? AND id = ?').bind(real, cuentaValida(D, req.cuenta), uid, i.id).run();
  else await db.prepare('UPDATE ingresos SET real = ? WHERE libro = ? AND id = ?').bind(real, uid, i.id).run();
  return { ok: true };
}

async function agregarIngreso(db, uid, req, D) {
  const k = mesNum(req.mes);
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) fallo('Falta el concepto del ingreso');
  const real = Number(req.real);
  const pres = req.presupuesto === undefined || req.presupuesto === null ? 0 : Number(req.presupuesto);
  if (!isFinite(real) || real < 0) fallo('Valor no válido');
  if (!isFinite(pres) || pres < 0) fallo('Valor no válido');
  const n = await db.prepare('SELECT COUNT(*) AS n FROM ingresos WHERE libro = ? AND mes = ?').bind(uid, k).first();
  if (n.n >= MAX_INGRESOS) fallo('No hay filas libres en Ingresos de ' + req.mes);
  const cuenta = req.cuenta !== undefined ? cuentaValida(D, req.cuenta) : '';
  const r = await db.prepare('INSERT INTO ingresos (libro, mes, concepto, p, real, cuenta) VALUES (?, ?, ?, ?, ?, ?)').bind(uid, k, concepto, pres, real, cuenta).run();
  return { ok: true, row: r.meta.last_row_id };
}

async function ingresosDe(db, uid) {
  return (await db.prepare('SELECT id, mes, concepto, real FROM ingresos WHERE libro = ?').bind(uid).all()).results;
}

async function planIngreso(db, uid, req, D) {
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) fallo('Falta el nombre del ingreso');
  const p = Number(req.presupuesto);
  if (!isFinite(p) || p < 0 || p > 1e12) fallo('Valor no válido');
  const cuenta = req.cuenta === undefined ? '' : cuentaValida(D, req.cuenta);
  const todos = await ingresosDe(db, uid);
  const stmts = [];
  mesesObjetivo(req.mes || MESES[0], req.alcance || 'todos').forEach(k => {
    const delMes = todos.filter(x => x.mes === k);
    if (delMes.some(x => mismoNombre(x.concepto, concepto)) || delMes.length >= MAX_INGRESOS) return;
    stmts.push(db.prepare('INSERT INTO ingresos (libro, mes, concepto, p, real, cuenta) VALUES (?, ?, ?, ?, NULL, ?)').bind(uid, k, concepto, p, cuenta));
  });
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: stmts.length };
}

async function editarIngresoPlan(db, uid, req, D) {
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) fallo('Falta el nombre del ingreso');
  const p = Number(req.presupuesto);
  if (!isFinite(p) || p < 0 || p > 1e12) fallo('Valor no válido');
  const cuenta = req.cuenta === undefined ? undefined : cuentaValida(D, req.cuenta);
  const origen = await db.prepare('SELECT * FROM ingresos WHERE libro = ? AND id = ?').bind(uid, Number(req.row)).first();
  if (!origen || origen.mes !== mesNum(req.mes)) fallo('Esa fila no tiene un ingreso');
  const todos = await ingresosDe(db, uid);
  const stmts = [];
  mesesObjetivo(req.mes, req.alcance).forEach(k => {
    const fila = k === origen.mes ? origen : todos.find(x => x.mes === k && mismoNombre(x.concepto, origen.concepto));
    if (!fila) return;
    if (cuenta !== undefined) stmts.push(db.prepare('UPDATE ingresos SET concepto = ?, p = ?, cuenta = ? WHERE libro = ? AND id = ?').bind(concepto, p, cuenta, uid, fila.id));
    else stmts.push(db.prepare('UPDATE ingresos SET concepto = ?, p = ? WHERE libro = ? AND id = ?').bind(concepto, p, uid, fila.id));
  });
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: stmts.length };
}

async function borrarIngresoPlan(db, uid, req) {
  const origen = await db.prepare('SELECT * FROM ingresos WHERE libro = ? AND id = ?').bind(uid, Number(req.row)).first();
  if (!origen || origen.mes !== mesNum(req.mes)) fallo('Esa fila no tiene un ingreso');
  const todos = await ingresosDe(db, uid);
  const stmts = []; let recibidos = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(k => {
    const fila = k === origen.mes ? origen : todos.find(x => x.mes === k && mismoNombre(x.concepto, origen.concepto));
    if (!fila) return;
    if (num(fila.real) > 0) { recibidos++; return; }                 // un ingreso ya recibido no se borra
    stmts.push(db.prepare('DELETE FROM ingresos WHERE libro = ? AND id = ?').bind(uid, fila.id));
  });
  if (!stmts.length && recibidos) fallo('Ese ingreso ya tiene un valor recibido: pon el valor en 0 antes de quitarlo');
  if (stmts.length) await db.batch(stmts);
  return { ok: true, meses: stmts.length, conservados: recibidos };
}

// ------------------------------------------------------------------ ahorro y metas
async function aportarAhorro(db, uid, req, D) {
  const k = mesNum(req.mes);
  const row = Number(req.row);
  if (!(row >= 31 && row < 31 + MAXN.metas)) fallo('Fila fuera de ahorro');
  const pos = row - 31;
  const meta = D.metas[pos] && D.metas[pos].n;
  if (!meta) fallo('Esa fila no tiene una meta');
  const monto = Number(req.monto);
  if (!isFinite(monto) || monto === 0) fallo('Monto no válido');
  const destino = txt(req.destino);
  if (destino !== '') {
    // el ahorro pasa a otra cuenta propia: queda como entrada a esa cuenta (el dinero sigue siendo tuyo)
    if (!(monto > 0)) fallo('Un aporte a otra cuenta debe ser mayor que 0');
    const cuentas = nombresCuentas(D);
    if (cuentas.indexOf(destino) < 0) fallo('Cuenta de destino no válida');
    const origen = txt(req.cuenta);
    if (origen === '') fallo('Indica de qué cuenta sale el dinero');
    if (origen === destino) fallo('La cuenta de origen y la de destino no pueden ser la misma');
    const id = limpiarTexto(req.id, 40);
    if (!id) fallo('Falta el identificador del aporte');
    const f = fechaPartes(req.fecha);
    if (periodo(f, D.st.dia).m !== k) fallo('La fecha debe ser de ' + req.mes);
    const cats = nombresCats(D);
    const pedida = txt(req.categoria);
    if (pedida !== '' && cats.indexOf(pedida) < 0) fallo('Categoría no válida: ' + pedida);
    const r = await agregarMovimiento(db, uid, { id, concepto: 'Ahorro: ' + meta + ' (desde ' + origen + ')', valor: monto,
      categoria: pedida || (cats.indexOf('Otros') >= 0 ? 'Otros' : cats[0]), fecha: req.fecha, cuenta: '', destino, tipo: 'Transferencia' }, D, { sinOrigen: true });
    if (r.duplicado) return { ok: true, duplicado: true };
  }
  const cuentaOrigen = req.cuenta !== undefined && txt(req.cuenta) !== '' ? cuentaValida(D, req.cuenta) : null;
  if (cuentaOrigen !== null) {
    await db.prepare('INSERT INTO meta_plan (libro, mes, pos, plan, real, cuenta) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (libro, mes, pos) DO UPDATE SET real = real + excluded.real, cuenta = excluded.cuenta')
      .bind(uid, k, pos, monto, cuentaOrigen).run();
  } else {
    await sqlAporte(db, uid, k, pos, monto).run();
  }
  return { ok: true };
}

async function corregirAhorro(db, uid, req, D) {
  const k = mesNum(req.mes);
  const row = Number(req.row);
  if (!(row >= 31 && row < 31 + MAXN.metas)) fallo('Fila fuera de ahorro');
  const pos = row - 31;
  if (!D.metas[pos] || !D.metas[pos].n) fallo('Esa fila no tiene una meta');
  const real = Number(req.real);
  if (!isFinite(real) || real < 0 || real > 1e12) fallo('Valor no válido');
  await db.prepare("INSERT INTO meta_plan (libro, mes, pos, plan, real, cuenta) VALUES (?, ?, ?, 0, ?, '') ON CONFLICT (libro, mes, pos) DO UPDATE SET real = excluded.real, cuenta = CASE WHEN excluded.real = 0 THEN '' ELSE cuenta END")
    .bind(uid, k, pos, real).run();
  return { ok: true };
}

async function planPresupuesto(db, uid, req, D) {
  const valor = Number(req.valor);
  if (!isFinite(valor) || valor < 0 || valor > 1e12) fallo('Valor no válido');
  const meses = mesesObjetivo(req.mes || MESES[0], req.alcance || 'todos');
  let stmts;
  if (req.tipo === 'categoria') {
    const pos = D.cats.findIndex(c => c.n && c.n === txt(req.nombre));
    if (pos < 0) fallo('Categoría no válida: ' + txt(req.nombre));
    stmts = meses.map(k => db.prepare('INSERT INTO cat_plan (libro, mes, pos, valor) VALUES (?, ?, ?, ?) ON CONFLICT (libro, mes, pos) DO UPDATE SET valor = excluded.valor').bind(uid, k, pos, valor));
  } else if (req.tipo === 'meta') {
    const pos = D.metas.findIndex(c => c.n && c.n === txt(req.nombre));
    if (pos < 0) fallo('Meta no válida: ' + txt(req.nombre));
    stmts = meses.map(k => db.prepare("INSERT INTO meta_plan (libro, mes, pos, plan, real, cuenta) VALUES (?, ?, ?, ?, 0, '') ON CONFLICT (libro, mes, pos) DO UPDATE SET plan = excluded.plan").bind(uid, k, pos, valor));
  } else fallo('Tipo no válido');
  await db.batch(stmts);
  return { ok: true, meses: meses.length };
}

async function presupuestoOcio(db, uid, req) {
  const auto = req.monto === null || req.monto === undefined || req.monto === '';
  const monto = auto ? null : Number(req.monto);
  if (!auto && (!isFinite(monto) || monto < 0 || monto > 1e12)) fallo('Valor no válido');
  const meses = mesesObjetivo(req.mes || MESES[0], req.alcance || 'este');
  await db.batch(meses.map(k => auto
    ? db.prepare('DELETE FROM ocio_plan WHERE libro = ? AND mes = ?').bind(uid, k)
    : db.prepare('INSERT INTO ocio_plan (libro, mes, monto) VALUES (?, ?, ?) ON CONFLICT (libro, mes) DO UPDATE SET monto = excluded.monto').bind(uid, k, monto)));
  return { ok: true, meses: meses.length };
}

const nombreMetaIgual = (D, nombre) => D.metas.findIndex(m => m.n && mismoNombre(m.n, nombre));

async function agregarMeta(db, uid, req, D) {
  const nombre = limpiarTexto(req.nombre, 60);
  if (!nombre) fallo('Falta el nombre de la meta');
  const obj = req.objetivo === null || req.objetivo === undefined || req.objetivo === '' ? null : Number(req.objetivo);
  if (obj !== null && (!isFinite(obj) || obj < 0 || obj > 1e12)) fallo('Objetivo no válido');
  const mensual = req.mensual === null || req.mensual === undefined || req.mensual === '' ? 0 : Number(req.mensual);
  if (!isFinite(mensual) || mensual < 0 || mensual > 1e12) fallo('Aporte mensual no válido');
  if (nombreMetaIgual(D, nombre) >= 0) fallo('Ya existe una meta con ese nombre');
  const libre = D.metas.findIndex(m => !m.n);
  if (libre < 0) fallo('Ya tienes 8 metas, que es el máximo. Quita una desde el asistente de configuración.');
  await db.prepare('INSERT INTO metas (libro, pos, name, obj) VALUES (?, ?, ?, ?)').bind(uid, libre, nombre, obj).run();
  D.metas[libre] = { n: nombre, obj };
  let meses = 0;
  if (mensual > 0) meses = (await planPresupuesto(db, uid, { tipo: 'meta', nombre, valor: mensual, mes: req.mes || MESES[0], alcance: req.alcance || 'siguientes' }, D)).meses;
  return { ok: true, meses };
}

async function editarMeta(db, uid, req, D) {
  const pos = nombreMetaIgual(D, req.nombre);
  if (pos < 0) fallo('No encuentro la meta «' + txt(req.nombre) + '»');
  const nuevo = limpiarTexto(req.nuevoNombre === undefined ? req.nombre : req.nuevoNombre, 60);
  if (!nuevo) fallo('Falta el nombre de la meta');
  D.metas.forEach((m, j) => { if (j !== pos && m.n && mismoNombre(m.n, nuevo)) fallo('Ya existe una meta con ese nombre'); });
  const obj = req.objetivo === null || req.objetivo === undefined || req.objetivo === '' ? null : Number(req.objetivo);
  if (obj !== null && (!isFinite(obj) || obj < 0 || obj > 1e12)) fallo('Objetivo no válido');
  let meses = 0;
  if (req.mensual !== undefined && req.mensual !== null && req.mensual !== '') {
    const m = Number(req.mensual);
    if (!isFinite(m) || m < 0 || m > 1e12) fallo('Aporte mensual no válido');
    meses = (await planPresupuesto(db, uid, { tipo: 'meta', nombre: D.metas[pos].n, valor: m, mes: req.mes || MESES[0], alcance: req.alcance || 'siguientes' }, D)).meses;
  }
  const viejo = D.metas[pos].n;
  const stmts = [db.prepare('UPDATE metas SET name = ?, obj = ? WHERE libro = ? AND pos = ?').bind(nuevo, obj, uid, pos)];
  if (viejo !== nuevo) {                      // los traslados registrados para esta meta llevan su nombre en el concepto
    const a = 'Ahorro: ' + viejo + ' (desde ';
    stmts.push(db.prepare("UPDATE movs SET concepto = ? || substr(concepto, ?) WHERE libro = ? AND tipo = 'Transferencia' AND cuenta = '' AND substr(concepto, 1, ?) = ?")
      .bind('Ahorro: ' + nuevo + ' (desde ', a.length + 1, uid, a.length, a));
  }
  await db.batch(stmts);
  return { ok: true, meses };
}

async function borrarMeta(db, uid, req, D) {
  const pos = nombreMetaIgual(D, req.nombre);
  if (pos < 0) fallo('No encuentro la meta «' + txt(req.nombre) + '»');
  const nombre = D.metas[pos].n;
  const ap = await db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(real), 0) AS total FROM meta_plan WHERE libro = ? AND pos = ? AND real <> 0').bind(uid, pos).first();
  if (ap.n && !req.forzar) return { ok: true, pendiente: true, aportes: ap.total, meses: ap.n };
  const prefijo = 'Ahorro: ' + nombre + ' (desde ';
  const tr = await db.prepare("SELECT COUNT(*) AS n FROM movs WHERE libro = ? AND tipo = 'Transferencia' AND cuenta = '' AND substr(concepto, 1, ?) = ?").bind(uid, prefijo.length, prefijo).first();
  await db.batch([
    db.prepare("DELETE FROM movs WHERE libro = ? AND tipo = 'Transferencia' AND cuenta = '' AND substr(concepto, 1, ?) = ?").bind(uid, prefijo.length, prefijo),
    db.prepare('UPDATE movs SET ahorro = NULL WHERE libro = ? AND ahorro = ?').bind(uid, pos),     // esos gastos siguen siendo gastos normales
    db.prepare('DELETE FROM meta_plan WHERE libro = ? AND pos = ?').bind(uid, pos),
    db.prepare('DELETE FROM metas WHERE libro = ? AND pos = ?').bind(uid, pos)
  ]);
  return { ok: true, meses: ap.n, traslados: tr.n };
}

// ------------------------------------------------------------------ cuentas, listas, inicio, asistente
async function saldoInicial(db, uid, req, D) {
  const pos = D.cuentas.findIndex(c => c.n && c.n === txt(req.cuenta));
  if (pos < 0) fallo('Cuenta no válida');
  const valor = Number(req.valor);
  if (!isFinite(valor) || Math.abs(valor) > 1e12) fallo('Valor no válido');
  await db.prepare('UPDATE cuentas SET ini = ? WHERE libro = ? AND pos = ?').bind(valor, uid, pos).run();
  return { ok: true };
}

function normalizarLista(arr, largo, etiqueta, extra) {
  if (!Array.isArray(arr) || arr.length > largo) fallo('Lista de ' + etiqueta + ' no válida');
  const out = [], vistos = {};
  for (let i = 0; i < largo; i++) {
    const it = arr[i] || {};
    const n = limpiarTexto(it.n, 40);
    if (n) {
      if (vistos[n.toLowerCase()]) fallo('«' + n + '» está repetida en ' + etiqueta);
      vistos[n.toLowerCase()] = true;
    }
    out.push({ pos: i, n, extra: extra(it, n) });
  }
  return out;
}

async function guardarListas(db, uid, req, D) {
  const cats = normalizarLista(req.categorias, MAXN.cats, 'categorías', (it, n) => (n && it.ocio ? 1 : 0));
  const cuentas = normalizarLista(req.cuentas, MAXN.cuentas, 'cuentas', (it, n) => {
    const v = it.ini === null || it.ini === undefined || it.ini === '' ? 0 : Number(it.ini);
    if (!isFinite(v) || Math.abs(v) > 1e12) fallo('Saldo inicial no válido');
    return n ? v : 0;
  });
  const metas = normalizarLista(req.metas, MAXN.metas, 'metas', (it, n) => {
    const v = it.obj === null || it.obj === undefined || it.obj === '' ? null : Number(it.obj);
    if (v !== null && (!isFinite(v) || v < 0 || v > 1e12)) fallo('Objetivo no válido');
    return n ? v : null;
  });
  if (!cats.some(c => c.n)) fallo('Debe haber al menos una categoría');
  const esp = D.cuentas.slice(MAXN.cuentas).filter(c => c.n);
  cuentas.forEach(c => { if (c.n && esp.some(e => mismoNombre(e.n, c.n))) fallo('«' + c.n + '» ya es una tarjeta o deuda'); });
  // lo que ya se usa en algún movimiento no se puede quitar ni renombrar
  const uso = {
    cats: new Set((await db.prepare("SELECT cat AS n FROM movs WHERE libro = ? UNION SELECT cat FROM fijos WHERE libro = ?").bind(uid, uid).all()).results.map(r => r.n)),
    cuentas: new Set((await db.prepare("SELECT cuenta AS n FROM movs WHERE libro = ? UNION SELECT destino FROM movs WHERE libro = ? UNION SELECT cuenta FROM fijos WHERE libro = ? UNION SELECT cuenta FROM ingresos WHERE libro = ? UNION SELECT cuenta FROM meta_plan WHERE libro = ?").bind(uid, uid, uid, uid, uid).all()).results.map(r => r.n)),
    metas: new Set((await db.prepare('SELECT DISTINCT pos FROM meta_plan WHERE libro = ? AND (plan <> 0 OR real <> 0)').bind(uid).all()).results.map(r => r.pos))
  };
  const bloqueados = [];
  cats.forEach((c, i) => { const antes = D.cats[i].n; if (antes && antes !== c.n && uso.cats.has(antes)) bloqueados.push('la categoría «' + antes + '»'); });
  cuentas.forEach((c, i) => { const antes = D.cuentas[i].n; if (antes && antes !== c.n && uso.cuentas.has(antes)) bloqueados.push('la cuenta «' + antes + '»'); });
  metas.forEach((c, i) => { const antes = D.metas[i].n; if (antes && !c.n && uso.metas.has(i)) bloqueados.push('la meta «' + antes + '»'); });
  if (bloqueados.length) fallo('Ya tiene movimientos y no se puede quitar ni renombrar: ' + bloqueados.join(', ') + '.');
  const j = (arr, f) => JSON.stringify(arr.filter(x => x.n).map(f));
  await db.batch([
    db.prepare('DELETE FROM cats WHERE libro = ?').bind(uid),
    db.prepare('DELETE FROM cuentas WHERE libro = ? AND pos < ?').bind(uid, MAXN.cuentas),   // las tarjetas y deudas (pos 10+) no se tocan
    db.prepare('DELETE FROM metas WHERE libro = ?').bind(uid),
    db.prepare("INSERT INTO cats (libro, pos, name, ocio) SELECT ?, json_extract(value, '$.pos'), json_extract(value, '$.n'), json_extract(value, '$.x') FROM json_each(?)").bind(uid, j(cats, c => ({ pos: c.pos, n: c.n, x: c.extra }))),
    db.prepare("INSERT INTO cuentas (libro, pos, name, ini) SELECT ?, json_extract(value, '$.pos'), json_extract(value, '$.n'), json_extract(value, '$.x') FROM json_each(?)").bind(uid, j(cuentas, c => ({ pos: c.pos, n: c.n, x: c.extra }))),
    db.prepare("INSERT INTO metas (libro, pos, name, obj, ini) SELECT ?, json_extract(value, '$.pos'), json_extract(value, '$.n'), json_extract(value, '$.x'), json_extract(value, '$.i') FROM json_each(?)").bind(uid, j(metas, c => ({ pos: c.pos, n: c.n, x: c.extra, i: D.metas[c.pos] && D.metas[c.pos].n ? D.metas[c.pos].ini || 0 : 0 }))),
    db.prepare('DELETE FROM cat_plan WHERE libro = ? AND pos NOT IN (SELECT pos FROM cats WHERE libro = ?)').bind(uid, uid),
    db.prepare('DELETE FROM meta_plan WHERE libro = ? AND pos NOT IN (SELECT pos FROM metas WHERE libro = ?)').bind(uid, uid)
  ]);
  return { ok: true };
}

async function cambiarInicio(db, uid, req) {
  const k = mesNum(req.mes);
  await db.prepare('UPDATE libros SET inicio = ? WHERE id = ?').bind(k, uid).run();
  return { ok: true, inicio: MESES[k - 1] };
}

// «Mi mes empieza el día…»: es de la persona, así que vale para todos sus años
async function cambiarDiaMes(db, uid, req) {
  const d = Math.round(Number(req.dia));
  if (!(d >= 1 && d <= 28)) fallo('El día debe estar entre 1 y 28');
  await db.prepare('UPDATE libros SET dia_mes = ? WHERE user_id = (SELECT user_id FROM libros WHERE id = ?)').bind(d, uid).run();
  return { ok: true, dia: d };
}

// Acomodar lo ya registrado al mes personal (p. ej. del 25 al 24):
//  · cada movimiento pasa al mes que le toca según su fecha (se puede repetir sin problema);
//  · lo que ya recibiste como ingreso en un mes se pasa al mes siguiente, porque se cobró el día en que ese mes empieza.
//    Esto se hace una sola vez por año (queda marcado en `alineado`). Con aplicar=false solo muestra qué cambiaría.
async function realinear(db, uid, req, D) {
  const dia = D.st.dia || 1;
  if (dia <= 1) fallo('Primero elige el día en que empieza tu mes');
  const aplicar = req.aplicar === true;
  const stmts = [], res = { movs: 0, otroAnio: 0, ingresos: [], conflictos: [], ingresosYaHechos: (D.st.alineado || 1) > 1 };
  const movs = (await db.prepare('SELECT id, mes, fecha, valor, ahorro, tipo FROM movs WHERE libro = ?').bind(uid).all()).results;
  movs.forEach(m => {
    const per = periodo(fechaPartes(m.fecha), dia);
    if (per.y !== D.st.year) { res.otroAnio++; return; }                       // 25–31 de diciembre: pertenece al enero del año siguiente
    if (per.m === m.mes) return;
    res.movs++;
    stmts.push(db.prepare('UPDATE movs SET mes = ? WHERE libro = ? AND id = ?').bind(per.m, uid, m.id));
    if (m.ahorro !== null && m.ahorro !== undefined && m.tipo !== 'Transferencia') { stmts.push(sqlAporte(db, uid, m.mes, m.ahorro, m.valor)); stmts.push(sqlAporte(db, uid, per.m, m.ahorro, -m.valor)); }
  });
  if (!res.ingresosYaHechos) {
    const filas = (await cargarTodo(db, uid)).ingresos.map(x => ({ ...x }));                              // copia: se va simulando para no chocar entre meses
    const cuantos = k => filas.filter(x => x.mes === k).length;
    for (let k = 11; k >= 1; k--) {
      filas.filter(x => x.mes === k && x.real !== null && x.real !== undefined).forEach(o => {
        let d = filas.find(x => x.mes === k + 1 && mismoNombre(x.c, o.c));
        if (d && d.real !== null && d.real !== undefined) { res.conflictos.push({ concepto: o.c, de: MESES[k - 1], a: MESES[k] }); return; }
        if (!d) {
          if (cuantos(k + 1) >= MAX_INGRESOS) { res.conflictos.push({ concepto: o.c, de: MESES[k - 1], a: MESES[k] }); return; }
          stmts.push(db.prepare('INSERT INTO ingresos (libro, mes, concepto, p, real, cuenta) VALUES (?, ?, ?, ?, ?, ?)').bind(uid, k + 1, o.c, o.p, o.real, o.cuenta));
          filas.push({ mes: k + 1, c: o.c, p: o.p, real: o.real, cuenta: o.cuenta });
        } else {
          stmts.push(db.prepare('UPDATE ingresos SET real = ?, cuenta = ? WHERE libro = ? AND id = ?').bind(o.real, o.cuenta, uid, d.id));
          d.real = o.real; d.cuenta = o.cuenta;
        }
        stmts.push(db.prepare("UPDATE ingresos SET real = NULL, cuenta = '' WHERE libro = ? AND id = ?").bind(uid, o.id));
        res.ingresos.push({ concepto: o.c, de: MESES[k - 1], a: MESES[k], monto: o.real });
        o.real = null;
      });
    }
    res.ingresos.reverse();
    stmts.push(db.prepare('UPDATE libros SET alineado = ? WHERE id = ?').bind(dia, uid));
  }
  if (aplicar && stmts.length) await db.batch(stmts);
  return { ok: true, aplicado: aplicar, ...res };
}

// Lo ya pagado (gastos fijos marcados «Pagado» y aportes a metas) se registró en el mes del calendario en que se pagó.
// Con un mes que empieza el día 25, lo pagado desde el 25 es del mes siguiente: aquí se pasa un mes adelante.
// Se muestra la lista y se pueden dejar afuera los que no (req.excluir = claves). Una sola vez por año (`pagos_alineados`).
async function realinearPagos(db, uid, req, D) {
  const dia = D.st.dia || 1;
  if (dia <= 1) fallo('Primero elige el día en que empieza tu mes');
  const aplicar = req.aplicar === true, excluir = new Set((Array.isArray(req.excluir) ? req.excluir : []).map(String));
  const res = { fijos: [], aportes: [], conflictos: [], yaHecho: (D.st.pagos || 1) === dia };
  if (res.yaHecho) return { ok: true, aplicado: false, ...res };
  const T = await cargarTodo(db, uid);
  const stmts = [];
  const filas = T.fijos.map(x => ({ ...x }));
  for (let k = 11; k >= 1; k--) {
    filas.filter(x => x.mes === k && x.estado === 'Pagado').forEach(o => {
      const clave = 'f:' + o.id;
      let d = filas.find(x => x.mes === k + 1 && mismoNombre(x.c, o.c));
      if (d && d.estado === 'Pagado') { res.conflictos.push({ concepto: o.c, de: MESES[k - 1], a: MESES[k] }); return; }
      if (!d && filas.filter(x => x.mes === k + 1).length >= MAX_FIJOS) { res.conflictos.push({ concepto: o.c, de: MESES[k - 1], a: MESES[k] }); return; }
      const monto = o.real === null || o.real === undefined ? o.p : o.real;
      res.fijos.push({ clave, concepto: o.c, de: MESES[k - 1], a: MESES[k], monto, incluido: !excluir.has(clave) });
      if (excluir.has(clave)) return;
      if (d) {
        stmts.push(db.prepare('UPDATE fijos SET estado = ?, real = ?, cuenta = ? WHERE libro = ? AND id = ?').bind('Pagado', o.real, o.cuenta, uid, d.id));
        d.estado = 'Pagado'; d.real = o.real; d.cuenta = o.cuenta;
      } else {
        stmts.push(db.prepare("INSERT INTO fijos (libro, mes, concepto, p, cat, dia, estado, real, cuenta) VALUES (?, ?, ?, ?, ?, ?, 'Pagado', ?, ?)").bind(uid, k + 1, o.c, o.p, o.cat, o.dia, o.real, o.cuenta));
        filas.push({ mes: k + 1, c: o.c, p: o.p, estado: 'Pagado', real: o.real, cuenta: o.cuenta });
      }
      stmts.push(db.prepare("UPDATE fijos SET estado = 'Pendiente', real = NULL WHERE libro = ? AND id = ?").bind(uid, o.id));
      o.estado = 'Pendiente'; o.real = null;
    });
  }
  const aportes = new Map(); T.metaPlan.forEach((v, key) => aportes.set(key, { ...v }));
  for (let k = 11; k >= 1; k--) {
    for (let pos = 0; pos < MAXN.metas; pos++) {
      const o = aportes.get(k + ':' + pos);
      if (!o || !(o.real > 0) || !T.metas[pos] || !T.metas[pos].n) continue;
      const clave = 'a:' + k + ':' + pos;
      res.aportes.push({ clave, meta: T.metas[pos].n, de: MESES[k - 1], a: MESES[k], monto: o.real, incluido: !excluir.has(clave) });
      if (excluir.has(clave)) continue;
      stmts.push(db.prepare("INSERT INTO meta_plan (libro, mes, pos, plan, real, cuenta) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT (libro, mes, pos) DO UPDATE SET real = real + excluded.real, cuenta = CASE WHEN cuenta = '' THEN excluded.cuenta ELSE cuenta END").bind(uid, k + 1, pos, o.real, o.cuenta || ''));
      stmts.push(db.prepare('UPDATE meta_plan SET real = 0 WHERE libro = ? AND mes = ? AND pos = ?').bind(uid, k, pos));
      const d = aportes.get((k + 1) + ':' + pos); if (d) d.real += o.real; else aportes.set((k + 1) + ':' + pos, { ...o });
      o.real = 0;
    }
  }
  res.fijos.reverse(); res.aportes.reverse();
  stmts.push(db.prepare('UPDATE libros SET pagos_alineados = ? WHERE id = ?').bind(dia, uid));
  if (aplicar) await db.batch(stmts);
  return { ok: true, aplicado: aplicar, ...res };
}

async function marcarAsistente(db, uid, req) {
  if (['hecho', 'omitido', 'pendiente'].indexOf(req.estado) < 0) fallo('Estado no válido');
  await db.prepare('UPDATE libros SET asistente = ? WHERE id = ?').bind(req.estado, uid).run();
  return { ok: true };
}

// ------------------------------------------------------------------ años (cada año es un «libro» de la persona)
const MAX_ANIOS = 15;
const TABLAS_LIBRO = ['cats', 'cuentas', 'metas', 'cat_plan', 'meta_plan', 'ocio_plan', 'fijos', 'ingresos', 'movs', 'cuotas'];

export async function listarAnios(db, persona) {
  const r = await db.prepare('SELECT id, year, tz FROM libros WHERE user_id = ? ORDER BY year').bind(persona).all();
  return r.results;
}
// id del libro de un año; con crear=true lo crea vacío si no existe
async function libroDeAnio(db, persona, year, crear) {
  const libros = await listarAnios(db, persona);
  const hay = libros.find(l => l.year === year);
  if (hay) return hay.id;
  if (!crear) fallo('Ese año no existe en tu cuenta');
  if (libros.length >= MAX_ANIOS) fallo('Llegaste al máximo de ' + MAX_ANIOS + ' años');
  const tz = libros.length ? libros[0].tz : 'America/Bogota';
  const r = await db.prepare("INSERT INTO libros (user_id, year, inicio, asistente, tz, dia_mes, alineado, pagos_alineados) VALUES (?, ?, 1, 'pendiente', ?, COALESCE((SELECT MAX(dia_mes) FROM libros WHERE user_id = ?), 1), COALESCE((SELECT MAX(dia_mes) FROM libros WHERE user_id = ?), 1), COALESCE((SELECT MAX(dia_mes) FROM libros WHERE user_id = ?), 1))").bind(persona, year, tz, persona, persona, persona).run();
  return r.meta.last_row_id;
}
// qué libro usar cuando la app no dice el año: el del año actual si existe, si no el más reciente
async function libroPorDefecto(db, persona, ahora) {
  const libros = await listarAnios(db, persona);
  if (!libros.length) fallo('Cuenta sin configurar');
  const y = hoy(libros[0].tz, ahora).y;
  return (libros.find(l => l.year === y) || libros[libros.length - 1]).id;
}
async function resolverLibro(db, persona, year, ahora) {
  if (year === undefined || year === null || year === '') return libroPorDefecto(db, persona, ahora);
  const y = Number(year);
  if (!(y >= 2000 && y <= 2100)) fallo('Año no válido');
  return libroDeAnio(db, persona, y, false);
}

// Crea un año nuevo a partir de otro: listas, presupuestos, fijos e ingresos esperados; los saldos de las cuentas y lo ahorrado
// en cada meta arrancan donde terminó el año anterior. No copia movimientos ni lo ya pagado.
async function crearAnio(db, persona, req, ahora) {
  const year = Number(req.year);
  if (!(year >= 2000 && year <= 2100)) fallo('Año no válido');
  const libros = await listarAnios(db, persona);
  if (libros.some(l => l.year === year)) fallo('El ' + year + ' ya existe en tu cuenta');
  if (libros.length >= MAX_ANIOS) fallo('Llegaste al máximo de ' + MAX_ANIOS + ' años');
  const previos = libros.filter(l => l.year < year);
  const desdeFila = req.desde ? libros.find(l => l.year === Number(req.desde)) : (previos[previos.length - 1] || libros[libros.length - 1]);
  if (!desdeFila) fallo('No hay un año desde el cual copiar');
  const O = desdeFila.id;
  const Ds = await cargarTodo(db, O);
  const saldos = new Map(leerCuentas(Ds).lista.map(c => [c.n, c.saldo]));
  // lo ahorrado cuenta desde el mes de inicio, igual que el resumen anual
  const ahorrado = pos => ahorradoAlCierre(Ds, pos);
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const N = await libroDeAnio(db, persona, year, true);
  await db.prepare('UPDATE libros SET inicio = 1, asistente = ? WHERE id = ?').bind('hecho', N).run();
  const J = JSON.stringify;
  try {
    await db.batch([
      db.prepare('INSERT INTO cats (libro, pos, name, ocio) SELECT ?, pos, name, ocio FROM cats WHERE libro = ?').bind(N, O),
      // tarjetas siempre; deudas y préstamos solo si todavía queda algo por pagar o cobrar
      db.prepare("INSERT INTO cuentas (libro, pos, name, ini, tipo, cupo, corte, pago, cuota, limite, nota) SELECT ?, json_extract(value, '$.pos'), json_extract(value, '$.n'), json_extract(value, '$.i'), json_extract(value, '$.t'), json_extract(value, '$.cupo'), json_extract(value, '$.corte'), json_extract(value, '$.pago'), json_extract(value, '$.cuota'), json_extract(value, '$.limite'), json_extract(value, '$.nota') FROM json_each(?)")
        .bind(N, J(Ds.cuentas.map((c, pos) => ({ pos, n: c.n, i: r2(num(saldos.get(c.n))), t: c.tipo || 'cuenta', cupo: c.cupo, corte: c.corte, pago: c.pago, cuota: c.cuota, limite: c.limite, nota: c.nota }))
          .filter(c => c.n && (c.t === 'cuenta' || c.t === 'tarjeta' || Math.abs(c.i) >= 0.5)))),
      db.prepare("INSERT INTO metas (libro, pos, name, obj, ini) SELECT ?, json_extract(value, '$.pos'), json_extract(value, '$.n'), NULL, json_extract(value, '$.i') FROM json_each(?)")
        .bind(N, J(Ds.metas.map((m, pos) => ({ pos, n: m.n, i: r2(m.n ? ahorrado(pos) : 0) })).filter(m => m.n))),
      db.prepare('INSERT INTO cat_plan (libro, mes, pos, valor) SELECT ?, mes, pos, valor FROM cat_plan WHERE libro = ?').bind(N, O),
      db.prepare("INSERT INTO meta_plan (libro, mes, pos, plan, real, cuenta) SELECT ?, mes, pos, plan, 0, cuenta FROM meta_plan WHERE libro = ? AND plan <> 0").bind(N, O),
      db.prepare('INSERT INTO ocio_plan (libro, mes, monto) SELECT ?, mes, monto FROM ocio_plan WHERE libro = ?').bind(N, O),
      db.prepare("INSERT INTO fijos (libro, mes, concepto, p, cat, dia, estado, real, cuenta) SELECT ?, mes, concepto, p, cat, dia, 'Pendiente', NULL, cuenta FROM fijos WHERE libro = ? ORDER BY id").bind(N, O),
      db.prepare('INSERT INTO ingresos (libro, mes, concepto, p, real, cuenta) SELECT ?, mes, concepto, p, NULL, cuenta FROM ingresos WHERE libro = ? ORDER BY id').bind(N, O)
    ]);
  } catch (e) {
    await db.prepare('DELETE FROM libros WHERE id = ?').bind(N).run();
    throw e;
  }
  return { ok: true, year, desde: desdeFila.year, anios: (await listarAnios(db, persona)).map(l => l.year) };
}

// ------------------------------------------------------------------ los años siguientes arrancan donde termina este
// Después de cada cambio en un año, el año siguiente (y los que siguen, en cadena) toma de nuevo los saldos con que cerró:
//  · cuentas y tarjetas: saldo inicial = saldo final del año anterior (las que no existan se crean);
//  · deudas y préstamos pendientes: saldo inicial = lo que falta; si quedaron en 0 y no tienen movimientos en el año siguiente, se quitan;
//  · metas: lo ahorrado al empezar = lo ahorrado al cierre.
// No toca movimientos, fijos, ingresos ni presupuestos, ni lo que se creó directamente en el año siguiente.
const r2s = x => Math.round((x + Number.EPSILON) * 100) / 100;
async function pasarAlSiguiente(db, O, N) {
  const Ds = await cargarTodo(db, O), Dn = await cargarListas(db, N);
  const saldos = new Map(leerCuentas(Ds).lista.map(c => [c.n, r2s(c.saldo)]));
  const stmts = [];
  const libre = (desde, hasta, pref) => {
    if (pref >= desde && pref < hasta && !(Dn.cuentas[pref] && Dn.cuentas[pref].n)) return pref;
    for (let i = desde; i < hasta; i++) if (!(Dn.cuentas[i] && Dn.cuentas[i].n)) return i;
    return -1;
  };
  for (let pos = 0; pos < Ds.cuentas.length; pos++) {
    const c = Ds.cuentas[pos];
    if (!c || !c.n) continue;
    const tipo = c.tipo || 'cuenta', s = num(saldos.get(c.n));
    const iN = Dn.cuentas.findIndex(x => x && x.n === c.n);
    const vive = tipo === 'cuenta' || tipo === 'tarjeta' || Math.abs(s) >= 0.5;
    if (iN >= 0) {
      const x = Dn.cuentas[iN];
      if (!vive && esEsp(x) && !(await cuentaEnUso(db, N, x.n))) { stmts.push(db.prepare('DELETE FROM cuentas WHERE libro = ? AND pos = ?').bind(N, iN)); Dn.cuentas[iN] = { n: '', ini: 0 }; }
      else if (Math.abs(num(x.ini) - s) >= 0.005) stmts.push(db.prepare('UPDATE cuentas SET ini = ? WHERE libro = ? AND pos = ?').bind(s, N, iN));
      continue;
    }
    if (!vive) continue;
    const esp = tipo !== 'cuenta';
    const p = esp ? libre(MAXN.cuentas, MAXN.cuentas + MAXN.especiales, pos) : libre(0, MAXN.cuentas, pos);
    if (p < 0) continue;                                                            // sin espacio: se deja como está
    Dn.cuentas[p] = { n: c.n, ini: s, tipo };
    stmts.push(db.prepare('INSERT INTO cuentas (libro, pos, name, ini, tipo, cupo, corte, pago, cuota, limite, nota) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(N, p, c.n, s, tipo, c.cupo ?? null, c.corte ?? null, c.pago ?? null, c.cuota ?? null, c.limite ?? null, c.nota ?? null));
  }
  for (let pos = 0; pos < Ds.metas.length; pos++) {
    const m = Ds.metas[pos];
    if (!m || !m.n) continue;
    const a = ahorradoAlCierre(Ds, pos);
    const iN = Dn.metas.findIndex(x => x && x.n === m.n);
    if (iN >= 0) { if (Math.abs(num(Dn.metas[iN].ini) - a) >= 0.005) stmts.push(db.prepare('UPDATE metas SET ini = ? WHERE libro = ? AND pos = ?').bind(a, N, iN)); continue; }
    let p = !(Dn.metas[pos] && Dn.metas[pos].n) ? pos : Dn.metas.findIndex(x => !x || !x.n);
    if (p < 0 || p >= MAXN.metas) continue;
    Dn.metas[p] = { n: m.n, ini: a };
    stmts.push(db.prepare('INSERT INTO metas (libro, pos, name, obj, ini) VALUES (?, ?, ?, NULL, ?)').bind(N, p, m.n, a));
  }
  // el disponible del 1 de enero = el «disponible ahora» del 31 de diciembre (el ahorro guardado en tus cuentas no es disponible)
  const cierre = r2s(disponibleCierre(Ds));
  if (Dn.st.traeIni === null || Dn.st.traeIni === undefined || Math.abs(num(Dn.st.traeIni) - cierre) >= 0.005)
    stmts.push(db.prepare('UPDATE libros SET trae_ini = ? WHERE id = ?').bind(cierre, N));
  if (stmts.length) await db.batch(stmts);
}
// ------------------------------------------------------------------ borrar movimientos y empezar de cero (todos los años)
// Borra lo que pasó (movimientos, ingresos recibidos, pagos de fijos, aportes, compras a cuotas, deudas y préstamos) y deja
// en 0 los saldos iniciales y lo ahorrado. Conserva la configuración: cuentas, tarjetas, categorías, fijos, ingresos
// esperados, metas con su plan y presupuestos.
async function empezarDeCero(db, persona, req) {
  if (txt(req.confirmar) !== 'BORRAR') fallo('Escribe BORRAR para confirmar');
  const libros = await listarAnios(db, persona);
  const stmts = [];
  for (const l of libros) {
    const L = l.id;
    stmts.push(
      db.prepare('DELETE FROM movs WHERE libro = ?').bind(L),
      db.prepare('DELETE FROM cuotas WHERE libro = ?').bind(L),
      db.prepare("UPDATE fijos SET estado = 'Pendiente', real = NULL WHERE libro = ?").bind(L),
      db.prepare('UPDATE ingresos SET real = NULL WHERE libro = ?').bind(L),
      db.prepare("UPDATE meta_plan SET real = 0, cuenta = '' WHERE libro = ?").bind(L),
      db.prepare("DELETE FROM cuentas WHERE libro = ? AND tipo IN ('deuda', 'cobrar')").bind(L),
      db.prepare('UPDATE cuentas SET ini = 0 WHERE libro = ?').bind(L),
      db.prepare('UPDATE metas SET ini = 0 WHERE libro = ?').bind(L),
      db.prepare('UPDATE libros SET trae_ini = NULL WHERE id = ?').bind(L));
  }
  if (stmts.length) await db.batch(stmts);
  return { ok: true, anios: libros.length };
}

// desde el año `year` hacia adelante, en cadena
export async function sincronizarDesde(db, persona, year) {
  const libros = (await listarAnios(db, persona)).sort((a, b) => a.year - b.year);
  // el primer año no tiene de dónde traer: arranca con sus saldos iniciales
  if (libros.length && year <= libros[0].year) await db.prepare('UPDATE libros SET trae_ini = NULL WHERE id = ? AND trae_ini IS NOT NULL').bind(libros[0].id).run();
  for (let i = 0; i < libros.length - 1; i++) {
    if (libros[i].year < year) continue;
    await pasarAlSiguiente(db, libros[i].id, libros[i + 1].id);
  }
}

async function borrarAnio(db, persona, req) {
  const year = Number(req.year);
  const libros = await listarAnios(db, persona);
  if (libros.length <= 1) fallo('No puedes borrar tu único año');
  const l = libros.find(x => x.year === year);
  if (!l) fallo('Ese año no existe');
  await db.batch([...TABLAS_LIBRO.map(t => db.prepare('DELETE FROM ' + t + ' WHERE libro = ?').bind(l.id)), db.prepare('DELETE FROM libros WHERE id = ?').bind(l.id)]);
  return { ok: true, anios: libros.filter(x => x.id !== l.id).map(x => x.year) };
}

// ------------------------------------------------------------------ exportar / importar (mismo formato)
export function exportar(D) {
  const meses = [];
  for (let k = 1; k <= 12; k++) {
    const catPlan = {}, metaPlan = {};
    D.cats.forEach((c, pos) => { if (c.n && D.catPlan.has(k + ':' + pos)) catPlan[c.n] = D.catPlan.get(k + ':' + pos); });
    D.metas.forEach((m, pos) => {
      const p = D.metaPlan.get(k + ':' + pos);
      if (m.n && p) metaPlan[m.n] = { p: p.plan, r: p.real, cuenta: p.cuenta };
    });
    meses.push({
      mes: MESES[k - 1], catPlan, metaPlan, ocio: D.ocioPlan.has(k) ? D.ocioPlan.get(k) : null,
      fijos: D.fijos.filter(f => f.mes === k).map(f => ({ c: f.c, p: f.p, cat: f.cat, dia: f.dia, estado: f.estado, real: f.real, cuenta: f.cuenta })),
      ingresos: D.ingresos.filter(x => x.mes === k).map(x => ({ c: x.c, p: x.p, r: x.real, cuenta: x.cuenta })),
      movs: D.movs.filter(m => m.mes === k).map(m => ({ id: m.cid, c: m.c, v: m.v, cat: m.cat, f: m.f, cuenta: m.cuenta, tipo: m.tipo, destino: m.destino, ahorro: m.ahorro }))
    });
  }
  return {
    version: 1, year: D.st.year, inicio: MESES[D.st.inicio - 1], asistente: D.st.asistente,
    cats: D.cats.map(c => ({ n: c.n, ocio: !!c.ocio })), cuentas: D.cuentas.map(c => (c.n && esEsp(c)
      ? { n: c.n, ini: c.ini || 0, tipo: c.tipo, cupo: c.cupo, corte: c.corte, pago: c.pago, cuota: c.cuota, limite: c.limite, nota: c.nota }
      : { n: c.n, ini: c.ini || 0 })),
    cuotas: (D.cuotas || []).map(x => ({ id: x.cid, tarjeta: x.tarjeta, c: x.concepto, capital: x.capital, n: x.n, cuota: x.cuota, interes: x.interes, f: x.fecha })),
    metas: D.metas.map(m => ({ n: m.n, obj: m.obj === undefined ? null : m.obj, ini: m.ini || 0 })), meses
  };
}

// Reemplaza TODOS los datos de la persona por los del archivo (atómico: o entra todo o no entra nada)
export async function importar(db, persona, data) {
  if (!data || typeof data !== 'object') fallo('Archivo de datos no válido');
  const year = Number(data.year);
  if (!(year >= 2000 && year <= 2100)) fallo('Año no válido');
  const uid = await libroDeAnio(db, persona, year, true);
  const listas = (arr, largo, et) => {
    if (!Array.isArray(arr) || arr.length > largo) fallo('Lista de ' + et + ' no válida');
    return arr.map((x, pos) => ({ pos, n: limpiarTexto(x && x.n, 40), x })).filter(x => x.n);
  };
  const cats = listas(data.cats, MAXN.cats, 'categorías'), cuentas = listas(data.cuentas, MAXN.cuentas + MAXN.especiales, 'cuentas'), metas = listas(data.metas, MAXN.metas, 'metas');
  if (!cats.length) fallo('Debe haber al menos una categoría');
  const posCat = n => { const i = cats.find(c => c.n === n); return i ? i.pos : -1; };
  const posMeta = n => { const i = metas.find(c => c.n === n); return i ? i.pos : -1; };
  if (!Array.isArray(data.meses) || data.meses.length > 12) fallo('Meses no válidos');
  const catPlan = [], metaPlan = [], ocio = [], fijos = [], ingresos = [], movs = [];
  const nf = v => (v === null || v === undefined || v === '' ? null : (isFinite(Number(v)) ? Number(v) : null));
  const vistos = new Set();
  data.meses.forEach(m => {
    const k = mesNum(m.mes);
    Object.keys(m.catPlan || {}).forEach(n => { const p = posCat(n); if (p >= 0) catPlan.push({ mes: k, pos: p, valor: num(Number(m.catPlan[n])) }); });
    Object.keys(m.metaPlan || {}).forEach(n => { const p = posMeta(n), v = m.metaPlan[n] || {}; if (p >= 0) metaPlan.push({ mes: k, pos: p, plan: num(Number(v.p)), real: num(Number(v.r)), cuenta: txt(v.cuenta) }); });
    if (m.ocio !== null && m.ocio !== undefined && isFinite(Number(m.ocio))) ocio.push({ mes: k, monto: Number(m.ocio) });
    (m.fijos || []).forEach(f => fijos.push({ mes: k, c: limpiarTexto(f.c, 60), p: num(Number(f.p)), cat: txt(f.cat), dia: nf(f.dia) || null, estado: f.estado === 'Pagado' ? 'Pagado' : 'Pendiente', real: f.estado === 'Pagado' ? nf(f.real) : null, cuenta: txt(f.cuenta) }));
    (m.ingresos || []).forEach(x => ingresos.push({ mes: k, c: limpiarTexto(x.c, 60), p: num(Number(x.p)), real: nf(x.r), cuenta: txt(x.cuenta) }));
    (m.movs || []).forEach((x, i) => {
      let cid = limpiarTexto(String(x.id || ''), 40).replace(/^ah[0-7]-/, '');
      if (!cid || vistos.has(cid)) cid = ('imp-' + k + '-' + i + '-' + Math.random().toString(36).slice(2, 8));
      vistos.add(cid);
      let ah = x.ahorro === null || x.ahorro === undefined || x.ahorro === '' ? (x.tipo === 'Transferencia' ? null : slotDeId(x.id)) : Number(x.ahorro);
      if (ah !== null && !(ah >= 0 && ah < MAXN.metas)) ah = null;
      const f = txt(x.f);
      movs.push({ cid, mes: k, c: limpiarTexto(x.c, 80) || txt(x.cat), v: num(Number(x.v)), cat: txt(x.cat), f, cuenta: txt(x.cuenta), tipo: x.tipo === 'Transferencia' ? 'Transferencia' : 'Gasto', destino: txt(x.destino), ahorro: ah });
    });
  });
  const TIPOS = ['tarjeta', 'deuda', 'cobrar'];
  const cuentasOk = cuentas.map(c => {
    const t = c.pos >= MAXN.cuentas && TIPOS.indexOf(c.x.tipo) >= 0 ? c.x.tipo : 'cuenta';
    if (c.pos >= MAXN.cuentas && t === 'cuenta') fallo('Cuenta especial no válida: ' + c.n);
    const e = t === 'cuenta' ? {} : c.x;
    return { pos: c.pos, n: c.n, i: num(Number(c.x.ini)), t, cupo: nf(e.cupo), corte: nf(e.corte), pago: nf(e.pago), cuota: nf(e.cuota), limite: t === 'cuenta' ? null : (txt(e.limite) || null), nota: t === 'cuenta' ? null : (limpiarTexto(e.nota, 120) || null) };
  });
  const cuotas = (Array.isArray(data.cuotas) ? data.cuotas : []).slice(0, 200).map(x => ({ tarjeta: txt(x.tarjeta), c: limpiarTexto(x.c, 80), capital: num(Number(x.capital)), n: Math.max(1, Math.round(num(Number(x.n)))), cuota: num(Number(x.cuota)), interes: num(Number(x.interes)), f: txt(x.f), cid: limpiarTexto(String(x.id || ''), 40) }))
    .filter(x => cuentasOk.some(c => c.n === x.tarjeta && c.t === 'tarjeta') && /^\d{4}-\d{2}-\d{2}$/.test(x.f));
  const inicio = MESES.indexOf(txt(data.inicio)) + 1 || 1;
  const J = JSON.stringify;
  const ins = (tabla, cols, valores) => db.prepare(
    'INSERT INTO ' + tabla + ' (libro, ' + cols.map(c => c[0]).join(', ') + ") SELECT ?, " + cols.map(c => "json_extract(value, '$." + c[1] + "')").join(', ') + ' FROM json_each(?)').bind(uid, J(valores));
  await db.batch([
    ...TABLAS_LIBRO.map(t => db.prepare('DELETE FROM ' + t + ' WHERE libro = ?').bind(uid)),
    db.prepare('UPDATE libros SET inicio = ?, asistente = ? WHERE id = ?').bind(inicio, ['hecho', 'omitido', 'pendiente'].indexOf(data.asistente) >= 0 ? data.asistente : 'hecho', uid),
    ins('cats', [['pos', 'pos'], ['name', 'n'], ['ocio', 'o']], cats.map(c => ({ pos: c.pos, n: c.n, o: c.x.ocio ? 1 : 0 }))),
    ins('cuentas', [['pos', 'pos'], ['name', 'n'], ['ini', 'i'], ['tipo', 't'], ['cupo', 'cupo'], ['corte', 'corte'], ['pago', 'pago'], ['cuota', 'cuota'], ['limite', 'limite'], ['nota', 'nota']], cuentasOk),
    ins('metas', [['pos', 'pos'], ['name', 'n'], ['obj', 'o'], ['ini', 'i']], metas.map(c => ({ pos: c.pos, n: c.n, o: nf(c.x.obj), i: num(Number(c.x.ini)) }))),
    ins('cat_plan', [['mes', 'mes'], ['pos', 'pos'], ['valor', 'valor']], catPlan),
    ins('meta_plan', [['mes', 'mes'], ['pos', 'pos'], ['plan', 'plan'], ['real', 'real'], ['cuenta', 'cuenta']], metaPlan),
    ins('ocio_plan', [['mes', 'mes'], ['monto', 'monto']], ocio),
    ins('fijos', [['mes', 'mes'], ['concepto', 'c'], ['p', 'p'], ['cat', 'cat'], ['dia', 'dia'], ['estado', 'estado'], ['real', 'real'], ['cuenta', 'cuenta']], fijos),
    ins('ingresos', [['mes', 'mes'], ['concepto', 'c'], ['p', 'p'], ['real', 'real'], ['cuenta', 'cuenta']], ingresos),
    ins('cuotas', [['tarjeta', 'tarjeta'], ['concepto', 'c'], ['capital', 'capital'], ['n', 'n'], ['cuota', 'cuota'], ['interes', 'interes'], ['fecha', 'f'], ['cid', 'cid']], cuotas),
    ins('movs', [['cid', 'cid'], ['mes', 'mes'], ['concepto', 'c'], ['valor', 'v'], ['cat', 'cat'], ['fecha', 'f'], ['cuenta', 'cuenta'], ['tipo', 'tipo'], ['destino', 'destino'], ['ahorro', 'ahorro']], movs)
  ]);
  return { ok: true, year, movimientos: movs.length, fijos: fijos.length, ingresos: ingresos.length };
}


// ------------------------------------------------------------------ tarjetas de crédito, deudas y préstamos
// Son cuentas especiales (posiciones 10 a 29): una compra con tarjeta es un gasto de esa cuenta (su saldo baja y queda negativo),
// pagar la tarjeta o abonar a una deuda es una transferencia desde una cuenta tuya. Así los saldos siempre cuadran.
const optNum = (v, etiqueta, min) => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  if (!isFinite(x) || x < (min || 0) || x > 1e12) fallo(etiqueta + ' no válido');
  return x;
};
const optDia = v => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  if (!(x >= 1 && x <= 31) || x !== Math.floor(x)) fallo('El día debe estar entre 1 y 31');
  return x;
};
const cuentaEnUso = async (db, uid, n) => {
  const r = await db.prepare("SELECT (SELECT COUNT(*) FROM movs WHERE libro = ?1 AND (cuenta = ?2 OR destino = ?2)) + (SELECT COUNT(*) FROM fijos WHERE libro = ?1 AND cuenta = ?2) + (SELECT COUNT(*) FROM ingresos WHERE libro = ?1 AND cuenta = ?2) + (SELECT COUNT(*) FROM meta_plan WHERE libro = ?1 AND cuenta = ?2) + (SELECT COUNT(*) FROM cuotas WHERE libro = ?1 AND tarjeta = ?2) AS n").bind(uid, n).first();
  return r.n > 0;
};
const posEsp = (D, pos, tipos) => {
  const p = Number(pos), c = D.cuentas[p];
  if (!(p >= MAXN.cuentas) || !c || !c.n || tipos.indexOf(c.tipo) < 0) fallo('No existe');
  return p;
};
function nombreNuevo(D, n, salvoPos) {
  if (!n) fallo('Escribe un nombre');
  D.cuentas.forEach((c, i) => { if (c.n && i !== salvoPos && mismoNombre(c.n, n)) fallo('Ya hay una cuenta, tarjeta o deuda llamada «' + n + '»'); });
}
function posLibreEsp(D) {
  for (let i = MAXN.cuentas; i < MAXN.cuentas + MAXN.especiales; i++) if (!D.cuentas[i] || !D.cuentas[i].n) return i;
  return fallo('Llegaste al máximo de ' + MAXN.especiales + ' entre tarjetas y deudas. Borra alguna que ya no uses.');
}
const J0 = JSON.stringify;

// transferencia interna (no cuenta como gasto): devuelve la sentencia lista para el lote o null si ya existía
async function sqlTransferencia(db, uid, D, o) {
  const m = validarMovimiento({ valor: o.valor, categoria: nombresCats(D)[0], tipo: 'Transferencia', cuenta: o.origen, destino: o.destino, fecha: o.fecha, concepto: o.concepto }, D);
  const id = limpiarTexto(o.id, 40);
  if (!id) fallo('Falta el identificador del movimiento');
  const dup = await db.prepare('SELECT id, mes FROM movs WHERE libro = ? AND cid = ?').bind(uid, id).first();
  if (dup) return { dup };
  const n = await db.prepare('SELECT COUNT(*) AS n FROM movs WHERE libro = ? AND mes = ?').bind(uid, m.p.mes).first();
  if (n.n >= MAX_MOVS) fallo('En ' + MESES[m.p.mes - 1] + ' ya hay ' + MAX_MOVS + ' movimientos, que es el máximo');
  return { mes: MESES[m.p.mes - 1], stmt: db.prepare(
    'INSERT INTO movs (libro, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)')
    .bind(uid, id, m.p.mes, m.concepto, m.valor, m.cat, m.p.iso, m.cuenta, 'Transferencia', m.destino) };
}

async function guardarTarjeta(db, uid, req, D) {
  const n = limpiarTexto(req.nombre, 40);
  const cupo = optNum(req.cupo, 'El cupo', 0), corte = optDia(req.corte), pago = optDia(req.pago);
  if (req.pos !== undefined && req.pos !== null && req.pos !== '') {
    const pos = posEsp(D, req.pos, ['tarjeta']);
    nombreNuevo(D, n, pos);
    if (n !== D.cuentas[pos].n && await cuentaEnUso(db, uid, D.cuentas[pos].n)) fallo('Esta tarjeta ya tiene movimientos y no se puede renombrar');
    await db.prepare('UPDATE cuentas SET name = ?, cupo = ?, corte = ?, pago = ? WHERE libro = ? AND pos = ?').bind(n, cupo, corte, pago, uid, pos).run();
    return { ok: true, pos };
  }
  nombreNuevo(D, n, -1);
  const pos = posLibreEsp(D);
  const deuda = optNum(req.deuda, 'La deuda inicial', 0) || 0;
  await db.prepare("INSERT INTO cuentas (libro, pos, name, ini, tipo, cupo, corte, pago) VALUES (?, ?, ?, ?, 'tarjeta', ?, ?, ?)").bind(uid, pos, n, -deuda, cupo, corte, pago).run();
  return { ok: true, pos };
}

async function guardarDeuda(db, uid, req, D) {
  const n = limpiarTexto(req.nombre, 40);
  const cuota = optNum(req.cuota, 'La cuota', 0), nota = limpiarTexto(req.nota, 120) || null;
  const limite = txt(req.limite) ? fechaPartes(req.limite).iso : null;
  if (req.pos !== undefined && req.pos !== null && req.pos !== '') {
    const pos = posEsp(D, req.pos, ['deuda', 'cobrar']);
    nombreNuevo(D, n, pos);
    if (n !== D.cuentas[pos].n && await cuentaEnUso(db, uid, D.cuentas[pos].n)) fallo('Ya tiene movimientos y no se puede renombrar');
    await db.prepare('UPDATE cuentas SET name = ?, cuota = ?, limite = ?, nota = ? WHERE libro = ? AND pos = ?').bind(n, cuota, limite, nota, uid, pos).run();
    return { ok: true, pos };
  }
  const tipo = txt(req.tipo);
  if (tipo !== 'deuda' && tipo !== 'cobrar') fallo('Indica si es una deuda tuya o un dinero que te deben');
  nombreNuevo(D, n, -1);
  const pos = posLibreEsp(D);
  const monto = Number(req.monto);
  if (!isFinite(monto) || monto <= 0 || monto > 1e12) fallo('El monto debe ser mayor que 0');
  const cuenta = txt(req.cuenta);
  const stmts = [];
  let ini = 0, mes = null;
  if (cuenta === '') ini = tipo === 'deuda' ? -monto : monto;           // ya existía antes: arranca con ese saldo
  D.cuentas[pos] = { n, ini, tipo };                                       // para poder validar la transferencia
  if (cuenta !== '') {
    if (esEsp(D.cuentas.find(c => c.n === cuenta))) fallo('Elige una cuenta tuya, no una tarjeta o deuda');
    const t = await sqlTransferencia(db, uid, D, tipo === 'deuda'
      ? { id: req.id, fecha: req.fecha, valor: monto, origen: n, destino: cuenta, concepto: 'Préstamo recibido: ' + n }
      : { id: req.id, fecha: req.fecha, valor: monto, origen: cuenta, destino: n, concepto: 'Préstamo a ' + n });
    if (t.dup) return { ok: true, duplicado: true, pos };
    stmts.push(t.stmt); mes = t.mes;
  }
  await db.batch([db.prepare('INSERT INTO cuentas (libro, pos, name, ini, tipo, cuota, limite, nota) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(uid, pos, n, ini, tipo, cuota, limite, nota), ...stmts]);
  return { ok: true, pos, mes };
}

// pagar la tarjeta, abonar a una deuda o cobrar un abono
async function abonarCredito(db, uid, req) {
  const D = await cargarTodo(db, uid);
  const pos = posEsp(D, req.pos, ['tarjeta', 'deuda', 'cobrar']);
  const e = D.cuentas[pos];
  const monto = Number(req.monto);
  if (!isFinite(monto) || monto <= 0 || monto > 1e12) fallo('El monto debe ser mayor que 0');
  const cuenta = txt(req.cuenta);
  const real = D.cuentas.find(c => c.n && c.n === cuenta);
  if (!real || esEsp(real)) fallo('Elige la cuenta ' + (e.tipo === 'cobrar' ? 'donde te lo pagaron' : 'desde la que pagas'));
  const saldo = leerCuentas(D).lista.find(x => x.n === e.n).saldo;
  if (e.tipo === 'deuda' && monto > -saldo + 0.5) fallo('El abono es mayor que lo que debes (' + Math.round(-saldo) + ')');
  if (e.tipo === 'cobrar' && monto > saldo + 0.5) fallo('El abono es mayor que lo que te deben (' + Math.round(saldo) + ')');
  const o = e.tipo === 'cobrar'
    ? { origen: e.n, destino: cuenta, concepto: 'Cobro de ' + e.n }
    : { origen: cuenta, destino: e.n, concepto: (e.tipo === 'tarjeta' ? 'Pago tarjeta ' : 'Abono a ') + e.n };
  const t = await sqlTransferencia(db, uid, D, { id: req.id, fecha: req.fecha, valor: monto, ...o });
  if (t.dup) return { ok: true, duplicado: true };
  await db.batch([t.stmt]);
  return { ok: true, mes: t.mes };
}

async function borrarCredito(db, uid, req, D) {
  const pos = posEsp(D, req.pos, ['tarjeta', 'deuda', 'cobrar']);
  const n = D.cuentas[pos].n;
  if (await cuentaEnUso(db, uid, n)) fallo('«' + n + '» tiene movimientos en este año. Bórralos del historial primero' + (D.cuentas[pos].tipo === 'tarjeta' ? ' (y las compras a cuotas)' : '') + ', o déjala como está: si queda saldada no se copia al año siguiente.');
  await db.prepare('DELETE FROM cuentas WHERE libro = ? AND pos = ?').bind(uid, pos).run();
  return { ok: true };
}

const round2c = x => Math.round((x + Number.EPSILON) * 100) / 100;

// compra a cuotas: registra la compra (y los intereses, si los hay) como gastos de la tarjeta y guarda el plan
async function comprarEnCuotas(db, uid, req, D) {
  const tj = D.cuentas.find(c => c.n && c.n === txt(req.tarjeta) && c.tipo === 'tarjeta');
  if (!tj) fallo('Elige una tarjeta de crédito');
  const capital = Number(req.capital), n = Number(req.cuotas);
  if (!isFinite(capital) || capital <= 0 || capital > 1e10) fallo('El valor de la compra debe ser mayor que 0');
  if (!(n >= 2 && n <= 60) || n !== Math.floor(n)) fallo('Las cuotas deben ser entre 2 y 60');
  let cuota, interes;
  if (req.cuota !== undefined && req.cuota !== null && req.cuota !== '') {
    cuota = Number(req.cuota);
    if (!isFinite(cuota) || cuota <= 0 || cuota * n < capital - 1) fallo('Con esa cuota no alcanzas a pagar la compra');
  } else {
    const r = Number(req.tasa || 0) / 100;
    if (!isFinite(r) || r < 0 || r > 0.1) fallo('La tasa mensual debe estar entre 0 y 10 %');
    cuota = round2c(r ? capital * r / (1 - Math.pow(1 + r, -n)) : capital / n);
  }
  interes = Math.max(0, round2c(cuota * n - capital));
  if (interes < 0.5) interes = 0;
  const id = limpiarTexto(req.id, 36);
  if (!id) fallo('Falta el identificador de la compra');
  const concepto = limpiarTexto(req.concepto, 60) || 'Compra a cuotas';
  const compra = validarMovimiento({ valor: capital, categoria: req.categoria, tipo: 'Gasto', cuenta: tj.n, fecha: req.fecha, concepto: concepto + ' (' + n + ' cuotas)' }, D);
  const catInt = nombresCats(D).indexOf(txt(req.catInteres)) >= 0 ? txt(req.catInteres) : compra.cat;
  const dup = await db.prepare('SELECT id, mes FROM movs WHERE libro = ? AND cid = ?').bind(uid, id).first();
  if (dup) return { ok: true, duplicado: true };
  const cnt = await db.prepare('SELECT COUNT(*) AS n FROM movs WHERE libro = ? AND mes = ?').bind(uid, compra.p.mes).first();
  if (cnt.n + (interes ? 2 : 1) > MAX_MOVS) fallo('En ' + MESES[compra.p.mes - 1] + ' ya hay demasiados movimientos');
  const ins = (cid, c, v, cat) => db.prepare('INSERT INTO movs (libro, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)')
    .bind(uid, cid, compra.p.mes, c, v, cat, compra.p.iso, tj.n, 'Gasto', '');
  const stmts = [ins(id, compra.concepto, capital, compra.cat)];
  if (interes) stmts.push(ins(id + '-i', limpiarTexto('Intereses: ' + concepto, 80), interes, catInt));
  stmts.push(db.prepare('INSERT INTO cuotas (libro, tarjeta, concepto, capital, n, cuota, interes, fecha, cid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(uid, tj.n, concepto, capital, n, cuota, interes, compra.p.iso, id));
  await db.batch(stmts);
  return { ok: true, mes: MESES[compra.p.mes - 1], cuota, interes, total: capital + interes };
}

// borra un plan de cuotas (puede ser de un año anterior); con conMovs también borra los gastos que registró
async function borrarPlanCuotas(db, persona, req) {
  const p = await db.prepare('SELECT c.id, c.libro, c.cid FROM cuotas c JOIN libros l ON l.id = c.libro WHERE c.id = ? AND l.user_id = ?').bind(Number(req.id), persona).first();
  if (!p) fallo('Ese plan de cuotas no existe');
  const stmts = [db.prepare('DELETE FROM cuotas WHERE id = ?').bind(p.id)];
  if (req.conMovs) stmts.push(db.prepare('DELETE FROM movs WHERE libro = ? AND cid IN (?, ?)').bind(p.libro, p.cid, p.cid + '-i'));
  await db.batch(stmts);
  return { ok: true };
}

// ------------------------------------------------------------------ despachador
const ESCRIBEN_CON_LISTAS = new Set(['add', 'update', 'setFixed', 'setIncome', 'addIncome', 'addSaving', 'setOpening', 'addFixed', 'editFixed',
  'addIncomePlan', 'editIncome', 'addGoal', 'editGoal', 'delGoal', 'fixSaving', 'setPlan', 'setLists', 'saveCard', 'saveDebt', 'delCredit', 'addInstallment', 'realign', 'realignPays']);

const SOLO_LEEN = new Set(['ping', 'years', 'bootstrap', 'month', 'year', 'reconcile', 'accounts', 'credit', 'export', 'backupStatus', 'backupNow', 'backupOn', 'backupOff']);

export async function despachar(env, persona, req, ahora) {
  const a = req.action;
  if (a === 'resetData') { const r = await empezarDeCero(env.DB, persona, req); await sincronizarDesde(env.DB, persona, -Infinity); return r; }
  // un año que tiene uno anterior y aún no sabe con qué disponible arranca (p. ej. creado antes de la v34): se calcula al leer
  if (SOLO_LEEN.has(a) && a !== 'ping' && a !== 'years') {
    const falta = await env.DB.prepare('SELECT 1 FROM libros l WHERE l.user_id = ? AND l.trae_ini IS NULL AND EXISTS (SELECT 1 FROM libros p WHERE p.user_id = l.user_id AND p.year < l.year) LIMIT 1').bind(persona).first();
    if (falta) await sincronizarDesde(env.DB, persona, -Infinity);
  }
  const r = await despacharUno(env, persona, req, ahora);
  if (r && r.ok && !SOLO_LEEN.has(a)) {
    // el año siguiente arranca donde termina este: se recalcula después de cada cambio
    let year;
    if (a === 'import') year = Number(req.data && req.data.year) - 1;                      // el año importado también toma los saldos del anterior
    else if (a === 'newYear') year = Number(req.year) - 1;                                  // el año nuevo toma también el disponible con que cierra el anterior
    else if (a === 'delInstallment' || a === 'delYear') year = -Infinity;
    else year = req.year === undefined || req.year === null || req.year === '' ? -Infinity : Number(req.year);   // sin año: se revisan todos
    if (year !== Infinity) await sincronizarDesde(env.DB, persona, year);
  }
  return r;
}

async function despacharUno(env, persona, req, ahora) {
  const db = env.DB;
  const a = req.action;
  // acciones de la persona (no de un año concreto)
  if (a === 'ping') return { ok: true };
  if (a === 'years') return { ok: true, anios: (await listarAnios(db, persona)).map(l => l.year) };
  if (a === 'newYear') return crearAnio(db, persona, req, ahora);
  if (a === 'delYear') return borrarAnio(db, persona, req);
  if (a === 'import') return importar(db, persona, req.data);
  if (a === 'delInstallment') return borrarPlanCuotas(db, persona, req);
  // lo demás trabaja sobre un año (libro): el que pide la app, o el actual por defecto
  const uid = await resolverLibro(db, persona, req.year, ahora);
  switch (a) {
    case 'bootstrap': {
      const D = await cargarTodo(db, uid);
      const mes = req.mes ? mesNum(req.mes) : mesNum(leerConfig(D, ahora).mesActual);
      const config = leerConfig(D, ahora); config.anios = (await listarAnios(db, persona)).map(l => l.year);
      return { ok: true, config, month: leerMes(D, mes) };
    }
    case 'month': { const D = await cargarTodo(db, uid); return { ok: true, month: leerMes(D, mesNum(req.mes)) }; }
    case 'year': { const D = await cargarTodo(db, uid); return { ok: true, year: leerAnio(D, ahora) }; }
    case 'reconcile': { const D = await cargarTodo(db, uid); return { ok: true, cuadre: leerCuadre(D, req.mes ? mesNum(req.mes) : mesNum(leerConfig(D, ahora).mesActual)) }; }
    case 'accounts': { const D = await cargarTodo(db, uid); return { ok: true, cuentas: leerCuentas(D) }; }
    case 'credit': { const D = await cargarTodo(db, uid); return { ok: true, credito: leerCredito(D, await cargarPlanes(db, persona), ahora) }; }
    case 'payCredit': return abonarCredito(db, uid, req);
    case 'export': { const D = await cargarTodo(db, uid); return { ok: true, data: exportar(D) }; }
    case 'delete': return borrarMovimiento(db, uid, req);
    case 'delFixed': return borrarFijo(db, uid, req);
    case 'delIncome': return borrarIngresoPlan(db, uid, req);
    case 'setOcio': return presupuestoOcio(db, uid, req);
    case 'setStart': return cambiarInicio(db, uid, req);
    case 'setPeriod': return cambiarDiaMes(db, uid, req);
    case 'wizard': return marcarAsistente(db, uid, req);
    case 'copyFixed': return copiarFijos(db, uid, req);
    // el servidor guarda copias de la base de datos por su cuenta; estas acciones se conservan para que la app anterior no falle
    case 'backupStatus': case 'backupNow': case 'backupOn': case 'backupOff':
      return { ok: true, copias: { servidor: true } };
    default: break;
  }
  if (!ESCRIBEN_CON_LISTAS.has(a)) fallo('Acción desconocida: ' + a);
  const D = await cargarListas(db, uid);
  switch (a) {
    case 'add': return agregarMovimiento(db, uid, req, D);
    case 'update': return editarMovimiento(db, uid, req, D);
    case 'setFixed': return marcarFijo(db, uid, req, D);
    case 'setIncome': return fijarIngreso(db, uid, req, D);
    case 'addIncome': return agregarIngreso(db, uid, req, D);
    case 'addSaving': return aportarAhorro(db, uid, req, D);
    case 'setOpening': return saldoInicial(db, uid, req, D);
    case 'addFixed': return agregarFijo(db, uid, req, D);
    case 'editFixed': return editarFijo(db, uid, req, D);
    case 'addIncomePlan': return planIngreso(db, uid, req, D);
    case 'editIncome': return editarIngresoPlan(db, uid, req, D);
    case 'addGoal': return agregarMeta(db, uid, req, D);
    case 'editGoal': return editarMeta(db, uid, req, D);
    case 'delGoal': return borrarMeta(db, uid, req, D);
    case 'fixSaving': return corregirAhorro(db, uid, req, D);
    case 'setPlan': return planPresupuesto(db, uid, req, D);
    case 'setLists': return guardarListas(db, uid, req, D);
    case 'saveCard': return guardarTarjeta(db, uid, req, D);
    case 'saveDebt': return guardarDeuda(db, uid, req, D);
    case 'delCredit': return borrarCredito(db, uid, req, D);
    case 'addInstallment': return comprarEnCuotas(db, uid, req, D);
    case 'realign': return realinear(db, uid, req, D);
    case 'realignPays': return realinearPagos(db, uid, req, D);
    default: fallo('Acción desconocida: ' + a);
  }
}

export { Fallo, cargarAjustes };
