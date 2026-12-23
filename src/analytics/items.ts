// Item events from every change in the store: what kind, from where, how far ahead.
// No titles: only booleans, counts and the source.
import { fromKey, gap, type LogEntry } from '@core';
import * as store from '@/data/store';
import { track } from './index';

const CORRECTION_WINDOW = 120_000;
const byVoice = new Map<string, number>(); // item id -> when the voice last changed it

function props(l: LogEntry, source: store.Source) {
  return { source, has_time: !!l.x.h, repeats: !!l.x.rep, days_ahead: Math.max(-366, Math.min(366, gap(new Date(), fromKey(l.on)))) };
}

export function startItemAnalytics() {
  return store.onChange(({ source, result }) => {
    if (!result || source === 'sync') return;
    const now = Date.now();
    for (const l of result.log) {
      const p = props(l, source);
      if (l.k === 'Anotado') track('item_added', p);
      else if (l.k === 'Cambiado') {
        const f = new Set(l.fields || []);
        track('item_updated', { ...p, f_t: f.has('t'), f_d: f.has('d'), f_h: f.has('h'), f_rep: f.has('rep'), f_rem: f.has('rem') });
      } else if (l.k === 'Hecho') track('item_done', p);
      else if (l.k === 'Borrado' || l.k.startsWith('Quitado')) track('item_deleted', p);

      // She fixed by hand, or said again, something the voice just changed.
      const at = byVoice.get(l.x.id);
      if (at && now - at < CORRECTION_WINDOW && l.k !== 'Hecho' && l.k !== 'Pendiente') {
        track('correction_soon_after', { seconds: Math.round((now - at) / 1000) });
        byVoice.delete(l.x.id);
      }
      if (source === 'voice') byVoice.set(l.x.id, now);
    }
  });
}
