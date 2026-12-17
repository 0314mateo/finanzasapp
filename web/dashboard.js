// Dashboard: la vista general de todo (patrimonio, año, categorías, metas, deudas y lo que viene).
// Junta lo que ya calcula el servidor (año, cuentas, crédito y el mes actual); no guarda nada propio.


async function loadDash() {
  if (!S.config || S.dashBusy) return;
  if (S.cfg?.demo) {
    S.year = S.year || DEMO.year;
    S.dash = { year: DEMO.year, cuentas: DEMO.cuentas, credito: DEMO_CREDITO(), mes: S.months[S.config.mesActual] || S.months[S.mes] };
    render(); return;
  }
  S.dashBusy = true;
  try {
    const conCuentas = !!S.config.cuentasListas;
    const [y, c, cr, m] = await Promise.all([api('year'), conCuentas ? api('accounts') : null, api('credit').catch(() => null), api('month', { mes: S.config.mesActual })]);
    S.year = y.year; S.offline = false;
    S.dash = { year: y.year, cuentas: c ? c.cuentas : null, credito: cr ? cr.credito : null, mes: m.month }; S.dashCache = S.dash;
    store.set('dashc', { anio: S.config.year, d: S.dash });
  } catch (e) { S.offline = !!e.network; if (!S.dashCache) toast(e.message, true); S.dash = S.dashCache || S.dash || { error: true }; }
  S.dashBusy = false;
  if (S.view === 'dashboard') render();
}

const diasHasta = iso => Math.round((new Date(iso + 'T00:00:00') - new Date(todayIso() + 'T00:00:00')) / 864e5);

// lo que viene: fijos pendientes del mes, cortes y pagos de tarjeta, fechas límite de deudas y préstamos
function proximosHtml(d) {
  const L = [], yr = S.config.year, m = d.mes;
  let sinDia = 0, sinDiaV = 0;
  if (m && S.config.mesActual === m.mes) {
    (m.fijos || []).filter(f => f.estado !== 'Pagado').forEach(f => {
      if (!f.dia) { sinDia++; sinDiaV += f.p; return; }
      L.push({ t: f.c, s: 'Gasto fijo · ' + f.cat, iso: fechaDeDia(yr, MESES.indexOf(m.mes), f.dia), v: f.p, k: 'fijos', tipo: 'fijo' });
    });
  }
  (d.credito?.tarjetas || []).forEach(t => {
    if (t.proxPago && t.deuda > 0) L.push({ t: 'Pago de ' + t.n, s: 'Tarjeta de crédito', iso: t.proxPago.iso, v: t.deuda, k: 'credito', tipo: 'pago' });
    if (t.proxCorte) L.push({ t: 'Corte de ' + t.n, s: 'Tarjeta de crédito', iso: t.proxCorte.iso, v: null, k: 'credito', tipo: 'corte' });
  });
  (d.credito?.deudas || []).filter(x => !x.saldada && x.limite).forEach(x => L.push({ t: x.n, s: 'Fecha límite de tu deuda', iso: x.limite, v: x.pendiente, k: 'credito', tipo: 'pago' }));
  (d.credito?.cobrar || []).filter(x => !x.saldada && x.limite).forEach(x => L.push({ t: x.n, s: 'Fecha límite para cobrar', iso: x.limite, v: x.pendiente, k: 'credito', tipo: 'cobro' }));
  L.forEach(x => { x.dias = diasHasta(x.iso); });
  const lista = L.filter(x => x.dias <= 45).sort((a, b) => a.dias - b.dias).slice(0, 8);
  const color = { fijo: 'var(--warn)', pago: 'var(--bad)', corte: 'var(--aho)', cobro: 'var(--ing)' };
  return `<div class="card"><h3>Lo que viene <span>próximos 45 días</span></h3>
    ${lista.map(x => `<button class="mv" data-a="tab" data-k="${x.k}"><span class="ic"><i class="dot" style="background:${color[x.tipo]};width:11px;height:11px"></i></span>
      <div class="grow"><div class="t ell">${esc(x.t)}</div><div class="small muted ell">${esc(x.s)} · ${fechaCorta(x.iso)} · <span class="${x.dias < 0 ? 'neg' : ''}">${x.dias < 0 && x.tipo !== 'corte' ? 'vencido ' + enDias(x.dias) : enDias(x.dias)}</span></div></div>
      ${x.v != null ? `<div class="a num">${money(x.v)}</div>` : ''}</button>`).join('') || '<div class="small muted">No tienes nada por vencer en las próximas semanas.</div>'}
    ${sinDia ? `<div class="small dim" style="margin-top:8px">Además ${sinDia} gasto${sinDia > 1 ? 's' : ''} fijo${sinDia > 1 ? 's' : ''} sin día de pago (${money(sinDiaV)}).</div>` : ''}</div>`;
}

function vDashboard() {
  if (!S.dash && S.dashCache) loadDash();                       // se ve lo último y se renueva por detrás
  const d = S.dash || S.dashCache;
  if (!d) { loadDash(); return '<div class="sk"></div><div class="sk"></div><div class="sk"></div>'; }
  if (d.error) return `<div class="empty">No se pudo armar el dashboard.<br><button class="pill" data-a="dashRecargar" style="margin-top:10px">Reintentar</button></div>`;
  const y = d.year, k = y.kpi, m = d.mes, c = d.cuentas, cr = d.credito;
  const propias = c ? c.lista.filter(a => !a.tipo || a.tipo === 'cuenta') : [];
  const enCuentas = c ? propias.reduce((t, a) => t + a.saldo, 0) + c.sin.saldo : 0;
  const debo = cr ? cr.resumen.deboTarjetas + cr.resumen.deboDeudas : 0, meDeben = cr ? cr.resumen.meDeben : 0;
  const neto = c ? c.total.saldo : null;
  const ms = y.meses.slice((y.inicioN || 1) - 1);
  const cats = [...y.cats].filter(x => x.real > 0).sort((a, b) => b.real - a.real);
  const totCat = cats.reduce((t, x) => t + x.real, 0);
  const items = cats.slice(0, 6).map(x => ({ n: x.n, v: x.real, c: x.n === 'Sin clasificar' ? '#5d6575' : catColor(x.n) }));
  const resto = totCat - items.reduce((t, x) => t + x.v, 0);
  if (resto > 1) items.push({ n: 'Otras', v: resto, c: '#5d6575' });
  const mk = m?.kpi;

  // lo principal: lo que te va quedando mes a mes (saldos iniciales + lo que queda de cada mes, sin cortarse entre años)
  const dispAhora = mk && mk.saldoAhora !== undefined ? mk.saldoAhora : k.disponible;
  const libreAhora = mk && mk.libreAhora !== undefined ? mk.libreAhora : k.libre;
  const hero = `<div class="card hero"><div class="lbl">Disponible ahora</div><div class="big num ${dispAhora < 0 ? 'neg' : ''}">${money(dispAhora)}</div>
      <div class="sub">${mk ? `<span>Este mes <b class="num ${mk.disponible < 0 ? 'neg' : ''}">${money(mk.disponible)}</b></span>` : ''}<span>Libre tras fijos pendientes <b class="num ${libreAhora < 0 ? 'neg' : ''}">${money(libreAhora)}</b></span>${mk ? `<span>Fijos pendientes <b class="num">${money(mk.pendientes)}</b></span>` : ''}</div></div>
    ${neto !== null && !S.cfg?.demo ? '<div style="margin:-4px 2px 12px"><button class="pill" data-a="cuadre">¿Por qué no coincide con mis cuentas?</button></div>' : ''}`;
  // patrimonio: todo lo tuyo (cuentas + lo que te deben − lo que debes), más abajo
  const patrimonioCard = neto !== null ? `<div class="card"><h3>Patrimonio <span>neto</span></h3>
      <div class="row between"><span class="muted">Patrimonio neto</span><b class="num ${neto < 0 ? 'neg' : ''}" style="font-size:18px">${money(neto)}</b></div>
      <div class="item row between"><span>En cuentas</span><b class="num ${enCuentas < 0 ? 'neg' : ''}">${money(enCuentas)}</b></div>
      ${cr ? `<div class="item row between"><span>Te deben</span><b class="num pos">${money(meDeben)}</b></div><div class="item row between"><span>Debes</span><b class="num ${debo > 0 ? 'neg' : ''}">${money(debo)}</b></div>` : ''}</div>` : '';

  const esteMes = mk ? `<div class="card"><h3>Este mes · ${esc(m.mes)} <button class="pill" data-a="tab" data-k="resumen">Ver detalle</button></h3>
      <div class="row between"><span class="muted">Gastado</span><b class="num">${money(mk.gastado)}</b></div>
      <div class="bar ${barClass(m.totalPres > 0 ? m.totalReal / m.totalPres : 0)}" style="margin:8px 0 6px"><i style="width:${clamp(m.totalPres > 0 ? m.totalReal / m.totalPres : 0, 0, 1) * 100}%"></i></div>
      <div class="small muted">${pct(m.totalPres > 0 ? m.totalReal / m.totalPres : 0)} del presupuesto de ${short(m.totalPres)}</div>
      <div class="grid2" style="margin-top:12px"><div class="stat"><div class="k">Ingresos</div><div class="v num">${short(mk.ingReal)}</div></div><div class="stat"><div class="k">Ahorro</div><div class="v num">${short(mk.ahorro)}</div></div></div></div>` : '';

  const deudasCard = cr && (cr.tarjetas.length || cr.deudas.length || cr.cobrar.length) ? `<div class="card"><h3>Tarjetas y deudas <button class="pill" data-a="tab" data-k="credito">Ver todo</button></h3>
      ${cr.tarjetas.map(t => `<div class="item"><div class="row between"><b style="font-weight:600">${esc(t.n)}</b><span class="num ${t.deuda > 0 ? 'neg' : ''}">${money(t.deuda)}</span></div>
        ${t.cupo != null ? `<div class="bar ${barClass(t.uso || 0)}" style="margin:8px 0 4px"><i style="width:${clamp(t.uso || 0, 0, 1) * 100}%"></i></div><div class="small muted">Usas ${pct(t.uso || 0)} del cupo · disponible ${short(t.disponible)}</div>` : ''}</div>`).join('')}
      ${cr.deudas.filter(x => !x.saldada).map(x => `<div class="item"><div class="row between"><b style="font-weight:600">${esc(x.n)}</b><span class="num neg">${money(x.pendiente)}</span></div>
        <div class="bar ok" style="margin:8px 0 4px"><i style="width:${clamp(x.pct, 0, 1) * 100}%"></i></div><div class="small muted">Llevas ${pct(x.pct)} pagado</div></div>`).join('')}
      ${cr.cobrar.filter(x => !x.saldada).map(x => `<div class="item"><div class="row between"><b style="font-weight:600">${esc(x.n)} <span class="small muted">te debe</span></b><span class="num pos">${money(x.pendiente)}</span></div></div>`).join('')}</div>` : '';

  const cuentasCard = c && propias.length ? `<div class="card"><h3>Cuentas <button class="pill" data-a="tab" data-k="cuentas">Ver todo</button></h3>
      ${propias.map(a => `<div class="item row between"><span>${esc(a.n)}</span><b class="num ${a.saldo < 0 ? 'neg' : ''}">${money(a.saldo)}</b></div>`).join('')}</div>` : '';

  const metasCard = y.metas.length ? `<div class="card"><h3>Metas de ahorro <span>${pct(k.cumplimiento)}</span></h3>
      ${y.metas.map(g => `<div class="item"><div class="row between"><b style="font-weight:600">${esc(g.n)}</b><span class="num small muted">${short(g.acum)} / ${short(g.obj)}</span></div>
        <div class="bar aho" style="margin:8px 0 0"><i style="width:${clamp(g.pct, 0, 1) * 100}%"></i></div></div>`).join('')}</div>` : '';

  const catCard = `<div class="card"><h3>Gasto por categoría <span>acumulado del año</span></h3>
      ${totCat > 0 ? `${donut(items, totCat, 'Gastado')}<div style="margin-top:12px">${items.map(x => `<div class="row between" style="padding:5px 0"><span class="row" style="gap:8px"><i class="dot" style="background:${x.c}"></i>${esc(x.n)}</span><span class="num small"><b>${money(x.v)}</b> <span class="muted">${pct(x.v / totCat)}</span></span></div>`).join('')}</div>` : '<div class="small muted">Aún no hay gastos registrados este año.</div>'}</div>`;

  return `${hero}
  <div class="grid2 stats4" style="margin-bottom:12px">
    <div class="stat"><div class="k">Ingresos del año</div><div class="v num">${short(k.ingReal)}</div><div class="s">de ${short(k.ingPres)} presup.</div></div>
    <div class="stat"><div class="k">Gastos del año</div><div class="v num">${short(k.gastReal)}</div><div class="s">ejecución ${pct(k.ejec)}</div></div>
    <div class="stat"><div class="k">Ahorro del año</div><div class="v num">${short(k.ahReal)}</div><div class="s">tasa ${pct(k.tasaAhorro, 1)}</div></div>
    <div class="stat"><div class="k">Quedó en el año</div><div class="v num ${(k.disponible - k.saldoIni) < 0 ? 'neg' : ''}">${short(k.disponible - k.saldoIni)}</div><div class="s">hasta ${esc(y.corte)}</div></div></div>
  <div class="cols"><div class="col">
    ${proximosHtml(d)}
    ${esteMes}
    <div class="card"><h3>Mes a mes <span class="row" style="gap:10px"><span><i class="dot" style="background:var(--ing)"></i> Ingresos</span><span><i class="dot" style="background:var(--gas)"></i> Gastos</span><span><i class="dot" style="background:var(--aho)"></i> Ahorro</span></span></h3>
      ${groupedBars(ms, ['ingReal', 'gastReal', 'ahReal'], ['var(--ing)', 'var(--gas)', 'var(--aho)'], ['Ingresos', 'Gastos', 'Ahorro'])}</div>
  </div><div class="col">
    ${patrimonioCard}${deudasCard}${cuentasCard}${metasCard}${catCard}
  </div></div>`;
}

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-a]'); if (!el || el.dataset.a !== 'dashRecargar') return;
  S.dash = null; render();
});
