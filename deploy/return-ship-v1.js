// ../../claude/sahl/supabase/functions/return-ship/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ../../claude/sahl/supabase/functions/_shared/md5.ts
var K = new Uint32Array(64);
var S = [
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21
];
for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
function rotl(x, c) {
  return (x << c | x >>> 32 - c) >>> 0;
}
function md5Bytes(input) {
  const len = input.length;
  const padLen = (len + 8 >>> 6 << 6) + 64;
  const buf = new Uint8Array(padLen);
  buf.set(input);
  buf[len] = 128;
  const bits = len * 8;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, bits >>> 0, true);
  dv.setUint32(padLen - 4, Math.floor(bits / 4294967296) >>> 0, true);
  let a0 = 1732584193, b0 = 4023233417, c0 = 2562383102, d0 = 271733878;
  const M = new Uint32Array(16);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) {
        F = B & C | ~B & D;
        g = i;
      } else if (i < 32) {
        F = D & B | ~D & C;
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = 7 * i % 16;
      }
      F = F + A + K[i] + M[g] >>> 0;
      A = D;
      D = C;
      C = B;
      B = B + rotl(F, S[i]) >>> 0;
    }
    a0 = a0 + A >>> 0;
    b0 = b0 + B >>> 0;
    c0 = c0 + C >>> 0;
    d0 = d0 + D >>> 0;
  }
  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, a0, true);
  ov.setUint32(4, b0, true);
  ov.setUint32(8, c0, true);
  ov.setUint32(12, d0, true);
  return out;
}
function md5Raw(text) {
  return md5Bytes(new TextEncoder().encode(text));
}
function md5Hex(text) {
  return Array.from(md5Raw(text), (b) => b.toString(16).padStart(2, "0")).join("");
}
function bytesToBase64(bytes) {
  const T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = bytes[i] << 16 | (bytes[i + 1] ?? 0) << 8 | (bytes[i + 2] ?? 0);
    out += T[n >>> 18 & 63] + T[n >>> 12 & 63] + (i + 1 < bytes.length ? T[n >>> 6 & 63] : "=") + (i + 2 < bytes.length ? T[n & 63] : "=");
  }
  return out;
}

// ../../claude/sahl/supabase/functions/_shared/jt.ts
var JT_PASSWORD_SALT = "jadada236t2";
var JT_BASE_URLS = {
  sandbox: "https://demoopenapi.jtjms-eg.com/webopenplatformapi/api",
  production: "https://openapi.jtjms-eg.com/webopenplatformapi/api"
};
var JT_PATHS = {
  /** إنشاء شحنة — 🔴 بفلوس حقيقية في الإنتاج. الرد فيه billCode + sortingCode + sumFreight. */
  addOrder: "order/addOrder",
  /** إنشاء شحنة «loose» — نفس الخطورة. */
  addLooseOrder: "order/addLooseOrder",
  /** إلغاء — بيغيّر حالة شحنة قايمة. */
  cancelOrder: "order/cancelOrder",
  /** Query Order — command 1 برقم أوردرنا · 2 برقم البوليصة · 3 بفترة · 4 serial. */
  getOrders: "order/getOrders",
  /** تتبع — billCodes مفصولة بفاصلة، حد أقصى 30. */
  trace: "logistics/trace",
  /** الاشتراك في دفع التحديثات — {id: apiAccount, list:[{traceNode, waybillCode}]} حد أقصى 1000. */
  subscribe: "trace/subscribe",
  /** بوليصة J&T نفسها كـPDF base64 — {billCode, printSize, printCod, showCustomerOrderId}. */
  printOrder: "order/printOrder",
  /** معلومات البوليصة — {customerCode, waybillNos[]} → isSign · packageChargeWeight · totalFreight · freight. */
  getWaybillInfo: "waybill/getWaybillInfo",
  /** تقدير الشحن — sender/receiver {prov, city, area, address} + weight → totalPrice. */
  freightEstimate: "spmComCost/getComCost",
  /** نطاق المحافظات/المدن/المناطق المخدومة — {type: 2|3|4}. */
  pca: "online/pca",
  /** هل العنوان جوّه نطاق الخدمة. */
  cover: "online/cover",
  /** كود الفرز الثلاثي من العنوان — {sender?, receiver}. */
  threeSegmentCode: "threeCode/getThreeSegmentCode",
  /** بيانات الفرع + كود الفرز من العنوان. */
  networkInfo: "network/getInfo"
};
var CREATE_PATHS = /* @__PURE__ */ new Set([JT_PATHS.addOrder, JT_PATHS.addLooseOrder, JT_PATHS.cancelOrder]);
function isCreateEndpoint(path) {
  return CREATE_PATHS.has(normalizePath(path));
}
function normalizePath(path) {
  return String(path || "").trim().replace(/^\/+/, "").replace(/\/+$/, "");
}
function processPassword(plainPassword) {
  return md5Hex(plainPassword + JT_PASSWORD_SALT).toUpperCase();
}
function businessDigest(customerCode, passwordProcessed, privateKey) {
  return bytesToBase64(md5Raw((customerCode + passwordProcessed).toUpperCase() + privateKey));
}
function headerDigest(bizContent, privateKey) {
  return bytesToBase64(md5Raw(bizContent + privateKey));
}
function withBusinessDigest(biz, creds) {
  return {
    ...biz,
    customerCode: creds.customerCode,
    digest: businessDigest(creds.customerCode, creds.passwordProcessed, creds.privateKey)
  };
}
function buildRequest(cfg, path, biz, now = Date.now()) {
  const p = normalizePath(path);
  if (!p) throw new Error("jt_bad_path");
  if (!cfg.baseUrl) throw new Error("jt_config_missing:baseUrl");
  const { apiAccount, privateKey } = cfg.creds;
  if (!apiAccount || !privateKey) throw new Error("jt_config_missing:creds");
  const bizContent = JSON.stringify(biz);
  const timestamp = Math.floor(now);
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    apiAccount: String(apiAccount),
    digest: headerDigest(bizContent, privateKey),
    timestamp: String(timestamp)
  };
  const body = "bizContent=" + encodeURIComponent(bizContent);
  return {
    url: cfg.baseUrl.replace(/\/+$/, "") + "/" + p,
    method: "POST",
    headers,
    body,
    bizContent,
    timestamp
  };
}
var JtGuardError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "JtGuardError";
  }
};
async function jtCall(cfg, path, biz, opts = {}) {
  const p = normalizePath(path);
  if (isCreateEndpoint(p) && cfg.env === "production" && opts.allowCreateInProduction !== true) {
    throw new JtGuardError("jt_create_blocked_in_production");
  }
  const request = buildRequest(cfg, p, biz, opts.now);
  const f = opts.fetchImpl || fetch;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 2e4);
  let res;
  try {
    res = await f(request.url, { method: "POST", headers: request.headers, body: request.body, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
  const raw = await res.text();
  let json2 = null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") json2 = parsed;
  } catch {
  }
  const code = json2 && json2.code != null ? String(json2.code) : null;
  const msg = json2 && json2.msg != null ? String(json2.msg) : null;
  return { ok: res.ok, status: res.status, json: json2, raw, request, code, msg, data: json2 ? json2.data : void 0 };
}
function parseJtTime(s) {
  const t = String(s || "").trim();
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) {
    const d = new Date(t);
    return isNaN(d.getTime()) ? null : d.toISOString();
  }
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  return new Date(utc - 120 * 6e4).toISOString();
}
function jtPullScans(details) {
  const arr = Array.isArray(details) ? details : [];
  const rows = arr.map((d, i) => ({ d: d && typeof d === "object" ? d : {}, i })).map((r) => ({ ...r, t: String(r.d.scanTime ?? "").trim() })).sort((a, b) => a.t.localeCompare(b.t) || b.i - a.i);
  const out = [];
  let returning = false;
  for (const r of rows) {
    const d = r.d;
    const code = String(d.scanTypeCode ?? "").trim();
    const scanType = String(d.scanType ?? "").trim();
    const refund = returning && code !== "172" && code !== "111";
    const scanCode = refund ? "refund:" + (code || "name:" + scanType.toLowerCase()) : code;
    out.push({
      scanCode,
      scanType,
      scanAt: parseJtTime(r.t),
      rawTime: r.t,
      desc: String(d.desc || d.probleDescription || ""),
      refund
    });
    if (code === "172") returning = true;
  }
  return out;
}

// ../../claude/sahl/supabase/functions/_shared/jt-runtime.ts
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-diag-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
function readCreds(prefix) {
  const g = (k) => (Deno.env.get(prefix + k) || "").trim();
  const apiAccount = g("API_ACCOUNT"), privateKey = g("PRIVATE_KEY"), customerCode = g("CUSTOMER_CODE");
  let passwordProcessed = g("PASSWORD_PROCESSED");
  if (!passwordProcessed && g("PASSWORD")) passwordProcessed = processPassword(g("PASSWORD"));
  if (!apiAccount || !privateKey || !customerCode || !passwordProcessed) return null;
  return { apiAccount, privateKey, customerCode, passwordProcessed };
}
async function readVaultCreds(admin2, env) {
  if (!admin2) return null;
  try {
    const { data, error } = await admin2.rpc("jt_secrets_v1", { p_env: env });
    if (error || !data || typeof data !== "object") return null;
    const g = (k) => String(data[k] ?? "").trim();
    const apiAccount = g("api_account"), privateKey = g("private_key"), customerCode = g("customer_code");
    let passwordProcessed = g("password_processed");
    if (!passwordProcessed && g("password")) passwordProcessed = processPassword(g("password"));
    if (!apiAccount || !privateKey || !customerCode || !passwordProcessed) return null;
    return { apiAccount, privateKey, customerCode, passwordProcessed };
  } catch {
    return null;
  }
}
async function loadJtConfig(env, admin2) {
  const creds = (env === "sandbox" ? readCreds("JT_SBX_") : readCreds("JT_")) || await readVaultCreds(admin2, env);
  if (!creds) return null;
  const override = (Deno.env.get(env === "sandbox" ? "JT_SBX_BASE_URL" : "JT_BASE_URL") || "").trim();
  return { env, baseUrl: override || JT_BASE_URLS[env], creds };
}
function defaultEnv() {
  const e = (Deno.env.get("JT_ENV") || "production").trim().toLowerCase();
  return e === "sandbox" ? "sandbox" : "production";
}
var KEYS_TTL_MS = 10 * 60 * 1e3;
async function authCaller(req, admin2, serviceKey) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (token && serviceKey && token === serviceKey) return { mode: "service" };
  const diag = (req.headers.get("x-diag-token") || "").trim();
  if (diag) {
    const { data: row } = await admin2.from("platform_settings").select("value").eq("key", "jt_diag_token").maybeSingle();
    const expected = (row?.value || "").trim();
    if (expected && expected.length >= 24 && diag === expected) return { mode: "diag" };
    return json({ error: "unauthorized", message: "diag token غلط" }, 401);
  }
  if (!token) return json({ error: "unauthorized", message: "لازم تسجّل دخول" }, 401);
  const { data: got, error } = await admin2.auth.getUser(token);
  const user = got?.user;
  if (error || !user) return json({ error: "unauthorized", message: "الجلسة انتهت — سجّل دخول تاني" }, 401);
  const { data: profile } = await admin2.from("user_profiles").select("id, tenant_id, full_name, role, active").eq("id", user.id).maybeSingle();
  if (!profile || profile.active !== true || !profile.tenant_id) return json({ error: "forbidden", message: "الحساب مش مفعّل" }, 403);
  return { mode: "user", userId: user.id, tenantId: profile.tenant_id, name: profile.full_name || "", role: profile.role || "" };
}
var AR_DIGITS = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "\u06f0": "0",
  "\u06f1": "1",
  "\u06f2": "2",
  "\u06f3": "3",
  "\u06f4": "4",
  "\u06f5": "5",
  "\u06f6": "6",
  "\u06f7": "7",
  "\u06f8": "8",
  "\u06f9": "9"
};
function latinDigits(s) {
  return String(s || "").replace(/[٠-٩\u06f0-\u06f9]/g, (d) => AR_DIGITS[d] || d);
}
function egMobile(raw) {
  let d = latinDigits(raw).replace(/\D/g, "");
  if (d.startsWith("0020")) d = d.slice(4);
  else if (d.startsWith("20") && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.startsWith("1")) d = "0" + d;
  if (/^01[0-9]{9}$/.test(d)) return d;
  return null;
}
var freshFetch = (input, init) => {
  let client = null;
  try {
    client = Deno.createHttpClient?.({ poolMaxIdlePerHost: 0 }) ?? null;
  } catch {
    client = null;
  }
  const p = fetch(input, client ? { ...init, client } : init);
  if (client) p.then((r) => r.clone().arrayBuffer()).catch(() => {
  }).finally(() => {
    try {
      client.close();
    } catch {
    }
  });
  return p;
};

// ../../claude/sahl/supabase/functions/_shared/bosta.ts
var BOSTA_BASE = "https://app.bosta.co/api/v2";
var CRP_TYPE = 25;
var SIZES = {
  normal: { size: "SMALL", packageType: "Small", quote: "Normal" },
  light_bulky: { size: "Light Bulky", packageType: "Light Bulky", quote: "Light Bulky" },
  heavy_bulky: { size: "Heavy Bulky", packageType: "Heavy Bulky", quote: "Heavy Bulky" }
};
function normArea(s) {
  return String(s ?? "").replace(/[\u064b-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/(^|\s)ال/g, "$1").replace(/[^0-9a-zA-Z\u0621-\u064A]/g, "").toLowerCase();
}
var CITY_ALIAS = { مطروح: "مرسيمطروح", اسكندريه: "اسكندريه", منوفيه: "منوفيه", مرسيمطروح: "مرسيمطروح" };
function matchCity(cities2, raw) {
  const k = normArea(raw);
  if (!k) return null;
  const want = CITY_ALIAS[k] ?? k;
  return cities2.find((c) => normArea(c.ar) === want) ?? cities2.find((c) => c.name.toLowerCase() === String(raw).trim().toLowerCase()) ?? null;
}
function readDistricts(data) {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.list) ? data.list : [];
  return rows.map((d) => ({
    id: String(d?.districtId ?? ""),
    zoneId: String(d?.zoneId ?? ""),
    name: String(d?.districtOtherName || d?.districtName || "").trim(),
    zone: String(d?.zoneOtherName || d?.zoneName || "").trim(),
    pickup: d?.pickupAvailability !== false
  })).filter((d) => d.id && d.name);
}
function guessDistrict(list, ...texts) {
  for (const t of texts) {
    const hay = normArea(t);
    if (!hay) continue;
    const exact = list.find((d) => d.pickup && normArea(d.name) === hay);
    if (exact) return exact;
    let best = null;
    for (const d of list) {
      const n = normArea(d.name);
      if (d.pickup && n.length >= 4 && hay.includes(n) && (!best || n.length > normArea(best.name).length)) best = d;
    }
    if (best) return best;
  }
  return null;
}
function buildCrp(i) {
  const sz = SIZES[i.sizeKey] ?? SIZES.normal;
  const details = { itemsCount: i.itemsCount, description: i.items.slice(0, 200) };
  const words = i.name.trim().split(/\s+/);
  return {
    type: CRP_TYPE,
    cod: 0,
    specs: { size: sz.size, packageType: sz.packageType, packageDetails: details },
    returnSpecs: { size: sz.size, packageType: sz.packageType, packageDetails: details },
    returnNotes: i.note.slice(0, 300),
    pickupAddress: { city: i.city.name, zoneId: i.zoneId, districtId: i.districtId, firstLine: i.address.slice(0, 250) },
    // العميل
    businessLocationId: i.locationId,
    // مخزننا
    receiver: { firstName: words[0] || "عميل", lastName: words.slice(1).join(" ") || "عتبة", phone: i.phone, ...i.phone2 ? { secondPhone: i.phone2 } : {} },
    businessReference: i.orderUid,
    uniqueBusinessReference: i.shipmentId
    // محاولة تانية بنفس الـid = Bosta بترفضها بدل ما تعمل مندوبين
  };
}
function readState(d) {
  const code = d?.state?.code;
  if (code == null) return null;
  const tl = Array.isArray(d?.timeline) ? d.timeline : [];
  const hit = tl.filter((t) => String(t?.code) === String(code) && t?.date).sort((a, b) => a.date < b.date ? -1 : 1);
  const last = hit.find((t) => t.value === "returned") ?? hit[hit.length - 1];
  const at = code === 46 ? d.state.returnedToBusiness || d.state.deliveryTime || last?.date : code === 23 ? last?.date || d.state.pickedUpTime : last?.date;
  const fee = Number(d?.wallet?.cashCycle?.bosta_fees);
  const att = Array.isArray(d?.attempts) ? d.attempts[d.attempts.length - 1] : null;
  const why = att?.exception?.[0]?.reason || att?.exception?.reason || "";
  return { code: String(code), text: [d?.state?.value, why].filter(Boolean).join(" · ").slice(0, 200), at: at ? String(at) : null, fee: Number.isFinite(fee) && fee > 0 ? fee : null };
}

// ../../claude/sahl/supabase/functions/return-ship/index.ts
var SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
var SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
var BASE = Deno.env.get("BOSTA_BASE_URL") || BOSTA_BASE;
var admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
var Unreachable = class extends Error {
};
var BadKey = class extends Error {
};
async function bosta(key, path, init = {}) {
  let res, txt;
  try {
    res = await (init.fresh ? freshFetch : fetch)(BASE + path, {
      method: init.method || "GET",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: init.body === void 0 ? void 0 : JSON.stringify(init.body),
      signal: AbortSignal.timeout(init.timeoutMs ?? 15e3)
    });
    txt = await res.text();
  } catch (e) {
    throw new Unreachable(String(e.message || e));
  }
  let j = null;
  try {
    j = JSON.parse(txt);
  } catch {
  }
  return { status: res.status, j };
}
var cache = /* @__PURE__ */ new Map();
async function cached(k, f) {
  const c = cache.get(k);
  if (c && Date.now() - c.at < 36e5) return c.v;
  const v = await f();
  cache.set(k, { at: Date.now(), v });
  return v;
}
var cities = (key) => cached("cities", async () => {
  const r = await bosta(key, "/cities");
  const d = r.j?.data;
  const rows = Array.isArray(d) ? d : d?.list;
  if (r.status !== 200 || !Array.isArray(rows) || !rows.length) throw new Unreachable("cities " + r.status);
  return rows.map((c) => ({ id: String(c._id), name: String(c.name), ar: String(c.nameAr || c.name) }));
});
var districts = (key, id) => cached("d:" + id, async () => {
  const r = await bosta(key, "/cities/" + encodeURIComponent(id) + "/districts");
  const l = readDistricts(r.j?.data);
  if (r.status !== 200 || !l.length) throw new Unreachable("districts " + r.status);
  return l;
});
async function locations(key) {
  const r = await bosta(key, "/pickup-locations");
  const l = r.j?.data?.list;
  if (r.status === 401 || r.status === 403) throw new BadKey();
  if (r.status !== 200 || !Array.isArray(l)) throw new Unreachable("pickup-locations " + r.status);
  return l.filter((p) => p?._id).map((p) => {
    const a = p.address || {};
    return {
      id: String(p._id),
      city: String(a.city?.name || "Cairo"),
      isDefault: p.isDefault === true,
      district: String(a.district?._id || a.zone?._id || ""),
      text: [p.locationName, a.city?.nameAr || a.city?.name, a.zone?.nameAr || a.zone?.name, a.district?.nameAr || a.district?.name, a.firstLine].filter(Boolean).join(" · ").slice(0, 200)
    };
  });
}
async function location(key, id) {
  const l = await locations(key);
  if (id) return l.find((x) => x.id === id) ?? null;
  return l.find((x) => x.isDefault) ?? l[0] ?? null;
}
async function quote(key, from, to, size) {
  const q = new URLSearchParams({ cod: "0", type: "CUSTOMER_RETURN_PICKUP", size, pickupCity: from, dropOffCity: to });
  const r = await bosta(key, "/pricing/shipment/calculator?" + q);
  const v = Number(r.j?.data?.priceAfterVat);
  return r.status === 200 && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}
async function altKey(tenant) {
  const { data, error } = await admin.rpc("return_bosta_key", { p_tenant: tenant });
  if (error) throw new Error("vault");
  return String(data || "").trim();
}
async function mainKey(tenant) {
  const { data } = await admin.from("tenants").select("shipping_api_key").eq("id", tenant).maybeSingle();
  return String(data?.shipping_api_key || "").trim();
}
async function altRow(tenant) {
  const { data } = await admin.from("return_bosta_account").select("enabled, location_id, location_text, key_set_at, key_set_by").eq("tenant_id", tenant).maybeSingle();
  return data;
}
async function pickAcc(tenant, want) {
  const row = want === "main" ? null : await altRow(tenant);
  if (want === "alt" || row?.enabled && row.location_id) {
    const k2 = await altKey(tenant);
    if (k2 && row?.location_id) return { account: "alt", key: k2, locationId: row.location_id };
    if (want === "alt") return null;
  }
  const k = await mainKey(tenant);
  return k ? { account: "main", key: k, locationId: null } : null;
}
var COMPARE = ["القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الشرقية", "الدقهلية", "الغربية", "أسيوط", "أسوان"];
var MSG = {
  not_found: "الطلب مش موجود. اعمل ↻",
  not_return: "الطلب ده استبدال. اعمله من «اعمل أوردر الاستبدال»",
  bad_status: "وافق على الطلب الأول وبعدين اطلب المندوب",
  no_order: "الأوردر الأصلي اتمسح",
  exists: "فيه مندوب مطلوب بالفعل للطلب ده",
  busy: "زميلك بيطلب المندوب دلوقتي. استنى دقيقة واعمل ↻"
};
async function syncOne(s, key) {
  if (s.carrier !== "bosta") return "skip";
  if (!key) return "no_key";
  const r = await bosta(key, "/deliveries/business/" + encodeURIComponent(s.tracking_no));
  const st = r.status === 200 ? readState(r.j?.data) : null;
  if (!st) return "http_" + r.status;
  const { data, error } = await admin.rpc("return_ship_apply", { p_id: s.id, p_code: st.code, p_text: st.text, p_at: st.at, p_fee: st.fee });
  return error ? "db_error" : String(data?.state || data?.note || "?");
}
async function syncJt(rows, bump) {
  if (!rows.length) return;
  const cfg = await loadJtConfig(defaultEnv(), admin);
  if (!cfg) {
    bump("jt_no_creds");
    return;
  }
  for (let i = 0; i < rows.length; i += 30) {
    const part = rows.slice(i, i + 30);
    const r = await jtCall(cfg, JT_PATHS.trace, withBusinessDigest({ billCodes: part.map((x) => x.tracking_no).join(",") }, cfg.creds), { timeoutMs: 25e3 });
    if (r.code !== "1") {
      bump("jt_" + r.code);
      continue;
    }
    const fees = /* @__PURE__ */ new Map();
    try {
      const w = await jtCall(cfg, JT_PATHS.getWaybillInfo, withBusinessDigest({ waybillNos: part.map((x) => x.tracking_no) }, cfg.creds), { timeoutMs: 2e4 });
      for (const x of Array.isArray(w.data) ? w.data : []) {
        const f = Number(x?.totalFreight);
        if (f > 0) fees.set(String(x.waybillNo), f);
      }
    } catch {
    }
    for (const it of Array.isArray(r.data) ? r.data : []) {
      const row = part.find((x) => x.tracking_no === String(it?.billCode || ""));
      if (!row) continue;
      const scans = jtPullScans(it?.details);
      if (!scans.length) {
        bump("jt_none");
        continue;
      }
      let last = "";
      for (const sc of scans) {
        const { data, error } = await admin.rpc("return_ship_apply", { p_id: row.id, p_code: sc.scanCode, p_text: sc.scanType, p_at: sc.scanAt, p_fee: fees.get(row.tracking_no) ?? null });
        last = error ? "db_error" : String(data?.state || data?.note || "?");
      }
      bump("jt_" + last);
    }
  }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method", message: "POST بس" }, 405);
  const caller = await authCaller(req, admin, SERVICE_ROLE_KEY);
  if (caller instanceof Response) return caller;
  let body = {};
  try {
    body = await req.json();
  } catch {
  }
  const S2 = (k, n = 300) => typeof body[k] === "string" ? body[k].replace(/\s+/g, " ").trim().slice(0, n) : "";
  const action = S2("action", 20);
  if (action === "sync") {
    if (caller.mode === "user") return json({ error: "forbidden", message: "للجدولة بس" }, 403);
    const { data, error } = await admin.rpc("return_ship_open", { p_limit: 100 });
    if (error) return json({ ok: false, error: "db", message: error.message }, 500);
    const rows = data || [];
    const tally = {};
    const bump = (k) => {
      tally[k] = (tally[k] || 0) + 1;
    };
    const keys = /* @__PURE__ */ new Map();
    let bad = "";
    for (const s of rows.filter((x) => x.carrier === "bosta")) {
      const kk = s.tenant_id + ":" + s.account;
      if (!keys.has(kk)) keys.set(kk, (s.account === "alt" ? await altKey(s.tenant_id).catch(() => "") : await mainKey(s.tenant_id)) || null);
      try {
        bump(await syncOne(s, keys.get(kk) ?? null));
      } catch (e) {
        bad = "bosta: " + e.message;
        bump("unreachable");
        break;
      }
    }
    try {
      await syncJt(rows.filter((x) => x.carrier === "jt"), bump);
    } catch (e) {
      bad = "jt: " + e.message;
      bump("jt_unreachable");
    }
    return json({ ok: !bad, open: rows.length, tally, error: bad || null }, bad ? 502 : 200);
  }
  if (caller.mode !== "user") return json({ error: "forbidden", message: "محتاج موظف داخل بحسابه" }, 403);
  const tenantId = caller.tenantId;
  if (action === "awb") {
    const { data: o } = await admin.from("orders").select("tracking_no, exchange_of, shipping_carrier").eq("id", S2("order_id")).eq("tenant_id", tenantId).maybeSingle();
    if (!o?.tracking_no || o.shipping_carrier !== "jt" || !o.exchange_of) return json({ error: "no_awb", message: "مفيش بوليصة استبدال للأوردر ده" }, 404);
    const cfg = await loadJtConfig(defaultEnv(), admin);
    if (!cfg) return json({ error: "no_creds", message: "بيانات J&T مش متسجلة" }, 500);
    try {
      const r = await jtCall(cfg, JT_PATHS.printOrder, withBusinessDigest({ billCode: o.tracking_no, printSize: 0, printCod: 1, showCustomerOrderId: 0 }, cfg.creds), { timeoutMs: 25e3 });
      const pdf = r.data?.base64EncodeContent;
      if (r.code !== "1" || typeof pdf !== "string" || !pdf) return json({ error: "jt_rejected", message: "J&T مارجّعتش البوليصة: " + (r.msg || r.status) }, 502);
      return json({ ok: true, pdf });
    } catch {
      return json({ error: "jt_unreachable", message: "J&T مردّتش. جرّب تاني بعد دقيقة" }, 502);
    }
  }
  const { data: tenant } = await admin.from("tenants").select("active").eq("id", tenantId).maybeSingle();
  if (!tenant?.active) return json({ error: "forbidden", message: "المتجر مش مفعّل" }, 403);
  if (action.startsWith("account_")) {
    if (caller.role !== "admin") return json({ error: "forbidden", message: "للأدمن بس" }, 403);
    try {
      const openAlt = async () => {
        const { data } = await admin.rpc("return_ship_open", { p_limit: 300 });
        return (data || []).filter((x) => x.tenant_id === tenantId && x.account === "alt");
      };
      if (action === "account_status") {
        const row = await altRow(tenantId);
        return json({ ok: true, set: !!row, enabled: !!row?.enabled, location: row?.location_text ?? null, at: row?.key_set_at ?? null, by: row?.key_set_by ?? null });
      }
      if (action === "account_save") {
        const k = typeof body.key === "string" ? body.key.trim() : "";
        if (!/^[A-Za-z0-9._-]{20,300}$/.test(k)) return json({ error: "bad_key", message: "ده مش شكل مفتاح Bosta. انسخه كامل من غير مسافات" }, 422);
        if (k === await mainKey(tenantId)) return json({ error: "same_key", message: "ده نفس مفتاح الحساب الحالي. هات مفتاح الحساب التاني" }, 422);
        await locations(k);
        const op = await openAlt();
        if (op.length && (await bosta(k, "/deliveries/business/" + encodeURIComponent(op[0].tracking_no))).status !== 200) return json({ error: "open_ships", message: "فيه " + op.length + " شحنة لسه شغالة على حساب الاسترجاع الحالي. استنى لما تخلص" }, 409);
        const { error } = await admin.rpc("return_bosta_key_set", { p_tenant: tenantId, p_key: k, p_by: caller.name || "الأدمن" });
        if (error) return json({ error: "db", message: "ماتحفظش. جرّب تاني" }, 500);
        return json({ ok: true });
      }
      if (action === "account_remove") {
        const op = await openAlt();
        if (op.length) return json({ error: "open_ships", message: "فيه " + op.length + " شحنة لسه شغالة على الحساب ده. وقّف استخدامه دلوقتي، وامسحه لما تخلص" }, 409);
        const { error } = await admin.rpc("return_bosta_key_set", { p_tenant: tenantId, p_key: null, p_by: null });
        return error ? json({ error: "db", message: "ماتمسحش. جرّب تاني" }, 500) : json({ ok: true });
      }
      const [mk, ak] = [await mainKey(tenantId), await altKey(tenantId)];
      if (!ak) return json({ error: "no_key", message: "حط مفتاح الحساب التاني الأول" }, 422);
      if (action === "account_compare") {
        const [ml, al] = await Promise.all([mk ? location(mk) : null, locations(ak)]);
        const all = await cities(ak), size = SIZES[S2("size")] ?? SIZES.normal, def = al.find((x) => x.isDefault) ?? al[0];
        const rows = await Promise.all(COMPARE.map(async (n) => {
          const c = matchCity(all, n);
          if (!c) return null;
          const [a, b] = await Promise.all([ml ? quote(mk, c.name, ml.city, size.quote).catch(() => null) : null, def ? quote(ak, c.name, def.city, size.quote).catch(() => null) : null]);
          return { city: c.ar, main: a, alt: b };
        }));
        return json({
          ok: true,
          rows: rows.filter(Boolean),
          main_location: ml?.text ?? null,
          locations: al.map((x) => ({ id: x.id, text: x.text, isDefault: x.isDefault, same: !!ml && !!x.district && x.district === ml.district }))
        });
      }
      if (action === "account_use") {
        if (body.on !== true) {
          const { error: error2 } = await admin.from("return_bosta_account").update({ enabled: false, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("tenant_id", tenantId);
          return error2 ? json({ error: "db", message: "ماتحفظش. جرّب تاني" }, 500) : json({ ok: true, enabled: false });
        }
        const l = (await locations(ak)).find((x) => x.id === S2("location_id"));
        if (!l) return json({ error: "no_location", message: "اختار المخزن اللي المنتجات هترجع عليه" }, 422);
        const { error } = await admin.from("return_bosta_account").update({ enabled: true, location_id: l.id, location_text: l.text, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("tenant_id", tenantId);
        return error ? json({ error: "db", message: "ماتحفظش. جرّب تاني" }, 500) : json({ ok: true, enabled: true, location: l.text });
      }
      return json({ error: "bad_request", message: "action مش معروف" }, 400);
    } catch (e) {
      if (e instanceof BadKey) return json({ error: "bad_key", message: "Bosta رفضت المفتاح ده. اتأكد إنه منسوخ كامل ومن الحساب الصح" }, 422);
      if (e instanceof Unreachable) return json({ error: "bosta_unreachable", message: "Bosta مش بترد دلوقتي. جرّب بعد شوية" }, 502);
      throw e;
    }
  }
  let acc = await pickAcc(tenantId);
  if (!acc) return json({ error: "no_key", message: "مفتاح Bosta مش متسجّل" }, 422);
  let key = acc.key;
  try {
    if (action === "refresh") {
      const { data: s } = await admin.from("return_shipments").select("id, carrier, tracking_no, state, account").eq("id", S2("shipment_id")).eq("tenant_id", tenantId).maybeSingle();
      if (!s?.tracking_no) return json({ error: "not_found", message: "الشحنة مش موجودة" }, 404);
      const t = [];
      if (s.carrier === "bosta") t.push(await syncOne(s, (await pickAcc(tenantId, s.account))?.key ?? null));
      else await syncJt([s], (k) => t.push(k));
      return json({ ok: true, result: t[0] || "none" });
    }
    if (action === "quote") {
      const c2 = (await cities(key)).find((x) => x.id === S2("city_id")), sz = SIZES[S2("size")] ?? SIZES.normal, loc2 = await location(key, acc.locationId);
      if (!c2 || !loc2) return json({ error: "bad_request", message: "اختار المحافظة" }, 400);
      return json({ ok: true, fee: await quote(key, c2.name, loc2.city, sz.quote) });
    }
    if (action !== "places" && action !== "create") return json({ error: "bad_request", message: "action مش معروف" }, 400);
    const { data: r } = await admin.from("return_requests").select("id, order_id, order_uid, phone, kind, status").eq("id", S2("request_id")).eq("tenant_id", tenantId).maybeSingle();
    if (!r) return json({ error: "not_found", message: MSG.not_found }, 404);
    const { data: o } = r.order_id ? await admin.from("orders").select("customer_name, phone, alt_phone, city, address, product_name, ship_prov, ship_city, ship_area").eq("id", r.order_id).maybeSingle() : { data: null };
    if (!o) return json({ error: "no_order", message: MSG.no_order }, 422);
    const all = await cities(key);
    if (action === "places") {
      const c2 = all.find((x) => x.id === S2("city_id")) ?? matchCity(all, o.ship_prov) ?? matchCity(all, o.city);
      const list = c2 ? await districts(key, c2.id) : [];
      const g = guessDistrict(list, o.ship_area, o.ship_city, o.address);
      return json({
        ok: true,
        cities: all.map((x) => ({ id: x.id, name: x.ar })),
        city_id: c2?.id ?? null,
        district_id: g?.id ?? null,
        districts: list.filter((d2) => d2.pickup).map((d2) => ({ id: d2.id, name: d2.name === d2.zone || !d2.zone ? d2.name : d2.zone + " · " + d2.name })),
        address: o.address || "",
        items: o.product_name || ""
      });
    }
    const c = all.find((x) => x.id === S2("city_id"));
    if (!c) return json({ error: "bad_city", message: "اختار المحافظة" }, 422);
    const d = (await districts(key, c.id)).find((x) => x.id === S2("district_id"));
    if (!d) return json({ error: "bad_district", message: "اختار المنطقة من القايمة" }, 422);
    if (!d.pickup) return json({ error: "no_pickup", message: "Bosta مابتستلمش من المنطقة دي" }, 422);
    const phone = egMobile(String(r.phone || "")) || egMobile(String(o.phone || ""));
    if (!phone) return json({ error: "bad_phone", message: "موبايل العميل مش رقم مصري صالح" }, 422);
    const second = [o.phone, o.alt_phone].map((x) => egMobile(String(x || ""))).find((x) => x && x !== phone) || null;
    const address = S2("address", 250);
    if (address.length < 10) return json({ error: "bad_address", message: "العنوان قصير. كمّله الأول" }, 422);
    const items = S2("items", 200);
    if (items.length < 2) return json({ error: "no_items", message: "اكتب المندوب هياخد إيه" }, 422);
    const sizeKey = SIZES[S2("size")] ? S2("size") : "normal";
    let loc = await location(key, acc.locationId);
    if (!loc) return json({ error: "no_location", message: "مفيش عنوان مخزن على حساب Bosta" }, 422);
    const fee = await quote(key, c.name, loc.city, SIZES[sizeKey].quote).catch(() => null);
    const make = (id2) => buildCrp({
      shipmentId: id2,
      orderUid: String(r.order_uid),
      sizeKey,
      items,
      itemsCount: Math.min(20, Math.max(1, Math.trunc(Number(body.items_count)) || 1)),
      note: S2("note", 300),
      city: c,
      districtId: d.id,
      zoneId: d.zoneId,
      address,
      name: String(o.customer_name || "عميل"),
      phone,
      phone2: second,
      locationId: loc.id
    });
    if (body.dry_run === true) return json({ ok: true, dry_run: true, fee, account: acc.account, request: make("dry-run") });
    const { data: cl, error: ce } = await admin.rpc("return_ship_claim", {
      p_tenant: tenantId,
      p_request: r.id,
      p_user: caller.userId,
      p_by: caller.name || "موظف",
      p: { items, size: sizeKey, city_id: c.id, district_id: d.id, fee_quote: fee == null ? "" : String(fee), account: acc.account }
    });
    if (ce || !cl?.ok) return json({ error: cl?.error || "db", message: MSG[cl?.error] || "ماقدرناش نسجّل الشحنة. جرّب تاني" }, ce ? 500 : 409);
    const id = String(cl.id);
    if (cl.account !== acc.account) {
      const same = await pickAcc(tenantId, cl.account);
      const l2 = same && await location(same.key, same.locationId);
      if (!same || !l2) return json({ error: "no_key", message: "المحاولة الأولى كانت على حساب Bosta تاني مش متاح دلوقتي. قول للأدمن" }, 409);
      acc = same;
      key = same.key;
      loc = l2;
    }
    const done = async (trk2, bid) => {
      const { error } = await admin.rpc("return_ship_created", { p_id: id, p_tracking: trk2, p_carrier_id: bid, p_note: S2("public_note", 600) });
      if (error) return json({ ok: false, error: "db_after_create", tracking_no: trk2, message: "المندوب اتطلب برقم " + trk2 + " بس ماتسجّلش في سهل. ابعت الرقم للأدمن ومتطلبش تاني." }, 500);
      return json({ ok: true, tracking_no: trk2, fee });
    };
    const find = async () => {
      const q = await bosta(key, "/deliveries/search", { method: "POST", body: { businessReference: String(r.order_uid), limit: 20, page: 1 } });
      const x = (q.j?.data?.deliveries || []).find((v) => v?.trackingNumber && (v.uniqueBusinessReference === id || String(v.businessReference || "") === String(r.order_uid) && Number(v.type?.code) === 25 && Number(v.creationTimestamp) > Date.now() - 864e5));
      return x ? { trk: String(x.trackingNumber), id: String(x._id) } : null;
    };
    const unsure = async (why2) => {
      const f = await find().catch(() => null);
      if (f) return await done(f.trk, f.id);
      await admin.rpc("return_ship_failed", { p_id: id, p_error: why2, p_definite: false });
      return json({ error: "unsure", message: "Bosta مردّتش، ومش متأكدين المندوب اتطلب ولا لأ. استنى دقيقة ودوس تاني، مش هيتطلب مرتين." }, 502);
    };
    if (cl.retry) {
      const f = await find().catch(() => null);
      if (f) return await done(f.trk, f.id);
    }
    let res;
    try {
      res = await bosta(key, "/deliveries?apiVersion=1", { method: "POST", body: make(id), timeoutMs: 25e3, fresh: true });
    } catch (e) {
      return await unsure(e.message);
    }
    const trk = String(res.j?.data?.trackingNumber || "").trim();
    if (res.status >= 200 && res.status < 300 && trk) return await done(trk, String(res.j.data._id || ""));
    if (res.status >= 500 || !res.j || res.status < 300) return await unsure("http " + res.status);
    const why = String(res.j?.message || "http " + res.status).slice(0, 300);
    if (/unique|duplicate|reference/i.test(why)) return await unsure(why);
    await admin.rpc("return_ship_failed", { p_id: id, p_error: why, p_definite: true });
    return json({ error: "bosta_rejected", message: "Bosta رفضت: " + why }, 502);
  } catch (e) {
    if (e instanceof Unreachable) return json({ error: "bosta_unreachable", message: "Bosta مش بترد دلوقتي. جرّب بعد شوية" }, 502);
    if (e instanceof BadKey) return json({ error: "bad_key", message: "Bosta رفضت مفتاح الحساب. قول للأدمن يراجعه من الإعدادات" }, 502);
    throw e;
  }
});
