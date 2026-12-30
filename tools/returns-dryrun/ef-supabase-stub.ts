// بديل محلي لـsupabase-js: النداءات اللي jt-ship وreturn-ship بتستخدمها بس، بتتبعت للـshim وهو بينفّذها على returns_dry **بدور service_role**.
const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// deno-lint-ignore no-explicit-any
type Any = any;
const post = async (b: Any) => { const r = await fetch(URL_ + "/__q", { method: "POST", headers: { authorization: "Bearer " + KEY }, body: JSON.stringify(b) }); const j = await r.json(); return r.ok ? j : { data: null, count: null, error: { message: j.message } }; };
class B implements PromiseLike<Any> {
  q: Any;
  constructor(t: string) { this.q = { t, op: "select", cols: "*", w: [] }; }
  select(c = "*", o: Any = {}) { this.q.cols = c; this.q.ret = true; if (o.count) this.q.count = true; return this; }
  insert(v: Any) { this.q.op = "insert"; this.q.v = v; return this; }
  update(v: Any) { this.q.op = "update"; this.q.v = v; return this; }
  upsert(v: Any, o: Any) { this.q.op = "upsert"; this.q.v = v; this.q.on = o.onConflict; return this; }
  eq(c: string, v: Any) { this.q.w.push([c, "=", v]); return this; }
  is(c: string, v: Any) { this.q.w.push([c, "is", v]); return this; }
  limit(n: number) { this.q.limit = n; return this; }
  maybeSingle() { this.q.one = true; return this; }
  then(a: Any, b: Any) { return post(this.q).then(a, b); }
}
export const createClient = (..._a: Any[]): Any => ({
  from: (t: string): Any => new B(t),
  rpc: (f: string, a: Any = {}) => post({ op: "rpc", f, a }),
  // التوكن المحلي = id الموظف
  auth: { getUser: (tk: string) => Promise.resolve(/^[0-9a-f-]{36}$/.test(tk) ? { data: { user: { id: tk } }, error: null } : { data: null, error: { message: "bad" } }) },
});
