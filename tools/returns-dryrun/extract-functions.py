#!/usr/bin/env python3
"""بيطلّع آخر نسخة من دوال السكانر وJ&T من الـmigrations (نفس اللي على الحي) عشان الداتابيز المحلي يتجرّب عليها هي مش على تقليد."""
import glob, os, re
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'supabase', 'migrations')
W = ['app.wh_code', 'app.wh_key', 'app.wh_scan_lines_json', 'app.jt_cod_fee_for', 'app.jt_record_shipment', 'public.jt_record_shipment_v1',
     'app.jt_set_cod', 'public.jt_set_cod_v1', 'public.wh_scan', 'public.wh_unknown_in', 'public.wh_unknown_undo']
last = {}
for f in sorted(glob.glob(os.path.join(R, '*.sql'))):
    s = open(f, encoding='utf-8').read()
    for w in W:
        for m in re.finditer(r'(?is)create or replace function ' + re.escape(w) + r'\s*\(.*?as\s+(\$\w*\$)', s):
            e = s.index(m.group(1), m.end()) + len(m.group(1)); last[w] = s[m.start():e] + ';'
missing = [w for w in W if w not in last]
assert not missing, missing
print('\n\n'.join(last[w] for w in W))
