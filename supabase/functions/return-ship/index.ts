// return-ship — القطعة اللي راجعة من العميل (v97 · 30 ديسمبر 2026 — طلب المالك).
//   · شحنة الاسترجاع على Bosta من الطلب نفسه: المندوب يروح للعميل ياخد المنتج ويرجّعه مخزننا (type 25).
//   · متابعة أي قطعة راجعة (Bosta + بوليصة رجوع الاستبدال عند J&T) بالسؤال كل نص ساعة، والطلب بيتنقل لوحده.
//   · البوليصتين الرسميتين لشحنة الاستبدال من J&T (الخارجة + اللي هتتلزق على القديم).
//
// 🔴 `create` بيبعت مندوب بفلوس. الحراسات بالترتيب:
//   1. موظف نشط (الـtenant من الـJWT) — مفيش مسار service/diag للإنشاء خالص.
//   2. الطلب استرجاع، «اتوافق عليه» أو «المندوب هيستلم»، ومفيش شحنة حيّة عليه (return_ship_claim + unique index).
//   3. موبايل مصري · عنوان ≥ 10 · المنطقة من قايمة Bosta **دلوقتي** ومتاح فيها استلام · المخزن الافتراضي موجود.
//   4. الحجز بيتكتب **قبل** النداء، وid الحجز = uniqueBusinessReference: ردّ ضاع ثم محاولة تانية = Bosta بترفض التكرار.
//   5. رد مش مفهوم/timeout = بندوّر على الشحنة عندهم قبل ما نقول فشلت، ولو مش متأكدين الحجز بيفضل (مش بيتفك).
// 🔴 المفتاح من tenants.shipping_api_key — عمره ما بيرجع في رد ولا لوج. وdry_run بيرجّع الطلب من غيره.
// 🔴 مفيش هنا أي حركة مخزون ولا فلوس للعميل (cod = 0 دايماً).
//
// الحمولة (POST): { action, … }
//   places    { request_id, city_id? }                → المحافظات + مناطق المحافظة + الاقتراح من عنوان الأوردر
//   quote     { city_id, size }                       → السعر التقديري شامل الضريبة
//   create    { request_id, city_id, district_id, address, size, items, note, public_note, dry_run? }
//   awb       { order_id }                            → PDF البوليصتين من J&T (base64)
//   sync      {} (service/diag — pg_cron)             → تحديث المفتوح
//   refresh   { shipment_id } (موظف)                  → تحديث شحنة واحدة دلوقتي
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { JT_PATHS, jtCall, jtPullScans, withBusinessDigest } from "../_shared/jt.ts";
import { authCaller, cors, defaultEnv, egMobile, freshFetch, json, loadJtConfig } from "../_shared/jt-runtime.ts";
import { BOSTA_BASE, buildCrp, type City, type District, guessDistrict, matchCity, readDistricts, readState, SIZES } from "../_shared/bosta.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const BASE = Deno.env.get("BOSTA_BASE_URL") || BOSTA_BASE;       // للاختبار المحلي بس
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
type J = Record<string, unknown>;

class Unreachable extends Error {}
// deno-lint-ignore no-explicit-any
async function bosta(key: string, path: string, init: { method?: string; body?: unknown; timeoutMs?: number; fresh?: boolean } = {}): Promise<{ status: number; j: any }> {
  let res: Response, txt: string;
  try {
    res = await (init.fresh ? freshFetch : fetch)(BASE + path, { method: init.method || "GET", headers: { Authorization: key, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body), signal: AbortSignal.timeout(init.timeoutMs ?? 15000) });
    txt = await res.text();
  } catch (e) { throw new Unreachable(String((e as Error).message || e)); }
  let j = null; try { j = JSON.parse(txt); } catch { /* HTML = عطل عندهم */ }
  return { status: res.status, j };
}

// المحافظات والمناطق مابتتغيّرش كل دقيقة: كاش ساعة جوّه الـworker
const cache = new Map<string, { at: number; v: unknown }>();
async function cached<T>(k: string, f: () => Promise<T>): Promise<T> {
  const c = cache.get(k); if (c && Date.now() - c.at < 3600_000) return c.v as T;
  const v = await f(); cache.set(k, { at: Date.now(), v }); return v;
}
const cities = (key: string) => cached("cities", async (): Promise<City[]> => {
  const r = await bosta(key, "/cities"); const d = r.j?.data; const rows = Array.isArray(d) ? d : d?.list;
  if (r.status !== 200 || !Array.isArray(rows) || !rows.length) throw new Unreachable("cities " + r.status);
  // deno-lint-ignore no-explicit-any
  return rows.map((c: any) => ({ id: String(c._id), name: String(c.name), ar: String(c.nameAr || c.name) }));
});
const districts = (key: string, id: string) => cached("d:" + id, async (): Promise<District[]> => {
  const r = await bosta(key, "/cities/" + encodeURIComponent(id) + "/districts"); const l = readDistricts(r.j?.data);
  if (r.status !== 200 || !l.length) throw new Unreachable("districts " + r.status);
  return l;
});
async function location(key: string): Promise<{ id: string; city: string } | null> {
  const r = await bosta(key, "/pickup-locations"); const l = r.j?.data?.list;
  if (r.status !== 200 || !Array.isArray(l)) throw new Unreachable("pickup-locations " + r.status);
  // deno-lint-ignore no-explicit-any
  const x = l.find((p: any) => p?.isDefault) ?? l[0];
  return x?._id ? { id: String(x._id), city: String(x?.address?.city?.name || "Cairo") } : null;
}
async function quote(key: string, from: string, to: string, size: string): Promise<number | null> {
  const q = new URLSearchParams({ cod: "0", type: "CUSTOMER_RETURN_PICKUP", size, pickupCity: from, dropOffCity: to });
  const r = await bosta(key, "/pricing/shipment/calculator?" + q); const v = Number(r.j?.data?.priceAfterVat);
  return r.status === 200 && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}

const MSG: Record<string, string> = {
  not_found: "الطلب مش موجود. اعمل ↻", not_return: "الطلب ده استبدال. اعمله من «اعمل أوردر الاستبدال»", bad_status: "وافق على الطلب الأول وبعدين اطلب المندوب",
  no_order: "الأوردر الأصلي اتمسح", exists: "فيه مندوب مطلوب بالفعل للطلب ده", busy: "زميلك بيطلب المندوب دلوقتي. استنى دقيقة واعمل ↻",
};

async function syncOne(s: { id: string; carrier: string; tracking_no: string }, key: string | null): Promise<string> {
  if (s.carrier !== "bosta") return "skip";
  if (!key) return "no_key";
  const r = await bosta(key, "/deliveries/business/" + encodeURIComponent(s.tracking_no));
  const st = r.status === 200 ? readState(r.j?.data) : null;
  if (!st) return "http_" + r.status;
  const { data, error } = await admin.rpc("return_ship_apply", { p_id: s.id, p_code: st.code, p_text: st.text, p_at: st.at, p_fee: st.fee });
  return error ? "db_error" : String(data?.state || data?.note || "?");
}
async function syncJt(rows: { id: string; tracking_no: string }[], bump: (k: string) => void) {
  if (!rows.length) return;
  const cfg = await loadJtConfig(defaultEnv(), admin); if (!cfg) { bump("jt_no_creds"); return; }
  for (let i = 0; i < rows.length; i += 30) {
    const part = rows.slice(i, i + 30);
    const r = await jtCall(cfg, JT_PATHS.trace, withBusinessDigest({ billCodes: part.map((x) => x.tracking_no).join(",") }, cfg.creds), { timeoutMs: 25000 });
    if (r.code !== "1") { bump("jt_" + r.code); continue; }
    // تكلفة بوليصة الرجوع الفعلية (نص الخارجة — اتقاس على 15 استبدال)
    const fees = new Map<string, number>();
    try {
      const w = await jtCall(cfg, JT_PATHS.getWaybillInfo, withBusinessDigest({ waybillNos: part.map((x) => x.tracking_no) }, cfg.creds), { timeoutMs: 20000 });
      // deno-lint-ignore no-explicit-any
      for (const x of (Array.isArray(w.data) ? w.data : []) as any[]) { const f = Number(x?.totalFreight); if (f > 0) fees.set(String(x.waybillNo), f); }
    } catch { /* التكلفة تيجي المرة الجاية */ }
    // deno-lint-ignore no-explicit-any
    for (const it of (Array.isArray(r.data) ? r.data : []) as any[]) {
      const row = part.find((x) => x.tracking_no === String(it?.billCode || "")); if (!row) continue;
      // من الأقدم للأحدث: كل مسح بيتقدّم بالحالة خطوة، فوقت الاستلام والوصول بيبقوا وقتهم الحقيقي
      const scans = jtPullScans(it?.details); if (!scans.length) { bump("jt_none"); continue; }
      let last = "";
      for (const sc of scans) {
        const { data, error } = await admin.rpc("return_ship_apply", { p_id: row.id, p_code: sc.scanCode, p_text: sc.scanType, p_at: sc.scanAt, p_fee: fees.get(row.tracking_no) ?? null });
        last = error ? "db_error" : String(data?.state || data?.note || "?");
      }
      bump("jt_" + last);
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method", message: "POST بس" }, 405);
  const caller = await authCaller(req, admin, SERVICE_ROLE_KEY);
  if (caller instanceof Response) return caller;
  let body: J = {}; try { body = await req.json(); } catch { /* فاضي */ }
  const S = (k: string, n = 300) => (typeof body[k] === "string" ? (body[k] as string).replace(/\s+/g, " ").trim().slice(0, n) : "");
  const action = S("action", 20);

  if (action === "sync") {
    if (caller.mode === "user") return json({ error: "forbidden", message: "للجدولة بس" }, 403);
    const { data, error } = await admin.rpc("return_ship_open", { p_limit: 100 });
    if (error) return json({ ok: false, error: "db", message: error.message }, 500);
    const rows = (data || []) as { id: string; tenant_id: string; carrier: string; tracking_no: string }[];
    const tally: Record<string, number> = {}; const bump = (k: string) => { tally[k] = (tally[k] || 0) + 1; };
    const keys = new Map<string, string | null>(); let bad = "";
    for (const s of rows.filter((x) => x.carrier === "bosta")) {
      if (!keys.has(s.tenant_id)) { const { data: t } = await admin.from("tenants").select("shipping_api_key").eq("id", s.tenant_id).maybeSingle(); keys.set(s.tenant_id, (t?.shipping_api_key || "").trim() || null); }
      try { bump(await syncOne(s, keys.get(s.tenant_id) ?? null)); } catch (e) { bad = "bosta: " + (e as Error).message; bump("unreachable"); break; }   // واقعة = مانخبطش عليها بالباقي
    }
    try { await syncJt(rows.filter((x) => x.carrier === "jt"), bump); } catch (e) { bad = "jt: " + (e as Error).message; bump("jt_unreachable"); }
    return json({ ok: !bad, open: rows.length, tally, error: bad || null }, bad ? 502 : 200);
  }

  if (caller.mode !== "user") return json({ error: "forbidden", message: "محتاج موظف داخل بحسابه" }, 403);
  const tenantId = caller.tenantId;

  if (action === "awb") {
    const { data: o } = await admin.from("orders").select("tracking_no, exchange_of, shipping_carrier").eq("id", S("order_id")).eq("tenant_id", tenantId).maybeSingle();
    if (!o?.tracking_no || o.shipping_carrier !== "jt" || !o.exchange_of) return json({ error: "no_awb", message: "مفيش بوليصة استبدال للأوردر ده" }, 404);
    const cfg = await loadJtConfig(defaultEnv(), admin); if (!cfg) return json({ error: "no_creds", message: "بيانات J&T مش متسجلة" }, 500);
    try {
      const r = await jtCall(cfg, JT_PATHS.printOrder, withBusinessDigest({ billCode: o.tracking_no, printSize: 0, printCod: 1, showCustomerOrderId: 0 }, cfg.creds), { timeoutMs: 25000 });
      const pdf = (r.data as J | undefined)?.base64EncodeContent;
      if (r.code !== "1" || typeof pdf !== "string" || !pdf) return json({ error: "jt_rejected", message: "J&T مارجّعتش البوليصة: " + (r.msg || r.status) }, 502);
      return json({ ok: true, pdf });
    } catch { return json({ error: "jt_unreachable", message: "J&T مردّتش. جرّب تاني بعد دقيقة" }, 502); }
  }

  const { data: tenant } = await admin.from("tenants").select("active, shipping_api_key").eq("id", tenantId).maybeSingle();
  if (!tenant?.active) return json({ error: "forbidden", message: "المتجر مش مفعّل" }, 403);
  const key = String(tenant.shipping_api_key || "").trim();
  if (!key) return json({ error: "no_key", message: "مفتاح Bosta مش متسجّل" }, 422);

  try {
    if (action === "refresh") {
      const { data: s } = await admin.from("return_shipments").select("id, carrier, tracking_no, state").eq("id", S("shipment_id")).eq("tenant_id", tenantId).maybeSingle();
      if (!s?.tracking_no) return json({ error: "not_found", message: "الشحنة مش موجودة" }, 404);
      const t: string[] = [];
      if (s.carrier === "bosta") t.push(await syncOne(s, key)); else await syncJt([s], (k) => t.push(k));
      return json({ ok: true, result: t[0] || "none" });
    }

    if (action === "quote") {
      const c = (await cities(key)).find((x) => x.id === S("city_id")), sz = SIZES[S("size")] ?? SIZES.normal, loc = await location(key);
      if (!c || !loc) return json({ error: "bad_request", message: "اختار المحافظة" }, 400);
      return json({ ok: true, fee: await quote(key, c.name, loc.city, sz.quote) });
    }

    if (action !== "places" && action !== "create") return json({ error: "bad_request", message: "action مش معروف" }, 400);
    const { data: r } = await admin.from("return_requests").select("id, order_id, order_uid, phone, kind, status").eq("id", S("request_id")).eq("tenant_id", tenantId).maybeSingle();
    if (!r) return json({ error: "not_found", message: MSG.not_found }, 404);
    const { data: o } = r.order_id ? await admin.from("orders").select("customer_name, phone, alt_phone, city, address, product_name, ship_prov, ship_city, ship_area").eq("id", r.order_id).maybeSingle() : { data: null };
    if (!o) return json({ error: "no_order", message: MSG.no_order }, 422);
    const all = await cities(key);

    if (action === "places") {
      const c = all.find((x) => x.id === S("city_id")) ?? matchCity(all, o.ship_prov) ?? matchCity(all, o.city);
      const list = c ? await districts(key, c.id) : [];
      const g = guessDistrict(list, o.ship_area, o.ship_city, o.address);
      return json({ ok: true, cities: all.map((x) => ({ id: x.id, name: x.ar })), city_id: c?.id ?? null, district_id: g?.id ?? null,
        districts: list.filter((d) => d.pickup).map((d) => ({ id: d.id, name: d.name === d.zone || !d.zone ? d.name : d.zone + " · " + d.name })), address: o.address || "", items: o.product_name || "" });
    }

    // ── create ──
    const c = all.find((x) => x.id === S("city_id")); if (!c) return json({ error: "bad_city", message: "اختار المحافظة" }, 422);
    const d = (await districts(key, c.id)).find((x) => x.id === S("district_id"));
    if (!d) return json({ error: "bad_district", message: "اختار المنطقة من القايمة" }, 422);
    if (!d.pickup) return json({ error: "no_pickup", message: "Bosta مابتستلمش من المنطقة دي" }, 422);
    const phone = egMobile(String(r.phone || "")) || egMobile(String(o.phone || "")); if (!phone) return json({ error: "bad_phone", message: "موبايل العميل مش رقم مصري صالح" }, 422);
    const second = [o.phone, o.alt_phone].map((x) => egMobile(String(x || ""))).find((x) => x && x !== phone) || null;
    const address = S("address", 250); if (address.length < 10) return json({ error: "bad_address", message: "العنوان قصير. كمّله الأول" }, 422);
    const items = S("items", 200); if (items.length < 2) return json({ error: "no_items", message: "اكتب المندوب هياخد إيه" }, 422);
    const sizeKey = SIZES[S("size")] ? S("size") : "normal";
    const loc = await location(key); if (!loc) return json({ error: "no_location", message: "مفيش عنوان مخزن على حساب Bosta" }, 422);
    const fee = await quote(key, c.name, loc.city, SIZES[sizeKey].quote).catch(() => null);
    const make = (id: string) => buildCrp({ shipmentId: id, orderUid: String(r.order_uid), sizeKey, items, itemsCount: Math.min(20, Math.max(1, Math.trunc(Number(body.items_count)) || 1)),
      note: S("note", 300), city: c, districtId: d.id, zoneId: d.zoneId, address, name: String(o.customer_name || "عميل"), phone, phone2: second, locationId: loc.id });
    if (body.dry_run === true) return json({ ok: true, dry_run: true, fee, request: make("dry-run") });

    const { data: cl, error: ce } = await admin.rpc("return_ship_claim", { p_tenant: tenantId, p_request: r.id, p_user: caller.userId, p_by: caller.name || "موظف",
      p: { items, size: sizeKey, city_id: c.id, district_id: d.id, fee_quote: fee == null ? "" : String(fee) } });
    if (ce || !cl?.ok) return json({ error: cl?.error || "db", message: MSG[cl?.error as string] || "ماقدرناش نسجّل الشحنة. جرّب تاني" }, ce ? 500 : 409);
    const id = String(cl.id);
    const done = async (trk: string, bid: string) => {
      const { error } = await admin.rpc("return_ship_created", { p_id: id, p_tracking: trk, p_carrier_id: bid, p_note: S("public_note", 600) });
      // الشحنة اتعملت فعلًا: الرقم لازم يوصل للموظف حتى لو التسجيل وقع
      if (error) return json({ ok: false, error: "db_after_create", tracking_no: trk, message: "المندوب اتطلب برقم " + trk + " بس ماتسجّلش في سهل. ابعت الرقم للأدمن ومتطلبش تاني." }, 500);
      return json({ ok: true, tracking_no: trk, fee });
    };
    // بندوّر بالمرجع بتاعنا: محاولة ردّها ضاع
    const find = async (): Promise<{ trk: string; id: string } | null> => {
      const q = await bosta(key, "/deliveries/search", { method: "POST", body: { businessReference: String(r.order_uid), limit: 20, page: 1 } });
      // deno-lint-ignore no-explicit-any
      const x = (q.j?.data?.deliveries || []).find((v: any) => v?.trackingNumber && (v.uniqueBusinessReference === id
        || (String(v.businessReference || "") === String(r.order_uid) && Number(v.type?.code) === 25 && Number(v.creationTimestamp) > Date.now() - 86400_000)));
      return x ? { trk: String(x.trackingNumber), id: String(x._id) } : null;
    };
    const unsure = async (why: string) => {
      const f = await find().catch(() => null); if (f) return await done(f.trk, f.id);
      await admin.rpc("return_ship_failed", { p_id: id, p_error: why, p_definite: false });
      return json({ error: "unsure", message: "Bosta مردّتش، ومش متأكدين المندوب اتطلب ولا لأ. استنى دقيقة ودوس تاني، مش هيتطلب مرتين." }, 502);
    };
    if (cl.retry) { const f = await find().catch(() => null); if (f) return await done(f.trk, f.id); }
    let res; try { res = await bosta(key, "/deliveries?apiVersion=1", { method: "POST", body: make(id), timeoutMs: 25000, fresh: true }); } catch (e) { return await unsure((e as Error).message); }
    const trk = String(res.j?.data?.trackingNumber || "").trim();
    if (res.status >= 200 && res.status < 300 && trk) return await done(trk, String(res.j.data._id || ""));
    if (res.status >= 500 || !res.j || res.status < 300) return await unsure("http " + res.status);
    const why = String(res.j?.message || "http " + res.status).slice(0, 300);
    // رفض صريح (4xx) = مفيش مندوب. إلا «المرجع مستخدم» = الشحنة اتعملت (محاولة فاتت، أو الطلب اتبعت مرتين من الشبكة)
    if (/unique|duplicate|reference/i.test(why)) return await unsure(why);
    await admin.rpc("return_ship_failed", { p_id: id, p_error: why, p_definite: true });
    return json({ error: "bosta_rejected", message: "Bosta رفضت: " + why }, 502);
  } catch (e) {
    if (e instanceof Unreachable) return json({ error: "bosta_unreachable", message: "Bosta مش بترد دلوقتي. جرّب بعد شوية" }, 502);
    throw e;
  }
});
