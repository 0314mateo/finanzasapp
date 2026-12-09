// Cuentas y sesiones.
// La contraseña NUNCA llega al servidor: el celular la convierte (PBKDF2, 310.000 vueltas) en una «clave derivada» (ak) y solo envía esa.
// El servidor guarda HMAC(PEPPER, ak): rápido de verificar (el plan gratis de Cloudflare solo da 10 ms de CPU por petición)
// y, aun si alguien robara la base de datos, sin el PEPPER (un secreto que vive aparte) no podría probar contraseñas.
import { Fallo, fallo } from './db.js';
import { hoy } from './calc.js';

const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmac(clave, dato) {
  const k = await crypto.subtle.importKey('raw', enc.encode(clave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(dato)));
}
function iguales(a, b) {                              // comparación de tiempo constante
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const aleatorio = n => hex(crypto.getRandomValues(new Uint8Array(n)));

const SESION_DIAS = 90;
const MAX_FALLOS = 8, VENTANA = 15 * 60;              // 8 intentos fallidos cada 15 minutos (por correo y por IP)
const REGISTROS_POR_HORA = 6;

export function validarEmail(e) {
  const v = String(e || '').trim().toLowerCase();
  if (v.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) fallo('Escribe un correo válido');
  return v;
}
function validarAk(ak) {
  if (typeof ak !== 'string' || !/^[0-9a-f]{64}$/.test(ak)) fallo('Clave no válida');
  return ak;
}
function pepper(env) {
  if (!env.PEPPER || String(env.PEPPER).length < 16) fallo('El servidor no está terminado de configurar (falta el secreto PEPPER)');
  return String(env.PEPPER);
}

async function contar(db, k) {
  const r = await db.prepare('SELECT n, t FROM auth_fail WHERE k = ?').bind(k).first();
  const ahora = Math.floor(Date.now() / 1000);
  return r && ahora - r.t < VENTANA ? r.n : 0;
}
async function sumar(db, k) {
  const ahora = Math.floor(Date.now() / 1000);
  await db.prepare('INSERT INTO auth_fail (k, n, t) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN ? - t >= ? THEN 1 ELSE n + 1 END, t = CASE WHEN ? - t >= ? THEN ? ELSE t END')
    .bind(k, ahora, ahora, VENTANA, ahora, VENTANA, ahora).run();
}

async function crearSesion(db, uid) {
  const token = aleatorio(32);
  const ahora = Math.floor(Date.now() / 1000);
  await db.batch([                                     // limpieza barata de lo vencido
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(uid, ahora),
    db.prepare('DELETE FROM auth_fail WHERE t < ?').bind(ahora - 86400)
  ]);
  await db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), uid, ahora, ahora + SESION_DIAS * 86400).run();
  return token;
}

// categorías, cuentas y metas con las que empieza una persona nueva (después el asistente las ajusta)
const INICIO = {
  cats: [['Transporte', 0], ['Moto', 0], ['Facturas', 0], ['Casa', 0], ['Streaming', 0], ['Entretenimiento', 1], ['Personal', 1], ['Salud', 0], ['Ropa', 0], ['Estudio', 0], ['Deporte', 0], ['Otros', 0]],
  cuentas: ['Efectivo', 'Banco', 'Billetera digital'],
  metas: ['Fondo de emergencia', 'Meta de ahorro 2']
};

export async function registrar(env, body, ip) {
  if (env.REGISTRO === 'cerrado') fallo('El registro está cerrado');
  if (env.CODIGO_INVITACION && String(body.codigo || '').trim() !== String(env.CODIGO_INVITACION)) fallo('Código de invitación incorrecto');
  const db = env.DB;
  const email = validarEmail(body.email), ak = validarAk(body.ak);
  const H = pepper(env);
  const kIp = 'r:' + ip;
  if ((await contar(db, kIp)) >= REGISTROS_POR_HORA) throw new Fallo('Demasiados registros desde esta conexión; inténtalo más tarde');
  const ya = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  await sumar(db, kIp);
  if (ya) fallo('Ese correo ya tiene una cuenta. Inicia sesión.');
  const ahora = Math.floor(Date.now() / 1000);
  const r = await db.prepare('INSERT INTO users (email, ak_hash, created_at) VALUES (?, ?, ?)').bind(email, await hmac(H, ak), ahora).run();
  const uid = r.meta.last_row_id;
  const tz = 'America/Bogota';
  const lb = (await db.prepare("INSERT INTO libros (user_id, year, inicio, asistente, tz) VALUES (?, ?, 1, 'pendiente', ?)").bind(uid, hoy(tz).y, tz).run()).meta.last_row_id;
  await db.batch([
    ...INICIO.cats.map((c, i) => db.prepare('INSERT INTO cats (libro, pos, name, ocio) VALUES (?, ?, ?, ?)').bind(lb, i, c[0], c[1])),
    ...INICIO.cuentas.map((c, i) => db.prepare('INSERT INTO cuentas (libro, pos, name, ini) VALUES (?, ?, ?, 0)').bind(lb, i, c)),
    ...INICIO.metas.map((c, i) => db.prepare('INSERT INTO metas (libro, pos, name, obj) VALUES (?, ?, ?, NULL)').bind(lb, i, c))
  ]);
  return { ok: true, token: await crearSesion(db, uid), email };
}

export async function entrar(env, body, ip) {
  const db = env.DB;
  const email = validarEmail(body.email), ak = validarAk(body.ak);
  const H = pepper(env);
  const kE = 'e:' + email, kI = 'i:' + ip;
  if ((await contar(db, kE)) >= MAX_FALLOS || (await contar(db, kI)) >= MAX_FALLOS * 3) {
    return { ok: false, error: 'demasiados_intentos' };
  }
  const u = await db.prepare('SELECT id, ak_hash FROM users WHERE email = ?').bind(email).first();
  const esperado = await hmac(H, ak);
  if (!u || !iguales(u.ak_hash, esperado)) {
    await sumar(db, kE); await sumar(db, kI);
    return { ok: false, error: 'Correo o contraseña incorrectos' };
  }
  await db.prepare('DELETE FROM auth_fail WHERE k = ?').bind(kE).run();
  return { ok: true, token: await crearSesion(db, u.id), email };
}

export async function usuarioDe(env, request) {
  const h = request.headers.get('Authorization') || '';
  const m = /^Bearer ([0-9a-f]{64})$/.exec(h);
  if (!m) return null;
  const r = await env.DB.prepare('SELECT user_id AS uid, expires_at AS exp FROM sessions WHERE token_hash = ?').bind(await sha256(m[1])).first();
  if (!r || r.exp < Math.floor(Date.now() / 1000)) return null;
  return { uid: r.uid, token: m[1] };
}

export async function salir(env, sesion) {
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(sesion.token)).run();
  return { ok: true };
}

export async function cambiarClave(env, sesion, body) {
  const H = pepper(env), db = env.DB;
  const actual = validarAk(body.ak), nueva = validarAk(body.nak);
  const u = await db.prepare('SELECT ak_hash FROM users WHERE id = ?').bind(sesion.uid).first();
  if (!u || !iguales(u.ak_hash, await hmac(H, actual))) fallo('La contraseña actual no es correcta');
  await db.batch([
    db.prepare('UPDATE users SET ak_hash = ? WHERE id = ?').bind(await hmac(H, nueva), sesion.uid),
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').bind(sesion.uid, await sha256(sesion.token))
  ]);
  return { ok: true };
}

export async function borrarCuenta(env, sesion, body) {
  const H = pepper(env), db = env.DB;
  const ak = validarAk(body.ak);
  const u = await db.prepare('SELECT ak_hash FROM users WHERE id = ?').bind(sesion.uid).first();
  if (!u || !iguales(u.ak_hash, await hmac(H, ak))) fallo('La contraseña no es correcta');
  await db.prepare('DELETE FROM users WHERE id = ?').bind(sesion.uid).run();     // borra en cascada todos sus datos
  return { ok: true };
}
