-- allow a supplementary claim for a scheme and month that already has a filed claim
alter table public.claim add column part integer not null default 1 check (part >= 1);
alter table public.claim drop constraint claim_tenant_id_rule_version_id_period_key;
alter table public.claim add constraint claim_tenant_id_rule_version_id_period_part_key unique (tenant_id, rule_version_id, period, part);
