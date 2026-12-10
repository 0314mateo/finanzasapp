// Tarjetas de crédito, deudas y lo que me deben.
// Comparte el ámbito global con app.js (S, $, esc, money, openSheet, api, toast…); se carga después de app.js.


const fechaCorta = iso => { const [, m, d] = String(iso).split('-').map(Number); return d + ' ' + MESES[m - 1].slice(0, 3).toLowerCase(); };
const enDias = n => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : n < 0 ? 'hace ' + (-n) + ' días' : 'en ' + n + ' días');
const cuentasPropias = () => S.config?.cuentas || [];
// día por defecto de un formulario: hoy si el año que se ve es el actual; si no, un extremo de ese año
function fechaLibro() {
  const y = S.config?.year, t = todayIso();
  return !y || t.slice(0, 4) === String(y) ? t : (Number(y) < Number(t.slice(0, 4)) ? y + '-12-31' : y + '-01-01');
}
const cuotaFrancesa = (cap, n, tasaPct) => {
  const r = (Number(tasaPct) || 0) / 100;
  return Math.round((r ? cap * r / (1 - Math.pow(1 + r, -n)) : cap / n) * 100) / 100;
};

async function loadCredito() {
  if (S.cfg?.demo) { S.credito = DEMO_CREDITO(); render(); return; }
  try { const r = await api('credit'); S.credito = r.credito; S.offline = false; }
  catch (e) { S.offline = !!e.network; toast(e.message, true); S.credito = S.credito || { error: true }; }
  if (S.view === 'credito') render();
}
const DEMO_CREDITO = () => ({ tarjetas: [], deudas: [], cobrar: [], resumen: { deboTarjetas: 0, deboDeudas: 0, meDeben: 0, cuotasPendientes: 0, cupoTotal: 0, disponibleTarjetas: 0 } });
// tras cualquier cambio: se vuelven a leer las listas (una tarjeta nueva debe aparecer al elegir cuenta) y el mes
const recargarTodoCredito = async () => {
  S.credito = null; S.cuentas = null;
  try { const r = await api('bootstrap', { mes: S.mes || nowMes() }); S.config = r.config; S.months[r.month.mes] = r.month; S.offline = false; persist(); }
  catch (e) { S.offline = !!e.network; toast(e.message, true); }
  render();
};

// ------------------------------------------------------------------ vista
function tarjetaHtml(t) {
  const uso = t.uso == null ? 0 : clamp(t.uso, 0, 1);
  const fechas = [t.proxCorte && `<span>Corte <b>${fechaCorta(t.proxCorte.iso)}</b> · ${enDias(t.proxCorte.dias)}</span>`, t.proxPago && `<span>Pago <b>${fechaCorta(t.proxPago.iso)}</b> · ${enDias(t.proxPago.dias)}</span>`].filter(Boolean).join('');
  return `<div class="card cr">
    <button class="cr-top" data-a="crTarjetaDet" data-pos="${t.pos}">
      <div class="row between"><b class="cr-n">${ICONS.card.replace('<svg', '<svg width="18" height="18"')}${esc(t.n)}</b>
        <span class="num cr-val ${t.deuda > 0 ? 'neg' : t.aFavor > 0 ? 'pos' : ''}">${t.aFavor > 0 ? '+' + money(t.aFavor) : money(t.deuda)}</span></div>
      <div class="small muted" style="margin:2px 0 8px">${t.aFavor > 0 ? 'Saldo a tu favor' : 'Lo que debes ahora'}</div>
      ${t.cupo != null ? `<div class="bar ${barClass(uso)}"><i style="width:${(uso * 100).toFixed(1)}%"></i></div>
        <div class="row between small muted" style="margin-top:6px"><span>Disponible <b class="num" style="color:var(--tx)">${money(t.disponible)}</b></span><span>Cupo ${money(t.cupo)}</span></div>` : ''}
      ${fechas ? `<div class="row between small muted wrapx" style="margin-top:8px">${fechas}</div>` : ''}
      ${t.enCuotas > 0 ? `<div class="small muted" style="margin-top:8px">De eso, en cuotas por pagar: <b class="num" style="color:var(--tx)">${money(t.enCuotas)}</b></div>` : ''}
    </button>
    <div class="cr-acts"><button class="btn sec" data-a="crPagar" data-pos="${t.pos}">Pagar tarjeta</button><button class="btn sec" data-a="crCuotas" data-pos="${t.pos}">Compra a cuotas</button></div></div>`;
}

function deudaHtml(d, cobrar) {
  const pct = clamp(d.pct, 0, 1);
  const aviso = d.saldada ? '<span class="pill ok">Saldada</span>' : d.vencida ? '<span class="pill bad">Vencida</span>' : '';
  const limite = d.limite ? `<span>Límite <b>${fechaCorta(d.limite)}</b>${d.saldada ? '' : ' · ' + enDias(d.diasLimite)}</span>` : '';
  const cuota = d.cuota ? `<span>Cuota <b class="num">${money(d.cuota)}</b></span>` : '';
  return `<div class="card cr ${d.saldada ? 'saldada' : ''}">
    <button class="cr-top" data-a="crDeudaDet" data-pos="${d.pos}">
      <div class="row between"><b class="cr-n">${esc(d.n)} ${aviso}</b><span class="num cr-val ${cobrar ? 'pos' : d.saldada ? '' : 'neg'}">${money(d.pendiente)}</span></div>
      <div class="small muted" style="margin:2px 0 8px">${cobrar ? 'Te falta por cobrar' : 'Te falta por pagar'}</div>
      <div class="bar ok"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
      <div class="row between small muted" style="margin-top:6px"><span>${cobrar ? 'Cobrado' : 'Abonado'} <b class="num" style="color:var(--tx)">${money(d.abonado)}</b> de ${money(d.original)}</span><span>${pct_(pct)}</span></div>
      ${cuota || limite ? `<div class="row between small muted wrapx" style="margin-top:8px">${cuota}${limite}</div>` : ''}
      ${d.nota ? `<div class="small dim" style="margin-top:6px">${esc(d.nota)}</div>` : ''}
    </button>
    ${d.saldada ? '' : `<div class="cr-acts"><button class="btn sec" data-a="crAbonar" data-pos="${d.pos}">${cobrar ? 'Registrar cobro' : 'Abonar'}</button></div>`}</div>`;
}
const pct_ = x => Math.round(x * 100) + '%';

function vCredito() {
  const c = S.credito;
  if (!c) { loadCredito(); return '<div class="sk"></div><div class="sk"></div><div class="sk"></div>'; }
  if (c.error) return `<div class="empty">No se pudo leer esta sección.<br><button class="pill" data-a="crRecargar" style="margin-top:10px">Reintentar</button></div>`;
  const R = c.resumen, debo = R.deboTarjetas + R.deboDeudas;
  const vivas = c.deudas.filter(d => !d.saldada), pagadas = c.deudas.filter(d => d.saldada);
  const porCobrar = c.cobrar.filter(d => !d.saldada), cobradas = c.cobrar.filter(d => d.saldada);
  const sec = (titulo, cuerpo, btn) => `<div class="cr-sec"><h3 class="cr-h">${titulo}${btn || ''}</h3>${cuerpo}</div>`;
  const nada = t => `<div class="card small muted">${t}</div>`;
  return `
  <div class="card hero"><div class="lbl">Lo que debes en total</div><div class="big num ${debo > 0 ? 'neg' : ''}">${money(debo)}</div>
    <div class="sub"><span>Tarjetas <b class="num">${money(R.deboTarjetas)}</b></span><span>Deudas <b class="num">${money(R.deboDeudas)}</b></span><span>Te deben <b class="num pos">${money(R.meDeben)}</b></span></div></div>
  <div class="cr-top-acts"><button class="btn" data-a="crNuevaTarjeta">Agregar tarjeta</button><button class="btn sec" data-a="crNuevaDeuda">Agregar deuda o préstamo</button></div>
  <div class="cr-cols">
  ${sec('Tarjetas de crédito', c.tarjetas.length ? c.tarjetas.map(tarjetaHtml).join('') : nada('Registra tu tarjeta con su cupo y sus fechas. Las compras que hagas con ella cuentan como gasto el día de la compra, y pagarla no vuelve a contar como gasto.'))}
  ${sec('Lo que debo', vivas.length ? vivas.map(d => deudaHtml(d, false)).join('') : nada(pagadas.length ? 'No debes nada ahora mismo.' : 'Aquí van los préstamos y créditos que tienes con otras personas o entidades.'))}
  ${sec('Lo que me deben', porCobrar.length ? porCobrar.map(d => deudaHtml(d, true)).join('') : nada(cobradas.length ? 'Nadie te debe nada ahora mismo.' : 'Aquí va la plata que le prestaste a alguien, para no olvidarla.'))}
  ${pagadas.length + cobradas.length ? sec('Saldadas', [...pagadas.map(d => deudaHtml(d, false)), ...cobradas.map(d => deudaHtml(d, true))].join('')) : ''}
  </div>
  <p class="small dim" style="margin:6px 4px">Prestar o recibir un préstamo no es ingreso ni gasto: solo mueve el saldo de la cuenta que elijas. Las deudas que sigan pendientes pasan al año siguiente.</p>`;
}

// ------------------------------------------------------------------ formularios
const numVal = id => { const v = $('#' + id)?.value; return v === '' || v === undefined ? null : Number(v); };
const selCuentas = (id, sel, vacio) => `<select class="field" id="${id}">${vacio ? `<option value="">${vacio}</option>` : ''}${cuentasPropias().map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
const buscar = (lista, pos) => (S.credito?.[lista] || []).find(x => x.pos === Number(pos));
const fechaInput = (id, v) => `<input class="field" id="${id}" type="date" value="${v}" min="${S.config.year}-01-01" max="${S.config.year}-12-31">`;

function sheetTarjeta(pos) {
  const t = pos != null && pos !== '' ? buscar('tarjetas', pos) : null;
  openSheet(`<h2>${t ? 'Editar tarjeta' : 'Nueva tarjeta de crédito'}</h2>
    <label>Nombre</label><input class="field" id="t-n" maxlength="40" value="${esc(t?.n || '')}" placeholder="Ej. Visa Bancolombia" autocomplete="off">
    <label>Cupo total</label><input class="field num" id="t-cupo" type="number" inputmode="numeric" value="${t?.cupo ?? ''}" placeholder="Opcional">
    <div class="grid2"><div><label>Día de corte</label><input class="field num" id="t-corte" type="number" inputmode="numeric" min="1" max="31" value="${t?.corte ?? ''}" placeholder="Ej. 15"></div>
    <div><label>Día límite de pago</label><input class="field num" id="t-pago" type="number" inputmode="numeric" min="1" max="31" value="${t?.pago ?? ''}" placeholder="Ej. 30"></div></div>
    ${t ? '' : `<label>¿Ya debes algo en ella?</label><input class="field num" id="t-deuda" type="number" inputmode="numeric" placeholder="0">
      <div class="small dim" style="margin-top:6px">Lo que debías al empezar este año. Lo que compres desde ahora regístralo eligiendo esta tarjeta como cuenta.</div>`}
    <div style="height:16px"></div><button class="btn" data-a="crGuardarTarjeta" data-pos="${t ? t.pos : ''}">Guardar</button>
    ${t ? `<div style="height:10px"></div><button class="btn danger" data-a="crBorrar" data-pos="${t.pos}">Eliminar tarjeta</button>` : ''}`,
  r => { if (!t) setTimeout(() => $('#t-n', r)?.focus(), 250); });
}

function sheetDeuda(sel) {         // sel: 'deuda' | 'cobrar' (nueva) o {pos} (editar)
  const d = sel && sel.pos != null ? (buscar('deudas', sel.pos) || buscar('cobrar', sel.pos)) : null;
  const tipo = d ? (buscar('deudas', d.pos) ? 'deuda' : 'cobrar') : (sel || 'deuda');
  openSheet(`<h2>${d ? 'Editar' : 'Nueva deuda o préstamo'}</h2>
    ${d ? '' : `<div class="seg"><button data-a="crTipoDeuda" data-k="deuda" class="${tipo === 'deuda' ? 'on' : ''}">Yo debo</button><button data-a="crTipoDeuda" data-k="cobrar" class="${tipo === 'cobrar' ? 'on' : ''}">Me deben</button></div><input type="hidden" id="d-t" value="${tipo}">`}
    <label id="d-ln">${tipo === 'deuda' ? 'A quién le debes (persona o entidad)' : 'Quién te debe'}</label><input class="field" id="d-n" maxlength="40" value="${esc(d?.n || '')}" placeholder="Ej. Papá, Banco, Juan" autocomplete="off">
    ${d ? '' : `<label>Monto</label><input class="field num" id="d-m" type="number" inputmode="numeric" placeholder="0">
      <label id="d-lc">${tipo === 'deuda' ? '¿En qué cuenta entró el dinero?' : '¿De qué cuenta salió el dinero?'}</label>${selCuentas('d-c', '', 'Ya existía antes: no mover mis cuentas')}
      <div class="small dim" style="margin-top:6px">Si eliges una cuenta, su saldo cambia en la fecha de abajo. Si ya existía antes de este año, déjalo así y el saldo arranca con ese monto.</div>
      <label>Fecha</label>${fechaInput('d-f', fechaLibro())}`}
    <div class="grid2"><div><label>Cuota mensual (opcional)</label><input class="field num" id="d-q" type="number" inputmode="numeric" value="${d?.cuota ?? ''}" placeholder="0"></div>
    <div><label>Fecha límite (opcional)</label><input class="field" id="d-l" type="date" value="${esc(d?.limite || '')}"></div></div>
    <label>Nota (opcional)</label><input class="field" id="d-o" maxlength="120" value="${esc(d?.nota || '')}" placeholder="Ej. sin intereses, se paga a fin de mes">
    <div style="height:16px"></div><button class="btn" data-a="crGuardarDeuda" data-pos="${d ? d.pos : ''}">Guardar</button>
    ${d ? `<div style="height:10px"></div><button class="btn danger" data-a="crBorrar" data-pos="${d.pos}">Eliminar</button>` : ''}`,
  r => { if (!d) setTimeout(() => $('#d-n', r)?.focus(), 250); });
}

function sheetAbono(pos) {
  const e = buscar('tarjetas', pos) || buscar('deudas', pos) || buscar('cobrar', pos); if (!e) return;
  const esT = !!buscar('tarjetas', pos), esC = !!buscar('cobrar', pos);
  const total = esT ? e.deuda : e.pendiente;
  const accion = esT ? 'Pagar la tarjeta' : esC ? 'Registrar cobro' : 'Abonar';
  const chips = [['Todo', total], e.cuota && e.cuota < total ? ['Cuota', e.cuota] : null].filter(Boolean)
    .map(([t, v]) => `<button class="chip" data-a="crLleno" data-v="${v}"><span>${t} · ${money(v)}</span></button>`).join('');
  if (!cuentasPropias().length) return toast('Primero crea una cuenta en Ajustes', true);
  openSheet(`<h2>${accion}</h2><div class="muted small" style="margin-top:-8px">${esc(e.n)} · ${esC ? 'te deben' : 'debes'} <b class="num" style="color:var(--tx)">${money(total)}</b></div>
    <label>Valor</label><input class="field num" id="a-v" type="number" inputmode="numeric" value="${total > 0 ? Math.round(total) : ''}" placeholder="0">
    ${chips ? `<div class="chips" style="margin-top:10px">${chips}</div>` : ''}
    <label>${esC ? 'Cuenta donde te lo pagaron' : 'Pagado desde la cuenta'}</label>${selCuentas('a-c', store.get('cuenta', '') || '', 'Elegir…')}
    <label>Fecha</label>${fechaInput('a-f', fechaLibro())}
    <div class="small dim" style="margin-top:8px">${esT ? 'Pagar la tarjeta mueve plata de tu cuenta a la tarjeta; no cuenta como gasto (las compras ya contaron).' : esC ? 'Sube el saldo de la cuenta y baja lo que te deben.' : 'Baja el saldo de la cuenta y lo que debes. No cuenta como gasto del mes.'}</div>
    <div style="height:16px"></div><button class="btn" data-a="crAbonoOk" data-pos="${e.pos}">${accion}</button>`, r => setTimeout(() => { const i = $('#a-v', r); i?.focus(); i?.select(); }, 250));
}

function sheetCuotas(pos) {
  const t = buscar('tarjetas', pos); if (!t) return;
  const cats = S.config.categorias;
  openSheet(`<h2>Compra a cuotas</h2><div class="muted small" style="margin-top:-8px">${esc(t.n)} · el valor completo cuenta como gasto el día de la compra</div>
    <label>Qué compraste</label><input class="field" id="q-c" maxlength="60" placeholder="Ej. Nevera, celular" autocomplete="off">
    <div class="grid2"><div><label>Valor de la compra</label><input class="field num" id="q-v" type="number" inputmode="numeric" placeholder="0"></div>
    <div><label>Número de cuotas</label><input class="field num" id="q-n" type="number" inputmode="numeric" min="2" max="60" value="12"></div></div>
    <div class="grid2"><div><label>Tasa mensual %</label><input class="field num" id="q-t" type="number" inputmode="decimal" step="0.01" min="0" value="0" placeholder="0"></div>
    <div><label>o cuota que cobra el banco</label><input class="field num" id="q-q" type="number" inputmode="numeric" placeholder="Opcional"></div></div>
    <div class="card small" id="q-prev" style="margin:12px 0 0;padding:12px 14px"></div>
    <div class="grid2"><div><label>Categoría</label><select class="field" id="q-cat">${cats.map(c => `<option>${esc(c.n)}</option>`).join('')}</select></div>
    <div><label>Fecha de la compra</label>${fechaInput('q-f', fechaLibro())}</div></div>
    <div class="small dim" style="margin-top:8px">Si hay intereses, se registran como otro gasto de la misma tarjeta para que la deuda coincida con lo que vas a pagar.</div>
    <div style="height:16px"></div><button class="btn" data-a="crCuotasOk" data-pos="${t.pos}">Registrar compra</button>`,
  r => { actualizarPrevCuotas(); setTimeout(() => $('#q-c', r)?.focus(), 250); });
}
function planCuotas() {
  const cap = numVal('q-v') || 0, n = Math.round(numVal('q-n') || 0), dada = numVal('q-q');
  if (!(cap > 0) || !(n >= 2)) return null;
  const cuota = dada > 0 ? dada : cuotaFrancesa(cap, n, numVal('q-t'));
  return { cap, n, cuota, interes: Math.max(0, Math.round((cuota * n - cap) * 100) / 100) };
}
function actualizarPrevCuotas() {
  const p = planCuotas(), el = $('#q-prev'); if (!el) return;
  el.innerHTML = !p ? '<span class="muted">Escribe el valor y las cuotas para ver cuánto pagarás cada mes.</span>'
    : `<div class="row between"><span class="muted">Cuota mensual</span><b class="num">${money(p.cuota)}</b></div>
       <div class="row between"><span class="muted">Intereses en total</span><b class="num ${p.interes > 0 ? 'neg' : ''}">${money(p.interes)}</b></div>
       <div class="row between"><span class="muted">Terminas de pagar</span><b class="num">${money(p.cuota * p.n)}</b></div>`;
}

function sheetTarjetaDet(pos) {
  const t = buscar('tarjetas', pos); if (!t) return;
  const fila = (a, b) => `<div class="row between item"><span class="muted">${a}</span><b class="num">${b}</b></div>`;
  const planes = t.planes.filter(p => !p.terminada), fin = t.planes.filter(p => p.terminada);
  const planHtml = p => `<div class="item"><div class="row between"><b>${esc(p.c)}</b><button class="pill" data-a="crPlanDel" data-id="${p.id}" aria-label="Borrar plan">Borrar</button></div>
    <div class="small muted" style="margin-top:2px">Cuota ${Math.min(p.n, p.pagadas + 1)} de ${p.n} · ${money(p.cuota)} al mes${p.interes > 0 ? ' · intereses ' + money(p.interes) : ''}</div>
    <div class="bar ok" style="margin-top:8px"><i style="width:${(p.pagadas / p.n * 100).toFixed(1)}%"></i></div>
    <div class="small muted" style="margin-top:4px">${p.terminada ? 'Terminada' : 'Faltan ' + p.restantes + ' cuotas · ' + money(p.pendiente) + ' · termina ' + fechaCorta(p.fin) + ' ' + p.fin.slice(0, 4)}</div></div>`;
  openSheet(`<h2>${esc(t.n)}</h2>
    ${fila('Debes ahora', `<span class="${t.deuda > 0 ? 'neg' : ''}">${money(t.deuda)}</span>`)}
    ${t.cupo != null ? fila('Cupo', money(t.cupo)) + fila('Disponible', money(t.disponible)) : ''}
    ${t.proxCorte ? fila('Próximo corte', fechaCorta(t.proxCorte.iso) + ' · ' + enDias(t.proxCorte.dias)) : ''}
    ${t.proxPago ? fila('Próximo pago', fechaCorta(t.proxPago.iso) + ' · ' + enDias(t.proxPago.dias)) : ''}
    <h3 class="cr-h" style="margin-top:18px">Compras a cuotas</h3>
    ${planes.length ? planes.map(planHtml).join('') : '<div class="small muted">No tienes compras a cuotas activas.</div>'}
    ${fin.length ? `<details style="margin-top:10px"><summary class="small muted">Terminadas (${fin.length})</summary>${fin.map(planHtml).join('')}</details>` : ''}
    <div class="small dim" style="margin-top:10px">El avance se cuenta por calendario: una cuota por cada mes cumplido desde la compra.</div>
    <div style="height:16px"></div><div class="cr-acts" style="margin-top:0"><button class="btn" data-a="crPagar" data-pos="${t.pos}">Pagar tarjeta</button><button class="btn sec" data-a="crCuotas" data-pos="${t.pos}">Compra a cuotas</button></div>
    <div style="height:10px"></div><button class="btn sec" data-a="crEditTarjeta" data-pos="${t.pos}">Editar tarjeta</button>`);
}

function sheetDeudaDet(pos) {
  const d = buscar('deudas', pos) || buscar('cobrar', pos); if (!d) return;
  const esC = !!buscar('cobrar', pos);
  const fila = (a, b) => `<div class="row between item"><span class="muted">${a}</span><b class="num">${b}</b></div>`;
  openSheet(`<h2>${esc(d.n)}</h2><div class="muted small" style="margin-top:-8px">${esC ? 'Dinero que te deben' : 'Deuda tuya'}</div>
    ${fila('Monto', money(d.original))}${fila(esC ? 'Cobrado' : 'Abonado', money(d.abonado))}${fila('Pendiente', `<span class="${esC ? 'pos' : d.pendiente > 0 ? 'neg' : ''}">${money(d.pendiente)}</span>`)}
    ${d.cuota ? fila('Cuota mensual', money(d.cuota)) : ''}${d.limite ? fila('Fecha límite', fechaCorta(d.limite) + (d.saldada ? '' : ' · ' + enDias(d.diasLimite))) : ''}
    ${d.nota ? `<div class="small muted" style="margin-top:8px">${esc(d.nota)}</div>` : ''}
    <div style="height:16px"></div>${d.saldada ? '' : `<button class="btn" data-a="crAbonar" data-pos="${d.pos}">${esC ? 'Registrar cobro' : 'Abonar'}</button><div style="height:10px"></div>`}
    <button class="btn sec" data-a="crEditDeuda" data-pos="${d.pos}">Editar</button>
    <div class="small dim" style="margin-top:10px">Los abonos quedan en el Historial como transferencias. Si te equivocas en uno, bórralo desde ahí.</div>`);
}

function sheetBorrarPlan(id) {
  openSheet(`<h2>¿Borrar esta compra a cuotas?</h2><div class="small muted" style="margin-top:-8px">Elige qué hacer con los gastos que registró.</div>
    <div style="height:16px"></div><button class="btn danger" data-a="crPlanDelYa" data-id="${id}" data-con="1">Borrar el plan y sus gastos</button>
    <div style="height:10px"></div><button class="btn sec" data-a="crPlanDelYa" data-id="${id}" data-con="">Borrar solo el plan (dejar los gastos)</button>
    <div style="height:10px"></div><button class="btn sec" data-a="closeSheet">Cancelar</button>`);
}

// ------------------------------------------------------------------ acciones
async function guardarEnServidor(accion, datos, textoOk) {
  try { await api(accion, datos); closeSheet(); toast(textoOk); buzz(); await recargarTodoCredito(); }
  catch (e) { toast(e.message, true); }
}

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-a]'); if (!el || !el.dataset.a.startsWith('cr')) return;
  const a = el.dataset.a, pos = el.dataset.pos;
  switch (a) {
    case 'crRecargar': S.credito = null; render(); break;
    case 'crNuevaTarjeta': sheetTarjeta(null); break;
    case 'crNuevaDeuda': sheetDeuda('deuda'); break;
    case 'crTarjetaDet': sheetTarjetaDet(pos); break;
    case 'crDeudaDet': sheetDeudaDet(pos); break;
    case 'crEditTarjeta': sheetTarjeta(pos); break;
    case 'crEditDeuda': sheetDeuda({ pos }); break;
    case 'crPagar': case 'crAbonar': sheetAbono(pos); break;
    case 'crCuotas': sheetCuotas(pos); break;
    case 'crLleno': { const i = $('#a-v'); if (i) i.value = Math.round(Number(el.dataset.v)); break; }
    case 'crTipoDeuda': {
      const t = el.dataset.k; $('#d-t').value = t;
      el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el));
      $('#d-ln').textContent = t === 'deuda' ? 'A quién le debes (persona o entidad)' : 'Quién te debe';
      $('#d-lc').textContent = t === 'deuda' ? '¿En qué cuenta entró el dinero?' : '¿De qué cuenta salió el dinero?';
      break;
    }
    case 'crGuardarTarjeta':
      guardarEnServidor('saveCard', { pos: pos === '' ? undefined : Number(pos), nombre: $('#t-n').value, cupo: numVal('t-cupo'), corte: numVal('t-corte'), pago: numVal('t-pago'), deuda: numVal('t-deuda') }, 'Tarjeta guardada ✓');
      break;
    case 'crGuardarDeuda': {
      const nuevo = pos === '';
      guardarEnServidor('saveDebt', nuevo
        ? { tipo: $('#d-t').value, nombre: $('#d-n').value, monto: numVal('d-m'), cuenta: $('#d-c').value, fecha: $('#d-f').value, id: uid(), cuota: numVal('d-q'), limite: $('#d-l').value, nota: $('#d-o').value }
        : { pos: Number(pos), nombre: $('#d-n').value, cuota: numVal('d-q'), limite: $('#d-l').value, nota: $('#d-o').value }, 'Guardado ✓');
      break;
    }
    case 'crAbonoOk':
      guardarEnServidor('payCredit', { pos: Number(pos), monto: numVal('a-v'), cuenta: $('#a-c').value, fecha: $('#a-f').value, id: uid() }, 'Registrado ✓');
      break;
    case 'crCuotasOk': {
      const p = planCuotas(), dada = numVal('q-q');
      guardarEnServidor('addInstallment', { tarjeta: buscar('tarjetas', pos).n, concepto: $('#q-c').value, categoria: $('#q-cat').value, capital: numVal('q-v'), cuotas: numVal('q-n'), tasa: numVal('q-t') || 0, cuota: dada > 0 ? dada : undefined, fecha: $('#q-f').value, id: uid() },
        p ? 'Compra registrada · cuota de ' + money(p.cuota) : 'Compra registrada ✓');
      break;
    }
    case 'crBorrar': guardarEnServidor('delCredit', { pos: Number(pos) }, 'Eliminado'); break;
    case 'crPlanDel': sheetBorrarPlan(el.dataset.id); break;
    case 'crPlanDelYa': guardarEnServidor('delInstallment', { id: Number(el.dataset.id), conMovs: !!el.dataset.con }, 'Plan borrado'); break;
  }
});
document.addEventListener('input', ev => { if (ev.target.id && /^q-[vntq]$/.test(ev.target.id)) actualizarPrevCuotas(); });
