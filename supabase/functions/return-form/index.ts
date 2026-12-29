// return-form — صفحة «طلب استبدال أو استرجاع» العامة (returns.3ataba.com) · v96 · 29 ديسمبر 2026
//
// صفحة عامة من غير لوجين، فالدالة دي هي الباب الوحيد: المتصفح مالوش صلاحية على أي جدول ولا على الـbucket.
//   POST { action: 'check',  order, phone }                          → open + token · exists + الحالة · blocked · no_match
//   POST { action: 'upload', token, files: [{ kind, mime, size }] }  → لينك رفع موقّع لكل ملف (المسار من السيرفر)
//   POST { action: 'submit', token, upload_id, kind, reason, description }
//
// 🔴 القواعد (اللي بيكسرها = تسريب):
//   • no_match رد واحد لكل حاجة: الأوردر مش موجود · الموبايل غلط · عليه طلب والموبايل غلط.
//   • التوكن بيطلع بعد مطابقة الموبايل بس، موقّع HMAC وصالح ساعتين، وفيه الأوردر والموبايل — فالخطوتين اللي بعده
//     مابياخدوش رقم أوردر من المتصفح.
//   • النوع والحجم بيتفحصوا في الـSQL من storage.objects، وأول بايتات الملف بتتقرا هنا (اسم الملف والـmime كلام متصفح).
//   • الردود من غير اسم العميل ولا عنوانه ولا المبلغ ولا اسم موظف. واللوج مافيهوش رقم ولا أوردر.
// الحسابات كلها في SQL (migration return_requests). هنا: التوكن · hash الـIP · لينكات الرفع · فحص البايتات.

const TENANT = Deno.env.get("RETURN_FORM_TENANT") ?? "9c58b214-f11d-4de5-afc7-a0de0b903f36";
const BUCKET = "return-media";
const TOKEN_TTL_S = 2 * 3600;
const BODY_MAX = 16_000;
const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED = (Deno.env.get("RETURN_FORM_ORIGINS") ?? "https://returns.3ataba.com,https://3ataba-returns.pages.dev")
  .split(",").map((s) => s.trim()).filter(Boolean);

type Json = Record<string, unknown>;
const enc = new TextEncoder();

function cors(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// مفتاح التوقيع متولّد من مفتاح الخدمة — مفيش secret جديد يتضاف بالإيد
let signKey: Promise<CryptoKey> | null = null;
function key(): Promise<CryptoKey> {
  signKey ??= (async () => {
    const root = await crypto.subtle.importKey("raw", enc.encode(KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const raw = await crypto.subtle.sign("HMAC", root, enc.encode("return-form-v1"));
    return await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  })();
  return signKey;
}
async function mac(s: string): Promise<string> {
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(s))));
}
async function makeToken(orderId: string, phone: string): Promise<string> {
  const p = b64u(enc.encode(JSON.stringify({ o: orderId, p: phone, e: Math.floor(Date.now() / 1000) + TOKEN_TTL_S })));
  return p + "." + await mac("t:" + p);
}
async function readToken(t: unknown): Promise<{ o: string; p: string } | null> {
  if (typeof t !== "string" || t.length > 600) return null;
  const [p, sig, more] = t.split(".");
  if (!p || !sig || more !== undefined) return null;
  try {
    if (!await crypto.subtle.verify("HMAC", await key(), unb64u(sig), enc.encode("t:" + p))) return null;
    const j = JSON.parse(new TextDecoder().decode(unb64u(p)));
    return typeof j.e === "number" && j.e > Date.now() / 1000 && typeof j.o === "string" && typeof j.p === "string" ? j : null;
  } catch { return null; }
}

// cf-connecting-ip بيكتبه Cloudflare (مش بيتزوّر من المتصفح). IPv6 = شبكة /64 عشان نفس الجهاز بيغيّر آخره
async function ipHash(req: Request): Promise<string> {
  let ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (ip.includes(":") && !ip.includes(".")) {
    const [head, tail] = ip.split("::");
    const h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
    const full = ip.includes("::") ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
    ip = full.slice(0, 4).join(":") + "::/64";
  }
  return (await mac("ip:" + ip)).slice(0, 32);
}

const H = { "apikey": KEY, "Authorization": `Bearer ${KEY}` };
async function rpc(fn: string, args: Json): Promise<Json | Json[] | null> {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(args), signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status} ${(await r.text()).slice(0, 200)}`);
  return await r.json();
}
const enc1 = (p: string) => p.split("/").map(encodeURIComponent).join("/");

async function signUpload(path: string): Promise<string> {
  const r = await fetch(`${URL_BASE}/storage/v1/object/upload/sign/${BUCKET}/${enc1(path)}`, {
    method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok) throw new Error(`sign ${r.status}`);
  return `${URL_BASE}/storage/v1${(await r.json()).url}`;
}

// أول 12 بايت: صورة jpeg فعلاً؟ فيديو فعلاً؟ (ftyp = mp4/mov/3gp · 1A45DFA3 = webm · mov قديم بيبدأ بـmoov/mdat/wide/free/skip)
export function sniff(b: Uint8Array): "image" | "video" | null {
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "image";
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return "video";
  const box = String.fromCharCode(b[4] ?? 0, b[5] ?? 0, b[6] ?? 0, b[7] ?? 0);
  return ["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(box) ? "video" : null;
}
async function head(path: string): Promise<Uint8Array | null> {
  const r = await fetch(`${URL_BASE}/storage/v1/object/authenticated/${BUCKET}/${enc1(path)}`, {
    headers: { ...H, "Range": "bytes=0-15" }, signal: AbortSignal.timeout(12_000),
  });
  if (!r.ok || !r.body) { await r.body?.cancel(); return null; }
  // لو التخزين تجاهل الـRange مانحمّلش 50 ميجا في الذاكرة: أول chunk بس
  const rd = r.body.getReader();
  let out = new Uint8Array(0);
  while (out.length < 12) {
    const { value, done } = await rd.read();
    if (done || !value) break;
    const n = new Uint8Array(out.length + value.length); n.set(out); n.set(value, out.length); out = n;
  }
  await rd.cancel().catch(() => {});
  return out;
}

// تنضيف خفيف: رفعات ماتأكدتش من يوم. بيشتغل مع طلب من كل عشرين ومابيوقّفش حاجة لو وقع
async function sweep(): Promise<void> {
  try {
    const rows = (await rpc("return_form_orphans", {})) as { id: string; paths: string[] }[];
    if (!rows?.length) return;
    const r = await fetch(`${URL_BASE}/storage/v1/object/${BUCKET}`, {
      method: "DELETE", headers: { ...H, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: rows.flatMap((x) => x.paths) }), signal: AbortSignal.timeout(12_000),
    });
    await r.body?.cancel();
    if (r.ok) await rpc("return_form_orphans", { p_done: rows.map((x) => x.id) });
  } catch (e) { console.warn("sweep", String(e).slice(0, 120)); }
}

export async function handle(req: Request): Promise<Response> {
  const h = cors(req.headers.get("origin"));
  const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), {
    status, headers: { ...h, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return out({ ok: false, error: "method" }, 405);
  let b: Json;
  try {
    const raw = await req.text();
    if (raw.length > BODY_MAX) return out({ ok: false, error: "too_big" }, 413);
    b = JSON.parse(raw);
    if (!b || typeof b !== "object" || Array.isArray(b)) throw 0;
  } catch { return out({ ok: false, error: "bad_request" }, 400); }

  try {
    if (b.action === "check") {
      const r = (await rpc("return_form_lookup", {
        p_tenant: TENANT, p_order: String(b.order ?? "").slice(0, 60), p_phone: String(b.phone ?? "").slice(0, 40),
        p_ip_hash: await ipHash(req), p_salt: await mac("salt"),
      })) as Json;
      if (r.ok && r.state === "open") {
        const id = String(r.order_id); delete r.order_id;
        r.token = await makeToken(id, String(b.phone ?? "").slice(0, 40));
      }
      if (Math.random() < 0.05) await sweep();
      return out(r, r.error === "too_many" ? 429 : 200);
    }

    if (b.action === "upload" || b.action === "submit") {
      const t = await readToken(b.token);
      if (!t) return out({ ok: false, error: "expired" }, 401);
      if (b.action === "upload") {
        const r = (await rpc("return_form_upload", { p_tenant: TENANT, p_order_id: t.o, p_ip_hash: await ipHash(req), p_files: b.files ?? null })) as Json;
        if (!r.ok) return out(r, r.error === "too_many" ? 429 : 200);
        const files = r.files as { path: string }[];
        return out({ ok: true, upload_id: r.upload_id, urls: await Promise.all(files.map((f) => signUpload(f.path))) });
      }
      const up = String(b.upload_id ?? "");
      if (!/^[0-9a-f-]{36}$/.test(up)) return out({ ok: false, error: "bad_request" }, 400);
      const files = (await rpc("return_form_upload_files", { p_tenant: TENANT, p_order_id: t.o, p_upload: up })) as unknown as { kind: string; path: string }[] | null;
      for (const f of files ?? []) {
        const x = await head(f.path);
        if (!x) return out({ ok: false, error: "files_missing" });
        if (sniff(x) !== f.kind) return out({ ok: false, error: "bad_files" });
      }
      // files فاضية (رفعة قديمة أو اتسجّلت) = الـSQL هو اللي بيقول exists ولا upload_expired
      return out(await rpc("return_form_submit", {
        p_tenant: TENANT, p_order_id: t.o, p_phone: t.p, p_upload: up,
        p_kind: String(b.kind ?? ""), p_reason: String(b.reason ?? ""), p_description: String(b.description ?? "").slice(0, 4000),
      }));
    }
    return out({ ok: false, error: "bad_request" }, 400);
  } catch (e) {
    console.error("return-form", String(b.action).slice(0, 10), String(e).slice(0, 200));
    return out({ ok: false, error: "server" }, 500);
  }
}

Deno.serve(handle);
