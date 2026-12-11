-- create brand, sku and retailer tables
create table public.brand (
  id          uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  name        text not null,
  created_at  timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, name)
);

create table public.sku (
  id          uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  brand_id    uuid not null,
  code        text not null,
  name        text not null,
  pack_size   numeric not null check (pack_size > 0),
  unit        text not null check (unit in ('g', 'kg', 'ml', 'l', 'pc')),
  mrp_paise   bigint not null check (mrp_paise >= 0),
  created_at  timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, code),
  foreign key (tenant_id, brand_id) references public.brand (tenant_id, id) on delete cascade
);

create table public.retailer (
  id          uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  name        text not null,
  city        text,
  created_at  timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, name)
);

create index sku_tenant_id_brand_id_idx on public.sku (tenant_id, brand_id);

alter table public.brand enable row level security;
alter table public.sku enable row level security;
alter table public.retailer enable row level security;

create policy "brand_select" on public.brand for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "brand_insert" on public.brand for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "brand_update" on public.brand for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "brand_delete" on public.brand for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.brand to authenticated;
create policy "sku_select" on public.sku for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "sku_insert" on public.sku for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "sku_update" on public.sku for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "sku_delete" on public.sku for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.sku to authenticated;
create policy "retailer_select" on public.retailer for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "retailer_insert" on public.retailer for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "retailer_update" on public.retailer for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "retailer_delete" on public.retailer for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.retailer to authenticated;
