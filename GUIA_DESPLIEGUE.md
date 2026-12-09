# Guía de despliegue · Finanzas en Cloudflare (gratis) + GitHub

Esto se hace **una sola vez** (unos 30 minutos). Después, para actualizar la app solo subes los cambios a GitHub y se publican solos.
Todo lo de aquí usa los planes gratuitos; **no hay que poner tarjeta de crédito**.

> Qué probé y qué no: el servidor y la app los probé en mi entorno con el mismo motor de Cloudflare (`wrangler dev`, misma base D1 en local),
> en un navegador real y contra los números de tu hoja de Excel. Lo que **no** pude probar es el despliegue en *tu* cuenta de Cloudflare,
> porque requiere tus accesos. Si algún paso no coincide con lo que ves en pantalla (Cloudflare cambia los nombres de los menús de vez en cuando),
> mándame una captura y lo ajustamos.

## Lo que necesitas
- Tu cuenta de **GitHub** y el repositorio donde ya tienes la app (o uno nuevo).
- Una cuenta gratuita de **Cloudflare** (https://dash.cloudflare.com/sign-up).

## Paso 1 · Crear la base de datos
1. En Cloudflare: **Storage & Databases → D1 SQL Database → Create database**.
2. Nombre: `finanzas` (exactamente así). Ubicación: la que sugiera (automática).
3. Entra a la base de datos creada y **copia su ID** (un código largo con guiones).
4. En el repositorio abre `wrangler.toml` y reemplaza `PEGA-AQUI-EL-ID-DE-TU-BASE-DE-DATOS` por ese ID. (No es un secreto.)

## Paso 2 · Elegir tu dirección en workers.dev
Si es tu primera vez con Workers, entra a **Workers & Pages** y, si te lo pide, escribe un nombre de subdominio (por ejemplo `tunombre`).
Tu app quedará en `https://finanzas.tunombre.workers.dev`.

## Paso 3 · Crear el permiso para que GitHub publique por ti
1. Cloudflare → tu foto (arriba a la derecha) → **My Profile → API Tokens → Create Token**.
2. Plantilla **Edit Cloudflare Workers** → *Use template*.
3. Antes de crearlo, agrega un permiso: **Account → D1 → Edit**. Crea el token y **cópialo** (solo se muestra una vez).
4. Copia también tu **Account ID** (aparece en la página principal de Workers & Pages, columna derecha).

## Paso 4 · Guardar tres secretos en GitHub
En tu repositorio: **Settings → Secrets and variables → Actions → New repository secret**. Crea estos tres:

| Nombre | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | el token del paso 3 |
| `CLOUDFLARE_ACCOUNT_ID` | tu Account ID |
| `PEPPER` | un texto largo y aleatorio. Para generarlo: `openssl rand -hex 32` (o inventa 40 caracteres) |

> ⚠️ **Guarda el valor de `PEPPER` en tu gestor de contraseñas.** Es el secreto con el que se protegen las claves de todas las personas.
> Si lo cambias o lo pierdes, **nadie podrá entrar** hasta que restablezcas las contraseñas una por una. No lo compartas.

## Paso 5 · Subir los archivos y publicar
1. Copia el contenido de esta carpeta al repositorio (reemplaza la app anterior). Los archivos importantes son `web/`, `backend/`, `wrangler.toml`,
   `package.json`, `package-lock.json` y `.github/workflows/desplegar.yml`.
2. Haz *commit* y *push* a la rama `main`.
3. En GitHub abre la pestaña **Actions**: verás el trabajo **Desplegar**. Cuando termine en verde, la app está publicada.
   (Si algo falla, el error aparece ahí; los más comunes están al final de esta guía.)
4. Abre `https://finanzas.TU-SUBDOMINIO.workers.dev`. Debes ver la pantalla de **Entrar / Crear cuenta**.

Ya puedes desactivar GitHub Pages si lo usabas (Settings → Pages). La app vieja seguirá abierta en los celulares hasta que se desinstale, pero ya no es la que se usa.

## Paso 6 · Cada persona crea su cuenta y trae sus datos
Cada persona (tú también) hace esto en su celular, con la **dirección nueva**:
1. Abre la dirección → **Crear cuenta** con su correo y una contraseña (mínimo 8 caracteres).
2. La app pregunta *«¿Ya usabas Finanzas con Google Sheets?»* → **Importar mis datos**, y escribe la URL y la clave de su script de antes.
   Se leen sus datos de su hoja y se guardan en su cuenta. **Su hoja no se toca, y nadie más necesita entrar a ella.**
3. Instalar en el celular: *Compartir → Añadir a pantalla de inicio* (iPhone) o *Instalar app* (Android).

> Para que la importación copie también **de qué cuenta salió cada aporte a metas**, la persona debe tener el `Code.gs` más reciente (el de la carpeta
> `apps-script/`) pegado en su Apps Script y publicado como *Nueva versión*. Si no, la app lo avisa y puede importar igual, pero los saldos por cuenta podrían diferir.
> Es la última vez que se toca ese script.

Cada persona puede **repetir la importación** cuantas veces quiera (reemplaza lo que haya en su cuenta), por si quiere comparar antes de dejar la hoja.

## Cómo se actualiza la app a partir de ahora
- Cambias archivos → *commit* a `main` → GitHub prueba y publica solo. Para volver atrás, revierte el *commit*.
- Si un cambio necesita tocar la base de datos, se agrega un archivo nuevo en `backend/migrations/` (por ejemplo `0002_algo.sql`). El mismo flujo lo aplica antes de publicar. **Nunca edites un archivo de migración que ya se aplicó**: crea uno nuevo.
- Los celulares reciben la versión nueva solos al abrir la app con internet.

## Administración

**Cerrar el registro o pedir un código.** En `wrangler.toml` cambia `REGISTRO = "abierto"` por `"cerrado"` y sube el cambio. Para que solo entre quien tenga un código,
crea en GitHub el secreto `CODIGO_INVITACION` y agrega `CODIGO_INVITACION` debajo de `PEPPER` en la lista `secrets:` de `.github/workflows/desplegar.yml` (y en `env:`).
La pantalla de registro mostrará sola la casilla «Código de invitación» cuando haga falta.

**Alguien olvidó su contraseña.** No se puede recuperar por correo (el servidor nunca la ve). Tú le pones una temporal, sin tocar sus datos:
```
PEPPER='tu-pepper' node scripts/reset-clave.mjs persona@correo.com 'TemporalSegura123'
```
Te imprime un comando `npx wrangler d1 execute …`; lo ejecutas (necesitas haber iniciado sesión con `npx wrangler login` o tener el token como `CLOUDFLARE_API_TOKEN`).
La persona entra con la temporal y la cambia en *Ajustes → Cambiar contraseña*.

**Copias de seguridad.**
- Cloudflare D1 guarda el historial de los últimos 7 días y permite volver a un momento anterior: `npx wrangler d1 time-travel info finanzas`.
- Cada persona puede descargar su copia completa y su Excel en *Ajustes*, y restaurarla con *Restaurar desde una copia*. Conviene hacerlo de vez en cuando.

**Borrar a alguien.** La persona puede hacerlo sola (*Ajustes → Borrar mi cuenta*), o tú con `wrangler d1 execute finanzas --remote --command "DELETE FROM users WHERE email='correo'"` (borra también todos sus datos).

## Límites del plan gratuito (verificados en diciembre de 2026)
- Servidor: 100.000 peticiones al día y 10 ms de CPU por petición. Los archivos de la app no cuentan.
- Base de datos D1: 5 millones de filas leídas y 100.000 escritas al día; 500 MB por base de datos.
- Si algún día se pasara del límite diario, las consultas fallan hasta la medianoche UTC. Para unas pocas personas queda muy lejos.
- Las condiciones de los planes gratuitos pueden cambiar. Los datos se pueden exportar (JSON y Excel) y llevar a otro servicio.

## Privacidad: qué se sabe y qué no
- **La contraseña nunca llega al servidor**: se transforma en el celular y solo viaja esa clave derivada, que el servidor guarda con un secreto adicional (`PEPPER`). Nadie, ni tú, puede ver las contraseñas.
- **Los datos de cada persona** (gastos, ingresos, metas) están en la base de datos de *tu* cuenta de Cloudflare, aislados por usuario en la app. **Quien administre esa cuenta de Cloudflare podría técnicamente leer la base de datos.** Si eso te incomoda, es una decisión de confianza entre ustedes; no es un bloqueo técnico.
- La app limita los intentos de entrada repetidos (8 fallos cada 15 minutos por correo).

## Probar en tu computador (opcional)
```
npm install
echo "PEPPER=cualquier-texto-largo-de-prueba" > .dev.vars
npm run migrar:local
npm run dev            # http://127.0.0.1:8787
npm test               # pruebas del servidor
```

## Si algo falla
- **El trabajo de GitHub falla en «Actualizar la base de datos y publicar»:** revisa que el ID de `wrangler.toml` sea el de tu base `finanzas`, que el token tenga el permiso *D1 → Edit* y que `CLOUDFLARE_ACCOUNT_ID` esté bien.
- **Al crear cuenta dice «falta el secreto PEPPER»:** el secreto no llegó; revisa que exista en GitHub con ese nombre exacto y vuelve a ejecutar *Actions → Desplegar → Run workflow*.
- **«Tu sesión venció»:** normal tras 90 días o si cambiaste la contraseña en otro dispositivo; vuelve a entrar.
- **La app no se actualiza en el celular:** ciérrala por completo y ábrela con internet; el servicio la renueva solo.
