"""Llena una copia de la plantilla con el escenario, la recalcula con LibreOffice y lee los mismos datos que leía Code.gs."""
import json, os, subprocess, shutil, datetime, sys
import openpyxl

AQUI = os.path.dirname(os.path.abspath(__file__))
PLANTILLA = os.path.abspath(os.path.join(AQUI, '../../../plantilla_limpia.xlsx'))
MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
esc = json.load(open(os.path.join(AQUI, 'escenario.json')))
TMP = '/tmp/cruce'; shutil.rmtree(TMP, ignore_errors=True); os.makedirs(TMP)

wb = openpyxl.load_workbook(PLANTILLA)
L = wb['Listas']
for r in range(5, 25):
    L.cell(r, 1).value = None; L.cell(r, 2).value = None
for i, c in enumerate(esc['cats']):
    if c['n']: L.cell(5 + i, 1).value = c['n']; L.cell(5 + i, 2).value = 'Sí' if c['ocio'] else 'No'
for r in range(5, 15): L.cell(r, 4).value = None; L.cell(r, 5).value = None
for i, c in enumerate(esc['cuentas']):
    if c['n']: L.cell(5 + i, 4).value = c['n']; L.cell(5 + i, 5).value = c['ini']
for r in range(5, 13): L.cell(r, 13).value = None; L.cell(r, 14).value = None
for i, c in enumerate(esc['metas']):
    if c['n']: L.cell(5 + i, 13).value = c['n']; L.cell(5 + i, 14).value = c['obj']
A = wb['Resumen anual 2026']
A['I2'] = esc['year']; A['I4'] = esc['inicio']; A['I3'] = 'Noviembre'

catpos = {c['n']: i for i, c in enumerate(esc['cats']) if c['n']}
metapos = {c['n']: i for i, c in enumerate(esc['metas']) if c['n']}
for k, m in enumerate(esc['meses']):
    s = wb[MESES[k]]
    for n, v in m['catPlan'].items(): s.cell(5 + catpos[n], 20).value = v
    for n, v in m['metaPlan'].items():
        r = 31 + metapos[n]; s.cell(r, 19).value = v['p']; s.cell(r, 20).value = v['r']; s.cell(r, 24).value = v['cuenta'] or None
    if m['ocio'] is not None: s['R45'] = m['ocio']
    for i, x in enumerate(m['ingresos']):
        r = 21 + i; s.cell(r, 1).value = x['c']; s.cell(r, 2).value = x['p']; s.cell(r, 3).value = x['r']; s.cell(r, 6).value = x['cuenta'] or None
    for i, x in enumerate(m['fijos']):
        r = 5 + i; s.cell(r, 8).value = x['c']; s.cell(r, 9).value = x['p']; s.cell(r, 10).value = x['cat']; s.cell(r, 11).value = x['dia']
        s.cell(r, 12).value = x['estado']; s.cell(r, 13).value = x['real']; s.cell(r, 16).value = x['cuenta'] or None
    for i, x in enumerate(m['movs']):
        r = 32 + i; y, mm, d = map(int, x['f'].split('-'))
        s.cell(r, 8).value = x['c']; s.cell(r, 9).value = x['v']; s.cell(r, 10).value = x['cat']; s.cell(r, 11).value = datetime.date(y, mm, d)
        s.cell(r, 12).value = x['cuenta'] or None; s.cell(r, 13).value = x['tipo']; s.cell(r, 15).value = x['id']; s.cell(r, 16).value = x['destino'] or None
wb.save(TMP + '/in.xlsx')
subprocess.run(['soffice', '--headless', '--calc', '--convert-to', 'xlsx', '--outdir', TMP + '/out', TMP + '/in.xlsx'], check=True, capture_output=True, timeout=300)
V = openpyxl.load_workbook(TMP + '/out/in.xlsx', data_only=True)

def num(v): return v if isinstance(v, (int, float)) and not isinstance(v, bool) else 0
def txt(v): return '' if v is None else str(v)
def rows(s, r1, r2, c1, c2): return [[s.cell(r, c).value for c in range(c1, c2 + 1)] for r in range(r1, r2 + 1)]
def cell(s, a): return s[a].value

out = {'meses': []}
for k in range(12):
    s = V[MESES[k]]; v = lambda a: cell(s, a)
    kpi = dict(ingReal=num(v('A6')), ingPres=num(v('B6')), gastado=num(v('D6')), ahorro=num(v('A9')), disponible=num(v('B9')), libre=num(v('D9')),
               pGastado=num(v('A12')), pAhorro=num(v('B12')), pFijos=num(v('D12')), pEjec=num(v('A15')), pendientes=num(v('B15')), transferencias=num(v('D15')))
    cats = [dict(n=r[0], presFijo=num(r[1]), presVar=num(r[2]), pres=num(r[3]), real=num(r[4]), dif=num(r[5]), pGasto=num(r[6]), pIngreso=num(r[7]), ocio=r[8] == 'Sí')
            for r in rows(s, 5, 24, 18, 26) if txt(r[0]) != '']
    ing = [dict(c=txt(r[0]), p=num(r[1]), r=None if r[2] in (None, '') else num(r[2]), cuenta=txt(r[5])) for r in rows(s, 21, 30, 1, 6) if txt(r[0]) != '' or num(r[1]) > 0 or num(r[2]) > 0]
    ah = [dict(n=txt(r[0]), p=num(r[1]), r=num(r[2]), dif=num(r[3]), pc=num(r[4]), pIngreso=num(r[5])) for r in rows(s, 31, 38, 18, 23) if txt(r[0]) != '']
    out['meses'].append(dict(kpi=kpi, cats=cats, sinClasificar=num(v('V25')), totalPres=num(v('U26')), totalReal=num(v('V26')), ingresos=ing,
        fijosTot=dict(total=num(v('I25')), pagado=num(v('K25')), pendiente=num(v('M25'))), ahorro=ah, ahorroTot=dict(p=num(v('S39')), r=num(v('T39')), pc=num(v('V39'))),
        ocio=dict(base=num(v('R45')), real=num(v('S45')))))
a = V['Resumen anual 2026']; v = lambda x: cell(a, x)
saldoIni = sum(num(r[0]) for r in rows(V['Listas'], 5, 14, 5, 5))
kpi = dict(ingPres=num(v('A8')), ingReal=num(v('C8')), gastPres=num(v('E8')), gastReal=num(v('G8')), dif=num(v('I8')), ahPres=num(v('A11')), ahReal=num(v('C11')),
           disponible=num(v('H32')) + saldoIni, pendientes=num(v('G11')), libre=num(v('H32')) - num(v('L32')) + saldoIni, saldoIni=saldoIni, tasaAhorro=num(v('A14')),
           ejec=num(v('C14')), pGastado=num(v('E14')), cumplimiento=num(v('G14')), meses=num(v('I14')), estado=txt(v('L8')))
meses = [dict(mes=r[0], ingPres=num(r[1]), ingReal=num(r[2]), gastPres=num(r[3]), gastReal=num(r[4]), ahPres=num(r[5]), ahReal=num(r[6]), disp=num(r[7]), pAhorro=num(r[8]), pEjec=num(r[9]), estado=txt(r[10]), pend=num(r[11])) for r in rows(a, 19, 30, 1, 13)]
cats = [dict(n=r[0], real=num(r[1]), pct=num(r[2]), pres=num(r[3]), dif=num(r[4]), ejec=num(r[5]), estado=txt(r[6])) for r in rows(a, 37, 57, 1, 7) if txt(r[0]) != '']
metas = [dict(n=r[0], obj=num(r[1]), acum=num(r[2]), saldo=num(r[3]), pct=num(r[4]), req=num(r[5]), proy=num(r[6])) for r in rows(a, 99, 106, 1, 7) if txt(r[0]) != '']
out['anio'] = dict(corte=txt(v('I3')), corteN=num(v('J3')), inicio=txt(v('I4')), inicioN=num(v('J4')), year=num(v('I2')), kpi=kpi, meses=meses, cats=cats, metas=metas,
                   acum=[num(x) for x in rows(a, 32, 32, 2, 11)[0]], total=[num(x) for x in rows(a, 31, 31, 2, 11)[0]])
cs = V['Cuentas']
def fila(r): return dict(n=txt(r[0]), ini=num(r[1]), ing=num(r[2]), gas=num(r[3]), fij=num(r[4]), aho=num(r[5]), rec=num(r[6]), env=num(r[7]), saldo=num(r[8]))
c = rows(cs, 5, 16, 1, 9)
out['cuentas'] = dict(lista=[fila(r) for r in c[:10] if txt(r[0]) != ''], sin=fila(c[10]), total=fila(c[11]))
json.dump(out, open(os.path.join(AQUI, 'hoja_out.json'), 'w'), ensure_ascii=False, indent=1)
print('hoja recalculada')
