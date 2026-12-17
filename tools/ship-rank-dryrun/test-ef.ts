// تجربة ship-rank-sync v5 **بالكود نفسه** على Postgres محلي (الـmigrationين متطبّقين) وبوسطة وهمية (fetch متبدّل) — من غير أي شبكة.
//   tools/ship-rank-dryrun/local-reset.sh applied
//   deno run -A --config tools/ship-rank-dryrun/deno.json tools/ship-rank-dryrun/test-ef.ts
// السيناريو = اللي حصل 16/17 ديسمبر واللي المفروض يحصل بعد الإصلاح: الرفض → backoff (مفيش خبط) → الرجوع بالشكل الجديد
// (نسبة من غير عدّ) → إعادة السؤال للي مش معروف بس → الحارس (جديد/صفر/صف بايظ) → force → الشكل القديم.
import { adminSql as db } from "./ef-supabase-stub.ts";

const SERVICE = "local-service-role-key-0000000000000000";
const DIAG = "local-diag-token-000000000000000000";
const URL_RANK = "https://app.bosta.co/api/v2/consignee/ranking";
Deno.env.set("SUPABASE_URL", "http://local.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", SERVICE);

let bad = 0, total = 0;
const ok = (c: unknown, m: string) => { total++; console.log(c ? "  ✓" : "  ✗", m); if (!c) bad++; };
const title = (m: string) => console.log("\n" + m);

// ── Deno.serve: بناخد الـhandler بس ──
// deno-lint-ignore no-explicit-any
let handler: any = null;
// deno-lint-ignore no-explicit-any
Object.defineProperty(Deno, "serve", { value: (h: any) => { handler = h; return { finished: Promise.resolve() }; }, configurable: true, writable: true });

// ── بوسطة وهمية ──
type Mode = "rate_only" | "counted" | "429" | "zero" | "bad" | "boom";
let mode: Mode = "rate_only";
const fetchLog: Array<{ phones: string[]; auth: string | null; keys: string[] }> = [];
const unknownPhone = (p: string) => p.endsWith("7");                       // الرقم اللي مايعرفوهوش مابيرجعش خالص
const rateOf = (p: string) => Math.max(1, (Number(p.slice(-3)) * 7) % 101);
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url !== URL_RANK) return Promise.reject(new Error("unexpected fetch: " + url));
  const body = JSON.parse(String(init?.body ?? "{}"));
  fetchLog.push({ phones: body.phoneNumbers, auth: new Headers(init?.headers).get("authorization"), keys: Object.keys(body) });
  if (mode === "boom") return Promise.reject(new Error("network down"));
  if (mode === "429") {
    return Promise.resolve(new Response(JSON.stringify({ success: false,
      message: "You requested to get consignee ranking too many times, try again later", errorCode: 4029 }),
      { status: 429, headers: { "content-type": "application/json", "retry-after": "3600" } }));
  }
  const rows = (body.phoneNumbers as string[]).filter((p) => !unknownPhone(p)).map((p) => {
    if (mode === "bad") return { consigneePhone: p, somethingNew: 1 };
    if (mode === "zero") return { consigneePhone: p, deliveredDeliveriesCount: 0, returnedDeliveriesCount: 0, deliverySuccessRate: 0 };
    if (mode === "counted") return { consigneePhone: p, deliveredDeliveriesCount: 9, returnedDeliveriesCount: 1, deliverySuccessRate: 90 };
    return { consigneePhone: p, deliveredDeliveriesCount: 0, returnedDeliveriesCount: 0, deliverySuccessRate: rateOf(p) };
  });
  return Promise.resolve(new Response(JSON.stringify({ success: true, data: { consigneesRanking: rows } }),
    { status: 200, headers: { "content-type": "application/json" } }));
}) as typeof fetch;

await import("../../supabase/functions/ship-rank-sync/index.ts");
if (!handler) { console.log("✗ Deno.serve handler مااتمسكش"); Deno.exit(2); }

// deno-lint-ignore no-explicit-any
async function call(body: unknown, headers: Record<string, string> = { "x-diag-token": DIAG }, method = "POST"): Promise<{ status: number; j: any; raw: string }> {
  const res: Response = await handler(new Request("http://local.test/ship-rank-sync", {
    method, headers: { "content-type": "application/json", ...headers }, body: method === "POST" ? JSON.stringify(body) : undefined }));
  const raw = await res.text();
  let j = null; try { j = JSON.parse(raw); } catch { /* */ }
  return { status: res.status, j, raw };
}
// deno-lint-ignore no-explicit-any
const gate = async (): Promise<any> => (await db`select app.ship_rank_gate() as g`)[0].g;
// الـcron بالظبط: ينادي بس لو البوابة قالت due
async function tick() {
  const g = await gate();
  if (!g.due) return { skipped: g.reason as string, g, r: null };
  return { skipped: null, g, r: (await call({})).j };
}
// «الوقت عدّى»: كل الطوابع بترجع لورا
async function advance(mins: number) {
  await db`update public.ship_rank_runs set ran_at = ran_at - make_interval(mins => ${mins})`;
  await db`update public.orders set created_at = created_at - make_interval(mins => ${mins}), ship_rank_at = ship_rank_at - make_interval(mins => ${mins})`;
}
const TEN = "9c58b214-f11d-4de5-afc7-a0de0b903f36";
let uidSeq = 30000;
async function addOrders(phones: string[]): Promise<string[]> {
  const uids: string[] = [];
  for (const ph of phones) {
    const uid = String(++uidSeq); uids.push(uid);
    await db`insert into public.orders (tenant_id, order_uid, phone) values (${TEN}, ${uid}, ${ph})`;
  }
  return uids;
}
const runsCount = async () => Number((await db`select count(*)::int as n from public.ship_rank_runs`)[0].n);
const lastRun = async () => (await db`select ok, error, tally, detail, candidates from public.ship_rank_runs order by ran_at desc, id desc limit 1`)[0];
const waiting = async () => Number((await db`select count(*)::int as n from public.orders where ship_rank_at is null`)[0].n);
const rowsOf = async (uids: string[]) => await db`select order_uid, ship_rank, ship_rank_n, ship_rank_at, ship_rank_raw, ship_rank_at = updated_at as stamp_eq from public.orders where order_uid = any(${uids}) order by order_uid`;

// ══════════════════════════════════════════════════════════════════════════════
title("0) التصريح");
ok((await call({}, {})).status === 401, "من غير توكن = 401");
ok((await call({}, { "x-diag-token": "wrong-token-0000000000000000000000" })).status === 401, "توكن غلط = 401");
ok((await call({}, { "x-diag-token": DIAG }, "GET")).status === 405, "GET = 405");
ok(fetchLog.length === 0, "ولا نداء لبوسطة لحد دلوقتي");

title("1) الحالة بتاعة 17 ديسمبر 14:01 — 321 رفض ورا بعض: البوابة بتمنع الـcron");
let g = await gate();
ok(g.reason === "backoff" && g.fails === 321 && g.wait_min === 360, "البوابة: backoff · 321 فشل · الانتظار 360 دقيقة (" + g.reason + "/" + g.wait_min + ")");
let t = await tick();
ok(t.skipped === "backoff" && fetchLog.length === 0, "الـcron مابينادیش (قبل كده كان بيخبط كل دقيقتين)");

title("2) dry_run يدوي بالشكل الجديد (نسبة من غير عدّ) — من غير أي كتابة");
mode = "rate_only";
const runs0 = await runsCount(), wait0 = await waiting();
let c = await call({ dry_run: true });
ok(c.status === 200 && c.j.ok === true && c.j.dry_run === true, "200 ok dry_run");
// 10 مستنيين (واحد رقمه مش موبايل مش مرشّح) + أوردر تليفونه اتعدّل بعد السؤال (بيتسأل تاني) = 11 أوردر · 14 رقم (3 إضافي) · واحد مش معروف
ok(c.j.tally.dry_orders === 11 && c.j.tally.phones_asked === 14 && c.j.tally.phones_known === 13, "11 أوردر · 14 رقم · 13 معروف (" + JSON.stringify(c.j.tally) + ")");
ok(c.j.detail.keys === "consigneePhone,deliveredDeliveriesCount,deliverySuccessRate,returnedDeliveriesCount", "detail.keys = بصمة شكل الصف");
ok(Array.isArray(c.j.detail.sample) && c.j.detail.sample.length === 3 && !Object.keys(c.j.detail.sample[0]).some((k) => /phone/i.test(k))
   && c.j.detail.sample[0].deliveredDeliveriesCount === 0 && typeof c.j.detail.sample[0].deliverySuccessRate === "number", "detail.sample من غير التليفون وفيه العدّ والنسبة");
ok(!/\d{9,}/.test(c.raw), "الرد مافيهوش أرقام تليفونات");
ok(await runsCount() === runs0 && await waiting() === wait0, "ولا سطر في السجل ولا أوردر اتكتب");
ok(fetchLog.length === 1 && fetchLog[0].keys.join() === "phoneNumbers" && fetchLog[0].auth === "local-test-key"
   && fetchLog[0].phones.every((p) => /^\+20\d{10}$/.test(p)), "اللي اتبعت لبوسطة: phoneNumbers بس (+20…) والمفتاح من الـVault");

title("3) الوقت عدّى (22 ساعة) وبوسطة لسه رافضة: نداء واحد ← بيتسجّل بتفاصيله ← backoff");
await advance(22 * 60);
g = await gate();
ok(g.due === true && g.calls_24h < 90, "البوابة فتحت (آخر 24 ساعة: " + g.calls_24h + " نداء)");
mode = "429";
t = await tick();
ok(t.r && t.r.ok === false && t.r.error === "rate_limited", "التشغيل ok=false rate_limited");
let lr = await lastRun();
ok(lr.ok === false && lr.error === "rate_limited" && lr.detail && lr.detail.status === 429 && lr.detail.retry_after === "3600"
   && lr.detail.code === "4029" && /too many times/.test(lr.detail.msg), "السجل فيه Retry-After والرسالة والكود (" + JSON.stringify(lr.detail) + ")");
ok(await waiting() === wait0, "مفيش كتابة");
g = await gate();
ok(g.reason === "backoff" && g.fails === 322 && g.wait_min === 360, "backoff 360 دقيقة (فشل 322)");
const f3 = fetchLog.length;
t = await tick(); ok(t.skipped === "backoff", "دورة تانية فوراً = مفيش نداء");
await advance(359); t = await tick(); ok(t.skipped === "backoff" && fetchLog.length === f3, "بعد 359 دقيقة = لسه مفيش نداء");
await advance(2); g = await gate(); ok(g.due === true, "بعد 361 دقيقة = البوابة بتفتح لمحاولة واحدة");

title("4) بوسطة فتحت بالشكل الجديد: نسبة من غير عدّ = شارة بالنسبة (مش «جديد»)");
mode = "rate_only";
t = await tick();
ok(t.r && t.r.ok === true && t.r.tally.rate_only === 10 && t.r.tally.new_customer === 1 && !t.r.tally.rated,
   "10 rate_only + 1 جديد (" + JSON.stringify(t.r && t.r.tally) + ")");
lr = await lastRun();
ok(lr.ok === true && lr.detail && /deliverySuccessRate/.test(lr.detail.keys) && !("sample" in lr.detail), "السجل: ok + بصمة الشكل (من غير sample)");
let rs = await db`select order_uid, ship_rank, ship_rank_n, ship_rank_alt, ship_rank_alt_n, ship_rank_raw, ship_rank_at = updated_at as stamp_eq
                  from public.orders where order_uid between '21621' and '21631' order by order_uid`;
const ro = rs.filter((r) => r.ship_rank !== null);
ok(ro.length === 9 && ro.every((r) => r.ship_rank_n === null && r.ship_rank_raw.primary.rate_only === true && r.ship_rank_raw.unknown_checks === 0 && r.stamp_eq),
   "9 أوردر: ship_rank = نسبتهم · ship_rank_n = NULL · rate_only · ختم المزامنة سليم");
const nw = rs.filter((r) => r.ship_rank === null && r.ship_rank_n === 0);
ok(nw.length === 1 && nw[0].order_uid === "21627" && nw[0].ship_rank_raw.unknown_checks === 1, "واحد مش معروف = «جديد» (unknown_checks 1)");
ok(rs.filter((r) => r.ship_rank_raw === null).length === 1, "الرقم اللي مش موبايل ماتسألش (زي الأول)");
const a3 = rs.find((r) => r.order_uid === "21623");
ok(a3 && a3.ship_rank_alt !== null && a3.ship_rank_alt_n === null && a3.ship_rank_raw.alt.rate_only === true, "الرقم الإضافي: نسبة من غير عدّ برضه");
g = await gate(); ok(g.reason === "no_candidates", "مفيش مرشّحين بعدها");

title("5) تقليل النداءات: اللي ليه نسبة مابيتسألش تاني · المش معروف بس بيتسأل مرة تانية بعد 30 دقيقة");
const [uA, uB] = await addOrders(["01000008887", "01000008881"]);     // A مش معروف · B معروف
let f5 = fetchLog.length;
t = await tick();
ok(t.r && t.r.ok === true && t.r.tally.rate_only === 1 && t.r.tally.new_customer === 1 && fetchLog.length === f5 + 1, "نداء واحد للاتنين: 1 rate_only + 1 جديد");
t = await tick(); ok(t.skipped === "no_candidates", "بعدها مفيش مرشّحين");
await advance(31);
f5 = fetchLog.length;
t = await tick();
ok(t.r && fetchLog.length === f5 + 1 && fetchLog[f5].phones.length === 1 && fetchLog[f5].phones[0] === "+201000008887",
   "بعد 31 دقيقة: نداء واحد فيه الرقم المش معروف **بس** (قبل الإصلاح كان الاتنين بيتسألوا تاني)");
rs = await rowsOf([uA, uB]);
ok(rs[0].ship_rank_raw.unknown_checks === 2 && rs[1].ship_rank !== null, "المش معروف اتسأل مرتين وخلاص · التاني نسبته زي ما هي");
await advance(31); t = await tick(); ok(t.skipped === "no_candidates", "بعد 31 دقيقة كمان = مفيش نداء");

title("6) الحارس: 9 من 10 أوردرات «مش معروفين» فجأة = وقف من غير كتابة + backoff · force بقرار المالك");
// (واحد معروف في الدفعة عشان حارس الـEF القديم all_unknown_streak مايسبقش — اللي بيتجرّب هنا حارس التوزيع في SQL)
const u6 = await addOrders([1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => "010000070" + i + "7").concat(["01000007001"]));
t = await tick();
ok(t.r && t.r.ok === false && t.r.error === "new_share_spike" && t.r.detail.guard && t.r.detail.guard.batch_new === 9 && t.r.detail.guard.batch_sig === 1,
   "new_share_spike (" + JSON.stringify(t.r && t.r.detail) + ")");
lr = await lastRun(); ok(lr.ok === false && lr.error === "new_share_spike" && lr.detail.guard.batch_new === 9, "اتسجّل في السجل بأرقام الحارس");
rs = await rowsOf(u6); ok(rs.every((r) => r.ship_rank_at === null), "ولا أوردر اتكتب عليه «جديد»");
g = await gate(); ok(g.reason === "backoff" && g.wait_min === 15, "backoff 15 دقيقة (شكل الرد)");
t = await tick(); ok(t.skipped === "backoff", "مفيش خبط");
c = await call({ force: true });
ok(c.j.ok === true && c.j.tally.new_customer === 9 && c.j.tally.rate_only === 1, "force يدوي = بيتكتبوا (" + JSON.stringify(c.j.tally) + ")");

title("7) الحارس: 9 أوردرات كلهم 0% = وقف (محدش يتعلّم «زبالة» بالغلط)");
const u7 = await addOrders([1, 2, 3, 4, 5, 6, 8, 9, 0].map((i) => "010000061" + i + "1"));
mode = "zero";
t = await tick();
ok(t.r && t.r.ok === false && t.r.error === "zero_rate_spike" && t.r.detail.guard.batch_zero === 9, "zero_rate_spike");
rs = await rowsOf(u7); ok(rs.every((r) => r.ship_rank_at === null), "ولا أوردر اتكتب");

title("8) صف من غير عدّ ولا نسبة = bad_row (مفيش «جديد» في صمت) + backoff بيتضاعف");
await advance(16);
mode = "bad";
t = await tick();
ok(t.r && t.r.ok === false && t.r.error === "bad_row" && t.r.tally.bad_row === 9, "bad_row × 9");
rs = await rowsOf(u7); ok(rs.every((r) => r.ship_rank_at === null), "ولا أوردر اتكتب");
g = await gate(); ok(g.reason === "backoff" && g.fails === 2 && g.wait_min === 30, "فشل تاني ورا بعض = 30 دقيقة");

title("9) لو بوسطة رجّعت العدّ = زي الأول بالظبط (rated)");
await advance(31);
mode = "counted";
t = await tick();
ok(t.r && t.r.ok === true && t.r.tally.rated === 9 && !t.r.tally.rate_only, "rated × 9");
rs = await rowsOf(u7);
ok(rs.every((r) => Number(r.ship_rank) === 90 && r.ship_rank_n === 10 && r.ship_rank_raw.primary.delivered === 9 && !("rate_only" in r.ship_rank_raw.primary)), "ship_rank 90 · n 10 · العدّ في الخام");
g = await gate(); ok(g.fails === 0, "النجاح بيصفّر عدّاد الفشل");

title("10) خطأ شبكة = عابر: 2 دقيقة · والنداء اليدوي بأوردرات بعينها");
const [u10] = await addOrders(["01000005551"]);
mode = "boom";
t = await tick();
ok(t.r && t.r.ok === false && t.r.error === "fetch_error", "fetch_error");
g = await gate(); ok(g.reason === "backoff" && g.wait_min === 2, "backoff دقيقتين");
ok((await call({ order_uids: ["bad uid!"] })).status === 400, "order_uids بايظة = 400");
mode = "counted";
c = await call({ order_uids: [u10, "21568"] });
ok(c.j.ok === true && c.j.candidates === 2 && c.j.tally.rated === 2, "order_uids = أوردرات بعينها (حتى اللي اتصلّح) (" + JSON.stringify(c.j.tally) + ")");

title("11) الخصوصية على كل النداءات");
ok(fetchLog.every((f) => f.keys.join() === "phoneNumbers" && f.auth === "local-test-key" && f.phones.length <= 50), fetchLog.length + " نداء: phoneNumbers بس · ≤ 50 رقم");

console.log("\n" + (bad ? "✗ " + bad + " من " + total + " وقعوا" : "✓ " + total + " فحص عدّوا") + " · نداءات بوسطة الوهمية: " + fetchLog.length);
await db.end({ timeout: 2 });
Deno.exit(bad ? 1 : 0);
