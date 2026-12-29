-- محاكاة محلية لشكل Supabase عشان نجرّب migration طلبات الاستبدال من غير ما نلمس الحي. بيانات وهمية بالكامل.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema app; create schema auth; create schema storage;
grant usage on schema public, app to anon, authenticated, service_role;
grant usage on schema auth, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
grant all on storage.objects to authenticated, anon, service_role;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
create publication supabase_realtime;
create table public.user_profiles (id uuid primary key, tenant_id uuid, full_name text, role text, active boolean default true);
create table public.orders (id uuid primary key default gen_random_uuid(), tenant_id uuid, order_uid text, phone text, alt_phone text, customer_name text, product_name text,
  total_cost numeric, jt_cod_amount numeric, city text, status text, status_log jsonb, status_changed_at timestamptz, exchange_of uuid references public.orders(id), created_at timestamptz default now(), unique (tenant_id, order_uid));
alter table public.orders enable row level security;
-- الدوال دي منسوخة من الحي بالحرف (29 ديسمبر)
create function app.current_tenant_id() returns uuid language sql stable security definer set search_path to 'public', 'app' as $$ select up.tenant_id from public.user_profiles up where up.id = auth.uid() and coalesce(up.active, true) = true limit 1 $$;
create function app.wh_me(out uid uuid, out tenant_id uuid, out name text, out is_admin boolean) returns record language sql stable security definer set search_path to 'public', 'app', 'pg_temp' as $$ select up.id, up.tenant_id, coalesce(nullif(btrim(up.full_name), ''), 'موظف'), up.role = 'admin' from user_profiles up where up.id = auth.uid() and coalesce(up.active, true) limit 1 $$;
create function app.try_timestamptz(p text) returns timestamptz language plpgsql stable as $$ begin return p::timestamptz; exception when others then return null; end $$;
create function app.ship_rank_p10(p text) returns text language sql immutable set search_path to 'pg_catalog' as $$
  select case when d ~ '^1[0125][0-9]{8}$' then d when d ~ '^01[0125][0-9]{8}$' then substr(d, 2) when d ~ '^201[0125][0-9]{8}$' then substr(d, 3)
    when d ~ '^2001[0125][0-9]{8}$' then substr(d, 4) when d ~ '^00201[0125][0-9]{8}$' then substr(d, 5) end
  from (select regexp_replace(translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g') as d) s $$;
create policy orders_sel on public.orders for select to authenticated using (tenant_id = (select app.current_tenant_id()));

insert into public.user_profiles values
 ('00000000-0000-4000-8000-0000000000a1', '9c58b214-f11d-4de5-afc7-a0de0b903f36', 'أدمن تجربة', 'admin', true),
 ('00000000-0000-4000-8000-0000000000e1', '9c58b214-f11d-4de5-afc7-a0de0b903f36', 'موظف تجربة', 'employee', true),
 ('00000000-0000-4000-8000-0000000000b1', '11111111-1111-4111-8111-111111111111', 'متجر تاني', 'admin', true);
insert into public.orders (id, tenant_id, order_uid, phone, alt_phone, customer_name, product_name, total_cost, city, status, status_log, status_changed_at) values
 ('00000000-0000-4000-8000-000000090001', '9c58b214-f11d-4de5-afc7-a0de0b903f36', '90001', '01000000001', '01200000009', 'عميل تجربة 1', 'سلم معدني 3 دور (عدد 1)', 1175, 'القاهرة', 'Delivered',
  jsonb_build_array('"نص قديم"'::jsonb, jsonb_build_object('to', 'Delivered', 'at', now() - interval '3 days')), now() - interval '1 day'),
 ('00000000-0000-4000-8000-000000090002', '9c58b214-f11d-4de5-afc7-a0de0b903f36', '90002', '+201000000002', null, 'عميل تجربة 2', 'تيربو 5 أدوار (عدد 1)', 1465, 'الجيزة', 'delivered', '[]', now() - interval '20 days'),
 ('00000000-0000-4000-8000-000000090003', '9c58b214-f11d-4de5-afc7-a0de0b903f36', '90003', '01000000003', null, 'عميل تجربة 3', 'منظم مكتب (عدد 1)', 399, 'طنطا', 'pending', '[]', now()),
 ('00000000-0000-4000-8000-000000090004', '9c58b214-f11d-4de5-afc7-a0de0b903f36', '90004', '01000000004', null, 'عميل تجربة 4', 'منظم مكتب (عدد 1)', 399, 'طنطا', 'BOSTA AUTO', '[]', now()),
 ('00000000-0000-4000-8000-000000090005', '9c58b214-f11d-4de5-afc7-a0de0b903f36', 'W-5', '01000000005', null, 'عميل تجربة 5', 'سلم (عدد 1)', 1175, 'طنطا', 'cancelled', '[]', now()),
 ('00000000-0000-4000-8000-000000090006', '11111111-1111-4111-8111-111111111111', '90006', '01000000006', null, 'متجر تاني', 'حاجة', 10, 'طنطا', 'Delivered', '[]', now()),
 ('00000000-0000-4000-8000-000000090007', '9c58b214-f11d-4de5-afc7-a0de0b903f36', '90007', '01000000007', null, 'عميل تجربة 7', 'سلم (عدد 1)', 1175, 'طنطا', 'Delivered', '[]', now());
