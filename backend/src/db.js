// Acceso a la base de datos (D1): carga los datos de una persona en memoria para calcular.
import { MAXN } from './calc.js';

export class Fallo extends Error {}                // error "de usuario": su mensaje se muestra tal cual en la app
export const fallo = msg => { throw new Fallo(msg); };

const vacioListas = () => ({
  cats: Array.from({ length: MAXN.cats }, () => ({ n: '', ocio: false })),
  cuentas: Array.from({ length: MAXN.cuentas + MAXN.especiales }, () => ({ n: '', ini: 0, tipo: 'cuenta' })),
  metas: Array.from({ length: MAXN.metas }, () => ({ n: '', obj: null, ini: 0 }))
});

export async function cargarAjustes(db, uid) {
  const r = await db.prepare('SELECT year, inicio, asistente, tz, dia_mes AS dia, alineado, pagos_alineados AS pagos, trae_ini AS traeIni FROM libros WHERE id = ?').bind(uid).first();
  if (!r) fallo('Cuenta sin configurar');
  return { year: r.year, inicio: r.inicio, asistente: r.asistente, tz: r.tz, dia: r.dia || 1, alineado: r.alineado || 1, pagos: r.pagos || 1 };
}

function aplicarListas(D, cats, cuentas, metas) {
  cats.forEach(r => { D.cats[r.pos] = { n: r.name, ocio: !!r.ocio }; });
  cuentas.forEach(r => { D.cuentas[r.pos] = { n: r.name, ini: r.ini, tipo: r.tipo || 'cuenta', cupo: r.cupo, corte: r.corte, pago: r.pago, cuota: r.cuota, limite: r.limite, nota: r.nota }; });
  metas.forEach(r => { D.metas[r.pos] = { n: r.name, obj: r.obj === undefined ? null : r.obj, ini: r.ini || 0 }; });
}

// solo configuración (listas): suficiente para validar casi todas las escrituras
export async function cargarListas(db, uid) {
  const [st, cats, cuentas, metas] = await db.batch([
    db.prepare('SELECT year, inicio, asistente, tz, dia_mes AS dia, alineado, pagos_alineados AS pagos, trae_ini AS traeIni FROM libros WHERE id = ?').bind(uid),
    db.prepare('SELECT pos, name, ocio FROM cats WHERE libro = ?').bind(uid),
    db.prepare('SELECT pos, name, ini, tipo, cupo, corte, pago, cuota, limite, nota FROM cuentas WHERE libro = ?').bind(uid),
    db.prepare('SELECT pos, name, obj, ini FROM metas WHERE libro = ?').bind(uid)
  ]);
  if (!st.results[0]) fallo('Cuenta sin configurar');
  const D = { st: st.results[0], ...vacioListas() };
  aplicarListas(D, cats.results, cuentas.results, metas.results);
  return D;
}

// todo: listas + planes + movimientos del año
export async function cargarTodo(db, uid) {
  const q = (sql) => db.prepare(sql).bind(uid);
  const [st, cats, cuentas, metas, cp, mp, op, fx, ing, mv, cu] = await db.batch([
    q('SELECT year, inicio, asistente, tz, dia_mes AS dia, alineado, pagos_alineados AS pagos, trae_ini AS traeIni FROM libros WHERE id = ?'),
    q('SELECT pos, name, ocio FROM cats WHERE libro = ?'),
    q('SELECT pos, name, ini, tipo, cupo, corte, pago, cuota, limite, nota FROM cuentas WHERE libro = ?'),
    q('SELECT pos, name, obj, ini FROM metas WHERE libro = ?'),
    q('SELECT mes, pos, valor FROM cat_plan WHERE libro = ?'),
    q('SELECT mes, pos, plan, real, cuenta FROM meta_plan WHERE libro = ?'),
    q('SELECT mes, monto FROM ocio_plan WHERE libro = ?'),
    q('SELECT id, mes, concepto, p, cat, dia, estado, real, cuenta FROM fijos WHERE libro = ? ORDER BY id'),
    q('SELECT id, mes, concepto, p, real, cuenta FROM ingresos WHERE libro = ? ORDER BY id'),
    q('SELECT id, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro FROM movs WHERE libro = ? ORDER BY id'),
    q('SELECT id, tarjeta, concepto, capital, n, cuota, interes, fecha, cid FROM cuotas WHERE libro = ? ORDER BY id')
  ]);
  if (!st.results[0]) fallo('Cuenta sin configurar');
  const D = { st: st.results[0], ...vacioListas() };
  aplicarListas(D, cats.results, cuentas.results, metas.results);
  D.catPlan = new Map(cp.results.map(r => [r.mes + ':' + r.pos, r.valor]));
  D.metaPlan = new Map(mp.results.map(r => [r.mes + ':' + r.pos, { plan: r.plan, real: r.real, cuenta: r.cuenta }]));
  D.ocioPlan = new Map(op.results.map(r => [r.mes, r.monto]));
  D.fijos = fx.results.map(r => ({ id: r.id, mes: r.mes, c: r.concepto, p: r.p, cat: r.cat, dia: r.dia, estado: r.estado, real: r.real, cuenta: r.cuenta }));
  D.ingresos = ing.results.map(r => ({ id: r.id, mes: r.mes, c: r.concepto, p: r.p, real: r.real, cuenta: r.cuenta }));
  D.movs = mv.results.map(r => ({ id: r.id, cid: r.cid, mes: r.mes, c: r.concepto, v: r.valor, valor: r.valor, cat: r.cat, f: r.fecha, cuenta: r.cuenta, tipo: r.tipo, destino: r.destino, ahorro: r.ahorro }));
  D.cuotas = cu.results;
  return D;
}

// planes de cuotas de todos los años de la persona (una compra a cuotas puede cruzar de un año a otro)
export async function cargarPlanes(db, persona) {
  const r = await db.prepare('SELECT c.id, c.tarjeta, c.concepto, c.capital, c.n, c.cuota, c.interes, c.fecha, l.year FROM cuotas c JOIN libros l ON l.id = c.libro WHERE l.user_id = ? ORDER BY c.fecha, c.id').bind(persona).all();
  return r.results;
}
