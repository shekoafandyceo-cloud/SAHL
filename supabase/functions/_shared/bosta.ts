// bosta — بناء طلب «استلام من العميل» (CRP — type 25) وقراية الردود. من غير أي import عشان يشتغل في Deno وفي Node (الهارنس).
//
// الشكل من مصدرين (30 ديسمبر 2026): docs.bosta.co/api (Create delivery) + شحنات CRP حقيقية على حساب عتبة اتعملت من موقعهم:
//   type 25 · cod 0 · specs {size:"SMALL", packageType:"Small"} · وصف المنتج في returnSpecs.packageDetails.description ·
//   المراحل: 10 اتطلب → 23 استلم من العميل → 30 في الطريق → 46 رجع لينا. التكلفة النهائية: wallet.cashCycle.bosta_fees (شامل الضريبة).
// 🔴 cod في الـCRP = فلوس **بتتدفع للعميل** (سالب). بنبعت 0 دايماً: الفلوس بترجع بعد فحص عبدالله (قرار المالك 25 ديسمبر).

export const BOSTA_BASE = "https://app.bosta.co/api/v2";
export const CRP_TYPE = 25;

// المقاس اللي الموظف بيختاره ← اللي بيتبعت. «عادي» = نفس اللي الفريق بيعمله من موقعهم
export const SIZES: Record<string, { size: string; packageType: string; quote: string }> = {
  normal: { size: "SMALL", packageType: "Small", quote: "Normal" },
  light_bulky: { size: "Light Bulky", packageType: "Light Bulky", quote: "Light Bulky" },
  heavy_bulky: { size: "Heavy Bulky", packageType: "Heavy Bulky", quote: "Heavy Bulky" },
};

export function normArea(s: unknown): string {
  return String(s ?? "").replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/(^|\s)ال/g, "$1").replace(/[^0-9a-zA-Z\u0621-\u064A]/g, "").toLowerCase();
}

export interface City { id: string; name: string; ar: string }
const CITY_ALIAS: Record<string, string> = { مطروح: "مرسيمطروح", اسكندريه: "اسكندريه", منوفيه: "منوفيه", مرسيمطروح: "مرسيمطروح" };

/** محافظة سهل/J&T ← مدينة Bosta بالاسم العربي بعد التطبيع. null = مش معروفة (الموظف بيختار). */
export function matchCity(cities: City[], raw: unknown): City | null {
  const k = normArea(raw); if (!k) return null;
  const want = CITY_ALIAS[k] ?? k;
  return cities.find((c) => normArea(c.ar) === want) ?? cities.find((c) => c.name.toLowerCase() === String(raw).trim().toLowerCase()) ?? null;
}

export interface District { id: string; zoneId: string; name: string; zone: string; pickup: boolean }
// deno-lint-ignore no-explicit-any
export function readDistricts(data: any): District[] {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.list) ? data.list : [];
  // deno-lint-ignore no-explicit-any
  return rows.map((d: any) => ({
    id: String(d?.districtId ?? ""), zoneId: String(d?.zoneId ?? ""), name: String(d?.districtOtherName || d?.districtName || "").trim(),
    zone: String(d?.zoneOtherName || d?.zoneName || "").trim(), pickup: d?.pickupAvailability !== false,
  })).filter((d: District) => d.id && d.name);
}

/** اقتراح المنطقة من نص العنوان: أطول اسم منطقة موجود في العنوان. اقتراح بس — الموظف بيأكد. */
export function guessDistrict(list: District[], ...texts: unknown[]): District | null {
  for (const t of texts) {
    const hay = normArea(t); if (!hay) continue;
    const exact = list.find((d) => d.pickup && normArea(d.name) === hay); if (exact) return exact;
    let best: District | null = null;
    for (const d of list) { const n = normArea(d.name); if (d.pickup && n.length >= 4 && hay.includes(n) && (!best || n.length > normArea(best.name).length)) best = d; }
    if (best) return best;
  }
  return null;
}

export interface CrpInput {
  shipmentId: string; orderUid: string; sizeKey: string; items: string; itemsCount: number; note: string;
  city: City; districtId: string; zoneId: string; address: string;
  name: string; phone: string; phone2: string | null; locationId: string;
}
export function buildCrp(i: CrpInput): Record<string, unknown> {
  const sz = SIZES[i.sizeKey] ?? SIZES.normal;
  const details = { itemsCount: i.itemsCount, description: i.items.slice(0, 200) };
  const words = i.name.trim().split(/\s+/);
  return {
    type: CRP_TYPE,
    cod: 0,
    specs: { size: sz.size, packageType: sz.packageType, packageDetails: details },
    returnSpecs: { size: sz.size, packageType: sz.packageType, packageDetails: details },
    returnNotes: i.note.slice(0, 300),
    pickupAddress: { city: i.city.name, zoneId: i.zoneId, districtId: i.districtId, firstLine: i.address.slice(0, 250) },   // العميل
    businessLocationId: i.locationId,                                                                                       // مخزننا
    receiver: { firstName: words[0] || "عميل", lastName: words.slice(1).join(" ") || "عتبة", phone: i.phone, ...(i.phone2 ? { secondPhone: i.phone2 } : {}) },
    businessReference: i.orderUid,
    uniqueBusinessReference: i.shipmentId,     // محاولة تانية بنفس الـid = Bosta بترفضها بدل ما تعمل مندوبين
  };
}

export interface BostaState { code: string; text: string; at: string | null; fee: number | null }
// deno-lint-ignore no-explicit-any
export function readState(d: any): BostaState | null {
  const code = d?.state?.code; if (code == null) return null;
  // deno-lint-ignore no-explicit-any
  const tl: any[] = Array.isArray(d?.timeline) ? d.timeline : [];
  // آخر خطوة بنفس الكود ومعاها وقت. (46 بتيجي مرتين: out_for_return وreturned)
  const hit = tl.filter((t) => String(t?.code) === String(code) && t?.date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = hit.find((t) => t.value === "returned") ?? hit[hit.length - 1];
  const at = code === 46 ? (d.state.returnedToBusiness || d.state.deliveryTime || last?.date) : code === 23 ? (last?.date || d.state.pickedUpTime) : last?.date;
  const fee = Number(d?.wallet?.cashCycle?.bosta_fees);
  // «في الطريق لينا» و«استلم من العميل» بس هما اللي بيتحسبوا من الـtimeline؛ سبب الاستثناء من آخر محاولة
  const att = Array.isArray(d?.attempts) ? d.attempts[d.attempts.length - 1] : null;
  const why = att?.exception?.[0]?.reason || att?.exception?.reason || "";
  return { code: String(code), text: [d?.state?.value, why].filter(Boolean).join(" · ").slice(0, 200), at: at ? String(at) : null, fee: Number.isFinite(fee) && fee > 0 ? fee : null };
}
