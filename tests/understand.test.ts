/// <reference types="node" />
// The understand handler with a fake Claude and a fake database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleUnderstand, cleanItems, versionAtLeast, type Deps, type ClaudeMessage } from '../supabase/functions/_shared/understand.ts';
import { RULES } from '../supabase/functions/_shared/core.ts';

const today = new Date().toISOString().slice(0, 10);
const reply = (o: unknown, extra: Partial<ClaudeMessage> = {}): ClaudeMessage => ({
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }],
  usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0 },
  ...extra,
});
const OK = { reply: 'Listo.', ask: null, voz: false, show: today, ops: [{ op: 'add', t: 'Dentista', d: today, h: '15:00' }] };

function setup(over: Partial<Deps> = {}, claudeReplies: (ClaudeMessage | Error)[] = [reply(OK)]) {
  const calls = { claude: [] as unknown[], begin: 0, refund: 0, usage: [] as unknown[], capture: [] as [string, string, Record<string, unknown>][], logs: [] as string[] };
  const deps: Deps = {
    userFromToken: async (t) => (t === 'good' ? { id: 'u1' } : null),
    profile: async () => ({ ai_consent_at: '2026-12-01T00:00:00Z', analytics: true }),
    config: async () => ({
      model: 'claude-haiku-5-5', effort: 'low', min_app_version: '1.0.0',
      price_input_per_mtok: 0.1, price_output_per_mtok: 0.5, price_cache_write_per_mtok: 0.125, price_cache_read_per_mtok: 0.01,
    }),
    beginRequest: async () => (calls.begin++, 'ok'),
    refund: async () => void calls.refund++,
    recordUsage: async (...a) => (calls.usage.push(a), false),
    claude: async (p) => {
      calls.claude.push(p);
      const r = claudeReplies.shift();
      if (!r) throw new Error('no more replies');
      if (r instanceof Error) throw r;
      return r;
    },
    capture: async (...a) => void calls.capture.push(a),
    log: (m) => calls.logs.push(m),
    ...over,
  };
  return { deps, calls };
}
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://x/understand', {
    method: 'POST',
    headers: { authorization: 'Bearer good', 'x-app-version': '1.0.0', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const SAID = 'el 26 dentista a las tres';
const body = { said: SAID, today, time: '10:00', tz: 'America/Santo_Domingo', items: [], hist: [] };

test('happy path: rules first and cached, data last, ops returned, usage recorded', async () => {
  const { deps, calls } = setup();
  const r = await handleUnderstand(req(body), deps);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.reply, 'Listo.');
  assert.equal(j.ops.length, 1);
  assert.equal(j.rejected, 0);
  const p = calls.claude[0] as { system: { text: string; cache_control: unknown }[]; messages: { content: string }[]; model: string; output_config: { format: { type: string } } };
  assert.equal(p.system[0].text, RULES);
  assert.deepEqual(p.system[0].cache_control, { type: 'ephemeral' });
  assert(p.messages[0].content.endsWith(JSON.stringify(SAID)));
  assert.equal(p.model, 'claude-haiku-5-5');
  assert.equal(p.output_config.format.type, 'json_schema');
  assert.equal(calls.usage.length, 1);
});

test('privacy: no transcript, prompt or reply reaches logs or analytics', async () => {
  const { deps, calls } = setup({}, [reply('nope'), reply('still nope')]);
  await handleUnderstand(req(body), deps);
  const { deps: d2, calls: c2 } = setup();
  await handleUnderstand(req(body), d2);
  const out = JSON.stringify([calls.logs, calls.capture, c2.logs, c2.capture]);
  for (const secret of ['dentista', 'Dentista', 'Listo', 'CÓMO ENTENDER']) assert(!out.includes(secret), secret);
  const gen = c2.capture.find((c) => c[0] === '$ai_generation')!;
  assert.equal(gen[1], 'u1');
  assert.equal(gen[2].$ai_input_tokens, 1000);
  assert(!('$ai_input' in gen[2]) && !('$ai_output_choices' in gen[2]));
});

test('one retry on invalid JSON, and no more', async () => {
  const a = setup({}, [reply('not json'), reply(OK)]);
  assert.equal((await handleUnderstand(req(body), a.deps)).status, 200);
  assert.equal(a.calls.claude.length, 2);
  assert((a.calls.claude[1] as { messages: { content: string }[] }).messages[0].content.includes('IMPORTANTE'));
  const b = setup({}, [reply('x'), reply('y'), reply(OK)]);
  const r = await handleUnderstand(req(body), b.deps);
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'ai_failed');
  assert.equal(b.calls.claude.length, 2);
  assert.equal(b.calls.refund, 1, 'a failed call does not count');
});

test('refusal is not retried', async () => {
  const { deps, calls } = setup({}, [reply(OK, { stop_reason: 'refusal' })]);
  assert.equal((await handleUnderstand(req(body), deps)).status, 502);
  assert.equal(calls.claude.length, 1);
});

test('timeout returns a friendly code', async () => {
  const { deps } = setup({
    timeoutMs: 20,
    claude: (_p, signal) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('aborted')))),
  });
  const r = await handleUnderstand(req(body), deps);
  assert.equal(r.status, 504);
  assert.deepEqual(await r.json(), { code: 'timeout' });
});

test('auth, consent, version and limits are checked before calling Claude', async () => {
  const cases: [Partial<Deps>, Request, number, string][] = [
    [{}, req(body, { authorization: 'Bearer bad' }), 401, 'unauthorized'],
    [{ profile: async () => ({ ai_consent_at: null, analytics: true }) }, req(body), 403, 'consent_required'],
    [{}, req(body, { 'x-app-version': '0.9.9' }), 426, 'upgrade_required'],
    [{ beginRequest: async () => 'limit_reached' }, req(body), 429, 'limit_reached'],
    [{ beginRequest: async () => 'burst' }, req(body), 429, 'burst'],
    [{ beginRequest: async () => 'paused' }, req(body), 503, 'paused'],
  ];
  for (const [over, r, status, code] of cases) {
    const { deps, calls } = setup(over);
    const res = await handleUnderstand(r, deps);
    assert.equal(res.status, status, code);
    assert.deepEqual(await res.json(), { code });
    assert.equal(calls.claude.length, 0, code);
  }
});

test('input is validated and capped', async () => {
  const bad = [
    'not json',
    { ...body, said: '' },
    { ...body, today: '2026-02-30' },
    { ...body, today: '2020-01-01' }, // a far date would reset the daily limit
    { ...body, time: '25:00' },
    { ...body, said: 'x'.repeat(400_000) },
  ];
  for (const b of bad) {
    const { deps, calls } = setup();
    const res = await handleUnderstand(req(b), deps);
    assert(res.status === 400 || res.status === 413, String(res.status));
    assert(['bad_input'].includes((await res.json()).code));
    assert.equal(calls.begin, 0);
  }
  const items = cleanItems([
    { id: 'a', t: 'Ok', d: today, h: '9:00', rem: -5, extra: 'x' },
    { id: '', t: 'no id', d: today },
    { id: 'b', t: 'bad date', d: '2026-13-01' },
    'junk',
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].h, null);
  assert.equal(items[0].rem, null);
  assert(!('extra' in items[0]));
});

test('ops that do not match her items are counted as rejected', async () => {
  const { deps } = setup({}, [reply({ ...OK, ops: [{ op: 'done', id: 'missing' }] })]);
  const j = await (await handleUnderstand(req(body), deps)).json();
  assert.equal(j.rejected, 1);
});

test('versionAtLeast', () => {
  assert(versionAtLeast('1.2.10', '1.2.9'));
  assert(!versionAtLeast('1.2', '1.2.1'));
  assert(versionAtLeast('2.0.0', '1.9.9'));
});
