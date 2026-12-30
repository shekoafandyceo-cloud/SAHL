// ../../claude/sahl/supabase/functions/jt-ship/index.ts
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
function redact(value, keep = 3) {
  const s = String(value ?? "");
  if (!s) return "";
  if (s.length <= keep * 2) return "*".repeat(s.length);
  return s.slice(0, keep) + "…" + s.slice(-keep) + " (" + s.length + ")";
}
function redactRequest(r, creds) {
  const headers = { ...r.headers, apiAccount: redact(r.headers.apiAccount), digest: redact(r.headers.digest, 4) };
  let biz = r.bizContent;
  try {
    const o = JSON.parse(biz);
    if (o && typeof o === "object") {
      if ("digest" in o) o.digest = redact(String(o.digest), 4);
      if ("customerCode" in o) o.customerCode = redact(String(o.customerCode));
      biz = JSON.stringify(o);
    }
  } catch {
  }
  for (const secret of [creds.privateKey, creds.passwordProcessed]) {
    if (secret) biz = biz.split(secret).join("<REDACTED>");
  }
  return { url: r.url, method: r.method, headers, bizContent: biz, timestamp: r.timestamp };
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
function normPlace(s) {
  return latinDigits(String(s || "")).replace(/[\u064b-\u0652\u0640\u200e\u200f\u061c]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^ال/, "").replace(/\s+/g, " ").trim().toLowerCase();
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

// ../../claude/sahl/supabase/functions/_shared/jt-remark.ts
var REMARK_MAX = 200;
var NOTE_PREFIX = "ملاحظة: ";
var NOTE_MAX = 200;
var NOTE_MIN_ROOM = 6;
function cps(s) {
  return Array.from(s);
}
function stripChar(cp) {
  return cp <= 31 || cp === 127 || cp === 1564 || cp >= 8203 && cp <= 8207 || cp >= 8234 && cp <= 8238 || cp >= 8294 && cp <= 8297;
}
function cleanShipNote(raw) {
  let s = cps(String(raw ?? "")).map((ch) => stripChar(ch.codePointAt(0) || 0) ? " " : ch).join("");
  s = s.replace(/(?:https?:\/\/|www\.)\S+/gi, " ");
  s = s.replace(/\s+/g, " ").trim();
  const c = cps(s);
  if (c.length > NOTE_MAX) s = c.slice(0, NOTE_MAX).join("").trim();
  return s;
}
function remarkBaseLines(productName, props) {
  const lines = [];
  const pn = String(productName || "").replace(/\r/g, "");
  for (const part of pn.split(/\s*\+\s*|\n/)) {
    const t = part.trim();
    if (t) lines.push(t);
  }
  const p = String(props || "").trim();
  if (p && !lines.some((l) => l.includes(p))) lines.push(p);
  return lines;
}
function composeRemark(productName, props, note) {
  const base = remarkBaseLines(productName, props).join("\n");
  const n = cps(base).length;
  if (n > REMARK_MAX) return cps(base).slice(0, REMARK_MAX - 1).join("") + "…";
  const clean = cleanShipNote(note);
  if (!clean) return base;
  const sep = base ? "\n" : "";
  const room = REMARK_MAX - n - sep.length - cps(NOTE_PREFIX).length;
  if (room < NOTE_MIN_ROOM) return base;
  const c = cps(clean);
  const text = c.length <= room ? clean : c.slice(0, room - 1).join("") + "…";
  return base + sep + NOTE_PREFIX + text;
}

// ../../claude/sahl/supabase/functions/jt-ship/index.ts
var SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
var SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
var admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
var MIN_ADDRESS = 10;
var AREA_MAX = 60;
var ADDORDER_REQUIRED = ["expressType", "deliveryType", "goodsType", "operateType", "payType"];
var TRACE_NODES = "1&3&4&5&6&8&9&10&11&12&13&14&15";
var ORDER_COLS = "id, tenant_id, order_uid, status, tracking_no, customer_name, phone, alt_phone, city, address, product_name, manufacturer_note, var, customer_notes, total_cost, shipping_carrier, carrier_ref, ship_prov, ship_city, ship_area, shipping_weight_kg, jt_ship_attempted_at, jt_ship_error, exchange_of";
async function setError(orderId, msg) {
  await admin.from("orders").update({ jt_ship_error: msg.slice(0, 500) }).eq("id", orderId);
}
function firstOrder(data) {
  if (!data) return null;
  if (Array.isArray(data)) return data.length ? data[0] : null;
  if (typeof data === "object") {
    if (Array.isArray(data.list)) return data.list[0] || null;
    if (Array.isArray(data.records)) return data.records[0] || null;
    if (data.billCode) return data;
  }
  return null;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method", message: "POST بس" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return json({ error: "config", message: "إعدادات السيرفر ناقصة" }, 500);
  const caller = await authCaller(req, admin, SERVICE_ROLE_KEY);
  if (caller instanceof Response) return caller;
  let body = {};
  try {
    body = await req.json();
  } catch {
  }
  const orderId = typeof body.order_id === "string" ? body.order_id.trim() : "";
  if (!orderId) return json({ error: "bad_request", message: "order_id ناقص" }, 400);
  const dryRun = body.dry_run === true;
  const byName = caller.mode === "user" ? caller.name || "موظف" : caller.mode === "service" ? "واتساب" : "diag";
  const { data: order } = await admin.from("orders").select(ORDER_COLS).eq("id", orderId).maybeSingle();
  if (!order) return json({ error: "order_not_found", message: "الأوردر مش موجود" }, 404);
  if (caller.mode === "user" && order.tenant_id !== caller.tenantId) {
    return json({ error: "order_not_found", message: "الأوردر مش موجود في متجرك" }, 404);
  }
  const tenantId = order.tenant_id;
  if ((order.tracking_no || "").trim()) {
    return json({
      error: "already_has_tracking",
      message: "الأوردر له بوليصة بالفعل (" + order.tracking_no + ") — مفيش شحنة تانية",
      tracking_no: order.tracking_no,
      idempotent: true
    }, 409);
  }
  const status = String(order.status || "").toLowerCase();
  if (status !== "pending" && status !== "confirmed") {
    return json({ error: "bad_status", message: "الشحن للأوردرات الجديدة أو المؤكدة بس — الحالة الحالية: " + order.status }, 422);
  }
  const mobile = egMobile(String(order.phone || ""));
  if (!mobile) {
    await setError(orderId, "رقم التليفون مش مفهوم: " + order.phone);
    return json({ error: "bad_phone", message: "رقم التليفون مش رقم مصري صالح (11 خانة) — صلّحه الأول" }, 422);
  }
  const altMobile = egMobile(String(order.alt_phone || ""));
  const street = String(order.address || "").replace(/\s+/g, " ").trim();
  if (street.length < MIN_ADDRESS) {
    await setError(orderId, "العنوان قصير");
    return json({ error: "bad_address", message: "العنوان قصير أو فاضي — كمّله الأول وبعدين اشحن" }, 422);
  }
  const { data: tenant } = await admin.from("tenants").select("id, active, shipping_provider, store_name, sender_name, sender_phone, sender_prov, sender_city, sender_area, sender_street").eq("id", tenantId).maybeSingle();
  if (!tenant || tenant.active !== true) return json({ error: "forbidden", message: "المتجر مش مفعّل" }, 403);
  if (tenant.shipping_provider !== "jt") return json({ error: "provider_not_jt", message: "شركة الشحن للمتجر مش J&T (shipping_provider=" + tenant.shipping_provider + ")" }, 422);
  const senderMobile = egMobile(String(tenant.sender_phone || ""));
  const senderMissing = ["sender_name", "sender_prov", "sender_city", "sender_area", "sender_street"].filter((k) => !String(tenant[k] || "").trim());
  if (!senderMobile) senderMissing.push("sender_phone");
  if (senderMissing.length) return json({ error: "sender_incomplete", message: "بيانات المرسل ناقصة في إعدادات المتجر: " + senderMissing.join(", ") }, 422);
  const { data: fRow } = await admin.from("platform_settings").select("value").eq("key", "jt_addorder_fields").maybeSingle();
  let fields = {};
  try {
    fields = fRow?.value ? JSON.parse(fRow.value) : {};
  } catch {
    fields = {};
  }
  const missingFields = ADDORDER_REQUIRED.filter((k) => fields[k] == null || String(fields[k]).trim() === "");
  if (missingFields.length) return json({ error: "fields_not_configured", message: "حقول addOrder مش متسجّلة: " + missingFields.join(", ") }, 422);
  const serviceType = fields.serviceType != null && String(fields.serviceType).trim() !== "" ? String(fields.serviceType).trim() : null;
  let prov = "", city = "", area = "";
  const rc = body.receiver && typeof body.receiver === "object" ? body.receiver : null;
  if (rc && rc.prov && rc.city && rc.area) {
    prov = String(rc.prov).trim();
    city = String(rc.city).trim();
    area = String(rc.area).trim();
  } else if (order.ship_prov && order.ship_city && order.ship_area) {
    prov = order.ship_prov;
    city = order.ship_city;
    area = order.ship_area;
  } else {
    const key = normPlace(String(order.city || ""));
    if (key) {
      const { data: al } = await admin.from("jt_pca_alias").select("prov, city, area").eq("tenant_id", tenantId).eq("alias_norm", key).maybeSingle();
      if (al) {
        prov = al.prov;
        city = al.city;
        area = al.area;
      }
    }
  }
  if (!prov || !city || !area) {
    await setError(orderId, "العنوان محتاج اختيار المحافظة/المدينة بأسماء J&T + كتابة المنطقة");
    return json({ error: "address_unresolved", message: "مش عارفين نحدد المحافظة/المدينة بأسماء J&T للمدينة «" + (order.city || "") + "» — اختارها من نافذة الشحن واكتب المنطقة", city: order.city }, 422);
  }
  if ([...area].length > AREA_MAX) return json({ error: "area_too_long", message: "المنطقة أطول من " + AREA_MAX + " حرف (توثيق J&T: area String(60))" }, 422);
  const { count: pcaCount } = await admin.from("jt_pca").select("id", { count: "exact", head: true });
  if ((pcaCount ?? 0) > 0) {
    const { data: pcaRow } = await admin.from("jt_pca").select("id").eq("prov", prov).eq("city", city).limit(1).maybeSingle();
    if (!pcaRow) return json({ error: "address_not_in_pca", message: "العنوان (" + prov + " / " + city + ") مش في نطاق J&T المتسجّل" }, 422);
    const { data: sRow } = await admin.from("jt_pca").select("id").eq("prov", tenant.sender_prov).eq("city", tenant.sender_city).limit(1).maybeSingle();
    if (!sRow) return json({ error: "sender_not_in_pca", message: "عنوان المرسل (" + tenant.sender_prov + " / " + tenant.sender_city + ") مش في نطاق J&T المتسجّل" }, 422);
  }
  let weight = Number(body.weight_kg);
  if (!(weight > 0)) weight = Number(order.shipping_weight_kg);
  if (!(weight > 0)) {
    const { data: w } = await admin.from("platform_settings").select("value").eq("key", "jt_default_weight_kg").maybeSingle();
    weight = Number(w?.value);
  }
  if (!(weight > 0) || weight > 100) return json({ error: "weight_missing", message: "الوزن (كجم) مطلوب لـJ&T — حدده في نافذة الشحن" }, 422);
  const noteGiven = typeof body.note === "string";
  const shipNote = noteGiven ? cleanShipNote(body.note) : caller.mode === "user" ? "" : cleanShipNote(order.customer_notes);
  await admin.from("orders").update({
    ship_prov: prov,
    ship_city: city,
    ship_area: area,
    shipping_weight_kg: weight,
    ...noteGiven && !dryRun ? { ship_note: shipNote } : {}
  }).eq("id", orderId);
  const env = caller.mode !== "user" && String(body.env || "") === "sandbox" ? "sandbox" : defaultEnv();
  const cfg = await loadJtConfig(env, admin);
  if (!cfg) return json({ error: "no_creds", message: "أسرار J&T (" + env + ") مش متسجّلة" }, 500);
  if (env === "production") {
    const { data: pe } = await admin.from("platform_settings").select("value").eq("key", "jt_production_enabled").maybeSingle();
    if ((pe?.value || "") !== "true") return json({ error: "production_disabled", message: "إنشاء الشحنات على إنتاج J&T مقفول (jt_production_enabled)" }, 423);
  }
  const creds = cfg.creds;
  const isEx = !!order.exchange_of && body.exchange !== false;
  const takeBack = isEx ? [...cleanShipNote(body.take_back)].slice(0, 200).join("") : "";
  if (isEx && takeBack.length < 2) return json({ error: "no_take_back", message: "اكتب المندوب هياخد إيه من العميل (المنتج القديم)" }, 422);
  const cod = Number(order.total_cost) || 0;
  const remark = composeRemark(order.product_name, order.manufacturer_note || order.var, shipNote);
  const biz = withBusinessDigest({
    txlogisticId: order.id,
    // مرجعنا عندهم = id الأوردر — بيمنع التكرار عند J&T نفسها
    expressType: isEx ? "EX" : String(fields.expressType),
    ...isEx ? { exdrDescription: takeBack, pickInfo: takeBack } : {},
    deliveryType: String(fields.deliveryType),
    goodsType: String(fields.goodsType),
    operateType: Number(fields.operateType),
    payType: String(fields.payType),
    ...serviceType ? { serviceType } : {},
    sender: {
      name: String(tenant.sender_name).trim().slice(0, 50),
      mobile: senderMobile,
      phone: senderMobile,
      countryCode: "EGY",
      prov: tenant.sender_prov,
      city: tenant.sender_city,
      area: tenant.sender_area,
      street: String(tenant.sender_street).trim().slice(0, 200)
    },
    receiver: {
      name: String(order.customer_name || "عميل").trim().slice(0, 50),
      mobile,
      phone: altMobile || mobile,
      countryCode: "EGY",
      prov,
      city,
      area,
      street: street.slice(0, 200)
    },
    weight: String(weight),
    totalQuantity: 1,
    itemsValue: String(cod),
    remark
  }, creds);
  if (dryRun) {
    return json({ ok: true, dry_run: true, env, request: redactRequest(buildRequest(cfg, JT_PATHS.addOrder, biz), creds), remark, weight, exchange: isEx, receiver: { prov, city, area } });
  }
  let dupes = [];
  let lookupOk = false;
  const lookup = async () => {
    lookupOk = false;
    try {
      const q = await jtCall(cfg, JT_PATHS.getOrders, withBusinessDigest({ command: 1, serialNumber: [order.id] }, creds), { timeoutMs: 15e3 });
      lookupOk = q.code === "1";
      const all = Array.isArray(q.data) ? q.data : [];
      dupes = all.map((x) => String(x?.billCode || "")).filter(Boolean);
      const found = firstOrder(q.data);
      return found && found.billCode ? found : null;
    } catch {
      return null;
    }
  };
  const lookupBack = async () => {
    try {
      const q = await jtCall(cfg, JT_PATHS.getOrders, withBusinessDigest({ command: 1, serialNumber: [order.id + "-001"] }, creds), { timeoutMs: 15e3 });
      return String(firstOrder(q.data)?.billCode || "").trim();
    } catch {
      return "";
    }
  };
  const recordBack = async (back) => {
    if (!isEx) return { back_tracking_no: null };
    if (!back) return { back_tracking_no: null, back_warning: "J&T مارجّعتش رقم بوليصة المنتج القديم. راجعها من موقع J&T." };
    const { data, error } = await admin.rpc("return_ship_jt_back", { p_exchange_order: orderId, p_back_bill: back, p_items: takeBack, p_by: byName });
    return error || !data?.ok ? { back_tracking_no: back, back_warning: "بوليصة المنتج القديم " + back + " ماتسجّلتش في سهل. قول للأدمن." } : { back_tracking_no: back };
  };
  const record = async (bill, sorting, fee, held) => {
    const { data, error } = await admin.rpc("jt_record_shipment_v1", { p_order_id: orderId, p_bill_code: bill, p_sorting_code: sorting == null ? null : String(sorting), p_fee_estimated: fee == null || fee === "" ? null : Number(fee), p_weight: weight, p_by: "J&T API · " + byName });
    if (error) throw new Error("db:" + error.message);
    if (!(data && data.idempotent)) {
      if (held.remark != null) await admin.from("orders").update({ jt_remark: held.remark }).eq("id", orderId);
      if (held.cod != null) await admin.rpc("jt_set_cod_v1", { p_bill_code: bill, p_cod: held.cod });
    }
    const key = normPlace(String(order.city || ""));
    if (key) {
      await admin.from("jt_pca_alias").upsert({ tenant_id: tenantId, alias_norm: key, prov, city, area, updated_at: (/* @__PURE__ */ new Date()).toISOString() }, { onConflict: "tenant_id,alias_norm" });
    }
    try {
      const sub = await jtCall(
        cfg,
        JT_PATHS.subscribe,
        withBusinessDigest({ id: String(creds.apiAccount), list: [{ traceNode: TRACE_NODES, waybillCode: bill }] }, creds),
        { timeoutMs: 15e3 }
      );
      if (sub.code !== "1") await admin.from("orders").update({ jt_subscribe_error: String(sub.code) + " " + String(sub.msg || "") }).eq("id", orderId);
      else await admin.from("orders").update({ jt_subscribe_error: null }).eq("id", orderId);
    } catch (e) {
      await admin.from("orders").update({ jt_subscribe_error: "exception: " + String(e?.message || e) }).eq("id", orderId);
    }
    return data;
  };
  const recover = async (prior) => {
    const heldRemark = typeof prior.remark === "string" && prior.remark.trim() ? String(prior.remark) : null;
    const iv = prior.itemsValue == null || prior.itemsValue === "" ? NaN : Number(prior.itemsValue);
    const heldCod = isFinite(iv) && iv >= 0 ? Math.round(iv * 100) / 100 : null;
    const bill = String(prior.billCode);
    const rec = await record(bill, prior.sortingCode, prior.sumFreight, { remark: heldRemark, cod: heldCod });
    const codDiff = heldCod != null && heldCod !== Math.round(cod * 100) / 100;
    const flat = (x) => x.replace(/\s+/g, " ").trim();
    const remarkDiff = heldRemark != null && flat(heldRemark) !== flat(remark);
    if (codDiff || remarkDiff) {
      await setError(orderId, "⚠️ الشحنة اتعملت عند J&T من محاولة سابقة" + (codDiff ? " بمبلغ " + heldCod + " ج (السيستم " + cod + " ج)" : "") + (remarkDiff ? " ومنتجاتها/ملاحظتها غير الحالية" : "") + " — صلّحها عند J&T أو هنا");
    }
    return json({
      ok: true,
      recovered: true,
      tracking_no: bill,
      sorting_code: prior.sortingCode ?? null,
      fee_estimated: prior.sumFreight ?? null,
      record: rec,
      env,
      exchange: isEx,
      ...await recordBack(isEx ? await lookupBack() : ""),
      ...isEx && dupes.length > 1 ? { duplicate_bills: dupes, back_warning: "J&T عملت أكتر من شحنة للأوردر ده: " + dupes.join("، ") + ". الغي الزيادة من موقع J&T." } : {},
      ...codDiff || remarkDiff ? { mismatch: { cod_jt: heldCod, cod_sahl: cod, remark_differs: remarkDiff } } : {}
    });
  };
  if (order.jt_ship_attempted_at) {
    const prior = await lookup();
    if (prior) return await recover(prior);
    if (isEx && !lookupOk) return json({ error: "jt_unreachable", message: "فيه محاولة قبل كده وJ&T مش بترد نتأكد منها. جرّب بعد دقيقة، عشان مايتعملش شحنتين." }, 502);
    const lastErr = String(order.jt_ship_error || "");
    if (isEx && (!lastErr || lastErr.includes("مردّتش")) && Date.now() - Date.parse(String(order.jt_ship_attempted_at)) < 6e4) return json({ error: "in_flight", message: "الشحنة بتتعمل دلوقتي من ضغطة تانية. استنى دقيقة واعمل تحديث." }, 409);
  }
  let mark = admin.from("orders").update({ jt_ship_attempted_at: (/* @__PURE__ */ new Date()).toISOString(), jt_ship_error: null }).eq("id", orderId);
  if (isEx) mark = order.jt_ship_attempted_at ? mark.eq("jt_ship_attempted_at", order.jt_ship_attempted_at) : mark.is("jt_ship_attempted_at", null);
  const { data: fresh } = await mark.select("total_cost, product_name, manufacturer_note, var, tracking_no").maybeSingle();
  if (isEx && !fresh) return json({ error: "in_flight", message: "الشحنة بتتعمل دلوقتي من ضغطة تانية. استنى دقيقة واعمل تحديث." }, 409);
  if (!fresh || String(fresh.tracking_no || "").trim() || (Number(fresh.total_cost) || 0) !== cod || String(fresh.product_name || "") !== String(order.product_name || "") || String(fresh.manufacturer_note || fresh.var || "") !== String(order.manufacturer_note || order.var || "")) {
    await setError(orderId, "الأوردر اتعدّل أثناء الشحن — مااتبعتش لـJ&T");
    return json({ error: "order_changed", message: "المنتجات أو المبلغ اتغيّروا وإحنا بنجهّز الشحنة — مابعتناش حاجة لـJ&T. افتح النافذة تاني وراجع." }, 409);
  }
  let res;
  try {
    res = await jtCall(cfg, JT_PATHS.addOrder, biz, { allowCreateInProduction: env === "production", timeoutMs: 25e3, ...isEx ? { fetchImpl: freshFetch } : {} });
  } catch (e) {
    const prior = await lookup();
    if (prior) return await recover(prior);
    await setError(orderId, "J&T مردّتش (" + String(e.message || e) + ") — استعلمنا ومفيش شحنة");
    return json({ error: "jt_unreachable", message: "J&T مردّتش ومالقيناش الشحنة عندها لسه — جرّب تاني بعد دقيقة (لو كانت اتعملت هنسجّلها من غير تكرار). ماتعدّلش المنتجات قبل ما تجرّب تاني." }, 502);
  }
  if (res.code === "1" && res.data && typeof res.data === "object") {
    const d = res.data;
    const bill = String(d.billCode || "").trim();
    if (!bill) {
      await setError(orderId, "رد J&T من غير billCode");
      return json({ error: "no_bill_code", message: "J&T ردّت بنجاح من غير رقم بوليصة", data: d }, 502);
    }
    const rec = await record(bill, d.sortingCode, d.sumFreight, { remark, cod: Math.round(cod * 100) / 100 });
    return json({
      ok: true,
      env,
      tracking_no: bill,
      sorting_code: d.sortingCode ?? null,
      fee_estimated: d.sumFreight ?? null,
      last_center: d.lastCenterName ?? null,
      record: rec,
      exchange: isEx,
      ...await recordBack(String(d.backBillCode || "").trim())
    });
  }
  if (res.code === "145002001" || res.code === "145003101") {
    const prior = await lookup();
    if (prior) return await recover(prior);
  }
  const why = "J&T رفضت (" + (res.code || res.status) + "): " + (res.msg || res.raw.slice(0, 200));
  await setError(orderId, why);
  return json({ error: "jt_rejected", code: res.code, message: why, env }, 502);
});
