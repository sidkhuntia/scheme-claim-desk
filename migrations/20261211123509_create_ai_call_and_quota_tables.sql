-- create ai call and quota tables
-- Members can read their tenant's AI log. Writes and the quota counters belong to the server
-- (service_role): a user must not be able to raise their own limit.
create table public.ai_call (
  id             uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  user_id        text not null references auth."user" (id) on delete cascade,
  task           text not null check (task in
                   ('circular_extraction', 'sku_mapping', 'column_mapping', 'credit_note', 'dispute_draft')),
  model_id       text not null,
  input_tokens   integer not null default 0 check (input_tokens >= 0),
  output_tokens  integer not null default 0 check (output_tokens >= 0),
  outcome        text not null check (outcome in ('ok', 'invalid_output', 'over_quota', 'error')),
  created_at     timestamptz not null default now()
);

create index ai_call_tenant_id_created_at_idx on public.ai_call (tenant_id, created_at);

create table public.ai_quota (
  scope  text not null,
  day    date not null,
  runs   integer not null default 0 check (runs >= 0),
  primary key (scope, day)
);

alter table public.ai_call enable row level security;
alter table public.ai_quota enable row level security;

create policy "ai_call_select" on public.ai_call for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select on public.ai_call to authenticated;
grant select, insert on public.ai_call to service_role;
grant select, insert, update on public.ai_quota to service_role;

-- Check-and-bump for one user and for the whole app, in one transaction. Both counter rows are
-- locked (global first, always) before they are read, so concurrent callers cannot slip past a
-- limit. Returns 'ok', 'user_limit' or 'global_limit'; nothing is counted unless it is 'ok'.
-- The day is the IST calendar day. SECURITY INVOKER, executable by service_role only.
create function public.consume_ai_run(p_user text, p_user_limit integer, p_global_limit integer)
returns text
language plpgsql
set search_path = ''
as $$
declare
  d       date := (now() at time zone 'Asia/Kolkata')::date;
  u_scope text := 'user:' || p_user;
  g_runs  integer;
  u_runs  integer;
begin
  insert into public.ai_quota (scope, day, runs) values ('global', d, 0), (u_scope, d, 0)
    on conflict do nothing;
  select runs into g_runs from public.ai_quota where scope = 'global' and day = d for update;
  select runs into u_runs from public.ai_quota where scope = u_scope and day = d for update;
  if g_runs >= p_global_limit then return 'global_limit'; end if;
  if u_runs >= p_user_limit then return 'user_limit'; end if;
  update public.ai_quota set runs = runs + 1 where day = d and scope in ('global', u_scope);
  return 'ok';
end
$$;

revoke execute on function public.consume_ai_run(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_run(text, integer, integer) to service_role;

-- server-side writes (demo seeding and reset, imports run for a user are RLS-bound and need no grant)
grant select, insert, update, delete on all tables in schema public to service_role;
