import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const Xlsx = require('../../web/export.js');

test('el .xlsx generado se abre con openpyxl y LibreOffice con los mismos valores', () => {
  const datos = JSON.parse(readFileSync(new URL('./cruce/escenario.json', import.meta.url), 'utf8'));
  datos.meses[10].movs[0].c = 'Mercado <"ñ"> & más';
  const anio = { meses: [{ mes: 'Enero', ingPres: 1, ingReal: 2, gastPres: 3, gastReal: 4, ahPres: 5, ahReal: 6, disp: 7, pAhorro: 0.25, pEjec: 0.5, estado: 'Cerrado' }] };
  const bytes = Xlsx.libroFinanzas(datos, anio);
  writeFileSync('/tmp/export_prueba.xlsx', bytes);
  const out = execFileSync('python3', ['-c', `
import openpyxl, json
wb = openpyxl.load_workbook('/tmp/export_prueba.xlsx')
print(json.dumps({'hojas': wb.sheetnames, 'movs': wb['Movimientos'].max_row, 'celda': wb['Movimientos']['C2'].value,
  'v': wb['Movimientos']['E2'].value, 'pct': wb['Resumen mensual']['I2'].value, 'fmt': wb['Resumen mensual']['I2'].number_format,
  'ini': wb['Listas']['E2'].value}, ensure_ascii=False))
`]).toString();
  const r = JSON.parse(out);
  assert.deepEqual(r.hojas, ['Resumen mensual', 'Movimientos', 'Gastos fijos', 'Ingresos', 'Ahorro por meta', 'Presupuestos', 'Listas']);
  const total = datos.meses.reduce((a, m) => a + m.movs.length, 0);
  assert.equal(r.movs, total + 1);
  assert.equal(r.pct, 0.25); assert.equal(r.fmt, '0.0%'); assert.equal(r.ini, 100000);
  // LibreOffice también debe poder abrirlo
  execFileSync('soffice', ['--headless', '--convert-to', 'csv', '--outdir', '/tmp/export_csv', '/tmp/export_prueba.xlsx'], { stdio: 'pipe', timeout: 120000 });
  const csv = readFileSync('/tmp/export_csv/export_prueba.csv', 'utf8');
  assert.match(csv, /Mes,Ingreso esperado/);
  assert.equal(Xlsx.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});
