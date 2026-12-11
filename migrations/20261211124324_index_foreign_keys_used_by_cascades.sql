-- index foreign keys used by cascades
create index invoice_line_brand_id_idx on public.invoice_line (tenant_id, brand_id);
create index sku_mapping_sku_id_idx on public.sku_mapping (tenant_id, sku_id);
create index invoice_import_batch_id_idx on public.invoice (tenant_id, import_batch_id);
create index scheme_rule_version_circular_id_idx on public.scheme_rule_version (tenant_id, circular_id);
create index circular_brand_id_idx on public.circular (tenant_id, brand_id);
