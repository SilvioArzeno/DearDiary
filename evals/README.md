# Evals

Measures how well the model turns what she says into agenda changes. It uses the same
request (`supabase/functions/_shared/claude.ts`) and the same op checks (`core.applyOps`)
as the app, so what we measure is what we ship.

## Run

```sh
ANTHROPIC_API_KEY=... npm run eval
npm run eval -- --only ambiguous          # one category
npm run eval -- --only update-punta-cana-al-28   # one case
npm run eval -- --limit 10
```

Without `ANTHROPIC_API_KEY` it makes no calls: it checks `cases.json` (schema, dates, every
expected id exists in the case's agenda), prints the case count per category and exits 0.

| Env | Default | |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | | Required for a real run. Never printed. |
| `MODEL` | `claude-haiku-5-5` | Model id. |
| `ANTHROPIC_BASE_URL` | | Override the API base URL (proxy, gateway). |
| `EFFORT` | `low` | `low`, `medium` or `high`. |
| `CONCURRENCY` | `4` | Requests in flight. The SDK retries 429/5xx itself. |
| `PRICE_IN`, `PRICE_OUT` | | USD per million tokens, for cost with a non-default model (cache write = 1.25x input, read = 0.1x). |

Full results (every answer, failure reasons, tokens, applyOps log) go to
`evals/results/<timestamp>-<model>.json` (gitignored).

## Metrics

- **Accuracy**: cases where every expectation held, overall and per category.
- **Wrong dates saved silently**: the worst failure. An `add` or `update` that sets a date
  different from the expected one while the model did not ask. Also counts a dated
  add/update in a case where it should have asked (or must not add) instead. These are
  listed one by one.
- **Invalid/rejected ops (bad)**: ops `applyOps` refused (bad date, unknown id, a series op
  without scope...). Any bad op also fails the case.
- **Retried after invalid JSON**: replies that needed the single retry.
- **Average tokens**: input, output, cache read, cache write per sentence (both calls if retried).
- **Average latency**: wall time per sentence, including a retry.
- **Cost per sentence**: from `cost()` with `HAIKU_PRICES` for the default model, else `PRICE_IN`/`PRICE_OUT`.

## Cases

`cases.json` holds transcripts as the phone produces them (lowercase, mishearings, filler,
self-corrections, some English). Each case has `id`, `category`, `said`, `today`, `time`,
`agenda` (compact items `{id,t,d,h?,rep?,done?,doneOn?,ex?,rem?}`, expanded with defaults),
optional `hist` (`{u,a,ids?}`) and `expect`:

- `ops`: expected ops, matched as an unordered set. Each matcher may check `op`,
  `t_contains` (substring or list of alternatives, case and accent ignored), `d`, `h`,
  `h_null`, `rep_every`, `rep_n`, `rep_days`, `rem`, `id`, `scope`, `on`, `set_d`, `set_h`,
  `set_rep_every`, `set_keys_exactly`. For an update, `t`/`d`/`h`/`rep_*`/`rem` are read from `set`.
- `no_other_ops` (default true, only with `ops`): no ops beyond the expected ones.
- `no_ops`, `forbid_add`, `asks` (true: must ask; false: must not), `reply_empty`,
  `reply_contains` (searched in reply + ask; an inner list means any of).

Scoring lives in `score.ts` and is unit-tested in `tests/evals.test.ts`.
