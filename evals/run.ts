// Runs evals/cases.json against the real model. Usage: npm run eval [-- --only <category|id>] [-- --limit N]
// Env: ANTHROPIC_API_KEY, MODEL, ANTHROPIC_BASE_URL, EFFORT (low|medium|high), CONCURRENCY,
// PRICE_IN / PRICE_OUT (USD per million tokens, only for a non-default model). See evals/README.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { applyOps, selectRelevant, type Answer } from '../supabase/functions/_shared/core.ts';
import {
  buildRequest,
  readMessage,
  cost,
  HAIKU_PRICES,
  DEFAULT_MODEL,
  type Effort,
  type Prices,
  type Usage,
} from '../supabase/functions/_shared/claude.ts';
import { CATEGORIES, expandAgenda, score, validateCases, type Case, type WrongDate } from './score.ts';

const dir = fileURLToPath(new URL('.', import.meta.url));
const all = JSON.parse(readFileSync(dir + 'cases.json', 'utf8')) as Case[];

const errs = validateCases(all);
if (errs.length) {
  console.error(`cases.json has ${errs.length} problem(s):`);
  for (const e of errs) console.error('  ' + e);
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = flag('--only'),
  limit = Number(flag('--limit')) || Infinity;
const cases = all.filter((c) => !only || c.category === only || c.id === only).slice(0, limit);

if (!process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY is not set, so no model calls were made.');
  console.log(`cases.json is valid: ${all.length} cases, every expected id exists in its agenda.`);
  for (const cat of CATEGORIES) console.log(`  ${cat.padEnd(24)} ${all.filter((c) => c.category === cat).length}`);
  if (only || limit !== Infinity) console.log(`(--only/--limit would select ${cases.length} case(s))`);
  console.log('Set ANTHROPIC_API_KEY to run the eval.');
  process.exit(0);
}
if (!cases.length) {
  console.error(`No cases match --only ${only}`);
  process.exit(1);
}

const model = process.env.MODEL || DEFAULT_MODEL;
const effort = (process.env.EFFORT || 'low') as Effort;
if (!['low', 'medium', 'high'].includes(effort)) {
  console.error('EFFORT must be low, medium or high');
  process.exit(1);
}
const concurrency = Math.max(1, Number(process.env.CONCURRENCY) || 4);
let prices: Prices | null = null;
if (model === DEFAULT_MODEL) prices = HAIKU_PRICES;
else if (process.env.PRICE_IN && process.env.PRICE_OUT) {
  const pin = Number(process.env.PRICE_IN);
  prices = { input: pin, output: Number(process.env.PRICE_OUT), cacheWrite: pin * 1.25, cacheRead: pin * 0.1 };
}

const client = new Anthropic({ baseURL: process.env.ANTHROPIC_BASE_URL || undefined });

type Result = {
  id: string;
  category: string;
  said: string;
  pass: boolean;
  fails: string[];
  wrongDates: WrongDate[];
  bad: number;
  answer: Answer | null;
  log: { k: string; t: string; on: string }[];
  usage: Required<Usage>;
  ms: number;
  retried: boolean;
  error?: string;
};

async function runCase(c: Case): Promise<Result> {
  const items = expandAgenda(c.agenda);
  const input = { items: selectRelevant(items, c.said, c.today), hist: c.hist || [], said: c.said, today: c.today, time: c.time };
  const usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
  const call = async (retry: boolean) => {
    // The request carries output_config, which the SDK types may not list; the API accepts it.
    const msg = (await client.messages.create(
      buildRequest(input, { model, effort, retry }) as unknown as Anthropic.MessageCreateParamsNonStreaming,
    )) as Anthropic.Message;
    usage.input_tokens += msg.usage.input_tokens;
    usage.output_tokens += msg.usage.output_tokens;
    usage.cache_creation_input_tokens += msg.usage.cache_creation_input_tokens || 0;
    usage.cache_read_input_tokens += msg.usage.cache_read_input_tokens || 0;
    return readMessage(msg);
  };
  const base = { id: c.id, category: c.category, said: c.said, usage, retried: false };
  const t0 = Date.now();
  let answer: Answer;
  try {
    try {
      answer = await call(false);
    } catch (e) {
      if ((e as { code?: string }).code !== 'json') throw e;
      base.retried = true;
      answer = await call(true);
    }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw e;
    const error =
      e instanceof Anthropic.APIError
        ? `API ${e.status ?? ''} ${e.message}`
        : (e as { code?: string }).code
          ? `model reply: ${(e as { code: string }).code}`
          : String(e);
    return { ...base, pass: false, fails: [error], wrongDates: [], bad: 0, answer: null, log: [], ms: Date.now() - t0, error };
  }
  const ms = Date.now() - t0;
  const r = applyOps(items, answer.ops, c.today);
  const s = score(c, answer, r.bad);
  return {
    ...base,
    ...s,
    bad: r.bad,
    answer,
    log: r.log.map((l) => ({ k: l.k, t: l.x.t, on: l.on })),
    ms,
  };
}

console.log(`Running ${cases.length} case(s) on ${model}, effort ${effort}, concurrency ${concurrency}...`);
const results: Result[] = [];
let next = 0;
async function worker() {
  while (next < cases.length) {
    const c = cases[next++];
    const r = await runCase(c);
    results.push(r);
    console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id}${r.pass ? '' : '\n     ' + r.fails.join('\n     ')}`);
  }
}
try {
  await Promise.all(Array.from({ length: concurrency }, worker));
} catch (e) {
  if (e instanceof Anthropic.AuthenticationError) {
    console.error('The API rejected the key (401). Check ANTHROPIC_API_KEY.');
    process.exit(1);
  }
  throw e;
}
results.sort((a, b) => cases.findIndex((c) => c.id === a.id) - cases.findIndex((c) => c.id === b.id));

const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) + '%' : '-');
const passed = results.filter((r) => r.pass).length;
const ok = results.filter((r) => !r.error);
const avg = (f: (r: Result) => number) => (ok.length ? ok.reduce((s, r) => s + f(r), 0) / ok.length : 0);
const wrong = results.filter((r) => r.wrongDates.length);
const bad = results.filter((r) => r.bad);
const errors = results.filter((r) => r.error);

console.log('\n=============== RESULTS ===============');
console.log(`Model ${model}, effort ${effort}`);
console.log(`Accuracy: ${passed}/${results.length} (${pct(passed, results.length)})`);
console.log('\nBy category:');
for (const cat of CATEGORIES) {
  const rs = results.filter((r) => r.category === cat);
  if (rs.length) {
    const p = rs.filter((r) => r.pass).length;
    console.log(`  ${cat.padEnd(24)} ${String(p).padStart(3)}/${String(rs.length).padEnd(3)} ${pct(p, rs.length)}`);
  }
}
console.log(`\n!!! WRONG DATES SAVED SILENTLY: ${wrong.length} case(s) !!!`);
for (const r of wrong)
  for (const w of r.wrongDates) console.log(`  ${r.id}: saved ${w.got}, expected ${w.want ?? 'a question'}  ("${r.said}")`);
console.log(`\nInvalid/rejected ops (bad): ${bad.reduce((s, r) => s + r.bad, 0)} in ${bad.length} case(s)`);
for (const r of bad) console.log(`  ${r.id}: ${r.bad}`);
if (errors.length) {
  console.log(`\nAPI/reply errors: ${errors.length}`);
  for (const r of errors) console.log(`  ${r.id}: ${r.error}`);
}
console.log(`\nRetried after invalid JSON: ${results.filter((r) => r.retried).length}`);
console.log(
  `Average tokens per sentence: input ${avg((r) => r.usage.input_tokens).toFixed(0)}, output ${avg((r) => r.usage.output_tokens).toFixed(0)}, ` +
    `cache read ${avg((r) => r.usage.cache_read_input_tokens).toFixed(0)}, cache write ${avg((r) => r.usage.cache_creation_input_tokens).toFixed(0)}`,
);
console.log(`Average latency: ${(avg((r) => r.ms) / 1000).toFixed(2)} s`);
const perSentence = prices ? avg((r) => cost(r.usage, prices)) : null;
console.log(
  perSentence === null
    ? 'Cost per sentence: unknown (set PRICE_IN and PRICE_OUT, USD per million tokens)'
    : `Cost per sentence: $${perSentence.toFixed(6)} (${(perSentence * 1000).toFixed(3)} USD per 1000)`,
);

const outDir = dir + 'results/';
mkdirSync(outDir, { recursive: true });
const file = `${outDir}${new Date().toISOString().replace(/[:.]/g, '-')}-${model.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`;
writeFileSync(
  file,
  JSON.stringify(
    {
      model,
      effort,
      when: new Date().toISOString(),
      accuracy: results.length ? passed / results.length : 0,
      passed,
      total: results.length,
      wrongDatesSilently: wrong.length,
      badOps: bad.reduce((s, r) => s + r.bad, 0),
      costPerSentence: perSentence,
      results,
    },
    null,
    2,
  ),
);
console.log(`\nFull results: ${file}`);
