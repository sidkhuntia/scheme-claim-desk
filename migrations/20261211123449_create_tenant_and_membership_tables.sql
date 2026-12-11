-- create tenant and membership tables
-- A tenant is one distributor. Users reach a tenant only through membership, and every
-- other table is scoped by tenant_id. Both tables are written by service_role only (sign-up
-- and demo sign-in run on the server); members can read what they belong to.
create table public.tenant (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  is_demo     boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.membership (
  tenant_id   uuid not null references public.tenant (id) on delete cascade,
  user_id     text not null references auth."user" (id) on delete cascade,
  role        text not null default 'member' check (role in ('owner', 'member')),
  created_at  timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create index membership_user_id_idx on public.membership (user_id);

alter table public.tenant enable row level security;
alter table public.membership enable row level security;

-- reading membership as the caller (no helper function) keeps the policies below free of recursion
create policy "membership_select_own" on public.membership for select to authenticated
  using (user_id = (select auth.uid()));

create policy "tenant_select_member" on public.tenant for select to authenticated
  using (id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));

grant select on public.tenant, public.membership to authenticated;
grant select, insert, update, delete on public.tenant, public.membership to service_role;
