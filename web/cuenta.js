/* Finanzas · cuenta de usuario: entrar, crear cuenta, ajustes, importar desde la hoja anterior, exportar y copias.
   Usa las utilidades de app.js (S, api, esc, openSheet, closeSheet, toast, store, render…). */
'use strict';

const CT_VUELTAS = 310000;        // la contraseña se transforma en el celular; al servidor solo llega la clave derivada
const ctLimpiarClave = k => String(k || '').replace(/[\s​-‍﻿ '"‘’“”]/g, '');
const ctEmailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;

async function ctDerivar(email, clave) {
  if (!(window.crypto && crypto.subtle)) throw new Error('Este navegador no permite cifrar la contraseña. Abre la app desde https.');
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(String(clave).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: CT_VUELTAS, salt: enc.encode('finanzas-v1|' + email) }, base, 256);
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('');
}

async function ctPost(ruta, cuerpo) {
  let r;
  try {
    r = await fetch(ruta, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(S.cfg?.token ? { Authorization: 'Bearer ' + S.cfg.token } : {}) }, body: JSON.stringify(cuerpo || {}) });
  } catch { throw new Error('No se pudo conectar con el servidor. Revisa tu conexión.'); }
  let j; try { j = await r.json(); } catch { throw new Error('El servidor no respondió como se esperaba. Inténtalo de nuevo.'); }
  if (!j.ok) throw new Error(errorTexto(j.error));
  return j;
}

// ------------------------------------------------------------------ pantalla de entrada
function renderSetup() {
  S.ct = S.ct || { modo: 'entrar', email: store.get('ultimoEmail', '') };
  const reg = S.ct.modo === 'registro';
  $('#view').innerHTML = `<div class="setup"><img class="logo" src="icons/icon-192.png" alt="">
    <h1>Finanzas</h1><p class="muted" style="margin:0 0 18px">Registra tus gastos y mira tu resumen. Tus datos quedan en tu cuenta, separados de los de cualquier otra persona.</p>
    <div class="seg"><button data-a="ctModo" data-k="entrar" class="${reg ? '' : 'on'}">Entrar</button><button data-a="ctModo" data-k="registro" class="${reg ? 'on' : ''}">Crear cuenta</button></div>
    <label class="small muted" style="display:block;margin:12px 0 6px">Correo</label>
    <input class="field" id="ct-email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" autocorrect="off" value="${esc(S.ct.email || '')}" placeholder="tu@correo.com">
    <label class="small muted" style="display:block;margin:14px 0 6px">Contraseña</label>
    <input class="field" id="ct-clave" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" placeholder="${reg ? 'Mínimo 8 caracteres' : 'Tu contraseña'}">
    ${reg ? `<label class="small muted" style="display:block;margin:14px 0 6px">Repite la contraseña</label>
    <input class="field" id="ct-clave2" type="password" autocomplete="new-password">
    ${S.ct.pedirCodigo ? `<label class="small muted" style="display:block;margin:14px 0 6px">Código de invitación</label>
    <input class="field" id="ct-codigo" autocomplete="off" autocapitalize="off" value="${esc(S.ct.codigo || '')}" placeholder="El que te dio quien administra la app">` : ''}
    <p class="small dim" style="margin:10px 0 0">Tu contraseña se transforma en tu celular y el servidor nunca la ve. Por eso mismo no se puede recuperar por correo: si la olvidas, quien administra el servidor puede ponerte una nueva y tus datos se conservan. Descarga una copia desde Ajustes de vez en cuando.</p>` : ''}
    <div style="height:18px"></div><button class="btn" id="ct-ok" data-a="ctEnviar">${reg ? 'Crear mi cuenta' : 'Entrar'}</button>
    <div style="height:10px"></div><button class="btn sec" data-a="demo">Probar con datos de ejemplo</button>
    <p class="small dim" style="margin-top:14px">Versión de la app: ${APP_VERSION}</p></div>`;
}

function ctGuardarCampos() {
  S.ct = S.ct || { modo: 'entrar' };
  const e = $('#ct-email'); if (e) S.ct.email = e.value.trim();
  const c = $('#ct-codigo'); if (c) S.ct.codigo = c.value.trim();
}

async function ctEnviar() {
  ctGuardarCampos();
  const email = (S.ct.email || '').trim().toLowerCase(), clave = $('#ct-clave')?.value || '', reg = S.ct.modo === 'registro';
  if (!ctEmailOk(email)) return toast('Escribe un correo válido', true);
  if (clave.length < 8) return toast('La contraseña debe tener al menos 8 caracteres', true);
  if (reg && clave !== ($('#ct-clave2')?.value || '')) return toast('Las contraseñas no coinciden', true);
  const btn = $('#ct-ok'); if (btn) { btn.disabled = true; btn.textContent = 'Un momento…'; }
  try {
    const ak = await ctDerivar(email, clave);
    const j = await ctPost('/api/auth/' + (reg ? 'register' : 'login'), reg ? { email, ak, codigo: S.ct.codigo || '' } : { email, ak });
    if (store.get('ultimoEmail', '') !== email) {                         // otra persona en este dispositivo: nada de lo anterior se mezcla
      ['cache', 'queue', 'dashc'].forEach(x => store.del(x)); S.queue = []; S.months = {}; S.year = null; S.config = null; S.cuentas = null; S.credito = null; S.dash = null; S.mes = null; store.del('wz'); S.wz = null;
    }
    S.cfg = { token: j.token, email }; store.set('cfg', S.cfg); store.set('ultimoEmail', email); S.ct = null;
    S.entry.fecha = todayIso();
    await loadAll(true);
    if (reg) ctOfrecerImportar();
    else toast('Bienvenido ✓');
  } catch (e) {
    if (reg && /invitaci/i.test(e.message) && !S.ct.pedirCodigo) { S.ct.pedirCodigo = true; render(); }
    toast(e.message, true);
    if (btn) { btn.disabled = false; btn.textContent = reg ? 'Crear mi cuenta' : 'Entrar'; }
  }
}

function ctSesionVencida() {
  if (!S.cfg || S.cfg.demo) return;
  if (S.cfg.email) store.set('ultimoEmail', S.cfg.email);
  S.cfg = null; store.del('cfg'); S.ct = { modo: 'entrar', email: store.get('ultimoEmail', '') };
  closeSheet(); render(); toast('Tu sesión venció. Entra de nuevo.', true);
}

function ctLimpiarLocal() {
  ['cfg', 'cache', 'queue', 'dashc', 'wz', 'ultimoEmail'].forEach(x => store.del(x));
  S.cfg = null; S.queue = []; S.months = {}; S.year = null; S.config = null; S.cuentas = null; S.credito = null; S.dash = null; S.mes = null; S.wz = null; S.ct = null;
}

// ------------------------------------------------------------------ ajustes
function sheetSettings() {
  const c = S.cfg || {};
  const dentro = !!c.token;
  openSheet(`<h2>Ajustes</h2>
    ${dentro ? `<div class="item"><span class="muted">Cuenta</span><br><b>${esc(c.email)}</b></div>` : c.demo ? '<div class="item"><span class="muted">Estás viendo datos de ejemplo.</span></div>' : ''}
    <label>Apariencia</label>
    <select class="field" id="tema">${[['auto', 'Automática (según tu dispositivo)'], ['oscuro', 'Oscura'], ['claro', 'Clara']].map(([v, t]) => `<option value="${v}" ${(store.get('tema', 'auto')) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    ${dentro && S.config ? `<div style="height:10px"></div><button class="btn sec" data-a="periodoEditar">Mi mes empieza el día ${diaMes()}</button>${diaMes() > 1 ? `<div style="height:10px"></div><button class="btn sec" data-a="realinearVer">Acomodar mis datos a mi mes</button><div style="height:10px"></div><button class="btn sec" data-a="pagosVer">Acomodar pagos y ahorros</button>` : ''}
    <div style="height:10px"></div><button class="btn sec" data-a="wzStart">Asistente de configuración</button>` : ''}
    ${dentro ? `<div style="height:10px"></div><button class="btn sec" data-a="ctExcel">Exportar a Excel (${S.config?.year || ''})</button>
    <div style="height:10px"></div><button class="btn sec" data-a="ctJson">Descargar copia completa (todos los años)</button>
    <div style="height:10px"></div><button class="btn sec" data-a="ctRestaurar">Restaurar desde una copia</button>
    <div style="height:10px"></div><button class="btn sec" data-a="ctImportar">Importar desde mi hoja de Google</button>
    <div style="height:10px"></div><button class="btn sec" data-a="ctClave">Cambiar contraseña</button>
    <div style="height:10px"></div><button class="btn sec" data-a="ctSalir">Cerrar sesión</button>
    <div style="height:10px"></div><button class="btn danger" data-a="ctCero">Borrar movimientos y empezar de cero</button>
    <div style="height:10px"></div><button class="btn danger" data-a="ctBorrar">Borrar mi cuenta</button>` : `<div style="height:10px"></div><button class="btn" data-a="ctSalirDemo">Salir del ejemplo</button>`}
    <p class="small dim" style="margin:14px 0 0">Versión de la app: ${APP_VERSION}. Tus datos se guardan en tu cuenta en el servidor de esta app. En este dispositivo queda una copia para ver sin conexión.</p>
    <input type="file" id="ct-archivo" accept=".json,application/json" style="display:none">`);
}

// ------------------------------------------------------------------ exportar
async function ctDatos() {
  if (S.cfg?.demo) throw new Error('Esto está disponible con tu cuenta, no con los datos de ejemplo.');
  return (await api('export', {}, 60000)).data;
}
async function ctExcel() {
  toast('Preparando el archivo…');
  try {
    const datos = await ctDatos();
    let anio = null; try { anio = (await api('year')).year; } catch { /* el resumen es opcional */ }
    Xlsx.descargar(`finanzas-${datos.year}.xlsx`, Xlsx.libroFinanzas(datos, anio), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast('Archivo listo ✓');
  } catch (e) { toast(e.message, true); }
}
async function ctJson() {
  try {
    if (S.cfg?.demo) await ctDatos();
    const anios = (await api('years')).anios, libros = [];
    for (const y of anios) libros.push((await api('export', { year: y }, 60000)).data);
    const datos = libros.length === 1 ? libros[0] : { version: 2, anios: libros };
    Xlsx.descargar(`finanzas-copia-${todayIso()}.json`, new TextEncoder().encode(JSON.stringify(datos)), 'application/json');
    toast('Copia descargada ✓');
  } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------------ importar / restaurar (reemplaza los datos de la cuenta)
async function ctReemplazar(datos, etiqueta) {
  openSheet(`<h2>${esc(etiqueta)}</h2><p class="muted">Guardando en tu cuenta…</p><div class="sk"></div><div class="sk"></div>`);
  const r = await api('import', { data: datos }, 120000, { 'X-Importar': '1' });
  S.wz = null; store.del('wz'); S.months = {}; S.year = null; S.cuentas = null; S.credito = null; S.dash = null; S.mes = null;
  S.anio = Number(r.year || datos.year); store.set('anio', S.anio);
  closeSheet(); await loadAll(true);
  toast(`Listo ✓ ${r.movimientos} movimientos, ${r.fijos} gastos fijos`);
}

function ctRestaurar() {
  const inp = $('#ct-archivo'); if (!inp) return;
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const datos = JSON.parse(await f.text());
      const libros = datos && datos.version === 2 && Array.isArray(datos.anios) ? datos.anios : [datos];
      if (!libros.length || libros.some(l => !l || l.version !== 1 || !Array.isArray(l.meses))) throw new Error('Ese archivo no es una copia de Finanzas.');
      const anios = libros.map(l => l.year).join(', ');
      if (!confirm(`Esto reemplaza los datos de ${libros.length > 1 ? 'los años' : 'el año'} ${anios} de tu cuenta por los de la copia. Los demás años no se tocan. ¿Continuar?`)) return;
      for (let i = 0; i < libros.length - 1; i++) await api('import', { data: libros[i] }, 120000, { 'X-Importar': '1' });
      await ctReemplazar(libros[libros.length - 1], 'Restaurando');
    } catch (e) { toast(e.message, true); }
  };
  inp.click();
}

function ctOfrecerImportar() {
  openSheet(`<h2>¿Ya usabas Finanzas con Google Sheets?</h2>
    <p class="muted">Puedes traer a tu cuenta nueva todo lo que ya registraste: movimientos, gastos fijos, ingresos, metas y presupuestos. Tu hoja de Google no se toca.</p>
    <button class="btn" data-a="ctImportar">Importar mis datos</button>
    <div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Empezar de cero</button>`);
}

function ctSheetImportar() {
  const v = store.get('viejo', {}) || {};
  openSheet(`<h2>Importar desde tu hoja de Google</h2>
    <p class="muted small">Escribe la misma URL y clave que usabas antes en la app. Solo se lee tu hoja; no se modifica.</p>
    <label>URL de la implementación (termina en /exec)</label><input class="field" id="im-url" inputmode="url" autocapitalize="off" autocorrect="off" value="${esc(v.url || '')}" placeholder="https://script.google.com/macros/s/…/exec">
    <label>Clave</label><input class="field" id="im-key" type="password" autocapitalize="off" autocomplete="off" value="${esc(v.key || '')}" placeholder="La clave que pusiste en el script">
    <div style="height:16px"></div><button class="btn" data-a="ctLeer">Leer mi hoja</button>
    <div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Cancelar</button>`);
}

async function ctViejo(url, key, action, data = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
  let r;
  try {
    r = await fetch(url, { method: 'POST', redirect: 'follow', signal: ctl.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ token: ctLimpiarClave(key), action, ...data }) });
  } catch { throw new Error('No se pudo leer tu hoja. Revisa la URL y que la implementación esté como «Cualquier persona».'); } finally { clearTimeout(t); }
  let j; try { j = await r.json(); } catch { throw new Error('La URL no respondió como se esperaba.'); }
  if (!j.ok) throw new Error(j.error === 'unauthorized' ? 'La clave no coincide con la del script.' : String(j.error || 'Error al leer la hoja'));
  return j;
}

// convierte lo que entrega el script anterior en el formato que entiende el servidor
function ctConstruir(config, meses, year) {
  const L = config.listas || {
    cats: (config.categorias || []).map(c => ({ n: c.n, ocio: c.ocio })),
    cuentas: (config.cuentas || []).map(n => ({ n, ini: 0 })),
    metas: (config.metas || []).map(n => ({ n, obj: null })),
  };
  return {
    version: 1, year: config.year, inicio: (year && year.inicio) || 'Enero', asistente: 'hecho',
    cats: L.cats, cuentas: L.cuentas, metas: L.metas,
    meses: MESES.map(mes => {
      const m = meses[mes];
      const catPlan = {}, metaPlan = {};
      m.cats.forEach(c => { if (c.presVar) catPlan[c.n] = c.presVar; });
      m.ahorro.forEach(a => { if (a.p || a.r) metaPlan[a.n] = { p: a.p, r: a.r, cuenta: a.cuenta || '' }; });
      return {
        mes, catPlan, metaPlan, ocio: m.ocio && m.ocio.auto === false ? m.ocio.base : null,
        fijos: m.fijos.map(f => ({ c: f.c, p: f.p, cat: f.cat, dia: f.dia || null, estado: f.estado, real: f.real, cuenta: f.cuenta })),
        ingresos: m.ingresos.map(i => ({ c: i.c, p: i.p, r: i.r, cuenta: i.cuenta })),
        movs: m.movs.map(x => ({ id: x.id, c: x.c, v: x.v, cat: x.cat, f: x.f, cuenta: x.cuenta, tipo: x.tipo, destino: x.destino, ahorro: x.ahorro ?? null })),
      };
    }),
  };
}

async function ctLeer() {
  const url = ($('#im-url')?.value || '').trim(), key = ($('#im-key')?.value || '').trim();
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return toast('La URL debe empezar con https://script.google.com/macros/s/…', true);
  if (!key) return toast('Escribe la clave', true);
  const avance = t => openSheet(`<h2>Leyendo tu hoja…</h2><p class="muted">${esc(t)}</p><div class="sk"></div><div class="sk"></div><p class="small dim">Puede tardar un minuto.</p>`);
  try {
    avance('Configuración y enero');
    const b = await ctViejo(url, key, 'bootstrap', { mes: 'Enero' });
    const meses = { Enero: b.month };
    const resto = MESES.slice(1);
    for (let i = 0; i < resto.length; i += 4) {
      avance('Meses: ' + resto.slice(i, i + 4).join(', '));
      const parte = await Promise.all(resto.slice(i, i + 4).map(mes => ctViejo(url, key, 'month', { mes })));
      parte.forEach((r, j) => { meses[resto[i + j]] = r.month; });
    }
    avance('Resumen anual');
    let anio = null; try { anio = (await ctViejo(url, key, 'year')).year; } catch { /* solo se pierde el mes de inicio */ }
    const datos = ctConstruir(b.config, meses, anio);
    const sinCuentaAporte = MESES.some(mes => meses[mes].ahorro.some(a => !('cuenta' in a)) );
    const n = f => datos.meses.reduce((t, m) => t + m[f].length, 0);
    S.ct = S.ct || {}; S.ct.datos = datos;
    store.set('viejo', { url, key });
    openSheet(`<h2>Esto se va a importar</h2>
      <div class="item row between"><span>Movimientos</span><b class="num">${n('movs')}</b></div>
      <div class="item row between"><span>Gastos fijos (todos los meses)</span><b class="num">${n('fijos')}</b></div>
      <div class="item row between"><span>Ingresos (todos los meses)</span><b class="num">${n('ingresos')}</b></div>
      <div class="item row between"><span>Cuentas · categorías · metas</span><b class="num">${datos.cuentas.filter(x => x.n).length} · ${datos.cats.filter(x => x.n).length} · ${datos.metas.filter(x => x.n).length}</b></div>
      <div class="item row between"><span>Año · mes de inicio</span><b>${datos.year} · ${esc(datos.inicio)}</b></div>
      ${sinCuentaAporte ? `<div class="card small" style="padding:10px 14px;margin-top:10px"><b class="neg">Aviso:</b> tu script es de una versión anterior y no informa de qué cuenta salió cada aporte a metas. Se importará sin ese dato (los saldos por cuenta pueden diferir). Para que sea exacto, pega el <b>Code.gs</b> nuevo en tu Apps Script, publica una <b>Nueva versión</b> y vuelve a intentarlo.</div>` : ''}
      <p class="muted small">Esto <b>reemplaza</b> lo que haya hoy en el <b>${datos.year}</b> de tu cuenta (los otros años no se tocan). Tu hoja de Google queda intacta.</p>
      <button class="btn" data-a="ctImportarYa">Importar</button>
      <div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Cancelar</button>`);
  } catch (e) {
    openSheet(`<h2>No se pudo leer la hoja</h2><p class="muted">${esc(e.message)}</p><button class="btn" data-a="ctImportar">Volver a intentar</button><div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Cerrar</button>`);
  }
}

// ------------------------------------------------------------------ contraseña, salir, borrar cuenta
function ctSheetClave() {
  openSheet(`<h2>Cambiar contraseña</h2>
    <label>Contraseña actual</label><input class="field" id="cc-a" type="password" autocomplete="current-password">
    <label>Contraseña nueva</label><input class="field" id="cc-n" type="password" autocomplete="new-password" placeholder="Mínimo 8 caracteres">
    <label>Repite la nueva</label><input class="field" id="cc-n2" type="password" autocomplete="new-password">
    <div style="height:16px"></div><button class="btn" data-a="ctClaveGuardar">Guardar</button>`);
}
async function ctClaveGuardar() {
  const a = $('#cc-a').value, n = $('#cc-n').value;
  if (n.length < 8) return toast('La nueva debe tener al menos 8 caracteres', true);
  if (n !== $('#cc-n2').value) return toast('Las contraseñas nuevas no coinciden', true);
  try {
    await ctPost('/api/auth/password', { ak: await ctDerivar(S.cfg.email, a), nak: await ctDerivar(S.cfg.email, n) });
    closeSheet(); toast('Contraseña cambiada ✓ (se cerró la sesión en tus otros dispositivos)');
  } catch (e) { toast(e.message, true); }
}
async function ctSalir() {
  const pend = S.queue.length ? `\n\nTienes ${S.queue.length} movimiento(s) sin enviar que se perderían.` : '';
  if (!confirm('¿Cerrar sesión en este dispositivo? Tus datos siguen en tu cuenta.' + pend)) return;
  try { await fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + S.cfg.token } }); } catch { /* sin conexión: igual se cierra aquí */ }
  ctLimpiarLocal(); closeSheet(); render();
}
// borrar lo registrado y dejar la configuración (cuentas, categorías, fijos, metas, presupuestos)
function ctSheetCero() {
  openSheet(`<h2>Empezar de cero</h2>
    <p class="muted">En <b>todos tus años</b> se borran los movimientos, los ingresos recibidos, los aportes a metas, las compras a cuotas, y las deudas y préstamos. Los fijos vuelven a «Pendiente» y los saldos iniciales de tus cuentas y tarjetas, y lo ahorrado en tus metas, quedan en 0.</p>
    <p class="muted">Se conservan tus cuentas, tarjetas, categorías, fijos, ingresos esperados, metas y presupuestos. No se puede deshacer.</p>
    <button class="btn sec" data-a="ctJson">Descargar copia completa antes</button>
    <label style="margin-top:14px">Escribe BORRAR para confirmar</label><input class="field" id="cz-c" autocomplete="off" autocapitalize="characters">
    <div style="height:16px"></div><button class="btn danger" data-a="ctCeroYa">Borrar y empezar de cero</button>
    <div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Cancelar</button>`);
}
async function ctCeroYa() {
  const v = ($('#cz-c').value || '').trim().toUpperCase();
  if (v !== 'BORRAR') return toast('Escribe BORRAR para confirmar', true);
  if (S.queue.length) return toast('Tienes movimientos sin enviar. Espera a tener conexión e inténtalo de nuevo.', true);
  try {
    await api('resetData', { confirmar: 'BORRAR' });
    closeSheet(); toast('Listo: empiezas de cero ✓');
    S.year = null; S.months = {}; S.cuentas = null; S.credito = null; S.dash = null; S.dashCache = null; store.del('dashc');
    await loadAll(true);
  } catch (e) { toast(e.message, true); }
}
function ctSheetBorrar() {
  openSheet(`<h2>Borrar mi cuenta</h2>
    <p class="muted">Se borran para siempre tu cuenta y todos tus datos del servidor. No se puede deshacer. Si quieres, descarga antes una copia desde Ajustes.</p>
    <label>Escribe tu contraseña para confirmar</label><input class="field" id="cb-c" type="password" autocomplete="current-password">
    <div style="height:16px"></div><button class="btn danger" data-a="ctBorrarYa">Borrar todo</button>
    <div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Cancelar</button>`);
}
async function ctBorrarYa() {
  try {
    await ctPost('/api/auth/delete', { ak: await ctDerivar(S.cfg.email, $('#cb-c').value) });
    ctLimpiarLocal(); closeSheet(); render(); toast('Cuenta borrada');
  } catch (e) { toast(e.message, true); }
}

// ------------------------------------------------------------------ eventos
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-a]'); if (!el || !/^ct/.test(el.dataset.a)) return;
  switch (el.dataset.a) {
    case 'ctModo': ctGuardarCampos(); S.ct.modo = el.dataset.k; render(); break;
    case 'ctEnviar': ctEnviar(); break;
    case 'ctExcel': ctExcel(); break;
    case 'ctJson': ctJson(); break;
    case 'ctRestaurar': ctRestaurar(); break;
    case 'ctImportar': ctSheetImportar(); break;
    case 'ctLeer': ctLeer(); break;
    case 'ctImportarYa': { const d = S.ct?.datos; if (!d) break; try { await ctReemplazar(d, 'Importando'); S.ct.datos = null; } catch (e) { openSheet(`<h2>No se pudo importar</h2><p class="muted">${esc(e.message)}</p><button class="btn sec" data-a="closeSheet">Cerrar</button>`); } break; }
    case 'ctClave': ctSheetClave(); break;
    case 'ctClaveGuardar': ctClaveGuardar(); break;
    case 'ctSalir': ctSalir(); break;
    case 'ctSalirDemo': ctLimpiarLocal(); closeSheet(); render(); break;
    case 'ctBorrar': ctSheetBorrar(); break;
    case 'ctCero': ctSheetCero(); break;
    case 'ctCeroYa': ctCeroYa(); break;
    case 'ctBorrarYa': ctBorrarYa(); break;
  }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id && /^ct-(email|clave2?)$/.test(ev.target.id) && !S.cfg) ctEnviar(); });
