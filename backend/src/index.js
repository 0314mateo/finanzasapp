// Punto de entrada del Worker de Cloudflare.
//   /api/auth/*  registro, entrada, salida, cambio de contraseña, borrar cuenta
//   /api         acciones de la app (mismo contrato que tenía Apps Script)
//   cualquier otra ruta: la app web (archivos estáticos de la carpeta web/)
import { Fallo } from './db.js';
import { despachar } from './actions.js';
import { registrar, entrar, usuarioDe, salir, cambiarClave, borrarCuenta } from './auth.js';

const JSON_HDR = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const resp = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: JSON_HDR });

async function leerJson(request, max) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > max) throw new Fallo('El envío es demasiado grande');
  const t = await request.text();
  if (t.length > max) throw new Fallo('El envío es demasiado grande');
  try { return JSON.parse(t); } catch { throw new Fallo('Petición inválida'); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const ruta = url.pathname;
    if (!(ruta === '/api' || ruta.startsWith('/api/'))) return env.ASSETS.fetch(request);
    const ip = request.headers.get('CF-Connecting-IP') || 'desconocida';
    try {
      if (ruta === '/api/health') return resp({ ok: true, app: 'Finanzas' });
      if (request.method !== 'POST') return resp({ ok: false, error: 'Método no permitido' }, 405);

      if (ruta === '/api/auth/register') return resp(await registrar(env, await leerJson(request, 4000), ip));
      if (ruta === '/api/auth/login') {
        const r = await entrar(env, await leerJson(request, 4000), ip);
        return resp(r, r.error === 'demasiados_intentos' ? 429 : r.ok ? 200 : 401);
      }

      const sesion = await usuarioDe(env, request);
      if (!sesion) return resp({ ok: false, error: 'unauthorized' }, 401);

      if (ruta === '/api/auth/logout') return resp(await salir(env, sesion));
      if (ruta === '/api/auth/password') return resp(await cambiarClave(env, sesion, await leerJson(request, 4000)));
      if (ruta === '/api/auth/delete') return resp(await borrarCuenta(env, sesion, await leerJson(request, 4000)));
      if (ruta !== '/api') return resp({ ok: false, error: 'No existe' }, 404);

      const req = await leerJson(request, req0(request));
      return resp(await despachar(env, sesion.uid, req, new Date()));
    } catch (e) {
      if (e instanceof Fallo) return resp({ ok: false, error: e.message });
      console.error('error', e && e.stack ? e.stack : e);
      return resp({ ok: false, error: 'Error del servidor. Inténtalo de nuevo.' }, 500);
    }
  }
};

// el envío de importación puede ser grande (todo el historial); el resto de acciones son pequeñas
function req0(request) { return request.headers.get('X-Importar') === '1' ? 1_800_000 : 60_000; }
