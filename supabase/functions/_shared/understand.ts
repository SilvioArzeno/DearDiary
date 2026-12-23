// The `understand` handler without its wiring, so it can be tested in Node with a fake
// Claude and a fake database (tests/understand.test.ts). The Deno entry is
// supabase/functions/understand/index.ts.
//
// Privacy: transcripts, prompts and replies are never logged or stored. Only error
// codes, counts and token usage leave this function.
import { LIMITS, NO_REMINDER, addDays, applyOps, cleanRep, okD, okH, type Answer, type Item, type Turn } from './core.ts';
import { buildRequest, cost, readMessage, type Effort, type Usage } from './claude.ts';

export type Config = {
  model: string;
  effort: Effort;
  min_app_version: string;
  price_input_per_mtok: number;
  price_output_per_mtok: number;
  price_cache_write_per_mtok: number;
  price_cache_read_per_mtok: number;
};

export type ClaudeMessage = { stop_reason: string | null; content: { type: string; text?: string }[]; usage: Usage };

export type Deps = {
  userFromToken: (token: string) => Promise<{ id: string } | null>;
  profile: (id: string) => Promise<{ ai_consent_at: string | null; analytics: boolean } | null>;
  config: () => Promise<Config>;
  beginRequest: (user: string, day: string) => Promise<string>; // ok | limit_reached | burst | paused
  refund: (user: string, day: string) => Promise<void>;
  recordUsage: (user: string, day: string, u: Usage, usd: number) => Promise<boolean>; // true = global cap just crossed
  claude: (params: ReturnType<typeof buildRequest>, signal: AbortSignal) => Promise<ClaudeMessage>;
  capture: (event: string, distinctId: string, props: Record<string, unknown>) => Promise<void>;
  log: (msg: string) => void; // error codes only
  timeoutMs?: number;
};

const MAX_BODY = 300_000;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const err = (status: number, code: string) => json(status, { code });

// "1.2.10" >= "1.2.9"
export function versionAtLeast(v: string, min: string) {
  const a = v.split('.').map((x) => parseInt(x, 10) || 0),
    b = min.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const dates = (v: unknown) => (Array.isArray(v) ? v.filter(okD).slice(0, 400) : []);

// Rebuilds each item from known fields only, dropping anything malformed.
export function cleanItems(v: unknown): Item[] {
  if (!Array.isArray(v)) return [];
  const out: Item[] = [];
  for (const x of v.slice(0, LIMITS.items)) {
    if (!x || typeof x !== 'object') continue;
    const o = x as Record<string, unknown>;
    const id = str(o.id, 64),
      t = str(o.t, LIMITS.title).trim();
    if (!id || !t || !okD(o.d)) continue;
    const rem = typeof o.rem === 'number' && Number.isInteger(o.rem) && o.rem >= NO_REMINDER && o.rem <= 10080 ? o.rem : null;
    out.push({
      id,
      t,
      d: o.d,
      h: okH(o.h) ? o.h : null,
      rep: o.rep ? cleanRep(o.rep, o.d) : null,
      ex: dates(o.ex),
      doneOn: dates(o.doneOn),
      done: o.done === true,
      del: false,
      c: typeof o.c === 'number' ? o.c : 0,
      rem,
    });
  }
  return out;
}

export function cleanHist(v: unknown): Turn[] {
  if (!Array.isArray(v)) return [];
  return v.slice(-LIMITS.turns).flatMap((h) => {
    if (!h || typeof h !== 'object') return [];
    const o = h as Record<string, unknown>;
    const ids = Array.isArray(o.ids) ? o.ids.filter((x): x is string => typeof x === 'string').slice(0, 50).map((x) => x.slice(0, 64)) : undefined;
    return [{ u: str(o.u, LIMITS.turnText), a: str(o.a, LIMITS.turnText), ids }];
  });
}

const utcToday = (ms: number) => new Date(ms).toISOString().slice(0, 10);
// Her local date can differ from UTC by at most one day (UTC-12 to UTC+14).
const plausibleToday = (today: string, ms: number) => {
  const u = utcToday(ms);
  return today === u || today === addDays(u, 1) || today === addDays(u, -1);
};

export async function handleUnderstand(req: Request, d: Deps): Promise<Response> {
  if (req.method !== 'POST') return err(405, 'method');
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const user = token ? await d.userFromToken(token).catch(() => null) : null;
  if (!user) return err(401, 'unauthorized');

  const cfg = await d.config();
  if (!versionAtLeast(req.headers.get('x-app-version') || '0', cfg.min_app_version)) return err(426, 'upgrade_required');

  const prof = await d.profile(user.id);
  if (!prof?.ai_consent_at) return err(403, 'consent_required');

  const raw = await req.text();
  if (raw.length > MAX_BODY) return err(413, 'bad_input');
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return err(400, 'bad_input');
  }
  const said = str(body.said, LIMITS.said).trim();
  const today = body.today,
    time = body.time;
  if (!said || !okD(today) || !okH(time) || !plausibleToday(today, Date.now())) return err(400, 'bad_input');
  const items = cleanItems(body.items),
    hist = cleanHist(body.hist);

  const gate = await d.beginRequest(user.id, today);
  if (gate === 'limit_reached') return err(429, 'limit_reached');
  if (gate === 'burst') return err(429, 'burst');
  if (gate === 'paused') return err(503, 'paused');
  if (gate !== 'ok') return err(500, 'server');

  const prices = {
    input: Number(cfg.price_input_per_mtok),
    output: Number(cfg.price_output_per_mtok),
    cacheWrite: Number(cfg.price_cache_write_per_mtok),
    cacheRead: Number(cfg.price_cache_read_per_mtok),
  };
  const total: Usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  const add = (u: Usage) => {
    total.input_tokens += u.input_tokens || 0;
    total.output_tokens += u.output_tokens || 0;
    total.cache_creation_input_tokens! += u.cache_creation_input_tokens || 0;
    total.cache_read_input_tokens! += u.cache_read_input_tokens || 0;
  };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), d.timeoutMs ?? 30_000);
  const t0 = Date.now();
  const input = { items, hist, said, today, time };
  let answer: Answer | null = null,
    code = '',
    calls = 0;
  try {
    // One retry on invalid output, no more.
    for (const retry of [false, true]) {
      calls++;
      const msg = await d.claude(buildRequest(input, { model: cfg.model, effort: cfg.effort, retry }), ctl.signal);
      add(msg.usage);
      try {
        answer = readMessage(msg);
        break;
      } catch (e) {
        code = (e as { code?: string })?.code || 'json';
        if (code !== 'json') break;
      }
    }
  } catch (e) {
    code = ctl.signal.aborted ? 'timeout' : 'ai_failed';
    d.log(`understand: claude ${code} ${(e as { status?: number })?.status ?? ''}`.trim());
  } finally {
    clearTimeout(timer);
  }
  const ms = Date.now() - t0;
  const usd = cost(total, prices);

  if (calls && total.input_tokens + total.output_tokens > 0) {
    const crossed = await d.recordUsage(user.id, today, total, usd).catch(() => false);
    if (crossed) await d.capture('ai_global_cap_reached', 'server', { cap_crossed: true }).catch(() => {});
  }
  // $ai_generation in privacy mode: model, tokens, cost and latency; never input or output.
  if (prof.analytics && calls)
    await d
      .capture('$ai_generation', user.id, {
        $ai_provider: 'anthropic',
        $ai_model: cfg.model,
        $ai_input_tokens: total.input_tokens,
        $ai_output_tokens: total.output_tokens,
        $ai_cache_read_input_tokens: total.cache_read_input_tokens,
        $ai_cache_creation_input_tokens: total.cache_creation_input_tokens,
        $ai_total_cost_usd: usd,
        $ai_latency: ms / 1000,
        $ai_is_error: !answer,
        $ai_http_status: answer ? 200 : 502,
        calls,
      })
      .catch(() => {});

  if (!answer) {
    await d.refund(user.id, today).catch(() => {});
    d.log(`understand: failed ${code}`);
    return err(code === 'timeout' ? 504 : 502, code === 'timeout' ? 'timeout' : 'ai_failed');
  }
  // Validate the ops against what she sent; the app validates again before saving.
  const itemsById = Object.fromEntries(items.map((x) => [x.id, x]));
  const dry = applyOps(itemsById, answer.ops, today);
  return json(200, { ...answer, rejected: dry.bad, usage: { input: total.input_tokens, output: total.output_tokens, cache_read: total.cache_read_input_tokens } });
}
