// Genera un escenario realista, lo pasa por el servidor (importar) y guarda lo que el servidor calcula.
import { writeFileSync } from 'node:fs';
import { nuevoEntorno, cliente, AK } from '../helpers.mjs';
import { cargarTodo } from '../../src/db.js';
import { leerMes, leerAnio, leerCuentas, leerConfig } from '../../src/calc.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const Y = 2026;
const cats = ['Transporte', 'Moto', 'Facturas', 'Casa', 'Streaming', 'Entretenimiento', 'Personal', 'Salud', 'Ropa', 'Estudio', 'Deporte', 'Otros'].map(n => ({ n, ocio: n === 'Entretenimiento' || n === 'Personal' }));
const data = {
  year: Y, inicio: 'Octubre', asistente: 'hecho', cats,
  cuentas: [{ n: 'Efectivo', ini: 100000 }, { n: 'Banco', ini: 500000 }, { n: 'Billetera digital', ini: 0 }],
  metas: [{ n: 'Fondo de emergencia', obj: null }, { n: 'Vacaciones', obj: 2400000 }],
  meses: []
};
const f = (m, d) => Y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
for (let k = 1; k <= 12; k++) {
  const activo = k >= 9;                                  // septiembre queda antes del mes de inicio
  const m = { mes: MESES[k - 1], catPlan: {}, metaPlan: {}, ocio: k === 12 ? 250000 : null, fijos: [], ingresos: [], movs: [] };
  if (activo) {
    m.catPlan = { Casa: 300000, Entretenimiento: 200000, Personal: 100000 };
    m.metaPlan = { 'Fondo de emergencia': { p: 500000, r: k <= 11 ? 500000 : 0, cuenta: k <= 11 ? 'Banco' : '' }, Vacaciones: { p: 200000, r: k === 10 ? 150000 : k === 11 ? 220000 : 0, cuenta: k <= 11 ? 'Efectivo' : '' } };
    m.ingresos = [{ c: 'Sueldo', p: 3000000, r: k <= 11 ? 3000000 : null, cuenta: 'Banco' }, { c: 'Extra', p: 0, r: k === 11 ? 150000 : null, cuenta: '' }];
    m.fijos = [
      { c: 'Arriendo', p: 1000000, cat: 'Casa', dia: 5, estado: k <= 11 ? 'Pagado' : 'Pendiente', real: k === 10 ? 1050000 : null, cuenta: 'Banco' },
      { c: 'Internet', p: 90000, cat: 'Facturas', dia: 8, estado: k === 10 ? 'Pagado' : 'Pendiente', real: null, cuenta: '' },
      { c: 'Gimnasio', p: 80000, cat: 'Deporte', dia: 1, estado: 'Pagado', real: 75000, cuenta: 'Efectivo' },
      { c: 'Seguro viejo', p: 40000, cat: 'Inventada', dia: 20, estado: 'Pendiente', real: null, cuenta: '' }
    ];
    m.movs = [
      { id: 'a' + k, c: 'Mercado', v: 180000 + k * 1000, cat: 'Casa', f: f(k, 6), cuenta: 'Banco', tipo: 'Gasto', destino: '', ahorro: null },
      { id: 'b' + k, c: 'Cine', v: 90000, cat: 'Entretenimiento', f: f(k, 12), cuenta: 'Efectivo', tipo: 'Gasto', destino: '', ahorro: null },
      { id: 'c' + k, c: 'Cena', v: k === 10 ? 350000 : 120000, cat: 'Personal', f: f(k, 15), cuenta: '', tipo: 'Gasto', destino: '', ahorro: null },
      { id: 'd' + k, c: 'Bus', v: 45000, cat: 'Transporte', f: f(k, 3), cuenta: 'Billetera digital', tipo: 'Gasto', destino: '', ahorro: null },
      { id: 'e' + k, c: 'Retiro', v: 50000, cat: 'Otros', f: f(k, 4), cuenta: 'Banco', tipo: 'Transferencia', destino: 'Efectivo', ahorro: null },
      { id: 'g' + k, c: 'Ahorro: Vacaciones (desde Banco)', v: 70000, cat: 'Otros', f: f(k, 20), cuenta: '', tipo: 'Transferencia', destino: 'Billetera digital', ahorro: null }
    ];
    if (k === 11) {
      m.movs.push({ id: 'h11', c: 'Reparación', v: 120000, cat: 'Casa', f: f(11, 22), cuenta: '', tipo: 'Gasto', destino: '', ahorro: 0 });
      m.metaPlan['Fondo de emergencia'].r -= 120000;      // el gasto pagado con ahorro baja lo aportado a la meta
    }
  }
  data.meses.push(m);
}
writeFileSync(new URL('./escenario.json', import.meta.url), JSON.stringify(data, null, 1));

const env = nuevoEntorno();
const c = cliente(env);
await c.registrar('t@x.co', AK('a'));
const r = await c.post('/api', { action: 'import', data }, { 'X-Importar': '1' });
if (!r.ok) throw new Error(JSON.stringify(r));
const D = await cargarTodo(env.DB, 1);
const ahora = new Date('2026-11-15T17:00:00Z');
const out = { config: leerConfig(D, ahora), meses: MESES.map((_, i) => leerMes(D, i + 1)), anio: leerAnio(D, ahora), cuentas: leerCuentas(D) };
writeFileSync(new URL('./js_out.json', import.meta.url), JSON.stringify(out, null, 1));
console.log('escenario listo:', r.movimientos, 'movimientos');
