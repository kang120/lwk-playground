import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
export function localDatabase(filename = ':memory:') {
  if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS local_schema_migrations (name TEXT PRIMARY KEY)');
  const journal = JSON.parse(readFileSync(resolve(root, 'drizzle/meta/_journal.json'), 'utf8').replace(/^\uFEFF/, ''));
  for (const entry of journal.entries) {
    if (db.prepare('SELECT name FROM local_schema_migrations WHERE name=?').get(entry.tag)) continue;
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(resolve(root, `drizzle/${entry.tag}.sql`), 'utf8'));
      db.prepare('INSERT INTO local_schema_migrations (name) VALUES (?)').run(entry.tag);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const prepare = sql => {
    const statement = db.prepare(sql);
    const bound = values => ({
      bind: (...next) => bound(next),
      all: async () => ({ results: statement.all(...values) }),
      first: async () => statement.get(...values) || null,
      run: async () => ({ success: true, meta: { changes: Number(statement.run(...values).changes) } }),
      execute: () => statement.run(...values),
    });
    return bound([]);
  };
  return {
    prepare,
    async batch(statements) {
      db.exec('BEGIN');
      try { const results = statements.map(statement => statement.execute()); db.exec('COMMIT'); return results; }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    },
    close: () => db.close(),
  };
}
