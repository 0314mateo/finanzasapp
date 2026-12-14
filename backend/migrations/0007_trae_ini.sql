-- Con qué «disponible» arranca el año: el disponible con que cerró el año anterior (lo pone la sincronización entre años).
-- NULL = no hay año anterior: se arranca con la suma de los saldos iniciales de cuentas y tarjetas, como antes.
ALTER TABLE libros ADD COLUMN trae_ini REAL;
