-- keep the rule card's working state with the version: the draft (every field with its status) and
-- the SKU mapping. A confirmed version is frozen with both, so the engine can be re-run later on
-- exactly what was confirmed.
alter table public.scheme_rule_version
  add column draft   jsonb,
  add column mapping jsonb;

-- deterministic matches are checked by code, not by a model
alter table public.sku_mapping drop constraint sku_mapping_source_check;
alter table public.sku_mapping
  add constraint sku_mapping_source_check check (source in ('matched', 'model_checked', 'user'));
