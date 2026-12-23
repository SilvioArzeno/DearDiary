// Local storage on the phone. SQLite is the source the screen reads; the server is a copy.
import * as SQLite from 'expo-sqlite';
import type { Item } from '@core';

let ready: Promise<SQLite.SQLiteDatabase> | null = null;

function open() {
  ready ??= (async () => {
    const db = await SQLite.openDatabaseAsync('agenda.db');
    await db.execAsync('PRAGMA journal_mode = WAL;');
    const v = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if ((v?.user_version ?? 0) < 1) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, u INTEGER NOT NULL, dirty INTEGER NOT NULL DEFAULT 0);
          CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY NOT NULL, v TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS cal (item TEXT NOT NULL, day TEXT NOT NULL, event TEXT NOT NULL, sig TEXT NOT NULL, PRIMARY KEY (item, day));
          PRAGMA user_version = 1;
        `);
      });
    }
    return db;
  })();
  return ready;
}

export async function loadItems(): Promise<Item[]> {
  const db = await open();
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM items');
  return rows.map((r) => JSON.parse(r.data) as Item);
}

export async function saveItems(items: Item[], dirty: boolean) {
  const db = await open();
  await db.withTransactionAsync(async () => {
    for (const x of items)
      await db.runAsync(
        'INSERT INTO items (id, data, u, dirty) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, u = excluded.u, dirty = excluded.dirty',
        x.id,
        JSON.stringify(x),
        x.u ?? 0,
        dirty ? 1 : 0,
      );
  });
}

export async function dirtyItems(): Promise<Item[]> {
  const db = await open();
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM items WHERE dirty = 1');
  return rows.map((r) => JSON.parse(r.data) as Item);
}

// Clears the dirty flag only if the row was not changed again while it was being pushed.
export async function markClean(pushed: Item[]) {
  const db = await open();
  await db.withTransactionAsync(async () => {
    for (const x of pushed) await db.runAsync('UPDATE items SET dirty = 0 WHERE id = ? AND u = ?', x.id, x.u ?? 0);
  });
}

export async function getKV(k: string): Promise<string | null> {
  const db = await open();
  return (await db.getFirstAsync<{ v: string }>('SELECT v FROM kv WHERE k = ?', k))?.v ?? null;
}

export async function setKV(k: string, v: string | null) {
  const db = await open();
  if (v === null) await db.runAsync('DELETE FROM kv WHERE k = ?', k);
  else await db.runAsync('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v);
}

export type CalRow = { item: string; day: string; event: string; sig: string };

export async function calRows(): Promise<CalRow[]> {
  const db = await open();
  return db.getAllAsync<CalRow>('SELECT item, day, event, sig FROM cal');
}

export async function calPut(r: CalRow) {
  const db = await open();
  await db.runAsync(
    'INSERT INTO cal (item, day, event, sig) VALUES (?, ?, ?, ?) ON CONFLICT(item, day) DO UPDATE SET event = excluded.event, sig = excluded.sig',
    r.item,
    r.day,
    r.event,
    r.sig,
  );
}

export async function calDelete(item: string, day: string) {
  const db = await open();
  await db.runAsync('DELETE FROM cal WHERE item = ? AND day = ?', item, day);
}

// Sign out: nothing of hers stays on the phone.
export async function wipe() {
  const db = await open();
  await db.execAsync('DELETE FROM items; DELETE FROM kv; DELETE FROM cal;');
}
