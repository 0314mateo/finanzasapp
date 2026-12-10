-- Recuerda con qué «día de inicio de mes» se acomodaron los ingresos ya recibidos de ese año (1 = sin acomodar),
-- para que el acomodo de ingresos no se pueda aplicar dos veces.
ALTER TABLE libros ADD COLUMN alineado INTEGER NOT NULL DEFAULT 1;
