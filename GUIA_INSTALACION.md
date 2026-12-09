> **Versión anterior (Google Sheets).** Esta guía describe la instalación con Google Sheets + Apps Script, que fue reemplazada por el servidor propio.
> Para instalar la versión nueva usa **GUIA_DESPLIEGUE.md**. Esta guía solo sirve para quien todavía use la hoja o quiera importar sus datos viejos
> (para eso, pega el `Code.gs` más reciente en tu Apps Script y publica una Nueva versión, así el importador puede leer de qué cuenta salió cada aporte).

# Finanzas · Guía de instalación (≈ 25 minutos, una sola vez)

La app tiene 3 piezas: **tu hoja** (donde viven los datos), **un script de Google** (el puente) y **la app** (lo que abres en el celular).
Tus datos solo están en tu Google Drive. La app no tiene servidor propio ni base de datos.

> **Para otra persona:** repite los pasos 1, 2, 4 y 5 con su propia cuenta de Google y la **plantilla limpia**
> (`plantilla_limpia.xlsx`). La app (paso 3) se publica una sola vez y la usan todos: cada quien solo pega *su* URL y *su* clave.

---

## Paso 1 · Pasar el libro a Google Sheets
1. Entra a <https://drive.google.com> → **Nuevo → Subir archivo** → elige `plantilla_limpia.xlsx`.
2. Ábrelo con **Google Hojas** y luego **Archivo → Guardar como hoja de cálculo de Google**. Trabaja siempre con *esta* copia, no con el .xlsx.
3. **Archivo → Configuración**: zona horaria **(GMT-05:00) Bogotá** y configuración regional **Colombia**.
4. Revisa en «Resumen anual 2026» que el **Año** (celda I2) sea el correcto.

> Las fórmulas, listas desplegables y formatos de color se convierten bien. Las barras de avance dentro de celdas y algunos detalles de los gráficos pueden verse un poco distintos en Google Sheets; no afectan los cálculos ni la app.

## Paso 2 · Instalar el script (el puente)
1. En tu hoja: **Extensiones → Apps Script**.
2. Borra todo lo que haya en `Código.gs` y pega el contenido de `apps-script/Code.gs`.
3. En la línea `const CLAVE = '...'` escribe **una clave larga e inventada por ti** (mínimo 16 caracteres, mezcla de letras y números). No la compartas.
4. (Opcional) Engranaje ⚙ **Configuración del proyecto → Mostrar el archivo de manifiesto** y reemplaza `appsscript.json` por el de la carpeta, para fijar la zona horaria.
5. Guarda (💾), elige la función **`autorizarPermisos`** (lista desplegable junto a «▶ Ejecutar») y pulsa **Ejecutar**. Google pedirá permisos (hoja, Drive para las copias de seguridad y disparadores):
   *Revisar permisos → tu cuenta → «Configuración avanzada» → «Ir a … (no seguro)» → Permitir*.
   Es normal: el aviso aparece porque el script es tuyo y no está «verificado» por Google.
6. **Implementar → Nueva implementación → ⚙ Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
   - **Implementar** y **copia la URL** que termina en `/exec`.

   «Cualquier persona» no expone tus datos: toda petición exige la clave del paso 3.

> Si cambias el código más adelante: **Implementar → Administrar implementaciones → ✏ → Versión: Nueva versión → Implementar** (la URL no cambia).

## Paso 3 · Publicar la app (una sola vez)
Sube el contenido de la carpeta `web/` a cualquier alojamiento gratuito. Opción sencilla, **GitHub Pages**:
1. Crea una cuenta en <https://github.com> y un repositorio nuevo, por ejemplo `finanzas` (público).
2. **Add file → Upload files** y arrastra **lo que hay dentro de `web/`** (index.html, app.js, styles.css, sw.js, manifest.webmanifest, demo-data.js y la carpeta icons). Confirma con *Commit*.
3. **Settings → Pages → Deploy from a branch → main / (root) → Save.**
4. En un minuto tendrás la dirección `https://TU-USUARIO.github.io/finanzas/`.

El repositorio solo contiene el código de la app: **ni tu URL, ni tu clave, ni tus datos**. (Alternativas: Netlify o Cloudflare Pages, también gratis.)

## Paso 4 · Instalarla en el celular (sin App Store)
- **iPhone:** abre la dirección en **Safari** → botón **Compartir** (cuadro con flecha) → **Añadir a pantalla de inicio** → Añadir.
- **Android:** abre la dirección en **Chrome** → menú ⋮ → **Instalar app** (o «Añadir a pantalla de inicio»).

Queda con su ícono, abre a pantalla completa y se actualiza sola.

## Paso 5 · Conectarla a tu hoja
Abre la app → pega la **URL `/exec`** del paso 2 y tu **clave** → **Conectar**. Listo: lo que registres aparece en la hoja del mes correspondiente.
(Para ver cómo luce antes de conectar, usa «Probar con datos de ejemplo».)

---

## Actualizar desde la versión anterior
> Importante: si tu versión anterior es la 5 o la 6, en Apps Script haz solo los pasos **1, 3 y 4**, y el paso **«Permisos nuevos»** de abajo. Si vienes de antes de «cuentas», haz todos.

### Permisos nuevos (copias de seguridad)
La copia automática necesita permiso para usar tu Drive y crear un disparador mensual. Se da **una sola vez, y antes de publicar la Nueva versión**:
1. Pega el `Code.gs` nuevo, **vuelve a escribir tu CLAVE** y guarda.
2. Elige la función **`autorizarPermisos`** y pulsa **Ejecutar**. Acepta: *Revisar permisos → tu cuenta → Configuración avanzada → Ir a … (no seguro) → Permitir*.
3. Solo entonces: **Implementar → Administrar implementaciones → ✏ → Nueva versión → Implementar**.
Si publicas la versión sin hacer el paso 2, la app mostrará «Falta autorizar permisos nuevos». No se pierde nada: ejecuta `autorizarPermisos` y publica otra Nueva versión.

### Si venías de antes de «cuentas y gastos fijos»
Si ya tenías la app funcionando, **no cambies tu hoja ni vuelvas a importar nada**: la mejora se instala dentro de tu hoja actual y conserva todos tus datos.
1. En tu hoja: **Extensiones → Apps Script**. Reemplaza el contenido por el `apps-script/Code.gs` nuevo y **vuelve a escribir tu CLAVE** en la línea `const CLAVE = '...'` (la misma de antes). Guarda.
2. En el editor elige la función **`instalarCuentas`** (lista desplegable junto a «▶ Ejecutar») y pulsa **Ejecutar**. Agrega las columnas de cuenta en cada mes y crea la hoja **Cuentas**. Si tarda mucho, avanza por partes: si aparece el aviso «Falta un poco», vuelve a ejecutarla hasta que diga «Listo». Se puede repetir sin problema.
3. **Implementar → Administrar implementaciones → ✏ → Versión: Nueva versión → Implementar.**
4. Sube a GitHub el contenido nuevo de `web/` (reemplaza los archivos). Abre la app; en Ajustes debe decir «Versión de la app: 5».
5. En la hoja **Listas**, columna **Saldo inicial** (junto a cada cuenta), escribe lo que tenía cada cuenta al empezar el año. También puedes hacerlo desde la app, pestaña **Cuentas**.

### Mejora de diseño de la hoja (columnas separadoras + Base_Movimientos)
Agrega **dos columnas vacías** en cada hoja mensual y en «Plantilla» (una entre «Ingresos» y «Registro de movimientos», y otra entre «Gastos fijos / Registro» y «Gastos por categoría / Ahorro») y reconstruye **Base_Movimientos** como una lista compacta. Funciona sobre tu hoja actual, **sin importar nada y conservando tus datos**: Google Sheets corre solo las fórmulas, los gráficos, los formatos y las listas desplegables.

> ⚠️ Cambia las letras de las columnas de la hoja (lo que estaba en G pasa a H, etc.), por eso el script y la hoja deben actualizarse **juntos**. Hazlo cuando no vayas a registrar nada, y sigue los pasos en orden sin parar a la mitad.

1. **Archivo → Crear una copia** de tu hoja (por si acaso). Opcional, pero recomendado.
2. En tu hoja: **Extensiones → Apps Script**. Reemplaza el contenido por el `apps-script/Code.gs` nuevo y **vuelve a escribir tu CLAVE**. Guarda.
3. Elige la función **`mejorarDiseno`** y pulsa **Ejecutar**. Tarda un par de minutos; si dice «Falta un poco», ejecútala otra vez. Se puede repetir sin problema.
4. **Implementar → Administrar implementaciones → ✏ → Nueva versión → Implementar.** (No pide permisos nuevos, no necesitas `autorizarPermisos`.)
5. Sube a GitHub el contenido de `web/` solo si cambió (esta mejora no toca la app).

Hasta el paso 4 la app puede mostrar datos incorrectos o dar error: es normal, se arregla al publicar la nueva versión.

**¿Para qué sirve Base_Movimientos?** Es una lista de solo lectura que junta en un solo lugar todos los movimientos anotados en los 12 meses (mes, fecha, concepto, valor, categoría, cuenta de origen y de destino, tipo y control). No se escribe nada ahí: sirve para filtrar (por ejemplo, todo lo de «Personal» en el año, o todo lo pagado con Nu) y ver la suma de lo filtrado arriba, en «Suma de lo visible».

### Ingresos mensuales en varios meses (versión 8 de la app)
En **Resumen → Ingresos** ahora puedes tocar un ingreso y elegir **«Editar este ingreso»** para cambiar su nombre, el valor esperado o la cuenta en **este mes y los siguientes, todo el año o solo este mes**, o **quitarlo**. Lo que ya registraste como recibido no se modifica ni se borra. Para crear un ingreso que se repite cada mes, toca **«+ Agregar ingreso»** y luego **«En cambio, crear un ingreso que se repite cada mes»**.
Para actualizar: pega el `Code.gs` nuevo (vuelve a escribir tu CLAVE), publica la **Nueva versión** (no pide permisos nuevos) y sube a GitHub el contenido de `web/`. Abre la app; en Ajustes debe decir «Versión de la app: 8».

### Disponible real, saldos iniciales en el año y ahorro a otra cuenta (versión 9)
- **Resumen:** arriba ahora se ve **«Disponible ahora»** (ingresos recibidos − lo gastado − lo ahorrado): baja cada vez que pagas algo. Debajo, más pequeño, queda **«Libre tras fijos pendientes»**, que además descuenta lo que todavía falta por pagar.
- **Año:** el **«Disponible acumulado»** ahora incluye los **saldos iniciales** de tus cuentas (los de Listas → Saldo inicial) y los muestra en la tarjeta.
- **Ahorro:** al tocar **«+ Aporte»** puedes elegir **«Sale de la cuenta»** y **«Pasa a la cuenta de ahorro»**. El dinero baja de la primera y entra a la segunda como transferencia (no cuenta como gasto), y aparece en el Historial como «Ahorro → cuenta». Si no eliges destino, funciona como antes. La app recuerda las últimas cuentas que usaste para cada meta.

Para actualizar, en este orden:
1. Extensiones → Apps Script: pega el `Code.gs` nuevo y **vuelve a escribir tu CLAVE**. Guarda.
2. Elige la función **`actualizarHoja`** y pulsa **Ejecutar**. Solo cambia dos textos y dos fórmulas del resumen anual; no toca tus datos. No pide permisos nuevos.
3. **Implementar → Administrar implementaciones → ✏ → Nueva versión → Implementar.**
4. Sube a GitHub el contenido de `web/`. En Ajustes debe decir «Versión de la app: 9».

### Metas nuevas y categoría del aporte (versión 10)
- En **Resumen → Ahorro e inversión** hay un botón **«+ Agregar meta de ahorro o inversión»**: nombre, objetivo del año (opcional) y aporte planeado por mes (opcional, para este mes y los siguientes, todo el año o solo este mes). Se pueden tener hasta 8 metas.
- Al registrar un **«+ Aporte»** con cuenta de destino aparece **«Categoría del movimiento»**: elige la que quieras (si no eliges, queda «Otros»). La app recuerda la última que usaste en cada meta.
Para actualizar: pega el `Code.gs` nuevo (vuelve a escribir tu CLAVE), publica la **Nueva versión** (no pide permisos nuevos ni hay función que ejecutar) y sube `web/` a GitHub. En Ajustes debe decir «Versión de la app: 10».

### Editar y quitar metas; aclaraciones del ahorro (versión 11)
- En **Resumen → Ahorro e inversión**, cada meta tiene un botón **«Editar»**: cambia el nombre, el objetivo del año y el aporte planeado por mes (para este mes y los siguientes, todo el año o solo este mes). El nombre y el objetivo cambian en **todos los meses a la vez**. Ahí mismo está **«Quitar esta meta»**: la quita de todas las hojas; si ya tiene aportes pide confirmación y los borra (junto con los traslados a otras cuentas que se hicieron con ellos).
- **Cómo funciona un aporte.** Con **cuenta de ahorro** elegida, el dinero sale de la cuenta de origen y entra a la de destino, y queda un registro en el **Historial** («Ahorro → cuenta»). **Sin cuenta de ahorro**, el aporte solo suma a la meta y se descuenta de la cuenta de origen: no aparece como movimiento. Para que el dinero «cambie de cuenta» hay que elegir la cuenta de ahorro.
- Al agregar, editar o aportar, el script repone solo las fórmulas del nombre de la meta en cada mes si alguna se había pisado.

Para actualizar: pega el `Code.gs` nuevo (vuelve a escribir tu CLAVE), ejecuta la función **`actualizarHoja`** (repara los nombres de metas que hayan quedado vacíos en algún mes; no toca tus datos), publica la **Nueva versión** y sube `web/` a GitHub. En Ajustes debe decir «Versión de la app: 11».

> Las plantillas nuevas (`plantilla_limpia.xlsx`) ya traen todo esto instalado: no necesitan el paso 2.

## Asistente de primera vez
Si la hoja está **vacía** (por ejemplo, la plantilla limpia), la app abre sola un asistente de 9 pasos la primera vez que se conecta: cuentas y saldos, categorías, ingresos, gastos fijos (se copian a los 12 meses), presupuesto por categoría, metas de ahorro y copia de seguridad. Puedes saltar cualquier paso o salir con «Ahora no». Si tu hoja ya tiene datos, no aparece. Puedes abrirlo cuando quieras en **Ajustes → Asistente de configuración**: solo agrega o actualiza, no borra nada, y no deja quitar ni renombrar categorías o cuentas que ya tienen movimientos.

## Copias de seguridad
- Cada día 1 del mes (de madrugada) el script guarda una **copia completa de tu hoja** en la carpeta «Finanzas · copias de seguridad» de tu Drive. Se conservan las últimas 12.
- En la app: **Ajustes → Copias de seguridad** muestra si está activa, la fecha de la última copia y permite hacer una copia ahora, apagar o activar la automática y abrir la carpeta.
- **Recuperar algo:** para un error reciente usa primero el historial de Google: *Archivo → Historial de versiones → Ver el historial de versiones*. Para algo más grande, abre la copia que quieras en Drive; para traer una hoja completa de vuelta: clic derecho sobre su pestaña → *Copiar en → Hoja de cálculo existente* → elige tu hoja original, y luego renombra o elimina la pestaña dañada.
- Si en la app ves «Hace más de un mes» en la última copia, abre en Apps Script el menú **Activadores** (reloj) y revisa que exista el de `copiaDeSeguridad`; si no, vuelve a activarla desde la app.

## Actualización v12 · aportes a metas (dónde queda la plata)
Al hacer **+ Aporte** en una meta eliges qué pasa con el dinero:
- **Se queda donde está:** el saldo de tus cuentas no cambia. Solo suma a la meta y baja el «Disponible ahora».
- **Lo paso a otra cuenta mía:** sale de la cuenta de origen y entra a la de destino (queda en el Historial como «Ahorro → destino»).
- **Sale de mis cuentas:** se descuenta de la cuenta elegida.
Si ya hiciste un aporte con la opción equivocada: toca **Editar** en la meta y corrige «Aportado en <mes>».
Para actualizar: pega `Code.gs` y reescribe tu `CLAVE` → ejecuta `actualizarHoja` → Nueva versión → sube la carpeta `web/` a GitHub. En Ajustes debe decir versión 12.

## Actualización v13 · presupuesto de Ocio
En **Resumen → Ocio → Editar** eliges cómo se calcula el presupuesto de Ocio:
- **Automático:** suma del presupuesto de las categorías marcadas como Ocio (se marcan en el asistente o en la pestaña `Listas`).
- **Un monto que yo defino:** escribes la cantidad, para este mes, este y los siguientes, o todo el año.
Puedes volver a automático cuando quieras. También puedes escribir el monto directo en la celda de OCIO de la hoja del mes.
Para actualizar: pega `Code.gs` y reescribe tu `CLAVE` → ejecuta `actualizarHoja` (deja en automático los meses donde Ocio estaba vacío) → Nueva versión → sube `web/` a GitHub. En Ajustes debe decir versión 13.

## Actualización v14 · metas del año
En «Resumen anual» y en la app, cada meta muestra ahora dos datos separados:
- **Aporte necesario por mes (referencia):** (objetivo − lo aportado hasta el corte) ÷ meses que faltan. Es lo que tendrías que aportar para llegar.
- **Proyección a diciembre con tu plan:** lo aportado hasta el corte + los aportes planeados de los meses que faltan. Dice si con tu plan llegas al objetivo o cuánto faltaría.
Para actualizar: pega `Code.gs` y reescribe tu `CLAVE` → ejecuta `actualizarHoja` (agrega la columna a «Resumen anual») → Nueva versión → sube `web/` a GitHub. En Ajustes debe decir versión 14.

## Actualización v15 · mes de inicio
En «Resumen anual» hay una celda nueva, **Mes de inicio** (I4). Los totales del año, la tasa de ahorro, el presupuesto por categoría y las metas cuentan desde ese mes hasta el mes de corte. Los meses anteriores quedan fuera y aparecen como «Antes de iniciar». En la app: pestaña **Año → Cambiar**. Los objetivos de las metas pasan a ser «hasta diciembre».
Para actualizar: pega `Code.gs` y reescribe tu `CLAVE` → ejecuta `actualizarHoja` (agrega la celda y ajusta las fórmulas del resumen anual; no toca tus datos) → Nueva versión → sube `web/` a GitHub. En Ajustes debe decir versión 15. Después, en la app, pon tu mes de inicio (Octubre).

## Actualización v17 · sobrante de Ocio y gastos pagados con ahorro
- **Sobrante de Ocio:** lo que sobra de Ocio en un mes se suma automáticamente al presupuesto de Ocio del mes siguiente (y se va acumulando). Se ve en la misma tarjeta de Ocio: «restante de $X, incluye $Y que sobró del mes anterior». Si en un mes te pasas, el mes siguiente arranca sin sobrante (no resta). Solo cuenta desde el «Mes de inicio» del Resumen anual. En la hoja, el bloque OCIO ahora tiene las columnas: Presupuesto base · Sobrante anterior · Real · Restante · % consumido · % del ingreso.
- **Gasto pagado con ahorro:** en **Registrar** aparece «Pagar con»: eliges «Ahorro: <meta>». El gasto cuenta en los gastos del mes y se descuenta de la meta (se resta del aporte del mes), por lo que el «Disponible ahora» no cambia. Si editas el valor, lo cambias de mes o lo eliminas, la meta se ajusta sola. En el Historial se marca como «de ahorro: <meta>».
- Para actualizar: pega `Code.gs` y reescribe tu `CLAVE` → ejecuta **`actualizarHoja`** (cambia el bloque OCIO de cada mes y de «Plantilla») → Nueva versión → sube `web/` a GitHub. En Ajustes debe decir versión 17.
- Si importas `plantilla_limpia.xlsx` para una persona nueva, ejecuta también `actualizarHoja` una vez.

## Cómo se usa
- **Registrar:** toca el monto (se abre el teclado numérico del celular) → categoría → *Guardar*. Fecha, cuenta y concepto son opcionales (la fecha por defecto es hoy).
  *Transferencia* mueve dinero entre tus cuentas y **no cuenta como gasto**: elige **De** (la cuenta de donde sale) y **A** (la que recibe).
- **Resumen:** disponible libre, gasto por categoría, presupuesto vs real, ocio, metas e ingresos. Al registrar un ingreso indicas **a qué cuenta entró**; al hacer un aporte a una meta, **de qué cuenta sale**.
- **Fijos:** toca una obligación para marcarla pagada (puedes cambiar el valor pagado y la cuenta desde la que pagaste).
  **Se definen una sola vez:** *+ Agregar gasto fijo* → nombre, valor, categoría, día y cuenta → *Aplicar a: Todo el año* (o «Este mes y los siguientes»). Si un valor cambia (por ejemplo el arriendo), tócalo → *Editar* → «Este mes y los siguientes». Si un mes está vacío usa *Copiar los de [mes anterior]* o *Copiar estos fijos a los meses vacíos*. Lo que ya está pagado nunca se pisa.
- **Cuentas:** saldo de cada cuenta y total. Se calcula con: saldo inicial + ingresos − gastos − fijos pagados − aportes a metas + transferencias recibidas − transferencias enviadas. Toca una cuenta para ver el detalle o cambiar su saldo inicial.
- **Año:** acumulado, mes a mes, categorías y metas (usa el *mes de corte* de la hoja).
- **Historial:** movimientos del mes; toca uno para editarlo o borrarlo. Las flechas ‹ › cambian de mes.
- **Sin internet:** el gasto queda guardado en el celular (ícono ⟳ con el número) y se envía solo al volver la conexión.

## Notas importantes
- Las **categorías, cuentas y metas** se administran en la pestaña `Listas` de la hoja; la app las lee de allí. Si cambias el orden de las cuentas, revisa los saldos iniciales (van pegados a cada cuenta).
- La app escribe solo en las celdas de captura de las hojas mensuales y **nunca toca fórmulas**. Cada movimiento lleva un identificador (columna «ID app») para no duplicarse si el envío se repite.
- Si registras a mano en la hoja y desde la app, ambos funcionan (la app usa la siguiente fila libre).
- Cada hoja mensual admite hasta 100 movimientos en el registro.
- En iPhone, instala la app (paso 4): una página abierta solo en Safari puede perder los registros pendientes si pasan muchos días sin usarla.

## Problemas frecuentes
| Mensaje | Causa y solución |
|---|---|
| «La clave no coincide» | La clave de la app es distinta a `CLAVE` en el script (o no guardaste el script). |
| «La URL no responde como se esperaba» | Copiaste una URL que no termina en `/exec` o el acceso no es «Cualquier persona». |
| «Categoría no válida» | Esa categoría ya no existe en `Listas`. Agrégala allí. |
| «La fecha es de 2025 y el libro es de 2026» | Cambió el año; revisa el **Año** en «Resumen anual». |
| La pestaña Cuentas pide «activar» | Falta ejecutar `instalarCuentas` (ver «Actualizar») o publicar la Nueva versión del script. |
| «En una transferencia indica la cuenta de origen y la de destino» | Elige **De** y **A** distintas. Si el origen y el destino son iguales no es una transferencia. |
| Un saldo no cuadra | Revisa que los ingresos, fijos pagados y transferencias tengan cuenta; lo que no la tiene aparece como «Sin cuenta asignada». Revisa también el saldo inicial. |
| «Falta autorizar permisos nuevos» | Ejecuta `autorizarPermisos` en Apps Script y publica otra Nueva versión. |
| «Ya tiene movimientos y no se puede quitar ni renombrar» (asistente) | Esa categoría o cuenta se usa en la hoja. Déjala como está o cambia primero los movimientos. |
| Cambié el script y no se nota | Falta publicar una **Nueva versión** de la implementación. |
| Tarda 2-3 segundos | Es el tiempo normal de Google Apps Script. |

## Cambiar de año
Haz una copia de la hoja de Google, pon el nuevo año en «Resumen anual» (I2), vacía los datos o usa la plantilla limpia, y repite los pasos 2 y 5 con esa copia.
