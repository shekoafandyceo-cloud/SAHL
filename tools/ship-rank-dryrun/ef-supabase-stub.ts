// بديل محلي لـ@supabase/supabase-js — النداءات اللي ship-rank-sync بتستخدمها بس، على Postgres المحلي **بدور service_role**
// (يعني الصلاحيات الحقيقية بتتجرّب: الدالة اللي مش ممنوحة لـservice_role بتقع هنا زي الحي).
import postgres from "npm:postgres@3.4.5";

export const sql = postgres({
  host: Deno.env.get("PGHOST") || "/tmp/pgl-run",
  port: Number(Deno.env.get("PGPORT") || 54329),
  user: Deno.env.get("PGUSER") || "postgres",
  database: Deno.env.get("PGDATABASE") || "sahl_local",
  max: 1,
  onnotice: () => {},
});
// اتصال تاني بدور postgres للفحوص وتحريك الوقت (مش للكود اللي تحت الاختبار)
export const adminSql = postgres({
  host: Deno.env.get("PGHOST") || "/tmp/pgl-run",
  port: Number(Deno.env.get("PGPORT") || 54329),
  user: Deno.env.get("PGUSER") || "postgres",
  database: Deno.env.get("PGDATABASE") || "sahl_local",
  max: 1,
  onnotice: () => {},
});
let roleSet = false;
async function q() {
  if (!roleSet) { await sql.unsafe("set role service_role"); roleSet = true; }
  return sql;
}
// deno-lint-ignore no-explicit-any
type Res = { data: any; error: { message: string } | null };
const fail = (e: unknown): Res => ({ data: null, error: { message: String((e as Error)?.message ?? e) } });

class Builder implements PromiseLike<Res> {
  private op: "select" | "insert" | "delete" = "select";
  private cols = "*";
  private row: Record<string, unknown> | null = null;
  private wh: Array<[string, string, unknown]> = [];
  private ord: [string, boolean] | null = null;
  private lim: number | null = null;
  private single = false;
  constructor(private table: string) {}
  select(c: string) { this.op = "select"; this.cols = c; return this; }
  insert(r: Record<string, unknown>) { this.op = "insert"; this.row = r; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.wh.push([c, "=", v]); return this; }
  lt(c: string, v: unknown) { this.wh.push([c, "<", v]); return this; }
  order(c: string, o: { ascending: boolean }) { this.ord = [c, o.ascending]; return this; }
  limit(n: number) { this.lim = n; return this; }
  maybeSingle() { this.single = true; return this; }
  private async run(): Promise<Res> {
    try {
      const s = await q();
      const id = (x: string) => { if (!/^[a-z_][a-z0-9_]*$/.test(x)) throw new Error("bad ident " + x); return '"' + x + '"'; };
      const params: unknown[] = [];
      const where = this.wh.length
        ? " where " + this.wh.map(([c, op, v]) => { params.push(v); return `${id(c)} ${op} $${params.length}`; }).join(" and ")
        : "";
      if (this.op === "insert") {
        const ks = Object.keys(this.row!);
        const vals = ks.map((k) => {
          const v = this.row![k];
          params.push(v);   // jsonb: الدرايفر هو اللي بيعمل JSON.stringify حسب نوع الباراميتر (لو اتعملت هنا كمان = نص جوّه jsonb)
          return `$${params.length}` + (v !== null && typeof v === "object" ? "::jsonb" : "");
        });
        await s.unsafe(`insert into public.${id(this.table)} (${ks.map(id).join(",")}) values (${vals.join(",")})`, params as never[]);
        return { data: null, error: null };
      }
      if (this.op === "delete") {
        if (!where) throw new Error("delete without where");
        await s.unsafe(`delete from public.${id(this.table)}${where}`, params as never[]);
        return { data: null, error: null };
      }
      const cols = this.cols === "*" ? "*" : this.cols.split(",").map((c) => id(c.trim())).join(",");
      const rows = await s.unsafe(
        `select ${cols} from public.${id(this.table)}${where}` + (this.ord ? ` order by ${id(this.ord[0])} ${this.ord[1] ? "asc" : "desc"}` : "") +
          (this.lim != null ? ` limit ${Number(this.lim)}` : ""), params as never[]);
      return { data: this.single ? (rows[0] ?? null) : [...rows], error: null };
    } catch (e) { return fail(e); }
  }
  then<A = Res, B = never>(ok?: ((v: Res) => A | PromiseLike<A>) | null, bad?: ((r: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return this.run().then(ok, bad);
  }
}

export function createClient(_url: string, _key: string, _opts?: unknown) {
  return {
    from: (t: string) => new Builder(t),
    rpc: async (fn: string, args: Record<string, unknown> = {}): Promise<Res> => {
      try {
        const s = await q();
        if (fn === "ship_rank_keys_v1") return { data: [...await s.unsafe("select * from public.ship_rank_keys_v1()")], error: null };
        if (fn === "ship_rank_candidates_v1") {
          return { data: [...await s.unsafe("select * from public.ship_rank_candidates_v1($1::int, $2::text[])",
            [args.p_limit ?? null, Array.isArray(args.p_uids) ? "{" + (args.p_uids as string[]).map((u) => JSON.stringify(String(u))).join(",") + "}" : null] as never[])], error: null };
        }
        if (fn === "ship_rank_apply_v2") {
          const r = await s.unsafe("select public.ship_rank_apply_v2($1::jsonb, $2::boolean) as r",
            [args.p_items ?? null, args.p_guard ?? true] as never[]);
          return { data: r[0].r, error: null };
        }
        if (fn === "ship_rank_apply_v1") {
          const r = await s.unsafe("select public.ship_rank_apply_v1($1::jsonb) as r", [args.p_items ?? null] as never[]);
          return { data: r[0].r, error: null };
        }
        throw new Error("rpc not stubbed: " + fn);
      } catch (e) { return fail(e); }
    },
  };
}
