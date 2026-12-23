// Keeps the phone and the server in step: pull what changed since last time, push local
// changes, then re-read what was pushed so the server's winner is kept everywhere.
// Runs on open, after local changes (debounced), when the connection comes back, and
// every few minutes while open. Never blocks the agenda: it works offline.
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from '@/auth/supabase';
import { auth } from '@/auth';
import * as db from './db';
import * as store from './store';
import { keepRemote, rowToItem, itemToRow, type Row } from './merge';
import { track } from '@/analytics';

const PAGE = 500;
let running: Promise<void> | null = null;
let again = false;
let stage: 'pull' | 'push' = 'pull';

async function merge(rows: Row[]) {
  const dirty = new Map((await db.dirtyItems()).map((x) => [x.id, x]));
  const current = store.items();
  const take = [];
  for (const r of rows) {
    const remote = rowToItem(r);
    if (remote && keepRemote(current[remote.id], remote, dirty.has(remote.id))) take.push(remote);
  }
  await store.mergeRemote(take);
}

async function once() {
  const user = auth().session?.user.id;
  if (!supabase || !user) return;
  // Pull everything changed since the cursor.
  stage = 'pull';
  let cursor = (await db.getKV('sync.cursor')) || '1970-01-01T00:00:00Z';
  for (;;) {
    const { data, error } = await supabase
      .from('items')
      .select('id, data, u, deleted, updated_at')
      .gt('updated_at', cursor)
      .order('updated_at', { ascending: true })
      .limit(PAGE);
    if (error) throw error;
    await merge(data as Row[]);
    if (data.length) cursor = (data[data.length - 1] as Row).updated_at;
    await db.setKV('sync.cursor', cursor);
    if (data.length < PAGE) break;
  }
  // Push local changes, then read the same rows back to learn which version won.
  stage = 'push';
  const dirty = await db.dirtyItems();
  for (let i = 0; i < dirty.length; i += PAGE) {
    const part = dirty.slice(i, i + PAGE);
    const { data: rejected, error } = await supabase.rpc('push_items', { rows: part.map(itemToRow) });
    if (error) throw error;
    const bad = new Set((rejected as string[]) || []);
    await db.markClean(part.filter((x) => !bad.has(x.id)));
    const { data: back, error: e2 } = await supabase
      .from('items')
      .select('id, data, u, deleted, updated_at')
      .in('id', part.map((x) => x.id));
    if (e2) throw e2;
    await merge(back as Row[]);
  }
}

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = once()
    .catch(() => track('sync_failed', { stage }))
    .finally(() => {
      running = null;
      if (again) {
        again = false;
        syncNow();
      }
    });
  return running;
}

let timer: ReturnType<typeof setTimeout> | null = null;
const soon = () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(syncNow, 2000);
};

export function startSync() {
  if (!supabase) return () => {};
  syncNow();
  const offChange = store.onChange((c) => c.source !== 'sync' && soon());
  const app = AppState.addEventListener('change', (s) => s === 'active' && syncNow());
  let wasOnline = true;
  const offNet = NetInfo.addEventListener((n) => {
    const online = !!n.isConnected;
    if (online && !wasOnline) syncNow();
    wasOnline = online;
  });
  const every = setInterval(() => AppState.currentState === 'active' && syncNow(), 5 * 60_000);
  return () => {
    offChange();
    app.remove();
    offNet();
    clearInterval(every);
  };
}
