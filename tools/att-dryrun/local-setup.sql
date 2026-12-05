-- محاكاة محلية لشكل Supabase (للتجربة المجانية قبل التجربة الراجعة على الحي)
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema app; create schema net; create schema auth;
grant usage on schema public, app to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
create table public.tenants (id uuid primary key, slug text);
create table public.user_profiles (id uuid primary key, tenant_id uuid, full_name text, role text, active boolean default true, created_at timestamptz default now());
create table public.kpi_settings (tenant_id uuid primary key, display_names jsonb not null default '{}');
create table net.http_request_queue (id bigserial);
insert into public.tenants values ('9c58b214-f11d-4de5-afc7-a0de0b903f36', '3ataba');
insert into public.user_profiles (id, tenant_id, full_name, role, created_at) values
 ('240af4d5-b947-4975-84d0-d2e589f6f935','9c58b214-f11d-4de5-afc7-a0de0b903f36','shekoz','admin','2026-04-01'),
 ('1a89d89a-034c-437c-b603-c01fb3df0c39','9c58b214-f11d-4de5-afc7-a0de0b903f36','ebrahim','employee','2026-05-01'),
 ('6afe8b0c-fb93-431d-b0b2-75df193f61a3','9c58b214-f11d-4de5-afc7-a0de0b903f36','MohamedAshraf','employee','2026-06-01'),
 ('d21dd368-f00c-4469-98e5-f5d784976d4e','9c58b214-f11d-4de5-afc7-a0de0b903f36','Dr Mohamed Saber','admin','2026-12-05 10:11:26+00'),
 ('71297e45-fb5c-4fa4-818d-caf7930eeab3','9c58b214-f11d-4de5-afc7-a0de0b903f36','abdallah','employee','2026-12-05 10:11:51+00');
insert into public.kpi_settings values ('9c58b214-f11d-4de5-afc7-a0de0b903f36',
 '{"1a89d89a-034c-437c-b603-c01fb3df0c39":"إبراهيم","240af4d5-b947-4975-84d0-d2e589f6f935":"شيكو","6afe8b0c-fb93-431d-b0b2-75df193f61a3":"محمد أشرف"}');
CREATE OR REPLACE FUNCTION app.wh_me(OUT uid uuid, OUT tenant_id uuid, OUT name text, OUT is_admin boolean) RETURNS record LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','app','pg_temp' AS $function$ select up.id, up.tenant_id, coalesce(nullif(btrim(up.full_name), ''), 'موظف'), up.role = 'admin' from user_profiles up where up.id = auth.uid() and coalesce(up.active, true) limit 1 $function$;
