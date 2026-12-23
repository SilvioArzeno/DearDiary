// How a Claude request for `understand` is built and how its reply is read.
// Shared by the Edge Function (Deno) and the eval runner (Node), so what we measure is
// what we ship. No SDK import here: callers pass the params to their own client.
import { RULES, buildContext, readAnswer, type Answer, type Item, type Turn } from './core.ts';

export const DEFAULT_MODEL = 'claude-haiku-5-5';
export type Effort = 'low' | 'medium' | 'high';

const REP = {
  type: 'object',
  additionalProperties: false,
  properties: {
    every: { type: 'string', enum: ['day', 'week', 'month', 'year'] },
    n: { type: 'integer' },
    days: { type: 'array', items: { type: 'integer' } },
    last: { type: 'boolean' },
    nth: { type: 'integer' },
    wd: { type: 'integer' },
    until: { type: 'string', format: 'date' },
  },
  required: ['every'],
};
const nullable = (s: object) => ({ anyOf: [s, { type: 'null' }] });
const DATE = { type: 'string', format: 'date' };
const TIME = { type: 'string', pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' };
const SCOPE = { type: 'string', enum: ['one', 'following', 'all'] };

// The reply always has this shape. core.applyOps still checks every op.
export const ANSWER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reply: { type: 'string' },
    ask: nullable({ type: 'string' }),
    voz: { type: 'boolean' },
    show: nullable(DATE),
    ops: {
      type: 'array',
      items: {
        anyOf: [
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              op: { const: 'add' },
              t: { type: 'string' },
              d: DATE,
              h: nullable(TIME),
              rep: nullable(REP),
              rem: nullable({ type: 'integer' }),
            },
            required: ['op', 't', 'd', 'h'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              op: { const: 'update' },
              id: { type: 'string' },
              scope: SCOPE,
              on: DATE,
              set: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  t: { type: 'string' },
                  d: DATE,
                  h: nullable(TIME),
                  rep: nullable(REP),
                  rem: nullable({ type: 'integer' }),
                },
              },
            },
            required: ['op', 'id', 'set'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: { op: { const: 'delete' }, id: { type: 'string' }, scope: SCOPE, on: DATE },
            required: ['op', 'id'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: { op: { const: 'done' }, id: { type: 'string' }, on: DATE, done: { type: 'boolean' } },
            required: ['op', 'id'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: { op: { const: 'undo' } },
            required: ['op'],
          },
        ],
      },
    },
  },
  required: ['reply', 'ask', 'voz', 'show', 'ops'],
};

export type BuildInput = { items: Item[]; hist: Turn[]; said: string; today: string; time: string };

// Rules first (fixed, cached), changing data last.
export function buildRequest(input: BuildInput, opts: { model?: string; effort?: Effort; retry?: boolean } = {}) {
  const context = buildContext(input.items, input.hist, input.said, input.today, input.time);
  return {
    model: opts.model || DEFAULT_MODEL,
    max_tokens: 4000,
    system: [{ type: 'text' as const, text: RULES, cache_control: { type: 'ephemeral' as const } }],
    messages: [
      {
        role: 'user' as const,
        content: opts.retry ? context + '\n\nIMPORTANTE: responde solo con el objeto JSON válido.' : context,
      },
    ],
    output_config: { effort: opts.effort || 'low', format: { type: 'json_schema' as const, schema: ANSWER_SCHEMA } },
  };
}

type Msg = { stop_reason: string | null; content: { type: string; text?: string }[] };

// Throws {code:'json'} for anything we should retry once, {code:'refusal'} otherwise.
export function readMessage(msg: Msg): Answer {
  if (msg.stop_reason === 'refusal') throw { code: 'refusal' };
  if (msg.stop_reason === 'max_tokens') throw { code: 'json' };
  const text = msg.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text || '')
    .join('');
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw { code: 'json' };
  }
  return readAnswer(v);
}

export type Usage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};
export type Prices = { input: number; output: number; cacheWrite: number; cacheRead: number }; // USD per million tokens

// Claude Haiku 5.5 list prices for prompts up to 100K tokens (cache write 1.25x, read 0.1x).
// The server reads the live values from app_config; these are the defaults.
export const HAIKU_PRICES: Prices = { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 };

export function cost(u: Usage, p: Prices): number {
  return (
    (u.input_tokens * p.input +
      u.output_tokens * p.output +
      (u.cache_creation_input_tokens || 0) * p.cacheWrite +
      (u.cache_read_input_tokens || 0) * p.cacheRead) /
    1e6
  );
}
