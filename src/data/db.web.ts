// Web preview only (design checks in a browser). Same interface as db.ts, kept in localStorage.
import type { Item } from '@core';
import type { CalRow } from './db';

type Row = { data: Item; dirty: boolean };
const K = 'mi-agenda-web';
const read = (): { items: Record<string, Row>; kv: Record<string, string> } => {
  try {
    return JSON.parse(localStorage.getItem(K) || '') || { items: {}, kv: {} };
  } catch {
    return { items: {}, kv: {} };
  }
};
const write = (s: ReturnType<typeof read>) => localStorage.setItem(K, JSON.stringify(s));

export async function loadItems() {
  return Object.values(read().items).map((r) => r.data);
}
export async function saveItems(items: Item[], dirty: boolean) {
  const s = read();
  for (const x of items) s.items[x.id] = { data: x, dirty };
  write(s);
}
export async function dirtyItems() {
  return Object.values(read().items).filter((r) => r.dirty).map((r) => r.data);
}
export async function markClean(pushed: Item[]) {
  const s = read();
  for (const x of pushed) if (s.items[x.id]?.data.u === x.u) s.items[x.id].dirty = false;
  write(s);
}
export async function getKV(k: string) {
  return read().kv[k] ?? null;
}
export async function setKV(k: string, v: string | null) {
  const s = read();
  if (v === null) delete s.kv[k];
  else s.kv[k] = v;
  write(s);
}
export async function calRows(): Promise<CalRow[]> {
  return [];
}
export async function calPut(_r: CalRow) {}
export async function calDelete(_item: string, _day: string) {}
export async function wipe() {
  localStorage.removeItem(K);
}
