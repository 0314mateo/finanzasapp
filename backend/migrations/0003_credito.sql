-- Tarjetas de crédito y deudas: son cuentas especiales (su saldo es negativo si debes, positivo si te deben).
-- Las cuentas normales siguen siendo tipo 'cuenta'. Las especiales ocupan las posiciones 10 a 29.
ALTER TABLE cuentas ADD COLUMN tipo TEXT NOT NULL DEFAULT 'cuenta';
ALTER TABLE cuentas ADD COLUMN cupo REAL;
ALTER TABLE cuentas ADD COLUMN corte INTEGER;
ALTER TABLE cuentas ADD COLUMN pago INTEGER;
ALTER TABLE cuentas ADD COLUMN cuota REAL;
ALTER TABLE cuentas ADD COLUMN limite TEXT;
ALTER TABLE cuentas ADD COLUMN nota TEXT;

-- compras a cuotas con tarjeta: el plan se guarda en el año de la compra
CREATE TABLE cuotas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE,
  tarjeta TEXT NOT NULL,
  concepto TEXT NOT NULL,
  capital REAL NOT NULL,
  n INTEGER NOT NULL,
  cuota REAL NOT NULL,
  interes REAL NOT NULL DEFAULT 0,
  fecha TEXT NOT NULL,
  cid TEXT NOT NULL
);
CREATE INDEX cuotas_libro ON cuotas (libro);
