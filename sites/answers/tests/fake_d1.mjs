// A small stand-in for D1 on node:sqlite, for the tests next to it.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const asked = [];
  const statement = (query, args = []) => ({
    bind: (...next) => statement(query, next),
    first: async (column) => {
      asked.push(query);
      const row = sql.prepare(query).get(...args);
      return row ? (column ? row[column] : { ...row }) : null;
    },
    run: async () => {
      asked.push(query);
      return { success: true, meta: { changes: Number(sql.prepare(query).run(...args).changes) } };
    },
  });
  return {
    db: { prepare: (query) => statement(query) },
    cards: () => sql.prepare('SELECT * FROM cards').all().map((r) => ({ ...r })),
    hits: () => sql.prepare('SELECT kind, n FROM hits').all().map((r) => ({ ...r })),
    asked, // every query that ran
  };
}
