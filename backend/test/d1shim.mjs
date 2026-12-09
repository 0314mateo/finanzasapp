// Simula la API de D1 sobre node:sqlite para poder probar el servidor sin Cloudflare.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

class Stmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...a) { const s = new Stmt(this.db, this.sql); s.args = a.map(x => x === undefined ? null : x); return s; }
  _run(kind) {
    const st = this.db.prepare(this.sql);
    if (kind === 'all' || kind === 'first') {
      const rows = st.all(...this.args).map(r => ({ ...r }));
      return kind === 'first' ? (rows[0] ?? null) : { results: rows, success: true, meta: {} };
    }
    const r = st.run(...this.args);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async all() { return this._run('all'); }
  async first() { return this._run('first'); }
  async run() { return this._run('run'); }
}
export class D1Shim {
  constructor() { this.raw = new DatabaseSync(':memory:'); this.raw.exec('PRAGMA foreign_keys = ON'); this.queries = 0; }
  prepare(sql) { return new Stmt(this.raw, sql); }
  async batch(stmts) {
    this.raw.exec('BEGIN');
    try {
      const out = stmts.map(s => s._run(/^\s*select/i.test(s.sql) ? 'all' : 'run'));
      this.raw.exec('COMMIT');
      return out;
    } catch (e) { this.raw.exec('ROLLBACK'); throw e; }
  }
  exec(sql) { this.raw.exec(sql); }
}
export function nuevaBase() {
  const db = new D1Shim();
  const dir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  return db;
}
