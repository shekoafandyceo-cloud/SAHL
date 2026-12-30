-- إضافة على local-setup.sql للشحن والسكانر (v97). بيانات وهمية. wh_core وwh_post متقلّدين (مش تحت الاختبار) والباقي دوال الحي بالحرف.
alter table public.orders add column if not exists tracking_no text, add column address text, add column manufacturer_note text, add column var text, add column customer_notes text,
  add column shipping_carrier text, add column carrier_ref text, add column ship_prov text, add column ship_city text, add column ship_area text, add column shipping_weight_kg numeric,
  add column jt_ship_attempted_at timestamptz, add column jt_ship_error text, add column jt_subscribe_error text, add column jt_sorting_code text, add column shipping_fee_estimated numeric,
  add column shipping_requested_at timestamptz, add column ship_note text, add column jt_remark text, add column jt_freight numeric, add column jt_cod_fee numeric, add column jt_fee_final boolean,
  add column jt_fee_for_status text, add column jt_cod_synced_at timestamptz, add column real_shipping_fee numeric, add column real_shipping_fee_at timestamptz, add column carrier_status_code text, add column carrier_status_at timestamptz, add column carrier_status_raw text;
grant all on public.orders to service_role;
create table public.tenants (id uuid primary key, active boolean default true, shipping_provider text, store_name text, sender_name text, sender_phone text, sender_prov text, sender_city text, sender_area text, sender_street text, shipping_api_key text);
insert into public.tenants values ('9c58b214-f11d-4de5-afc7-a0de0b903f36', true, 'jt', 'متجر تجربة', 'متجر تجربة', '01000000099', 'القاهرة', 'السلام', 'موقف بلبيس', 'شارع التجربة 1', 'local-bosta-key'),
  ('11111111-1111-4111-8111-111111111111', true, 'jt', 'متجر تاني', 'تاني', '01000000098', 'القاهرة', 'السلام', 'موقف بلبيس', 'شارع 2', 'other-key');
create table public.platform_settings (key text primary key, value text);
insert into public.platform_settings values ('jt_diag_token', 'local-diag-token-000000000000'), ('jt_production_enabled', 'true'), ('jt_cod_fee_pct', '1'), ('jt_cod_fee_min', '5'),
  ('jt_addorder_fields', '{"expressType":"EZ","deliveryType":"04","goodsType":"ITN1","operateType":1,"payType":"PP_PM"}');
create table public.jt_pca (id bigserial primary key, prov text, city text, area text default '');
insert into public.jt_pca (prov, city) values ('القاهرة', 'السلام'), ('الجيزة', 'المهندسين');
create table public.jt_pca_alias (tenant_id uuid, alias_norm text, prov text, city text, area text, updated_at timestamptz, primary key (tenant_id, alias_norm));
create function public.jt_secrets_v1(p_env text) returns jsonb language sql as $$ select '{"api_account":"1","private_key":"k","customer_code":"J1","password_processed":"P"}'::jsonb $$;
create table public.stock_products (id uuid primary key default gen_random_uuid(), tenant_id uuid, name text, parent_id uuid, active boolean default true);
insert into public.stock_products (id, tenant_id, name) values ('00000000-0000-4000-8000-0000000000c1', '9c58b214-f11d-4de5-afc7-a0de0b903f36', 'سلم معدني 3 دور');
create table public.stock_counts (id bigserial primary key, tenant_id uuid, applied_at timestamptz);
create table public.stock_count_lines (id bigserial primary key, count_id bigint, product_id uuid);
create table public.wh_config (tenant_id uuid primary key, enabled boolean default false, baseline_at timestamptz, hold_cancel_requested boolean default true);
insert into public.wh_config values ('9c58b214-f11d-4de5-afc7-a0de0b903f36', true, now() - interval '60 days');
create table public.wh_scans (id bigserial primary key, tenant_id uuid, client_id uuid, order_id uuid, tracking_no text, raw_code text, dir text, code text, applied boolean default false, source text default 'scanner', forced text, reason text,
  station text, scanned_by uuid, scanned_by_name text, result jsonb default '{}', reverses_scan_id bigint, reversed_at timestamptz, reversed_by_name text, reversed_by_scan_id bigint, created_at timestamptz default now(), unique (tenant_id, client_id));
create table public.wh_scan_lines (id bigserial primary key, tenant_id uuid, scan_id bigint, order_id uuid, dir text, line_no int, line_text text, item_key text, props_key text default '', var_key text default '', qty int, product_id uuid,
  matched_by text, state text, movement_id uuid, qty_after int, note text, resolved_at timestamptz, resolved_by_name text, created_at timestamptz default now(), unique (scan_id, line_no));
create table public.test_moves (id bigserial primary key, scan_id bigint, source text, note text);          -- كل نداء لـwh_post = حركة مخزون
create function app.wh_post(p_scan_id bigint, p_source text, p_by text, p_note text) returns void language sql as $$ insert into public.test_moves (scan_id, source, note) values (p_scan_id, p_source, p_note) $$;
create function app.wh_core(p_scan_id bigint, p_order_id uuid, p_mode text, p_force text, p_by text, p_is_admin boolean) returns jsonb language sql as $$ select jsonb_build_object('ok', true, 'code', 'core', 'order_id', p_order_id) $$;
create function app.wh_order_brief(p_order_id uuid) returns jsonb language sql as $$ select jsonb_build_object('id', p_order_id) $$;
create function app.wh_mirror_lines(a bigint, b bigint, c text, d text) returns void language sql as $$ insert into public.wh_scan_lines (tenant_id, scan_id, dir, line_no, qty, product_id, state) select tenant_id, a, c, line_no, qty, product_id, 'posted' from public.wh_scan_lines where scan_id = b $$;
create or replace function app.wh_key(t text) returns text language sql immutable as $$ select lower(btrim(t)) $$;

-- الـVault متقلّد (نفس أسماء الدوال والأعمدة، من غير تشفير)
create schema if not exists vault;
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, description text, secret text, updated_at timestamptz default now());
create view vault.decrypted_secrets as select id, name, description, secret as decrypted_secret, updated_at from vault.secrets;
create function vault.create_secret(new_secret text, new_name text default null, new_description text default '', new_key_id uuid default null) returns uuid language sql as $$ insert into vault.secrets (name, description, secret) values (new_name, new_description, new_secret) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null, new_key_id uuid default null) returns void language sql as $$ update vault.secrets set secret = coalesce(new_secret, secret), updated_at = now() where id = secret_id $$;
