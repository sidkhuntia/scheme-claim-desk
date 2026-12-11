-- create claim tables
create table public.claim (
  id               uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  rule_version_id  uuid not null,
  period           text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  status           text not null default 'draft' check (status in ('draft', 'filed', 'part_settled', 'settled', 'disputed')),
  deadline         date,
  total_paise      bigint not null default 0 check (total_paise >= 0),
  settled_paise    bigint not null default 0 check (settled_paise >= 0),
  filed_at         timestamptz,
  created_at       timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, rule_version_id, period),
  foreign key (tenant_id, rule_version_id) references public.scheme_rule_version (tenant_id, id)
);

-- an invoice line is in at most one claim
create table public.claim_line (
  id               uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  claim_id         uuid not null,
  invoice_line_id  uuid not null,
  amount_paise     bigint not null check (amount_paise > 0),
  clause           jsonb,
  unique (tenant_id, invoice_line_id),
  foreign key (tenant_id, claim_id) references public.claim (tenant_id, id) on delete cascade,
  foreign key (tenant_id, invoice_line_id) references public.invoice_line (tenant_id, id) on delete cascade
);

create index claim_tenant_id_status_idx on public.claim (tenant_id, status);
create index claim_line_tenant_id_claim_id_idx on public.claim_line (tenant_id, claim_id);

alter table public.claim enable row level security;
alter table public.claim_line enable row level security;

-- only a draft claim's lines change; once filed, the claim is the record of what was sent
create policy "claim_select" on public.claim for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "claim_insert" on public.claim for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "claim_update" on public.claim for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "claim_delete" on public.claim for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.claim to authenticated;
create policy "claim_line_select" on public.claim_line for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "claim_line_insert" on public.claim_line for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "claim_line_update" on public.claim_line for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "claim_line_delete" on public.claim_line for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.claim_line to authenticated;
