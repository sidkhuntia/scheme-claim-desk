-- create invoice and import tables
create table public.column_mapping (
  id                uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  -- hash of the file's header row, so a known layout is recognised on the next upload
  layout_signature  text not null,
  mapping           jsonb not null,
  created_at        timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, layout_signature)
);

create table public.import_batch (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  file_name          text not null,
  column_mapping_id  uuid,
  line_count         integer not null default 0 check (line_count >= 0),
  imported_by        text not null default auth.uid() references auth."user" (id),
  created_at         timestamptz not null default now(),
  unique (tenant_id, id),
  foreign key (tenant_id, column_mapping_id) references public.column_mapping (tenant_id, id)
);

-- voucher_no is unique per tenant, so importing the same file twice changes nothing
create table public.invoice (
  id               uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  voucher_no       text not null,
  invoice_date     date not null,
  retailer_id      uuid not null,
  import_batch_id  uuid,
  created_at       timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, voucher_no),
  foreign key (tenant_id, retailer_id) references public.retailer (tenant_id, id),
  foreign key (tenant_id, import_batch_id) references public.import_batch (tenant_id, id) on delete set null (import_batch_id)
);

-- money is integer paise
create table public.invoice_line (
  id                    uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  invoice_id            uuid not null,
  line_no               integer not null check (line_no >= 1),
  sku_id                uuid not null,
  brand_id              uuid not null,
  quantity              integer not null check (quantity >= 0),
  free_quantity         integer not null default 0 check (free_quantity >= 0),
  rate_paise            bigint not null check (rate_paise >= 0),
  gross_paise           bigint not null check (gross_paise >= 0),
  gst_paise             bigint not null default 0 check (gst_paise >= 0),
  discount_given_paise  bigint not null default 0 check (discount_given_paise >= 0),
  unique (tenant_id, id),
  unique (invoice_id, line_no),
  foreign key (tenant_id, invoice_id) references public.invoice (tenant_id, id) on delete cascade,
  foreign key (tenant_id, sku_id) references public.sku (tenant_id, id),
  foreign key (tenant_id, brand_id) references public.brand (tenant_id, id)
);

create index invoice_tenant_id_invoice_date_idx on public.invoice (tenant_id, invoice_date);
create index invoice_tenant_id_retailer_id_idx on public.invoice (tenant_id, retailer_id);
create index invoice_line_tenant_id_invoice_id_idx on public.invoice_line (tenant_id, invoice_id);
create index invoice_line_tenant_id_sku_id_idx on public.invoice_line (tenant_id, sku_id);

alter table public.column_mapping enable row level security;
alter table public.import_batch enable row level security;
alter table public.invoice enable row level security;
alter table public.invoice_line enable row level security;

create policy "column_mapping_select" on public.column_mapping for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "column_mapping_insert" on public.column_mapping for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "column_mapping_update" on public.column_mapping for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "column_mapping_delete" on public.column_mapping for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.column_mapping to authenticated;
create policy "import_batch_select" on public.import_batch for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "import_batch_insert" on public.import_batch for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "import_batch_update" on public.import_batch for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "import_batch_delete" on public.import_batch for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.import_batch to authenticated;
create policy "invoice_select" on public.invoice for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "invoice_insert" on public.invoice for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "invoice_update" on public.invoice for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "invoice_delete" on public.invoice for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.invoice to authenticated;
create policy "invoice_line_select" on public.invoice_line for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "invoice_line_insert" on public.invoice_line for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "invoice_line_update" on public.invoice_line for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "invoice_line_delete" on public.invoice_line for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.invoice_line to authenticated;
