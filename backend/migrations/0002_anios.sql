-- Varios años por persona: cada año es un «libro». Los datos de cada tabla dejan de colgar de la persona
-- y cuelgan del libro. Tus datos actuales pasan al libro de su año (el id del libro = el id de la persona, así no se mueve nada).

CREATE TABLE libros (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year       INTEGER NOT NULL,
  inicio     INTEGER NOT NULL DEFAULT 1,
  asistente  TEXT NOT NULL DEFAULT 'pendiente',
  tz         TEXT NOT NULL DEFAULT 'America/Bogota',
  UNIQUE (user_id, year)
);
INSERT INTO libros (id, user_id, year, inicio, asistente, tz) SELECT user_id, user_id, year, inicio, asistente, tz FROM settings;

CREATE TABLE cats_n    (libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE, pos INTEGER NOT NULL, name TEXT NOT NULL, ocio INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (libro, pos));
CREATE TABLE cuentas_n (libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE, pos INTEGER NOT NULL, name TEXT NOT NULL, ini REAL NOT NULL DEFAULT 0, PRIMARY KEY (libro, pos));
-- ini: lo que ya llevaba ahorrado la meta al empezar el año (se arrastra de un año al siguiente)
CREATE TABLE metas_n   (libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE, pos INTEGER NOT NULL, name TEXT NOT NULL, obj REAL, ini REAL NOT NULL DEFAULT 0, PRIMARY KEY (libro, pos));
CREATE TABLE cat_plan_n  (libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE, mes INTEGER NOT NULL, pos INTEGER NOT NULL, valor REAL NOT NULL, PRIMARY KEY (libro, mes, pos));
CREATE TABLE meta_plan_n (libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE, mes INTEGER NOT NULL, pos INTEGER NOT NULL, plan REAL NOT NULL DEFAULT 0, real REAL NOT NULL DEFAULT 0, cuenta TEXT NOT NULL DEFAULT '', PRIMARY KEY (libro, mes, pos));
CREATE TABLE ocio_plan_n (libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE, mes INTEGER NOT NULL, monto REAL NOT NULL, PRIMARY KEY (libro, mes));
CREATE TABLE fijos_n (
  id INTEGER PRIMARY KEY AUTOINCREMENT, libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE,
  mes INTEGER NOT NULL, concepto TEXT NOT NULL, p REAL NOT NULL DEFAULT 0, cat TEXT NOT NULL DEFAULT '', dia INTEGER,
  estado TEXT NOT NULL DEFAULT 'Pendiente', real REAL, cuenta TEXT NOT NULL DEFAULT ''
);
CREATE TABLE ingresos_n (
  id INTEGER PRIMARY KEY AUTOINCREMENT, libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE,
  mes INTEGER NOT NULL, concepto TEXT NOT NULL, p REAL NOT NULL DEFAULT 0, real REAL, cuenta TEXT NOT NULL DEFAULT ''
);
CREATE TABLE movs_n (
  id INTEGER PRIMARY KEY AUTOINCREMENT, libro INTEGER NOT NULL REFERENCES libros(id) ON DELETE CASCADE,
  cid TEXT NOT NULL,
  mes INTEGER NOT NULL, concepto TEXT NOT NULL, valor REAL NOT NULL, cat TEXT NOT NULL, fecha TEXT NOT NULL,
  cuenta TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL DEFAULT 'Gasto', destino TEXT NOT NULL DEFAULT '',
  ahorro INTEGER,
  UNIQUE (libro, cid)
);

INSERT INTO cats_n      SELECT user_id, pos, name, ocio FROM cats;
INSERT INTO cuentas_n   SELECT user_id, pos, name, ini FROM cuentas;
INSERT INTO metas_n     SELECT user_id, pos, name, obj, 0 FROM metas;
INSERT INTO cat_plan_n  SELECT user_id, mes, pos, valor FROM cat_plan;
INSERT INTO meta_plan_n SELECT user_id, mes, pos, plan, real, cuenta FROM meta_plan;
INSERT INTO ocio_plan_n SELECT user_id, mes, monto FROM ocio_plan;
INSERT INTO fijos_n     (id, libro, mes, concepto, p, cat, dia, estado, real, cuenta) SELECT id, user_id, mes, concepto, p, cat, dia, estado, real, cuenta FROM fijos;
INSERT INTO ingresos_n  (id, libro, mes, concepto, p, real, cuenta) SELECT id, user_id, mes, concepto, p, real, cuenta FROM ingresos;
INSERT INTO movs_n      (id, libro, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro) SELECT id, user_id, cid, mes, concepto, valor, cat, fecha, cuenta, tipo, destino, ahorro FROM movs;

DROP TABLE cats; DROP TABLE cuentas; DROP TABLE metas; DROP TABLE cat_plan; DROP TABLE meta_plan; DROP TABLE ocio_plan;
DROP TABLE fijos; DROP TABLE ingresos; DROP TABLE movs; DROP TABLE settings;

ALTER TABLE cats_n RENAME TO cats;
ALTER TABLE cuentas_n RENAME TO cuentas;
ALTER TABLE metas_n RENAME TO metas;
ALTER TABLE cat_plan_n RENAME TO cat_plan;
ALTER TABLE meta_plan_n RENAME TO meta_plan;
ALTER TABLE ocio_plan_n RENAME TO ocio_plan;
ALTER TABLE fijos_n RENAME TO fijos;
ALTER TABLE ingresos_n RENAME TO ingresos;
ALTER TABLE movs_n RENAME TO movs;

CREATE INDEX libros_user ON libros(user_id);
CREATE INDEX fijos_u ON fijos(libro, mes);
CREATE INDEX ingresos_u ON ingresos(libro, mes);
CREATE INDEX movs_u ON movs(libro, mes);
