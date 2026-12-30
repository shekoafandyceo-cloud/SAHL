// طباعة بوليصة الشحن (AWB)

import { $id } from '../core/dom.js';
import { swallow } from '../core/log.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { tourActive } from '../tour/tour.js';
import { selectedIds } from './state.js';
import { printJtAwb } from './jt-awb.js';
import { exchangeAwbPicker, printExchangeAwb } from './exchange-awb.js';
import { currentTenantId } from '../auth/auth.js';

// ============================================================================
// طباعة البوالص — J&T بس، من القالب المعتمد في اللوحة (jt-awb.js)
// ⚠️ طباعة بوالص بوسطة القديمة (Edge Function `bosta-print-awb`) اتشالت في v80 بقرار المالك
// (آخر استخدام 24 أغسطس) — أي أوردر مش J&T بيتقال صراحةً إنه مابيتطبعش من هنا.
// ============================================================================
export async function printAwbForOrders(orderIds, btnEl){
  if(!orderIds || orderIds.length === 0){ toast('اختار أوردرات الأول','er'); return; }
  if(tourActive){ toast('الطباعة مش متاحة في جولة التعريف','er'); return; }
  var origText = '';
  if(btnEl){ origText = btnEl.textContent; btnEl.disabled = true; }
  try{
    var cr = await sb.from('orders').select('id,order_uid,shipping_carrier,tracking_no').eq('tenant_id', currentTenantId).in('id', orderIds);
    if(cr.error){ toast('مقدرناش نجيب الأوردرات — حاول تاني','er'); return; }
    var rows = cr.data || [];
    // (v97) استبدال اتشحن ببوليصتين = ورق J&T الرسمي (القالب بتاعنا بيطبع الخارجة بس والمندوب مش هياخد القديم)
    var back = await exchangeShipped(orderIds);
    var jtIds = rows.filter(function(o){ return o.shipping_carrier === 'jt' && (o.tracking_no || '').trim() && !back[o.id]; }).map(function(o){ return o.id; });
    var exRows = rows.filter(function(o){ return back[o.id]; });
    var other = orderIds.length - jtIds.length - exRows.length;
    if(jtIds.length) await printJtAwb(jtIds);
    if(exRows.length === 1 && !jtIds.length) await printExchangeAwb(exRows[0].id, exRows[0].order_uid);
    else if(exRows.length) exchangeAwbPicker(exRows);
    if(other > 0){
      toast((jtIds.length ? other + ' أوردر' : 'الأوردر ده') + ' مالوش بوليصة J&T — بوالص شركة الشحن القديمة أو الشحن اليدوي بتتطبع من موقع الشركة نفسها', 'er');
    }
  }catch(e){
    swallow('printAwbForOrders', e);
    toast('حصلت مشكلة في الطباعة — حاول تاني','er');
  }finally{
    if(btnEl){ btnEl.disabled = false; if(origText) btnEl.textContent = origText; }
  }
}

// أوردرات الاستبدال اللي ليها بوليصة رجوع مسجّلة. جدول لسه مش موجود/عطل = الطباعة العادية زي ما هي
async function exchangeShipped(ids){
  var m = {};
  try{
    var r = await sb.from('return_shipments').select('exchange_order_id').eq('tenant_id', currentTenantId).in('exchange_order_id', ids);
    ((r && !r.error && r.data) || []).forEach(function(x){ if(x.exchange_order_id) m[x.exchange_order_id] = 1; });
  }catch(e){ swallow('awb/exchange', e); }
  return m;
}

export function printSelectedAwb(){
  var ids = Array.from(selectedIds || []);
  if(ids.length === 0){ toast('اختار أوردرات الأول','er'); return; }
  // مفيش filter محلي — printAwbForOrders بتقرا الشركة من الـDB مباشرة
  // (الفرونت بيستخدم lazy loading، فالأوردرات مش كلها في الذاكرة دايماً)
  printAwbForOrders(ids, $id('bb-print'));
}
