-- Finanzas · esquema inicial (Cloudflare D1 / SQLite)
-- Todo está separado por user_id: cada persona solo accede a sus filas.

CREATE TABLE users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL UNIQUE,
  ak_hash     TEXT NOT NULL,            -- HMAC(pepper, clave derivada en el celular); el servidor nunca ve la contraseña
  created_at  INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,         -- SHA-256 del token; el token en claro solo vive en el dispositivo
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE auth_fail (                -- freno a intentos repetidos (por correo y por IP)
  k           TEXT PRIMARY KEY,
  n           INTEGER NOT NULL,
  t           INTEGER NOT NULL
);

CREATE TABLE settings (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  year        INTEGER NOT NULL,
  inicio      INTEGER NOT NULL DEFAULT 1,       -- mes de inicio (1-12)
  asistente   TEXT NOT NULL DEFAULT 'pendiente',
  tz          TEXT NOT NULL DEFAULT 'America/Bogota'
);

-- listas por posición (igual que la hoja «Listas»): categorías 0-19, cuentas 0-9, metas 0-7
CREATE TABLE cats    (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, pos INTEGER NOT NULL, name TEXT NOT NULL, ocio INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, pos));
CREATE TABLE cuentas (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, pos INTEGER NOT NULL, name TEXT NOT NULL, ini REAL NOT NULL DEFAULT 0, PRIMARY KEY (user_id, pos));
CREATE TABLE metas   (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, pos INTEGER NOT NULL, name TEXT NOT NULL, obj REAL, PRIMARY KEY (user_id, pos));

-- presupuesto variable por categoría y mes
CREATE TABLE cat_plan (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mes INTEGER NOT NULL, pos INTEGER NOT NULL, valor REAL NOT NULL, PRIMARY KEY (user_id, mes, pos));
-- ahorro por meta y mes: plan (presupuestado), real (aportado), cuenta de origen del aporte
CREATE TABLE meta_plan (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mes INTEGER NOT NULL, pos INTEGER NOT NULL, plan REAL NOT NULL DEFAULT 0, real REAL NOT NULL DEFAULT 0, cuenta TEXT NOT NULL DEFAULT '', PRIMARY KEY (user_id, mes, pos));
-- presupuesto de Ocio propio de un mes (si no hay fila, es automático)
CREATE TABLE ocio_plan (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, mes INTEGER NOT NULL, monto REAL NOT NULL, PRIMARY KEY (user_id, mes));

CREATE TABLE fijos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mes INTEGER NOT NULL, concepto TEXT NOT NULL, p REAL NOT NULL DEFAULT 0, cat TEXT NOT NULL DEFAULT '', dia INTEGER,
  estado TEXT NOT NULL DEFAULT 'Pendiente', real REAL, cuenta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX fijos_u ON fijos(user_id, mes);

CREATE TABLE ingresos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mes INTEGER NOT NULL, concepto TEXT NOT NULL, p REAL NOT NULL DEFAULT 0, real REAL, cuenta TEXT NOT NULL DEFAULT ''
);
CREATE INDEX ingresos_u ON ingresos(user_id, mes);

CREATE TABLE movs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cid TEXT NOT NULL,                    -- id que genera el celular (evita duplicados al reintentar)
  mes INTEGER NOT NULL, concepto TEXT NOT NULL, valor REAL NOT NULL, cat TEXT NOT NULL, fecha TEXT NOT NULL,
  cuenta TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL DEFAULT 'Gasto', destino TEXT NOT NULL DEFAULT '',
  ahorro INTEGER,                       -- posición de la meta si el gasto se pagó con ahorro
  UNIQUE (user_id, cid)
);
CREATE INDEX movs_u ON movs(user_id, mes);
