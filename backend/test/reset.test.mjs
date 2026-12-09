import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { nuevoEntorno, cliente } from './helpers.mjs';

test('reset-clave.mjs produce un hash que el servidor acepta', async () => {
  const env = nuevoEntorno();
  // la persona se registra con una contraseña; la olvida; el administrador le pone una temporal
  const email = 'ana@x.co';
  const derivar = (clave) => execFileSync('node', ['-e', `
    const e=new TextEncoder(),h=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
    crypto.subtle.importKey('raw',e.encode(${JSON.stringify(clave)}),'PBKDF2',false,['deriveBits']).then(k=>crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:310000,salt:e.encode('finanzas-v1|${email}')},k,256)).then(b=>console.log(h(b)))`]).toString().trim();
  const c = cliente(env);
  assert.ok((await c.registrar(email, derivar('LaQueOlvide123'))).ok);
  const out = execFileSync('node', ['scripts/reset-clave.mjs', email, 'Temporal12345'], { env: { ...process.env, PEPPER: env.PEPPER }, cwd: new URL('../..', import.meta.url).pathname }).toString();
  const sql = /--command "(.*)"/s.exec(out)[1];
  for (const s of sql.split(';').map(x => x.trim()).filter(Boolean)) env.DB.raw.exec(s);
  assert.equal((await cliente(env).entrar(email, derivar('LaQueOlvide123'))).status, 401);
  assert.ok((await cliente(env).entrar(email, derivar('Temporal12345'))).ok);
});
