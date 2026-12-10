-- Igual que `alineado`, pero para los pagos ya marcados (gastos fijos pagados y aportes a metas) al cambiar el día de inicio del mes.
ALTER TABLE libros ADD COLUMN pagos_alineados INTEGER NOT NULL DEFAULT 1;
