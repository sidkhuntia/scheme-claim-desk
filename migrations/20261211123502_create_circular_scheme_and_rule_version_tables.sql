-- create circular, scheme and rule version tables
create table public.circular (
  id              uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  brand_id        uuid,
  s3_key          text,
  file_name       text not null,
  content_type    text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  -- [{"page": 1, "text": "..."}]: the text the quote verifier searches
  pages           jsonb,
  has_text_layer  boolean,
  status          text not null default 'uploaded' check (status in ('uploaded', 'read', 'failed')),
  uploaded_by     text not null default auth.uid() references auth."user" (id),
  created_at      timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brand (tenant_id, id)
);

create table public.scheme (
  id            uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  brand_id      uuid not null,
  scheme_code   text not null,
  created_at    timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, brand_id, scheme_code),
  foreign key (tenant_id, brand_id) references public.brand (tenant_id, id) on delete cascade
);

-- One row per version of a scheme's rule. A confirmed version never changes: an edit is a new
-- row with the next version number.
create table public.scheme_rule_version (
  id            uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  scheme_id     uuid not null,
  circular_id   uuid,
  version       integer not null check (version >= 1),
  status        text not null default 'draft' check (status in ('draft', 'confirmed', 'unsupported')),
  scheme_type   text not null check (scheme_type in ('slab_monthly_value', 'free_goods', 'flat_percent', 'unsupported')),
  -- the typed rule with per-field provenance (value, quote, page, source); null for an unsupported type
  rule          jsonb,
  -- [{"question": "...", "answer": null}]; every answer is needed before confirming
  ambiguities   jsonb not null default '[]',
  confirmed_by  text references auth."user" (id),
  confirmed_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (tenant_id, id),
  unique (scheme_id, version),
  foreign key (tenant_id, scheme_id) references public.scheme (tenant_id, id) on delete cascade,
  foreign key (tenant_id, circular_id) references public.circular (tenant_id, id),
  check (status <> 'confirmed' or (rule is not null and confirmed_at is not null and confirmed_by is not null)),
  check (status <> 'unsupported' or scheme_type = 'unsupported')
);

create function public.reject_confirmed_rule_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'confirmed' then
    raise exception 'a confirmed rule version cannot be changed; create the next version' using errcode = '55000';
  end if;
  return new;
end
$$;

create trigger scheme_rule_version_frozen before update on public.scheme_rule_version
  for each row execute function public.reject_confirmed_rule_change();

-- circular wording of a product, mapped to a catalogue SKU, per brand
create table public.sku_mapping (
  id             uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  brand_id       uuid not null,
  circular_text  text not null,
  sku_id         uuid not null,
  source         text not null check (source in ('model_checked', 'user')),
  created_at     timestamptz not null default now(),
  unique (tenant_id, brand_id, circular_text, sku_id),
  foreign key (tenant_id, brand_id) references public.brand (tenant_id, id) on delete cascade,
  foreign key (tenant_id, sku_id) references public.sku (tenant_id, id) on delete cascade
);

create index circular_tenant_id_idx on public.circular (tenant_id);
create index scheme_rule_version_tenant_id_scheme_id_idx on public.scheme_rule_version (tenant_id, scheme_id);
create index sku_mapping_tenant_id_brand_id_idx on public.sku_mapping (tenant_id, brand_id);

alter table public.circular enable row level security;
alter table public.scheme enable row level security;
alter table public.scheme_rule_version enable row level security;
alter table public.sku_mapping enable row level security;

create policy "circular_select" on public.circular for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "circular_insert" on public.circular for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "circular_update" on public.circular for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "circular_delete" on public.circular for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.circular to authenticated;
create policy "scheme_select" on public.scheme for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "scheme_insert" on public.scheme for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "scheme_update" on public.scheme for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "scheme_delete" on public.scheme for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.scheme to authenticated;
-- a confirmed version can be read, never updated or deleted by a user
create policy "scheme_rule_version_select" on public.scheme_rule_version for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "scheme_rule_version_insert" on public.scheme_rule_version for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "scheme_rule_version_update" on public.scheme_rule_version for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid()))
    and status <> 'confirmed')
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "scheme_rule_version_delete" on public.scheme_rule_version for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid()))
    and status <> 'confirmed');
grant select, insert, update, delete on public.scheme_rule_version to authenticated;
create policy "sku_mapping_select" on public.sku_mapping for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "sku_mapping_insert" on public.sku_mapping for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "sku_mapping_update" on public.sku_mapping for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "sku_mapping_delete" on public.sku_mapping for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.sku_mapping to authenticated;
