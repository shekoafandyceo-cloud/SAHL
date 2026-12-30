// نداء Edge Function بحساب الموظف — v97 (الشحنات الراجعة). بيرجّع الرد كله، ومابيرميش: { ok:false, message } مع أي عطل.
// ⚠️ رد ضاع في النص (النت) مش معناه إن مفيش حاجة حصلت على السيرفر: `lost: true` عشان اللي بينده يقول «راجع» مش «فشلت».
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';
import { swallow } from './log.js';
import { sb } from './supabase.js';

export async function edgeCall(slug, body){
  var tk = null;
  try{ var s = await sb.auth.getSession(); tk = s && s.data && s.data.session ? s.data.session.access_token : null; }catch(e){ swallow('edge/session', e); }
  if(!tk) return { ok: false, message: 'جلسة الدخول انتهت. سجّل دخول تاني.' };
  try{
    var res = await fetch(SUPABASE_URL + '/functions/v1/' + slug, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + tk }, body: JSON.stringify(body)
    });
    var out = await res.json().catch(function(){ return null; });
    if(!out) return { ok: false, lost: true, message: 'السيرفر مردّش صح. جرّب تاني' };
    if(!res.ok || !out.ok) return Object.assign({}, out, { ok: false, message: out.message || 'حصلت مشكلة. جرّب تاني' });
    return out;
  }catch(e){ swallow('edge/' + slug, e); return { ok: false, lost: true, message: 'النت فصل. جرّب تاني' }; }
}
