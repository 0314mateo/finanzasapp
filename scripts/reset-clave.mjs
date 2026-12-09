#!/usr/bin/env node
// Restablece la contraseña de una persona que la olvidó. Lo ejecuta quien administra el servidor.
//
//   PEPPER='el-mismo-secreto-que-pusiste-en-GitHub' node scripts/reset-clave.mjs persona@correo.com 'ContraseñaTemporal123'
//
// Imprime el comando que hay que correr para aplicar el cambio en la base de datos (sus datos no se tocan).
// Después la persona entra con la contraseña temporal y la cambia en Ajustes → Cambiar contraseña.
import { webcrypto as crypto } from 'node:crypto';

const [email0, clave] = process.argv.slice(2);
const pepper = process.env.PEPPER;
if (!email0 || !clave || !pepper) {
  console.error('Uso: PEPPER=… node scripts/reset-clave.mjs correo@ejemplo.com "ContraseñaTemporal123"');
  process.exit(1);
}
if (clave.length < 8) { console.error('La contraseña temporal debe tener al menos 8 caracteres.'); process.exit(1); }
const email = email0.trim().toLowerCase();
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

// idéntico a lo que hace la app en el celular (ver web/cuenta.js, ctDerivar)
const base = await crypto.subtle.importKey('raw', enc.encode(clave.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
const ak = hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 310000, salt: enc.encode('finanzas-v1|' + email) }, base, 256));
// idéntico a lo que hace el servidor (ver backend/src/auth.js)
const k = await crypto.subtle.importKey('raw', enc.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
const guardado = hex(await crypto.subtle.sign('HMAC', k, enc.encode(ak)));

const sql = `UPDATE users SET ak_hash = '${guardado}' WHERE email = '${email.replace(/'/g, "''")}'; DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = '${email.replace(/'/g, "''")}');`;
console.log('\nCorre este comando (aplica el cambio en tu base de datos real):\n');
console.log(`npx wrangler d1 execute finanzas --remote --command "${sql}"\n`);
