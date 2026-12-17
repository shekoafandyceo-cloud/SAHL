// ship-rank-sync — «نسبة استلام العميل من شركة الشحن» من بوسطة **من غير أي شحنة** (10 أكتوبر — طلب المالك).
//
// المالك اقترح أوردر وهمي على أكونت بوسطة قديم عشان ناخد النسبة. مش محتاجينه: بوسطة عندها lookup بالتليفون
// (`POST /api/v2/consignee/ranking` — من كود البلجن الرسمي bosta-woocommerce، بيتنادى لحظة الـcheckout قبل أي
// شحنة). قراية بس — مفيش ولا نداء بيعمل حاجة عندهم. ⚠️ مش في الـOpenAPI العام = ممكن يتغيّر من غير إشعار.
//
// اللي اتقاس 10 أكتوبر (pg_net · مفتاح الأكونت القديم):
//   • الحمولة `{"phoneNumbers":["+201xxxxxxxxx", …]}` — **سقف 50 رقم** (100 = `400 errorCode 777`).
//   • الرد `data.consigneesRanking[] = {consigneePhone, deliveredDeliveriesCount, returnedDeliveriesCount,
//     deliverySuccessRate}` — والرقم اللي بوسطة ماتعرفوش **مابيرجعش خالص** (45 من 50 رجعوا).
//   • النسبة = اتسلم ÷ (اتسلم + رجع) على شبكة بوسطة كلها — 48 من 48 صف طابقوا المعادلة.
//
// المسار: pg_cron (كل دقيقتين، بس لو فيه مرشّحين) → هنا → ship_rank_candidates_v1 (≤25 أوردر = ≤50 رقم:
// الأساسي + الإضافي) → نداء واحد لبوسطة → ship_rank_apply_v2 (دفعة واحدة). التطبيع والحساب في SQL بس.
//
// الحمولة: { order_uids?: string[] (≤100), dry_run?: boolean, force?: boolean }
//   • من غير order_uids = المرشّحين (آخر 72 ساعة اللي ماتسألتش · التليفون اتعدّل بعد السؤال (30 يوم) · «جديد» عند الرقمين
//     بيتسأل مرة تانية بعد 30 دقيقة) — القواعد في ship_rank_candidates_v1.
//   • order_uids = أوردرات بعينها (ملء القديم بقرار المالك) — دفعات 25 ورا بعض بفاصل ثانية ونص.
//   • dry_run = بيسأل بوسطة وبيرجّع العدّ بس **من غير أي كتابة** (ولا سجل تشغيل) + `detail.sample` (أول 3 صفوف من غير التليفون).
//   • force = نداء يدوي بقرار المالك: حارس التوزيع في ship_rank_apply_v2 مابيوقّفش (الـcron عمره ما بيبعته).
// التصريح: service_role أو x-diag-token (= platform_settings.jt_diag_token) — مفيش مسار للموظف.
// المفتاح من الـVault (`bosta_rank_key:<tenant_id>`) — عمره ما بيتطبع ولا بيرجع في رد. والرد مافيهوش أرقام تليفونات.
// 🔴 اللي بيتبعت لبوسطة رقم التليفون بس — من غير اسم ولا عنوان ولا مبلغ (موافقة المالك 10 أكتوبر).
// أي رد غير 200 سليم = **مفيش كتابة** والتشغيل بيقف (ok=false في ship_rank_runs) — الدورة الجاية تحاول تاني.
// v2 (المراجعة العدائية — 10 أكتوبر): الـendpoint مش موثّق، فأي شكل غريب = وقف من غير كتابة بدل «عميل جديد» للأبد:
//   • الرد فيه صفوف ومفيش ولا صف طابق رقم سألنا عنه (`unmatched_rows` — بوسطة غيّرت شكل الرقم).
//   • ولا رقم معروف في الدفعة دي **ولا** في آخر التشغيلات اللي مجموعها ≥10 أرقام (`all_unknown_streak` — بيمسك الرد
//     الفاضي على الدفعات الصغيرة اللي EMPTY_SUSPICIOUS_AT مابيشوفهاش). الطبيعي ~90% معروفين (اتقاس على 470 أوردر).
//   • صف من غير عدّ مفهوم (`bad_row` في SQL) = التشغيل ok=false.
//   • فشل قراية المفاتيح بيتسجّل · order_uids كلها اترفضت = `no_valid_uids` (مش «مفيش مرشّحين» في صمت).
// v5 (17 ديسمبر — بوسطة غيّرت الرد 16 ديسمبر ثم `429` من 17 ديسمبر 03:21 · الـcron خبط 320 مرة كل دقيقتين):
//   • الـbackoff **مش هنا** — في app.ship_rank_gate() (شرط الـcron): بعد أي تشغيل ok=false الانتظار بيتضاعف (429 = 30 دقيقة → 6 ساعات).
//     فكل تشغيل فاشل **لازم يتسجّل** في ship_rank_runs (ده اللي البوابة بتعدّه) — والنداء اليدوي بيعدّي البوابة بقصد.
//   • `429`: `Retry-After` ورسالتهم بيتسجّلوا في ship_rank_runs.detail (قبل كده الرد كان بيترمي فمحدش عرف هيفتح إمتى).
//   • بصمة شكل الصف (`detail.keys` = أسماء الحقول بس) مع كل تشغيل — تغيير الشكل يبان من السجل من غير نداء جديد.
//   • ship_rank_apply_v2: نسبة من غير عدّ = `rate_only` (مش «جديد») · حارس التوزيع قبل الكتابة (`new_share_spike` · `zero_rate_spike`)
//     بيرجّع `stop` = التشغيل ok=false من غير أي كتابة (البانر + backoff).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

const BOSTA_RANKING = "https://app.bosta.co/api/v2/consignee/ranking";
const MAX_PHONES = 50;        // سقف بوسطة (اتقاس)
const MAX_ORDERS = 25;        // = سقف ship_rank_candidates_v1 → ≤50 رقم (أساسي + إضافي)
const MAX_UIDS = 100;
const FETCH_TIMEOUT_MS = 15000;
const BATCH_PAUSE_MS = 1500;
// ردّ فاضي على دفعة كبيرة = مش طبيعي (45 من 50 رجعوا في القياس) → وقف من غير كتابة بدل ما نعلّم الكل «عميل جديد»
const EMPTY_SUSPICIOUS_AT = 10;
const STREAK_RUNS = 20;        // آخر كام تشغيل ناجح بنبص عليهم لما الدفعة كلها «مش معروفة»

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-diag-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

async function authorized(req: Request): Promise<boolean> {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (token && SERVICE_ROLE_KEY && token === SERVICE_ROLE_KEY) return true;
  const diag = (req.headers.get("x-diag-token") || "").trim();
  if (!diag) return false;
  const { data: row } = await admin.from("platform_settings").select("value").eq("key", "jt_diag_token").maybeSingle();
  const expected = String(row?.value || "").trim();
  return expected.length >= 24 && diag === expected;
}

type Detail = Record<string, unknown>;

async function logRun(ok: boolean, candidates: number, tally: Record<string, number>, error: string | null, detail: Detail | null = null) {
  try {
    const row = { ok, candidates, tally, error: error ? error.slice(0, 500) : null };
    const hasDetail = !!detail && Object.keys(detail).length > 0;
    const { error: e1 } = await admin.from("ship_rank_runs").insert(hasDetail ? { ...row, detail } : row);
    // العمود detail مش موجود (الـmigration لسه) أو التفاصيل اترفضت = السطر يتسجّل من غيرها — البوابة بتعدّ السطور دي
    if (e1 && hasDetail) await admin.from("ship_rank_runs").insert(row);
    await admin.from("ship_rank_runs").delete().lt("ran_at", new Date(Date.now() - 14 * 86400000).toISOString());
  } catch { /* السجل مش أهم من السحب */ }
}

type Cand = { order_id: string; tenant_id: string; order_uid: string; p10: string; alt10: string | null };
type Row = Record<string, unknown>;
type Looked = { map?: Map<string, Row>; unmatched?: number; stop?: string; info?: Detail; keys?: string; sample?: Row[] };

// نص من عندهم بيتسجّل: من غير أرقام طويلة (تليفونات) ومقصوص
const safeText = (v: unknown, max: number) => String(v ?? "").replace(/\d{6,}/g, "#").slice(0, max);
// صف من غير أي حقل تليفون وقيمه النصية مقصوصة — للـdry_run بس (بيرجع في الرد · مابيتسجّلش)
function rowNoPhone(r: Row): Row {
  const out: Row = {};
  for (const [k, v] of Object.entries(r)) {
    if (/phone|mobile|msisdn/i.test(k)) continue;
    out[k.slice(0, 40)] = typeof v === "number" || typeof v === "boolean" || v === null ? v : safeText(typeof v === "string" ? v : JSON.stringify(v), 60);
  }
  return out;
}

const last10 = (s: unknown) => String(s ?? "").replace(/\D/g, "").slice(-10);

// نداء واحد لبوسطة لدفعة أوردرات (متجر واحد). بيرجّع خريطة آخر-10-أرقام → الصف، أو سبب الوقف.
async function lookup(key: string, phones: string[]): Promise<Looked> {
  let res: Response;
  try {
    res = await fetch(BOSTA_RANKING, {
      method: "POST",
      headers: { "authorization": key, "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ phoneNumbers: phones.map((p) => "+20" + p) }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (_e) { return { stop: "fetch_error" }; }
  if (res.status === 429) {
    // (17 ديسمبر) قبل كده الرد كان بيترمي — دلوقتي Retry-After ورسالتهم بيتسجّلوا (من غير أرقام) عشان نعرف القفلة لحد إمتى
    const info: Detail = { status: 429 };
    const ra = res.headers.get("retry-after");
    if (ra) info.retry_after = safeText(ra, 40);
    try {
      const b = await res.json();
      const m = safeText(b?.message, 160);
      if (m) info.msg = m;
      if (b?.errorCode != null) info.code = safeText(b.errorCode, 12);
    } catch { /* من غير جسم مفهوم */ }
    return { stop: "rate_limited", info };
  }
  if (res.status === 401 || res.status === 403) { await res.body?.cancel(); return { stop: "auth_" + res.status }; }
  if (res.status >= 500) { await res.body?.cancel(); return { stop: "http_" + res.status }; }
  // deno-lint-ignore no-explicit-any
  let j: any = null;
  try { j = await res.json(); } catch { return { stop: "bad_json_" + res.status }; }
  if (!res.ok) {
    // 400 = تحقق (سقف الـ50 مثلاً) — الرسالة بتاعتهم مافيهاش أرقام، بس بتتقص احتياطاً
    const msg = String(j?.message ?? "").replace(/\d{6,}/g, "#").slice(0, 120);
    return { stop: "http_" + res.status + (j?.errorCode ? "_" + j.errorCode : "") + (msg ? ": " + msg : "") };
  }
  const arr = j?.data?.consigneesRanking;
  if (j?.success !== true || !Array.isArray(arr)) return { stop: "bad_response" };
  if (!arr.length && phones.length >= EMPTY_SUSPICIOUS_AT) return { stop: "empty_response" };
  const wanted = new Set(phones);
  const map = new Map<string, Row>();
  let unmatched = 0;
  for (const r of arr) {
    if (!r || typeof r !== "object") { unmatched++; continue; }
    const k = last10((r as Row).consigneePhone);
    if (k.length === 10 && wanted.has(k)) { if (!map.has(k)) map.set(k, r as Row); }
    else unmatched++;
  }
  // صفوف رجعت ومفيش ولا واحد بتاعنا = الشكل اتغيّر — لو كتبنا هنعلّم الكل «جديد»
  if (arr.length && !map.size) return { stop: "unmatched_rows" };
  // بصمة الشكل: أسماء حقول أول صف بس (من غير قيم) — 16 ديسمبر العدّ اختفى والنسبة فضلت ومحدش عرف غير من الأثر
  const rows = [...map.values()];
  const keys = rows.length ? Object.keys(rows[0]).sort().join(",").slice(0, 300) : undefined;
  return { map, unmatched, keys, sample: rows.slice(0, 3).map(rowNoPhone) };
}

// الدفعة كلها «مش معروفة»: طبيعي في دفعة صغيرة (~10% من الأرقام) — بس لو آخر التشغيلات كمان مفيهاش ولا رقم معروف
// ومجموعهم ≥ EMPTY_SUSPICIOUS_AT، فالأرجح إن بوسطة بقت بترد فاضي → وقف.
async function unknownStreak(asked: number): Promise<boolean> {
  try {
    const { data } = await admin.from("ship_rank_runs").select("tally").eq("ok", true)
      .order("ran_at", { ascending: false }).limit(STREAK_RUNS);
    let a = asked, k = 0;
    for (const r of (data || []) as Array<{ tally: Record<string, number> | null }>) {
      a += Number(r?.tally?.phones_asked || 0);
      k += Number(r?.tally?.phones_known || 0);
      if (k > 0) return false;
      if (a >= EMPTY_SUSPICIOUS_AT) break;
    }
    return a >= EMPTY_SUSPICIOUS_AT && k === 0;
  } catch { return false; }   // السجل مش متاح = مانوقفش السحب عليه
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!(await authorized(req))) return json({ error: "unauthorized" }, 401);

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }
  const dry = body?.dry_run === true;
  const force = body?.force === true;   // يدوي بقرار المالك — الـcron بيبعت `{}` بس

  const { data: keys, error: kErr } = await admin.rpc("ship_rank_keys_v1");
  if (kErr) {
    if (!dry) await logRun(false, 0, {}, "keys_failed: " + kErr.message);
    return json({ ok: false, error: "keys_failed" }, 500);
  }
  const keyByTenant = new Map<string, string>();
  for (const k of (keys || []) as Array<{ tenant_id: string; api_key: string }>) {
    if (k?.tenant_id && k?.api_key) keyByTenant.set(String(k.tenant_id), String(k.api_key));
  }
  if (!keyByTenant.size) {
    if (!dry) await logRun(false, 0, {}, "no_api_key");
    return json({ ok: false, error: "no_api_key" }, 200);
  }

  // الدفعات: كل دفعة ≤25 أوردر من ship_rank_candidates_v1 (التطبيع والفلترة هناك)
  const uids: string[] = Array.isArray(body?.order_uids)
    ? [...new Set(body.order_uids.map((x: unknown) => String(x ?? "").trim()).filter((x: string) => /^[A-Za-z0-9-]{1,40}$/.test(x)))].slice(0, MAX_UIDS) as string[]
    : [];
  if (Array.isArray(body?.order_uids) && body.order_uids.length && !uids.length) {
    return json({ ok: false, error: "no_valid_uids" }, 400);   // نداء يدوي غلط — مش تشغيل، فمالوش سطر في السجل
  }
  const uidChunks: Array<string[] | null> = [];
  if (uids.length) for (let i = 0; i < uids.length; i += MAX_ORDERS) uidChunks.push(uids.slice(i, i + MAX_ORDERS));
  else uidChunks.push(null);

  const tally: Record<string, number> = {};
  const add = (k: string, n = 1) => { tally[k] = (tally[k] || 0) + n; };
  let candidates = 0;
  let stop: string | null = null;
  let answered = 0;
  const detail: Detail = {};

  outer:
  for (let ci = 0; ci < uidChunks.length; ci++) {
    if (ci > 0) await new Promise((r) => setTimeout(r, BATCH_PAUSE_MS));
    const { data, error } = await admin.rpc("ship_rank_candidates_v1", { p_limit: MAX_ORDERS, p_uids: uidChunks[ci] });
    if (error) { stop = "candidates_failed: " + error.message; break; }
    const cands = (data || []) as Cand[];
    candidates += cands.length;

    // متجر واحد في النداء (المفتاح بتاعه)
    const byTenant = new Map<string, Cand[]>();
    for (const c of cands) {
      if (!keyByTenant.has(String(c.tenant_id))) { add("no_key_for_tenant"); continue; }
      const a = byTenant.get(String(c.tenant_id)) || [];
      a.push(c); byTenant.set(String(c.tenant_id), a);
    }
    for (const [tenant, list] of byTenant) {
      const phones: string[] = [];
      for (const c of list) for (const p of [c.p10, c.alt10]) if (p && !phones.includes(p)) phones.push(p);
      if (!phones.length) continue;
      if (phones.length > MAX_PHONES) { stop = "too_many_phones"; break outer; }   // مستحيل بالسقفين — حارس
      const r = await lookup(keyByTenant.get(tenant)!, phones);
      if (r.stop) { stop = r.stop; if (r.info) Object.assign(detail, r.info); break outer; }
      answered++;
      const map = r.map!;
      if (r.keys && !detail.keys) detail.keys = r.keys;
      if (dry && r.sample?.length && !detail.sample) detail.sample = r.sample;
      if (!map.size && await unknownStreak(phones.length)) { stop = "all_unknown_streak"; break outer; }
      add("phones_asked", phones.length);
      add("phones_known", map.size);
      if (r.unmatched) add("phones_unmatched", r.unmatched);
      const items = list.map((c) => ({
        order_id: c.order_id, p10: c.p10, alt10: c.alt10,
        primary: map.get(c.p10) ?? null,
        alt: c.alt10 ? (map.get(c.alt10) ?? null) : null,
      }));
      if (dry) { add("dry_orders", items.length); continue; }
      const { data: ar, error: aErr } = await admin.rpc("ship_rank_apply_v2", { p_items: items, p_guard: !force });
      if (aErr) { stop = "apply_failed: " + aErr.message; break outer; }
      // deno-lint-ignore no-explicit-any
      const applied = ar as any;
      // حارس التوزيع وقّف **قبل أي كتابة** («جديد» أو 0% فجأة على أغلب الأوردرات) = التشغيل ok=false → البانر + backoff
      if (applied?.stop) {
        stop = safeText(applied.stop, 60) || "guard_stop";
        if (applied.guard && typeof applied.guard === "object") detail.guard = applied.guard;
        break outer;
      }
      const t = (applied?.tally || {}) as Record<string, number>;
      for (const [k, v] of Object.entries(t)) add(k, Number(v) || 0);
    }
  }

  const runError = stop
    || (candidates > 0 && answered === 0 && !tally.no_key_for_tenant ? "no_answer" : null)
    || (tally.bad_row ? "bad_row" : null)
    || (tally.apply_error ? "apply_error" : null);
  // 🔴 كل تشغيل بيتسجّل (حتى الفاشل) — app.ship_rank_gate بتبني الـbackoff على السطور دي. dry_run بس اللي مابيتسجّلش.
  const { sample: _sample, ...logged } = detail;
  if (!dry) await logRun(!runError, candidates, tally, runError, logged);
  return json({ ok: !runError, dry_run: dry, candidates, tally, error: runError, detail }, 200);
});
