// Development only: a believable week so the screen can be compared with the prototype.
import { addDays, applyOps, key } from '@core';
import * as store from '@/data/store';
import * as db from '@/data/db';

export async function seedIfEmpty() {
  if (!__DEV__ || Object.keys(store.items()).length || (await db.getKV('dev.seeded'))) return;
  const t = key(new Date());
  const r = applyOps(
    {},
    [
      { op: 'add', t: 'Dentista', d: addDays(t, 1), h: '15:00' },
      { op: 'add', t: 'Pago apartamento Punta Cana', d: addDays(t, 2), h: '10:00', rep: { every: 'month' } },
      { op: 'add', t: 'Ir al banco', d: addDays(t, 3), h: null },
      { op: 'add', t: 'Comprar pan', d: addDays(t, 3), h: null },
      { op: 'add', t: 'Misa', d: t, h: '19:00', rep: { every: 'week', days: [0] } },
      { op: 'add', t: 'Llamar a la doña Carmen', d: t, h: null },
      { op: 'add', t: 'Transferencia Pepito', d: t, h: '15:00' },
    ],
    t,
  );
  await store.mergeRemote(r.after); // no undo step for seed data
  await db.setKV('dev.seeded', '1');
}
