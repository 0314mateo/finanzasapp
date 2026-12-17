// Cálculos de Finanzas: reproducen, en código, las fórmulas de la hoja de cálculo (mensual, anual y cuentas).
// Funciones puras: reciben los datos de una persona (D) y devuelven los mismos objetos que antes entregaba Apps Script.

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto',
  'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
// cuentas normales: posiciones 0-9. Tarjetas y deudas (cuentas especiales): posiciones 10-29.
export const MAXN = { cats: 20, cuentas: 10, metas: 8, especiales: 20 };
export const esEsp = c => !!c && !!c.tipo && c.tipo !== 'cuenta';
const esLiquida = c => !esEsp(c) || c.tipo === 'tarjeta';   // lo que cuenta como «mi plata»: cuentas y tarjetas (préstamos no)

export const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
export const txt = v => (v === null || v === undefined ? '' : String(v));
const round2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const div = (a, b) => (b === 0 ? 0 : a / b);

// ------------------------------------------------------------------ fecha de hoy en la zona de la persona
export function hoy(tz, ahora) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'America/Bogota', year: 'numeric', month: 'numeric', day: 'numeric' });
  const p = {};
  f.formatToParts(ahora || new Date()).forEach(x => { p[x.type] = Number(x.value); });
  return { y: p.year, m: p.month, d: p.day };
}
// mes (1-12) de corte: el actual si el libro es de este año; enero si es de uno futuro; diciembre si es de uno pasado
export function mesCorte(year, tz, ahora, dia) {
  const h = periodo(hoy(tz, ahora), dia);
  if (h.y < year) return 1;
  if (h.y > year) return 12;
  return h.m;
}
// mes (y año) al que pertenece una fecha si el mes de la persona empieza el día `dia` (1 = calendario).
// Con dia = 25, del 25 de diciembre al 24 de enero todo es «enero».
export function periodo(f, dia) {
  const d = Number(dia) || 1, m = f.m ?? f.mes;
  if (d <= 1 || f.d < d) return { y: f.y, m };
  return m === 12 ? { y: f.y + 1, m: 1 } : { y: f.y, m: m + 1 };
}

// ------------------------------------------------------------------ utilidades sobre los datos
const delMes = (arr, k) => arr.filter(x => x.mes === k);
const pagado = f => (f.estado === 'Pagado' ? (f.real === null || f.real === undefined ? f.p : f.real) : 0);
const esTransf = m => m.tipo === 'Transferencia';

// Transferencias marcadas con una meta (columna `ahorro`): sacan plata de ese ahorro (origen = una cuenta tuya, p. ej. prestar lo
// ahorrado) o la devuelven (origen = préstamo, deuda o tarjeta, p. ej. cuando te pagan). No son gasto ni aporte: no tocan el
// disponible ni los saldos; solo cambian lo ahorrado en la meta.
export const esAjusteMeta = m => esTransf(m) && m.ahorro !== null && m.ahorro !== undefined;
export function signoAjuste(D, m) { const o = D.cuentas.find(c => c.n && c.n === m.cuenta); return o && esEsp(o) ? 1 : -1; }
export function ajusteMeta(D, pos, k) {
  return D.movs.filter(m => m.mes === k && esAjusteMeta(m) && Number(m.ahorro) === pos).reduce((a, m) => a + signoAjuste(D, m) * m.valor, 0);
}
// lo ahorrado en una meta al cerrar el año (desde el mes de inicio, igual que el resumen anual): pasa al año siguiente
export function ahorradoAlCierre(D, pos) {
  let t = num(D.metas[pos].ini);
  for (let k = D.st.inicio || 1; k <= 12; k++) { const p = D.metaPlan.get(k + ':' + pos); if (p) t += p.real; t += ajusteMeta(D, pos, k); }
  return round2(t);
}

export function nombresCats(D) { return D.cats.filter(c => c.n).map(c => c.n); }
export function nombresCuentas(D) { return D.cuentas.filter(c => c.n).map(c => c.n); }
export function nombresMetas(D) { return D.metas.filter(c => c.n).map(c => c.n); }

export function plan(D, tabla, k, pos) { return D[tabla].get(k + ':' + pos); }

// ------------------------------------------------------------------ un mes (todo lo que la hoja mensual calcula)
export function calcMes(D, k, memo) {
  memo = memo || {};
  if (memo[k]) return memo[k];
  const fx = delMes(D.fijos, k), ing = delMes(D.ingresos, k), mv = delMes(D.movs, k);
  const I25 = fx.reduce((a, f) => a + f.p, 0);
  const K25 = fx.reduce((a, f) => a + pagado(f), 0);
  const M25 = fx.reduce((a, f) => a + (f.estado !== 'Pagado' ? f.p : 0), 0);
  const I31 = mv.filter(m => !esTransf(m)).reduce((a, m) => a + m.valor, 0);
  const K31 = mv.filter(esTransf).reduce((a, m) => a + m.valor, 0);
  const B31 = ing.reduce((a, x) => a + x.p, 0);
  const C31 = ing.reduce((a, x) => a + num(x.real), 0);
  const D6 = K25 + I31;

  // ahorro / metas
  const metas = [];
  D.metas.forEach((m, pos) => {
    if (!m.n) return;
    const pl = plan(D, 'metaPlan', k, pos) || { plan: 0, real: 0, cuenta: '' };
    metas.push({ pos, n: m.n, p: pl.plan, r: pl.real, cuenta: pl.cuenta });
  });
  const T39 = metas.reduce((a, m) => a + m.r, 0);
  const S39 = metas.reduce((a, m) => a + m.p, 0);

  // categorías
  const cats = [];
  D.cats.forEach((c, pos) => {
    if (!c.n) return;
    const S = fx.filter(f => f.cat === c.n).reduce((a, f) => a + f.p, 0);
    const T = num(plan(D, 'catPlan', k, pos));
    const V = fx.filter(f => f.cat === c.n).reduce((a, f) => a + pagado(f), 0)
      + mv.filter(m => !esTransf(m) && m.cat === c.n).reduce((a, m) => a + m.valor, 0);
    cats.push({ pos, n: c.n, presFijo: S, presVar: T, pres: S + T, real: V, ocio: !!c.ocio });
  });
  const sumS = cats.reduce((a, c) => a + c.presFijo, 0);
  const S25 = round2(I25 - sumS);                 // fijos cuya categoría ya no existe
  const V25 = round2(D6 - cats.reduce((a, c) => a + c.real, 0));
  const U26 = cats.reduce((a, c) => a + c.pres, 0) + S25;
  const V26 = cats.reduce((a, c) => a + c.real, 0) + V25;

  // ocio: base automática o propia + sobrante del mes anterior (solo desde el mes de inicio)
  const custom = D.ocioPlan.get(k);
  const baseAuto = cats.filter(c => c.ocio).reduce((a, c) => a + c.pres, 0);
  const base = custom === undefined ? baseAuto : custom;
  let sobrante = 0;
  if (k > 1 && !(D.st.inicio > k - 1)) sobrante = Math.max(0, calcMes(D, k - 1, memo).ocio.rest);
  const realOcio = cats.filter(c => c.ocio).reduce((a, c) => a + c.real, 0);
  const ocio = {
    auto: custom === undefined, base, sobrante, pres: base + sobrante, real: realOcio,
    rest: base + sobrante - realOcio,
    pConsumo: div(realOcio, base + sobrante), pIngreso: div(realOcio, C31)
  };

  const r = {
    k, fx, ing, mv, I25, K25, M25, I31, K31, B31, C31, D6, T39, S39, metas, cats, S25, V25, U26, V26, ocio,
    disponible: C31 - D6 - T39
  };
  memo[k] = r;
  return r;
}

// ------------------------------------------------------------------ lo que ve la app: un mes
// lo que traes al empezar el mes k: saldos iniciales (cuentas y tarjetas) + lo que sobró o faltó en los meses anteriores
// saldos iniciales de cuentas y tarjetas (lo que hay en tus cuentas el día 1)
export const saldoIniCuentas = D => D.cuentas.reduce((a, c) => a + (c.n && esLiquida(c) ? num(c.ini) : 0), 0);
// con qué disponible arranca el año: el disponible con que cerró el año anterior (sin el ahorro guardado en tus cuentas,
// igual que en diciembre); si no hay año anterior, los saldos iniciales
export const dispInicial = D => (D.st.traeIni === null || D.st.traeIni === undefined ? saldoIniCuentas(D) : num(D.st.traeIni));
// disponible al cerrar el año (= «disponible ahora» de diciembre): pasa al año siguiente
export const disponibleCierre = D => traeDeAntes(D, 13, {});

export function traeDeAntes(D, k, memo) {
  const desde = D.st.inicio || 1;
  if (k < desde) return 0;
  let t = dispInicial(D);
  for (let j = desde; j < k; j++) t += calcMes(D, j, memo).disponible;
  return round2(t);
}

export function leerMes(D, k) {
  const c = calcMes(D, k);
  const trae = traeDeAntes(D, k, {});
  const ingReal = c.C31;
  const kpi = {
    ingReal, ingPres: c.B31, gastado: c.D6,
    ahorro: c.T39, disponible: c.disponible, libre: c.disponible - c.M25,
    trae, saldoAhora: round2(trae + c.disponible), libreAhora: round2(trae + c.disponible - c.M25),
    pGastado: div(c.D6, ingReal), pAhorro: div(c.T39, ingReal), pFijos: div(c.I25, c.B31),
    pEjec: div(c.D6, c.U26), pendientes: c.M25, transferencias: c.K31
  };
  const cats = c.cats.map(x => ({
    n: x.n, presFijo: x.presFijo, presVar: x.presVar, pres: x.pres, real: x.real, dif: x.pres - x.real,
    pGasto: div(x.real, c.V26), pIngreso: div(x.real, ingReal), ocio: x.ocio
  }));
  const fijos = c.fx.map(f => ({
    row: f.id, c: f.c, p: f.p, cat: f.cat, dia: num(f.dia), estado: f.estado || 'Pendiente',
    real: f.real === null || f.real === undefined ? null : f.real, cuenta: f.cuenta
  }));
  const ingresos = c.ing.map(x => ({ row: x.id, c: x.c, p: x.p, r: x.real === null || x.real === undefined ? null : x.real, cuenta: x.cuenta }));
  const ahorro = c.metas.map(m => ({
    row: 31 + m.pos, n: m.n, p: m.p, r: m.r, dif: m.r - m.p, pc: div(m.r, m.p), pIngreso: div(m.r, ingReal), cuenta: m.cuenta
  }));
  const movs = c.mv.map(m => ({
    row: m.id, c: m.c, v: m.v, cat: m.cat, f: m.f, cuenta: m.cuenta, tipo: m.tipo || 'Gasto', control: 'OK',
    id: m.ahorro === null || m.ahorro === undefined ? m.cid : 'ah' + m.ahorro + '-' + m.cid, destino: m.destino,
    ahorro: m.ahorro === undefined ? null : m.ahorro
  })).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : b.row - a.row));
  return {
    mes: MESES[k - 1], kpi, cats, sinClasificar: c.V25, totalPres: c.U26, totalReal: c.V26,
    ingresos, fijos, fijosTot: { total: c.I25, pagado: c.K25, pendiente: c.M25 },
    ahorro, ahorroTot: { p: c.S39, r: c.T39, pc: div(c.T39, c.S39) },
    ocio: c.ocio, movs
  };
}

// ------------------------------------------------------------------ configuración (listas, año, mes actual…)
export function leerConfig(D, ahora) {
  const pad = (arr, n, vacio) => Array.from({ length: n }, (_, i) => arr[i] || vacio);
  return {
    year: D.st.year,
    diaMes: D.st.dia || 1,
    pagosPend: (D.st.dia || 1) > 1 && (D.st.pagos || 1) !== D.st.dia,
    mesActual: MESES[mesCorte(D.st.year, D.st.tz, ahora, D.st.dia) - 1],
    corte: MESES[mesCorte(D.st.year, D.st.tz, ahora, D.st.dia) - 1],
    meses: MESES,
    categorias: D.cats.filter(c => c.n).map(c => ({ n: c.n, ocio: !!c.ocio })),
    cuentas: D.cuentas.filter(c => c.n && !esEsp(c)).map(c => c.n),                           // para ingresos, ahorro y fijos
    cuentasGasto: D.cuentas.filter(c => c.n && (!esEsp(c) || c.tipo === 'tarjeta')).map(c => c.n), // para pagar un gasto: cuentas y tarjetas
    cuentasTodas: nombresCuentas(D),                                                           // para transferencias
    especiales: D.cuentas.filter(c => c.n && esEsp(c)).map(c => ({ n: c.n, tipo: c.tipo })),
    tipos: ['Gasto', 'Transferencia'],
    metas: nombresMetas(D),
    cuentasListas: true,
    asistente: D.st.asistente,
    listas: {
      cats: pad(D.cats.map(c => (c.n ? { n: c.n, ocio: !!c.ocio } : { n: '', ocio: false })), MAXN.cats, { n: '', ocio: false }),
      cuentas: pad(D.cuentas.slice(0, MAXN.cuentas).map(c => (c.n ? { n: c.n, ini: c.ini } : { n: '', ini: 0 })), MAXN.cuentas, { n: '', ini: 0 }),
      metas: pad(D.metas.map(c => (c.n ? { n: c.n, obj: c.obj === null || c.obj === undefined ? null : c.obj } : { n: '', obj: null })), MAXN.metas, { n: '', obj: null })
    }
  };
}

// ------------------------------------------------------------------ cuentas y saldos
export function leerCuentas(D) {
  const filas = [];
  let totIng = 0, totGas = 0, totFij = 0;
  const memo = {};
  for (let k = 1; k <= 12; k++) {
    const c = calcMes(D, k, memo);
    totIng += c.C31; totGas += c.I31; totFij += c.K25;
  }
  const todosMov = D.movs, todosFijos = D.fijos;
  D.cuentas.forEach(cu => {
    if (!cu.n) return;
    const n = cu.n;
    const ing = D.ingresos.filter(x => x.cuenta === n).reduce((a, x) => a + num(x.real), 0);
    const gas = todosMov.filter(m => !esTransf(m) && m.cuenta === n).reduce((a, m) => a + m.valor, 0);
    const fij = todosFijos.filter(f => f.cuenta === n).reduce((a, f) => a + pagado(f), 0);
    let aho = 0;
    D.metaPlan.forEach(v => { if (v.cuenta === n) aho += v.real; });
    const rec = todosMov.filter(m => esTransf(m) && m.destino === n).reduce((a, m) => a + m.valor, 0);
    const env = todosMov.filter(m => esTransf(m) && m.cuenta === n).reduce((a, m) => a + m.valor, 0);
    filas.push({ n, tipo: cu.tipo || 'cuenta', ini: num(cu.ini), ing, gas, fij, aho, rec, env, saldo: num(cu.ini) + ing - gas - fij - aho + rec - env });
  });
  const suma = k => filas.reduce((a, f) => a + f[k], 0);
  const sin = {
    n: 'Sin cuenta asignada', ini: 0, ing: round2(totIng - suma('ing')), gas: round2(totGas - suma('gas')),
    fij: round2(totFij - suma('fij')), aho: 0, rec: 0, env: 0, saldo: 0
  };
  sin.saldo = sin.ing - sin.gas - sin.fij;
  const total = { n: 'Total' };
  ['ini', 'ing', 'gas', 'fij', 'aho', 'rec', 'env', 'saldo'].forEach(k => { total[k] = suma(k) + sin[k]; });
  return { lista: filas, sin, total };
}

// ------------------------------------------------------------------ cuadre: «disponible del mes» contra «saldo en cuentas»
// El disponible es solo del mes (ingresos − gastos − ahorro). El saldo en cuentas suma todo el año: saldos iniciales, otros meses,
// y lo que se mueve con tarjetas, deudas y préstamos. Esto los concilia pieza por pieza.
// traspaso que crea un aporte a una meta cuando el ahorro pasa a otra cuenta tuya (actions.js: «Ahorro: meta (desde cuenta)», sin origen)
const esAportePasa = m => !m.cuenta && m.destino && /^Ahorro: .* \(desde .+\)$/.test(m.c || '');

export function leerCuadre(D, k) {
  const ac = leerCuentas(D);
  const normales = ac.lista.filter(f => !f.tipo || f.tipo === 'cuenta'), esp = ac.lista.filter(f => f.tipo && f.tipo !== 'cuenta');
  const saldo = normales.reduce((a, f) => a + f.saldo, 0) + ac.sin.saldo;
  const memo = {};
  const delMes = calcMes(D, k, memo).disponible, trae = traeDeAntes(D, k, memo);
  let despues = 0; for (let j = k + 1; j <= 12; j++) despues += calcMes(D, j, memo).disponible;
  const tarj = esp.filter(f => f.tipo === 'tarjeta');
  const tarjetas = tarj.reduce((a, f) => a + f.gas + f.fij + f.aho - f.ini, 0);   // compras con tarjeta (cuentan como gasto pero no salieron de tus cuentas) y la deuda con la que empezó la tarjeta
  const credito = esp.reduce((a, f) => a + f.env - f.rec, 0);                      // pagos a tarjetas/deudas (−) y préstamos recibidos o cobrados (+)
  let ahSin = 0; D.metaPlan.forEach(v => { if (!v.cuenta) ahSin += v.real; });      // aportes a metas sin cuenta: restan del disponible, pero no bajan ninguna cuenta
  let previo = 0; if (k >= (D.st.inicio || 1)) for (let j = 1; j < (D.st.inicio || 1); j++) previo += calcMes(D, j, memo).disponible;   // meses con datos antes de tu mes de inicio
  // transferencias a las que les falta la cuenta de origen (el dinero «aparece») o la de destino (el dinero «desaparece»)
  // (los aportes a una meta que pasan a otra cuenta tuya se guardan así a propósito: la cuenta de origen baja por el lado de la meta)
  let sinCuenta = 0, ahPasa = 0;
  D.movs.filter(esTransf).forEach(m => {
    if (!m.cuenta && m.destino) { if (esAportePasa(m)) ahPasa += m.valor; else sinCuenta += m.valor; }
    else if (m.cuenta && !m.destino) sinCuenta -= m.valor;
  });
  // lo que viene del año anterior y no es disponible: ahorro guardado en tus cuentas y préstamos de antes
  const anterior = k >= (D.st.inicio || 1) ? saldoIniCuentas(D) - dispInicial(D) : 0;
  const ahora = delMes + trae;
  const otros = saldo - (ahora + despues + previo + tarjetas + credito + ahSin + sinCuenta + ahPasa + anterior);
  const r2 = x => round2(x);
  return { mes: MESES[k - 1], delMes: r2(delMes), trae: r2(trae), disponible: r2(ahora), despues: r2(despues), previo: r2(previo), tarjetas: r2(tarjetas), credito: r2(credito), ahorroSinCuenta: r2(ahSin), transfSinCuenta: r2(sinCuenta), ahorroEnCuentas: r2(ahPasa), anterior: r2(anterior), otros: r2(otros), saldo: r2(saldo) };
}

// ------------------------------------------------------------------ resumen anual
export function leerAnio(D, ahora) {
  const corteN = mesCorte(D.st.year, D.st.tz, ahora, D.st.dia);
  const inicioN = D.st.inicio || 1;
  const memo = {};
  const C = []; for (let k = 1; k <= 12; k++) C.push(calcMes(D, k, memo));
  const saldoIni = dispInicial(D);

  const filaMes = k => {
    const c = C[k - 1];
    const sinReg = c.B31 === 0 && c.C31 === 0 && c.U26 === 0 && c.D6 === 0 && c.S39 === 0 && c.T39 === 0;
    const estado = sinReg ? 'Sin registro' : k < inicioN ? 'Antes de iniciar' : k < corteN ? 'Cerrado' : k === corteN ? 'En curso' : 'Futuro';
    return {
      mes: MESES[k - 1], ingPres: c.B31, ingReal: c.C31, gastPres: c.U26, gastReal: c.D6, ahPres: c.S39, ahReal: c.T39,
      disp: c.C31 - c.D6 - c.T39, pAhorro: div(c.T39, c.C31), pEjec: div(c.D6, c.U26), estado, pend: c.M25
    };
  };
  const meses = []; for (let k = 1; k <= 12; k++) meses.push(filaMes(k));
  const enRango = k => k >= inicioN && k <= corteN;
  const sumRango = (campo, desdeInicio) => meses.reduce((a, m, i) => a + ((desdeInicio ? i + 1 >= inicioN : enRango(i + 1)) ? m[campo] : 0), 0);

  const fila = desdeInicio => {
    const s = c => sumRango(c, desdeInicio);
    const ingPres = s('ingPres'), ingReal = s('ingReal'), gastPres = s('gastPres'), gastReal = s('gastReal'), ahPres = s('ahPres'), ahReal = s('ahReal');
    return { ingPres, ingReal, gastPres, gastReal, ahPres, ahReal, disp: ingReal - gastReal - ahReal, tasa: div(ahReal, ingReal), ejec: div(gastReal, gastPres), pend: s('pend') };
  };
  const acum = fila(false), total = fila(true);

  // categorías (acumulado de inicio a corte) + «Sin clasificar»
  const catsOut = [];
  const filasCat = [];
  D.cats.forEach((c, pos) => {
    if (!c.n) return;
    let real = 0, pres = 0;
    for (let k = inicioN; k <= corteN; k++) {
      const x = C[k - 1].cats.find(y => y.pos === pos);
      if (x) { real += x.real; pres += x.pres; }
    }
    filasCat.push({ n: c.n, real, pres, sc: false });
  });
  { let real = 0, pres = 0;
    for (let k = inicioN; k <= corteN; k++) { real += C[k - 1].V25; pres += C[k - 1].S25; }
    filasCat.push({ n: 'Sin clasificar', real, pres, sc: true }); }
  const totCat = filasCat.reduce((a, c) => a + c.real, 0);
  filasCat.forEach(c => {
    catsOut.push({
      n: c.n, real: c.real, pct: div(c.real, totCat), pres: c.pres, dif: c.pres - c.real, ejec: div(c.real, c.pres),
      estado: c.sc ? '' : c.pres === 0 ? (c.real === 0 ? 'Sin movimiento' : 'Sin presupuesto') : c.real > c.pres ? 'Excedido' : c.real > 0.8 * c.pres ? 'En riesgo' : 'Dentro'
    });
  });

  // metas del año
  const metas = [];
  D.metas.forEach((m, pos) => {
    if (!m.n) return;
    const previo = num(m.ini);                       // lo que ya llevaba ahorrado al empezar el año (viene del año anterior)
    let sumPlanDesdeInicio = 0, acumReal = previo, planFuturo = 0, planHasta = 0;
    for (let k = 1; k <= 12; k++) {
      const pl = plan(D, 'metaPlan', k, pos) || { plan: 0, real: 0 };
      if (k >= inicioN) sumPlanDesdeInicio += pl.plan;
      if (k >= inicioN && k <= corteN) planHasta += pl.plan;
      if (k >= inicioN && k <= corteN) acumReal += pl.real + ajusteMeta(D, pos, k);
      if (k > corteN) planFuturo += pl.plan;
    }
    const obj = m.obj === null || m.obj === undefined ? previo + sumPlanDesdeInicio : m.obj;
    const saldo = obj - acumReal;
    // ini/aportado/planAnio/planHasta (v36): la app muestra lo ahorrado y lo aportado frente a lo planeado, sin objetivo
    metas.push({ n: m.n, ini: previo, aportado: acumReal - previo, planAnio: sumPlanDesdeInicio, planHasta, obj, acum: acumReal, saldo, pct: div(acumReal, obj), req: corteN >= 12 ? 0 : Math.max(0, saldo) / (12 - corteN), proy: acumReal + planFuturo });
  });
  const objTot = metas.reduce((a, m) => a + m.obj, 0), acumTot = metas.reduce((a, m) => a + m.acum, 0);

  const mesesActivos = meses.reduce((a, m, i) => a + (enRango(i + 1) && (m.ingReal + m.gastReal) > 0 ? 1 : 0), 0);
  const kpi = {
    ingPres: acum.ingPres, ingReal: acum.ingReal, gastPres: acum.gastPres, gastReal: acum.gastReal, dif: acum.ingReal - acum.gastReal,
    ahPres: acum.ahPres, ahReal: acum.ahReal, disponible: acum.disp + saldoIni, pendientes: acum.pend, libre: acum.disp - acum.pend + saldoIni, saldoIni, deAnterior: D.st.traeIni !== null && D.st.traeIni !== undefined,
    tasaAhorro: acum.tasa, ejec: acum.ejec, pGastado: div(acum.gastReal, acum.ingReal), cumplimiento: div(acumTot, objTot), meses: mesesActivos,
    estado: acum.ingReal === 0 ? 'Sin ingresos reales' : acum.ejec > 1 ? 'Gasto sobre presupuesto' : acum.tasa < 0.1 ? 'Ahorro bajo' : 'En orden'
  };
  const arr = f => [f.ingPres, f.ingReal, f.gastPres, f.gastReal, f.ahPres, f.ahReal, f.disp, f.tasa, f.ejec, 0];
  return {
    corte: MESES[corteN - 1], corteN, inicio: MESES[inicioN - 1], inicioN, year: D.st.year,
    kpi, meses, cats: catsOut, metas, acum: arr(acum), total: arr(total)
  };
}

// ------------------------------------------------------------------ tarjetas de crédito, deudas y lo que me deben
const pad2 = n => String(n).padStart(2, '0');
const isoDe = (y, m, d) => y + '-' + pad2(m) + '-' + pad2(d);
const diasEn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();       // m de 1 a 12
const difDias = (a, b) => Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 864e5);

// próxima vez que cae el día `dia` del mes, desde hoy (hoy cuenta)
export function proximoDia(h, dia) {
  if (!dia) return null;
  let y = h.y, m = h.m, d = Math.min(dia, diasEn(y, m));
  if (d < h.d) { m++; if (m > 12) { m = 1; y++; } d = Math.min(dia, diasEn(y, m)); }
  return { iso: isoDe(y, m, d), dias: difDias(h, { y, m, d }) };
}
const partesIso = iso => { const [y, m, d] = String(iso).split('-').map(Number); return { y, m, d }; };
export function sumarMeses(iso, n) {
  const p = partesIso(iso); let m = p.m - 1 + n; const y = p.y + Math.floor(m / 12); m = ((m % 12) + 12) % 12 + 1;
  return isoDe(y, m, Math.min(p.d, diasEn(y, m)));
}
// cuántas cuotas ya «corrieron» según el calendario (una por cada mes cumplido desde la compra)
export function cuotasCorridas(plan, h) {
  const c = partesIso(plan.fecha);
  let k = (h.y - c.y) * 12 + (h.m - c.m);
  if (h.d < c.d) k -= 1;
  return Math.max(0, Math.min(plan.n, k));
}

export function leerCredito(D, planes, ahora) {
  const h = hoy(D.st.tz, ahora);
  const filas = leerCuentas(D).lista;
  const tarjetas = [], deudas = [], cobrar = [];
  D.cuentas.forEach((cu, pos) => {
    if (!cu.n || !esEsp(cu)) return;
    const f = filas.find(x => x.n === cu.n) || { saldo: 0, ini: 0, rec: 0, env: 0 };
    const base = { pos, n: cu.n, saldo: f.saldo, cuota: cu.cuota == null ? null : cu.cuota, limite: cu.limite || '', nota: cu.nota || '' };
    if (cu.tipo === 'tarjeta') {
      const deuda = Math.max(0, -f.saldo);
      const mias = planes.filter(p => p.tarjeta === cu.n).map(p => {
        const k = cuotasCorridas(p, h), rest = p.n - k;
        return { id: p.id, c: p.concepto, capital: p.capital, n: p.n, cuota: p.cuota, interes: p.interes, fecha: p.fecha, year: p.year,
          pagadas: k, restantes: rest, pendiente: rest * p.cuota, fin: sumarMeses(p.fecha, p.n), terminada: rest === 0 };
      });
      tarjetas.push({
        ...base, cupo: cu.cupo == null ? null : cu.cupo, corte: cu.corte || null, pago: cu.pago || null,
        deuda, aFavor: Math.max(0, f.saldo), disponible: cu.cupo == null ? null : Math.max(0, cu.cupo - deuda),
        uso: cu.cupo ? div(deuda, cu.cupo) : null, proxCorte: proximoDia(h, cu.corte), proxPago: proximoDia(h, cu.pago),
        planes: mias, enCuotas: mias.reduce((a, p) => a + p.pendiente, 0)
      });
    } else if (cu.tipo === 'deuda') {
      const original = Math.max(0, -num(f.ini)) + f.env, abonado = f.rec, pendiente = Math.max(0, -f.saldo);
      deudas.push({ ...base, original, abonado, pendiente, pct: div(abonado, original), saldada: pendiente < 0.5, vencida: !!cu.limite && cu.limite < isoDe(h.y, h.m, h.d) && pendiente >= 0.5,
        diasLimite: cu.limite ? difDias(h, partesIso(cu.limite)) : null });
    } else {
      const original = Math.max(0, num(f.ini)) + f.rec, abonado = f.env, pendiente = Math.max(0, f.saldo);
      cobrar.push({ ...base, original, abonado, pendiente, pct: div(abonado, original), saldada: pendiente < 0.5, vencida: !!cu.limite && cu.limite < isoDe(h.y, h.m, h.d) && pendiente >= 0.5,
        diasLimite: cu.limite ? difDias(h, partesIso(cu.limite)) : null });
    }
  });
  const sum = (a, k) => a.reduce((t, x) => t + x[k], 0);
  return {
    tarjetas, deudas, cobrar,
    resumen: {
      deboTarjetas: sum(tarjetas, 'deuda'), deboDeudas: sum(deudas, 'pendiente'), meDeben: sum(cobrar, 'pendiente'),
      cuotasPendientes: sum(tarjetas, 'enCuotas'), cupoTotal: sum(tarjetas.filter(t => t.cupo != null), 'cupo'),
      disponibleTarjetas: sum(tarjetas.filter(t => t.disponible != null), 'disponible')
    }
  };
}
