// Acceso a la base de datos (D1): carga los datos de una persona en memoria para calcular.
import { MAXN } from './calc.js';

export class Fallo extends Error {}                // error "de usuario": su mensaje se muestra tal cual en la app
export const fallo = msg => { throw new Fallo(msg); };

const vacioListas = () => ({
  cats: Array.from({ length: MAXN.cats }, () => ({ n: '', ocio: false })),
  cuentas: Array.from({ length: MAXN.cuentas }, () => ({ n: '', ini: 0 })),
  metas: Array.from({ length: MAXN.metas }, () => ({ n: '', obj: null }))
});

export async function cargarAjustes(db, uid) {
  const r = await db.prepare('SELECT year, inicio, asistente, tz FROM settings WHERE user_id = ?').bind(uid).first();
  if (!r) fallo('Cuenta sin configurar');
  return { year: r.year, inicio: r.inicio, asistente: r.asistente, tz: r.tz };
}

function aplicarListas(D, cats, cuentas, metas) {
  cats.forEach(r => { D.cats[r.pos] = { n: r.name, ocio: !!r.ocio }; });
  cuentas.forEach(r => { D.cuentas[r.pos] = { n: r.name, ini: r.ini }; });
  metas.forEach(r => { D.metas[r.pos] = { n: r.name, obj: r.obj === undefined ? null : r.obj }; });
}

// solo configuración (listas): suficiente para validar casi todas las escrituras
export async function cargarListas(db, uid) {
  const [st, cats, cuentas, metas] = await db.batch([
    db.prepare('SELECT year, inicio, asistente, tz FROM settings WHERE user_id = ?').bind(uid),
    db.prepare('SELECT pos, name, ocio FROM cats WHERE user_id = ?').bind(uid),
    db.prepare('SELECT pos, name, ini FROM cuentas WHERE user_id = ?').bind(uid),
    db.prepare('SELECT pos, name, obj FROM metas WHERE user_id = ?').bind(uid)
  ]);
  if (!st.results[0]) fallo('Cuenta sin configurar');
  const D = { st: st.results[0], ...vacioListas() };
  aplicarListas(D, cats.results, cuentas.results, metas.results);
  return D;
}

// todo: listas + planes + movimientos del año
export async function cargarTodo(db, uid) {
  const q = (sql) => db.prepare(sql).bind(uid);
  const [st, cats, cuentas, metas, cp, mp, op, fx, ing, mv] = await db.batch([
    q('SELECT year, inicio, asistente, tz FROM settings WHERE user_id = ?'),
    q('SELECT pos, name, ocio FROM cats WHERE user_id = ?'),
    q('SELECT pos, name, ini FROM cuentas WHERE user_id = ?'),
    q('SELECT pos, name, obj FROM metas WHERE user_id = ?'),
    q('SELECT mes, pos, valor FROM cat_plan WHERE user_id = ?'),
    q('SELECT mes, pos, plan, real, cuenta FROM meta_plan WHERE user_id = ?'),
    q('SELECT mes, monto FROM ocio_plan WHERE user_id = ?'),
    q('SELECT id, mes, concepto, p, cat, dia, estado, real, cuenta FROM fijos WHERE user_id = ? ORDER BY id'),
    q('SELECT id, mes, concepto, p, real, cuenta FROM ingresos WHERE user_id = ? ORDER BY id'),
    q('SELECT id, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro FROM movs WHERE user_id = ? ORDER BY id')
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
  return D;
}
