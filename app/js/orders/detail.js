// نافذة تفاصيل الأوردر

import { parseProductItems } from '../analytics/product-match.js';
import { currentTenant, currentTenantId } from '../auth/auth.js';
import { walletStateCache } from '../billing/billing.js';
import { CANCELLED_STATUSES, CR, DELIVERED_STATUSES, STATUS_OPTIONS, statusClass, statusIn, statusLabel } from '../core/constants.js';
import { $id, esc } from '../core/dom.js';
import { firstName, fmt, fmtD, fmtDT, money, normalizePhone, num, orderProps, toLatinDigits } from '../core/format.js';
import { swallow } from '../core/log.js';
import { showModal } from '../core/modal.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { showPage } from '../main.js';
import { stockProducts, stockSetProducts } from '../stock/stock.js';
import { tourActive } from '../tour/tour.js';
import { attachCopyHandlers, copyable, copyTextToClipboard } from '../ui/clipboard.js';
import { askCancelReason } from './cancel-reason.js';
import { orderInventoryCost, orderInventoryCostSource } from './costs.js';
import { isAdmin } from './guards.js';
import { addCallAttempt, deleteCallAttempt, doUpdate, quickNoAnswer, saveInternalNotes } from './mutations.js';
import { doFilter, rtNoteServerRow } from './orders.js';
import { addEmptyProductRow, EX_LOCK_MSG, exchangeLocked, jtWaybillLocked, renderProductsEditor, saveProducts } from './products-editor.js';
import { ofExchangeAllowed } from './order-form.js';
import { openNewRequest } from '../returns/new-request.js';
import { all, cur, fil, ordersSetSelected, sel } from './state.js';
import { deliveryScoreSection } from './delivery-score.js';
import { manualShipFlow, shipControlsHtml, wireShipControls } from './ship.js';
import { parseStatusLog, renderTable } from './table.js';

export var intNotesTimer=null;

export var detailHistory=null;        // ملخّص طلبات العميل لشاشة التفاصيل (من كويري بالتليفون)

// حقل قابل للتعديل في نافذة التفاصيل (موبايل/عنوان): نسخ + زرار تعديل
export function fieldEditable(val,label,field){
  return '<span class="fld-wrap" data-field="'+field+'">'
    + copyable(val,label)
    + '<button class="fld-edit-btn" data-field="'+field+'" title="تعديل '+esc(label||'')+'">✏️</button>'
    + '</span>';
}

// تحديث قيمة حقل عبر sel + الذاكرة (all + fil) بعد الحفظ
export function patchOrderField(id,patch){
  var k;
  if(sel && sel.id===id){ for(k in patch){ sel[k]=patch[k]; } }
  if(all){ for(var i=0;i<all.length;i++){ if(all[i].id===id){ for(k in patch){ all[i][k]=patch[k]; } break; } } }
  if(fil){ for(var j=0;j<fil.length;j++){ if(fil[j].id===id){ for(k in patch){ fil[j][k]=patch[k]; } break; } } }
}

// ربط أزرار تعديل الموبايل/العنوان داخل نافذة التفاصيل
export function attachFieldEditors(){
  if(!$id('dcnt'))return;
  $id('dcnt').querySelectorAll('.fld-edit-btn').forEach(function(btn){
    btn.addEventListener('click',function(e){
      e.stopPropagation();
      if(!sel)return;
      var field=btn.getAttribute('data-field');
      var wrap=btn.parentNode;
      var cur=(sel[field]==null?'':String(sel[field]));
      wrap.innerHTML='<input type="text" class="fld-edit-input" value="'+cur.replace(/"/g,'&quot;')+'">'
        +'<button class="fld-edit-save">حفظ</button>'
        +'<button class="fld-edit-cancel">إلغاء</button>'
        +'<span class="fld-edit-status"></span>';
      var input=wrap.querySelector('.fld-edit-input');
      input.focus(); try{input.setSelectionRange(input.value.length,input.value.length);}catch(e2){ swallow('attachFieldEditors/input.setSelectionRange', e2); }
      wrap.querySelector('.fld-edit-cancel').addEventListener('click',function(){ renderDetail(); });
      function save(){
        // التقاط الأوردر وقت الضغط — sel الحي ممكن يتبدل لأوردر تاني أو
        // يتقفل (null) قبل رد السيرفر: الباتش المحلي كان بيقع على B أو يرمي
        var ord=sel;
        if(!ord)return;
        var val=input.value.trim();
        if(field==='phone' && val){
          var digits=toLatinDigits(val).replace(/[\s-]/g,'');
          if(!/^[0-9+]{6,}$/.test(digits)){ toast('رقم الموبايل مش مظبوط','er'); return; }
          val=digits;
        }
        if(!sb||!currentTenantId){ toast('غير متصل بالسيرفر','er'); return; }
        var stt=wrap.querySelector('.fld-edit-status'); if(stt)stt.textContent='جاري الحفظ...';
        var upd={}; upd[field]=val||null;
        sb.from('orders').update(upd).eq('id',ord.id).eq('tenant_id',currentTenantId).then(function(r){
          if(r.error){ if(stt)stt.textContent=''; toast('خطأ في الحفظ: '+r.error.message,'er'); return; }
          patchOrderField(ord.id,upd);
          toast('تم تعديل '+(field==='phone'?'الموبايل':(field==='address'?'العنوان':'البيانات'))+' ✓','ok');
          try{renderTable();}catch(e3){ swallow('save/renderTable', e3); }
          if(sel===ord) renderDetail();
        });
      }
      wrap.querySelector('.fld-edit-save').addEventListener('click',save);
      input.addEventListener('keydown',function(ev){
        if(ev.key==='Enter'){ ev.preventDefault(); save(); }
        else if(ev.key==='Escape'){ renderDetail(); }
      });
    });
  });
}

export function buildWaUrl(o){
  var phone=normalizePhone(o.phone);
  if(!phone)return null;
  var fn=firstName(o.customer_name);
  var msg='استاذة '+fn+' صباح الخير يافندم .. حاولنا نتصل بحضرتك بخصوص الاوردر بس مكانش في رد .. حضرتك تحبي نشحن الاوردر يافندم ؟\n\nالاوردر : '+(o.product_name||'');
  return 'https://web.whatsapp.com/send?phone=20'+phone+'&text='+encodeURIComponent(msg);
}

// ════════ رسالة متابعة الأوردر بقالب معتمد (7 سبتمبر) ════════
//
// 🔴 ليه ده موجود أصلاً: اللينك اللي فوق بيفتح WhatsApp Web على **جهاز الموظف**،
// يعني الرسالة بتخرج من رقمه الشخصي. ده اللي بياخد Ban كل شوية والتاجر يقعد
// 24 ساعة مش عارف يرد على حد. القالب بيخلي الإرسال من رقم الـAPI بتاع المتجر.
//
// والأهم: القالب هو **الطريقة الوحيدة المسموحة** عند واتساب للكلام بره نافذة
// الـ24 ساعة — والعميل اللي مردش على التليفون غالباً مبعتش حاجة أصلاً، فنافذته
// مقفولة. `wa-send` بترفض ده صح، وعشان كده القالب في Edge Function لوحدها.
//
// التاجر اللي مالوش قالب مظبوط (Trendose والباقي) بيفضل على اللينك القديم زي
// ما هو — ميزة ناقصة أحسن من زرار بيرمي خطأ.

export function waFollowupReady(o){
  return !!(o && currentTenant
    && currentTenant.wa_followup_template
    && currentTenant.wa_followup_body
    && normalizePhone(o.phone));
}

// رسم القالب للمعاينة. **نفس منطق `renderTemplate` في `wa-followup`**: لفة
// واحدة بـregex — لا `replaceAll` (الـ`$` في اسم المنتج ليه معنى خاص في نص
// البديل فبيتشوّه) ولا تعويض على مراحل (قيمة جوّاها `{{2}}` كانت هتتعوّض هي كمان).
export function waFollowupPreview(o){
  var body=(currentTenant && currentTenant.wa_followup_body)||'';
  // الترتيب والقيم لازم يطابقوا الـEdge Function بالحرف — هي اللي بتبعت فعلاً،
  // ودي **معاينة** بس. اختلاف هنا = الموظف بيوافق على نص غير اللي هيوصل العميل.
  var vals=[ firstName(o.customer_name)||'حضرتك',
             String(o.order_uid==null?'':o.order_uid).trim()||'—',
             (o.product_name||'').trim()||'—' ];
  return body.replace(/\{\{([1-9]\d?)\}\}/g,function(m,i){
    var v=vals[Number(i)-1];
    return v===undefined?m:v;
  });
}

export function waFollowupFlow(){
  var o=sel; if(!o) return;
  if(!waFollowupReady(o)){ toast('قالب المتابعة مش مظبوط للمتجر','er'); return; }

  var sentBefore=o.wa_followup_sent_at
    ? '\n\n⚠️ اتبعتله متابعة قبل كده: '+fmtD(o.wa_followup_sent_at) : '';

  showModal({
    icon:'📩',
    title:'إرسال رسالة متابعة للعميل؟',
    // النص المرسوم بالكامل — الموظف بيوافق على اللي العميل هيقراه فعلاً مش على
    // «رسالة متابعة». وبتتبعت بفلوس، فالغموض هنا غالي.
    sub:'الرسالة اللي هتوصل العميل:\n\n«'+waFollowupPreview(o)+'»\n\n'
       +'هتخرج من رقم واتساب المتجر (مش من موبايلك)، وهتظهر في الشاتات.'+sentBefore,
    okLabel:'ابعت الرسالة',
    onOk:function(){ sendWaFollowup(o); }
  });
}

function sendWaFollowup(o){
  if(!sb){ toast('غير متصل بالسيرفر','er'); return; }
  var btn=$id('wa-follow-btn');
  if(btn){ btn.disabled=true; btn.style.opacity='.6'; }
  sb.functions.invoke('wa-followup',{ body:{ order_id:o.id } }).then(function(r){
    var d=(r&&r.data)||null;
    if(d&&d.ok){
      // الصف بيتحدّث محلياً عشان العلامة تبان من غير جولة سيرفر تانية
      patchOrderField(o.id,{wa_followup_sent_at:d.sent_at});
      toast('الرسالة اتبعتت ✓','ok');
      if(sel&&sel.id===o.id) renderDetail();
      return;
    }
    if(btn){ btn.disabled=false; btn.style.opacity=''; }
    var e=(d&&d.error)||'';
    // 🔴 السبب الحقيقي بيتعرض زي ما هو: التاجر مايقدرش يصلّح إعداد مايعرفش إيه
    // فيه. أشيع حالة متوقعة دلوقتي: القالب لسه «In review» عند ميتا.
    if(e==='too_soon')            toast('اتبعتت من ثواني — استنى شوية قبل ما تبعت تاني','er');
    else if(e==='no_template'||e==='no_template_body') toast('قالب المتابعة مش مظبوط في إعدادات المتجر','er');
    else if(e==='no_wa_config')   toast('واتساب مش مربوط للمتجر','er');
    else if(e==='bad_phone')      toast('رقم العميل مش مفهوم — راجع الموبايل','er');
    else if(e==='not_allowed')    toast('الأوردر ده مش بتاع متجرك','er');
    else if(e==='template_failed')toast('واتساب رفض الرسالة: '+((d&&d.detail)||'سبب غير معروف'),'er');
    else                          toast('الرسالة ماتبعتتش — حاول تاني','er');
  }).catch(function(err){
    if(btn){ btn.disabled=false; btn.style.opacity=''; }
    swallow('waFollowup/invoke',err);
    toast('الرسالة ماتبعتتش — حاول تاني','er');
  });
}

// 🔁 ربط الاستبدال في التفاصيل: «الأوردر ده استبدال لأوردر #…» و«اتعمله استبدال: #…» — بضغطة بيفتح
// التاني. استعلامين صغيرين بعد الرسم؛ الرد القديم (الموظف فتح أوردر تاني) بيترمي.
function loadExchangeLinks(o){
  var box = $id('ex-links');
  if(!box || !o || tourActive || !sb || !currentTenantId) return;
  var parts = [];
  function paint(){
    if(!sel || sel.id !== o.id || !$id('ex-links')) return;
    if(!parts.length){ box.style.display = 'none'; return; }
    box.innerHTML = parts.join('');
    box.style.display = '';
    box.querySelectorAll('[data-ex-open]').forEach(function(a){
      a.addEventListener('click', function(){ openDetail(a.getAttribute('data-ex-open')); });
    });
  }
  function link(r){ return '<button type="button" class="ex-link" data-ex-open="' + esc(r.id) + '">#' + esc(r.order_uid || '—') + '</button>'; }
  if(o.exchange_of){
    sb.from('orders').select('id,order_uid').eq('id', o.exchange_of).eq('tenant_id', currentTenantId).maybeSingle().then(function(r){
      if(r && r.data){ parts.unshift('<div class="ex-line">🔁 الأوردر ده <b>استبدال</b> لأوردر ' + link(r.data) + '</div>'); paint(); }
    });
  }
  sb.from('orders').select('id,order_uid,status').eq('exchange_of', o.id).eq('tenant_id', currentTenantId).then(function(r){
    var rows = (r && r.data) || [];
    if(rows.length){ parts.push('<div class="ex-line">🔁 اتعمله استبدال: ' + rows.map(link).join(' · ') + '</div>'); paint(); }
  });
}

// (11 أكتوبر) رسالة «المندوب في الطريق» (wa-ofd-notify): آخر رسالة اتبعتت للعميل برقم المندوب + حالة وصولها.
// الرسالة التانية وما بعدها: مندوب تاني = «المندوب اتغيّر» · نفس المندوب = «تذكير: خرج تاني» (يوم جديد — قرار 11 أكتوبر مساءً).
// الخطأ للأدمن بس. من wa_ofd_sends (قراية بس) — مفيش عمود جديد على orders (الريل-تايم مايعيدش الرسم).
export function ofdLineHtml(rows, msgStatus, admin){
  rows = (rows||[]).slice().sort(function(a,b){ return String(b.created_at).localeCompare(String(a.created_at)); });
  // unknown بيتحسب «اتبعت غالباً» بس لو اتختم قبل ميتا (dispatched_at) — غير كده ماخرجش مننا
  var sent = rows.filter(function(r){ return r.status==='sent' || (r.status==='unknown' && r.dispatched_at); });
  var last = sent[0];
  if(last){
    var st = msgStatus && last.wa_message_id ? msgStatus[last.wa_message_id] : null;
    var tick = st==='read' ? ' · <span style="color:var(--green)">اتقرت ✓✓</span>'
      : st==='delivered' ? ' · وصلت ✓✓'
      : st==='failed' ? ' · <span style="color:var(--red)">⚠️ ماوصلتش للعميل</span>' : '';
    return '<span class="dkey">رسالة المندوب للعميل</span><span class="dval ar">'
      + (last.status==='unknown' ? '📲 اتبعتت غالباً (ماجالناش رد من واتساب) — ' : '📲 اتبعت للعميل رقم المندوب ')
      + '<b>'+esc(last.courier_name||'—')+'</b> <span dir="ltr">'+esc(last.courier_phone||'')+'</span> · '
      + esc(fmtDT(last.sent_at||last.dispatched_at||last.updated_at)) + tick
      + (sent.length>1 ? ' <span style="color:var(--muted)">(الرسالة '+sent.length+' — '
          + (sent[1].courier_phone===last.courier_phone ? 'تذكير: خرج تاني' : 'المندوب اتغيّر')+')</span>' : '')
      + '</span>';
  }
  if(!admin) return '';
  var f = rows.filter(function(r){ return ['failed_permanent','failed_transient','deferred','expired'].indexOf(r.status)>=0; })[0];
  if(!f) return '';
  var lbl = f.status==='failed_permanent' ? 'ماتبعتتش'
    : f.status==='expired' ? 'ماتبعتتش (المسح اتغيّر/قدم)'
    : 'لسه ماتبعتتش — هتتحاول تاني';                               // failed_transient / deferred بس
  return '<span class="dkey">رسالة المندوب للعميل</span><span class="dval ar" style="color:var(--red)">⚠️ '
    + lbl + (f.error_code ? ': '+esc(f.error_code) : '') + (f.error_detail?' — '+esc(f.error_detail):'')+'</span>';
}
// استعلامين صغيرين بعد الرسم (زي loadExchangeLinks) — الرد القديم (الموظف فتح أوردر تاني) بيترمي
function loadOfdNotice(o){
  var box = $id('ofd-row');
  if(!box || !o || o.shipping_carrier!=='jt' || tourActive || !sb || !currentTenantId) return;
  sb.from('wa_ofd_sends').select('id,status,courier_name,courier_phone,scan_at,sent_at,dispatched_at,updated_at,created_at,wa_message_id,error_code,error_detail,attempts')
    .eq('order_id', o.id).eq('tenant_id', currentTenantId).order('created_at',{ascending:false}).limit(5).then(function(r){
      var rows = (r && r.data) || [];
      if(!sel || sel.id!==o.id || !$id('ofd-row') || !rows.length) return;
      var ids = rows.map(function(x){ return x.wa_message_id; }).filter(Boolean);
      var paint = function(ms){ if(!sel || sel.id!==o.id) return; var b=$id('ofd-row'); if(!b) return;
        var h = ofdLineHtml(rows, ms, isAdmin()); b.innerHTML = h; b.style.display = h ? '' : 'none'; };
      if(!ids.length){ paint({}); return; }
      sb.from('wa_messages').select('wa_message_id,status').eq('tenant_id', currentTenantId).in('wa_message_id', ids).then(function(m){
        var ms = {}; ((m && m.data)||[]).forEach(function(x){ ms[x.wa_message_id]=x.status; }); paint(ms);
      });
    });
}

export function openDetail(id){
  // Guard: when the wallet is depleted, sensitive data is locked across the app.
  if(walletStateCache && walletStateCache.is_depleted && !tourActive){
    toast('بياناتك مقفلة لحد ما تشحن المحفظة','er');
    try{ showPage('billing'); }catch(e){ swallow('openDetail/showPage', e); }
    return;
  }
  if(tourActive){
    // الجولة: الأوردر موجود في بيانات الديمو في الذاكرة
    ordersSetSelected(null);for(var i=0;i<all.length;i++){if(all[i].id===id){ordersSetSelected(all[i]);break;}}
    if(!sel)return;
    detailHistory=computeHistoryFromAll(sel);
    renderDetail();
    return;
  }
  if(!sb||!currentTenantId)return;
  // الجدول عنده أعمدة محدودة بس → نجيب الأوردر كامل من السيرفر بالـ id
  ordersSetSelected(null); detailHistory=null;
  detailReqId = id;   // فتح A بعدين B بسرعة: رد A القديم مايرندرش فوق B
  $id('dtit').textContent='جاري التحميل...';
  $id('dcnt').innerHTML='<div class="ldg"><div class="spin"></div>جاري تحميل تفاصيل الطلب...</div>';
  $id('ovl').classList.add('open');
  sb.from('orders').select('*').eq('id',id).eq('tenant_id',currentTenantId).single().then(function(r){
    if(detailReqId !== id) return;   // المستخدم فتح أوردر تاني — الرد ده بقى قديم
    // النفاد وصل والطلب في السكة — مانرندرش بيانات على قفل شغّال
    if(walletStateCache && walletStateCache.is_depleted && !tourActive){ $id('ovl').classList.remove('open'); return; }
    if(r.error || !r.data){ toast('حصلت مشكلة في تحميل تفاصيل الطلب','er'); $id('ovl').classList.remove('open'); return; }
    ordersSetSelected(r.data);
    try{ rtNoteServerRow(r.data); }catch(e){ swallow('openDetail/rtNoteServerRow', e); }
    loadDetailHistory(sel, function(){ if(detailReqId === id) renderDetail(); });
  });
}

// آخر أوردر متطلوب لشاشة التفاصيل — حارس الردود القديمة
var detailReqId = null;

// إبطال الرد المعلّق عند قفل النافذة — الإغلاق من غيره كان بيسيب رد فتح
// قديم (الأوردر أو الـhistory) يرجع بعد القفل ويفتح الـoverlay تاني
export function detailAbort(){ detailReqId = null; }

// ملخّص طلبات العميل من الذاكرة (للجولة)
export function computeHistoryFromAll(o){
  var p=normalizePhone(o.phone);
  if(!p) return {count:1, delivered:0, cancelled:0};
  var same=all.filter(function(x){return normalizePhone(x.phone)===p;});
  var others=same.filter(function(x){return x.id!==o.id;});
  return { count: same.length,
    delivered: others.filter(function(x){return statusIn(x.status,DELIVERED_STATUSES);}).length,
    cancelled: others.filter(function(x){return statusIn(x.status,CANCELLED_STATUSES);}).length };
}

// ملخّص طلبات العميل من السيرفر بالتليفون (للبانر في شاشة التفاصيل)
export function loadDetailHistory(o, cb){
  detailHistory=null;
  if(!sb||!currentTenantId||!o.phone){ cb&&cb(); return; }
  var forId=o.id;
  sb.from('orders').select('id,status').eq('tenant_id',currentTenantId).eq('phone',o.phone).then(function(r){
    // رد تاريخ قديم مايكتبش فوق تاريخ الأوردر المفتوح حالياً
    if(!sel || sel.id!==forId){ cb&&cb(); return; }
    if(!r.error && r.data){
      var others=r.data.filter(function(x){return x.id!==o.id;});
      detailHistory={ count: r.data.length,
        delivered: others.filter(function(x){return statusIn(x.status,DELIVERED_STATUSES);}).length,
        cancelled: others.filter(function(x){return statusIn(x.status,CANCELLED_STATUSES);}).length };
    }
    cb&&cb();
  });
}

// تكلفة شحن J&T (للأدمن): الشحن من getWaybillInfo/التسوية + رسوم الـCOD (من العقد — مش في الـAPI).
// «نهائي» = اتسلّم (isSign 1) أو مرتجع اتقفل (isSign 2) أو فاتورة؛ غير كده الرقم مبدئي وماداخلش
// الماليات (real_shipping_fee بيتكتب على السيرفر لما يبقى نهائي بس).
export function jtFeeRow(o){
  if(!o || o.jt_freight===null || o.jt_freight===undefined || o.jt_freight==='') return '';
  var f2=function(v){ return (Math.round(Number(v||0)*100)/100).toFixed(2)+' ج'; };
  var fr=Number(o.jt_freight), cod=Number(o.jt_cod_fee||0);
  var parts='شحن '+f2(fr)+(cod>0?' + رسوم تحصيل '+f2(cod):'')
    +(o.jt_charge_weight_kg?' · وزن J&T '+esc(String(o.jt_charge_weight_kg))+' كجم':'');
  var tag=o.jt_fee_final
    ? '<span style="color:var(--green);font-weight:800">'+(o.jt_fee_source==='settlement'?'من فاتورة J&T':'نهائي')+'</span>'
    : '<span style="color:var(--muted);font-style:italic">مبدئي — J&T لسه ماقفلتش الشحنة (مش داخل الماليات)</span>';
  var total=o.jt_fee_final && o.real_shipping_fee!=null ? '<b>'+f2(o.real_shipping_fee)+'</b> · ' : '';
  return '<div class="drow" id="jt-fee-row"><span class="dkey">تكلفة الشحن (J&T)</span><span class="dval ar">'
    +total+parts+' · '+tag+'</span></div>';
}

// (1 أكتوبر) الـCOD اللي J&T بتحصّله فعلاً (getOrders itemsValue — من trace_sync).
// بيظهر بس لو مختلف عن الإجمالي: 3 من 223 أوردر كانوا مختلفين (الإجمالي اتعدّل بعد الشحن ·
// أو اتعدّل في بوابة J&T) — والمتحصّل في الماليات من الإجمالي، فالفرق ده لازم يبان.
export function jtCodRow(o){
  if(!o || o.jt_cod_amount===null || o.jt_cod_amount===undefined || o.jt_cod_amount==='') return '';
  var jt=Number(o.jt_cod_amount), tot=Number(o.total_cost||0);
  if(!isFinite(jt) || Math.abs(jt-tot)<0.005) return '';
  var f2=function(v){ return (Math.round(Number(v||0)*100)/100).toFixed(2)+' ج'; };
  return '<div class="drow" id="jt-cod-row"><span class="dkey">التحصيل عند J&T</span><span class="dval ar">'
    +'<b style="color:var(--red)">'+f2(jt)+'</b> · مختلف عن الإجمالي ('+f2(tot)+') بـ'+f2(jt-tot)
    +' — J&T بتحصّل المبلغ اللي معاها، والمتحصّل في الماليات محسوب من الإجمالي</span></div>';
}

export function renderDetail(){
  var o=sel;
  if(!o)return;
  $id('dtit').textContent='طلب #'+(o.order_uid||o.tracking_no||o.id.slice(0,8));
  function dr(k,v){return'<div class="drow"><span class="dkey">'+k+'</span>'+v+'</div>';}

  var calls=Array.isArray(o.call_attempts)?o.call_attempts:[];
  var callsHtml='';
  if(calls.length){
    callsHtml='<div class="calls-list">';
    calls.forEach(function(c,idx){
      callsHtml+='<div class="call-item">'
        +'<span class="call-time">'+esc(c.time||'—')+'</span>'
        +'<div class="call-meta">'
        +'<span class="call-res '+String(c.result||'no_answer').replace(/[^a-z0-9_-]/g,'')+'">'+esc(CR[c.result]||c.result||'—')+'</span>'
        +(c.note?'<span style="color:var(--txt)">— '+esc(c.note)+'</span>':'')
        +(c.by?'<span class="log-by">👤 '+esc(c.by)+'</span>':'')
        +'<button class="call-del" data-idx="'+idx+'">✕</button>'
        +'</div></div>';
    });
    callsHtml+='</div>';
  }else{
    callsHtml='<div class="calls-empty">لسه مفيش محاولات اتصال متسجّلة</div>';
  }

  var cxBanner='';
  if(o.cancel_requested_at && !o.cancel_resolved_at){
    cxBanner='<div class="cx-banner">'
      +'<div class="cx-banner-txt">'
      +'<b>\u26A0 العميل طلب إلغاء الأوردر</b><br>'
      +'<span>الأوردر ما اتغيّرش ولا اتلغت بوليصة. كلّم العميل وقرّر — ولما تخلص دوس "تم التعامل".</span><br>'
      +'<span class="cx-banner-date">وقت الطلب: '+esc(fmtD(o.cancel_requested_at))+'</span>'
      +'</div>'
      +'<button class="cx-resolve-btn" id="cx-resolve">\u2713 تم التعامل</button>'
      +'</div>';
  } else if(o.cancel_requested_at && o.cancel_resolved_at){
    cxBanner='<div class="cx-banner cx-done">'
      +'<div class="cx-banner-txt"><b>\u2713 طلب إلغاء — تم التعامل معاه</b><br>'
      +'<span class="cx-banner-date">طلب: '+esc(fmtD(o.cancel_requested_at))+' \u00B7 اتقفل: '+esc(fmtD(o.cancel_resolved_at))+'</span></div>'
      +'</div>';
  }

  var waUrl=buildWaUrl(o);
  var hasCustomerNote = o.customer_notes && o.customer_notes.trim();

  // Returning customer detection (من كويري بالتليفون — مش من الذاكرة)
  var custCount=detailHistory?detailHistory.count:1;
  var vipBanner='';
  if(custCount>1){
    var prevDelivered=detailHistory?detailHistory.delivered:0;
    var prevCancelled=detailHistory?detailHistory.cancelled:0;
    vipBanner='<div class="vip-banner">'
      +'<div class="vip-banner-icon">⭐</div>'
      +'<div class="vip-banner-text">'
      +'<div class="vip-banner-title">عميل متكرر — مش أول طلب</div>'
      +'<div class="vip-banner-sub">طلب من قبل '+(custCount-1)+' مرة'
      +(prevDelivered>0?' · <span style="color:var(--teal)">'+prevDelivered+' تم تسليمها</span>':'')
      +(prevCancelled>0?' · <span style="color:var(--red)">'+prevCancelled+' ألغاها</span>':'')
      +'</div>'
      +'</div>'
      +'<button class="vip-show-btn" id="vip-show">إظهار التفاصيل</button>'
      +'<div class="vip-banner-count">×'+custCount+'</div>'
      +'</div>';
  }

  $id('dcnt').innerHTML=
    // WhatsApp button at top
    // 🔴 القالب **بيستبدل** اللينك الشخصي مايتعرضش جنبه: وجود الاتنين معناه
    // الموظف هيدوس على اللي اتعوّد عليه ويرجع يبعت من موبايله — وده اللي
    // الميزة كلها اتعملت تمنعه.
    (waFollowupReady(o)
      ? '<button class="wa-btn" id="wa-follow-btn"><span class="wa-ico">📩</span> إرسال رسالة متابعة للعميل</button>'
        +(o.wa_followup_sent_at?'<div class="wa-sent-note">✓ اتبعتت متابعة: '+esc(fmtD(o.wa_followup_sent_at))+'</div>':'')
      : (waUrl?'<a class="wa-btn" id="wa-btn" href="'+esc(waUrl)+'" target="_blank" rel="noopener"><span class="wa-ico">📩</span> إرسال رسالة واتساب للعميل</a>':''))
    +cxBanner
    +vipBanner

    +'<div class="dsec" data-tone="blue"><div class="dstt"><span class="dstt-ico">\uD83D\uDC64</span>بيانات العميل</div>'
    +dr('الاسم',copyable(o.customer_name,'الاسم'))
    +dr('الموبايل الأساسي',fieldEditable(o.phone,'الموبايل','phone'))
    +dr('الموبايل الإضافي',copyable(o.alt_phone,'الموبايل'))
    +dr('المدينة','<span class="dval ar">'+esc(fmt(o.city))+'</span>')
    +dr('العنوان',fieldEditable(o.address,'العنوان','address'))
    +'</div>'

    // 📊 نسبة استلام العميل — شركة الشحن (orders/delivery-score.js)
    +deliveryScoreSection(o)

    +'<div class="dsec" data-tone="purple"><div class="dstt"><span class="dstt-ico">\uD83E\uDDFE</span>بيانات الطلب</div>'
    +dr('رقم الطلب','<span class="dval">'+esc(fmt(o.order_uid))+'</span>')
    +dr('رقم التتبع','<span class="dval">'+(o.tracking_no?esc(o.tracking_no):'<span style="color:var(--muted);font-style:italic">في انتظار شركة الشحن</span>')+'</span>')
    +(o.shipping_carrier==='jt'?dr('شركة الشحن','<span class="dval">J&T Express</span>')
      // (11 أكتوبر) رسالة «المندوب في الطريق» — بتتملى بعد الرسم (loadOfdNotice). 🔴 مكانها هنا مش آخر القسم: المخفي
      // بيفضل :last-child (display:none مابيغيّرش ده) فآخر سطر ظاهر كان بياخد شَرطة تحت (مراجعة 10 أكتوبر) — «كود الفرز» بعده دايماً
      +'<div class="drow" id="ofd-row" style="display:none"></div>'
      +dr('كود الفرز (J&T)','<span class="dval" style="font-family:\'JetBrains Mono\',monospace">'+(o.jt_sorting_code?esc(o.jt_sorting_code):'<span style="color:var(--muted);font-style:italic">J&T مرجّعتش كود</span>')+'</span>')
      +(o.ship_prov?dr('عنوان J&T','<span class="dval ar">'+esc([o.ship_prov,o.ship_city,o.ship_area].filter(Boolean).join(' — '))+(o.shipping_weight_kg?' · '+esc(String(o.shipping_weight_kg))+' كجم':'')+'</span>'):'')
      +(o.carrier_status_raw?dr('آخر حالة من J&T','<span class="dval">'+esc(o.carrier_status_raw)+(o.carrier_status_at?' <span style="color:var(--muted);font-size:.78rem">'+fmtDT(o.carrier_status_at)+'</span>':'')+'</span>'):'')
      +(isAdmin()?jtFeeRow(o)+jtCodRow(o):'')
      :'')
    +'</div>'

    // 🔁 ربط الاستبدال (الأوردر ده استبدال لـ… / اتعمله استبدال) — بيتملى بعد الرسم (loadExchangeLinks)
    +'<div class="ex-links" id="ex-links" style="display:none"></div>'
    +'<div class="dsec" data-tone="orange"><div class="dstt"><span class="dstt-ico">\uD83D\uDCE6</span>المنتجات</div>'
    +(function(){
       // خصائص المنتج كاملة من الويبهوك — سطر واحد بس: manufacturer_note
       // بيشمل var كبادئة، فعرض الاتنين كان هيكرر «أبيض» و«أبيض 4 أدوار»
       // (v91) id عشان saveProducts يخفيه لما السيرفر يشيل الخصائص — المنتج اللي بتوصفه اتبدّل (products-editor.js)
       var pr=orderProps(o);
       // «(من الموقع)»: ده اختيار العميل بنصّه — وقايمة «الخاصية» تحته هي اللي في المخزون (ممكن الاسمين يختلفوا: «4 أدوار مدور» = «4 دور»)
       return pr?'<div class="drow" id="prop-row"><span class="dkey">خصائص المنتج <span style="font-size:.7rem;color:var(--muted)">(من الموقع)</span></span>'+copyable(pr,'خصائص المنتج')+'</div>':'';
     })()
    +'<div class="prod-list" id="prod-list"></div>'
    +'<button class="prod-add-btn" id="prod-add">+ إضافة منتج آخر</button>'
    +'<div class="save-row" style="margin-top:10px"><button class="save-btn" id="save-prod">💾 حفظ المنتجات</button><button class="copy-prod-btn" id="copy-prod">📋 نسخ كل المنتجات</button><span class="save-status" id="prod-status"></span></div>'
    // 🔴 بعد بوليصة J&T المنتجات والإجمالي مقفولين على السيرفر (17532) — الموظف يعرف
    // قبل ما يعدّل، مش بعد ما يدوس حفظ ويترفض
    +(jtWaybillLocked(o)?'<div class="prod-lock" id="prod-lock">🔒 البوليصة اتعملت عند J&T — المنتجات والإجمالي مقفولين عشان السيستم يفضل مطابق للي المندوب هيحصّله. أي تعديل يتعمل عند J&T الأول.</div>'
      :exchangeLocked(o)?'<div class="prod-lock" id="prod-lock">🔒 '+esc(EX_LOCK_MSG)+'</div>':'')
    +'</div>'

    +'<div class="dsec" data-tone="sky"><div class="dstt"><span class="dstt-ico">\uD83E\uDDEE</span>تفاصيل إضافية</div>'
    +dr('المبلغ','<span class="dval" style="color:var(--txt);font-weight:600">'+(o.total_cost?num(o.total_cost)+' ج.م':'—')+'</span>')
    +(isAdmin()?dr('تكلفة البضاعة','<span class="dval" style="color:var(--ora);font-weight:800">'+money(orderInventoryCost(o))+'</span>'):'')
    +(isAdmin()?dr('مصدر التكلفة','<span class="dval ar">'+esc(orderInventoryCostSource(o))+'</span>'):'')
    // تكلفة المصنّع من اللاندنج — **معلومة للعرض بس** بقرار المالك (30 أغسطس):
    // مش داخلة في حساب الأرباح ولا في تكلفة البضاعة. التسمية بتقول ده صراحةً
    // عشان التاجر مايفتكرش إن الرقم ده هو اللي بيحرك الربح.
    +((isAdmin()&&Number(o.manufacturer_cost||0)>0)
      ?dr('تكلفة المصنّع <span style="font-size:.7rem;color:var(--muted)">(مش داخلة في الأرباح)</span>',
          '<span class="dval">'+money(o.manufacturer_cost)+'</span>')
      :'')
    +dr('الدفع','<span class="dval">'+esc(fmt(o.payment_stage))+'</span>')
    +dr('المنصة','<span class="dval">'+esc(fmt(o.platform))+'</span>')
    +dr('الحملة','<span class="dval" style="font-size:.76rem;direction:ltr">'+esc(fmt(o.campaign_name))+'</span>')
    +dr('تاريخ الإنشاء','<span class="dval">'+fmtDT(o.created_at)+'</span>')
    +'</div>'

    // CUSTOMER NOTES (from webhook) — highlighted yellow when present
    +'<div class="dsec" data-tone="orange"><div class="dstt"><span class="dstt-ico">📌</span>ملاحظات العميل (من الويب هوك)</div>'
    +'<div class="notes-box'+(hasCustomerNote?' has-content':' notes-empty')+'">'+(hasCustomerNote?esc(o.customer_notes):'مفيش ملاحظات من العميل')+'</div>'
    +'</div>'

    // INTERNAL NOTES (between employees) — editable
    +'<div class="dsec" data-tone="sky"><div class="dstt"><span class="dstt-ico">💬</span>ملاحظات داخلية بين الموظفين</div>'
    +'<textarea class="int-notes" id="int-notes" placeholder="اكتب أي ملاحظات للموظفين الآخرين عن هذا الطلب...">'+esc(o.internal_notes||'')+'</textarea>'
    +'<div class="save-row"><button class="save-btn" id="save-notes">💾 حفظ الملاحظات</button><span class="save-status" id="save-status"></span></div>'
    +'</div>'

    +'<div class="dsec" data-tone="green"><div class="dstt"><span class="dstt-ico">📞</span>محاولات الاتصال ('+calls.length+'/9)</div>'
    +callsHtml
    +'<div class="add-call">'
    +'<select id="ca-res">'
    +'<option value="no_answer">لم يرد</option>'
    +'<option value="busy">مشغول</option>'
    +'<option value="refused">رفض</option>'
    +'<option value="confirmed">أكد</option>'
    +'<option value="callback">يعاود الاتصال</option>'
    +'</select>'
    +'<input type="text" id="ca-note" placeholder="ملاحظة (اختياري)">'
    +'<button id="ca-add">+ إضافة (الآن)</button>'
    +'</div></div>'

    +(function(){
      var slog=parseStatusLog(o.status_log);
      if(!slog.length)return '';
      // Build a chronologically-ordered copy so we can derive each entry's real
      // previous status from the entry before it (the stored "from" is often
      // a system marker like "البوت", not the actual prior status).
      // نسخة عميقة للعناصر مش بس المصفوفة: slice() بينسخ المصفوفة والعناصر
      // بتفضل نفس الـobjects بتوع o.status_log — الشرح (_realFrom) كان بيتكتب
      // عليها، وأول تغيير حالة بعدها كان بيبعته للداتابيز جوه السجل
      var chrono = slog.map(function(e){ return Object.assign({}, e); }).sort(function(a,b){
        return new Date(a.at||0) - new Date(b.at||0);
      });
      // System "from" markers that should NOT be displayed as the previous status.
      var SYS_FROM = ['البوت','Bosta API','السيستم','🤖','BOSTA AUTO'];
      function isSysFrom(v){
        if(!v) return true;
        for(var i=0;i<SYS_FROM.length;i++){ if(String(v).indexOf(SYS_FROM[i])>=0) return true; }
        return false;
      }
      // Compute real "from" for each entry = previous entry's "to".
      chrono.forEach(function(e,idx){
        if(idx>0){
          e._realFrom = chrono[idx-1].to;   // continuous chain
        } else {
          // First entry: keep its stored from unless it's a system marker.
          e._realFrom = isSysFrom(e.from) ? 'pending' : e.from;
        }
      });
      var rows='<div class="log-list">';
      chrono.slice().reverse().forEach(function(e){
        // Determine icon based on who made the change
        var byLabel = e.by || '—';
        var byIcon;
        var byClean = byLabel.replace(/^[\u{1F300}-\u{1FFFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}️ ]+/u, '').trim();
        if(byLabel.indexOf('السكانر') >= 0 || byLabel.indexOf('scanner') >= 0 || byLabel.indexOf('📷') >= 0){
          byIcon = '📷';
          byLabel = byClean || 'السكانر';
        } else if(byLabel.indexOf('واتساب') >= 0 || byLabel.indexOf('whatsapp') >= 0 || byLabel.indexOf('💬') >= 0){
          byIcon = '💬';
          byLabel = byClean || 'واتساب';
        } else if(byLabel.indexOf('البوت') >= 0 || byLabel.indexOf('Bosta API') >= 0 || byLabel.indexOf('السيستم') >= 0 || byLabel.indexOf('🤖') >= 0){
          byIcon = '⚙️';
          byLabel = byClean || 'السيستم';
        } else if(byLabel === 'manual' || byLabel === 'bulk'){
          byIcon = '👤';
        } else {
          byIcon = '👤';
        }
        var fromStatus = e._realFrom;
        rows+='<div class="log-item">'
          +'<span class="badge '+statusClass(fromStatus)+'"><span class="bdot"></span>'+esc(statusLabel(fromStatus))+'</span>'
          +'<span class="log-arrow">←</span>'
          +'<span class="badge '+statusClass(e.to)+'"><span class="bdot"></span>'+esc(statusLabel(e.to))+'</span>'
          +(e.reason?'<span style="color:var(--red);font-size:.76rem">— '+esc(e.reason)+'</span>':'')
          +'<span class="log-by">'+byIcon+' '+esc(byLabel)+'</span>'
          +'<span class="log-time">'+fmtDT(e.at)+'</span>'
          +'</div>';
      });
      rows+='</div>';
      return '<div class="dsec" data-tone="purple"><div class="dstt"><span class="dstt-ico">📜</span>سجل تغييرات الحالة</div>'+rows+'</div>';
    })()
    +'<div class="dsec" data-tone="blue"><div class="dstt"><span class="dstt-ico">\uD83D\uDD01</span>تغيير الحالة</div>'
    +'<div style="margin-bottom:10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="badge '+statusClass(o.status||'pending')+'" style="font-size:.88rem;padding:5px 12px"><span class="bdot"></span>'+statusLabel(o.status||'pending')+'</span>'
    +(o.status_changed_at?'<span style="color:var(--muted);font-size:.78rem">آخر تغيير: '+fmtDT(o.status_changed_at)+'</span>':'')
    +'</div>'
    +(o.status==='cancelled'&&o.cancel_reason?'<div style="background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);border-radius:8px;padding:8px 12px;margin-bottom:10px;color:#fecaca;font-size:.85rem"><b>سبب الإلغاء:</b> '+esc(o.cancel_reason)+'</div>':'')
    +'<select class="fsel" id="dsel" style="width:100%">'
    +STATUS_OPTIONS.map(function(s){return'<option value="'+s+'"'+(s===o.status?' selected':'')+'>'+statusLabel(s)+'</option>';}).join('')
    +'</select></div>'

    // منطقة الشحن: شارة التحذير + زرار «🚚 شحن J&T» (لتاجر J&T بس)
    +'<div class="ship-area" id="ship-area">'+shipControlsHtml(o)+'</div>'
    // 3 main action buttons: تأكيد - شحن يدوي - إلغاء
    // «اتشحن يدوي» بيسجّل رقم التتبع كمان — والأوردر اللي له بوليصة مابيشوفهوش
    // «📞 اتصلت ومردش» (v90) — محاولة «لم يرد» بضغطة واحدة، قبل الشحن بس (pending/confirmed).
    // هي اللي تقرير الإلغاء بيعدّها قبل ما يعلّم إلغاء «مش بيرد» إنه «مبكر» — فلازم تبقى أسهل من إنه مايسجّلش.
    +((o.status==='pending'||o.status==='confirmed')?'<button class="abtn na-btn" id="da-na">📞 اتصلت ومردش'
        +(calls.length?'<span class="na-cnt">متسجّل '+num(calls.length)+'</span>':'')+'</button>':'')
    +'<div class="dacts">'
    // 🔴 أوردر أصلاً مؤكد = الزرار مايعملش حاجة **غير** إنه يكتب سطر
    // «مؤكدة ← مؤكدة» في سجل الحالة (مفيش حارس نفس-الحالة في
    // `set_order_status`). ده كان نادر لما التأكيد كان دايماً بإيد
    // الموظف؛ وبعد ما الأوردر اليدوي بقى بينزل **مؤكد** (19 سبتمبر)
    // بقى الموظف يفتح الأوردر ويدوس تأكيد بالعادة فيلوّث التايم لاين
    // اللي المالك بيقرا منه. زرار مالوش أثر مفيد = مايتعرضش (درس 16).
    // الرجوع لـ«مؤكد» من حالة تانية لسه شغّال — الشرط على `confirmed` بس.
    +(o.status==='confirmed'?'':'<button class="abtn ok" id="da-ok">✓ تأكيد</button>')
    +((o.tracking_no||'').trim()?'':'<button class="abtn bs" id="da-bs">📦 اتشحن يدوي</button>')
    +'<button class="abtn cn" id="da-cn">✕ إلغاء</button>'
    +'</div>'
    +'<button class="abtn" id="da-up" style="width:100%;margin-top:8px;background:var(--sur);color:var(--txt)">تحديث الحالة المختارة ↑</button>'
    // (v97) بيفتح نفس فورم «طلب جديد» في تاب الاستبدال والاسترجاع والأوردر مكتوب — استبدال أو استرجاع
    // 🔁 طلب استبدال (3 أكتوبر) — بعد ما الأوردر يتشحن بس (نفس شرط create_staff_order)
    +(ofExchangeAllowed(o)?'<button class="abtn ex-btn" id="da-ex" style="width:100%;margin-top:8px">🔁 استبدال أو استرجاع للأوردر ده</button>':'');

  if($id('da-ok'))$id('da-ok').addEventListener('click',function(){doUpdate('confirmed');});
  if($id('da-bs'))$id('da-bs').addEventListener('click',function(){manualShipFlow();});
  if($id('da-ex'))$id('da-ex').addEventListener('click',function(){ if(sel) openNewRequest({ uid: sel.order_uid }); });
  loadExchangeLinks(o);
  loadOfdNotice(o);
  wireShipControls();
  if($id('wa-follow-btn'))$id('wa-follow-btn').addEventListener('click',function(){waFollowupFlow();});
  // سبب الإلغاء (v90): قايمة أسباب ثابتة بضغطة — `sel` بيتبعت لسطر التنبيه بس (محاولات الاتصال المتسجّلة)
  $id('da-cn').addEventListener('click',function(){askCancelReason(function(reason){doUpdate('cancelled',reason);},sel);});
  $id('da-up').addEventListener('click',function(){
    var v=$id('dsel').value;
    if(v==='cancelled'){askCancelReason(function(reason){doUpdate('cancelled',reason);},sel);}
    else doUpdate(v);
  });
  if($id('da-na'))$id('da-na').addEventListener('click',quickNoAnswer);
  $id('ca-add').addEventListener('click',addCallAttempt);
  $id('save-notes').addEventListener('click',saveInternalNotes);
  // Auto-save internal notes 1.2s after stop typing
  $id('int-notes').addEventListener('input',function(){
    clearTimeout(intNotesTimer);
    $id('save-status').textContent='يتم الحفظ تلقائياً...';
    $id('save-status').className='save-status';
    intNotesTimer=setTimeout(saveInternalNotes,1200);
  });
  $id('dcnt').querySelectorAll('.call-del').forEach(function(b){
    b.addEventListener('click',function(){deleteCallAttempt(parseInt(b.getAttribute('data-idx')));});
  });

  // Render and wire up products editor — load stock first if needed.
  // CRITICAL: must select wholesale_price too. If we don't, and the user
  // then opens Finance, loadStockProductsForCosts will skip its own load
  // (because stockProducts.length > 0) and every COGS lookup returns 0
  // because wholesale_price is undefined on these rows.
  if(!stockProducts || !stockProducts.length){
    sb.from('v_stock_products').select('id,name,current_qty,unit_price,wholesale_price,parent_id,variant_label').eq('tenant_id',currentTenantId).eq('active',true).order('current_qty',{ascending:false}).then(function(r){
      if(!r.error && r.data) stockSetProducts(r.data);
      // فتح أوردر تاني أثناء التحميل: رد A كان بيرسم منتجاته جوّه مودال B،
      // والحفظ بعدها كان بيكتب منتجات A على B
      if(sel && sel.id===o.id) renderProductsEditor(o.product_name||'');
    });
  } else {
    renderProductsEditor(o.product_name||'');
  }
  $id('prod-add').addEventListener('click', addEmptyProductRow);
  $id('save-prod').addEventListener('click',saveProducts);

  // Attach copy handlers for name/phone/address
  attachCopyHandlers();
  // تعديل الموبايل/العنوان + نسخ كل المنتجات بفورمات الأوردر
  attachFieldEditors();
  var _cpb=$id('copy-prod');
  if(_cpb){ _cpb.addEventListener('click',function(){
    // خصائص المنتج كاملة زي العرض بالظبط — `sel['var']` كان أول prop بس
    // فالمنسوخ كان بيتقطع («4 أدوار» بدل «4 أدوار مدور»). مصدر واحد للاتنين.
    var v=orderProps(sel);
    var items=parseProductItems(sel.product_name||'');
    var txt=items.map(function(it){
      var line=it.name+' (عدد '+(it.qty||1)+')';
      return v?line+' - '+v:line;
    }).join(v?' | ':' - ');
    copyTextToClipboard(txt,'المنتجات');
  }); }

  // Wire up VIP show-history button if present
  var vipBtn=$id('vip-show');
  if(vipBtn){
    vipBtn.addEventListener('click',function(){
      var phone=normalizePhone(o.phone);
      if(!phone){toast('مفيش رقم موبايل','er');return;}
      // Close detail and filter table by this phone
      $id('ovl').classList.remove('open');ordersSetSelected(null);detailAbort();
      $id('qinp').value=phone;
      // Clear other filters to ensure all orders show
      $id('fst').value='';$id('fpl').value='';$id('fpy').value='';
      if(window.__syncFilterUI)window.__syncFilterUI();
      doFilter();
      window.scrollTo({top:0,behavior:'smooth'});
      toast('تم عرض كل طلبات العميل ⭐','ok');
    });
  }

  $id('ovl').classList.add('open');
}
