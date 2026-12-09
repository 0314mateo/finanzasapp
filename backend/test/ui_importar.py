"""Importar desde la hoja anterior (simulada) y comprobar que lo importado es idéntico al original."""
import json, time, os
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:8787'
AQUI = os.path.dirname(os.path.abspath(__file__))
esc = json.load(open(f'{AQUI}/cruce/escenario.json'))
viejo = json.load(open(f'{AQUI}/cruce/js_out.json'))      # tiene la misma forma que entregaba el script anterior
email = f'imp{int(time.time())}@x.co'
peticiones = []

def falso_script(route):
    req = route.request
    cuerpo = json.loads(req.post_data or '{}')
    peticiones.append(cuerpo.get('action'))
    hdr = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}
    if req.method == 'OPTIONS':
        return route.fulfill(status=204, headers=hdr)
    if cuerpo.get('token') != 'laclavevieja123':
        return route.fulfill(headers=hdr, content_type='application/json', body=json.dumps({'ok': False, 'error': 'unauthorized'}))
    a = cuerpo['action']
    if a == 'bootstrap': r = {'ok': True, 'config': viejo['config'], 'month': viejo['meses'][0]}
    elif a == 'month': r = {'ok': True, 'month': next(m for m in viejo['meses'] if m['mes'] == cuerpo['mes'])}
    elif a == 'year': r = {'ok': True, 'year': viejo['anio']}
    else: r = {'ok': False, 'error': 'no soportado'}
    route.fulfill(headers=hdr, content_type='application/json', body=json.dumps(r))

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 390, 'height': 800}).new_page()
    errores = []
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.route('https://script.google.com/**', falso_script)
    pg.goto(BASE); pg.wait_for_selector('#ct-email')
    pg.click('[data-k=registro]'); pg.fill('#ct-email', email); pg.fill('#ct-clave', 'ClaveSegura123'); pg.fill('#ct-clave2', 'ClaveSegura123'); pg.click('#ct-ok')
    pg.wait_for_selector('text=¿Ya usabas Finanzas con Google Sheets?', timeout=20000)
    pg.click('text=Importar mis datos')
    pg.wait_for_selector('#im-url')
    pg.fill('#im-url', 'https://script.google.com/macros/s/TEST/exec'); pg.fill('#im-key', 'clave-mala-xx')
    pg.click('[data-a=ctLeer]'); pg.wait_for_selector('text=No se pudo leer la hoja', timeout=20000)
    pg.screenshot(path='/tmp/ui/i1_clave_mala.png')
    pg.click('text=Volver a intentar'); pg.wait_for_selector('#im-url')
    pg.fill('#im-url', 'https://script.google.com/macros/s/TEST/exec'); pg.fill('#im-key', 'laclavevieja123')
    pg.click('[data-a=ctLeer]'); pg.wait_for_selector('text=Esto se va a importar', timeout=30000)
    pg.screenshot(path='/tmp/ui/i2_resumen.png')
    pg.click('[data-a=ctImportarYa]')
    pg.wait_for_selector('#nav', timeout=30000); time.sleep(2)
    pg.screenshot(path='/tmp/ui/i3_importado.png')
    despues = pg.evaluate("api('export').then(r => r.data)")
    # el escenario original y lo importado deben coincidir
    def limpia(d):
        d = json.loads(json.dumps(d))
        for m in d['meses']:
            for f in m['fijos']: f['dia'] = f['dia'] or None
        d['asistente'] = 'hecho'
        for k in ['cats', 'cuentas', 'metas']: d[k] = [x for x in d[k] if x['n']]
        for m in d['meses']: m['movs'].sort(key=lambda x: x['id'])
        return d
    a, c = limpia(esc), limpia(despues)
    for k in ['year', 'inicio', 'cats', 'cuentas', 'metas']:
        assert a[k] == c[k], (k, a[k], c[k])
    for ma, mc in zip(a['meses'], c['meses']):
        for k in ['catPlan', 'metaPlan', 'ocio', 'fijos', 'ingresos', 'movs']:
            assert ma[k] == mc[k], (ma['mes'], k, ma[k], mc[k])
    print('peticiones al script anterior:', peticiones)
    print('errores de página:', errores)
    b.close()
print('IMPORTAR OK: lo importado es idéntico al escenario original')
