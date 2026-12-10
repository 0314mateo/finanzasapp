-- «Mi mes empieza el día…»: por ejemplo 25 para quien cobra el 25. 1 = mes del calendario (lo de siempre).
-- Es una preferencia de la persona: se guarda igual en todos sus libros (años).
ALTER TABLE libros ADD COLUMN dia_mes INTEGER NOT NULL DEFAULT 1;
