# بيبني DO block راجع من ملف الـmigration نفسه: كل جملة بـEXECUTE ثم الفحوص ثم RAISE (كله بيرجع).
# التشغيل:  python3 tools/att-dryrun/gen_test.py   ←  بيكتب tools/att-dryrun/test-run.sql (مش في الريبو — متولّد)
#   محلي:   psql … -f tools/att-dryrun/local-setup.sql  ثم  -f tools/att-dryrun/test-run.sql   (النتيجة بتطلع كنص الخطأ «النتيجة:»)
#   الحي:   نص test-run.sql زي ما هو في execute_sql — كله بيرجع (RAISE). 🔴 مفيش DROP/DELETE/TRUNCATE في الملف (أداة MCP بتلغي الطلب — درس 53).
import re, hashlib, sys, os
HERE=os.path.dirname(os.path.abspath(__file__))
p=os.path.join(HERE,'..','..','supabase','migrations','20261205140527_att_checkin.sql')
s=open(p,encoding='utf-8').read()
parts=re.split(r'^-- ##.*$', s, flags=re.M)[1:]
stmts=[]
for part in parts:
    lines=[l for l in part.strip('\n').split('\n')]
    while lines and lines[0].strip().startswith('--'): lines.pop(0)
    st='\n'.join(lines).strip()
    if not st or st.startswith('notify'): continue
    assert st.endswith(';'), st[-40:]
    stmts.append(st[:-1])
md={}
for m in re.finditer(r'create or replace function (\w+)\.(\w+)\(.*?\$fn\$(.*?)\$fn\$;', s, flags=re.S):
    md[m.group(2)]=hashlib.md5(m.group(3).encode()).hexdigest()
ex='\n'.join('  execute $s%d$\n%s\n$s%d$;'%(i,st,i) for i,st in enumerate(stmts))
T=open(os.path.join(HERE,(sys.argv[1] if len(sys.argv)>1 else 'test-body.sql')),encoding='utf-8').read()
def guard(T):
    # res := res || X;  →  res := res || coalesce(X, '[NULL]');   (NULL في نص السطر مايمسحش كل اللي قبله)
    out=[]; i=0; key='res := res || '
    while True:
        j=T.find(key,i)
        if j<0: out.append(T[i:]); break
        out.append(T[i:j]); k=j+len(key); depth=0; q=False
        while True:
            c=T[k]
            if q:
                if c=="'":
                    if T[k+1:k+2]=="'": k+=1
                    else: q=False
            elif c=="'": q=True
            elif c=='(': depth+=1
            elif c==')': depth-=1
            elif c==';' and depth==0: break
            k+=1
        out.append(key+"coalesce("+T[j+len(key):k]+", '[NULL]')"); i=k
    return ''.join(out)
T=guard(T)
mdsql="(values "+", ".join("('%s','%s')"%(k,v) for k,v in sorted(md.items()))+") as f(n, h)"
out="do $do$\n"+T.replace('/*EXEC*/',ex).replace('/*MDVALUES*/',mdsql)+"\n$do$;"
open(os.path.join(HERE,'test-run.sql'),'w',encoding='utf-8').write(out)
for k,v in sorted(md.items()): print('  md5(prosrc)', k, v)
print(len(stmts),'stmts', len(md),'fns', len(out),'chars')
