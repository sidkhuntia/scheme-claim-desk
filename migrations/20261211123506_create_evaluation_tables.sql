-- create evaluation tables
create table public.evaluation_run (
  id          uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  created_by  text not null default auth.uid() references auth."user" (id),
  line_count  integer not null default 0 check (line_count >= 0),
  created_at  timestamptz not null default now(),
  unique (tenant_id, id)
);

create table public.line_result (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenant (id) on delete cascade,
  run_id             uuid not null,
  invoice_line_id    uuid not null,
  rule_version_id    uuid,
  status             text not null check (status in
                       ('qualifies', 'outside_window', 'sku_not_covered', 'below_slab', 'benefit_mismatch', 'not_evaluated')),
  reason             text not null,
  expected_paise     bigint not null,
  given_paise        bigint not null,
  variance_paise     bigint not null,
  claimable_paise    bigint not null check (claimable_paise >= 0),
  -- the clause that decided it: {"field", "quote", "page", "source"}
  clause             jsonb,
  detail             jsonb,
  unique (run_id, invoice_line_id),
  foreign key (tenant_id, run_id) references public.evaluation_run (tenant_id, id) on delete cascade,
  foreign key (tenant_id, invoice_line_id) references public.invoice_line (tenant_id, id) on delete cascade,
  foreign key (tenant_id, rule_version_id) references public.scheme_rule_version (tenant_id, id)
);

create index line_result_tenant_id_run_id_idx on public.line_result (tenant_id, run_id);
create index line_result_tenant_id_invoice_line_id_idx on public.line_result (tenant_id, invoice_line_id);
create index line_result_tenant_id_rule_version_id_idx on public.line_result (tenant_id, rule_version_id);

alter table public.evaluation_run enable row level security;
alter table public.line_result enable row level security;

create policy "evaluation_run_select" on public.evaluation_run for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "evaluation_run_insert" on public.evaluation_run for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "evaluation_run_update" on public.evaluation_run for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "evaluation_run_delete" on public.evaluation_run for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.evaluation_run to authenticated;
create policy "line_result_select" on public.line_result for select to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "line_result_insert" on public.line_result for insert to authenticated
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "line_result_update" on public.line_result for update to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())))
  with check (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
create policy "line_result_delete" on public.line_result for delete to authenticated
  using (tenant_id in (select m.tenant_id from public.membership m where m.user_id = (select auth.uid())));
grant select, insert, update, delete on public.line_result to authenticated;
