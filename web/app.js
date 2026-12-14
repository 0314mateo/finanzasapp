/* Finanzas · app web instalable (PWA). Sin dependencias: HTML + JS puro. */
'use strict';
const APP_VERSION = '34';

// ------------------------------------------------------------------ utilidades
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n || 0)).toLocaleString('es-CO');
const short = n => money(n);   // siempre el valor completo (antes abreviaba: $5,2 M)
const pct = (n, d = 0) => ((n || 0) * 100).toFixed(d).replace('.', ',') + '%';
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const uid = () => 'mv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const pad2 = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const todayIso = () => isoOf(new Date());
// «Mi mes empieza el día…»: con 25, del 25 de diciembre al 24 de enero todo es «enero». 1 = mes del calendario.
const diaMes = () => S.config?.diaMes || 1;
function periodoDe(iso) {                                   // { y: año del libro, i: mes 0-11 } al que pertenece una fecha
  const [y, m, d] = iso.split('-').map(Number), D = diaMes();
  if (D <= 1 || d < D) return { y, i: m - 1 };
  return m === 12 ? { y: y + 1, i: 0 } : { y, i: m };
}
function fechaDeDia(yr, i, dia) {                           // fecha del calendario del «día N» del mes i de ese año
  const D = diaMes(); let y = yr, m = i + 1;
  if (D > 1 && dia >= D) { m -= 1; if (m === 0) { m = 12; y -= 1; } }
  return `${y}-${pad2(m)}-${pad2(Math.min(dia, new Date(y, m, 0).getDate()))}`;
}
function rangoMes(i, yr) {                                  // «25 dic – 24 ene», o nada si el mes es el del calendario
  const D = diaMes(); if (D <= 1) return '';
  const a = MESES[(i + 11) % 12].slice(0, 3).toLowerCase(), b = MESES[i].slice(0, 3).toLowerCase();
  return `${D} ${a} – ${D - 1} ${b}`;
}
const diasDesdeHoy = iso => Math.round((new Date(iso + 'T00:00:00') - new Date(todayIso() + 'T00:00:00')) / 864e5);
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const PALETA = ['#f46524', '#f7cb4d', '#26a69a', '#8bc34a', '#7fa6c9', '#b388d9', '#ec7fa9', '#a1887f', '#4dd0e1', '#7986cb', '#d4b483', '#9aa0a6'];

const ICONS = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  pie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h3"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r="1.2"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20zM12 10v4M12 17h.01"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18.5 2v4h-4M5.5 22v-4h4"/></svg>',
};

// ------------------------------------------------------------------ estado y almacenamiento
function aplicarTema() {
  let t = 'auto'; try { t = JSON.parse(localStorage.getItem('fin.tema')) || 'auto'; } catch { /* sin preferencia */ }
  if (t === 'auto') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t;
  const claro = t === 'claro' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = claro ? '#eceff5' : '#0e1018';
}
aplicarTema();
try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', aplicarTema); } catch { /* navegador antiguo */ }

const store = {
  get(k, d) { try { const v = localStorage.getItem('fin.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fin.' + k, JSON.stringify(v)); } catch { /* almacenamiento lleno o bloqueado */ } },
  del(k) { try { localStorage.removeItem('fin.' + k); } catch { /* nada */ } },
};

const S = {
  navMini: store.get('navmini', false),
  anio: store.get('anio', null),           // año que se está viendo (cada año es un libro aparte)
  hist: { q: '', cat: '', col: 'f', dir: -1 },
  cfg: store.get('cfg', null),            // {token, email} | {demo}
  config: null,                           // listas y año
  months: {},                             // cache por mes
  year: null,
  cuentas: null,                          // saldos por cuenta
  credito: null,                          // tarjetas, deudas y lo que me deben
  dash: null,                             // datos del dashboard (año + cuentas + crédito + mes actual)
  view: 'dashboard',                       // la app siempre abre en el Dashboard
  mes: null,                              // mes que se está viendo
  queue: store.get('queue', []),
  loading: false, offline: false, stamp: null, flushing: false,
  entry: { digits: '', cat: null, tipo: 'Gasto', cuenta: store.get('cuenta', ''), destino: '', fecha: todayIso(), concepto: '', ahorro: '' },
};
// versión anterior (Google Sheets): se recuerda la conexión solo para poder importar los datos, y se pide crear cuenta
if (S.cfg && !S.cfg.demo && !S.cfg.token) { if (S.cfg.url) store.set('viejo', { url: S.cfg.url, key: S.cfg.key }); S.cfg = null; store.del('cfg'); }
const cache = store.get('cache', null);
if (cache && S.anio && cache.config && cache.config.year !== S.anio) S.anio = cache.config.year;
const dashc = store.get('dashc', null);
if (dashc && dashc.anio === S.anio && dashc.d && !dashc.d.error) S.dashCache = dashc.d;   // el Dashboard abre al instante con lo último que se vio
if (cache) { S.config = cache.config; S.months = cache.months || {}; S.year = cache.year; S.stamp = cache.stamp; }

function persist() {
  store.set('cache', { config: S.config, months: S.months, year: S.year, stamp: S.stamp });
  store.set('queue', S.queue);
}

// ------------------------------------------------------------------ API (servidor propio o modo demo)
const errorTexto = e => ({
  unauthorized: 'Tu sesión venció. Entra de nuevo.',
  demasiados_intentos: 'Demasiados intentos. Espera unos 15 minutos y vuelve a probar.',
}[e] || (e || 'Error desconocido'));

class ApiError extends Error { constructor(m, network) { super(m); this.network = !!network; } }

const SIN_ANIO = new Set(['years', 'newYear', 'delYear', 'import', 'ping']);
async function api(action, data = {}, ms = 30000, extra = {}) {
  if (S.cfg?.demo) return demoApi(action, data);
  if (!S.cfg?.token) throw new ApiError('Inicia sesión para continuar.', false);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  let r;
  try {
    r = await fetch('/api', {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.cfg.token, ...extra },
      body: JSON.stringify(data.year === undefined && S.anio && !SIN_ANIO.has(action) ? { action, ...data, year: S.anio } : { action, ...data }),
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new ApiError('El servidor tardó demasiado en responder. Inténtalo de nuevo.', true);
    if (navigator.onLine === false) throw new ApiError('Sin internet', true);
    throw new ApiError('No se pudo conectar con el servidor. Revisa tu conexión.', true);
  } finally { clearTimeout(t); }
  if (r.status === 401) { ctSesionVencida(); throw new ApiError(errorTexto('unauthorized'), false); }
  let j;
  try { j = await r.json(); } catch { throw new ApiError('El servidor no respondió como se esperaba. Inténtalo de nuevo en un momento.', r.status >= 500); }
  if (!j.ok) throw new ApiError(errorTexto(j.error), false);
  return j;
}

// ------------------------------------------------------------------ carga de datos
const nowMes = () => S.config?.mesActual || MESES[new Date().getMonth()];

// la primera carga a veces tarda (servidor dormido o señal débil): se vuelve a intentar sola antes de rendirse
async function apiReintento(action, data, intentos = 3) {
  for (let k = 1; ; k++) {
    try { return await api(action, data, 15000); }
    catch (e) { if (!e.network || k >= intentos) throw e; await new Promise(r => setTimeout(r, 1200 * k)); }
  }
}
async function loadAll(force = false) {
  if (!S.cfg) return;
  S.loading = true; render();
  try {
    const mes = S.mes || (S.config ? nowMes() : null);       // sin datos previos (año recién elegido) el servidor decide el mes
    let r;
    try { r = await apiReintento('bootstrap', mes ? { mes } : {}); }
    catch (e) { if (S.anio && /no existe/.test(e.message)) { S.anio = null; store.del('anio'); S.months = {}; S.year = null; S.mes = null; r = await api('bootstrap', {}); } else throw e; }
    S.config = r.config; S.months[r.month.mes] = r.month; S.mes = S.mes || r.month.mes;
    S.anio = r.config.year; store.set('anio', S.anio);
    S.stamp = Date.now(); S.offline = false; S.loadErr = false;
    if (!S.entry.cuenta && S.config.cuentas.length) S.entry.cuenta = '';
    persist();
  } catch (e) {
    S.offline = !!e.network; S.loadErr = true;
    toast(e.message, true);
  }
  S.loading = false; render();
  maybeWizard();
  flushQueue();
}

async function loadMonth(mes) {
  S.mes = mes; render();
  try { const r = await api('month', { mes }); S.months[mes] = r.month; S.offline = false; persist(); S.cuentas = null; }
  catch (e) { S.offline = !!e.network; if (!S.months[mes]) toast(e.message, true); }
  render();
  if (S.view === 'cuentas') loadCuentas();
}

async function loadYear() {
  try { const r = await api('year'); S.year = r.year; S.offline = false; persist(); }
  catch (e) { S.offline = !!e.network; if (!S.year) toast(e.message, true); }
  if (S.view === 'anio') render();
}

async function loadCuentas() {
  if (!S.config?.cuentasListas) return;
  try { const r = await api('accounts'); S.cuentas = r.cuentas; S.offline = false; }
  catch (e) { S.offline = !!e.network; toast(e.message, true); S.cuentas = S.cuentas || { error: true }; }
  if (S.view === 'cuentas') render();
}

async function refresh() {
  if (S.cfg?.demo) return render();
  await Promise.all([loadMonth(S.mes || nowMes()), S.view === 'anio' ? loadYear() : Promise.resolve()]);
}

// ------------------------------------------------------------------ cola sin conexión
async function flushQueue() {
  if (S.flushing || !S.cfg) return;
  S.flushing = true;
  let enviados = 0;
  try {
    for (const op of S.queue.filter(o => !o.error)) {
      try {
        await api('add', op.data);
        S.queue = S.queue.filter(o => o !== op); enviados++; persist();
      } catch (e) {
        if (e.network) { S.offline = true; break; }
        op.error = e.message; persist();
      }
    }
  } finally { S.flushing = false; }
  if (enviados) { toast(`✓ ${enviados} ${enviados === 1 ? 'movimiento sincronizado' : 'movimientos sincronizados'}`); await refresh(); }
  else render();
}
window.addEventListener('online', () => flushQueue());
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.cfg) { flushQueue(); if (Date.now() - (S.stamp || 0) > 60000) refresh(); } });

// ------------------------------------------------------------------ interfaz base
let toastT;
function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => t.className = '', 2600);
}
const buzz = () => { try { navigator.vibrate?.(12); } catch { /* sin vibración */ } };

const TITULOS = { registrar: 'Registrar', resumen: 'Resumen del mes', dashboard: 'Dashboard', fijos: 'Gastos fijos', cuentas: 'Cuentas', credito: 'Tarjetas y deudas', anio: 'Año', historial: 'Historial' };
// [clave, nombre, icono, nombre corto para el menú del celular]
const TABS = [['dashboard', 'Dashboard', ICONS.grid, 'Panel'], ['registrar', 'Registrar', ICONS.plus], ['resumen', 'Resumen del mes', ICONS.pie, 'Mes'], ['fijos', 'Fijos', ICONS.check],
  ['cuentas', 'Cuentas', ICONS.wallet], ['credito', 'Deudas', ICONS.card], ['anio', 'Año', ICONS.chart], ['historial', 'Historial', ICONS.list]];

// vistas que hablan de todo el año: en el celular la cabecera muestra su título y el año, no el mes
const VISTAS_ANIO = ['dashboard', 'cuentas', 'credito', 'anio'];
const VISTAS_MAS = ['cuentas', 'credito', 'anio', 'historial'];
function renderTop() {
  const m = S.mes || nowMes(), yr = S.config?.year || new Date().getFullYear();
  const i = MESES.indexOf(m);
  const pend = S.queue.length;
  const delAnio = VISTAS_ANIO.includes(S.view);
  $('#top').dataset.y = delAnio ? '1' : '';
  $('#top').innerHTML = `
    <h1 class="ptitle">${TITULOS[S.view] || ''}<small>${delAnio ? yr : m + ' ' + yr}${!delAnio && rangoMes(i, yr) ? ` · ${rangoMes(i, yr)}` : ''}</small></h1>
    ${delAnio ? `<button class="anio-btn y-top" data-a="anioMenu" aria-label="Cambiar de año">${yr}${ICONS.chev}</button>` : ''}
    <button class="ibtn mes-top" data-a="prev" aria-label="Mes anterior" ${i <= 0 ? 'disabled style="opacity:.3"' : ''}>${ICONS.left}</button>
    <div class="month mes-top"><b>${m}${rangoMes(i, yr) ? `<em>${rangoMes(i, yr)}</em>` : ''}</b><button class="anio-btn" data-a="anioMenu" aria-label="Cambiar de año">${yr}${ICONS.chev}</button></div>
    <button class="ibtn mes-top" data-a="next" aria-label="Mes siguiente" ${i >= 11 ? 'disabled style="opacity:.3"' : ''}>${ICONS.right}</button>
    ${pend ? `<button class="pill warn" data-a="goQueue">${ICONS.refresh.replace('<svg', '<svg width="13" height="13"')}${pend}</button>` : S.offline ? '<span class="pill bad">Sin conexión</span>' : S.cfg?.demo ? '<span class="pill">Demo</span>' : ''}
    <button class="ibtn" data-a="settings" aria-label="Ajustes">${ICONS.gear}</button>`;
}

function mesNav() {
  const m = S.mes || nowMes(), yr = S.config?.year || new Date().getFullYear(), i = MESES.indexOf(m);
  return `<div class="nav-mes"><button class="ibtn" data-a="prev" aria-label="Mes anterior" ${i <= 0 ? 'disabled' : ''}>${ICONS.left}</button>
    <div class="nm"><b class="full">${m}</b>${rangoMes(i, yr) ? `<small class="rg">${rangoMes(i, yr)}</small>` : ''}<b class="abbr">${m.slice(0, 3)}</b><button class="anio-btn" data-a="anioMenu" aria-label="Cambiar de año">${yr}${ICONS.chev}</button></div>
    <button class="ibtn" data-a="next" aria-label="Mes siguiente" ${i >= 11 ? 'disabled' : ''}>${ICONS.right}</button></div>`;
}
function renderNav() {
  $('#view').dataset.vista = S.view;
  $('#app').classList.toggle('mini', !!S.navMini);
  const t = S.navMini ? 'Expandir menú' : 'Contraer menú';
  $('#nav').innerHTML = mesNav() + TABS.map(([k, l, ic, corto]) => `<button data-a="tab" data-k="${k}" class="${S.view === k ? 'on' : ''}" aria-label="${l}" title="${l}">${ic}<span class="lbl"><span class="lg">${l}</span><span class="lc">${corto || l}</span></span></button>`).join('') +
    `<button class="mas-btn ${VISTAS_MAS.includes(S.view) ? 'on' : ''}" data-a="mas" aria-label="Más secciones">${ICONS.dots}<span class="lbl"><span class="lg">Más</span><span class="lc">Más</span></span></button>` +
    `<div class="nav-pie"><button class="navtoggle" data-a="navToggle" aria-label="${t}" title="${t}">${ICONS.left}<span class="lbl">Contraer</span></button>
    <small class="atajos">Atajos: N nuevo · ← → mes · 1-8 secciones</small></div>`;
}

function render() {
  if (!S.cfg) { $('#top').innerHTML = ''; $('#nav').innerHTML = ''; return renderSetup(); }
  if (S.wz?.on) return renderWizard();
  renderTop(); renderNav();
  const v = $('#view');
  const m = S.months[S.mes || nowMes()];
  const scroll = v.scrollTop;
  if (!m || !S.config) {
    v.innerHTML = S.loadErr && !S.loading
      ? '<div class="empty">No se pudo cargar tu información.<br>Revisa tu conexión e inténtalo de nuevo.<br><button class="pill" data-a="recargar" style="margin-top:12px">Reintentar</button></div>'
      : '<div class="sk"></div><div class="sk"></div><div class="sk"></div>';
    return;
  }
  // las vistas de credito.js y dashboard.js se cargan después de este archivo: se buscan recién al dibujar
  const fn = { registrar: () => vRegistrar, resumen: () => vResumen, fijos: () => vFijos, cuentas: () => vCuentas, credito: () => vCredito, dashboard: () => vDashboard, anio: () => vAnio, historial: () => vHistorial }[S.view]();
  v.innerHTML = fn(m);
  if (S.view === 'registrar') fitAmt($('#amt'));
  if (S.view !== 'registrar') v.scrollTop = scroll;
}

// ------------------------------------------------------------------ gráficos SVG
function donut(items, total, centerLabel) {
  const R = 62, C = 2 * Math.PI * R; let off = 0;
  const arcs = items.map((it, i) => {
    const len = total > 0 ? it.v / total * C : 0;
    const a = `<circle r="${R}" cx="80" cy="80" fill="none" stroke="${it.c}" stroke-width="20" stroke-dasharray="${Math.max(len - 2, 0)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"/>`;
    off += len; return a;
  }).join('');
  return `<svg viewBox="0 0 160 160" width="168" height="168" style="display:block;margin:0 auto">
    <circle r="${R}" cx="80" cy="80" fill="none" style="stroke:var(--s2)" stroke-width="20"/>${arcs}
    <text x="80" y="76" text-anchor="middle" style="fill:var(--mu)" font-size="10.5" font-weight="600">${esc(centerLabel)}</text>
    <text x="80" y="96" text-anchor="middle" style="fill:var(--tx)" font-size="17" font-weight="700">${esc(short(total))}</text></svg>`;
}

function groupedBars(meses, keys, colors, names, w = window.innerWidth >= 900 ? 540 : 340, h = window.innerWidth >= 900 ? 200 : 150) {
  const max = Math.max(1, ...meses.flatMap(m => keys.map(k => m[k] || 0)));
  const gw = w / meses.length, bw = Math.min(24, (gw - 8) / keys.length - 1.5);
  const cut = S.year?.corteN || 12;
  let out = '';
  for (let g = 0; g < 4; g++) { const y = 8 + (h - 30) * g / 3; out += `<line x1="0" x2="${w}" y1="${y}" y2="${y}" style="stroke:var(--grid)"/>`; }
  meses.forEach((m, i) => {
    const x0 = i * gw + (gw - bw * keys.length - (keys.length - 1) * 1.5) / 2;
    keys.forEach((k, j) => {
      const v = Math.max(0, m[k] || 0), bh = v / max * (h - 38);
      out += `<rect x="${x0 + j * (bw + 1.5)}" y="${h - 22 - bh}" width="${bw}" height="${Math.max(bh, v > 0 ? 1.5 : 0)}" rx="2" fill="${colors[j]}" opacity="${i + 1 > cut ? .35 : 1}"><title>${esc(m.mes)} · ${names[j]} ${money(v)}</title></rect>`;
    });
    out += `<text x="${i * gw + gw / 2}" y="${h - 6}" text-anchor="middle"  style="fill:var(${i + 1 === cut ? '--tx' : '--dim'})" font-size="9.5" font-weight="${i + 1 === cut ? 700 : 500}">${m.mes.slice(0, 3)}</text>`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block">${out}</svg>`;
}

function sparkline(vals, w = window.innerWidth >= 900 ? 540 : 340, h = 70, color = 'var(--aho)', names = null) {
  const max = Math.max(0.01, ...vals), n = vals.length;
  const pts = vals.map((v, i) => [10 + i * (w - 20) / (n - 1), h - 10 - (v / max) * (h - 22)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" style="display:block"><path d="${d}" fill="none" style="stroke:${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${vals[i] > 0 ? 3 : 2}" style="fill:${vals[i] > 0 ? color : 'var(--s3)'}"><title>${names ? names[i] + ' · ' : ''}${pct(vals[i], 1)}</title></circle>`).join('')}</svg>`;
}

const catColor = n => { const i = (S.config?.categorias || []).findIndex(c => c.n === n); return PALETA[(i < 0 ? 9 : i) % PALETA.length]; };
const barClass = r => r > 1 ? 'bad' : r > .8 ? 'warn' : '';

const vacio = (txt, btn) => `<div class="empty">${txt}${btn ? `<br><button class="pill acc" data-a="tab" data-k="${btn[1]}" style="margin-top:12px">${btn[0]}</button>` : ''}</div>`;
function filaMov(x) {
  const tr = x.tipo === 'Transferencia';
  return `<button class="mv" data-a="editar" data-row="${x.row}"><span class="ic" style="${tr ? 'color:var(--aho)' : ''}">${tr ? ICONS.swap.replace('<svg', '<svg width="18" height="18"') : `<i class="dot" style="background:${catColor(x.cat)};width:11px;height:11px"></i>`}</span>
      <div class="grow"><div class="t ell">${esc(x.c)}</div><div class="small muted ell">${tr && S.config.cuentasListas ? `${esc(x.cuenta || 'Ahorro')} → ${esc(x.destino || '¿?')}${x.ahorro != null ? (devuelveAhorro(x.cuenta) ? ' · vuelve a ' : ' · sale de ') + esc(S.config.listas?.metas?.[x.ahorro]?.n || 'meta') : ''}` : esc(x.cat) + (x.cuenta ? ' · ' + esc(x.cuenta) : '') + (x.ahorro != null ? ' · de ahorro: ' + esc(S.config.listas?.metas?.[x.ahorro]?.n || 'meta') : '')}${x.control && x.control !== 'OK' ? ` · <span class="neg">${esc(x.control)}</span>` : ''}</div></div>
      <div class="a num" style="${tr ? 'color:var(--aho)' : ''}">${money(x.v)}</div></button>`;
}
function recientesHtml(m, n, titulo) {
  const pend = S.queue.slice().reverse().map(o => `<div class="mv"><span class="ic" style="color:var(--warn)">${ICONS.refresh}</span><div class="grow"><div class="t ell">${esc(o.data.concepto)}</div><div class="small muted ell">${S.offline ? 'Esperando conexión' : 'Enviando…'}</div></div><div class="a num">${money(o.data.valor)}</div></div>`).join('');
  const rows = m.movs.slice(0, n).map(filaMov).join('');
  return `<div class="card" style="padding:14px 16px 6px"><h3>${titulo}<button class="pill" data-a="tab" data-k="historial">Ver todo</button></h3>${pend}${rows || vacio('Aún no hay movimientos este mes.<br>Anota el primero con el formulario.')}</div>`;
}

// ------------------------------------------------------------------ vista: registrar
function fechaLabel(iso) {
  const hoy = todayIso(); const ay = new Date(); ay.setDate(ay.getDate() - 1);
  if (iso === hoy) return 'Hoy'; if (iso === isoOf(ay)) return 'Ayer';
  const [y, m, d] = iso.split('-').map(Number); return `${d} ${MESES[m - 1].slice(0, 3).toLowerCase()}`;
}
function vRegistrar(m) {
  const e = S.entry, cats = S.config.categorias, v = Number(e.digits || 0);
  const transf = e.tipo === 'Transferencia', cu = hayCuentas();
  const opcionesCuenta = (sel, vacio, lista) => `<option value="">${vacio}</option>${optsAgrupadas(lista || ctasGasto(), sel)}`;
  const ayuda = transf && cu ? ayudaTransf(e.cuenta, e.destino) : '';
  return `<div class="reg"><div class="reg-form">
  <label class="amount"><span class="cur num ${v ? '' : 'empty'}"><small>$</small><input id="amt" class="amt num" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" autocomplete="off" placeholder="0" aria-label="Monto" value="${v ? v.toLocaleString('es-CO') : ''}"></span><small class="hint">Toca el monto para escribirlo</small></label>
  <div class="seg"><button data-a="tipo" data-k="Gasto" class="${!transf ? 'on' : ''}">Gasto</button>
    <button data-a="tipo" data-k="Transferencia" class="${transf ? 'on' : ''}">Transferencia</button></div>
  ${transf ? `<div class="card small muted" style="padding:12px 14px">Mover dinero entre tus cuentas <b style="color:var(--tx)">no cuenta como gasto</b>.${cu ? ' Se resta de «De» y se suma a «A».' : ' Queda registrado, pero no afecta tus indicadores.'}</div>` :
    `<div class="chips">${cats.map(c => `<button class="chip ${e.cat === c.n ? 'on' : ''}" style="--c:${catColor(c.n)}" data-a="cat" data-k="${esc(c.n)}"><i class="dot" style="background:${catColor(c.n)}"></i><span>${esc(c.n)}</span></button>`).join('')}</div>`}
  <div class="opts">
    <label class="sel"><small>Fecha</small><b>${fechaLabel(e.fecha)}</b><input type="date" data-a="fecha" value="${e.fecha}" max="${S.config.year}-12-31" min="${S.config.year}-01-01"></label>
    ${transf && cu ? `<label class="sel"><small>De</small><b>${esc(e.cuenta || 'Elegir')}</b><select data-a="cuenta">${opcionesCuenta(e.cuenta, 'Elegir…', ctasTodas())}</select></label>
    <label class="sel"><small>A</small><b>${esc(e.destino || 'Elegir')}</b><select data-a="destino">${opcionesCuenta(e.destino, 'Elegir…', ctasTodas())}</select></label>` :
    `<label class="sel"><small>Cuenta</small><b>${esc(e.cuenta || 'Sin cuenta')}</b><select data-a="cuenta">${opcionesCuenta(e.cuenta, 'Sin cuenta')}</select></label>
    <label class="sel"><small>Mes</small><b>${MESES[periodoDe(e.fecha).i]}</b></label>
    ${metasLista().length ? `<label class="sel" style="grid-column:1/-1"><small>Pagar con</small><b>${e.ahorro !== '' && e.ahorro !== undefined && metasLista().find(z => z.i === Number(e.ahorro)) ? 'Ahorro: ' + esc(metasLista().find(z => z.i === Number(e.ahorro)).n) : 'Mi ingreso del mes'}</b><select data-a="ahorro"><option value="">Mi ingreso del mes</option>${metasLista().map(z => `<option value="${z.i}" ${String(z.i) === String(e.ahorro) ? 'selected' : ''}>Ahorro: ${esc(z.n)}</option>`).join('')}</select></label>` : ''}`}
  </div>
  ${ayuda ? `<div class="small muted" style="margin:-4px 2px 8px">${ayuda}</div>` : ''}
  ${transf && cu && e.cuenta && e.destino && e.cuenta !== e.destino && metasLista().length ? selMetaTransf(e.cuenta, e.ahorro) : ''}
  ${!transf && e.ahorro !== '' && e.ahorro !== undefined ? `<div class="small muted" style="margin:-4px 2px 8px">Cuenta como gasto del mes y se descuenta de la meta. No baja tu «Disponible ahora», porque no sale de lo que ingresó este mes.${cu ? ' Elige la cuenta donde está ese dinero; si el ahorro está fuera de tus cuentas, déjala en «Sin cuenta».' : ''}</div>` : ''}
  <input class="field" data-a="concepto" placeholder="${transf ? 'Concepto (opcional)' : 'Concepto (opcional)'}" maxlength="80" value="${esc(e.concepto)}" autocomplete="off">
  <button class="btn" style="margin-top:14px" data-a="guardar" ${puedeGuardar() ? '' : 'disabled'}>${transf ? 'Registrar transferencia' : 'Guardar gasto'}</button>
  </div><aside class="reg-rec solo-pc">${recientesHtml(m, 8, 'Últimos de ' + m.mes)}</aside></div>`;
}

const metasLista = () => (S.config?.listas?.metas || []).map((z, i) => ({ i, n: z.n })).filter(z => z.n);
const fitAmt = el => { if (el) el.style.width = Math.max(1, el.value.length) + 'ch'; };
function puedeGuardar() {
  const e = S.entry, v = Number(e.digits || 0), transf = e.tipo === 'Transferencia';
  return v > 0 && (transf ? (!hayCuentas() || (e.cuenta && e.destino && e.cuenta !== e.destino)) : !!e.cat);
}
const ctasGasto = () => S.config?.cuentasGasto || S.config?.cuentas || [];      // para pagar: cuentas y tarjetas
const ctasTodas = () => S.config?.cuentasTodas || S.config?.cuentas || [];      // para mover plata entre cuentas
// tipo de cada cuenta (cuenta | tarjeta | cobrar | deuda), para agrupar las listas y explicar las transferencias
const tipoCuenta = n => (S.config?.especiales || []).find(z => z.n === n)?.tipo || 'cuenta';
const GRUPOS_CTA = [['cuenta', 'Mis cuentas'], ['tarjeta', 'Tarjetas'], ['cobrar', 'Me deben'], ['deuda', 'Yo debo']];
function optsAgrupadas(lista, sel) {
  const opt = c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`;
  const por = {}; lista.forEach(c => (por[tipoCuenta(c)] ||= []).push(c));
  const grupos = GRUPOS_CTA.filter(([k]) => por[k]?.length);
  if (grupos.length <= 1) return lista.map(opt).join('');
  return grupos.map(([k, l]) => `<optgroup label="${l}">${por[k].map(opt).join('')}</optgroup>`).join('');
}
// transferencia que saca plata de una meta (sale de una cuenta tuya) o la devuelve (sale de un préstamo, deuda o tarjeta)
const devuelveAhorro = de => tipoCuenta(de) !== 'cuenta';
function selMetaTransf(de, sel) {
  const dev = devuelveAhorro(de), m = metasLista().find(z => String(z.i) === String(sel));
  return `<label class="sel" style="margin:0 0 8px"><small>${dev ? '¿Vuelve a un ahorro?' : '¿Sale de un ahorro?'}</small><b>${m ? (dev ? 'Vuelve al ahorro: ' : 'Sale del ahorro: ') + esc(m.n) : 'No'}</b>
    <select data-a="ahorro"><option value="">No</option>${metasLista().map(z => `<option value="${z.i}" ${String(z.i) === String(sel) ? 'selected' : ''}>${dev ? 'Vuelve al ahorro' : 'Sale del ahorro'}: ${esc(z.n)}</option>`).join('')}</select></label>
    ${m ? `<div class="small muted" style="margin:-4px 2px 8px">${dev ? 'Lo ahorrado en' : 'Baja lo ahorrado en'} «${esc(m.n)}»${dev ? ' sube otra vez' : ''}. No cuenta como gasto ni cambia tu disponible.</div>` : ''}`;
}
function ayudaTransf(de, a) {
  if (!de || !a || de === a) return '';
  const td = tipoCuenta(de), ta = tipoCuenta(a), D = esc(de), A = esc(a);
  if (td === 'cuenta' && ta === 'cuenta') return '';
  if (td === 'cuenta' && ta === 'tarjeta') return `Pago de la tarjeta ${A}: baja lo que debes en ella. No cuenta como gasto, porque las compras ya contaron.`;
  if (td === 'cuenta' && ta === 'deuda') return `Abono a ${A}: baja lo que le debes. No cuenta como gasto.`;
  if (td === 'cuenta' && ta === 'cobrar') return `Le prestas plata a ${A}: sale de ${D} y sube lo que ${A} te debe.`;
  if (td === 'cobrar' && ta === 'cuenta') return `${D} te devuelve plata: entra a ${A} y baja lo que te debe.`;
  if (td === 'deuda' && ta === 'cuenta') return `Te prestan plata: entra a ${A} y sube lo que le debes a ${D}.`;
  if (td === 'tarjeta' && ta === 'cuenta') return `Avance con la tarjeta ${D}: entra a ${A} y sube lo que debes en la tarjeta.`;
  if (td === 'tarjeta' && ta === 'cobrar') return `Le prestas a ${A} con la tarjeta ${D}: sube lo que debes en la tarjeta y lo que ${A} te debe.`;
  return `Ojo: ninguno de los dos lados es una cuenta tuya. Normalmente la plata sale de una cuenta tuya o entra a una.`;
}
const hayCuentas = () => !!S.config?.cuentasListas && ctasTodas().length >= 2;
const cuentaField = (id, val, label, lista) => S.config?.cuentasListas && (lista || S.config.cuentas).length
  ? `<label>${label}</label><select class="field" id="${id}"><option value="">Sin cuenta</option>${(lista || S.config.cuentas).map(c => `<option ${c === val ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : '';
const cuentaVal = id => (S.config?.cuentasListas && $('#' + id)) ? $('#' + id).value : undefined;

function flashOk() {
  $('.reg-rec .mv')?.classList.add('nuevo');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const d = document.createElement('div'); d.className = 'okpop'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = ICONS.tick;
  document.body.appendChild(d); setTimeout(() => d.remove(), 900);
}
function guardarMovimiento() {
  const e = S.entry, v = Number(e.digits || 0), transf = e.tipo === 'Transferencia';
  if (!(v > 0)) return;
  let cat = e.cat;
  if (transf) cat = (S.config.categorias.find(c => c.n === 'Otros') || S.config.categorias[S.config.categorias.length - 1]).n;
  if (!cat) return;
  if (transf && hayCuentas() && (!e.cuenta || !e.destino || e.cuenta === e.destino)) return toast('Elige la cuenta de origen y la de destino (distintas)', true);
  const op = { id: uid(), t: Date.now(), data: { year: periodoDe(e.fecha).y, id: null, concepto: (e.concepto || '').trim() || (transf ? (e.cuenta && e.destino ? `${e.cuenta} → ${e.destino}` : 'Transferencia') : cat), valor: v, categoria: cat, fecha: e.fecha, cuenta: e.cuenta || '', destino: transf ? (e.destino || '') : '', tipo: e.tipo, ahorro: (e.ahorro !== '' && e.ahorro !== undefined && (!transf || hayCuentas())) ? Number(e.ahorro) : undefined } };
  op.data.id = op.id;
  S.queue.push(op); persist(); buzz();
  const mesIdx = periodoDe(e.fecha).i;
  S.entry = { ...S.entry, digits: '', cat: null, concepto: '', tipo: 'Gasto', destino: '', ahorro: '' };
  store.set('cuenta', S.entry.cuenta);
  toast(`Guardado · ${money(v)} · ${MESES[mesIdx]}`);
  render(); flashOk(); flushQueue();
}

// ------------------------------------------------------------------ vista: resumen
function vResumen(m) {
  const k = m.kpi, rows = m.cats.filter(c => c.real > 0);
  const tot = m.totalReal;
  const top = [...rows].sort((a, b) => b.real - a.real);
  const items = top.slice(0, 7).map(c => ({ n: c.n, v: c.real, c: catColor(c.n) }));
  const resto = tot - items.reduce((a, b) => a + b.v, 0);
  if (resto > 1) items.push({ n: 'Otras', v: resto, c: '#5d6575' });
  const alertas = [];
  const exc = m.cats.filter(c => c.pres > 0 && c.real > c.pres);
  if (exc.length > 2) alertas.push(['bad', `${exc.length} categorías sobre el presupuesto`, exc.map(c => `${c.n} +${short(c.real - c.pres)}`).join(' · ')]);
  else exc.forEach(c => alertas.push(['bad', `${c.n} excedida ${short(c.real - c.pres)}`]));
  if (m.ocio.pres > 0 && m.ocio.real > m.ocio.pres) alertas.push(['bad', 'Ocio sobre el presupuesto']);
  else if (m.ocio.pres > 0 && m.ocio.pConsumo > .8) alertas.push(['warn', `Ocio al ${pct(m.ocio.pConsumo)}`]);
  if (k.pendientes > 0) alertas.push(['warn', `${short(k.pendientes)} en fijos por pagar`]);
  if (k.ingReal === 0) alertas.push(['warn', 'Aún no registras ingresos reales']);
  const cats = m.cats.filter(c => c.real > 0 || c.pres > 0).sort((a, b) => (b.pres ? b.real / b.pres : 0) - (a.pres ? a.real / a.pres : 0) || b.real - a.real);
  return `${avisoPagos()}
  <div class="card hero"><div class="lbl">Disponible ahora</div>
    <div class="big num ${(k.saldoAhora ?? k.disponible) < 0 ? 'neg' : ''}">${money(k.saldoAhora ?? k.disponible)}</div>
    <div class="sub">${k.trae !== undefined && Math.abs(k.trae) >= 0.5 ? `<span>Saldo que traes <b class="num ${k.trae < 0 ? 'neg' : ''}">${money(k.trae)}</b></span><span>Este mes <b class="num ${k.disponible < 0 ? 'neg' : ''}">${money(k.disponible)}</b></span>` : ''}<span>Libre tras fijos pendientes <b class="num ${(k.libreAhora ?? k.libre) < 0 ? 'neg' : ''}">${money(k.libreAhora ?? k.libre)}</b></span><span>Fijos pendientes <b class="num">${money(k.pendientes)}</b></span></div></div>
  <div style="margin:-4px 2px 12px"><button class="pill" data-a="cuadre">¿Por qué no coincide con mis cuentas?</button></div>
  ${alertas.length ? `<div class="row" style="flex-wrap:wrap;margin:-2px 0 12px;gap:6px">${alertas.map(a => `<span class="pill ${a[0]}" ${a[2] ? `title="${esc(a[2])}"` : ''}>${esc(a[1])}</span>`).join('')}</div>` : ''}
  <div class="grid2 stats3" style="margin-bottom:12px">
    <div class="stat"><div class="k">Ingresos</div><div class="v num">${short(k.ingReal)}</div><div class="s">de ${short(k.ingPres)}</div></div>
    <div class="stat"><div class="k">Gastado</div><div class="v num">${short(k.gastado)}</div><div class="s">${pct(k.pGastado)} del ingreso</div></div>
    <div class="stat wide"><div class="k">Ahorro</div><div class="v num">${short(k.ahorro)}</div><div class="s">${pct(k.pAhorro)} del ingreso</div></div>
  </div>
  <div class="cols"><div class="col">
  <div class="card"><h3>Gasto por categoría <span>${money(tot)}</span></h3>
    ${tot > 0 ? donut(items, tot, 'Gastado') + `<div class="legend">${items.map(i => `<div><i class="dot" style="background:${i.c}"></i><div class="ell">${esc(i.n)}</div><span class="num">${pct(i.v / tot)}</span></div>`).join('')}</div>` : vacio('Aún no hay gastos este mes.', ['Registrar un gasto', 'registrar'])}
  </div>
  <div class="card"><h3>Presupuesto vs real</h3>
    ${cats.length ? cats.map(c => {
      const r = c.pres > 0 ? c.real / c.pres : 0;
      return `<div class="item"><div class="row between"><div class="row" style="gap:8px"><i class="dot" style="background:${catColor(c.n)}"></i><b style="font-weight:600">${esc(c.n)}</b></div>
      <div class="num small"><b class="${c.pres > 0 && c.real > c.pres ? 'neg' : ''}">${money(c.real)}</b> <span class="muted">${c.pres > 0 ? '/ ' + short(c.pres) : '· sin presupuesto'}</span></div></div>
      ${c.pres > 0 ? `<div class="bar ${barClass(r)}" style="margin-top:8px"><i style="width:${clamp(r, 0, 1) * 100}%"></i></div>` : ''}</div>`;
    }).join('') : '<div class="empty">Nada que mostrar todavía</div>'}
  </div>
  </div><div class="col">
  <div class="card"><h3>Ocio <span>${m.ocio.pres ? pct(m.ocio.pConsumo) + ' consumido' : ''} <a href="#" data-a="ocioEditar" style="color:var(--acc);margin-left:8px">Editar</a></span></h3>
    <div class="row between"><div><div class="num" style="font-size:22px;font-weight:700">${money(m.ocio.rest)}</div><div class="small muted">restante de ${money(m.ocio.pres)}${m.ocio.sobrante > 0 ? `<br>incluye <b class="num" style="color:var(--tx)">${money(m.ocio.sobrante)}</b> que sobró del mes anterior` : ''}</div></div>
      <div class="small muted" style="text-align:right">gastado<br><b class="num" style="color:var(--tx)">${money(m.ocio.real)}</b></div></div>
    <div class="bar ocio ${barClass(m.ocio.pres ? m.ocio.real / m.ocio.pres : 0)}" style="margin-top:12px"><i style="width:${clamp(m.ocio.pres ? m.ocio.real / m.ocio.pres : 0, 0, 1) * 100}%"></i></div></div>
  <div class="card"><h3>Ahorro e inversión <span>${money(m.ahorroTot.r)} / ${money(m.ahorroTot.p)}</span></h3>
    ${m.ahorro.map(a => `<div class="item"><div class="row between"><b style="font-weight:600">${esc(a.n)}</b><span class="num small muted">${money(a.r)} / ${short(a.p)}</span></div>
      <div class="bar aho" style="margin:8px 0 6px"><i style="width:${clamp(a.pc, 0, 1) * 100}%"></i></div>
      <div class="row between"><span class="small muted">${pct(a.pc)} de la meta</span><span class="row" style="gap:6px"><button class="pill" data-a="metaEditar" data-row="${a.row}">Editar</button><button class="pill" data-a="aporte" data-row="${a.row}">+ Aporte</button></span></div></div>`).join('') || '<div class="empty">Sin metas</div>'}
    <button class="btn sec" style="height:42px;margin-top:12px;font-size:14px" data-a="metaNueva">+ Agregar meta de ahorro o inversión</button>
  </div>
  <div class="card"><h3>Ingresos <span>${money(k.ingReal)} / ${money(k.ingPres)}</span></h3>
    ${m.ingresos.map(i => `<div class="item row between"><div class="grow"><div class="ell" style="font-weight:600">${esc(i.c)}</div><div class="small muted num">Esperado ${money(i.p)}${i.cuenta ? ' · ' + esc(i.cuenta) : ''}</div></div>
      ${i.r ? `<button class="pill ok" data-a="ingreso" data-row="${i.row}">${tickSm()} ${short(i.r)}</button>` : `<button class="pill warn" data-a="ingreso" data-row="${i.row}">Registrar recibido</button>`}</div>`).join('')}
    <button class="btn sec" style="height:42px;margin-top:12px;font-size:14px" data-a="nuevoIngreso">+ Agregar ingreso</button></div>
  <div class="solo-pc">${recientesHtml(m, 6, 'Últimos movimientos')}</div>
  </div></div>`;
}
const tickSm = () => ICONS.tick.replace('<svg', '<svg width="12" height="12"');

// ------------------------------------------------------------------ vista: fijos
function vFijos(m) {
  const t = m.fijosTot;
  const hp = periodoDe(todayIso()); const esMesActual = MESES.indexOf(m.mes) === hp.i && S.config.year === hp.y;
  const fijos = [...m.fijos].sort((a, b) => (a.estado === 'Pagado') - (b.estado === 'Pagado') || a.dia - b.dia);
  const pagados = m.fijos.filter(f => f.estado === 'Pagado').length;
  const badge = f => {
    if (f.estado === 'Pagado' || !esMesActual || !f.dia) return f.dia ? `Día ${f.dia}` : '';
    const d = diasDesdeHoy(fechaDeDia(S.config.year, MESES.indexOf(m.mes), f.dia));
    return d < 0 ? `<span class="neg">Vencido hace ${-d} d</span>` : d === 0 ? '<span style="color:var(--warn)">Vence hoy</span>' : d <= 3 ? `<span style="color:var(--warn)">Vence en ${d} d</span>` : `Día ${f.dia}`;
  };
  return `${avisoPagos()}
  <div class="card hero"><div class="lbl">Por pagar este mes</div><div class="big num">${money(t.pendiente)}</div>
    <div class="bar ok" style="margin:6px 0 10px"><i style="width:${t.total ? t.pagado / t.total * 100 : 0}%"></i></div>
    <div class="sub"><span>Pagado <b class="num">${money(t.pagado)}</b></span><span><b>${pagados}</b> de ${m.fijos.length} obligaciones</span><span>${pct(m.kpi.pFijos)} del ingreso</span></div></div>
  <div class="card fijos-lista" style="padding:6px 16px">${fijos.length ? fijos.map(f => `
    <button class="mv" data-a="fijo" data-row="${f.row}"><span class="check ${f.estado === 'Pagado' ? 'on' : ''}">${ICONS.tick}</span>
      <div class="grow"><div class="t ell ${f.estado === 'Pagado' ? 'muted' : ''}" style="${f.estado === 'Pagado' ? 'text-decoration:line-through;text-decoration-color:var(--dim)' : ''}">${esc(f.c)}</div>
      <div class="small muted ell"><i class="dot" style="background:${catColor(f.cat)};margin-right:5px"></i>${esc(f.cat)} · ${badge(f)}</div></div>
      <div class="a num">${money(f.estado === 'Pagado' && f.real != null ? f.real : f.p)}</div></button>`).join('') : '<div class="empty">Este mes aún no tiene gastos fijos.<br>Agrégalos una sola vez y se copian a los demás meses.</div>'}</div>
  <button class="btn sec" style="margin-top:12px" data-a="fijoNuevo">+ Agregar gasto fijo</button>
  ${fijos.length ? `<button class="btn sec" style="margin-top:8px" data-a="fijoCopiar">Copiar estos fijos a los meses vacíos</button>`
    : MESES.indexOf(m.mes) > 0 ? `<button class="btn" style="margin-top:8px" data-a="fijoDelAnterior">Copiar los de ${MESES[MESES.indexOf(m.mes) - 1]}</button>` : ''}`;
}

// ------------------------------------------------------------------ vista: cuentas
function vCuentas() {
  const cfg = S.config;
  const c = S.cuentas;
  if (!c) { loadCuentas(); return '<div class="sk"></div><div class="sk"></div><div class="sk"></div>'; }
  if (c.error) return `<div class="empty">No se pudieron leer los saldos.<br><button class="pill" data-a="recargarCuentas" style="margin-top:10px">Reintentar</button></div>`;
  if (!c.lista.length) return '<div class="empty">Aún no hay cuentas.<br>Agrégalas en <b>Ajustes → Asistente de configuración</b>.</div>';
  const entro = a => a.ing + a.rec, salio = a => a.gas + a.fij + a.aho + a.env;
  const propias = c.lista.filter(a => !a.tipo || a.tipo === 'cuenta'), otras = c.lista.filter(a => a.tipo && a.tipo !== 'cuenta');
  const enCuentas = propias.reduce((t, a) => t + a.saldo, 0), total = enCuentas + c.sin.saldo;
  const tarj = otras.filter(a => a.tipo === 'tarjeta').reduce((t, a) => t + a.saldo, 0), deu = otras.filter(a => a.tipo === 'deuda').reduce((t, a) => t + a.saldo, 0), cob = otras.filter(a => a.tipo === 'cobrar').reduce((t, a) => t + a.saldo, 0);
  return `
  <div class="card hero"><div class="lbl">Saldo total</div><div class="big num ${total < 0 ? 'neg' : ''}">${money(total)}</div>
    <div class="sub"><span>En tus cuentas <b class="num">${money(enCuentas)}</b></span>${Math.abs(c.sin.saldo) > 0.5 ? `<span>Sin cuenta <b class="num">${money(c.sin.saldo)}</b></span>` : ''}</div></div>
  ${otras.length ? `<button class="card" style="width:100%;text-align:left;display:block" data-a="tab" data-k="credito"><div class="row between"><b>Tarjetas y deudas</b><span class="small muted">Ver →</span></div>
    <div class="row between small muted wrapx" style="margin-top:8px"><span>Tarjetas <b class="num neg">${money(tarj)}</b></span><span>Deudas <b class="num neg">${money(deu)}</b></span><span>Te deben <b class="num pos">${money(cob)}</b></span></div>
    <div class="row between" style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)"><span class="muted">Patrimonio neto</span><b class="num ${c.total.saldo < 0 ? 'neg' : ''}">${money(c.total.saldo)}</b></div></button>` : ''}
  <div class="cta-grid">${propias.map(a => `<button class="card" style="width:100%;text-align:left;display:block" data-a="cuentaDet" data-n="${esc(a.n)}">
      <div class="row between"><b style="font-size:16px">${esc(a.n)}</b><span class="num ${a.saldo < 0 ? 'neg' : ''}" style="font-size:20px;font-weight:700">${money(a.saldo)}</span></div>
      <div class="row between small muted" style="margin-top:8px"><span>Inicial <b class="num" style="color:var(--tx)">${short(a.ini)}</b></span><span>Entró <b class="num pos">+${short(entro(a))}</b></span><span>Salió <b class="num neg">−${short(salio(a))}</b></span></div></button>`).join('')}</div>
  ${Math.abs(c.sin.ing) + Math.abs(c.sin.gas) + Math.abs(c.sin.fij) + Math.abs(c.sin.aho) > 0.5 ? `<div class="card small muted">Hay movimientos sin cuenta asignada: entró ${money(c.sin.ing)} · salió ${money(c.sin.gas + c.sin.fij + c.sin.aho)}. Asígnales cuenta desde el Historial para que los saldos sean exactos.</div>` : ''}
  <p class="small dim" style="margin:6px 4px">Toca una cuenta para ver el detalle o cambiar su saldo inicial. Los saldos se calculan con todo el año.</p>`;
}

function sheetCuenta(n) {
  const a = S.cuentas?.lista.find(x => x.n === n); if (!a) return;
  const fila = (t, v, sg) => `<div class="row between item"><span class="muted">${t}</span><b class="num ${sg < 0 ? 'neg' : sg > 0 ? 'pos' : ''}">${sg < 0 ? '−' : sg > 0 ? '+' : ''}${money(v)}</b></div>`;
  openSheet(`<h2>${esc(a.n)}</h2>
    ${fila('Saldo inicial', a.ini, 0)}${fila('Ingresos', a.ing, 1)}${fila('Transferencias recibidas', a.rec, 1)}
    ${fila('Gastos', a.gas, -1)}${fila('Fijos pagados', a.fij, -1)}${fila('Aportes a metas', a.aho, -1)}${fila('Transferencias enviadas', a.env, -1)}
    <div class="row between item"><b>Saldo actual</b><b class="num ${a.saldo < 0 ? 'neg' : ''}" style="font-size:18px">${money(a.saldo)}</b></div>
    <label>Saldo inicial de la cuenta (lo que tenías al empezar el año)</label>
    <input class="field num" id="m-v" type="number" inputmode="numeric" value="${a.ini}">
    <div style="height:16px"></div><button class="btn" data-a="saldoSave" data-n="${esc(a.n)}">Guardar saldo inicial</button>`);
}

// ------------------------------------------------------------------ vista: año
function vAnio() {
  const y = S.year;
  if (!y) { loadYear(); return '<div class="sk"></div><div class="sk"></div><div class="sk"></div>'; }
  const k = y.kpi, ms = y.meses.slice((y.inicioN || 1) - 1), ini = y.inicio || 'Enero';
  const top = [...y.cats].filter(c => c.real > 0 || c.pres > 0).sort((a, b) => b.real - a.real);
  const estCol = { Excedido: 'bad', 'En riesgo': 'warn', Dentro: 'ok' };
  return `
  <div class="small muted" style="margin:0 2px 8px">Contando desde <b style="color:var(--tx)">${esc(ini)}</b> hasta ${esc(y.corte)} · <a href="#" data-a="inicioEditar" style="color:var(--acc)">Cambiar</a></div>
  <div class="card hero"><div class="lbl">Disponible acumulado a ${esc(y.corte)}</div><div class="big num ${k.disponible < 0 ? 'neg' : ''}">${money(k.disponible)}</div>
    <div class="sub">${k.saldoIni ? `<span>${k.deAnterior ? 'Viene del año anterior' : 'Saldos iniciales'} <b class="num">${short(k.saldoIni)}</b></span>` : ''}<span>Tasa de ahorro <b>${pct(k.tasaAhorro, 1)}</b></span><span>Ejecución <b>${pct(k.ejec)}</b></span></div></div>
  <div class="grid2 stats4" style="margin-bottom:12px">
    <div class="stat"><div class="k">Ingresos reales</div><div class="v num">${short(k.ingReal)}</div><div class="s">de ${short(k.ingPres)} presup.</div></div>
    <div class="stat"><div class="k">Gastos reales</div><div class="v num">${short(k.gastReal)}</div><div class="s">de ${short(k.gastPres)} presup.</div></div>
    <div class="stat"><div class="k">Ahorro real</div><div class="v num">${short(k.ahReal)}</div><div class="s">de ${short(k.ahPres)} presup.</div></div>
    <div class="stat"><div class="k">Fijos pendientes</div><div class="v num">${short(k.pendientes)}</div><div class="s">libre ${short(k.libre)}</div></div></div>
  <div class="cols"><div class="col">
  <div class="card"><h3>Mes a mes <span class="row" style="gap:10px"><span><i class="dot" style="background:var(--ing)"></i> Ingresos</span><span><i class="dot" style="background:var(--gas)"></i> Gastos</span><span><i class="dot" style="background:var(--aho)"></i> Ahorro</span></span></h3>
    ${groupedBars(ms, ['ingReal', 'gastReal', 'ahReal'], ['var(--ing)', 'var(--gas)', 'var(--aho)'], ['Ingresos', 'Gastos', 'Ahorro'])}</div>
  <div class="card"><h3>Tasa de ahorro mensual</h3>${ms.some(m => m.pAhorro > 0) ? sparkline(ms.map(m => Math.max(0, m.pAhorro)), undefined, undefined, undefined, ms.map(m => m.mes)) : vacio('Aún no hay ahorro en estos meses.<br>Cuando hagas un aporte a una meta, aparece aquí.', ['Ir a ahorro e inversión', 'resumen'])}</div>
  <div class="card"><h3>Metas hasta diciembre <span>${pct(k.cumplimiento)}</span></h3>
    ${y.metas.map(g => `<div class="item"><div class="row between"><b style="font-weight:600">${esc(g.n)}</b><span class="num small muted">${short(g.acum)} / ${short(g.obj)}</span></div>
      <div class="bar aho" style="margin:8px 0 6px"><i style="width:${clamp(g.pct, 0, 1) * 100}%"></i></div>
      <div class="small muted">Faltan <b class="num" style="color:var(--tx)">${short(g.saldo)}</b>${g.req ? ` · para llegar necesitarías ${short(g.req)} por mes` : ''}</div>
      ${g.proy != null && g.obj ? `<div class="small muted" style="margin-top:2px">Con tu plan llegas a <b class="num" style="color:var(--tx)">${short(g.proy)}</b> en diciembre · <b style="color:${g.proy >= g.obj ? 'var(--ing)' : 'var(--acc)'}">${g.proy >= g.obj ? 'cumples el objetivo' : 'faltarían ' + short(g.obj - g.proy)}</b></div>` : ''}</div>`).join('') || '<div class="empty">Sin metas</div>'}</div>  </div><div class="col">
  <div class="card"><h3>Gasto por categoría <span>acumulado</span></h3>
    ${top.map(c => { const r = c.pres > 0 ? c.real / c.pres : 0; return `<div class="item"><div class="row between"><div class="row" style="gap:8px"><i class="dot" style="background:${catColor(c.n)}"></i><b style="font-weight:600">${esc(c.n)}</b></div>
      <span class="num small"><b>${money(c.real)}</b> <span class="muted">${pct(c.pct)}</span></span></div>
      ${c.pres > 0 ? `<div class="bar ${barClass(r)}" style="margin-top:8px"><i style="width:${clamp(r, 0, 1) * 100}%"></i></div><div class="small muted" style="margin-top:4px">${pct(r)} del presupuesto de ${short(c.pres)}</div>` : '<div class="small dim" style="margin-top:2px">Sin presupuesto</div>'}</div>`; }).join('') || '<div class="empty">Sin datos</div>'}</div>
  </div></div>`;
}

// ------------------------------------------------------------------ vista: historial
function vHistorial(m) {
  const pend = S.queue;
  const porDia = {};
  m.movs.forEach(x => (porDia[x.f] = porDia[x.f] || []).push(x));
  const dias = Object.keys(porDia).sort().reverse();
  const fmtDia = iso => { const [y, mo, d] = iso.split('-').map(Number); const dt = new Date(y, mo - 1, d); return `${DIAS[dt.getDay()]} ${d} ${MESES[mo - 1].slice(0, 3).toLowerCase()}`; };
  const fila = filaMov;
  return `
  ${pend.length ? `<div class="day" id="cola">Pendientes de enviar</div><div class="card" style="padding:6px 16px">${pend.map(o => `
    <div class="mv"><span class="ic" style="color:${o.error ? 'var(--bad)' : 'var(--warn)'}">${o.error ? ICONS.warn : ICONS.refresh}</span>
    <div class="grow"><div class="t ell">${esc(o.data.concepto)}</div><div class="small ${o.error ? 'neg' : 'muted'} ell">${esc(o.error || (S.offline ? 'Esperando conexión' : 'Enviando…'))}</div></div>
    <div class="a num">${money(o.data.valor)}</div>
    ${o.error ? `<button class="pill bad" data-a="descartar" data-id="${o.id}">Quitar</button><button class="pill" data-a="reintentar" data-id="${o.id}">Reintentar</button>` : ''}</div>`).join('')}</div>` : ''}
  <div class="row between" style="padding:2px 4px"><span class="small muted">${m.movs.length} movimientos · gastos ${money(m.kpi.gastado - m.fijosTot.pagado)}</span>
    <button class="pill" data-a="sync">${ICONS.refresh.replace('<svg', '<svg width="13" height="13"')} Actualizar</button></div>
  <div class="hist-cards">${dias.length ? dias.map(d => `<div class="day">${fmtDia(d)}</div><div class="card" style="padding:2px 16px">${porDia[d].map(fila).join('')}</div>`).join('') : vacio('Sin movimientos en este mes.', ['Registrar un gasto', 'registrar'])}</div>
  <div class="hist-pc solo-pc"><div class="hist-bar"><input class="field" data-a="hq" placeholder="Buscar por concepto, categoría o cuenta" value="${esc(S.hist.q)}" aria-label="Buscar movimientos" autocomplete="off">
    <select class="field" data-a="hcat" aria-label="Filtrar por categoría"><option value="">Todas las categorías</option>${S.config.categorias.map(c => `<option ${S.hist.cat === c.n ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></div>
    <div class="card tabla-wrap" id="hist-tbl">${histTabla(m)}</div></div>`;
}
function histFiltrado(m) {
  const h = S.hist, q = h.q.trim().toLowerCase();
  const r = m.movs.filter(x => (!h.cat || x.cat === h.cat) && (!q || [x.c, x.cat, x.cuenta, x.destino].join(' ').toLowerCase().includes(q)));
  const key = x => h.col === 'v' ? x.v : h.col === 'f' ? x.f : String(x[h.col] || '').toLowerCase();
  return r.sort((a, b) => { const ka = key(a), kb = key(b); return (ka < kb ? -1 : ka > kb ? 1 : 0) * h.dir || (b.row - a.row); });
}
function histTabla(m) {
  const r = histFiltrado(m), h = S.hist;
  if (!r.length) return vacio(m.movs.length ? 'Ningún movimiento coincide con lo que buscas.' : 'Sin movimientos en este mes.', m.movs.length ? null : ['Registrar un gasto', 'registrar']);
  const th = (col, txt, cls = '') => `<th class="${cls}"><button data-a="hsort" data-k="${col}" class="${h.col === col ? 'on' : ''}">${txt}${h.col === col ? (h.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  const gasto = r.filter(x => x.tipo !== 'Transferencia').reduce((t, x) => t + x.v, 0);
  return `<table class="tabla"><thead><tr>${th('f', 'Fecha')}${th('c', 'Concepto')}${th('cat', 'Categoría')}${th('cuenta', 'Cuenta')}${th('v', 'Valor', 'r')}</tr></thead><tbody>${r.map(x => {
    const tr = x.tipo === 'Transferencia';
    return `<tr data-a="editar" data-row="${x.row}" tabindex="0"><td class="dim nw">${fechaLabel(x.f)}</td><td class="ell">${tr ? ICONS.swap.replace('<svg', '<svg width="14" height="14" style="vertical-align:-2px;color:var(--aho)"') + ' ' : ''}${esc(x.c)}</td>
      <td class="nw">${tr ? '<span class="muted">Transferencia</span>' : `<i class="dot" style="background:${catColor(x.cat)};margin-right:7px"></i>${esc(x.cat)}`}</td>
      <td class="muted nw">${tr && x.destino ? esc(x.cuenta || '—') + ' → ' + esc(x.destino) : esc(x.cuenta || '—')}${x.ahorro != null ? ' · de ahorro' : ''}</td><td class="r num nw">${money(x.v)}</td></tr>`;
  }).join('')}</tbody></table>
  <div class="tabla-pie small muted">${r.length} de ${m.movs.length} movimientos · gastos ${money(gasto)}</div>`;
}
const refrescarTabla = () => { const t = $('#hist-tbl'); if (t) t.innerHTML = histTabla(S.months[S.mes]); };

// ------------------------------------------------------------------ años
const aniosDe = () => (S.config?.anios && S.config.anios.length ? S.config.anios : [S.config?.year || new Date().getFullYear()]);
function sheetAnios(paso) {
  const anios = aniosDe(), actual = S.config?.year, sig = Math.max(...anios) + 1, demo = !!S.cfg?.demo;
  if (paso === 'borrar') {
    return openSheet(`<h2>¿Borrar el ${actual}?</h2><p class="muted">Se borran para siempre todos los movimientos, fijos, ingresos y metas del ${actual}. Los otros años no se tocan. No se puede deshacer.</p>
      <button class="btn danger" data-a="anioBorrarYa">Sí, borrar el ${actual}</button><div style="height:10px"></div><button class="btn sec" data-a="anioMenu">Cancelar</button>`);
  }
  openSheet(`<h2>Años</h2>
    ${anios.map(y => `<button class="mv" data-a="anioIr" data-k="${y}"><span class="check ${y === actual ? 'on' : ''}">${ICONS.tick}</span><div class="grow"><div class="t">${y}</div></div>${y === actual ? '<span class="small muted">Viendo</span>' : ''}</button>`).join('')}
    ${demo ? '' : `<div style="height:14px"></div><button class="btn" data-a="anioCrear" data-k="${sig}">Crear ${sig}</button>
    <p class="small muted" style="margin:10px 2px 0">Copia de ${sig - 1} las listas, los gastos fijos, los presupuestos y los ingresos esperados. Las cuentas arrancan con el saldo con el que cerró ${sig - 1} y las metas siguen acumulando lo ahorrado. No copia los movimientos.</p>
    ${anios.length > 1 ? `<div style="height:14px"></div><button class="btn sec" data-a="anioBorrar">Borrar el ${actual}…</button>` : ''}`}`);
}
async function cambiarAnio(y) {
  closeSheet();
  if (Number(y) === S.config?.year) return;
  S.anio = Number(y); store.set('anio', S.anio);
  S.months = {}; S.year = null; S.cuentas = null; S.credito = null; S.dash = null; S.mes = null; S.config = null;
  await loadAll(true);
  if (S.config) S.entry.fecha = fechaParaMes(MESES.indexOf(S.mes));
  render();
}
async function crearAnio(y) {
  openSheet(`<h2>Creando el ${y}…</h2><p class="muted">Copiando listas, fijos y presupuestos.</p><div class="sk"></div>`);
  try {
    await api('newYear', { year: Number(y) });
    toast(`Listo ✓ ${y} creado con los saldos de cierre de ${y - 1}`);
    await cambiarAnio(y);
  } catch (e) { openSheet(`<h2>No se pudo crear el ${y}</h2><p class="muted">${esc(e.message)}</p><button class="btn sec" data-a="closeSheet">Cerrar</button>`); }
}
async function borrarAnioActual() {
  const y = S.config.year, otros = aniosDe().filter(a => a !== y);
  try { await api('delYear', { year: y }); toast(`${y} borrado`); closeSheet(); S.config = { ...S.config, year: null }; await cambiarAnio(Math.max(...otros)); }
  catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------------ hojas modales
function openSheet(html, onMount) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="scrim" data-a="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  onMount && onMount(root);
}
const closeSheet = () => { $('#sheet-root').innerHTML = ''; };

function sheetFijo(row) {
  const f = S.months[S.mes].fijos.find(x => x.row === Number(row)); if (!f) return;
  const pagado = f.estado === 'Pagado';
  openSheet(`<h2>${esc(f.c)}</h2><div class="muted small" style="margin-top:-8px">${esc(f.cat)} · presupuesto ${money(f.p)}${f.dia ? ' · día ' + f.dia : ''}</div>
    ${pagado ? `${f.cuenta ? `<div class="small muted" style="margin-top:10px">Pagado desde <b style="color:var(--tx)">${esc(f.cuenta)}</b></div>` : ''}<div style="height:18px"></div><button class="btn sec" data-a="fijoSet" data-row="${f.row}" data-e="Pendiente">Marcar como pendiente</button>` :
      `<label>Valor pagado</label><input class="field num" id="f-real" type="number" inputmode="numeric" value="${f.p}">
      <div class="small dim" style="margin-top:6px">Si pagaste otro valor, cámbialo. Se cuenta como gasto del mes.</div>
      ${cuentaField('f-cu', f.cuenta || S.entry.cuenta, 'Pagado desde la cuenta', ctasGasto())}
      <div style="height:16px"></div><button class="btn" data-a="fijoSet" data-row="${f.row}" data-e="Pagado">Marcar como pagado</button>`}
    <div style="height:10px"></div><button class="btn sec" data-a="fijoEditar" data-row="${f.row}">Editar este gasto fijo</button>`);
}

function sheetFijoForm(f) {
  const cfg = S.config, nuevo = !f;
  const x = f || { c: '', p: '', cat: cfg.categorias[0]?.n, dia: '', cuenta: '' };
  S._fijoRow = f ? f.row : null;
  openSheet(`<h2>${nuevo ? 'Nuevo gasto fijo' : 'Editar gasto fijo'}</h2>
    <label>Nombre</label><input class="field" id="x-c" value="${esc(x.c)}" maxlength="60" placeholder="Ej. Arriendo, Internet, Netflix">
    <div class="grid2"><div><label>Valor mensual</label><input class="field num" id="x-p" type="number" inputmode="numeric" value="${x.p}" placeholder="0"></div>
    <div><label>Día de pago</label><input class="field num" id="x-d" type="number" inputmode="numeric" min="1" max="31" value="${x.dia || ''}" placeholder="1–31"></div></div>
    <label>Categoría</label><select class="field" id="x-cat">${cfg.categorias.map(c => `<option ${c.n === x.cat ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select>
    ${cuentaField('x-cu', x.cuenta || S.entry.cuenta, 'Se paga desde la cuenta', ctasGasto())}
    <label>${nuevo ? 'Aplicar a' : 'Aplicar el cambio a'}</label>
    <select class="field" id="x-al"><option value="siguientes">Este mes y los siguientes</option><option value="todos">Todo el año</option><option value="este">Solo este mes</option></select>
    <div class="small dim" style="margin-top:6px">${nuevo ? 'Se agrega como pendiente en cada mes elegido.' : 'En los otros meses se busca el gasto por su nombre. Los ya pagados conservan su pago.'}</div>
    <div style="height:16px"></div><button class="btn" data-a="fijoGuardar">${nuevo ? 'Agregar' : 'Guardar cambios'}</button>
    ${nuevo ? '' : '<div style="height:10px"></div><button class="btn danger" data-a="fijoBorrar">Quitar este gasto fijo</button>'}`);
}

function aporteModo() {
  const sel = $('#m-modo'); if (!sel) return;
  const modo = sel.value;
  const show = (id, on) => { const e = $('#' + id); if (e) e.style.display = on ? '' : 'none'; };
  show('m-fo', modo !== 'queda'); show('m-fd', modo === 'pasa');
  const ayuda = { queda: 'El dinero no cambia de cuenta: en «Cuentas» sigue donde estaba. Solo se suma a la meta y se descuenta del «Disponible» del mes.',
    pasa: 'El dinero sale de la primera cuenta y entra a la segunda (por ejemplo, un bolsillo o una cuenta de ahorros). Queda un registro en el Historial.',
    sale: 'El dinero sale de tus cuentas (por ejemplo, una inversión que está fuera de ellas). Se descuenta de la cuenta que elijas.' };
  const h = $('#m-ayuda'); if (h) h.textContent = ayuda[modo];
}

function sheetAporte(meta) {
  const cfg = S.config, conCuentas = cfg.cuentasListas && cfg.cuentas.length;
  S._row = meta.row;
  if (!conCuentas) return sheetMonto('Aporte a ' + meta.n, 'Valor ahorrado', '', 'aporteSave');
  const cats = cfg.categorias.map(c => c.n), catDef = store.get('ahCat:' + meta.n, '') || (cats.includes('Otros') ? 'Otros' : cats[0]);
  const modo = store.get('ahModo:' + meta.n, 'queda');
  const elegir = h => h.replace('Sin cuenta', 'Elegir…');
  const extra = `<label>¿Qué pasa con el dinero?</label>
    <select class="field" id="m-modo"><option value="queda" ${modo === 'queda' ? 'selected' : ''}>Se queda donde está</option><option value="pasa" ${modo === 'pasa' ? 'selected' : ''}>Lo paso a otra cuenta mía</option><option value="sale" ${modo === 'sale' ? 'selected' : ''}>Sale de mis cuentas</option></select>
    <div class="small dim" id="m-ayuda" style="margin-top:6px"></div>
    <div id="m-fo">${elegir(cuentaField('m-cu', store.get('ahOrig:' + meta.n, ''), 'Sale de la cuenta'))}</div>
    <div id="m-fd">${elegir(cuentaField('m-cd', store.get('ahDest:' + meta.n, ''), 'Pasa a la cuenta'))}
      <label>Categoría del movimiento</label><select class="field" id="m-cat">${cats.map(c => `<option ${c === catDef ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`;
  sheetMonto('Aporte a ' + meta.n, 'Valor ahorrado', '', 'aporteSave', extra);
  aporteModo();
}

function sheetMetaForm(meta) {
  const nuevo = !meta, obj = nuevo ? '' : (S.config.listas?.metas || []).find(x => x.n === meta.n)?.obj;
  S._meta = nuevo ? null : { n: meta.n, mensual: meta.p, row: meta.row, r: meta.r || 0 };
  openSheet(`<h2>${nuevo ? 'Nueva meta de ahorro o inversión' : 'Editar meta'}</h2>
    <label>Nombre</label><input class="field" id="t-n" maxlength="60" value="${nuevo ? '' : esc(meta.n)}" placeholder="Ej. Fondo de emergencia, Viaje, CDT">
    <label>Objetivo del año</label><input class="field num" id="t-o" type="number" inputmode="numeric" value="${obj ?? ''}" placeholder="Cuánto quieres juntar (opcional)">
    <label>Aporte planeado por mes</label><input class="field num" id="t-m" type="number" inputmode="numeric" value="${nuevo || !meta.p ? '' : meta.p}" placeholder="Opcional">
    <label>Aplicar el aporte planeado a</label>
    <select class="field" id="t-al"><option value="siguientes">Este mes y los siguientes</option><option value="todos">Todo el año</option><option value="este">Solo este mes</option></select>
    ${nuevo ? '' : `<label>Aportado en ${S.mes}</label><input class="field num" id="t-ap" type="number" inputmode="numeric" value="${meta.r || 0}"><div class="small dim" style="margin-top:6px">Si registraste un aporte equivocado, corrige aquí el total de este mes. No cambia movimientos ya registrados en el Historial.</div>`}
    <div class="small dim" style="margin-top:6px">${nuevo ? 'Después registras cada aporte con «+ Aporte» en la meta. Puedes tener hasta 8 metas.' : 'El nombre y el objetivo cambian en todos los meses. El aporte planeado solo se cambia si modificas ese valor.'}</div>
    <div style="height:16px"></div><button class="btn" data-a="metaGuardar">${nuevo ? 'Agregar meta' : 'Guardar cambios'}</button>
    ${nuevo ? '' : '<div style="height:10px"></div><button class="btn danger" data-a="metaBorrar">Quitar esta meta</button>'}`);
}

function sheetPeriodo() {
  const D = diaMes(), mes = MESES[Math.min(Math.max(MESES.indexOf(S.mes || nowMes()), 0), 11)];
  openSheet(`<h2>¿Qué día empieza tu mes?</h2>
    <p class="muted small">Si te pagan el 25, pon 25: tu «enero» irá del 25 de diciembre al 24 de enero, y todo lo que registres desde el 25 cuenta para el mes siguiente. Si te pagan el 1 o el 15, déjalo en 1. Es solo tuyo: cada persona elige el suyo.</p>
    <label>Mi mes empieza el día</label><select class="field" id="p-d">${Array.from({ length: 28 }, (_, k) => `<option value="${k + 1}" ${k + 1 === D ? 'selected' : ''}>${k + 1 === 1 ? '1 (mes del calendario)' : k + 1}</option>`).join('')}</select>
    <div class="small muted" id="p-prev" style="margin-top:8px"></div>
    <div class="small dim" style="margin-top:8px">Lo que ya registraste no se mueve de mes. Aplica a todos tus años.</div>
    <div style="height:16px"></div><button class="btn" data-a="periodoGuardar">Guardar</button>`, () => {
    const act = () => { const d = Number($('#p-d').value), i = MESES.indexOf(mes), a = MESES[(i + 11) % 12].slice(0, 3).toLowerCase(), b = mes.slice(0, 3).toLowerCase();
      $('#p-prev').innerHTML = d > 1 ? `Ejemplo: <b style="color:var(--tx)">${mes}</b> irá del ${d} ${a} al ${d - 1} ${b}.` : `${mes} irá del 1 al fin de ${b}, como el calendario.`; };
    $('#p-d').addEventListener('change', act); act();
  });
}
// acomoda lo ya registrado al mes personal: muestra qué cambiaría y se aplica al confirmar
async function sheetRealinear(auto) {
  if (!auto) openSheet('<h2>Acomodar mis datos</h2><div class="sk"></div>');
  let r; try { r = await api('realign', { aplicar: false }); } catch (e) { if (!auto) { closeSheet(); toast(e.message, true); } return; }
  const hay = r.movs || r.ingresos.length;
  if (auto && !hay) return;
  const D = diaMes();
  openSheet(`<h2>Acomodar mis datos</h2>
    <p class="muted small">Tu mes empieza el día ${D}. Lo que registraste antes estaba por mes de calendario. Así quedaría al acomodarlo:</p>
    ${r.ingresos.length ? `<div class="card" style="margin:10px 0"><h3>Ingresos que pasan al mes siguiente</h3>${r.ingresos.map(x => `<div class="row between item"><span>${esc(x.concepto)}<br><span class="small muted">${x.de} → <b style="color:var(--tx)">${x.a}</b></span></span><b class="num">${money(x.monto)}</b></div>`).join('')}
      <div class="small muted" style="margin-top:8px">Lo cobraste el día ${D} del mes de la izquierda, y ese día ya empieza el mes siguiente. Los saldos de tus cuentas no cambian.</div></div>` : ''}
    ${r.movs ? `<div class="item"><b>${r.movs}</b> ${r.movs === 1 ? 'movimiento cambia' : 'movimientos cambian'} de mes según su fecha (los del ${D} en adelante pasan al mes siguiente).</div>` : ''}
    ${r.conflictos.length ? `<div class="small" style="margin-top:8px;color:var(--warn)">No se movió: ${r.conflictos.map(x => esc(x.concepto) + ' de ' + x.de).join(', ')} (el mes siguiente ya tiene ese ingreso).</div>` : ''}
    ${r.otroAnio ? `<div class="small muted" style="margin-top:8px">${r.otroAnio} ${r.otroAnio === 1 ? 'movimiento del' : 'movimientos del'} ${D}–31 de diciembre pertenece${r.otroAnio === 1 ? '' : 'n'} al enero del año siguiente; pásalos a mano a ese año.</div>` : ''}
    ${r.ingresos.length ? `<div class="small dim" style="margin-top:8px">El primer mes que usas puede quedar sin ingreso (su sueldo se cobró antes de empezar). Si lo necesitas, regístralo a mano.</div>` : ''}
    ${hay ? `<div class="small dim" style="margin-top:8px">Antes de aplicar, si quieres, descarga una copia desde Ajustes.</div><div style="height:14px"></div><button class="btn" data-a="realinearAplicar">Acomodar ahora</button><div style="height:8px"></div><button class="btn sec" data-a="closeSheet">Ahora no</button>`
      : `<div class="item" style="margin-top:10px">Todo está acomodado ✓</div><div style="height:12px"></div><button class="btn sec" data-a="closeSheet">Cerrar</button>`}`);
}
// pagos ya marcados (fijos pagados y aportes a metas): se pasan al mes que les toca, eligiendo cuáles
async function sheetPagos() {
  openSheet('<h2>Acomodar pagos y ahorros</h2><div class="sk"></div>');
  let r; try { r = await api('realignPays', { aplicar: false }); } catch (e) { closeSheet(); return toast(e.message, true); }
  if (r.yaHecho || (!r.fijos.length && !r.aportes.length)) { openSheet(`<h2>Acomodar pagos y ahorros</h2><div class="item">${r.yaHecho ? 'Ya acomodaste tus pagos ✓' : 'No hay pagos para pasar de mes ✓'}</div><div style="height:12px"></div><button class="btn sec" data-a="closeSheet">Cerrar</button>`); return; }
  const D = diaMes();
  const fila = x => `<label class="row item pg-fila"><input type="checkbox" class="pg-ck" data-k="${esc(x.clave)}" ${x.incluido ? 'checked' : ''} style="width:20px;height:20px;flex:none">
      <span class="grow">${esc(x.concepto || x.meta)}<br><span class="small muted">${x.de} → <b style="color:var(--tx)">${x.a}</b></span></span><b class="num">${money(x.monto)}</b></label>`;
  openSheet(`<h2>Acomodar pagos y ahorros</h2>
    <p class="muted small">Tu mes empieza el día ${D}. Lo que pagaste desde el ${D} del mes pasado cuenta para el mes siguiente. Marca lo que quieres pasar; deja sin marcar lo que sí era del mes donde está.</p>
    ${r.fijos.length ? `<div class="card" style="margin:10px 0"><h3>Gastos fijos pagados</h3>${r.fijos.map(fila).join('')}</div>` : ''}
    ${r.aportes.length ? `<div class="card" style="margin:10px 0"><h3>Aportes a metas</h3>${r.aportes.map(fila).join('')}</div>` : ''}
    ${r.conflictos.length ? `<div class="small" style="color:var(--warn)">No se movió: ${r.conflictos.map(x => esc(x.concepto) + ' de ' + x.de).join(', ')} (el mes siguiente ya lo tiene pagado).</div>` : ''}
    <div class="small dim" style="margin-top:8px">Los saldos de tus cuentas no cambian. Solo se acomoda en qué mes se ve cada pago.</div>
    <div style="height:14px"></div><button class="btn" data-a="pagosAplicar">Acomodar lo marcado</button><div style="height:8px"></div><button class="btn sec" data-a="closeSheet">Ahora no</button>`);
}
function avisoPagos() {
  return S.config?.pagosPend ? `<button class="card" data-a="pagosVer" style="width:100%;text-align:left;display:block;border-color:var(--warn)"><b>Acomoda tus pagos a tu mes</b><div class="small muted" style="margin-top:2px">Tus fijos pagados y ahorros siguen en el mes del calendario. Toca para pasarlos al mes que les toca.</div></button>` : '';
}
// por qué el «disponible» del mes no es igual al saldo de Cuentas
async function sheetCuadre() {
  openSheet('<h2>¿Por qué no coincide con Cuentas?</h2><div class="sk"></div>');
  let q; try { q = (await api('reconcile', { mes: S.mes })).cuadre; } catch (e) { closeSheet(); return toast(e.message, true); }
  const fila = (t, v, nota) => `<div class="item"><div class="row between"><span>${t}</span><b class="num ${v < 0 ? 'neg' : ''}">${v < 0 ? '−' : ''}${money(Math.abs(v))}</b></div>${nota ? `<div class="small muted" style="margin-top:2px">${nota}</div>` : ''}</div>`;
  const sig = v => Math.abs(v) >= 0.5;
  const hay = sig(q.previo) || sig(q.transfSinCuenta) || sig(q.despues) || sig(q.tarjetas) || sig(q.credito) || sig(q.ahorroSinCuenta) || sig(q.ahorroEnCuentas || 0) || sig(q.anterior || 0) || sig(q.otros);
  openSheet(`<h2>¿Por qué no coincide con Cuentas?</h2>
    <p class="muted small">«Disponible ahora» es lo que traes de meses anteriores más lo de ${esc(q.mes)}. Tus cuentas suman además estas piezas:</p>
    ${fila('Disponible ahora', q.disponible, 'Lo que ves en el Resumen del mes.')}
    ${sig(q.previo) ? fila('Meses antes de tu mes de inicio', q.previo, 'Movimientos de meses anteriores al mes desde el que cuentas (se cambia en Año → Cambiar).') : ''}
    ${sig(q.despues) ? fila('Meses que vienen', q.despues, 'Movimientos ya registrados en meses posteriores.') : ''}
    ${sig(q.tarjetas) ? fila('Tarjetas', q.tarjetas, 'Compras con tarjeta: cuentan como gasto, pero la plata sigue en tus cuentas hasta que pagues la tarjeta.') : ''}
    ${sig(q.credito) ? fila('Pagos a tarjetas y deudas, y préstamos', q.credito, 'Pagar una tarjeta o una deuda baja tus cuentas pero no es un gasto; un préstamo recibido las sube.') : ''}
    ${sig(q.anterior || 0) ? fila('Ahorros y préstamos que vienen del año anterior', q.anterior, 'Plata que ya estaba en tus cuentas el 1 de enero pero no era disponible: lo ahorrado en metas que guardas en tus cuentas y lo que se movió con préstamos y deudas.') : ''}
    ${sig(q.ahorroEnCuentas || 0) ? fila('Ahorro guardado en otra cuenta tuya', q.ahorroEnCuentas, 'Aportes a metas que pasaron a otra cuenta tuya (por ejemplo, un bolsillo): siguen en tus cuentas, pero ya no son disponible. Está bien así; no hay que corregir nada.') : ''}
    ${sig(q.transfSinCuenta) ? fila('Transferencias sin cuenta de origen o destino', q.transfSinCuenta, 'Una transferencia sin cuenta de origen hace aparecer plata en tu saldo sin descontarla de ningún lado. Ábrela en el Historial y elige la cuenta.') : ''}
    ${sig(q.ahorroSinCuenta) ? fila('Ahorros sin cuenta de origen', q.ahorroSinCuenta, 'Aportes a metas que no dices de qué cuenta salieron: restan del disponible, pero ninguna cuenta baja. Asígnales cuenta en la meta para que cuadre.') : ''}
    ${sig(q.otros) ? fila('Otros ajustes', q.otros, 'Diferencias que no vienen de lo anterior. Si es grande, revisa transferencias o movimientos sin cuenta en el Historial.') : ''}
    ${hay ? '' : '<div class="item small muted">No hay diferencias: tu disponible coincide con tus cuentas ✓</div>'}
    <div class="item" style="border-top:2px solid var(--line)"><div class="row between"><b>Saldo en tus cuentas</b><b class="num ${q.saldo < 0 ? 'neg' : ''}" style="font-size:18px">${money(q.saldo)}</b></div></div>
    <div style="height:14px"></div><button class="btn sec" data-a="closeSheet">Cerrar</button>`);
}
function sheetInicio() {
  const y = S.year, ini = y?.inicio || 'Enero';
  openSheet(`<h2>¿Desde qué mes cuentas?</h2>
    <p class="muted small">Elige el mes en que empezaste a usar el sistema. Los totales del año, la tasa de ahorro y las metas cuentan desde ese mes hasta diciembre.</p>
    <label>Mes de inicio</label><select class="field" id="i-m">${S.config.meses.map(x => `<option ${x === ini ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <div style="height:16px"></div><button class="btn" data-a="inicioGuardar">Guardar</button>`);
}

function sheetOcio() {
  const o = S.months[S.mes].ocio, propio = o.auto === false;
  openSheet(`<h2>Presupuesto de Ocio</h2>
    <label>¿Cómo se calcula?</label>
    <select class="field" id="o-modo"><option value="auto" ${propio ? '' : 'selected'}>Automático: suma de las categorías marcadas Ocio</option><option value="monto" ${propio ? 'selected' : ''}>Un monto que yo defino</option></select>
    <div id="o-mw" style="${propio ? '' : 'display:none'}"><label>Monto de Ocio</label><input class="field num" id="o-v" type="number" inputmode="numeric" value="${propio ? (o.base ?? o.pres) : ''}" placeholder="Ej. 300000"></div>
    <label>Aplicar a</label>
    <select class="field" id="o-al"><option value="siguientes">Este mes y los siguientes</option><option value="todos">Todo el año</option><option value="este">Solo este mes</option></select>
    <div class="small dim" style="margin-top:6px">${o.sobrante > 0 ? `A este presupuesto se le suma lo que sobró de Ocio el mes anterior (${money(o.sobrante)}). ` : 'Lo que sobre de Ocio pasa al mes siguiente. '}Las categorías se marcan como Ocio en Ajustes o en el asistente de configuración.</div>
    <div style="height:16px"></div><button class="btn" data-a="ocioGuardar">Guardar</button>`);
}

function sheetIngresoForm(i) {
  const cfg = S.config, nuevo = !i;
  const x = i || { c: '', p: '', cuenta: '' };
  S._ingRow = i ? i.row : null;
  openSheet(`<h2>${nuevo ? 'Nuevo ingreso mensual' : 'Editar ingreso mensual'}</h2>
    <label>Nombre</label><input class="field" id="g-c" value="${esc(x.c)}" maxlength="60" placeholder="Ej. Salario, Arriendo recibido">
    <label>Valor esperado cada mes</label><input class="field num" id="g-p" type="number" inputmode="numeric" value="${x.p === 0 ? '' : x.p}" placeholder="0">
    ${cuentaField('g-cu', x.cuenta || store.get('cuentaIng', ''), 'Entra a la cuenta')}
    <label>${nuevo ? 'Aplicar a' : 'Aplicar el cambio a'}</label>
    <select class="field" id="g-al"><option value="siguientes">Este mes y los siguientes</option><option value="todos">Todo el año</option><option value="este">Solo este mes</option></select>
    <div class="small dim" style="margin-top:6px">${nuevo ? 'Se agrega en cada mes elegido donde todavía no exista.' : 'En los otros meses se busca el ingreso por su nombre. Lo que ya recibiste no se modifica.'}</div>
    <div style="height:16px"></div><button class="btn" data-a="ingGuardar">${nuevo ? 'Agregar' : 'Guardar cambios'}</button>
    ${nuevo ? '' : '<div style="height:10px"></div><button class="btn danger" data-a="ingBorrar">Quitar este ingreso</button>'}`);
}

function sheetEditar(row) {
  const m = S.months[S.mes]; const x = m.movs.find(z => z.row === Number(row)); if (!x) return;
  const cfg = S.config;
  openSheet(`<h2>Editar movimiento</h2>
    ${x.ahorro != null && x.tipo !== 'Transferencia' ? `<div class="card small muted" style="padding:10px 14px">Pagado con el ahorro «${esc(cfg.listas?.metas?.[x.ahorro]?.n || 'meta')}». Si cambias el valor o lo eliminas, la meta se ajusta sola.</div>` : ''}
    <label>Concepto</label><input class="field" id="e-c" value="${esc(x.c)}" maxlength="80">
    <label>Valor</label><input class="field num" id="e-v" type="number" inputmode="numeric" value="${x.v}">
    <div class="grid2"><div><label>Categoría</label><select class="field" id="e-cat">${cfg.categorias.map(c => `<option ${c.n === x.cat ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></div>
    <div><label>Fecha</label><input class="field" id="e-f" type="date" value="${x.f}"></div>
    <div><label>Cuenta${cfg.cuentasListas ? ' / origen' : ''}</label><select class="field" id="e-cu"><option value="">Sin cuenta</option>${optsAgrupadas(ctasTodas(), x.cuenta)}</select></div>
    <div><label>Tipo</label><select class="field" id="e-t">${cfg.tipos.map(c => `<option ${c === x.tipo ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
    ${cfg.cuentasListas ? `<div id="e-dw" style="${x.tipo === 'Transferencia' ? '' : 'display:none'}"><label>Cuenta destino (la que recibe)</label><select class="field" id="e-d"><option value="">Elegir…</option>${optsAgrupadas(ctasTodas(), x.destino)}</select>
      ${metasLista().length ? `<label>${devuelveAhorro(x.cuenta) ? '¿Vuelve a un ahorro?' : '¿Sale de un ahorro?'}</label><select class="field" id="e-ah"><option value="">No</option>${metasLista().map(z => `<option value="${z.i}" ${String(z.i) === String(x.ahorro) ? 'selected' : ''}>${esc(z.n)}</option>`).join('')}</select>
      <div class="small dim" style="margin-top:6px">Si sacaste plata de un ahorro (por ejemplo, para prestarla), lo ahorrado en esa meta baja. Cuando te la devuelvan, marca «vuelve» en esa transferencia.</div>` : ''}</div>` : ''}
    <div style="height:18px"></div><button class="btn" data-a="editSave" data-row="${x.row}">Guardar cambios</button>
    <div style="height:10px"></div><button class="btn danger" data-a="editDel" data-row="${x.row}">Eliminar movimiento</button>`);
}

function sheetMonto(title, label, def, action, extra = '', pie = '') {
  openSheet(`<h2>${esc(title)}</h2><label>${esc(label)}</label><input class="field num" id="m-v" type="number" inputmode="numeric" value="${def ?? ''}" placeholder="0">${extra}
    <div style="height:16px"></div><button class="btn" data-a="${action}">Guardar</button>${pie}`, r => setTimeout(() => $('#m-v', r)?.focus(), 250));
}

// ------------------------------------------------------------------ eventos
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a, k = el.dataset.k, row = el.dataset.row;
  const m = S.months[S.mes];
  switch (a) {
    case 'anioMenu': sheetAnios(); break;
    case 'anioIr': cambiarAnio(k); break;
    case 'anioCrear': crearAnio(k); break;
    case 'anioBorrar': sheetAnios('borrar'); break;
    case 'anioBorrarYa': borrarAnioActual(); break;
    case 'mas': openSheet(`<h2>Más secciones</h2><div class="mas-grid">${TABS.filter(t => VISTAS_MAS.includes(t[0])).map(([kk, l, ic]) => `<button class="mas-it ${S.view === kk ? 'on' : ''}" data-a="tab" data-k="${kk}">${ic}<span>${l}</span></button>`).join('')}</div>`); break;
    case 'navToggle': S.navMini = !S.navMini; store.set('navmini', S.navMini); render(); break;
    case 'hsort': { const dir = S.hist.col === k ? -S.hist.dir : (k === 'v' || k === 'f' ? -1 : 1); S.hist.col = k; S.hist.dir = dir; refrescarTabla(); break; }
    case 'tab': closeSheet(); S.view = k; $('#view').scrollTop = 0; if (k === 'cuentas') S.cuentas = null; if (k === 'credito') S.credito = null; S.dash = null; if (k === 'dashboard') S.dash = null; render(); if (k === 'anio') loadYear(); break;
    case 'recargar': await loadAll(true); break;
    case 'recargarCuentas': S.cuentas = null; S.credito = null; S.dash = null; render(); break;
    case 'cuentaDet': sheetCuenta(el.dataset.n); break;
    case 'saldoSave': try { await api('setOpening', { cuenta: el.dataset.n, valor: Number($('#m-v').value) }); closeSheet(); toast('Saldo inicial guardado ✓'); S.cuentas = null; S.credito = null; S.dash = null; loadCuentas(); } catch (e) { toast(e.message, true); } break;
    case 'prev': case 'next': { const i = MESES.indexOf(S.mes || nowMes()) + (a === 'next' ? 1 : -1); if (i >= 0 && i < 12) { S.entry.fecha = fechaParaMes(i); loadMonth(MESES[i]); } break; }
    case 'settings': sheetSettings(); break;
    case 'closeSheet': closeSheet(); break;
    case 'goQueue': S.view = 'historial'; render(); break;
    case 'tipo': if (S.entry.tipo !== k) S.entry.ahorro = ''; S.entry.tipo = k; render(); break;
    case 'cat': S.entry.cat = k; render(); buzz(); break;
    case 'key': {
      let d = S.entry.digits;
      if (k === 'del') d = d.slice(0, -1); else if ((d + k).length <= 10) d = (d + k).replace(/^0+/, '');
      S.entry.digits = d; render(); break;
    }
    case 'guardar': guardarMovimiento(); break;
    case 'sync': await refresh(); await flushQueue(); toast('Actualizado'); break;
    case 'demo': S.entry.fecha = DEMO.config.year + '-09-28'; S.cfg = { demo: true }; store.set('cfg', S.cfg); S.config = DEMO.config; S.mes = DEMO.config.mesActual; S.months = JSON.parse(JSON.stringify(DEMO.months)); S.year = DEMO.year; S.queue = []; closeSheet(); render(); break;
    case 'fijo': sheetFijo(row); break;
    case 'fijoSet': {
      const real = $('#f-real') ? Number($('#f-real').value) : null; const f = m.fijos.find(x => x.row === Number(row));
      const cuenta = el.dataset.e === 'Pagado' ? cuentaVal('f-cu') : undefined;
      try { await api('setFixed', { mes: S.mes, row: Number(row), estado: el.dataset.e, real: real != null && real !== f.p ? real : null, cuenta }); closeSheet(); toast(el.dataset.e === 'Pagado' ? 'Marcado como pagado ✓' : 'Marcado como pendiente'); buzz(); await loadMonth(S.mes); }
      catch (e) { toast(e.message, true); } break;
    }
    case 'fijoNuevo': sheetFijoForm(null); break;
    case 'fijoEditar': sheetFijoForm(m.fijos.find(x => x.row === Number(row))); break;
    case 'fijoGuardar': {
      const datos = { mes: S.mes, concepto: $('#x-c').value, presupuesto: Number($('#x-p').value), categoria: $('#x-cat').value, dia: $('#x-d').value === '' ? null : Number($('#x-d').value), cuenta: cuentaVal('x-cu'), alcance: $('#x-al').value };
      if (!datos.concepto.trim()) { toast('Escribe el nombre del gasto', true); break; }
      try {
        const r = await api(S._fijoRow ? 'editFixed' : 'addFixed', S._fijoRow ? { ...datos, row: S._fijoRow } : datos);
        closeSheet(); toast(S._fijoRow ? `Actualizado en ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'} ✓` : `Agregado en ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'} ✓`); await loadMonth(S.mes);
      } catch (e) { toast(e.message, true); } break;
    }
    case 'fijoBorrar': {
      const f = m.fijos.find(x => x.row === S._fijoRow); const al = $('#x-al').value;
      if (!confirm(`¿Quitar «${f.c}» ${al === 'este' ? 'solo de ' + S.mes : al === 'todos' ? 'de todo el año' : 'de ' + S.mes + ' en adelante'}? Los meses donde ya está pagado se conservan.`)) break;
      try { const r = await api('delFixed', { mes: S.mes, row: S._fijoRow, alcance: al }); closeSheet(); toast(`Quitado de ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'}`); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    }
    case 'fijoCopiar': {
      if (!confirm(`¿Copiar los gastos fijos de ${S.mes} a todos los meses que todavía no tienen? Los meses con datos no se tocan.`)) break;
      try { const r = await api('copyFixed', { desde: S.mes, alcance: 'todos' }); toast(r.meses ? `Copiados a ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'} ✓` : 'Todos los meses ya tienen gastos fijos'); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    }
    case 'fijoDelAnterior': {
      const prev = MESES[MESES.indexOf(S.mes) - 1];
      try { await api('copyFixed', { desde: prev, alcance: 'siguiente' }); toast(`Copiados de ${prev} ✓`); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    }
    case 'editar': sheetEditar(row); break;
    case 'editSave': {
      const x = m.movs.find(z => z.row === Number(row));
      try { await api('update', { mes: S.mes, row: Number(row), esperado: { c: x.c, v: x.v }, concepto: $('#e-c').value, valor: Number($('#e-v').value), categoria: $('#e-cat').value, fecha: $('#e-f').value, cuenta: $('#e-cu').value, destino: $('#e-d') ? $('#e-d').value : '', tipo: $('#e-t').value, ...($('#e-ah') && $('#e-t').value === 'Transferencia' && x.tipo === 'Transferencia' ? { ahorro: $('#e-ah').value } : {}) }); closeSheet(); toast('Cambios guardados ✓'); await loadMonth(S.mes); }
      catch (e) { toast(e.message, true); } break;
    }
    case 'editDel': {
      const x = m.movs.find(z => z.row === Number(row)); if (!confirm(`¿Eliminar «${x.c}» por ${money(x.v)}?`)) break;
      try { await api('delete', { mes: S.mes, row: Number(row), esperado: { c: x.c, v: x.v } }); closeSheet(); toast('Eliminado'); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    }
    case 'ingreso': { const i = m.ingresos.find(z => z.row === Number(row)); S._row = Number(row); sheetMonto(i.c, 'Valor recibido', i.r ?? i.p, 'ingresoSave', cuentaField('m-cu', i.cuenta || store.get('cuentaIng', ''), 'Entró a la cuenta'), `<div style="height:10px"></div><button class="btn sec" data-a="ingEditar" data-row="${i.row}">Editar este ingreso (nombre, valor, meses)</button>`); break; }
    case 'ingresoSave': try { await api('setIncome', { mes: S.mes, row: S._row, real: Number($('#m-v').value), cuenta: cuentaVal('m-cu') }); if (cuentaVal('m-cu')) store.set('cuentaIng', cuentaVal('m-cu')); closeSheet(); toast('Ingreso registrado ✓'); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    case 'nuevoIngreso': sheetMonto('Nuevo ingreso', 'Valor recibido', '', 'ingresoNuevoSave', '<label>Concepto</label><input class="field" id="m-c" placeholder="Ej. Venta, bono, reembolso" maxlength="60">' + cuentaField('m-cu', store.get('cuentaIng', ''), 'Entró a la cuenta'), '<div style="height:10px"></div><button class="btn sec" data-a="ingNuevoPlan">En cambio, crear un ingreso que se repite cada mes</button>'); break;
    case 'inicioEditar': sheetInicio(); break;
    case 'periodoEditar': sheetPeriodo(); break;
    case 'realinearVer': sheetRealinear(); break;
    case 'pagosVer': sheetPagos(); break;
    case 'cuadre': sheetCuadre(); break;
    case 'pagosAplicar': try { const excluir = [...document.querySelectorAll('.pg-ck')].filter(x => !x.checked).map(x => x.dataset.k); await api('realignPays', { aplicar: true, excluir }); closeSheet(); toast('Pagos acomodados ✓'); S.year = null; S.months = {}; S.cuentas = null; S.credito = null; S.dash = null; S.dashCache = null; store.del('dashc'); await loadAll(true); } catch (e) { toast(e.message, true); } break;
    case 'realinearAplicar': try { const r = await api('realign', { aplicar: true }); closeSheet(); toast('Datos acomodados ✓'); S.year = null; S.months = {}; S.cuentas = null; S.credito = null; S.dash = null; S.dashCache = null; store.del('dashc'); await loadAll(true); if (S.config?.pagosPend) sheetPagos(); } catch (e) { toast(e.message, true); } break;
    case 'periodoGuardar': try { await api('setPeriod', { dia: Number($('#p-d').value) }); closeSheet(); toast('Listo ✓'); S.year = null; S.months = {}; S.cuentas = null; S.credito = null; S.dash = null; S.mes = null; await loadAll(true); S.entry.fecha = fechaParaMes(MESES.indexOf(S.mes || nowMes())); render(); if (diaMes() > 1) sheetRealinear(true); } catch (e) { toast(e.message, true); } break;
    case 'inicioGuardar': try { await api('setStart', { mes: $('#i-m').value }); closeSheet(); toast('Mes de inicio actualizado ✓'); S.year = null; S.months = {}; await loadAll(true); } catch (e) { toast(e.message, true); } break;
    case 'ocioEditar': sheetOcio(); break;
    case 'ocioGuardar': {
      const monto = $('#o-modo').value === 'monto' ? $('#o-v').value : null;
      if (monto === '') { toast('Escribe el monto', true); break; }
      try { await api('setOcio', { mes: S.mes, monto: monto === null ? null : Number(monto), alcance: $('#o-al').value }); closeSheet(); toast('Ocio actualizado ✓'); S.months = {}; await loadAll(true); } catch (e) { toast(e.message, true); } break;
    }
    case 'metaNueva': sheetMetaForm(null); break;
    case 'metaEditar': sheetMetaForm(m.ahorro.find(z => z.row === Number(row))); break;
    case 'metaGuardar': {
      const nombre = $('#t-n').value.trim(); if (!nombre) { toast('Escribe el nombre de la meta', true); break; }
      const objetivo = $('#t-o').value === '' ? null : Number($('#t-o').value), mensualTxt = $('#t-m').value, alcance = $('#t-al').value;
      try {
        if (S._meta) {
          const cambio = (mensualTxt === '' ? 0 : Number(mensualTxt)) !== (S._meta.mensual || 0);
          await api('editGoal', { nombre: S._meta.n, nuevoNombre: nombre, objetivo, mensual: cambio ? (mensualTxt === '' ? 0 : Number(mensualTxt)) : undefined, mes: S.mes, alcance });
          if ($('#t-ap') && Number($('#t-ap').value) !== S._meta.r) await api('fixSaving', { mes: S.mes, row: S._meta.row, real: Number($('#t-ap').value) || 0 });
          closeSheet(); toast('Meta actualizada ✓');
        } else {
          await api('addGoal', { nombre, objetivo, mensual: mensualTxt === '' ? 0 : Number(mensualTxt), mes: S.mes, alcance });
          closeSheet(); toast('Meta agregada ✓');
        }
        S.months = {}; await loadAll(true);
      } catch (e) { toast(e.message, true); } break;
    }
    case 'metaBorrar': {
      const n = S._meta.n;
      if (!confirm(`¿Quitar la meta «${n}» de todos los meses?`)) break;
      try {
        let r = await api('delGoal', { nombre: n });
        if (r.pendiente) {
          if (!confirm(`«${n}» ya tiene aportes por ${money(r.aportes)} en ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'}. Si la quitas, esos aportes se borran (y también los traslados a otras cuentas que se hicieron con ellos). ¿Quitarla de todos modos?`)) break;
          r = await api('delGoal', { nombre: n, forzar: true });
        }
        closeSheet(); toast('Meta quitada'); S.months = {}; await loadAll(true);
      } catch (e) { toast(e.message, true); } break;
    }
    case 'ingEditar': sheetIngresoForm(m.ingresos.find(z => z.row === Number(row))); break;
    case 'ingNuevoPlan': sheetIngresoForm(null); break;
    case 'ingGuardar': {
      const datos = { mes: S.mes, concepto: $('#g-c').value, presupuesto: Number($('#g-p').value) || 0, cuenta: cuentaVal('g-cu'), alcance: $('#g-al').value };
      if (!datos.concepto.trim()) { toast('Escribe el nombre del ingreso', true); break; }
      try {
        const r = await api(S._ingRow ? 'editIncome' : 'addIncomePlan', S._ingRow ? { ...datos, row: S._ingRow } : datos);
        if (datos.cuenta) store.set('cuentaIng', datos.cuenta);
        closeSheet();
        toast(r.meses ? `${S._ingRow ? 'Actualizado' : 'Agregado'} en ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'} ✓` : 'Ese ingreso ya existía en esos meses');
        await loadMonth(S.mes);
      } catch (e) { toast(e.message, true); } break;
    }
    case 'ingBorrar': {
      const i = m.ingresos.find(x => x.row === S._ingRow); const al = $('#g-al').value;
      if (!confirm(`¿Quitar «${i.c}» ${al === 'este' ? 'solo de ' + S.mes : al === 'todos' ? 'de todo el año' : 'de ' + S.mes + ' en adelante'}? Los meses donde ya recibiste dinero se conservan.`)) break;
      try { const r = await api('delIncome', { mes: S.mes, row: S._ingRow, alcance: al }); closeSheet(); toast(`Quitado de ${r.meses} ${r.meses === 1 ? 'mes' : 'meses'}`); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    }
    case 'ingresoNuevoSave': try { await api('addIncome', { mes: S.mes, concepto: $('#m-c').value, real: Number($('#m-v').value), cuenta: cuentaVal('m-cu') }); if (cuentaVal('m-cu')) store.set('cuentaIng', cuentaVal('m-cu')); closeSheet(); toast('Ingreso agregado ✓'); await loadMonth(S.mes); } catch (e) { toast(e.message, true); } break;
    case 'aporte': sheetAporte(m.ahorro.find(z => z.row === Number(row))); break;
    case 'aporteSave': {
      const meta = m.ahorro.find(z => z.row === S._row), cuentas = S.config.cuentasListas && S.config.cuentas.length;
      const modo = cuentas ? $('#m-modo').value : 'queda', origen = cuentas ? $('#m-cu').value : '', destino = cuentas ? $('#m-cd').value : '';
      if (modo === 'pasa' && (!origen || !destino || origen === destino)) { toast('Elige la cuenta de origen y la de destino (distintas)', true); break; }
      if (modo === 'sale' && !origen) { toast('Elige de qué cuenta sale el dinero', true); break; }
      const mm = String(MESES.indexOf(S.mes) + 1).padStart(2, '0'), hoy = todayIso();
      const fecha = hoy.slice(0, 7) === `${S.config.year}-${mm}` ? hoy : `${S.config.year}-${mm}-01`;
      const datos = { mes: S.mes, row: S._row, monto: Number($('#m-v').value) };
      if (modo === 'pasa') Object.assign(datos, { cuenta: origen, destino, categoria: $('#m-cat').value, id: uid(), fecha });
      if (modo === 'sale') datos.cuenta = origen;
      try {
        await api('addSaving', datos);
        if (meta && cuentas) { store.set('ahModo:' + meta.n, modo); if (origen) store.set('ahOrig:' + meta.n, origen); if (destino) store.set('ahDest:' + meta.n, destino); if (datos.categoria) store.set('ahCat:' + meta.n, datos.categoria); }
        closeSheet(); toast(modo === 'pasa' ? `Aporte registrado y pasado a ${destino} ✓` : modo === 'sale' ? `Aporte registrado: salió de ${origen} ✓` : 'Aporte registrado ✓'); await loadMonth(S.mes);
      } catch (e) { toast(e.message, true); } break;
    }
    case 'descartar': S.queue = S.queue.filter(o => o.id !== el.dataset.id); persist(); render(); break;
    case 'reintentar': { const o = S.queue.find(z => z.id === el.dataset.id); if (o) { delete o.error; persist(); flushQueue(); } break; }
  }
});
document.addEventListener('input', ev => {
  const el = ev.target; if (el.dataset?.a === 'concepto') S.entry.concepto = el.value;
  if (el.dataset?.a === 'hq') { S.hist.q = el.value; refrescarTabla(); }
  if (el.id === 'amt') {                                   // monto: teclado numérico del celular, con puntos de miles
    const pos = el.selectionStart ?? el.value.length;
    let antes = el.value.slice(0, pos).replace(/\D/g, '').length;      // dígitos a la izquierda del cursor
    let d = el.value.replace(/\D/g, '');
    if (d === S.entry.digits && ev.inputType === 'deleteContentBackward' && antes > 0) { d = d.slice(0, antes - 1) + d.slice(antes); antes--; }   // borró un punto: quita el dígito
    d = d.replace(/^0+/, '').slice(0, 10); antes = Math.min(antes, d.length);
    S.entry.digits = d;
    el.value = d ? Number(d).toLocaleString('es-CO') : '';
    let c = 0, seen = 0; while (c < el.value.length && seen < antes) { if (/\d/.test(el.value[c])) seen++; c++; }
    try { el.setSelectionRange(c, c); } catch { /* sin cursor */ }
    el.closest('.cur')?.classList.toggle('empty', !d); fitAmt(el);
    const btn = $('[data-a=guardar]'); if (btn) btn.disabled = !puedeGuardar();
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.id === 'amt') ev.target.blur();
  if (ev.key === 'Enter' && ev.target.matches?.('tr[data-a]')) ev.target.click();
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = ev.target, escribiendo = t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable);
  if (escribiendo || !S.cfg || !S.config || S.wz?.on || $('#sheet-root .sheet')) return;
  const k = ev.key.toLowerCase();
  const tabs = ['registrar', 'dashboard', 'resumen', 'fijos', 'cuentas', 'credito', 'anio', 'historial'];
  if (k === 'n') { ev.preventDefault(); $('#nav [data-k=registrar]')?.click(); $('#amt')?.focus(); }
  else if (/^[1-8]$/.test(k)) $(`#nav [data-k=${tabs[Number(k) - 1]}]`)?.click();
  else if (k === 'arrowleft' || k === 'arrowright') { const i = MESES.indexOf(S.mes || nowMes()) + (k === 'arrowright' ? 1 : -1); if (i >= 0 && i < 12) { S.entry.fecha = fechaParaMes(i); loadMonth(MESES[i]); } }
});
document.addEventListener('change', ev => {
  const el = ev.target;
  if (el.dataset?.a === 'fecha' && el.value) {
    const fecha = el.value, p = periodoDe(fecha); S.entry.fecha = fecha;
    if (p.y !== S.config.year) { (async () => { await cambiarAnio(p.y); S.entry.fecha = fecha; await loadMonth(MESES[p.i]); })(); }
    else if (MESES[p.i] !== S.mes) loadMonth(MESES[p.i]); else render();
  }
  if (el.dataset?.a === 'cuenta') { S.entry.cuenta = el.value; store.set('cuenta', el.value); render(); }
  if (el.dataset?.a === 'destino') { S.entry.destino = el.value; render(); }
  if (el.dataset?.a === 'ahorro') { S.entry.ahorro = el.value; render(); }
  if (el.dataset?.a === 'hcat') { S.hist.cat = el.value; refrescarTabla(); }
  if (el.id === 'tema') { store.set('tema', el.value); aplicarTema(); }
  if (el.id === 'm-modo') aporteModo();
  if (el.id === 'o-modo') $('#o-mw').style.display = el.value === 'monto' ? '' : 'none';
  if (el.id === 'e-t') { const w = $('#e-dw'); if (w) w.style.display = el.value === 'Transferencia' ? '' : 'none'; }
});
function fechaParaMes(i) {
  const y = S.config.year, hp = periodoDe(todayIso());
  if (hp.y === y && hp.i === i) return todayIso();
  return diaMes() > 1 ? fechaDeDia(y, i, diaMes()) : `${y}-${pad2(i + 1)}-01`;
}

// ------------------------------------------------------------------ modo demo (datos de ejemplo, sin conexión a nada)
function demoApi(action, d) {
  return new Promise((res, rej) => setTimeout(() => {
    const m = S.months[S.mes] || DEMO.months[DEMO.config.mesActual];
    try {
      switch (action) {
        case 'bootstrap': return res({ ok: true, config: DEMO.config, month: JSON.parse(JSON.stringify(DEMO.months[d.mes || DEMO.config.mesActual] || DEMO.months[DEMO.config.mesActual])) });
        case 'month': return res({ ok: true, month: S.months[d.mes] || emptyMonth(d.mes) });
        case 'year': return res({ ok: true, year: DEMO.year });
        case 'add': {
          const x = d, mm = S.months[MESES[Number(x.fecha.slice(5, 7)) - 1]] || emptyMonth(MESES[Number(x.fecha.slice(5, 7)) - 1]);
          S.months[mm.mes] = mm; mm.movs.unshift({ row: 100 + mm.movs.length, c: x.concepto, v: x.valor, cat: x.categoria, f: x.fecha, cuenta: x.cuenta, tipo: x.tipo, control: 'OK', id: x.id });
          if (x.tipo !== 'Transferencia') { mm.kpi.gastado += x.valor; mm.kpi.disponible -= x.valor; mm.kpi.libre -= x.valor; mm.totalReal += x.valor;
            const c = mm.cats.find(z => z.n === x.categoria); if (c) { c.real += x.valor; c.dif -= x.valor; } if (mm.kpi.ingReal) mm.kpi.pGastado = mm.kpi.gastado / mm.kpi.ingReal; }
          return res({ ok: true });
        }
        case 'setFixed': { const f = m.fijos.find(z => z.row === d.row); const antes = f.estado; f.estado = d.estado; f.real = d.real ?? null; const val = f.real ?? f.p;
          if (antes !== d.estado) { const sg = d.estado === 'Pagado' ? 1 : -1; m.fijosTot.pagado += sg * val; m.fijosTot.pendiente -= sg * f.p; m.kpi.pendientes -= sg * f.p; m.kpi.gastado += sg * val; m.kpi.disponible -= sg * val; m.kpi.libre -= sg * (val - f.p); }
          return res({ ok: true }); }
        case 'update': case 'delete': { const i = m.movs.findIndex(z => z.row === d.row); if (action === 'delete') m.movs.splice(i, 1); else Object.assign(m.movs[i], { c: d.concepto, v: d.valor, cat: d.categoria, f: d.fecha, cuenta: d.cuenta, tipo: d.tipo }); return res({ ok: true }); }
        case 'setIncome': { const i = m.ingresos.find(z => z.row === d.row); m.kpi.ingReal += d.real - (i.r || 0); i.r = d.real; return res({ ok: true }); }
        case 'setStart': { DEMO.year.inicio = d.mes; DEMO.year.inicioN = MESES.indexOf(d.mes) + 1; return res({ ok: true, inicio: d.mes }); }
        case 'setOcio': { const o = m.ocio; o.auto = d.monto === null; if (d.monto !== null) o.base = d.monto; o.pres = (o.base ?? o.pres) + (o.sobrante || 0); o.rest = o.pres - o.real; o.pConsumo = o.pres ? o.real / o.pres : 0; return res({ ok: true, meses: 1 }); }
        case 'editIncome': { const i = m.ingresos.find(z => z.row === d.row); Object.assign(i, { c: d.concepto, p: d.presupuesto, cuenta: d.cuenta || '' }); return res({ ok: true, meses: d.alcance === 'este' ? 1 : d.alcance === 'todos' ? 12 : 12 - MESES.indexOf(d.mes) }); }
        case 'delIncome': { const i = m.ingresos.findIndex(z => z.row === d.row); m.ingresos.splice(i, 1); return res({ ok: true, meses: 1 }); }
        case 'addIncomePlan': { m.ingresos.push({ row: 30, c: d.concepto, p: d.presupuesto, r: null, cuenta: d.cuenta || '' }); return res({ ok: true, meses: d.alcance === 'este' ? 1 : 12 - MESES.indexOf(d.mes) }); }
        case 'addGoal': { const m0 = DEMO.config; m0.metas.push(d.nombre); m.ahorro.push({ row: 31 + m.ahorro.length, n: d.nombre, p: d.mensual || 0, r: 0, dif: -(d.mensual || 0), pc: 0, pIngreso: 0 }); return res({ ok: true, meses: d.mensual ? 1 : 0 }); }
        case 'editGoal': { const g = m.ahorro.find(z => z.n === d.nombre); if (g) { g.n = d.nuevoNombre; if (d.mensual !== undefined) g.p = d.mensual; } return res({ ok: true, meses: 1 }); }
        case 'delGoal': { const i = m.ahorro.findIndex(z => z.n === d.nombre); if (i >= 0) m.ahorro.splice(i, 1); return res({ ok: true, meses: 0 }); }
        case 'fixSaving': { const g = m.ahorro.find(z => z.row === d.row); m.kpi.ahorro += d.real - g.r; g.r = d.real; return res({ ok: true }); }
        case 'addIncome': m.ingresos.push({ row: 30, c: d.concepto, p: 0, r: d.real }); m.kpi.ingReal += d.real; return res({ ok: true });
        case 'accounts': return res({ ok: true, cuentas: DEMO.cuentas });
        case 'credit': return res({ ok: true, credito: DEMO_CREDITO() });
        case 'backupStatus': case 'backupNow': case 'backupOn': case 'backupOff': { DEMO.copias = DEMO.copias || { permisos: true, activa: true, ultima: new Date(Date.now() - 9 * 864e5).toISOString(), total: 3, carpeta: '', conservar: 12 };
          if (action === 'backupNow') { DEMO.copias.ultima = new Date().toISOString(); DEMO.copias.total = Math.min(12, DEMO.copias.total + 1); } if (action === 'backupOn') DEMO.copias.activa = true; if (action === 'backupOff') DEMO.copias.activa = false;
          return res({ ok: true, copias: DEMO.copias }); }
        case 'setOpening': { const c = DEMO.cuentas.lista.find(z => z.n === d.cuenta); const dif = d.valor - c.ini; c.ini = d.valor; c.saldo += dif; DEMO.cuentas.total.saldo += dif; DEMO.cuentas.total.ini += dif; return res({ ok: true }); }
        case 'addFixed': { const row = 5 + m.fijos.length; m.fijos.push({ row, c: d.concepto, p: d.presupuesto, cat: d.categoria, dia: d.dia || 0, estado: 'Pendiente', real: null, cuenta: d.cuenta || '' }); m.fijosTot.total += d.presupuesto; m.fijosTot.pendiente += d.presupuesto; m.kpi.pendientes += d.presupuesto; return res({ ok: true, meses: d.alcance === 'este' ? 1 : d.alcance === 'todos' ? 12 : 12 - MESES.indexOf(d.mes) }); }
        case 'editFixed': { const f = m.fijos.find(z => z.row === d.row); Object.assign(f, { c: d.concepto, p: d.presupuesto, cat: d.categoria, dia: d.dia || 0, cuenta: d.cuenta || '' }); return res({ ok: true, meses: d.alcance === 'este' ? 1 : 12 - MESES.indexOf(d.mes) }); }
        case 'delFixed': { const i = m.fijos.findIndex(z => z.row === d.row); const f = m.fijos[i]; m.fijosTot.total -= f.p; m.fijosTot.pendiente -= f.p; m.kpi.pendientes -= f.p; m.fijos.splice(i, 1); return res({ ok: true, meses: 1 }); }
        case 'copyFixed': return res({ ok: true, meses: 1, conDatos: [] });
        case 'addSaving': { const a = m.ahorro.find(z => z.row === d.row); a.r += d.monto; a.pc = a.p ? a.r / a.p : 0; m.kpi.ahorro += d.monto; m.ahorroTot.r += d.monto; return res({ ok: true }); }
      }
      res({ ok: true });
    } catch (e) { rej(new ApiError(String(e.message || e))); }
  }, 120));
}
function emptyMonth(mes) {
  const b = JSON.parse(JSON.stringify(DEMO.months[DEMO.config.mesActual]));
  b.mes = mes; b.movs = []; b.fijos.forEach(f => { f.estado = 'Pendiente'; f.real = null; });
  Object.keys(b.kpi).forEach(k => b.kpi[k] = 0); b.cats.forEach(c => { c.real = 0; c.dif = c.pres; c.pGasto = 0; c.pIngreso = 0; });
  b.ingresos.forEach(i => i.r = null); b.ahorro.forEach(a => { a.r = 0; a.pc = 0; }); b.totalReal = 0; b.fijosTot = { total: b.fijosTot.total, pagado: 0, pendiente: b.fijosTot.total };
  b.kpi.pendientes = b.fijosTot.total; b.ocio = { ...b.ocio, real: 0, rest: b.ocio.pres, pConsumo: 0, pIngreso: 0 }; return b;
}

// ------------------------------------------------------------------ arranque
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const tenia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => { });
  // salió una versión nueva: se recarga sola, salvo que estés escribiendo un monto
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tenia && !S.entry.digits && !document.querySelector('.sheet')) location.reload(); });
}
if (S.cfg?.demo && !S.config) { S.config = DEMO.config; S.mes = DEMO.config.mesActual; S.months = JSON.parse(JSON.stringify(DEMO.months)); S.year = DEMO.year; }
S.mes = S.mes || (S.config ? S.config.mesActual : null);
// se dibuja cuando ya cargaron todos los archivos (credito.js y dashboard.js vienen después de este)
function arrancar() {
  render();
  if (S.cfg && !S.cfg.demo) loadAll();
  if (new URLSearchParams(location.search).has('demo') && !S.cfg) { document.querySelector('[data-a=demo]')?.click(); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar); else arrancar();
