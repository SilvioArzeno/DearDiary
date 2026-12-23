// The agenda in memory, loaded from SQLite at start. Every change goes through commit()
// or undo(), is written to SQLite, and is announced to listeners (sync, notifications,
// calendar). React reads it with useAgenda().
import { useSyncExternalStore } from 'react';
import { applyOps, type ApplyResult, type Item, type Items, type LogEntry } from '@core';
import { DEFAULTS } from '@/config';
import * as db from './db';

export type Source = 'voice' | 'touch' | 'sync' | 'undo' | 'notification';
export type Change = { items: Item[]; source: Source; result?: ApplyResult };

type State = {
  ready: boolean;
  items: Items;
  hot: ReadonlySet<string>; // just changed: tint background
  log: LogEntry[]; // recently applied changes, shown in the dock
  canUndo: boolean;
};

type UndoStep = { before: Item[]; at: number; ids: string[] };

let state: State = { ready: false, items: {}, hot: new Set(), log: [], canUndo: false };
const undoStack: UndoStep[] = [];
const viewers = new Set<() => void>();
const changeListeners = new Set<(c: Change) => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch, canUndo: undoStack.length > 0 };
  viewers.forEach((f) => f());
}

export const getState = () => state;
export const items = () => state.items;

export function useAgenda<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(
    (f) => {
      viewers.add(f);
      return () => viewers.delete(f);
    },
    () => pick(state),
  );
}

export function onChange(f: (c: Change) => void) {
  changeListeners.add(f);
  return () => changeListeners.delete(f);
}

export async function load() {
  const list = await db.loadItems();
  set({ ready: true, items: Object.fromEntries(list.map((x) => [x.id, x])) });
}

// Local write: stamps the change time, marks for sync, announces.
async function write(list: Item[], source: Source, result?: ApplyResult) {
  const now = Date.now();
  const next = { ...state.items };
  for (const x of list) {
    // Strictly increasing per item, so a quick second change always wins over the first.
    x.u = Math.max(now, (state.items[x.id]?.u ?? 0) + 1);
    next[x.id] = x;
  }
  set({ items: next });
  await db.saveItems(list, true);
  changeListeners.forEach((f) => f({ items: list, source, result }));
}

export async function commit(r: ApplyResult, source: Source) {
  if (r.after.length) {
    undoStack.push({ before: r.before, at: Date.now(), ids: r.after.map((x) => x.id) });
    if (undoStack.length > DEFAULTS.undoSteps) undoStack.shift();
    await write(r.after, source, r);
  }
  set({ log: r.log, hot: new Set(r.log.filter((l) => !l.gone).map((l) => l.x.id)) });
}

// Applies ops against the current agenda and commits them.
export async function run(ops: unknown[], source: Source, today: string) {
  const r = applyOps(state.items, ops, today);
  await commit(r, source);
  return r;
}

export async function undo(): Promise<{ ok: boolean; seconds: number }> {
  const step = undoStack.pop();
  if (!step) return { ok: false, seconds: 0 };
  await write(step.before, 'undo');
  set({ hot: new Set(), log: [] });
  return { ok: true, seconds: Math.round((Date.now() - step.at) / 1000) };
}

// When was this item last changed by her in this session? (for correction_soon_after)
export function lastTouched(id: string): number | null {
  for (let i = undoStack.length - 1; i >= 0; i--) if (undoStack[i].ids.includes(id)) return undoStack[i].at;
  return null;
}

export function clearLog() {
  if (state.log.length || state.hot.size) set({ log: [], hot: new Set() });
}

// Rows that came from the server. Already resolved by sync (latest wins), not dirty.
export async function mergeRemote(list: Item[]) {
  if (!list.length) return;
  const next = { ...state.items };
  for (const x of list) next[x.id] = x;
  set({ items: next });
  await db.saveItems(list, false);
  changeListeners.forEach((f) => f({ items: list, source: 'sync' }));
}

export async function reset() {
  undoStack.length = 0;
  await db.wipe();
  set({ items: {}, hot: new Set(), log: [] });
}
