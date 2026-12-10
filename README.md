# Finanzas

App de finanzas personales para varias personas, en pesos colombianos: presupuesto por categoría, gastos fijos, ingresos,
cuentas y saldos, metas de ahorro, Ocio con sobrante que pasa al mes siguiente, resumen anual y exportación a Excel.

**Cómo está armada**

| Parte | Dónde | Qué hace |
|---|---|---|
| App del celular (PWA) | `web/` | La pantalla. Se instala en el celular y guarda una copia para ver sin conexión. |
| Servidor | `backend/src/` | Cloudflare Worker: cuentas, seguridad y todos los cálculos (lo que antes hacían las fórmulas de la hoja). |
| Base de datos | `backend/migrations/` | Cloudflare D1 (SQLite). Cada persona solo ve sus filas. |
| Despliegue | `.github/workflows/desplegar.yml` | Al subir cambios a `main`: prueba, actualiza la base de datos y publica. |
| Pruebas | `backend/test/` | Pruebas del servidor, cruce contra la hoja de Excel original, y pruebas en navegador. |
| Migración | `apps-script/`, `plantilla_limpia.xlsx` | La versión anterior (Google Sheets). Solo hace falta para importar los datos viejos. |

- **Instalar / publicar:** `GUIA_DESPLIEGUE.md` (paso a paso).
- **Probar en tu computador:** `npm install`, `npm run migrar:local`, `npm run dev` y abre http://127.0.0.1:8787 (crea un archivo `.dev.vars` con `PEPPER=cualquier-texto-largo`).
- **Pruebas:** `npm test`.
- **Actualizar:** edita los archivos, súbelos a la rama `main` y GitHub publica la versión nueva sola.

**Varios años**

Cada año es un «libro» aparte de la persona (tabla `libros`). En la app, el año se cambia desde el menú (el botón con el año). Para crear el siguiente, usa **Crear 2027**: copia las listas, los gastos fijos (como pendientes), los presupuestos y los ingresos esperados; las cuentas arrancan con el saldo con el que cerró el año anterior y las metas siguen acumulando lo ahorrado. No copia movimientos. Excel exporta el año que estás viendo; la copia completa (JSON) incluye todos los años.

**Tarjetas de crédito y deudas** (v22)

La pestaña **Deudas** reúne tres cosas: tus tarjetas (cupo, lo que debes, disponible, próximo corte y pago), lo que debes (con abonos y fecha límite) y lo que te deben. Por dentro son cuentas especiales, así que todo cuadra con los saldos de tus cuentas:

- Una compra con tarjeta es un gasto de la tarjeta (cuenta el día de la compra, en su categoría) y sube lo que debes; **pagar la tarjeta** es una transferencia desde una cuenta tuya y no cuenta como gasto.
- **Compra a cuotas:** registra la compra completa y, si hay intereses, otro gasto con ellos; guarda el plan (cuota mensual, cuántas faltan). El avance se cuenta por calendario.
- **Deudas y préstamos:** recibir un préstamo sube la cuenta que elijas, abonar la baja; prestar la baja y cobrar la sube. Nada de eso es ingreso ni gasto.
- Al crear el año siguiente, las tarjetas y lo que siga pendiente pasan con su saldo; lo saldado se queda en el año anterior. La copia completa y el Excel incluyen tarjetas, deudas y cuotas.

**Dashboard y Resumen del mes** (v23)

La pestaña **Dashboard** es la vista general: patrimonio neto (cuentas menos deudas más lo que te deben), ingresos, gastos y ahorro del año, lo que viene (fijos pendientes, cortes y pagos de tarjeta, fechas límite de deudas), el mes en curso, tarjetas y deudas, cuentas, metas y gasto por categoría. Junta lo que ya calcula el servidor, sin guardar nada propio. La pestaña que se llamaba «Resumen» ahora es **Resumen del mes** (en el menú del celular se ve como «Mes» y el Dashboard como «Panel»). Atajos de teclado: 1 a 8.

**Diseño nuevo** (v24)

Identidad propia, «libro contable moderno»: la tarjeta principal de cada sección va en ultramar con renglones de libro y margen ámbar, y el resto queda sobrio (tarjetas claras, líneas finas, textos en minúscula). Tipografías Bricolage Grotesque (títulos y cifras) e Instrument Sans (texto), incluidas en `web/fonts/` para que funcionen sin conexión. Los colores de ingresos, gastos y ahorro se validaron para daltonismo en modo claro y oscuro. En el celular el menú inferior tiene 4 secciones y un botón **Más** (Cuentas, Deudas, Año, Historial), y las secciones del año muestran su título y el año en vez del mes. En el computador la tarjeta principal pone la cifra a la izquierda y los datos de apoyo a la derecha, y Fijos y Cuentas usan varias columnas.

**Mi mes empieza el día… (v25)**

En Ajustes, cada persona puede elegir el día en que empieza su mes (1 a 28). Con 25, «Enero» va del 25 de diciembre al 24 de enero: todo lo que se registra desde el 25 cuenta para el mes siguiente, y el ocio, el resumen, el dashboard y los fijos usan ese mismo período. Con 1 (lo normal) no cambia nada. Es una preferencia de la persona, igual en todos sus años (columna `dia_mes` en `libros`, migración `0004`). El 25–31 de diciembre pertenece al enero del año siguiente: para registrarlo hace falta tener creado ese año, y la app cambia de año sola al elegir esa fecha. Lo que ya estaba registrado no se mueve de mes, ni siquiera al editarlo sin cambiar la fecha.

**Pantalla de inicio y carga rápida** (v26)

La app abre en el **Dashboard** (se cambia en Ajustes → Pantalla de inicio). Se abre al instante con lo último guardado en el celular y se renueva por detrás; si no hay señal, se ve igual. Antes la app esperaba a la red para cada archivo y, con señal mala, quedaba en blanco hasta recargar. Ahora el service worker responde primero con lo guardado y actualiza por detrás (cuando sale una versión nueva, la app se recarga sola), la primera carga reintenta sola si falla, y si no se logra conectar muestra un botón «Reintentar». También se arregló un error al arrancar que dejaba la pantalla vacía hasta que llegaban los datos.

**Acomodar mis datos al nuevo mes** (v27)

Al elegir un día de inicio mayor que 1, la app ofrece acomodar lo ya registrado (también en Ajustes → «Acomodar mis datos a mi mes»). Muestra primero qué cambiaría y se aplica al confirmar: cada movimiento pasa al mes que le toca según su fecha, y los ingresos ya recibidos se corren un mes (el sueldo del 25 de noviembre es del mes de diciembre). El corrimiento de ingresos se hace una sola vez por año (columna `alineado`, migración `0005`); los saldos de las cuentas no cambian.

**Acomodar pagos y ahorros** (v28)

Además de ingresos y movimientos, los **gastos fijos ya pagados** y los **aportes a metas** se marcaron en el mes del calendario en que se pagaron. Con un mes que empieza el 25, lo pagado desde el 25 es del mes siguiente. La app lo avisa en Fijos y en el Resumen del mes (y está en Ajustes → «Acomodar pagos y ahorros»): muestra la lista, se puede desmarcar lo que sí era del mes donde está, y se aplica una sola vez por año (columna `pagos_alineados`, migración `0006`). Los saldos de las cuentas no cambian.

**«¿Por qué no coincide con mis cuentas?»** (v29)

En el Resumen del mes, un botón explica pieza por pieza la diferencia entre «Disponible ahora» (solo del mes) y el saldo de Cuentas (todo el año): saldos iniciales, lo que sobró de meses anteriores, compras con tarjeta que aún no salen de las cuentas, pagos de tarjetas y deudas, ahorros sin cuenta de origen y otros ajustes.

**Disponible ahora incluye lo que traes** (v30)

En el Resumen del mes, «Disponible ahora» ahora es **lo que traes de meses anteriores** (saldos iniciales más lo que sobró o faltó desde tu mes de inicio) **más lo de este mes**, y «Libre tras fijos pendientes» se calcula sobre ese total. La tarjeta muestra las dos partes («Saldo que traes» y «Este mes»). El servidor sigue entregando `kpi.disponible` (solo el mes, igual a la hoja original) y agrega `trae`, `saldoAhora` y `libreAhora`. El botón «¿Por qué no coincide con mis cuentas?» concilia ese número con el saldo de Cuentas: meses antes del inicio y los que vienen, tarjetas, pagos de tarjetas y deudas, ahorros y transferencias sin cuenta.

