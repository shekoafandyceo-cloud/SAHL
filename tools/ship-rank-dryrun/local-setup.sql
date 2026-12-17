-- محاكاة محلية لشكل Supabase (للتجربة المجانية قبل التجربة الراجعة على الحي) — سحب نسبة استلام العميل.
-- التشغيل (Postgres 16 محلي):
--   psql -v ON_ERROR_STOP=1 -f tools/ship-rank-dryrun/local-setup.sql
--   psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261010100000_ship_rank_pull.sql
--   psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261010120000_ship_rank_review_fixes.sql
--   psql -v ON_ERROR_STOP=1 -f tools/ship-rank-dryrun/local-seed.sql
--   python3 tools/ship-rank-dryrun/gen_test.py && psql -f tools/ship-rank-dryrun/test-run.sql     (النتيجة = نص الخطأ «RESULT:»)
do $r$ begin   -- الأدوار على مستوى الـcluster — القاعدة بتتعمل من الأول كذا مرة
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $r$;
create schema app; create schema net; create schema auth; create schema vault; create schema cron;
grant usage on schema public, app to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;

create table public.tenants (id uuid primary key, slug text, shipping_provider text);
create table public.user_profiles (id uuid primary key, tenant_id uuid, full_name text, role text, active boolean default true, created_at timestamptz default now());
create table public.platform_settings (key text primary key, value text, description text, updated_by uuid, updated_at timestamptz default now());
create table vault.secrets (id uuid default gen_random_uuid(), name text, secret text);
create view vault.decrypted_secrets as select s.name, s.secret as decrypted_secret from vault.secrets s;
create table public.jt_sync_runs (job text, ok boolean, ran_at timestamptz default now(), error text);
create table public.jt_events (apply_note text, received_at timestamptz, tenant_id uuid);
create table public.eo_rate_checks (order_id uuid);

create table public.orders (
  id uuid primary key default gen_random_uuid(), tenant_id uuid, order_uid text, phone text, alt_phone text, status text default 'pending',
  created_at timestamptz default now(), updated_at timestamptz default now(), status_changed_at timestamptz,
  shipping_carrier text, jt_fee_final boolean, jt_cod_amount numeric, total_cost numeric, customer_ranking numeric,
  eo_metadata jsonb, eo_rate text, eo_rate_alt text);
create function public.update_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create trigger orders_updated_at before update on public.orders for each row execute function public.update_updated_at();

create function app.current_tenant_id() returns uuid language sql stable security definer set search_path = public as $$
  select up.tenant_id from public.user_profiles up where up.id = auth.uid() and coalesce(up.active, true) = true limit 1 $$;
create function public.is_tenant_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_profiles up where up.id = auth.uid() and coalesce(up.active, false) = true and up.role = 'admin') $$;
create function app.wa_ofd_health(p_tenant uuid) returns jsonb language sql stable as $$ select '{"mode":"on"}'::jsonb $$;

-- pg_cron (شكل الجدول والدالتين اللي بنستخدمهم بس)
create table cron.job (jobid bigserial primary key, schedule text, command text, nodename text default 'localhost', nodeport int default 5432,
  database text default 'postgres', username text default 'postgres', active boolean default true, jobname text unique);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null,
                               username text default null, active boolean default null) returns void language plpgsql as $$
begin
  if job_id is null then raise exception 'cron.alter_job: job_id is null'; end if;
  update cron.job j set schedule = coalesce(alter_job.schedule, j.schedule), command = coalesce(alter_job.command, j.command),
                        active = coalesce(alter_job.active, j.active) where j.jobid = alter_job.job_id;
  if not found then raise exception 'cron.alter_job: job % not found', job_id; end if;
end $$;
-- 🔴 التجربة مابتنادیش بوسطة ولا أي حاجة برّه: أي نداء pg_net هنا = خطأ
create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
                              headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000) returns bigint language plpgsql as $$
begin raise exception 'net.http_post must not be called in the dry run (%)', url; end $$;
