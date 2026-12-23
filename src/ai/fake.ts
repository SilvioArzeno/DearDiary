// Development only (EXPO_PUBLIC_FAKE_AI=1): a stand-in for the server so the voice flow
// can be tried without accounts or keys. It understands almost nothing on purpose:
// "<number> <task> [a las <h>]" adds a task on the next day with that number.
import { addDays, fromKey, type Answer } from '@core';
import type { UnderstandRequest } from './understand';

export async function fakeUnderstand(req: UnderstandRequest): Promise<Answer> {
  await new Promise((r) => setTimeout(r, 600));
  if (/^falla/i.test(req.said)) throw new Error('fake failure');
  const m = req.said.match(/^(?:el\s+)?(\d{1,2})\s+(.+?)(?:\s+a las\s+(\d{1,2}))?$/i);
  if (!m) return { reply: 'Prueba sin servidor: dime "26 dentista a las 3".', ask: '', voz: false, show: null, ops: [] };
  let d = req.today;
  for (let i = 0; i < 62 && fromKey(d).getDate() !== +m[1]; i++) d = addDays(d, 1);
  const h = m[3] ? String((+m[3] % 12) + (+m[3] < 8 ? 12 : 0)).padStart(2, '0') + ':00' : null;
  const t = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  return { reply: 'Listo.', ask: '', voz: false, show: d, ops: [{ op: 'add', t, d, h }] };
}
