// بوليصتين الاستبدال (v97 — 30 ديسمبر، طلب المالك): أوردر الاستبدال اللي اتشحن EX ليه ورقتين من J&T نفسها:
//   1. الخارجة — على المنتج الجديد · 2. الراجعة — المندوب بيلزقها على القديم وهو بياخده.
// 🔴 بنطبع PDF بتاع J&T مش القالب بتاعنا: القالب بوليصة واحدة، والورقة الراجعة لو ماطلعتش المندوب مش هياخد القديم.
// النافذة بتتفتح **قبل** النداء (عشان المتصفح مايمنعهاش)، ولو اتمنعت الملف بينزل.
import { edgeCall } from '../core/edge.js';
import { esc } from '../core/dom.js';
import { swallow } from '../core/log.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { currentTenantId } from '../auth/auth.js';

export function pdfBlob(b64){
  var bin = atob(b64), a = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: 'application/pdf' });
}

export async function printExchangeAwb(orderId, uid){
  var win = null;
  try{ win = window.open('', '_blank'); if(win) win.document.write('<p dir="rtl" style="font:700 18px sans-serif;padding:24px">بنجيب البوليصتين من J&amp;T…</p>'); }catch(e){ win = null; }
  var r = await edgeCall('return-ship', { action: 'awb', order_id: orderId });
  if(!r.ok){ if(win) win.close(); toast(r.message, 'er'); return false; }
  var url = URL.createObjectURL(pdfBlob(r.pdf));
  if(win && !win.closed) win.location.href = url;
  else { var a = document.createElement('a'); a.href = url; a.download = 'exchange-' + (uid || 'awb') + '.pdf'; document.body.appendChild(a); a.click(); a.remove(); }
  setTimeout(function(){ URL.revokeObjectURL(url); }, 5 * 60000);
  // عدّاد الطباعة زي أي بوليصة («حدد غير المطبوع»)
  try{
    var c = await sb.from('orders').select('awb_print_count').eq('id', orderId).eq('tenant_id', currentTenantId).maybeSingle();
    await sb.from('orders').update({ awb_printed_at: new Date().toISOString(), awb_print_count: (Number(c && c.data && c.data.awb_print_count) || 0) + 1 }).eq('id', orderId).eq('tenant_id', currentTenantId);
  }catch(e){ swallow('exchange-awb/count', e); }
  return true;
}

// طباعة مجمّعة فيها استبدال: زرار لكل أوردر (كل ورقتين في نافذة، والمتصفح بيسمح بنافذة واحدة لكل ضغطة)
export function exchangeAwbPicker(rows){
  var bd = document.createElement('div'); bd.className = 'jt-bd open'; bd.id = 'xawb';
  bd.innerHTML = '<div class="jt-box" role="dialog" aria-modal="true" aria-label="بوالص الاستبدال"><div class="jt-ttl">🔁 بوالص الاستبدال</div>'
    + '<div class="jt-sub">كل استبدال ليه ورقتين من J&amp;T: الأولى على المنتج الجديد، والتانية مع المندوب عشان يلزقها على القديم.</div>'
    + '<div class="xawb-list">' + rows.map(function(o){ return '<button type="button" class="abtn bs" data-xawb="' + esc(o.id) + '" data-uid="' + esc(o.order_uid || '') + '">🖨️ #' + esc(o.order_uid || '') + '</button>'; }).join('') + '</div>'
    + '<div class="dacts"><button type="button" class="abtn" data-xawb-x>إغلاق</button></div></div>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){
    if(e.target === bd || e.target.closest('[data-xawb-x]')){ bd.remove(); return; }
    var b = e.target.closest('[data-xawb]'); if(!b || b.disabled) return;
    b.disabled = true;
    printExchangeAwb(b.getAttribute('data-xawb'), b.getAttribute('data-uid')).then(function(ok){ b.disabled = false; if(ok) b.textContent = '✓ #' + b.getAttribute('data-uid'); });
  });
}
