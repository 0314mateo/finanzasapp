/**
 * Finanzas 2026 · puente entre la app del celular y tu hoja de Google Sheets.
 *
 * INSTALACIÓN (resumen; la guía completa está en GUIA_INSTALACION.md):
 *  1. En tu hoja: Extensiones → Apps Script → pega este archivo (reemplaza todo).
 *  2. Cambia la constante CLAVE (abajo) por una clave larga e inventada por ti.
 *  3. Implementar → Nueva implementación → Aplicación web
 *       Ejecutar como: Yo · Quién tiene acceso: Cualquier persona
 *  4. Copia la URL que termina en /exec y pégala en la app junto con tu clave.
 *
 * Seguridad: aunque la URL sea "pública", cada petición exige CLAVE; sin ella no devuelve nada.
 * Este script solo escribe en las celdas de captura (azules) de las hojas mensuales; nunca toca fórmulas.
 */

const CLAVE = 'CAMBIA-ESTA-CLAVE-POR-UNA-LARGA';

// ------------------------------------------------------------------ constantes del libro
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto',
  'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const HOJA_ANUAL = 'Resumen anual 2026';
const HOJA_LISTAS = 'Listas';
const MV = { r0: 32, r1: 131 };      // registro de movimientos
const FX = { r0: 5, r1: 24 };        // gastos fijos
const IN = { r0: 21, r1: 30 };       // ingresos
const SV = { r0: 31, r1: 38 };       // ahorro / inversión
const CT = { r0: 5, r1: 24 };        // categorías
// columnas de cuenta (se agregan con «Activar cuentas y saldos»)
const COL = { inCuenta: 6, fxCuenta: 16, mvDestino: 16, svCuenta: 24 };   // F · P · P · X

// ------------------------------------------------------------------ entrada HTTP
function doGet() {
  const c = claveLimpia();
  return salida({ ok: true, app: 'Finanzas 2026', claveEstado: estadoClave(), claveLongitud: c.length,
    msg: 'API activa. Pega esta misma URL y tu clave en la app.' });
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return salida({ ok: false, error: 'Petición inválida' });
  }
  if (!claveValida(req.token)) {
    const est = estadoClave();
    if (est !== 'ok') return salida({ ok: false, error: 'clave_' + est });   // CLAVE sin configurar o demasiado corta
    Utilities.sleep(1500);
    return salida({ ok: false, error: 'unauthorized' });
  }
  try {
    const escribe = ['add', 'update', 'delete', 'setFixed', 'setIncome', 'addIncome', 'addSaving', 'setOpening', 'addFixed', 'editFixed', 'delFixed', 'copyFixed',
      'setLists', 'addIncomePlan', 'editIncome', 'delIncome', 'addGoal', 'editGoal', 'delGoal', 'fixSaving', 'setPlan', 'setOcio', 'setStart', 'wizard', 'backupNow', 'backupOn', 'backupOff'].indexOf(req.action) >= 0;
    let lock = null;
    if (escribe) {
      lock = LockService.getScriptLock();
      lock.waitLock(20000);
    }
    try {
      return salida(despachar(req));
    } finally {
      if (lock) lock.releaseLock();
    }
  } catch (err) {
    return salida({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function despachar(req) {
  switch (req.action) {
    case 'ping': return { ok: true };
    case 'bootstrap': return { ok: true, config: leerConfig(), month: leerMes(req.mes || mesActual()) };
    case 'month': return { ok: true, month: leerMes(req.mes) };
    case 'year': return { ok: true, year: leerAnio() };
    case 'add': return agregarMovimiento(req);
    case 'update': return editarMovimiento(req);
    case 'delete': return borrarMovimiento(req);
    case 'setFixed': return marcarFijo(req);
    case 'setIncome': return fijarIngreso(req);
    case 'addIncome': return agregarIngreso(req);
    case 'addSaving': return aportarAhorro(req);
    case 'accounts': return { ok: true, cuentas: leerCuentas() };
    case 'setOpening': return saldoInicial(req);
    case 'addFixed': return agregarFijo(req);
    case 'editFixed': return editarFijo(req);
    case 'delFixed': return borrarFijo(req);
    case 'copyFixed': return copiarFijos(req);
    case 'setLists': return guardarListas(req);
    case 'addIncomePlan': return planIngreso(req);
    case 'editIncome': return editarIngresoPlan(req);
    case 'delIncome': return borrarIngresoPlan(req);
    case 'addGoal': return agregarMeta(req);
    case 'editGoal': return editarMeta(req);
    case 'delGoal': return borrarMeta(req);
    case 'fixSaving': return corregirAhorro(req);
    case 'setPlan': return planPresupuesto(req);
    case 'setOcio': return presupuestoOcio(req);
    case 'setStart': return cambiarInicio(req);
    case 'wizard': return marcarAsistente(req);
    case 'backupStatus': return { ok: true, copias: estadoCopias() };
    case 'backupNow': return { ok: true, copia: copiaDeSeguridad(), copias: estadoCopias() };
    case 'backupOn': return { ok: true, copias: activarCopias() };
    case 'backupOff': return { ok: true, copias: desactivarCopias() };
    default: throw new Error('Acción desconocida: ' + req.action);
  }
}

// Se ignoran espacios, saltos de línea, caracteres invisibles y comillas al comparar la clave
function limpiar(t) { return String(t === null || t === undefined ? '' : t).replace(/[\s\u200B-\u200D\uFEFF\u00A0'"\u2018\u2019\u201C\u201D]/g, ''); }
function claveLimpia() { return limpiar(CLAVE); }
function estadoClave() {
  const c = claveLimpia();
  if (c === '' || c === 'CAMBIA-ESTA-CLAVE-POR-UNA-LARGA') return 'no_configurada';
  if (c.length < 10) return 'corta';
  return 'ok';
}
function claveValida(t) {
  if (estadoClave() !== 'ok' || typeof t !== 'string') return false;
  const a = limpiar(t), b = claveLimpia();
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// ------------------------------------------------------------------ utilidades
function libro() { return SpreadsheetApp.getActiveSpreadsheet(); }
function tz() { return libro().getSpreadsheetTimeZone() || 'America/Bogota'; }

function hoja(nombre) {
  const s = libro().getSheetByName(nombre);
  if (!s) throw new Error('No encuentro la hoja «' + nombre + '»');
  return s;
}

function hojaMes(nombre) {
  if (MESES.indexOf(nombre) < 0) throw new Error('Mes no válido');
  return hoja(nombre);
}

function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
function txt(v) { return v === null || v === undefined ? '' : String(v); }

function fechaIso(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz(), 'yyyy-MM-dd');
  return txt(v);
}

function anio() {
  const a = hoja(HOJA_ANUAL).getRange('I2').getValue();
  return typeof a === 'number' ? a : new Date().getFullYear();
}

function mesActual(anioLeido) {
  const hoy = new Date();
  const a = anioLeido || anio();
  const y = Number(Utilities.formatDate(hoy, tz(), 'yyyy'));
  if (y < a) return MESES[0];
  if (y > a) return MESES[11];
  return MESES[Number(Utilities.formatDate(hoy, tz(), 'M')) - 1];
}

function limpiarTexto(s, max) {
  // evita que un texto sea interpretado como fórmula
  return txt(s).replace(/^[=+\-@\s]+/, '').trim().slice(0, max || 80);
}

function lista(sheet, a1) {
  return sheet.getRange(a1).getValues().map(function (r) { return txt(r[0]); }).filter(function (x) { return x !== ''; });
}

// ------------------------------------------------------------------ lectura
// Lee un rango completo una sola vez y permite consultar celdas con notación A1 (mucho más rápido en Apps Script)
function bloque(sheet, a1) {
  const r = sheet.getRange(a1);
  const vals = r.getValues();
  const col0 = r.getColumn(), row0 = r.getRow();
  const colN = function (L) { return L.split('').reduce(function (acc, ch) { return acc * 26 + ch.charCodeAt(0) - 64; }, 0); };
  return {
    v: function (ref) {
      const m = /^([A-Z]+)(\d+)$/.exec(ref);
      const row = vals[Number(m[2]) - row0];
      return row ? row[colN(m[1]) - col0] : '';
    },
    rows: function (r1, r2, c1, c2) {      // filas r1..r2, columnas c1..c2 (letras)
      const out = [];
      for (let i = r1; i <= r2; i++) {
        const fila = vals[i - row0] || [], x = [];
        for (let c = colN(c1); c <= colN(c2); c++) x.push(fila[c - col0] === undefined ? '' : fila[c - col0]);
        out.push(x);
      }
      return out;
    }
  };
}

function leerConfig() {
  const L = bloque(hoja(HOJA_LISTAS), 'A1:N24');
  const A = bloque(hoja(HOJA_ANUAL), 'A1:N3');
  const cats = L.rows(5, 24, 'A', 'B')
    .filter(function (r) { return txt(r[0]) !== ''; })
    .map(function (r) { return { n: txt(r[0]), ocio: txt(r[1]) === 'Sí' }; });
  const col = function (c, r1, r2) {
    return L.rows(r1, r2, c, c).map(function (r) { return txt(r[0]); }).filter(function (x) { return x !== ''; });
  };
  const y = A.v('I2');
  return {
    year: typeof y === 'number' ? y : new Date().getFullYear(),
    mesActual: mesActual(typeof y === 'number' ? y : null),
    corte: txt(A.v('I3')),
    meses: MESES,
    categorias: cats,
    cuentas: col('D', 5, 14),
    tipos: col('F', 5, 6),
    metas: col('M', 5, 12),
    cuentasListas: estructuraCuentas(),
    asistente: estadoAsistente(),
    listas: {                                   // listas por posición (para el asistente): los huecos se conservan
      cats: L.rows(5, 24, 'A', 'B').map(function (r) { return { n: txt(r[0]), ocio: txt(r[1]) === 'Sí' }; }),
      cuentas: L.rows(5, 14, 'D', 'E').map(function (r) { return { n: txt(r[0]), ini: num(r[1]) }; }),
      metas: L.rows(5, 12, 'M', 'N').map(function (r) { return { n: txt(r[0]), obj: r[1] === '' ? null : num(r[1]) }; })
    }
  };
}

function leerMes(nombre) {
  const s = hojaMes(nombre);
  const B = bloque(s, 'A1:Z60');
  const v = function (a1) { return B.v(a1); };
  const kpi = {
    ingReal: num(v('A6')), ingPres: num(v('B6')), gastado: num(v('D6')),
    ahorro: num(v('A9')), disponible: num(v('B9')), libre: num(v('D9')),
    pGastado: num(v('A12')), pAhorro: num(v('B12')), pFijos: num(v('D12')),
    pEjec: num(v('A15')), pendientes: num(v('B15')), transferencias: num(v('D15'))
  };
  const cats = B.rows(CT.r0, CT.r1, 'R', 'Z')
    .filter(function (r) { return txt(r[0]) !== ''; })
    .map(function (r) {
      return { n: r[0], presFijo: num(r[1]), presVar: num(r[2]), pres: num(r[3]), real: num(r[4]), dif: num(r[5]),
        pGasto: num(r[6]), pIngreso: num(r[7]), ocio: r[8] === 'Sí' };
    });
  const fijos = B.rows(FX.r0, FX.r1, 'H', 'P')
    .map(function (r, i) {
      return { row: FX.r0 + i, c: txt(r[0]), p: num(r[1]), cat: txt(r[2]), dia: num(r[3]), estado: txt(r[4]) || 'Pendiente',
        real: r[5] === '' ? null : num(r[5]), cuenta: txt(r[8]) };
    }).filter(function (f) { return f.c !== '' || f.p > 0; });
  const ingresos = B.rows(IN.r0, IN.r1, 'A', 'F')
    .map(function (r, i) { return { row: IN.r0 + i, c: txt(r[0]), p: num(r[1]), r: r[2] === '' ? null : num(r[2]), cuenta: txt(r[5]) }; })
    .filter(function (x) { return x.c !== '' || x.p > 0 || (x.r || 0) > 0; });
  const ahorro = B.rows(SV.r0, SV.r1, 'R', 'X')
    .map(function (r, i) { return { row: SV.r0 + i, n: txt(r[0]), p: num(r[1]), r: num(r[2]), dif: num(r[3]), pc: num(r[4]), pIngreso: num(r[5]), cuenta: txt(r[6]) }; })
    .filter(function (x) { return x.n !== ''; });
  return {
    mes: nombre,
    kpi: kpi,
    cats: cats,
    sinClasificar: num(v('V25')),
    totalPres: num(v('U26')),
    totalReal: num(v('V26')),
    ingresos: ingresos,
    fijos: fijos,
    fijosTot: { total: num(v('I25')), pagado: num(v('K25')), pendiente: num(v('M25')) },
    ahorro: ahorro,
    ahorroTot: { p: num(v('S39')), r: num(v('T39')), pc: num(v('V39')) },
    ocio: v('S44') === OCIO_SOBRANTE
      ? { auto: !esMonto(s), base: num(v('R45')), sobrante: num(v('S45')), pres: num(v('R45')) + num(v('S45')), real: num(v('T45')), rest: num(v('U45')), pConsumo: num(v('V45')), pIngreso: num(v('W45')) }
      : { auto: !esMonto(s), base: num(v('R45')), sobrante: 0, pres: num(v('R45')), real: num(v('S45')), rest: num(v('T45')), pConsumo: num(v('U45')), pIngreso: num(v('V45')) },
    movs: leerMovs(s)
  };
}

function leerMovs(s) {
  const vals = s.getRange(MV.r0, 8, MV.r1 - MV.r0 + 1, 9).getValues();   // H..P
  const out = [];
  vals.forEach(function (r, i) {
    if (txt(r[0]) === '' && txt(r[1]) === '') return;
    out.push({
      row: MV.r0 + i, c: txt(r[0]), v: num(r[1]), cat: txt(r[2]), f: fechaIso(r[3]), cuenta: txt(r[4]),
      tipo: txt(r[5]) || 'Gasto', control: txt(r[6]), id: txt(r[7]), destino: txt(r[8]),
      ahorro: slotDeId(r[7])
    });
  });
  out.sort(function (a, b) { return a.f < b.f ? 1 : a.f > b.f ? -1 : b.row - a.row; });
  return out;
}

// suma de los saldos iniciales de las cuentas (hoja Listas, columna E); 0 si todavía no se activaron las cuentas
function saldoInicialTotal() {
  const L = hoja(HOJA_LISTAS);
  if (txt(L.getRange('E4').getValue()) !== 'Saldo inicial') return 0;
  return L.getRange('E5:E14').getValues().reduce(function (a, r) { return a + num(r[0]); }, 0);
}

function leerAnio() {
  const s = hoja(HOJA_ANUAL);
  const B = bloque(s, 'A1:N108');
  const v = function (a1) { return B.v(a1); };
  const saldoIni = saldoInicialTotal();
  const kpi = {
    ingPres: num(v('A8')), ingReal: num(v('C8')), gastPres: num(v('E8')), gastReal: num(v('G8')), dif: num(v('I8')),
    ahPres: num(v('A11')), ahReal: num(v('C11')), disponible: num(v('H32')) + saldoIni, pendientes: num(v('G11')), libre: num(v('H32')) - num(v('L32')) + saldoIni, saldoIni: saldoIni,
    tasaAhorro: num(v('A14')), ejec: num(v('C14')), pGastado: num(v('E14')), cumplimiento: num(v('G14')), meses: num(v('I14')),
    estado: txt(v('L8'))
  };
  const meses = B.rows(19, 30, 'A', 'M').map(function (r) {
    return { mes: r[0], ingPres: num(r[1]), ingReal: num(r[2]), gastPres: num(r[3]), gastReal: num(r[4]), ahPres: num(r[5]),
      ahReal: num(r[6]), disp: num(r[7]), pAhorro: num(r[8]), pEjec: num(r[9]), estado: txt(r[10]), pend: num(r[11]) };
  });
  const cats = B.rows(37, 57, 'A', 'G')
    .filter(function (r) { return txt(r[0]) !== ''; })
    .map(function (r) { return { n: r[0], real: num(r[1]), pct: num(r[2]), pres: num(r[3]), dif: num(r[4]), ejec: num(r[5]), estado: txt(r[6]) }; });
  const metas = B.rows(99, 106, 'A', 'G')
    .filter(function (r) { return txt(r[0]) !== ''; })
    .map(function (r) { return { n: r[0], obj: num(r[1]), acum: num(r[2]), saldo: num(r[3]), pct: num(r[4]), req: num(r[5]), proy: num(r[6]) }; });
  return {
    corte: txt(v('I3')), corteN: num(v('J3')), inicio: txt(v('I4')) || 'Enero', inicioN: num(v('J4')) || 1, year: num(v('I2')), kpi: kpi, meses: meses, cats: cats, metas: metas,
    acum: B.rows(32, 32, 'B', 'K')[0].map(num), total: B.rows(31, 31, 'B', 'K')[0].map(num)
  };
}

// ------------------------------------------------------------------ escritura: movimientos
function fechaPartes(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(iso));
  if (!m) throw new Error('Fecha inválida');
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  if (d.getMonth() !== Number(m[2]) - 1) throw new Error('Fecha inválida');
  return { y: Number(m[1]), mes: Number(m[2]) - 1, fecha: d };
}

function validarMovimiento(req, cfg, opc) {
  const valor = Number(req.valor);
  if (!isFinite(valor) || valor <= 0) throw new Error('El valor debe ser mayor que 0');
  if (valor > 1e10) throw new Error('Valor demasiado grande');
  const cat = txt(req.categoria);
  if (!cfg.categorias.some(function (c) { return c.n === cat; })) throw new Error('Categoría no válida: ' + cat);
  const tipo = txt(req.tipo) || 'Gasto';
  if (cfg.tipos.indexOf(tipo) < 0) throw new Error('Tipo no válido');
  const cuenta = txt(req.cuenta);
  if (cuenta !== '' && cfg.cuentas.indexOf(cuenta) < 0) throw new Error('Cuenta no válida');
  let destino = txt(req.destino);
  if (destino !== '' && cfg.cuentas.indexOf(destino) < 0) throw new Error('Cuenta de destino no válida');
  if (tipo === 'Transferencia' && cfg.cuentasListas && cfg.cuentas.length >= 2 && opc && opc.sinOrigen) {
    if (destino === '') throw new Error('Indica la cuenta de destino');
  } else if (tipo === 'Transferencia' && cfg.cuentasListas && cfg.cuentas.length >= 2) {
    if (cuenta === '' || destino === '') throw new Error('En una transferencia indica la cuenta de origen y la de destino');
    if (cuenta === destino) throw new Error('El origen y el destino no pueden ser la misma cuenta');
  }
  if (tipo !== 'Transferencia' || !cfg.cuentasListas) destino = '';
  const p = fechaPartes(req.fecha);
  if (p.y !== cfg.year) throw new Error('La fecha es de ' + p.y + ' y el libro es de ' + cfg.year);
  const concepto = limpiarTexto(req.concepto, 80) || cat;
  return { valor: valor, cat: cat, tipo: tipo, cuenta: cuenta, destino: destino, p: p, concepto: concepto };
}

// Un gasto «pagado con ahorro» lleva el número de la meta en su id (ah<n>-…). Cuenta como gasto del mes y se descuenta de la
// meta restando ese valor del aporte del mes, así el «Disponible ahora» no cambia (no salió de lo que ingresó ese mes).
function slotDeId(id) {
  const m = /^ah([0-7])-/.exec(txt(id));
  return m ? Number(m[1]) : null;
}
function ajustarAhorro(mesNombre, slot, delta) {                 // delta > 0 suma a la meta; delta < 0 la descuenta
  if (!delta) return;
  aportarAhorro({ mes: mesNombre, row: SV.r0 + slot, monto: delta });
}

function agregarMovimiento(req, opc) {
  const cfg = leerConfig();
  const m = validarMovimiento(req, cfg, opc);
  let id = limpiarTexto(req.id, 40);
  if (!id) throw new Error('Falta el identificador del movimiento');
  let slot = null;
  if (req.ahorro !== undefined && req.ahorro !== null && req.ahorro !== '') {
    slot = Number(req.ahorro);
    if (!(slot >= 0 && slot <= 7) || slot !== Math.floor(slot)) throw new Error('Meta de ahorro no válida');
    if (m.tipo !== 'Gasto') throw new Error('Solo un gasto se puede pagar con ahorro');
    if (txt(hoja(HOJA_LISTAS).getRange(5 + slot, 13).getValue()) === '') throw new Error('Esa meta ya no existe');
    id = ('ah' + slot + '-' + id).slice(0, 40);
  }
  const s = hojaMes(MESES[m.p.mes]);
  const bloque = s.getRange(MV.r0, 8, MV.r1 - MV.r0 + 1, 8).getValues();   // H..O
  // idempotencia: si el id ya existe en cualquier mes, no duplicar
  const existente = buscarId(id);
  if (existente) return { ok: true, duplicado: true, mes: existente.mes, row: existente.row };
  let fila = -1;
  for (let i = 0; i < bloque.length; i++) {
    if (txt(bloque[i][0]) === '' && txt(bloque[i][1]) === '') { fila = MV.r0 + i; break; }
  }
  if (fila < 0) throw new Error('La hoja de ' + MESES[m.p.mes] + ' no tiene filas libres en el registro');
  s.getRange(fila, 8, 1, 6).setValues([[m.concepto, m.valor, m.cat, m.p.fecha, m.cuenta, m.tipo]]);
  s.getRange(fila, COL.mvDestino).setValue(m.destino);
  s.getRange(fila, 15).setValue(id);
  if (slot !== null) ajustarAhorro(MESES[m.p.mes], slot, -m.valor);
  SpreadsheetApp.flush();
  return { ok: true, mes: MESES[m.p.mes], row: fila };
}

function buscarId(id) {
  for (let k = 0; k < MESES.length; k++) {
    const s = libro().getSheetByName(MESES[k]);
    if (!s) continue;
    const ids = s.getRange(MV.r0, 15, MV.r1 - MV.r0 + 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (txt(ids[i][0]) === id) return { mes: MESES[k], row: MV.r0 + i };
  }
  return null;
}

function verificarFila(s, row, esperado) {
  if (row < MV.r0 || row > MV.r1) throw new Error('Fila fuera del registro');
  const r = s.getRange(row, 8, 1, 2).getValues()[0];
  if (esperado && (txt(r[0]) !== txt(esperado.c) || Math.abs(num(r[1]) - Number(esperado.v)) > 0.5)) {
    throw new Error('Ese movimiento cambió en la hoja; actualiza la pantalla e inténtalo de nuevo');
  }
}

function editarMovimiento(req) {
  const cfg = leerConfig();
  const m = validarMovimiento(req, cfg);
  const origen = hojaMes(req.mes);
  verificarFila(origen, Number(req.row), req.esperado);
  const destinoNombre = MESES[m.p.mes];
  const ant = origen.getRange(Number(req.row), 8, 1, 8).getValues()[0];          // valor e id actuales (H..O)
  const slot = slotDeId(ant[7]), valorAnt = num(ant[1]);
  if (slot !== null && m.tipo !== 'Gasto') throw new Error('Un gasto pagado con ahorro sigue siendo un gasto');
  if (destinoNombre === req.mes) {
    origen.getRange(Number(req.row), 8, 1, 6).setValues([[m.concepto, m.valor, m.cat, m.p.fecha, m.cuenta, m.tipo]]);
    origen.getRange(Number(req.row), COL.mvDestino).setValue(m.destino);
    if (slot !== null) ajustarAhorro(req.mes, slot, valorAnt - m.valor);
    return { ok: true, mes: destinoNombre, row: Number(req.row) };
  }
  // cambió de mes: se agrega en el mes nuevo y se borra del anterior
  const celdaId = origen.getRange(Number(req.row), 15);
  const id = txt(celdaId.getValue()) || ('mv-' + Date.now());
  celdaId.clearContent();            // libera el id para que el alta en el mes nuevo no se tome por duplicado
  let nuevo;
  try {
    nuevo = agregarMovimiento({ id: slot !== null ? id.replace(/^ah[0-7]-/, '') : id, ahorro: slot, concepto: m.concepto, valor: m.valor, categoria: m.cat,
      fecha: req.fecha, cuenta: m.cuenta, destino: m.destino, tipo: m.tipo });
  } catch (err) {
    celdaId.setValue(id);            // si falla, el movimiento original queda intacto
    throw err;
  }
  origen.getRange(Number(req.row), 8, 1, 6).clearContent();
  origen.getRange(Number(req.row), COL.mvDestino).clearContent();
  if (slot !== null) ajustarAhorro(req.mes, slot, valorAnt);                    // se devuelve a la meta lo del mes de origen
  return { ok: true, mes: nuevo.mes, row: nuevo.row, movido: true };
}

function borrarMovimiento(req) {
  const s = hojaMes(req.mes);
  verificarFila(s, Number(req.row), req.esperado);
  const ant = s.getRange(Number(req.row), 8, 1, 8).getValues()[0];
  const slot = slotDeId(ant[7]);
  s.getRange(Number(req.row), 8, 1, 6).clearContent();
  s.getRange(Number(req.row), COL.mvDestino).clearContent();
  s.getRange(Number(req.row), 15).clearContent();
  if (slot !== null) ajustarAhorro(req.mes, slot, num(ant[1]));                  // lo gastado vuelve a la meta
  return { ok: true };
}

// ------------------------------------------------------------------ escritura: fijos, ingresos, ahorro
function marcarFijo(req) {
  const s = hojaMes(req.mes);
  const row = Number(req.row);
  if (row < FX.r0 || row > FX.r1) throw new Error('Fila fuera de los gastos fijos');
  if (txt(s.getRange(row, 8).getValue()) === '') throw new Error('Esa fila no tiene un gasto fijo');
  if (['Pagado', 'Pendiente'].indexOf(req.estado) < 0) throw new Error('Estado no válido');
  s.getRange(row, 12).setValue(req.estado);
  if (req.cuenta !== undefined) s.getRange(row, COL.fxCuenta).setValue(cuentaValida(req.cuenta));
  const real = req.real === null || req.real === undefined || req.real === '' ? null : Number(req.real);
  if (req.estado === 'Pagado' && real !== null) {
    if (!isFinite(real) || real < 0) throw new Error('Valor pagado no válido');
    s.getRange(row, 13).setValue(real);
  } else {
    s.getRange(row, 13).clearContent();
  }
  return { ok: true };
}

function fijarIngreso(req) {
  const s = hojaMes(req.mes);
  const row = Number(req.row);
  if (row < IN.r0 || row > IN.r1) throw new Error('Fila fuera de los ingresos');
  const real = Number(req.real);
  if (!isFinite(real) || real < 0) throw new Error('Valor no válido');
  s.getRange(row, 3).setValue(real);
  if (req.cuenta !== undefined) s.getRange(row, COL.inCuenta).setValue(cuentaValida(req.cuenta));
  return { ok: true };
}

function agregarIngreso(req) {
  const s = hojaMes(req.mes);
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) throw new Error('Falta el concepto del ingreso');
  const real = Number(req.real), pres = req.presupuesto === undefined || req.presupuesto === null ? null : Number(req.presupuesto);
  if (!isFinite(real) || real < 0) throw new Error('Valor no válido');
  const bloque = s.getRange(IN.r0, 1, IN.r1 - IN.r0 + 1, 3).getValues();
  for (let i = 0; i < bloque.length; i++) {
    if (txt(bloque[i][0]) === '' && txt(bloque[i][1]) === '' && txt(bloque[i][2]) === '') {
      const fila = IN.r0 + i;
      s.getRange(fila, 1).setValue(concepto);
      if (pres !== null && isFinite(pres)) s.getRange(fila, 2).setValue(pres);
      s.getRange(fila, 3).setValue(real);
      if (req.cuenta !== undefined) s.getRange(fila, COL.inCuenta).setValue(cuentaValida(req.cuenta));
      return { ok: true, row: fila };
    }
  }
  throw new Error('No hay filas libres en Ingresos de ' + req.mes);
}

function aportarAhorro(req) {
  const s = hojaMes(req.mes);
  const row = Number(req.row);
  if (row < SV.r0 || row > SV.r1) throw new Error('Fila fuera de ahorro');
  const meta = txt(hoja(HOJA_LISTAS).getRange(5 + row - SV.r0, 13).getValue());     // el nombre sale de Listas (columna M)
  if (meta === '') throw new Error('Esa fila no tiene una meta');
  if (txt(s.getRange(row, 18).getValue()) === '') asegurarFormulasMetas();            // si el mes perdió la fórmula del nombre, se repone
  const monto = Number(req.monto);
  if (!isFinite(monto) || monto === 0) throw new Error('Monto no válido');
  const destino = txt(req.destino);
  if (destino !== '') {
    // el ahorro se pasa a otra cuenta propia: queda registrado como entrada a esa cuenta (el dinero sigue siendo tuyo)
    const cfg = leerConfig();
    if (!cfg.cuentasListas) throw new Error('Activa primero las cuentas (hoja Cuentas) para indicar a dónde pasa el ahorro');
    if (!(monto > 0)) throw new Error('Un aporte a otra cuenta debe ser mayor que 0');
    if (cfg.cuentas.indexOf(destino) < 0) throw new Error('Cuenta de destino no válida');
    const origen = txt(req.cuenta);
    if (origen === '') throw new Error('Indica de qué cuenta sale el dinero');
    if (origen === destino) throw new Error('La cuenta de origen y la de destino no pueden ser la misma');
    const id = limpiarTexto(req.id, 40);
    if (!id) throw new Error('Falta el identificador del aporte');
    const f = fechaPartes(req.fecha);
    if (MESES[f.mes] !== req.mes) throw new Error('La fecha debe ser de ' + req.mes);
    const otros = cfg.categorias.filter(function (c) { return c.n === 'Otros'; });
    const pedida = txt(req.categoria);
    if (pedida !== '' && !cfg.categorias.some(function (c) { return c.n === pedida; })) throw new Error('Categoría no válida: ' + pedida);
    const r = agregarMovimiento({ id: id, concepto: 'Ahorro: ' + meta + ' (desde ' + origen + ')', valor: monto,
      categoria: pedida || (otros[0] || cfg.categorias[0]).n, fecha: req.fecha, cuenta: '', destino: destino, tipo: 'Transferencia' }, { sinOrigen: true });
    if (r.duplicado) return { ok: true, duplicado: true };
  }
  const celda = s.getRange(row, 20);
  celda.setValue(num(celda.getValue()) + monto);
  if (req.cuenta !== undefined && txt(req.cuenta) !== '') s.getRange(row, COL.svCuenta).setValue(cuentaValida(req.cuenta));
  return { ok: true };
}

// ------------------------------------------------------------------ cuentas y saldos
function cuentaValida(c) {
  const v = txt(c);
  if (v === '') return '';
  const lista_ = lista(hoja(HOJA_LISTAS), 'D5:D14');
  if (lista_.indexOf(v) < 0) throw new Error('Cuenta no válida: ' + v);
  return v;
}

// ¿ya se activó «cuentas y saldos» en esta hoja?
function estructuraCuentas() {
  const ss = libro();
  if (!ss.getSheetByName('Cuentas')) return false;
  const e = ss.getSheetByName(MESES[0]);
  return !!e && txt(e.getRange('F20').getValue()) === 'Cuenta destino';
}

function leerCuentas() {
  const s = libro().getSheetByName('Cuentas');
  if (!s || !estructuraCuentas()) return null;
  const v = s.getRange('A5:I16').getValues();
  const fila = function (r) {
    return { n: txt(r[0]), ini: num(r[1]), ing: num(r[2]), gas: num(r[3]), fij: num(r[4]), aho: num(r[5]),
      rec: num(r[6]), env: num(r[7]), saldo: num(r[8]) };
  };
  return {
    lista: v.slice(0, 10).filter(function (r) { return txt(r[0]) !== ''; }).map(fila),
    sin: fila(v[10]),
    total: fila(v[11])
  };
}

function saldoInicial(req) {
  const cfg = leerConfig();
  const i = cfg.cuentas.indexOf(txt(req.cuenta));
  if (i < 0) throw new Error('Cuenta no válida');
  const valor = Number(req.valor);
  if (!isFinite(valor) || Math.abs(valor) > 1e12) throw new Error('Valor no válido');
  hoja(HOJA_LISTAS).getRange(5 + i, 5).setValue(valor);     // Listas!E5:E14
  SpreadsheetApp.flush();
  return { ok: true };
}

// ------------------------------------------------------------------ gastos fijos: definir una vez, aplicar a varios meses
function mesesObjetivo(mes, alcance) {
  const i = MESES.indexOf(mes);
  if (i < 0) throw new Error('Mes no válido');
  if (alcance === 'todos') return MESES.slice();
  if (alcance === 'siguientes') return MESES.slice(i);
  return [mes];
}

function validarFijo(req) {
  const cfg = leerConfig();
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) throw new Error('Falta el nombre del gasto fijo');
  const p = Number(req.presupuesto);
  if (!isFinite(p) || p < 0 || p > 1e10) throw new Error('Valor no válido');
  const cat = txt(req.categoria);
  if (!cfg.categorias.some(function (c) { return c.n === cat; })) throw new Error('Categoría no válida: ' + cat);
  const dia = req.dia === null || req.dia === undefined || req.dia === '' ? '' : Number(req.dia);
  if (dia !== '' && (!isFinite(dia) || dia < 1 || dia > 31 || Math.floor(dia) !== dia)) throw new Error('El día debe estar entre 1 y 31');
  return { concepto: concepto, p: p, cat: cat, dia: dia, cuenta: cuentaValida(req.cuenta) };
}

function mismoNombre(a, b) { return txt(a).trim().toLowerCase() === txt(b).trim().toLowerCase(); }

function filaFijo(vals, concepto) {              // vals = G..O de las filas FX
  for (let i = 0; i < vals.length; i++) if (mismoNombre(vals[i][0], concepto)) return FX.r0 + i;
  return -1;
}

function agregarFijo(req) {
  const f = validarFijo(req);
  const hechos = [], saltados = [];
  mesesObjetivo(req.mes, req.alcance).forEach(function (mes) {
    const s = hojaMes(mes);
    const vals = s.getRange(FX.r0, 8, FX.r1 - FX.r0 + 1, 9).getValues();
    if (filaFijo(vals, f.concepto) > 0) { saltados.push(mes); return; }           // ya existe en ese mes
    let fila = -1;
    for (let i = 0; i < vals.length; i++) if (txt(vals[i][0]) === '' && txt(vals[i][1]) === '') { fila = FX.r0 + i; break; }
    if (fila < 0) { saltados.push(mes); return; }
    s.getRange(fila, 8, 1, 5).setValues([[f.concepto, f.p, f.cat, f.dia, 'Pendiente']]);
    s.getRange(fila, 13).clearContent();
    s.getRange(fila, COL.fxCuenta).setValue(f.cuenta);
    hechos.push(mes);
  });
  if (!hechos.length && !req.suave) throw new Error('No se agregó: ya existe ese gasto fijo o no hay filas libres');
  return { ok: true, meses: hechos.length, saltados: saltados.length };
}

function editarFijo(req) {
  const f = validarFijo(req);
  const origen = hojaMes(req.mes), row = Number(req.row);
  if (row < FX.r0 || row > FX.r1) throw new Error('Fila fuera de los gastos fijos');
  const nombreAnterior = txt(origen.getRange(row, 8).getValue());
  if (nombreAnterior === '') throw new Error('Esa fila no tiene un gasto fijo');
  let n = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(function (mes) {
    const s = hojaMes(mes);
    const fila = mes === req.mes ? row : filaFijo(s.getRange(FX.r0, 8, FX.r1 - FX.r0 + 1, 1).getValues(), nombreAnterior);
    if (fila < 0) return;
    s.getRange(fila, 8, 1, 4).setValues([[f.concepto, f.p, f.cat, f.dia]]);
    s.getRange(fila, COL.fxCuenta).setValue(f.cuenta);
    n++;
  });
  return { ok: true, meses: n };
}

function borrarFijo(req) {
  const origen = hojaMes(req.mes), row = Number(req.row);
  if (row < FX.r0 || row > FX.r1) throw new Error('Fila fuera de los gastos fijos');
  const nombre = txt(origen.getRange(row, 8).getValue());
  if (nombre === '') throw new Error('Esa fila no tiene un gasto fijo');
  let n = 0, pagados = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(function (mes) {
    const s = hojaMes(mes);
    const fila = mes === req.mes ? row : filaFijo(s.getRange(FX.r0, 8, FX.r1 - FX.r0 + 1, 1).getValues(), nombre);
    if (fila < 0) return;
    if (txt(s.getRange(fila, 12).getValue()) === 'Pagado') { pagados++; return; }   // un pago registrado no se borra
    s.getRange(fila, 8, 1, 6).clearContent();
    s.getRange(fila, COL.fxCuenta).clearContent();
    n++;
  });
  if (!n && pagados) throw new Error('Ese gasto ya está pagado: márcalo como pendiente antes de quitarlo');
  return { ok: true, meses: n, conservados: pagados };
}

function copiarFijos(req) {
  const origen = hojaMes(req.desde);
  const src = origen.getRange(FX.r0, 8, FX.r1 - FX.r0 + 1, 9).getValues();
  const fijos = src.filter(function (r) { return txt(r[0]) !== ''; });
  if (!fijos.length) throw new Error('En ' + req.desde + ' no hay gastos fijos para copiar');
  const i0 = MESES.indexOf(req.desde);
  const destinos = req.alcance === 'siguiente' ? MESES.slice(i0 + 1, i0 + 2)
    : MESES.filter(function (m) { return m !== req.desde; });
  const hechos = [], conDatos = [];
  destinos.forEach(function (mes) {
    const s = hojaMes(mes);
    const actual = s.getRange(FX.r0, 8, FX.r1 - FX.r0 + 1, 2).getValues();
    if (actual.some(function (r) { return txt(r[0]) !== '' || txt(r[1]) !== ''; })) { conDatos.push(mes); return; }   // no se pisa lo que ya hay
    const filas = fijos.map(function (r) { return [r[0], r[1], r[2], r[3], 'Pendiente']; });
    s.getRange(FX.r0, 8, filas.length, 5).setValues(filas);
    s.getRange(FX.r0, COL.fxCuenta, fijos.length, 1).setValues(fijos.map(function (r) { return [r[8]]; }));
    hechos.push(mes);
  });
  return { ok: true, meses: hechos.length, conDatos: conDatos };
}

// ------------------------------------------------------------------ instalación de «cuentas y saldos» en una hoja que ya existe
// Se ejecuta desde el editor (elige instalarCuentas → Ejecutar). Si la hoja es grande avanza por partes: si dice que falta,
// vuelve a ejecutarla. Se puede repetir sin problema.
function copiarEstilo(origen, destino, formato) {
  destino.setBackground(origen.getBackground());
  destino.setFontFamily(origen.getFontFamily());
  destino.setFontSize(origen.getFontSize());
  destino.setFontWeight(origen.getFontWeight());
  destino.setFontColor(origen.getFontColor());
  destino.setHorizontalAlignment(origen.getHorizontalAlignment());
  destino.setVerticalAlignment('middle');
  destino.setBorder(true, true, true, true, true, true, '#bfbfbf', SpreadsheetApp.BorderStyle.SOLID);
  if (formato) destino.setNumberFormat(formato);
}

// Pares [rango destino, celda de referencia para el estilo] de la hoja mensual (arriba de cada fila se usa la misma referencia)
function instalarEnMes(s, regla) {
  const E = function (a1) { return s.getRange(a1); };
  const estiloFilas = function (col, r0, r1, refCol) {            // un solo copiado de formato por bloque (rápido)
    E(refCol + r0 + ':' + refCol + r1).copyTo(E(col + r0 + ':' + col + r1), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    E(col + r0 + ':' + col + r1).setNumberFormat('@');            // columnas de cuenta: texto
  };
  s.setColumnWidth(6, 120); s.setColumnWidth(15, 120); s.setColumnWidth(22, 110);
  // Ingresos → F
  copiarEstilo(E('E18'), E('F18')); copiarEstilo(E('E19'), E('F19'));
  copiarEstilo(E('E20'), E('F20'));
  estiloFilas('F', IN.r0, IN.r1, 'A');
  copiarEstilo(E('E31'), E('F31'));
  // Gastos fijos → O
  copiarEstilo(E('N2'), E('O2')); copiarEstilo(E('N3'), E('O3'));
  copiarEstilo(E('N4'), E('O4')); E('O4').setValue('Cuenta de pago').setWrap(true);
  estiloFilas('O', FX.r0, FX.r1, 'G');
  copiarEstilo(E('N25'), E('O25'));
  // Registro de movimientos → O
  copiarEstilo(E('N28'), E('O28')); copiarEstilo(E('N29'), E('O29'));
  copiarEstilo(E('M30'), E('O30')); E('O30').setValue('Cuenta destino (transf.)').setWrap(true);
  copiarEstilo(E('N31'), E('O31'));
  estiloFilas('O', MV.r0, MV.r1, 'G');
  // Ahorro / inversión → V
  copiarEstilo(E('U28'), E('V28')); copiarEstilo(E('U29'), E('V29'));
  copiarEstilo(E('U30'), E('V30')); E('V30').setValue('Cuenta de origen').setWrap(true);
  estiloFilas('V', SV.r0, SV.r1, 'Q');
  copiarEstilo(E('U39'), E('V39'));
  [E('F' + IN.r0 + ':F' + IN.r1), E('O' + FX.r0 + ':O' + FX.r1), E('O' + MV.r0 + ':O' + MV.r1), E('V' + SV.r0 + ':V' + SV.r1)]
    .forEach(function (r) { r.setDataValidation(regla); });
  E('F20').setValue('Cuenta destino').setWrap(true);      // marca que esta hoja ya quedó lista (va al final a propósito)
}

function mesInstalado(s) { return txt(s.getRange('F20').getValue()) === 'Cuenta destino'; }

function instalarCuentas() {
  const ss = libro();
  const lst = hoja(HOJA_LISTAS);
  // 1. Listas: columna «Saldo inicial» junto a cada cuenta
  lst.setColumnWidth(5, 120);
  copiarEstilo(lst.getRange('D4'), lst.getRange('E4'));
  lst.getRange('E4').setValue('Saldo inicial');
  for (let r = 5; r <= 14; r++) copiarEstilo(lst.getRange('D' + r), lst.getRange('E' + r), '"$"#,##0');
  // 2. columnas de cuenta en cada mes y en la hoja Plantilla
  const regla = SpreadsheetApp.newDataValidation().requireValueInRange(lst.getRange('D5:D14'), true)
    .setAllowInvalid(false).setHelpText('Elige una cuenta de la lista (se administra en la hoja Listas).').build();
  const t0 = Date.now(), LIMITE = 4 * 60 * 1000;        // Apps Script corta a los 6 min: se avanza por partes
  const nombres = MESES.concat(['Plantilla']);
  for (let i = 0; i < nombres.length; i++) {
    const s = ss.getSheetByName(nombres[i]);
    if (!s || (mesInstalado(s) && mesSeparado(s))) continue;
    if (Date.now() - t0 > LIMITE) {
      Logger.log('Falta terminar: vuelve a ejecutar instalarCuentas.');
      ss.toast('Avanzó bastante. Falta un poco: ejecuta instalarCuentas otra vez.', 'Finanzas', 10);
      return 'continuar';
    }
    if (!mesInstalado(s)) instalarEnMes(s, regla);
    separarHoja(s);
    Logger.log('Listo: ' + nombres[i]);
  }
  // 3. hoja Cuentas
  crearHojaCuentas(ss);
  SpreadsheetApp.flush();
  Logger.log('Listo: ya puedes usar cuentas y saldos.');
  ss.toast('Listo: cuentas y saldos activados. Escribe el saldo inicial en Listas (columna E).', 'Finanzas', 10);
  return 'ok';
}

function sumaMeses(fn) { return MESES.map(function (m) { return fn("'" + m + "'"); }).join('+'); }

function crearHojaCuentas(ss) {
  if (ss.getSheetByName('Cuentas')) return false;
  const s = ss.insertSheet('Cuentas', 1);
  s.setHiddenGridlines(true);
  s.setTabColor('#26A69A');
  [26, 16, 16, 16, 16, 16, 16, 16, 18].forEach(function (w, i) { s.setColumnWidth(i + 1, w * 7 + 10); });
  const F = [];
  const heads = ['Cuenta', 'Saldo inicial', 'Ingresos', 'Gastos', 'Fijos pagados', 'Aportes a metas', 'Transf. recibidas', 'Transf. enviadas', 'Saldo actual'];
  const base = function (rng, bg, bold, size, fmt) {
    rng.setBackground(bg).setFontFamily('Arial').setFontSize(size || 10).setFontWeight(bold ? 'bold' : 'normal')
      .setVerticalAlignment('middle').setBorder(true, true, true, true, true, true, '#bfbfbf', SpreadsheetApp.BorderStyle.SOLID);
    if (fmt) rng.setNumberFormat(fmt);
  };
  const $ = '"$"#,##0';
  s.getRange('A1:I2').merge().setValue('Cuentas y saldos').setHorizontalAlignment('center');
  base(s.getRange('A1:I2'), '#26A69A', true, 16);
  s.getRange('A3:I3').merge().setValue('Saldo actual = saldo inicial + ingresos − gastos − fijos pagados − aportes a metas + transferencias recibidas − transferencias enviadas. El saldo inicial se escribe en la hoja Listas (junto a cada cuenta).')
    .setFontStyle('italic').setFontSize(9).setWrap(true).setFontFamily('Arial');
  s.setRowHeight(3, 30);
  s.getRange('A4:I4').setValues([heads]);
  base(s.getRange('A4:I4'), '#DDF2F0', true, 10);
  s.getRange('A4:I4').setHorizontalAlignment('center').setWrap(true);
  s.setRowHeight(4, 32);
  for (let r = 5; r <= 14; r++) {
    const g = function (fn) { return '=IF($A' + r + '="","",' + sumaMeses(fn) + ')'; };
    F.push([
      '=IF(Listas!$D' + r + '="","",Listas!$D' + r + ')',
      '=IF($A' + r + '="","",N(Listas!$E' + r + '))',
      g(function (m) { return 'SUMIFS(' + m + '!$C$21:$C$30,' + m + '!$F$21:$F$30,$A' + r + ')'; }),
      g(function (m) { return 'SUMIFS(' + m + '!$I$32:$I$131,' + m + '!$L$32:$L$131,$A' + r + ',' + m + '!$M$32:$M$131,"<>Transferencia")'; }),
      g(function (m) { return 'SUMPRODUCT((' + m + '!$P$5:$P$24=$A' + r + ')*(' + m + '!$L$5:$L$24="Pagado")*((' + m + '!$M$5:$M$24="")*' + m + '!$I$5:$I$24+(' + m + '!$M$5:$M$24<>"")*' + m + '!$M$5:$M$24))'; }),
      g(function (m) { return 'SUMIFS(' + m + '!$T$31:$T$38,' + m + '!$X$31:$X$38,$A' + r + ')'; }),
      g(function (m) { return 'SUMIFS(' + m + '!$I$32:$I$131,' + m + '!$P$32:$P$131,$A' + r + ',' + m + '!$M$32:$M$131,"Transferencia")'; }),
      g(function (m) { return 'SUMIFS(' + m + '!$I$32:$I$131,' + m + '!$L$32:$L$131,$A' + r + ',' + m + '!$M$32:$M$131,"Transferencia")'; }),
      '=IF($A' + r + '="","",$B' + r + '+$C' + r + '-$D' + r + '-$E' + r + '-$F' + r + '+$G' + r + '-$H' + r + ')'
    ]);
  }
  s.getRange('A5:I14').setFormulas(F);
  base(s.getRange('A5:I14'), '#FFFFFF', false, 10, $);
  s.getRange('A5:A14').setFontWeight('bold').setNumberFormat('General');
  s.getRange('B5:H14').setBackground('#F2F2F2');
  s.getRange('I5:I14').setFontWeight('bold');
  for (let r = 5; r <= 14; r += 2) { s.getRange('A' + r).setBackground('#DDF2F0'); s.getRange('I' + r).setBackground('#DDF2F0'); }
  const tot = function (cell) { return MESES.map(function (m) { return "'" + m + "'!" + cell; }).join('+'); };
  s.getRange('A15:I15').setFormulas([[
    'Sin cuenta asignada', 0,
    '=ROUND(' + tot('$C$31') + '-SUM(C5:C14),2)', '=ROUND(' + tot('$I$31') + '-SUM(D5:D14),2)',
    '=ROUND(' + tot('$K$25') + '-SUM(E5:E14),2)', 0,
    0, 0, '=B15+C15-D15-E15-F15+G15-H15']]);
  base(s.getRange('A15:I15'), '#D9D9D9', false, 10, $);
  s.getRange('A15').setFontStyle('italic').setNumberFormat('General');
  const T = ['Total'];
  'BCDEFGHI'.split('').forEach(function (c) { T.push('=SUM(' + c + '5:' + c + '15)'); });
  s.getRange('A16:I16').setFormulas([T]);
  base(s.getRange('A16:I16'), '#26A69A', true, 12, $);
  s.getRange('A16').setNumberFormat('General');
  s.getRange('A17:I17').merge().setValue('Las transferencias entre cuentas propias suben una cuenta y bajan la otra: el total no cambia. Lo que queda en «Sin cuenta asignada» son movimientos a los que no se les indicó cuenta. El ahorro que se queda en su misma cuenta no mueve el saldo (solo se descuenta del disponible).')
    .setFontStyle('italic').setFontSize(8).setWrap(true).setFontFamily('Arial');
  s.setRowHeight(17, 26);
  s.setFrozenRows(4);
  const neg = SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(0).setBackground('#FFC7CE').setFontColor('#9C0006')
    .setRanges([s.getRange('I5:I16')]).build();
  s.setConditionalFormatRules([neg]);
  return true;
}

// ------------------------------------------------------------------ asistente de primera vez
function props() { return PropertiesService.getScriptProperties(); }

// 'pendiente' solo si la hoja está completamente vacía (hoja nueva); si ya tiene datos se considera 'hecho'
function estadoAsistente() {
  try {
    let e = props().getProperty('asistente');
    if (!e) {
      e = hojaVacia() ? 'pendiente' : 'hecho';
      props().setProperty('asistente', e);
    }
    return e;
  } catch (err) { return 'hecho'; }
}

function hojaVacia() {
  for (let k = 0; k < MESES.length; k++) {
    const s = libro().getSheetByName(MESES[k]);
    if (!s) continue;
    const v = s.getRange(1, 1, MV.r1, 8).getValues();          // A..H
    for (let r = IN.r0; r <= IN.r1; r++) if (txt(v[r - 1][0]) !== '') return false;
    for (let r = FX.r0; r <= FX.r1; r++) if (txt(v[r - 1][7]) !== '') return false;
    for (let r = MV.r0; r <= MV.r1; r++) if (txt(v[r - 1][7]) !== '') return false;
  }
  return true;
}

function marcarAsistente(req) {
  if (['hecho', 'omitido', 'pendiente'].indexOf(req.estado) < 0) throw new Error('Estado no válido');
  props().setProperty('asistente', req.estado);
  return { ok: true };
}

// qué categorías, cuentas y metas ya se usan en algún mes (para no dejar movimientos huérfanos)
function usos() {
  const out = { cats: {}, cuentas: {}, metas: {} };
  MESES.forEach(function (m) {
    const s = libro().getSheetByName(m);
    if (!s) return;
    const v = s.getRange(1, 1, MV.r1, 24).getValues();          // A..X
    const c = function (r, col) { return txt(v[r - 1][col - 1]); };
    for (let r = FX.r0; r <= FX.r1; r++) {
      if (c(r, 10)) out.cats[c(r, 10)] = true;
      if (c(r, 16)) out.cuentas[c(r, 16)] = true;
    }
    for (let r = MV.r0; r <= MV.r1; r++) {
      if (c(r, 10)) out.cats[c(r, 10)] = true;
      if (c(r, 12)) out.cuentas[c(r, 12)] = true;
      if (c(r, 16)) out.cuentas[c(r, 16)] = true;
    }
    for (let r = IN.r0; r <= IN.r1; r++) if (c(r, 6)) out.cuentas[c(r, 6)] = true;
    for (let r = SV.r0; r <= SV.r1; r++) {
      if (c(r, 24)) out.cuentas[c(r, 24)] = true;
      if (num(v[r - 1][18]) !== 0 || num(v[r - 1][19]) !== 0) out.metas[r - SV.r0] = true;      // S y T
    }
  });
  return out;
}

function normalizarLista(arr, largo, etiqueta, conExtra) {
  if (!Array.isArray(arr) || arr.length > largo) throw new Error('Lista de ' + etiqueta + ' no válida');
  const out = [], vistos = {};
  for (let i = 0; i < largo; i++) {
    const it = arr[i] || {};
    const n = limpiarTexto(it.n, 40);
    if (n) {
      if (vistos[n.toLowerCase()]) throw new Error('«' + n + '» está repetida en ' + etiqueta);
      vistos[n.toLowerCase()] = true;
    }
    out.push({ n: n, extra: conExtra(it, n) });
  }
  return out;
}

// Guarda las listas de la hoja «Listas» por posición. No deja quitar ni renombrar lo que ya tiene movimientos.
function guardarListas(req) {
  const L = hoja(HOJA_LISTAS);
  const viejo = bloque(L, 'A1:N24');
  const cats = normalizarLista(req.categorias, 20, 'categorías', function (it, n) { return n && it.ocio ? 'Sí' : n ? 'No' : ''; });
  const cuentas = normalizarLista(req.cuentas, 10, 'cuentas', function (it, n) {
    const v = it.ini === null || it.ini === undefined || it.ini === '' ? '' : Number(it.ini);
    if (v !== '' && (!isFinite(v) || Math.abs(v) > 1e12)) throw new Error('Saldo inicial no válido');
    return n ? v : '';
  });
  const metas = normalizarLista(req.metas, 8, 'metas', function (it, n) {
    const v = it.obj === null || it.obj === undefined || it.obj === '' ? '' : Number(it.obj);
    if (v !== '' && (!isFinite(v) || v < 0 || v > 1e12)) throw new Error('Objetivo no válido');
    return n ? v : '';
  });
  if (!cats.some(function (c) { return c.n; })) throw new Error('Debe haber al menos una categoría');
  const u = usos(), bloqueados = [];
  cats.forEach(function (c, i) {
    const antes = txt(viejo.v('A' + (5 + i)));
    if (antes && antes !== c.n && u.cats[antes]) bloqueados.push('la categoría «' + antes + '»');
  });
  cuentas.forEach(function (c, i) {
    const antes = txt(viejo.v('D' + (5 + i)));
    if (antes && antes !== c.n && u.cuentas[antes]) bloqueados.push('la cuenta «' + antes + '»');
  });
  metas.forEach(function (c, i) {
    const antes = txt(viejo.v('M' + (5 + i)));
    if (antes && !c.n && u.metas[i]) bloqueados.push('la meta «' + antes + '»');
  });
  if (bloqueados.length) throw new Error('Ya tiene movimientos y no se puede quitar ni renombrar: ' + bloqueados.join(', ') + '.');
  L.getRange(5, 1, 20, 2).setValues(cats.map(function (c) { return [c.n, c.extra]; }));
  L.getRange(5, 4, 10, 1).setValues(cuentas.map(function (c) { return [c.n]; }));
  if (estructuraCuentas()) L.getRange(5, 5, 10, 1).setValues(cuentas.map(function (c) { return [c.extra]; }));
  L.getRange(5, 13, 8, 2).setValues(metas.map(function (c) { return [c.n, c.extra]; }));
  SpreadsheetApp.flush();
  return { ok: true };
}

// Ingreso recurrente (sueldo, arriendo recibido…) en varios meses, como «esperado»; el real se marca al recibirlo
function planIngreso(req) {
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) throw new Error('Falta el nombre del ingreso');
  const p = Number(req.presupuesto);
  if (!isFinite(p) || p < 0 || p > 1e12) throw new Error('Valor no válido');
  const cuenta = req.cuenta === undefined ? undefined : cuentaValida(req.cuenta);
  let n = 0;
  mesesObjetivo(req.mes || MESES[0], req.alcance || 'todos').forEach(function (mes) {
    const s = hojaMes(mes);
    const v = s.getRange(IN.r0, 1, IN.r1 - IN.r0 + 1, 3).getValues();
    let fila = -1;
    for (let i = 0; i < v.length; i++) if (mismoNombre(v[i][0], concepto)) return;          // ya existe
    for (let i = 0; i < v.length; i++) if (txt(v[i][0]) === '' && txt(v[i][1]) === '' && txt(v[i][2]) === '') { fila = IN.r0 + i; break; }
    if (fila < 0) return;
    s.getRange(fila, 1, 1, 2).setValues([[concepto, p]]);
    if (cuenta) s.getRange(fila, COL.inCuenta).setValue(cuenta);
    n++;
  });
  return { ok: true, meses: n };
}

// Ingreso mensual: cambiar nombre, valor esperado o cuenta en varios meses; o quitarlo. El valor ya recibido (Real) no se toca.
function filaIngreso(vals, concepto) {            // vals = A..C de las filas IN
  for (let i = 0; i < vals.length; i++) if (txt(vals[i][0]).trim() !== '' && mismoNombre(vals[i][0], concepto)) return IN.r0 + i;
  return -1;
}

function editarIngresoPlan(req) {
  const concepto = limpiarTexto(req.concepto, 60);
  if (!concepto) throw new Error('Falta el nombre del ingreso');
  const p = Number(req.presupuesto);
  if (!isFinite(p) || p < 0 || p > 1e12) throw new Error('Valor no válido');
  const cuenta = req.cuenta === undefined ? undefined : cuentaValida(req.cuenta);
  const origen = hojaMes(req.mes), row = Number(req.row);
  if (row < IN.r0 || row > IN.r1) throw new Error('Fila fuera de los ingresos');
  const anterior = txt(origen.getRange(row, 1).getValue());
  if (anterior === '') throw new Error('Esa fila no tiene un ingreso');
  let n = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(function (mes) {
    const s = hojaMes(mes);
    const fila = mes === req.mes ? row : filaIngreso(s.getRange(IN.r0, 1, IN.r1 - IN.r0 + 1, 3).getValues(), anterior);
    if (fila < 0) return;
    s.getRange(fila, 1, 1, 2).setValues([[concepto, p]]);
    if (cuenta !== undefined) s.getRange(fila, COL.inCuenta).setValue(cuenta);
    n++;
  });
  return { ok: true, meses: n };
}

function borrarIngresoPlan(req) {
  const origen = hojaMes(req.mes), row = Number(req.row);
  if (row < IN.r0 || row > IN.r1) throw new Error('Fila fuera de los ingresos');
  const nombre = txt(origen.getRange(row, 1).getValue());
  if (nombre === '') throw new Error('Esa fila no tiene un ingreso');
  let n = 0, recibidos = 0;
  mesesObjetivo(req.mes, req.alcance).forEach(function (mes) {
    const s = hojaMes(mes);
    const fila = mes === req.mes ? row : filaIngreso(s.getRange(IN.r0, 1, IN.r1 - IN.r0 + 1, 3).getValues(), nombre);
    if (fila < 0) return;
    if (num(s.getRange(fila, 3).getValue()) > 0) { recibidos++; return; }       // un ingreso ya recibido no se borra
    s.getRange(fila, 1, 1, 3).clearContent();
    s.getRange(fila, COL.inCuenta).clearContent();
    n++;
  });
  if (!n && recibidos) throw new Error('Ese ingreso ya tiene un valor recibido: pon el valor en 0 antes de quitarlo');
  return { ok: true, meses: n, conservados: recibidos };
}

// Meta nueva de ahorro o inversión (hoja Listas, columnas M y N). Se puede dar un aporte mensual planeado para varios meses.
function agregarMeta(req) {
  const nombre = limpiarTexto(req.nombre, 60);
  if (!nombre) throw new Error('Falta el nombre de la meta');
  const obj = req.objetivo === null || req.objetivo === undefined || req.objetivo === '' ? '' : Number(req.objetivo);
  if (obj !== '' && (!isFinite(obj) || obj < 0 || obj > 1e12)) throw new Error('Objetivo no válido');
  const mensual = req.mensual === null || req.mensual === undefined || req.mensual === '' ? 0 : Number(req.mensual);
  if (!isFinite(mensual) || mensual < 0 || mensual > 1e12) throw new Error('Aporte mensual no válido');
  const L = hoja(HOJA_LISTAS);
  const nombres = L.getRange('M5:M12').getValues().map(function (r) { return txt(r[0]); });
  if (nombres.some(function (n) { return mismoNombre(n, nombre); })) throw new Error('Ya existe una meta con ese nombre');
  const libre = nombres.indexOf('');
  if (libre < 0) throw new Error('Ya tienes 8 metas, que es el máximo. Quita una desde el asistente de configuración.');
  L.getRange(5 + libre, 13, 1, 2).setValues([[nombre, obj]]);
  asegurarFormulasMetas();                  // por si alguna hoja perdió la fórmula del nombre
  let meses = 0;
  if (mensual > 0) meses = planPresupuesto({ tipo: 'meta', nombre: nombre, valor: mensual, mes: req.mes || MESES[0], alcance: req.alcance || 'siguientes' }).meses;
  SpreadsheetApp.flush();
  return { ok: true, meses: meses };
}

// En cada hoja mensual el nombre de la meta (col. R) y sus cálculos (U, V, W) son fórmulas que leen la hoja Listas.
// Si alguien las pisó con un texto, aquí se vuelven a poner. No toca lo que tú escribes (presupuestado, real, cuenta).
function asegurarFormulasMetas() {
  const ss = libro();
  const nombre = [], calc = [];
  for (let i = 0; i < 8; i++) {
    const r = SV.r0 + i;
    nombre.push(['=IF(Listas!$M' + (5 + i) + '="","",Listas!$M' + (5 + i) + ')']);
    calc.push(['=IF($R' + r + '="","",N($T' + r + ')-N($S' + r + '))',
      '=IF($R' + r + '="","",IF(N($S' + r + ')=0,0,N($T' + r + ')/$S' + r + '))',
      '=IF($R' + r + '="","",IF($C$31=0,0,N($T' + r + ')/$C$31))']);
  }
  MESES.concat(['Plantilla']).forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (!s) return;
    s.getRange(SV.r0, 18, 8, 1).setFormulas(nombre);
    s.getRange(SV.r0, 21, 8, 3).setFormulas(calc);
  });
}

function posicionMeta(L, nombre) {
  const nombres = L.getRange('M5:M12').getValues().map(function (r) { return txt(r[0]); });
  for (let i = 0; i < nombres.length; i++) if (nombres[i] !== '' && mismoNombre(nombres[i], nombre)) return { i: i, nombres: nombres };
  throw new Error('No encuentro la meta «' + txt(nombre) + '»');
}

// Cambiar nombre, objetivo o aporte mensual planeado. El nombre cambia en todos los meses a la vez (se lee de la hoja Listas).
function editarMeta(req) {
  const L = hoja(HOJA_LISTAS);
  const pos = posicionMeta(L, req.nombre);
  const nuevo = limpiarTexto(req.nuevoNombre === undefined ? req.nombre : req.nuevoNombre, 60);
  if (!nuevo) throw new Error('Falta el nombre de la meta');
  pos.nombres.forEach(function (n, j) { if (j !== pos.i && n !== '' && mismoNombre(n, nuevo)) throw new Error('Ya existe una meta con ese nombre'); });
  const obj = req.objetivo === null || req.objetivo === undefined || req.objetivo === '' ? '' : Number(req.objetivo);
  if (obj !== '' && (!isFinite(obj) || obj < 0 || obj > 1e12)) throw new Error('Objetivo no válido');
  let meses = 0;
  if (req.mensual !== undefined && req.mensual !== null && req.mensual !== '') {
    const m = Number(req.mensual);
    if (!isFinite(m) || m < 0 || m > 1e12) throw new Error('Aporte mensual no válido');
    meses = planPresupuesto({ tipo: 'meta', nombre: req.nombre, valor: m, mes: req.mes || MESES[0], alcance: req.alcance || 'siguientes' }).meses;
  }
  const viejo = pos.nombres[pos.i];
  if (viejo !== nuevo) renombrarTraslados(viejo, nuevo);
  L.getRange(5 + pos.i, 13, 1, 2).setValues([[nuevo, obj]]);
  asegurarFormulasMetas();
  SpreadsheetApp.flush();
  return { ok: true, meses: meses };
}

// Corregir el total aportado a una meta en un mes (por ejemplo, un aporte mal puesto). No cambia movimientos ya registrados.
function corregirAhorro(req) {
  const s = hojaMes(req.mes);
  const row = Number(req.row);
  if (row < SV.r0 || row > SV.r1) throw new Error('Fila fuera de ahorro');
  if (txt(hoja(HOJA_LISTAS).getRange(5 + row - SV.r0, 13).getValue()) === '') throw new Error('Esa fila no tiene una meta');
  const real = Number(req.real);
  if (!isFinite(real) || real < 0 || real > 1e12) throw new Error('Valor no válido');
  s.getRange(row, 20).setValue(real);
  if (real === 0) s.getRange(row, COL.svCuenta).clearContent();
  return { ok: true };
}

// los traslados a otras cuentas registrados para los aportes de una meta llevan su nombre en el concepto
function renombrarTraslados(viejo, nuevo) {
  const a = 'Ahorro: ' + viejo + ' (desde ';
  MESES.forEach(function (m) {
    const s = libro().getSheetByName(m);
    if (!s) return;
    const rng = s.getRange(MV.r0, 8, MV.r1 - MV.r0 + 1, 1), v = rng.getValues();
    let cambio = false;
    for (let i = 0; i < v.length; i++) if (txt(v[i][0]).indexOf(a) === 0) { v[i][0] = 'Ahorro: ' + nuevo + ' (desde ' + txt(v[i][0]).slice(a.length); cambio = true; }
    if (cambio) rng.setValues(v);
  });
}

// Quitar una meta de todas las hojas. Si ya tiene aportes pide confirmación (forzar) y entonces los borra, junto con
// los traslados a otras cuentas que la app registró para esos aportes.
function borrarMeta(req) {
  const L = hoja(HOJA_LISTAS);
  const pos = posicionMeta(L, req.nombre);
  const nombre = pos.nombres[pos.i], fila = SV.r0 + pos.i;
  let aportes = 0, conAportes = 0;
  MESES.forEach(function (m) {
    const s = libro().getSheetByName(m);
    if (!s) return;
    const v = num(s.getRange(fila, 20).getValue());
    if (v !== 0) { aportes += v; conAportes++; }
  });
  if (conAportes && !req.forzar) return { ok: true, pendiente: true, aportes: aportes, meses: conAportes };
  const prefijo = 'Ahorro: ' + nombre + ' (desde ';
  let traslados = 0;
  MESES.concat(['Plantilla']).forEach(function (m) {
    const s = libro().getSheetByName(m);
    if (!s) return;
    [19, 20, COL.svCuenta].forEach(function (c) { s.getRange(fila, c).clearContent(); });
    if (m === 'Plantilla') return;
    const v = s.getRange(MV.r0, 8, MV.r1 - MV.r0 + 1, 9).getValues();            // H..P
    for (let i = 0; i < v.length; i++) {
      if (txt(v[i][5]) === 'Transferencia' && txt(v[i][4]) === '' && txt(v[i][0]).indexOf(prefijo) === 0) {   // concepto, …, tipo, origen vacío
        const row = MV.r0 + i;
        s.getRange(row, 8, 1, 6).clearContent();
        s.getRange(row, COL.mvDestino).clearContent();
        s.getRange(row, 15).clearContent();
        traslados++;
      }
    }
  });
  L.getRange(5 + pos.i, 13, 1, 2).clearContent();
  SpreadsheetApp.flush();
  return { ok: true, meses: conAportes, traslados: traslados };
}


// Presupuesto de Ocio: automático (suma del presupuesto de las categorías marcadas Ocio) o un monto propio.
// El sobrante de Ocio del mes anterior se suma al presupuesto del mes siguiente (y se acumula). Solo cuenta desde el «mes de inicio».
const OCIO_SOBRANTE = 'Sobrante anterior';
function sobranteOcio(s, k) {                         // k = posición del mes (0 = Enero); -1 para «Plantilla»
  const nf = s.getRange('R45').getNumberFormat(), pf = s.getRange('V45').getNumberFormat();
  s.getRange('R44').setValue('Presupuesto base');
  s.getRange('S44').setValue(OCIO_SOBRANTE);
  s.getRange('T44').setValue('Real');
  s.getRange('U44').setValue('Restante');
  s.getRange('V44').setValue('% presupuesto consumido');
  s.getRange('W44').setValue('% del ingreso');
  s.getRange('S45').setFormula(k <= 0 ? '=0' : "=IF('" + HOJA_ANUAL + "'!$J$4>" + k + ",0,MAX(0,'" + MESES[k - 1] + "'!$U$45))");
  s.getRange('T45').setFormula('=SUMIF($Z$5:$Z$24,"Sí",$V$5:$V$24)');
  s.getRange('U45').setFormula('=$R$45+$S$45-$T$45');
  s.getRange('V45').setFormula('=IF($R$45+$S$45=0,0,$T$45/($R$45+$S$45))');
  s.getRange('W45').setFormula('=IF($C$31=0,0,$T$45/$C$31)');
  s.getRange('S45:U45').setNumberFormat(nf);
  s.getRange('V45:W45').setNumberFormat(pf || '0.0%');
  s.getRange('R46').setValue('Restante = presupuesto base + sobrante del mes anterior − gasto real de las categorías marcadas «Sí» en Listas. Lo que sobre pasa al mes siguiente.');
}

const OCIO_AUTO = '=SUMIF($Z$5:$Z$24,"Sí",$U$5:$U$24)';
function esMonto(s) { return !s.getRange('R45').getFormula(); }
function presupuestoOcio(req) {
  const auto = req.monto === null || req.monto === undefined || req.monto === '';
  const monto = auto ? null : Number(req.monto);
  if (!auto && (!isFinite(monto) || monto < 0 || monto > 1e12)) throw new Error('Valor no válido');
  let n = 0;
  mesesObjetivo(req.mes || MESES[0], req.alcance || 'este').forEach(function (mes) {
    const c = hojaMes(mes).getRange('R45');
    if (auto) c.setFormula(OCIO_AUTO); else c.setValue(monto);
    n++;
  });
  return { ok: true, meses: n };
}

// Presupuesto variable de una categoría o aporte mensual planeado de una meta, en varios meses
function planPresupuesto(req) {
  const L = hoja(HOJA_LISTAS);
  const valor = Number(req.valor);
  if (!isFinite(valor) || valor < 0 || valor > 1e12) throw new Error('Valor no válido');
  let fila, col;
  if (req.tipo === 'categoria') {
    const i = L.getRange('A5:A24').getValues().map(function (r) { return txt(r[0]); }).indexOf(txt(req.nombre));
    if (i < 0) throw new Error('Categoría no válida: ' + txt(req.nombre));
    fila = CT.r0 + i; col = 20;                                       // T: presupuesto variable
  } else if (req.tipo === 'meta') {
    const i = L.getRange('M5:M12').getValues().map(function (r) { return txt(r[0]); }).indexOf(txt(req.nombre));
    if (i < 0) throw new Error('Meta no válida: ' + txt(req.nombre));
    fila = SV.r0 + i; col = 19;                                       // S: presupuestado
  } else throw new Error('Tipo no válido');
  let n = 0;
  mesesObjetivo(req.mes || MESES[0], req.alcance || 'todos').forEach(function (mes) {
    hojaMes(mes).getRange(fila, col).setValue(valor);
    n++;
  });
  return { ok: true, meses: n };
}

// ------------------------------------------------------------------ copias de seguridad en Drive
const COPIAS = { carpeta: 'Finanzas · copias de seguridad', marca: ' · copia ', conservar: 12 };

function carpetaCopias() {
  const id = props().getProperty('carpetaCopias');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* se recrea */ } }
  const it = DriveApp.getFoldersByName(COPIAS.carpeta);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(COPIAS.carpeta);
  props().setProperty('carpetaCopias', f.getId());
  return f;
}

function listaCopias(carpeta) {
  const out = [], it = carpeta.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().indexOf(COPIAS.marca) >= 0) out.push({ f: f, t: f.getDateCreated().getTime() });
  }
  return out.sort(function (a, b) { return b.t - a.t; });
}

// Hace una copia completa del libro (con su script) en una carpeta de tu Drive y conserva solo las últimas 12.
// Es también la función que ejecuta el disparador mensual.
function copiaDeSeguridad() {
  const ss = libro();
  const carpeta = carpetaCopias();
  const nombre = ss.getName() + COPIAS.marca + Utilities.formatDate(new Date(), tz(), 'yyyy-MM-dd HH:mm');
  DriveApp.getFileById(ss.getId()).makeCopy(nombre, carpeta);
  props().setProperty('ultimaCopia', new Date().toISOString());
  const todas = listaCopias(carpeta);
  todas.slice(COPIAS.conservar).forEach(function (c) { c.f.setTrashed(true); });
  return { nombre: nombre, conservadas: Math.min(todas.length, COPIAS.conservar) };
}

function copiasActivas() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'copiaDeSeguridad'; });
}

function estadoCopias() {
  try {
    const id = props().getProperty('carpetaCopias');
    let total = 0, url = '';
    if (id) {
      try { const c = DriveApp.getFolderById(id); total = listaCopias(c).length; url = c.getUrl(); } catch (e) { /* carpeta borrada */ }
    }
    return { permisos: true, activa: copiasActivas(), ultima: props().getProperty('ultimaCopia') || null, total: total,
      carpeta: url, conservar: COPIAS.conservar };
  } catch (err) {
    return { permisos: false, error: String(err && err.message ? err.message : err) };
  }
}

// Activa la copia automática: el día 1 de cada mes (de madrugada). Hace además una primera copia ya.
function activarCopias() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'copiaDeSeguridad') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('copiaDeSeguridad').timeBased().onMonthDay(1).atHour(3).create();
  copiaDeSeguridad();
  return estadoCopias();
}

function desactivarCopias() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'copiaDeSeguridad') ScriptApp.deleteTrigger(t); });
  return estadoCopias();
}

// Ejecútala UNA vez desde el editor después de pegar este código: pide los permisos nuevos (Drive y disparadores).
// ------------------------------------------------------------------ mejoras de diseño (hoja que ya existe)
// Se ejecuta desde el editor (elige mejorarDiseno → Ejecutar). Se puede repetir sin problema; no toca tus datos.
//  1. Separa con una línea blanca gruesa las columnas de cuenta (F y O) de los cuadros vecinos.
//  2. Reconstruye «Base_Movimientos» como una lista compacta (sin filas vacías) con cuenta destino.
const BASE = { r0: 5, n: 1200 };

function formulasBase() {
  const last = BASE.r0 + BASE.n - 1;
  const raw = [];          // K..U (11 columnas) por fila
  const vis = [];          // A..I (9 columnas) por fila
  let r = BASE.r0;
  MESES.forEach(function (m) {
    for (let src = MV.r0; src <= MV.r1; src++) {
      const q = "'" + m + "'!";
      const prev = r > BASE.r0 ? 'N(L' + (r - 1) + ')' : '0';
      raw.push([
        '=IF(' + q + '$I' + src + '="","","' + m + '")',
        '=' + prev + '+IF(K' + r + '="",0,1)',
        '',                                                      // M se llena abajo
        '=IF($K' + r + '="","",' + q + '$K' + src + ')',
        '=IF($K' + r + '="","",' + q + '$H' + src + ')',
        '=IF($K' + r + '="","",' + q + '$I' + src + ')',
        '=IF($K' + r + '="","",IF(' + q + '$J' + src + '="","",' + q + '$J' + src + '))',
        '=IF($K' + r + '="","",IF(' + q + '$L' + src + '="","",' + q + '$L' + src + '))',
        '=IF($K' + r + '="","",IF(' + q + '$M' + src + '="","Gasto",' + q + '$M' + src + '))',
        '=IF($K' + r + '="","",' + q + '$N' + src + ')',
        '=IF($K' + r + '="","",IF(' + q + '$P' + src + '="","",' + q + '$P' + src + '))'
      ]);
      r++;
    }
  });
  const fuente = ['K', 'N', 'O', 'P', 'Q', 'R', 'U', 'S', 'T'];      // Mes, Fecha, Concepto, Valor, Categoría, Cuenta, Destino, Tipo, Control
  for (let i = 0; i < BASE.n; i++) {
    const fila = BASE.r0 + i;
    raw[i][2] = '=IFERROR(MATCH(' + (i + 1) + ',$L$' + BASE.r0 + ':$L$' + last + ',0),"")';
    vis.push(fuente.map(function (h) {
      return '=IF($M' + fila + '="","",INDEX($' + h + '$' + BASE.r0 + ':$' + h + '$' + last + ',$M' + fila + '))';
    }));
  }
  return { vis: vis, raw: raw, last: last };
}

function reconstruirBase(ss) {
  let s = ss.getSheetByName('Base_Movimientos');
  if (!s) s = ss.insertSheet('Base_Movimientos');
  const f = formulasBase(), r0 = BASE.r0, last = f.last, AMA = '#f7cb4d', AMA_L = '#fef8e3';
  const filtro = s.getFilter(); if (filtro) filtro.remove();
  s.getRange(1, 1, Math.max(s.getMaxRows(), last), Math.max(s.getMaxColumns(), 21)).breakApart();
  s.clear();
  s.clearConditionalFormatRules();
  if (s.getMaxRows() < last) s.insertRowsAfter(s.getMaxRows(), last - s.getMaxRows());
  if (s.getMaxColumns() < 21) s.insertColumnsAfter(s.getMaxColumns(), 21 - s.getMaxColumns());
  s.setFrozenRows(0);
  s.getRange('A1:U' + last).setFontFamily('Arial').setFontSize(9).setVerticalAlignment('middle');
  [13, 13, 34, 15, 18, 18, 18, 16, 18, 12].forEach(function (w, i) { s.setColumnWidth(i + 1, w * 7 + 10); });
  s.getRange('A1:I1').merge().setValue('Base de movimientos (lista automática de todos los meses)')
    .setBackground(AMA).setFontWeight('bold').setFontSize(14).setHorizontalAlignment('center');
  s.getRange('A2').setValue('Solo lectura: junta en una sola lista lo que se anota en «Registro de movimientos» de cada mes. NO escriba aquí. ' +
    'Use las flechas de la fila 4 para filtrar por mes, categoría, cuenta o tipo.').setFontStyle('italic');
  s.getRange('A3').setValue('Movimientos:').setFontWeight('bold').setHorizontalAlignment('right');
  s.getRange('B3').setFormula('=MAX(L' + r0 + ':L' + last + ')').setFontWeight('bold').setBackground(AMA_L).setNumberFormat('0').setHorizontalAlignment('center');
  s.getRange('C3').setValue('Suma de lo visible (según filtros):').setFontWeight('bold').setHorizontalAlignment('right');
  s.getRange('D3').setFormula('=SUBTOTAL(109,D' + r0 + ':D' + last + ')').setFontWeight('bold').setBackground(AMA_L).setNumberFormat('"$"#,##0');
  s.getRange('A4:I4').setValues([['Mes', 'Fecha', 'Concepto', 'Valor', 'Categoría', 'Cuenta u origen', 'Cuenta destino', 'Tipo', 'Control']])
    .setBackground(AMA).setFontWeight('bold').setHorizontalAlignment('center');
  s.getRange('A4:I4').setBorder(true, true, true, true, true, true, '#bfbfbf', SpreadsheetApp.BorderStyle.SOLID);
  s.getRange(r0, 1, BASE.n, 9).setFormulas(f.vis);
  s.getRange(r0, 11, BASE.n, 11).setFormulas(f.raw);
  s.getRange('A' + r0 + ':B' + last).setHorizontalAlignment('center');
  s.getRange('I' + r0 + ':I' + last).setHorizontalAlignment('center');
  s.getRange('B' + r0 + ':B' + last).setNumberFormat('dd/mm/yyyy');
  s.getRange('N' + r0 + ':N' + last).setNumberFormat('dd/mm/yyyy');
  s.getRange('D' + r0 + ':D' + last).setNumberFormat('"$"#,##0');
  s.getRange('P' + r0 + ':P' + last).setNumberFormat('"$"#,##0');
  s.getRange('A' + r0 + ':I' + last).setBorder(true, true, true, true, true, true, '#d9d9d9', SpreadsheetApp.BorderStyle.SOLID);
  s.hideColumns(11, 11);
  s.setFrozenRows(4);
  s.getRange('A4:I' + last).createFilter();
  s.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($I' + r0 + '<>"",$I' + r0 + '<>"OK")')
      .setBackground('#ffc7ce').setFontColor('#9c0006').setBold(true).setRanges([s.getRange('I' + r0 + ':I' + last)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$H' + r0 + '="Transferencia"')
      .setFontColor('#01579b').setBold(true).setRanges([s.getRange('H' + r0 + ':H' + last)]).build()
  ]);
}

// ¿la hoja ya tiene las dos columnas separadoras vacías (G y Q)? (en la hoja nueva, «Concepto» del registro está en H30)
function mesSeparado(s) { return txt(s.getRange('H30').getValue()) === 'Concepto'; }

// Inserta una columna vacía después de F y otra después de O (queda G y Q). Excel/Sheets corren solos las fórmulas, formatos y validaciones.
function separarHoja(s) {
  if (mesSeparado(s)) return false;
  s.insertColumnAfter(6);                 // nueva G
  s.insertColumnAfter(16);                // la O de antes ahora es P → nueva Q
  [7, 17].forEach(function (c) {
    s.getRange(1, c, s.getMaxRows(), 1).clear();
    s.setColumnWidth(c, 22);
  });
  // quita las líneas blancas gruesas de la versión anterior, si se habían puesto
  const sinBorde = function (a1, lado) {
    const r = s.getRange(a1);
    if (lado === 'der') r.setBorder(null, null, null, false, null, null); else r.setBorder(null, false, null, null, null, null);
  };
  sinBorde('F18:F31', 'der'); sinBorde('H18:H31', 'izq'); sinBorde('P2:P46', 'der'); sinBorde('R2:R46', 'izq');
  return true;
}

function mejorarDiseno() {
  const ss = libro();
  const t0 = Date.now(), LIMITE = 4 * 60 * 1000;
  const nombres = MESES.concat(['Plantilla']);
  for (let i = 0; i < nombres.length; i++) {
    const s = ss.getSheetByName(nombres[i]);
    if (!s || mesSeparado(s)) continue;
    if (!mesInstalado(s)) throw new Error('Primero ejecuta instalarCuentas (a «' + nombres[i] + '» le faltan las columnas de cuenta).');
    if (Date.now() - t0 > LIMITE) {
      ss.toast('Avanzó bastante. Falta un poco: ejecuta mejorarDiseno otra vez.', 'Finanzas', 10);
      return 'continuar';
    }
    separarHoja(s);
    Logger.log('Listo: ' + nombres[i]);
  }
  reconstruirBase(ss);
  SpreadsheetApp.flush();
  Logger.log('Listo en ' + Math.round((Date.now() - t0) / 1000) + ' s: columnas separadoras y Base_Movimientos reconstruida.');
  ss.toast('Listo: columnas separadoras y Base_Movimientos reconstruida.', 'Finanzas', 10);
  return 'ok';
}

// ------------------------------------------------------------------ ajustes de textos y fórmulas (versión 9)
// Se ejecuta desde el editor (elige actualizarHoja → Ejecutar). No toca tus datos; se puede repetir sin problema.
//  · Cada mes: «Disponible por asignar» pasa a llamarse «Disponible ahora».
//  · Resumen anual: «Disponible acumulado» y «Disponible libre» incluyen los saldos iniciales de las cuentas.

// Resumen anual, metas: columna «Proyección a diciembre con tu plan» y etiqueta clara del aporte necesario.
function agregarProyeccionMetas(a) {
  a.getRange('F98').setValue('Aporte necesario por mes (referencia)');
  a.getRange('F98').copyTo(a.getRange('G98'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  a.getRange('G98').setValue('Proyección a diciembre con tu plan');
  a.getRange('F99:F107').copyTo(a.getRange('G99:G107'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  const fs = [];
  for (let i = 0; i < 8; i++) {
    const r = 99 + i;
    const t = MESES.map(function (m, k) {
      return "SUMIF('" + m + "'!$R$31:$R$38,$A" + r + ",'" + m + "'!$S$31:$S$38)*(" + (k + 1) + ">$J$3)";
    }).join('+');
    fs.push(['=IF($A' + r + '="","",$C' + r + '+' + t + ')']);
  }
  a.getRange('G99:G106').setFormulas(fs);
  a.getRange('G107').setFormula('=SUM(G99:G106)');
}

// Resumen anual: «Mes de inicio». Los acumulados cuentan desde ese mes hasta el mes de corte.
function aplicarInicioAnual(a) {
  const F = function (cel, f) { a.getRange(cel).setFormula(f); };
  const mref = function (m, rng) { return "'" + m + "'!" + rng; };
  if (txt(a.getRange('H4').getValue()) !== 'Mes de inicio') {
    a.getRange('H3:J3').copyTo(a.getRange('H4:J4'), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    a.getRange('H4').setValue('Mes de inicio');
    a.getRange('I4').setValue('Enero');
    a.getRange('I4').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(hoja(HOJA_LISTAS).getRange('J5:J16'), true).setAllowInvalid(false).build());
  }
  F('J4', '=IFERROR(MATCH($I$4,Listas!$J$5:$J$16,0),1)');
  a.getRange('K2').setValue('← Los acumulados van desde el mes de inicio (el mes en que empezó a usar el sistema) hasta el mes de corte. Por defecto el corte es el mes actual.');
  F('A5', '="A. Indicadores (acumulado de "&$I$4&" a "&$I$3&")"');
  for (let r = 19; r <= 30; r++) {
    F('K' + r, '=IF(AND(B' + r + '=0,C' + r + '=0,D' + r + '=0,E' + r + '=0,F' + r + '=0,G' + r + '=0),"Sin registro",IF(M' + r + '<$J$4,"Antes de iniciar",IF(M' + r + '<$J$3,"Cerrado",IF(M' + r + '=$J$3,"En curso","Futuro"))))');
  }
  F('A31', '=IF($J$4=1,"Total año (12 meses)","Total "&$I$4&" a Diciembre")');
  F('A32', '=IF($J$4=1,"Acumulado a "&$I$3,"Acumulado "&$I$4&" a "&$I$3)');
  'BCDEFGL'.split('').forEach(function (c) {
    F(c + '31', '=SUMIF($M$19:$M$30,">="&$J$4,' + c + '19:' + c + '30)');
    F(c + '32', '=SUMIFS(' + c + '19:' + c + '30,$M$19:$M$30,"<="&$J$3,$M$19:$M$30,">="&$J$4)');
  });
  F('I14', '=SUMPRODUCT(($M$19:$M$30<=$J$3)*($M$19:$M$30>=$J$4)*(($C$19:$C$30+$E$19:$E$30)>0))');
  const sinIni = function (rango, k) { return '$B$112:$M$112,"<="&$J$3,$B$112:$M$112,">="&$J$4'; };
  for (let i = 0; i < 20; i++) {
    const r = 37 + i, mx = 114 + i;
    F('B' + r, '=IF($A' + r + '="","",SUMIFS($B' + mx + ':$M' + mx + ',' + sinIni() + '))');
    const t = MESES.map(function (m, k) { return mref(m, '$U$' + (5 + i)) + '*(' + (k + 1) + '<=$J$3)*(' + (k + 1) + '>=$J$4)'; }).join('+');
    F('D' + r, '=IF($A' + r + '="","",' + t + ')');
  }
  F('B57', '=SUMIFS($B134:$M134,' + sinIni() + ')');
  F('D57', '=' + MESES.map(function (m, k) { return mref(m, '$U$25') + '*(' + (k + 1) + '<=$J$3)*(' + (k + 1) + '>=$J$4)'; }).join('+'));
  for (let i = 0; i < 8; i++) {
    const r = 99 + i;
    const sump = MESES.map(function (m, k) { return "SUMIF(" + mref(m, '$R$31:$R$38') + ",$A" + r + "," + mref(m, '$S$31:$S$38') + ")*(" + (k + 1) + ">=$J$4)"; }).join('+');
    const sumr = MESES.map(function (m, k) { return "SUMIF(" + mref(m, '$R$31:$R$38') + ",$A" + r + "," + mref(m, '$T$31:$T$38') + ")*(" + (k + 1) + "<=$J$3)*(" + (k + 1) + ">=$J$4)"; }).join('+');
    F('B' + r, '=IF($A' + r + '="","",IF(Listas!$N' + (5 + i) + '<>"",Listas!$N' + (5 + i) + ',' + sump + '))');
    F('C' + r, '=IF($A' + r + '="","",' + sumr + ')');
  }
  for (let r = 114; r <= 134; r++) F('N' + r, '=IF($A' + r + '="","",SUMIFS($B' + r + ':$M' + r + ',' + sinIni() + '))');
  a.getRange('B98').setValue('Objetivo hasta diciembre');
  hoja(HOJA_LISTAS).getRange('N4').setValue('Objetivo hasta diciembre (opcional)');
}

function cambiarInicio(req) {
  const m = txt(req.mes);
  if (MESES.indexOf(m) < 0) throw new Error('Mes no válido');
  const a = hoja(HOJA_ANUAL);
  if (txt(a.getRange('H4').getValue()) !== 'Mes de inicio') aplicarInicioAnual(a);
  a.getRange('I4').setValue(m);
  return { ok: true, inicio: m };
}

function actualizarHoja() {
  const ss = libro();
  MESES.concat(['Plantilla']).forEach(function (n) {
    const s = ss.getSheetByName(n);
    if (s && txt(s.getRange('B8').getValue()) === 'Disponible por asignar') s.getRange('B8').setValue('Disponible ahora');
  });
  const a = ss.getSheetByName(HOJA_ANUAL);
  if (a) {
    a.getRange('E10').setValue('Disponible acumulado (con saldos iniciales)');
    a.getRange('E11').setFormula('=$H$32+SUM(Listas!$E$5:$E$14)');
    a.getRange('I11').setFormula('=$H$32-$L$32+SUM(Listas!$E$5:$E$14)');
    agregarProyeccionMetas(a);
    aplicarInicioAnual(a);
  }
  MESES.concat(['Plantilla']).forEach(function (n) {                     // Ocio: automático si estaba vacío
    const s = ss.getSheetByName(n);
    if (s && !s.getRange('R45').getFormula() && txt(s.getRange('R45').getValue()) === '') s.getRange('R45').setFormula(OCIO_AUTO);
  });
  MESES.concat(['Plantilla']).forEach(function (n, i) {                  // Ocio: el sobrante pasa al mes siguiente
    const s = ss.getSheetByName(n);
    if (s) sobranteOcio(s, n === 'Plantilla' ? -1 : i);
  });
  const c = ss.getSheetByName('Cuentas');
  if (c && txt(c.getRange('A15').getValue()) === 'Sin cuenta asignada') c.getRange('F15').setValue(0);   // el ahorro que se queda en su cuenta no mueve saldos
  asegurarFormulasMetas();
  SpreadsheetApp.flush();
  Logger.log('Listo: textos y fórmulas actualizados.');
  ss.toast('Listo: hoja actualizada.', 'Finanzas', 8);
  return 'ok';
}

// Hazlo ANTES de publicar la Nueva versión, para que la app no se quede sin permiso.
function autorizarPermisos() {
  DriveApp.getRootFolder().getName();
  ScriptApp.getProjectTriggers();
  PropertiesService.getScriptProperties().getKeys();
  libro().toast('Permisos listos. Ya puedes publicar la Nueva versión.', 'Finanzas', 8);
  Logger.log('Permisos listos.');
}

// ------------------------------------------------------------------ prueba manual desde el editor
function probarConexion() {
  const cfg = leerConfig();
  const m = leerMes(mesActual());
  Logger.log('Año: %s · mes: %s · categorías: %s · gastado: %s', cfg.year, m.mes, cfg.categorias.length, m.kpi.gastado);
}
