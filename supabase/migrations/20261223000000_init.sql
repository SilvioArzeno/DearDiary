-- Mi Agenda: the whole server schema. Row level security on every table.
-- Clients (anon/authenticated) can only touch their own rows; usage, config and
-- billing state are written only by Edge Functions with the service role.

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text check (char_length(name) <= 200),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_expires_at timestamptz,
  plan_event_at bigint not null default 0, -- RevenueCat event time (ms) of the last plan change
  time_zone text check (char_length(time_zone) <= 64),
  ai_consent_at timestamptz,
  ai_consent_version text check (char_length(ai_consent_version) <= 20),
  analytics boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Clients may change only these columns; plan fields belong to the RevenueCat webhook.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, time_zone, ai_consent_at, ai_consent_version, analytics) on public.profiles to authenticated;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- No name here: the app saves it only from Sign in with Apple's first sign-in.
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- items ----------
-- `data` holds the item fields exactly as in core.ts (t, d, h, rep, ex, doneOn, done, del, c, rem).
create table public.items (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 16384),
  u bigint not null, -- client change time (ms); latest wins
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (owner, id)
);
create index items_owner_updated on public.items (owner, updated_at);
alter table public.items enable row level security;

create policy "read own items" on public.items for select to authenticated using (owner = (select auth.uid()));
create policy "insert own items" on public.items for insert to authenticated with check (owner = (select auth.uid()));
create policy "update own items" on public.items for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "delete own items" on public.items for delete to authenticated using (owner = (select auth.uid()));
revoke all on public.items from anon;
grant select, insert, update, delete on public.items to authenticated;

-- The server sets updated_at; the client cannot choose it.
create function public.items_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
create trigger items_touch before insert or update on public.items for each row execute function public.items_touch();

-- Push: upsert many rows, keeping the latest change per item. Ties are broken by the
-- row text so every device ends with the same value. Rows stamped more than 10 minutes
-- in the future are rejected. Returns the ids that were rejected.
create function public.push_items(rows jsonb) returns text[]
language plpgsql security invoker set search_path = '' as $$
declare
  r jsonb;
  rejected text[] := '{}';
  max_u bigint := (extract(epoch from now()) * 1000)::bigint + 600000;
begin
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 500 then
    raise exception 'bad_input';
  end if;
  for r in select * from jsonb_array_elements(rows) loop
    if (r ->> 'u')::bigint > max_u then
      rejected := rejected || (r ->> 'id');
      continue;
    end if;
    insert into public.items as i (owner, id, data, u, deleted)
    values ((select auth.uid()), r ->> 'id', r -> 'data', (r ->> 'u')::bigint, coalesce((r ->> 'deleted')::boolean, false))
    on conflict (owner, id) do update
      set data = excluded.data, u = excluded.u, deleted = excluded.deleted
      where (excluded.u, excluded.data::text) > (i.u, i.data::text);
  end loop;
  return rejected;
end $$;
revoke all on function public.push_items(jsonb) from public, anon;
grant execute on function public.push_items(jsonb) to authenticated;

-- ---------- usage ----------
create table public.usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null, -- her local date
  requests integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  burst_start timestamptz,
  burst_count integer not null default 0,
  primary key (user_id, day)
);
alter table public.usage_daily enable row level security;
create policy "read own usage" on public.usage_daily for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.usage_daily from anon, authenticated;
grant select on public.usage_daily to authenticated;

-- Spending across everyone, per UTC day, for the global cap.
create table public.usage_global (
  day date primary key,
  requests integer not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  alerted boolean not null default false
);
alter table public.usage_global enable row level security;
revoke all on public.usage_global from anon, authenticated;

-- ---------- config ----------
create table public.app_config (
  id smallint primary key default 1 check (id = 1),
  paywall_enabled boolean not null default false, -- mirror of the PostHog flag, for the server
  daily_limit integer not null default 40, -- everyone, while the paywall is off
  daily_limit_free integer not null default 10,
  daily_limit_pro integer not null default 100,
  burst_per_minute integer not null default 6,
  global_daily_cap_usd numeric(10, 2) not null default 20,
  price_input_per_mtok numeric(10, 4) not null default 0.10, -- Claude Haiku 5.5, prompts up to 100K
  price_output_per_mtok numeric(10, 4) not null default 0.50,
  price_cache_write_per_mtok numeric(10, 4) not null default 0.125,
  price_cache_read_per_mtok numeric(10, 4) not null default 0.01,
  min_app_version text not null default '1.0.0',
  model text not null default 'claude-haiku-5-5',
  effort text not null default 'low' check (effort in ('low', 'medium', 'high'))
);
insert into public.app_config (id) values (1);
alter table public.app_config enable row level security;
create policy "anyone reads config" on public.app_config for select to anon, authenticated using (true);
revoke all on public.app_config from anon, authenticated;
grant select on public.app_config to anon, authenticated;

-- ---------- server-only tables ----------
-- What Sign in with Apple revocation needs, stored at sign-in. Never readable by clients.
create table public.apple_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  created_at timestamptz not null default now()
);
alter table public.apple_tokens enable row level security;
revoke all on public.apple_tokens from anon, authenticated;

-- RevenueCat events already handled (webhooks can be delivered more than once).
create table public.webhook_events (
  id text primary key,
  received_at timestamptz not null default now()
);
alter table public.webhook_events enable row level security;
revoke all on public.webhook_events from anon, authenticated;

-- ---------- limits, checked and counted atomically before calling Claude ----------
-- Returns 'ok', 'limit_reached', 'burst' or 'paused'. The row lock on usage_daily makes
-- parallel requests from one person queue here, so none can slip past the limit.
create function public.begin_request(p_user uuid, p_day date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.app_config;
  prof public.profiles;
  lim integer;
  u public.usage_daily;
  g public.usage_global;
begin
  select * into cfg from public.app_config where id = 1;
  select * into g from public.usage_global where day = (now() at time zone 'utc')::date;
  if g.day is not null and g.cost_usd >= cfg.global_daily_cap_usd then
    return 'paused';
  end if;

  select * into prof from public.profiles where id = p_user;
  if not cfg.paywall_enabled then
    lim := cfg.daily_limit;
  elsif prof.plan = 'pro' and (prof.plan_expires_at is null or prof.plan_expires_at > now()) then
    lim := cfg.daily_limit_pro;
  else
    lim := cfg.daily_limit_free;
  end if;

  insert into public.usage_daily (user_id, day) values (p_user, p_day) on conflict do nothing;
  select * into u from public.usage_daily where user_id = p_user and day = p_day for update;

  if u.requests >= lim then
    return 'limit_reached';
  end if;
  if u.burst_start is not null and now() - u.burst_start < interval '1 minute' then
    if u.burst_count >= cfg.burst_per_minute then
      return 'burst';
    end if;
    update public.usage_daily set requests = requests + 1, burst_count = burst_count + 1
      where user_id = p_user and day = p_day;
  else
    update public.usage_daily set requests = requests + 1, burst_start = now(), burst_count = 1
      where user_id = p_user and day = p_day;
  end if;
  return 'ok';
end $$;

-- Adds tokens and cost after the call. Returns true the first time today's global spend
-- crosses the cap, so the caller can raise the alert once.
create function public.record_usage(
  p_user uuid, p_day date, p_in bigint, p_out bigint, p_cache_read bigint, p_cache_write bigint, p_cost numeric
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.app_config;
  g public.usage_global;
begin
  update public.usage_daily
    set input_tokens = input_tokens + p_in, output_tokens = output_tokens + p_out,
        cache_read_tokens = cache_read_tokens + p_cache_read, cache_write_tokens = cache_write_tokens + p_cache_write,
        cost_usd = cost_usd + p_cost
    where user_id = p_user and day = p_day;
  insert into public.usage_global (day, requests, cost_usd) values ((now() at time zone 'utc')::date, 1, p_cost)
    on conflict (day) do update set requests = usage_global.requests + 1, cost_usd = usage_global.cost_usd + p_cost
    returning * into g;
  select * into cfg from public.app_config where id = 1;
  if g.cost_usd >= cfg.global_daily_cap_usd and not g.alerted then
    update public.usage_global set alerted = true where day = g.day;
    return true;
  end if;
  return false;
end $$;

-- A failed call should not count against her.
create function public.refund_request(p_user uuid, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.usage_daily set requests = greatest(requests - 1, 0), burst_count = greatest(burst_count - 1, 0)
    where user_id = p_user and day = p_day;
end $$;

-- Applies a RevenueCat event unless a newer one was already applied.
create function public.apply_plan(p_user uuid, p_plan text, p_expires timestamptz, p_event_at bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set plan = p_plan, plan_expires_at = p_expires, plan_event_at = p_event_at
    where id = p_user and plan_event_at <= p_event_at;
end $$;

revoke all on function public.begin_request(uuid, date) from public, anon, authenticated;
revoke all on function public.record_usage(uuid, date, bigint, bigint, bigint, bigint, numeric) from public, anon, authenticated;
revoke all on function public.refund_request(uuid, date) from public, anon, authenticated;
revoke all on function public.apply_plan(uuid, text, timestamptz, bigint) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.begin_request(uuid, date) to service_role;
grant execute on function public.record_usage(uuid, date, bigint, bigint, bigint, bigint, numeric) to service_role;
grant execute on function public.refund_request(uuid, date) to service_role;
grant execute on function public.apply_plan(uuid, text, timestamptz, bigint) to service_role;
