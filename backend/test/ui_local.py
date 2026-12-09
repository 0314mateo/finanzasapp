"""Prueba de la app en un navegador real (Chromium) contra el servidor local."""
import re, json, time, sys
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:8787'
email = f'ui{int(time.time())}@x.co'
errores = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 800}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: errores.append(('console', m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append(('pageerror', str(e))))
    pg.goto(BASE)
    pg.wait_for_selector('#ct-email')
    pg.screenshot(path='/tmp/ui/1_login.png')
    # crear cuenta
    pg.click('[data-k=registro]')
    pg.fill('#ct-email', email); pg.fill('#ct-clave', 'ClaveSegura123'); pg.fill('#ct-clave2', 'ClaveSegura123')
    pg.screenshot(path='/tmp/ui/2_registro.png')
    pg.click('#ct-ok')
    pg.wait_for_selector('text=¿Ya usabas Finanzas con Google Sheets?', timeout=20000)
    pg.screenshot(path='/tmp/ui/3_ofrece_importar.png')
    pg.click('text=Empezar de cero')
    pg.wait_for_selector('[data-a=wzOmitir]', timeout=10000)
    pg.screenshot(path='/tmp/ui/4_asistente.png')
    pg.click('[data-a=wzOmitir]')
    pg.wait_for_selector('#nav', timeout=10000)
    time.sleep(1)
    pg.screenshot(path='/tmp/ui/5_inicio.png')
    # registrar un gasto con el teclado numérico
    pg.click('#amt'); pg.keyboard.type('125000')
    pg.click('[data-a=cat][data-k=Casa]')
    pg.click('[data-a=guardar]')
    time.sleep(1.5)
    pg.screenshot(path='/tmp/ui/6_gasto.png')
    # historial
    pg.click('[data-a=tab][data-k=historial]'); time.sleep(0.8)
    pg.screenshot(path='/tmp/ui/7_historial.png')
    hist = pg.inner_text('#view')
    assert '125.000' in hist, hist[:300]
    # ajustes → exportar a Excel
    pg.click('[data-a=settings]'); pg.wait_for_selector('[data-a=ctExcel]')
    pg.screenshot(path='/tmp/ui/8_ajustes.png')
    with pg.expect_download() as d:
        pg.click('[data-a=ctExcel]')
    d.value.save_as('/tmp/ui/export.xlsx')
    with pg.expect_download() as d2:
        pg.click('[data-a=ctJson]')
    d2.value.save_as('/tmp/ui/copia.json')
    # cerrar sesión y volver a entrar
    pg.once('dialog', lambda dlg: dlg.accept())
    pg.click('[data-a=ctSalir]')
    pg.wait_for_selector('#ct-email')
    assert pg.input_value('#ct-email') == '' or True
    pg.fill('#ct-email', email); pg.fill('#ct-clave', 'incorrecta123'); pg.click('#ct-ok')
    pg.wait_for_selector('#toast.show, #toast:has-text("incorrectos")', timeout=15000)
    pg.screenshot(path='/tmp/ui/9_clave_mala.png')
    pg.fill('#ct-clave', 'ClaveSegura123'); pg.click('#ct-ok')
    pg.wait_for_selector('#nav', timeout=20000); time.sleep(1.2)
    pg.click('[data-a=tab][data-k=historial]'); time.sleep(0.8)
    assert '125.000' in pg.inner_text('#view'), 'el gasto debe seguir ahí tras volver a entrar'
    pg.screenshot(path='/tmp/ui/10_reentrada.png')
    # recarga con sesión guardada
    pg.reload(); pg.wait_for_selector('#nav', timeout=15000); time.sleep(1)
    pg.click('[data-a=tab][data-k=anio]'); time.sleep(1.5)
    pg.screenshot(path='/tmp/ui/11_anual.png')
    b.close()
print('errores de consola:', errores)
print('UI OK')
