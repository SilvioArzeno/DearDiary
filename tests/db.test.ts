/// <reference types="node" />
// Runs the real migration in PGlite (Postgres in WASM) with stand-ins for Supabase's
// roles and auth schema, then checks row level security, grants, sync and limits.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
let db: PGlite;

// Like Supabase: tables in public are exposed to the API roles unless revoked.
const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

async function as<T>(user: string | null, role: string, f: () => Promise<T>): Promise<T> {
  await db.exec(`reset role`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? '']);
  await db.exec(`set role ${role}`);
  try {
    return await f();
  } finally {
    await db.exec(`reset role`);
  }
}
const rows = async (sql: string, params: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, params)).rows;
const fails = async (f: () => Promise<unknown>) => {
  try {
    await f();
  } catch {
    return true;
  }
  return false;
};

before(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const dir = path.join(import.meta.dirname, '..', 'supabase', 'migrations');
  for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.query(`insert into auth.users (id, raw_user_meta_data) values ($1, '{"full_name":"Ana"}'), ($2, '{}')`, [A, B]);
});

test('sign-up trigger creates the profile without copying provider names', async () => {
  const r = await rows(`select id, name, plan from public.profiles order by id`);
  assert.deepEqual(r, [
    { id: A, name: null, plan: 'free' },
    { id: B, name: null, plan: 'free' },
  ]);
});

test('a user reads and writes only her own items', async () => {
  const item = (id: string, u: number) => ({ id, u, data: { t: 'Dentista', d: '2026-12-26' } });
  await as(A, 'authenticated', () => db.query(`select public.push_items($1::jsonb)`, [JSON.stringify([item('a1', 1)])]));
  await as(B, 'authenticated', () => db.query(`select public.push_items($1::jsonb)`, [JSON.stringify([item('b1', 1)])]));
  assert.deepEqual(await as(A, 'authenticated', () => rows(`select id from public.items`)), [{ id: 'a1' }]);
  assert.deepEqual(await as(B, 'authenticated', () => rows(`select id from public.items`)), [{ id: 'b1' }]);
  // B cannot change or delete A's row, nor insert as A.
  await as(B, 'authenticated', () => db.query(`update public.items set data = '{}' where id = 'a1'`));
  await as(B, 'authenticated', () => db.query(`delete from public.items where id = 'a1'`));
  assert(await as(B, 'authenticated', () => fails(() => db.query(`insert into public.items (owner, id, data, u) values ($1, 'x', '{}', 1)`, [A]))));
  assert.equal((await rows(`select count(*)::int as n from public.items where id = 'a1' and data ->> 't' = 'Dentista'`))[0].n, 1);
  // Anonymous sees nothing.
  assert(await as(null, 'anon', () => fails(() => rows(`select * from public.items`))));
});

test('sync: latest change wins, ties are deterministic, future stamps are rejected', async () => {
  const push = (rowsIn: unknown[]) =>
    as(A, 'authenticated', async () => (await rows(`select public.push_items($1::jsonb) as r`, [JSON.stringify(rowsIn)]))[0].r as string[]);
  await push([{ id: 's1', u: 100, data: { t: 'v100' } }]);
  await push([{ id: 's1', u: 50, data: { t: 'older' } }]); // a slow phone sends an older change
  assert.equal((await rows(`select data ->> 't' as t from public.items where id = 's1'`))[0].t, 'v100');
  await push([{ id: 's1', u: 200, data: { t: 'v200' }, deleted: true }]);
  const r1 = (await rows(`select data ->> 't' as t, deleted from public.items where id = 's1'`))[0];
  assert.deepEqual(r1, { t: 'v200', deleted: true }, 'deleted flags travel like other changes');
  await push([{ id: 's1', u: 200, data: { t: 'v200-a' } }]);
  await push([{ id: 's1', u: 200, data: { t: 'v200-b' } }]);
  await push([{ id: 's1', u: 200, data: { t: 'v200-a' } }]);
  assert.equal((await rows(`select data ->> 't' as t from public.items where id = 's1'`))[0].t, 'v200-b', 'same order on every device');
  const rejected = await push([{ id: 'future', u: Date.now() + 3600_000, data: {} }]);
  assert.deepEqual(rejected, ['future']);
  assert.equal((await rows(`select count(*)::int as n from public.items where id = 'future'`))[0].n, 0);
});

test('updated_at is set by the server, not the client', async () => {
  await as(A, 'authenticated', () =>
    db.query(`insert into public.items (id, data, u, updated_at) values ('t1', '{}', 1, '2000-01-01')`),
  );
  const r = (await rows(`select updated_at > now() - interval '1 minute' as fresh from public.items where id = 't1'`))[0];
  assert.equal(r.fresh, true);
});

test('profile: own row only, and plan columns are not writable by clients', async () => {
  assert.deepEqual(await as(A, 'authenticated', () => rows(`select id from public.profiles`)), [{ id: A }]);
  await as(A, 'authenticated', () => db.query(`update public.profiles set ai_consent_at = now(), ai_consent_version = '1' where id = $1`, [A]));
  assert.equal((await rows(`select ai_consent_version from public.profiles where id = $1`, [A]))[0].ai_consent_version, '1');
  assert(await as(A, 'authenticated', () => fails(() => db.query(`update public.profiles set plan = 'pro' where id = $1`, [A]))));
  assert(await as(A, 'authenticated', () => fails(() => db.query(`update public.profiles set plan_expires_at = now()`))));
});

test('usage, config and server tables are closed to clients', async () => {
  assert(await as(A, 'authenticated', () => fails(() => db.query(`insert into public.usage_daily (user_id, day) values ($1, '2026-12-23')`, [A]))));
  assert(await as(A, 'authenticated', () => fails(() => db.query(`update public.app_config set daily_limit = 1000`))));
  assert(await as(A, 'authenticated', () => fails(() => rows(`select * from public.apple_tokens`))));
  assert(await as(A, 'authenticated', () => fails(() => rows(`select * from public.usage_global`))));
  assert(await as(A, 'authenticated', () => fails(() => rows(`select public.begin_request($1, '2026-12-23')`, [A]))));
  assert(await as(A, 'authenticated', () => fails(() => rows(`select public.apply_plan($1, 'pro', null, 1)`, [A]))));
  assert.equal((await as(null, 'anon', () => rows(`select daily_limit from public.app_config`)))[0].daily_limit, 40);
});

test('daily limit, burst limit and global cap', async () => {
  const begin = async (u: string, day: string) =>
    as(null, 'service_role', async () => (await rows(`select public.begin_request($1, $2) as r`, [u, day]))[0].r);
  // Burst: 6 per minute.
  const out: unknown[] = [];
  for (let i = 0; i < 7; i++) out.push(await begin(B, '2026-12-01'));
  assert.deepEqual(out, ['ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'burst']);
  // Daily: 40. Pretend the burst window passed and 39 requests were used.
  await db.query(`update public.usage_daily set requests = 39, burst_start = now() - interval '2 minutes' where user_id = $1`, [B]);
  assert.equal(await begin(B, '2026-12-01'), 'ok');
  assert.equal(await begin(B, '2026-12-01'), 'limit_reached');
  assert.equal(await begin(B, '2026-12-02'), 'ok', 'a new local day starts fresh');
  // Plan limits only apply when the paywall is on.
  await db.exec(`update public.app_config set paywall_enabled = true`);
  await db.query(`update public.usage_daily set requests = 10, burst_count = 0 where user_id = $1 and day = '2026-12-02'`, [B]);
  assert.equal(await begin(B, '2026-12-02'), 'limit_reached', 'free: 10');
  await as(null, 'service_role', () => db.query(`select public.apply_plan($1, 'pro', now() + interval '30 days', 5)`, [B]));
  assert.equal(await begin(B, '2026-12-02'), 'ok', 'pro: 100');
  await as(null, 'service_role', () => db.query(`select public.apply_plan($1, 'free', null, 3)`, [B]));
  assert.equal((await rows(`select plan from public.profiles where id = $1`, [B]))[0].plan, 'pro', 'an older event does not undo a newer one');
  await db.exec(`update public.app_config set paywall_enabled = false`);
  // Global cap: record spending above it, the next call is paused and the alert fires once.
  await db.exec(`update public.app_config set global_daily_cap_usd = 0.01`);
  const rec = async () =>
    as(null, 'service_role', async () => (await rows(`select public.record_usage($1, '2026-12-02', 100, 50, 0, 0, 0.02) as r`, [B]))[0].r);
  assert.equal(await rec(), true);
  assert.equal(await rec(), false);
  assert.equal(await begin(A, '2026-12-02'), 'paused');
  await db.exec(`update public.app_config set global_daily_cap_usd = 20`);
});

test('deleting the auth user removes all her data', async () => {
  await db.query(`delete from auth.users where id = $1`, [B]);
  for (const t of ['profiles where id', 'items where owner', 'usage_daily where user_id'])
    assert.equal((await rows(`select count(*)::int as n from public.${t} = $1`, [B]))[0].n, 0, t);
});
