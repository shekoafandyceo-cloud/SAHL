# بيبني DO block واحد راجع: الـmigrationين (EXECUTE) ثم الفحوص ثم RAISE — كله بيرجع (جملة واحدة = ترانزاكشن واحدة).
# التشغيل:  python3 tools/ship-rank-dryrun/gen_test.py   ←  بيكتب tools/ship-rank-dryrun/test-run.sql (متولّد — مش في الريبو)
#   الحي:   نص test-run.sql زي ما هو في execute_sql — النتيجة بتطلع كنص الخطأ «RESULT:» ومفيش حاجة بتتكتب.
# 🔴 مفيش DROP/DELETE/TRUNCATE في أي ملف هنا (أداة MCP بتلغي الطلب — درس 53) · مفيش أي نداء لبوسطة (pg_net مابيتندهش).
import io, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
MIG = os.path.join(HERE, '..', '..', 'supabase', 'migrations')
def slim(s):
    # الحجم (النص بيتلزق في execute_sql): سطور التعليق الكاملة · التعليق اللي في آخر السطر (لو مش جوّه نص) · المسافات اللي في أول السطر · السطور الفاضية
    out = []
    for l in s.split('\n'):
        if l.strip().startswith('--'): continue
        i = l.find(' -- ')
        if i >= 0 and l[:i].count("'") % 2 == 0: l = l[:i]
        l = l.strip()
        if l: out.append(l)
    return '\n'.join(out)
def load(name):
    return slim(io.open(os.path.join(MIG, name), encoding='utf-8').read())
m1 = load('20261217130000_ship_rank_backoff_rate_only.sql')
m2 = load('20261217131000_ship_rank_repair_dec16.sql')
LIVE = len(sys.argv) > 1 and sys.argv[1] == 'live'
body = io.open(os.path.join(HERE, 'test-body.sql'), encoding='utf-8').read()
# `--@local` … `--@end` = فحوص محلية بس (دوال نقية · الحارس · خط زمني صناعي) — `live` بيشيلهم عشان حجم النص اللي بيتلزق في execute_sql
if LIVE: body = re.sub(r'^[ \t]*--@local\n.*?^[ \t]*--@end\n', '', body, flags=re.S | re.M)
body = slim(body)
out = u"""do $outer$
declare
  res jsonb := '{}'::jsonb; j jsonb; r jsonb; n int; k int; ids uuid[]; p10s text[]; alts text[]; ai int; h1 text; h2 text;
  t0 timestamptz; w int[];
  TEN constant uuid := '9c58b214-f11d-4de5-afc7-a0de0b903f36';
  ro  constant jsonb := '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":83.3333}';
  ro0 constant jsonb := '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":0}';
  cnt constant jsonb := '{"deliveredDeliveriesCount":9,"returnedDeliveriesCount":1,"deliverySuccessRate":90}';
  bad constant jsonb := '{"somethingNew":1}';
  fix constant text := $fix$
%s
  $fix$;
begin
  execute $mig1$
%s
  $mig1$;
%s
  raise exception 'RESULT: %%', res::text;
end $outer$;
""" % (m2, m1, body)
bad = re.findall(r'(?i)\b(drop|delete|truncate)\b', out)
assert not bad, bad
for tag in ('$outer$', '$mig1$', '$fix$'):
    assert out.count(tag) == 2, (tag, out.count(tag))
name = 'test-run-live.sql' if LIVE else 'test-run.sql'
io.open(os.path.join(HERE, name), 'w', encoding='utf-8').write(out)
print(name, len(out.encode('utf-8')), 'bytes')
