import { nuevaBase } from './d1shim.mjs';
import worker from '../src/index.js';

export function nuevoEntorno() {
  const DB = nuevaBase();
  return { DB, PEPPER: 'pimienta-de-prueba-0123456789', ASSETS: { fetch: async () => new Response('estatico') } };
}
export const AK = c => c.repeat(64).slice(0, 64);

export function cliente(env, ip = '1.1.1.1') {
  const c = { token: null };
  c.post = async (ruta, body, extra = {}) => {
    const h = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...extra };
    if (c.token) h.Authorization = 'Bearer ' + c.token;
    const r = await worker.fetch(new Request('https://f.test' + ruta, { method: 'POST', headers: h, body: JSON.stringify(body || {}) }), env);
    return { status: r.status, ...(await r.json()) };
  };
  c.api = (action, data = {}) => c.post('/api', { action, ...data });
  c.registrar = async (email, ak) => { const r = await c.post('/api/auth/register', { email, ak }); if (r.token) c.token = r.token; return r; };
  c.entrar = async (email, ak) => { const r = await c.post('/api/auth/login', { email, ak }); if (r.token) c.token = r.token; return r; };
  return c;
}
