// Which version of an item to keep when a server row arrives. Pure; tested in tests/sync.test.ts.
import type { Item } from '@core';

// A local change not yet pushed is kept unless the server has a strictly newer one.
// When neither side is dirty, the server row is the resolved winner and replaces ours.
export function keepRemote(local: Item | undefined, remote: Item, localDirty: boolean): boolean {
  if (!local || !localDirty) return true;
  return (remote.u ?? 0) > (local.u ?? 0);
}

export type Row = { id: string; data: unknown; u: number; deleted: boolean; updated_at: string };

// Server row -> Item. Bad rows are skipped, not trusted.
export function rowToItem(r: Row): Item | null {
  const d = r.data as Partial<Item> | null;
  if (!d || typeof d !== 'object' || typeof d.t !== 'string' || typeof d.d !== 'string') return null;
  return { ...(d as Item), id: r.id, u: Number(r.u), del: r.deleted || d.del === true };
}

export const itemToRow = (x: Item) => ({ id: x.id, u: x.u ?? 0, deleted: !!x.del, data: { ...x, id: undefined, u: undefined } });
