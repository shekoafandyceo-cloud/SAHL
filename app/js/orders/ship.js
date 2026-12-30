// شحن الأوردر من نافذة التفاصيل — مسارين:
//
//   «🚚 شحن J&T» — لتاجر shipping_provider = 'jt': نافذة العنوان بأسماء J&T والوزن ثم
//     Edge Function `jt-ship` بتعمل البوليصة وبترجّع رقمها وكود الفرز (الحالة بتتكتب على
//     السيرفر بعد رد J&T بس).
//
//   «📦 اتشحن يدوي» — للتاجر اللي بيعمل البوليصة بنفسه في موقع شركة الشحن: RPC ذري
//     بيسجّل الحالة + رقم التتبع (اختياري) بنفس شكل سجل set_order_status.
//
// ⚠️ مسار بوسطة الأوتوماتيك (`order-ship` → ويبهوك n8n → poll على tracking_no) اتشال في v80
// بقرار المالك — بوسطة اتلغت 16 سبتمبر و`Switch1` في n8n مفصول من 20 سبتمبر.
//
// الأوردر اللي له tracking_no مابيشوفش ولا زرار — بوليصة واحدة بس.

import { currentTenant, currentTenantId, currentUser } from '../auth/auth.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../core/config.js';
import { $id, esc } from '../core/dom.js';
import { CANCELLED_STATUSES, DELIVERED_STATUSES, RETURNED_STATUSES, statusIn, statusLabel } from '../core/constants.js';
import { showModal } from '../core/modal.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { loadBostaInventoryCard, loadMergeCandidates, loadOrdersCards } from './cards.js';
import { detailAbort, renderDetail } from './detail.js';
import { all, fil, ordersSetSelected, sel } from './state.js';
import { renderTable } from './table.js';
import { doFilter, rtExpectEnd, rtExpectLocal, rtNoteLightRefresh, rtNoteLocalCommit } from './orders.js';
import { printJtAwb } from './jt-awb.js';
import { printExchangeAwb } from './exchange-awb.js';
import { productsEditorDirty } from './products-editor.js';
import { cleanShipNote, composeRemark, NOTE_PREFIX, REMARK_MAX } from './jt-remark.js';
import { num } from '../core/format.js';

// سبب فشل محاولة J&T (جلسة محلية): بيظهر في تلميح العلامة الصفرا وفي شارة
// النافذة. عبر الأجهزة/الريفريش السبب بيتقرا من `jt_ship_error` على الأوردر.
var shipFail = {};

// J&T = شركة الشحن (tenants.shipping_provider) — أسرارها في الـVault (jt_secrets_v1)،
// فمفيش مفتاح على صف التاجر. الزرار بيبان بالمزوّد نفسه.
export function isJt(){
  return !!(currentTenant && currentTenant.shipping_provider === 'jt');
}

function shippable(o){
  return o && !((o.tracking_no || '').trim()) &&
    (o.status === 'pending' || o.status === 'confirmed');
}

// علامة جوه إطار شارة الحالة في الجدول: محاولة J&T اترفضت في الجلسة دي = تحذير
// والسبب في التلميح (الموظف بيكمّل شغله والجدول هو اللي بيحكي).
export function shipIndicatorHtml(o){
  if(!o || (o.tracking_no || '').trim()) return '';
  var reason = shipFail[o.id];
  if(reason) return '<span class="ship-ind warn" title="' + esc(reason) + '"></span>';
  return '';
}

// تحديث جراحي لعلامة صف واحد — من غير أي إعادة رسم للجدول.
// (المالك شاف الرسم الكامل بعد الضغطة كـ«ريفريش» ورفضه — الرسم الكامل
// بقى محجوز لتغيير الحالة الفعلي بس.)
function updateRowIndicator(orderId){
  var tr = document.querySelector('#tbody tr[data-id="' + orderId + '"]');
  var row = findRow(orderId);
  if(!tr || !row) return;
  var badge = tr.querySelector('.badge');
  if(!badge) return;
  var old = badge.querySelector('.ship-ind');
  if(old) old.remove();
  var html = shipIndicatorHtml(row);
  if(html) badge.insertAdjacentHTML('beforeend', html);
}

// ── الجزء اللي بيترسم جوّه نافذة التفاصيل ───────────────────────────
export function shipControlsHtml(o){
  if(!o) return '';
  var h = '';
  var noTrk = !((o.tracking_no || '').trim());
  var reason = (noTrk && shipFail[o.id]) || null;
  if(reason){
    h += '<div class="ship-chip warn" id="ship-chip">⚠️ ' + esc(reason) + '</div>';
  }else if(isJt() && noTrk && (o.jt_ship_error || '').trim()){
    h += '<div class="ship-chip warn" id="ship-chip">⚠️ آخر محاولة J&T: ' + esc(o.jt_ship_error) + '</div>';
  }
  if(shippable(o) && isJt()){
    h += '<button class="ship-auto-btn" id="ship-auto">🚚 شحن J&T — إنشاء بوليصة</button>';
  }
  return h;
}

export function wireShipControls(){
  var b = $id('ship-auto');
  if(b) b.addEventListener('click', function(){ jtShipStart(); });
}

// ── المسار اليدوي — من زرار «📦 اتشحن يدوي» (da-bs) ─────────────────
export function manualShipFlow(){
  var ord = sel;
  if(!ord) return;
  if(blockIfProductsDirty()) return;
  if((ord.tracking_no || '').trim()){
    toast('الأوردر له بوليصة بالفعل (' + ord.tracking_no + ')','er');
    return;
  }
  showModal({
    icon: '📦',
    title: 'الأوردر اتشحن يدوي؟',
    sub: 'هيتعلّم «شحن» من غير ما نبعت حاجة لشركة الشحن.\nلو معاك رقم البوليصة (التتبع) حطه هنا — بيفعّل التتبع والجرد. ولو مفيش سيبه فاضي.',
    input: true,
    inputOptional: true,   // «اختياري» في الـplaceholder لازم يبقى حقيقي
    placeholder: 'رقم التتبع (اختياري)',
    okLabel: 'تعليم كأنه اتشحن',
    okColor: 'linear-gradient(135deg,#2563eb,#1d4ed8)',
    onOk: function(val){
      var trk = String(val || '').trim();
      rtExpectLocal(ord.id);
      sb.rpc('mark_shipped_manual', {
        p_order_id: ord.id,
        p_tracking: trk || null,
        p_by: currentUser ? currentUser.name : 'يدوي'
      }).then(function(r){
        if(r.error){
          rtExpectEnd(ord.id, false);
          var m = r.error.message || '';
          if(m.indexOf('already_has_tracking') >= 0) toast('الأوردر له بوليصة بالفعل — حدّث الصفحة','er');
          else if(m.indexOf('bad_status') >= 0) toast('الأوردر في حالة نهائية — لو محتاج ترجّعه غيّر الحالة من القايمة الأول','er');
          else toast('خطأ: ' + m,'er');
          return;
        }
        // «الموظف يدوس ويمشي» (بلاغ المالك 15 أغسطس): النافذة بتتقفل مع
        // التأكيد. القفل لازم يسبق applyShipped: لو sel لسه شايل الأوردر،
        // applyShipped هترندر التفاصيل تاني والنافذة تفضل مفتوحة
        if(sel && sel.id === ord.id){
          $id('ovl').classList.remove('open');
          ordersSetSelected(null);
          detailAbort();
        }
        rtExpectEnd(ord.id, true);
        applyShipped(ord.id, 'bosta_assigned', trk || null);
        toast('اتعلّم «شحن»' + (trk ? ' ورقم التتبع اتسجل ✓' : ' ✓'),'ok');
      });
    }
  });
}

// 🔴 تعديل منتجات مش محفوظ = الشحن ممنوع (بلاغ 17532 — 3 أكتوبر). الشحنة بتتعمل من
// **المحفوظ في الداتابيز** (jt-ship بتقرا total_cost وproduct_name من صف الأوردر)، فالموظف
// اللي شال منتج وداس شحن قبل الحفظ بعت لـJ&T المنتجين والمبلغ القديم — والحفظة اللي بعدها
// خلّت السيستم يقول رقم والمندوب يحصّل رقم تاني. بعد البوليصة السيرفر بيقفل التعديل كمان.
export var SHIP_DIRTY_MSG = 'فيه تعديل في المنتجات لسه ماتحفظش — اضغط «💾 حفظ المنتجات» الأول (أو رجّعه زي ما كان) وبعدين اشحن. الشحنة بتتعمل باللي محفوظ بس.';
function blockIfProductsDirty(){
  if(!productsEditorDirty()) return false;
  toast(SHIP_DIRTY_MSG, 'er');
  var st = $id('prod-status');
  if(st){ st.textContent = '⚠️ احفظ المنتجات الأول — الشحن مستني الحفظ'; st.className = 'save-status'; }
  return true;
}

// ── مسار J&T — بوليصة حقيقية بفلوس ───────────────────────────────────
// (v92) قبل البوليصة: سطر منتجه ليه خصائص (ألوان/مقاسات) في المخزون والأوردر مش محدد أنهي واحد = السكانر هيخصمه من
// «غير موزع» ورصيد الألوان يبوظ (46 من 49 سطر «غير موزع» في 30 يوم كانوا أوردرات متعدّلة). السؤال للسيرفر
// (`order_variant_gaps` = حل السكانر نفسه بالحرف). 🔴 تنبيه مش قفل: لون مش متسجّل في المخزون مايوقفش الشحن («اشحن كده»).
// 🔴 أي عطل في السؤال (سيرفر قديم · نت · 4 ثواني) = الشحن بيكمّل عادي — الحارس مايبقاش هو اللي موقّف الشغل.
var gapBusy = false;
function variantGaps(ord){
  return new Promise(function(resolve){
    var done = false;
    var fin = function(v){ if(done) return; done = true; clearTimeout(t); resolve(v); };
    var t = setTimeout(function(){ fin([]); }, 4000);
    try{
      Promise.resolve(sb.rpc('order_variant_gaps', { p_order_id: ord.id })).then(function(r){
        var d = r && !r.error && r.data;
        fin(d && d.ok && Array.isArray(d.gaps) ? d.gaps : []);
      }, function(){ fin([]); });
    }catch(e){ fin([]); }
  });
}
function focusVariantPick(gaps){
  var all = Array.prototype.slice.call(document.querySelectorAll('#dcnt .prod-var'));
  var shown = function(x){ return x && x.style.display !== 'none'; };
  var g0 = gaps[0] || {};
  var vs = all[(g0.line_no || 1) - 1];
  if(!shown(vs)) vs = all.filter(shown)[0] || null;
  var put = '';
  if(vs){
    // السيرفر عرف الخاصية من سعر القطعة (mismatch/price): بنحطّها في القايمة كأن الموظف اختارها — لسه لازم يراجع ويدوس حفظ
    var want = g0.by_price ? String(g0.name || '') + ' — ' + String(g0.by_price) : '';
    if(want && Array.prototype.some.call(vs.options, function(o){ return o.value === want; })){
      vs.value = want;
      vs.dispatchEvent(new Event('change', { bubbles: true }));
      put = String(g0.by_price);
    }
    vs.classList.add('need');
    try{ vs.scrollIntoView({ block: 'center', behavior: 'instant' }); vs.focus(); }catch(e){ /* مفيش فوكس */ }
  }
  var st = $id('prod-status');
  if(st){
    st.textContent = put ? '🎨 اتحطّت «' + put + '» من سعر القطعة — راجعها ودوس «💾 حفظ المنتجات»، وبعدين اشحن'
                         : '🎨 اختار «الخاصية» جنب المنتج واحفظ — وبعدين اشحن';
    st.className = 'save-status';
  }
}
function jtShipStart(){
  var ord = sel;
  if(!ord || !shippable(ord) || !isJt()) return;
  if(blockIfProductsDirty()) return;
  if(gapBusy) return;
  gapBusy = true;
  variantGaps(ord).then(function(gaps){
    gapBusy = false;
    var cur = sel;
    if(!cur || cur.id !== ord.id || !shippable(cur)) return;      // النافذة اتقفلت أو اتبدّلت واحنا بنسأل
    if(blockIfProductsDirty()) return;
    if(!gaps.length){ jtShipFlow(cur); return; }
    // kind (السيرفر — نفس حل السكانر): unallocated/من غير = مش معروف · mismatch = المكتوب خاصية والسعر سعر خاصية تانية · price = من السعر بس
    var names = [], unknown = false;
    gaps.forEach(function(g){
      var n = String((g && g.name) || '').trim(), by = String((g && g.by_price) || '').trim(), pr = String((g && g.props) || '').trim();
      if(!n) return;
      if(g.kind === 'mismatch' && by) n += ' — مكتوب «' + pr + '» والسعر سعر «' + by + '»';
      else if(g.kind === 'price' && by) n += ' — السعر سعر «' + by + '» ومش مكتوبة في الأوردر';
      else unknown = true;
      if(names.indexOf(n) < 0) names.push(n);
    });
    showModal({ icon: '🎨', title: unknown ? 'لون / مقاس المنتج مش متحدد' : 'لون / مقاس المنتج محتاج تأكيد',
      sub: (unknown ? 'المنتج ده ليه ألوان/مقاسات في المخزون والأوردر مش محدد أنهي واحد:' : 'الخاصية المكتوبة في الأوردر مش ماشية مع سعر القطعة:')
        + '\n• ' + names.join('\n• ')
        + '\n\nاختار «الخاصية» جنب المنتج واحفظ، وبعدين اشحن — عشان يتخصم من اللون الصح ويتطبع في البوليصة.'
        + '\nمفيش خاصية مناسبة في القايمة؟ دوس «اشحن كده» وبلّغ الأدمن يضيفها.',
      okLabel: '✏️ هختار الخاصية', cancelLabel: 'اشحن كده',
      onOk: function(){ focusVariantPick(gaps); },
      onCancel: function(){ var c = sel; if(c && c.id === ord.id && shippable(c) && !blockIfProductsDirty()) jtShipFlow(c); } });
  });
}

function findRow(id){
  for(var i=0;i<fil.length;i++) if(fil[i].id===id) return fil[i];
  for(var j=0;j<all.length;j++) if(all[j].id===id) return all[j];
  return null;
}

// نجاح (يدوي أو J&T): تحديث الذاكرة المحلية + الجدول + النافذة
function applyShipped(orderId, status, tracking){
  delete shipFail[orderId];
  var cp = {}; if(status) cp.status = status; if(tracking) cp.tracking_no = tracking;
  rtNoteLocalCommit(orderId, cp);
  var row = findRow(orderId);
  if(row){
    row.status = status || row.status;
    if(tracking) row.tracking_no = tracking;
    row.status_changed_at = new Date().toISOString();
  }
  if(sel && sel.id === orderId){
    sel.status = status || sel.status;
    if(tracking) sel.tracking_no = tracking;
    renderDetail();
  }
  // الدمج كمان (v82): الصدى مابيعيدش التحديث (نسخة السيرفر اتحدّثت فوق · أو rtExpectLocal لو وصل قبل الرد) — والشحن بيشيل الأوردر من «جاهز للشحن»
  loadOrdersCards(); loadBostaInventoryCard(); loadMergeCandidates(); rtNoteLightRefresh(); doFilter();
}



// ── مسار J&T — نافذة الشحن (المحافظة/المدينة/المنطقة بأسماء J&T + الوزن) ──
// 🔴 J&T بترفض أي اسم محافظة/مدينة مش من نطاقها (145003060–61)، فالاتنين اختيار من قايمة
// jt_pca (القايمة الرسمية من J&T IT — 267 مدينة) مش كتابة حرة. المدينة اللي جت من اللاندنج
// بتتحط كاقتراح بس — ⚠️ وهي فعلياً **اسم محافظة** (765 أوردر «القاهره» في 30 يوم)، وعشان كده
// التطبيع بيطابق على المحافظات الأول ثم المدن، وJ&T مسجّلة اسم كل محافظة كمدينة جوّاها كمان.
// 🔴 المنطقة (area) **نص حر مطلوب** — قرار المالك 21 سبتمبر من قالب الرفع في البوابة: «الخانة
// التالتة مطلوبة بس ملهاش اسطمبة أصلاً». صف area='' في jt_pca = المدينة متسجّلة والمنطقة حرة؛
// والاقتراحات في الـdatalist جاية من app/data/jt-areas.json (6,464 منطقة من ملف J&T IT).
// 🔴 الاقتراحات **مش قيد** — والدليل مقيس: 4 من أول 5 شحنات إنتاج حقيقية اتعملت بمناطق
// مش في الملف ده (ميامي · المنزه ثاني · التجمع الخامس · المحمودية) وJ&T قبلت الخمسة،
// و«شمال سيناء» جه من J&T بلا أي منطقة خالص. فشل تحميل الملف = الاقتراحات بس اللي بتضيع.
// ⚠️ المناطق في ملف ساكن مش في jt_pca عمداً: هي عرض بحت (الحارس في jt-ship بيتحقق من
// prov+city بس)، و6.4k صف في الجدول كانوا هيبقوا 7 نداءات PostgREST كل جلسة بلا فايدة.
// الإنشاء نفسه في Edge Function jt-ship (تسجيل البوليصة وكود الفرز بعد رد J&T).
var jtPca = null, jtPcaLoading = null, jtAreas = null, jtAreasLoading = null;
export function jtNorm(s){
  return String(s || '').replace(/[ً-ْـ‎‏؜]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^ال/, '').replace(/\s+/g, ' ').trim().toLowerCase();
}
export async function jtLoadPca(){
  if(jtPca) return jtPca;
  if(jtPcaLoading) return jtPcaLoading;
  jtPcaLoading = (async function(){
    // صفوف المدن بس (area='') — دي فهرس المحافظة/المدينة اللي الحارس بيتحقق منه.
    var rows = [], from = 0, page = 1000;
    for(var i = 0; i < 30; i++){
      var r = await sb.from('jt_pca').select('prov,city,area').eq('area', '').order('id').range(from, from + page - 1);
      if(r.error) throw new Error(r.error.message);
      var d = r.data || [];
      rows = rows.concat(d);
      if(d.length < page) break;
      from += page;
    }
    jtPca = rows;
    return rows;
  })();
  try{ return await jtPcaLoading; } finally { jtPcaLoading = null; }
}
// اقتراحات المناطق: { محافظة: { مدينة: [مناطق] } } — ملف ساكن جنب اللوحة.
// المسار من import.meta.url عشان يشتغل على الجذر وعلى أي مجلد فرعي (المعاينة) زي router.js.
// 🔴 الفشل **مايوقفش الشحن**: مفيش اقتراحات والكتابة الحرة زي ما هي.
export async function jtLoadAreas(){
  if(jtAreas) return jtAreas;
  if(jtAreasLoading) return jtAreasLoading;
  jtAreasLoading = (async function(){
    try{
      var res = await fetch(new URL('../../data/jt-areas.json', import.meta.url).href, { cache: 'force-cache' });
      jtAreas = res.ok ? await res.json() : {};
    }catch(e){ jtAreas = {}; }
    return jtAreas;
  })();
  try{ return await jtAreasLoading; } finally { jtAreasLoading = null; }
}
export function jtUniq(list){ var seen = {}, out = []; list.forEach(function(x){ if(x && !seen[x]){ seen[x] = 1; out.push(x); } }); return out; }
export function jtOpts(sel, values, chosen, placeholder){
  sel.innerHTML = '<option value="">' + esc(placeholder) + '</option>' + values.map(function(v){ return '<option value="' + esc(v) + '"' + (v === chosen ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
}
function jtModalEl(){
  var bd = $id('jt-modal');
  if(bd) return bd;
  bd = document.createElement('div');
  bd.id = 'jt-modal'; bd.className = 'jt-bd';
  bd.innerHTML = '<div class="jt-box" role="dialog" aria-modal="true">'
    + '<div class="jt-ttl">🚚 شحنة J&T — <span id="jt-uid"></span></div>'
    + '<div class="jt-sub" id="jt-sub"></div>'
    + '<div class="jt-cod" id="jt-cod"></div>'
    + '<div class="jt-grid">'
    + '<label>المحافظة<select class="fsel" id="jt-prov"></select></label>'
    + '<label>المدينة<select class="fsel" id="jt-city"></select></label>'
    + '<label>المنطقة (اكتبها)<input class="fsel" id="jt-area" type="text" maxlength="60" list="jt-area-list" placeholder="مثال: الحي السابع" autocomplete="off"><datalist id="jt-area-list"></datalist></label>'
    + '<label>الوزن (كجم)<input class="fsel" id="jt-weight" type="number" min="0.1" step="0.1" inputmode="decimal"></label>'
    + '</div>'
    // ملاحظة البوليصة (3 أكتوبر — قرار المالك): متعبّية من ملاحظة العميل والموظف يعدّلها أو يمسحها.
    // 🔴 الملاحظات الداخلية بين الموظفين عمرها ما بتيجي هنا (فيها تفاصيل دفع وكلام مش للعميل).
    + '<label class="jt-note-lbl">ملاحظة على البوليصة (اختياري — بتتطبع وبتتبعت لـJ&T)<textarea class="fsel" id="jt-note-in" rows="2" maxlength="300" placeholder="مثال: الاتصال قبل الوصول"></textarea></label>'
    // (v97) أوردر استبدال: J&T بتعمل بوليصتين (الجديد رايح + القديم راجع) والمندوب بياخد القديم وهو بيسلّم
    + '<div class="jt-ex" id="jt-ex" style="display:none"><label class="jt-ex-t"><input type="checkbox" id="jt-ex-on"> 🔁 المندوب ياخد القديم من العميل وهو بيسلّم الجديد</label>'
    + '<label class="jt-note-lbl" id="jt-ex-w">ياخد إيه بالظبط<input class="fsel" id="jt-take" type="text" maxlength="200"></label></div>'
    + '<div class="jt-note" id="jt-note"></div>'
    + '<div class="jt-err" id="jt-err"></div>'
    + '<div class="dacts"><button class="abtn ok" id="jt-go">إنشاء البوليصة عند J&T</button><button class="abtn" id="jt-cancel">إلغاء</button></div>'
    + '<div class="dacts" id="jt-done" style="display:none"><button class="abtn bs" id="jt-print">🖨️ اطبع البوليصة المعتمدة</button><button class="abtn" id="jt-close">إغلاق</button></div>'
    + '</div>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){ if(e.target === bd) jtClose(); });
  $id('jt-cancel').addEventListener('click', jtClose);
  $id('jt-close').addEventListener('click', jtClose);
  return bd;
}
function jtClose(){ var bd = $id('jt-modal'); if(bd) bd.classList.remove('open'); }

// اللي العميل بيرجّعه: فورم الاستبدال بيكتبه في ملاحظة العميل («— المنتج القديم: …»)
export function takeBackFromNote(n){ var m = String(n || '').match(/المنتج القديم:\s*([^\n]+)/); return m ? m[1].trim().slice(0, 200) : ''; }

async function jtShipFlow(ord){
  var bd = jtModalEl();
  bd.classList.add('open');
  $id('jt-uid').textContent = '#' + (ord.order_uid || '');
  $id('jt-sub').textContent = (ord.customer_name || '') + ' · ' + (ord.phone || '') + ' · ' + (ord.city || '') + '\n' + (ord.address || '');
  // اللي هيتبعت لـJ&T بالحرف (itemsValue + remark من نفس الصف) — الموظف بيأكد على المبلغ
  // اللي المندوب هيحصّله مش على «شحنة» وخلاص (17532)، وعلى نص الملاحظات اللي هيتطبع.
  var noteIn = $id('jt-note-in');
  // ship_note: NULL = الموظف لسه ماختارش (نعبّي من ملاحظة العميل) · '' = اختار «من غير ملاحظة» صراحةً
  // (jt-ship v7 بيحفظها '' مش NULL) — من غير الفرق ده المسح كان بيرجع بعد أي محاولة فاشلة.
  noteIn.value = ord.ship_note != null ? String(ord.ship_note) : (ord.customer_notes || '');
  noteIn.oninput = function(){ jtPaintPreview(ord); };
  $id('jt-ex').style.display = ord.exchange_of ? '' : 'none';
  if(ord.exchange_of){
    $id('jt-ex-on').checked = true; $id('jt-ex-w').style.display = '';
    $id('jt-ex-on').onchange = function(){ $id('jt-ex-w').style.display = this.checked ? '' : 'none'; };
    var tk0 = takeBackFromNote(ord.customer_notes); $id('jt-take').value = tk0;
    if(!tk0) sb.from('orders').select('product_name').eq('id', ord.exchange_of).eq('tenant_id', currentTenantId).maybeSingle().then(function(r){
      if(r && r.data && sel && sel.id === ord.id && !$id('jt-take').value) $id('jt-take').value = String(r.data.product_name || '').slice(0, 200);
    });
  }
  jtPaintPreview(ord);
  $id('jt-err').textContent = '';
  $id('jt-note').textContent = 'اختار المحافظة والمدينة بأسماء J&T (اسم غلط = J&T ترفض الشحنة) — الاقتراح جاي من مدينة اللاندنج. المنطقة اكتبها زي ما هي في العنوان (نص حر، مطلوبة).';
  $id('jt-done').style.display = 'none';
  $id('jt-go').style.display = ''; $id('jt-cancel').style.display = '';
  $id('jt-go').disabled = true; $id('jt-go').textContent = '⏳ بنحمّل نطاق J&T...';
  var provSel = $id('jt-prov'), citySel = $id('jt-city'), areaIn = $id('jt-area'), areaList = $id('jt-area-list'), wIn = $id('jt-weight');
  wIn.value = ord.shipping_weight_kg > 0 ? ord.shipping_weight_kg : 1;
  areaIn.value = ord.ship_area || '';
  // الاقتراحات بتتحمّل بالتوازي ومابتوقفش فتح النافذة — لما توصل بنعيد ملّ الـdatalist.
  jtLoadAreas().then(function(){ try{ fillAreas(); }catch(e){} });
  var pca;
  try{ pca = await jtLoadPca(); }catch(e){ $id('jt-err').textContent = 'مقدرناش نحمّل نطاق J&T: ' + (e.message || e); $id('jt-go').textContent = 'إنشاء البوليصة عند J&T'; return; }
  if(!pca.length){ $id('jt-err').textContent = 'نطاق J&T (jt_pca) فاضي — لازم يتعمل pca_sync الأول.'; $id('jt-go').textContent = 'إنشاء البوليصة عند J&T'; return; }
  var provs = jtUniq(pca.map(function(x){ return x.prov; }));
  // اقتراح: المحفوظ على الأوردر → مطابقة المدينة على المحافظات ثم المدن
  var k = jtNorm(ord.city);
  var guessProv = ord.ship_prov || provs.filter(function(p){ return jtNorm(p) === k; })[0] || '';
  var guessCity = ord.ship_city || '';
  if(!guessProv && k){
    var hit = pca.filter(function(x){ return jtNorm(x.city) === k; })[0];
    if(hit){ guessProv = hit.prov; guessCity = hit.city; }
  }
  function fillCities(){
    var cities = jtUniq(pca.filter(function(x){ return x.prov === provSel.value; }).map(function(x){ return x.city; }));
    jtOpts(citySel, cities, guessCity, 'اختار المدينة');
    if(cities.length === 1){ citySel.value = cities[0]; }
    fillAreas();
  }
  function fillAreas(){
    // اقتراحات بس (datalist) — الكتابة الحرة هي الأصل، والقايمة ممكن تبقى فاضية تماماً
    // (شمال سيناء مثلاً مالهاش ولا منطقة عند J&T) وده **مش عطل**.
    var byProv = (jtAreas && jtAreas[provSel.value]) || null;
    var areas = jtUniq((byProv && byProv[citySel.value]) || []);
    areaList.innerHTML = areas.map(function(a){ return '<option value="' + esc(a) + '"></option>'; }).join('');
  }
  jtOpts(provSel, provs, guessProv, 'اختار المحافظة');
  fillCities();
  provSel.onchange = function(){ guessCity = ''; fillCities(); };
  citySel.onchange = fillAreas;
  $id('jt-go').disabled = false; $id('jt-go').textContent = 'إنشاء البوليصة عند J&T';
  $id('jt-go').onclick = function(){ jtSubmit(ord); };
}

// المعاينة = composeRemark نفسها اللي jt-ship بتستخدمها (jt-remark.js متولّدة من _shared/jt-remark.ts)
function jtPaintPreview(ord){
  var note = $id('jt-note-in') ? $id('jt-note-in').value : '';
  var remark = composeRemark(ord.product_name, ord.manufacturer_note || ord['var'], note);
  var clean = cleanShipNote(note);
  var cut = !!clean && remark.indexOf(NOTE_PREFIX + clean) < 0;
  $id('jt-cod').textContent = 'مبلغ التحصيل اللي هيتبعت لـJ&T: ' + num(Number(ord.total_cost) || 0) + ' ج'
    + '\nملاحظات البوليصة (' + Array.from(remark).length + '/' + REMARK_MAX + '):\n' + remark
    + (cut ? '\n⚠️ الملاحظة اتقصّت عشان المنتجات طويلة — المنتجات ليها الأولوية' : '');
}

async function jtSubmit(ord){
  // النافذة بتغطي التفاصيل فمفيش تعديل من وراها — بس الحارس هنا كمان عشان أي مسار تاني يفتحها
  if(productsEditorDirty()){ $id('jt-err').textContent = SHIP_DIRTY_MSG; return; }
  var prov = $id('jt-prov').value, city = $id('jt-city').value, area = $id('jt-area').value.replace(/\s+/g, ' ').trim(), w = parseFloat($id('jt-weight').value);
  var err = $id('jt-err');
  if(!prov || !city){ err.textContent = 'اختار المحافظة والمدينة الأول'; return; }
  if(!area){ err.textContent = 'اكتب المنطقة — J&T بتطلبها (أي اسم من العنوان: الحي / المنطقة / الشارع الرئيسي)'; return; }
  if(!(w > 0)){ err.textContent = 'الوزن لازم يبقى أكبر من صفر'; return; }
  var exOn = !!ord.exchange_of && $id('jt-ex-on').checked, take = exOn ? $id('jt-take').value.replace(/\s+/g, ' ').trim() : '';
  if(exOn && take.length < 2){ err.textContent = 'اكتب المندوب هياخد إيه من العميل (المنتج القديم)'; $id('jt-take').focus(); return; }
  var btn = $id('jt-go');
  btn.disabled = true; btn.textContent = '⏳ بنبعت لـJ&T...'; err.textContent = '';
  var out = {};
  var noteVal = $id('jt-note-in') ? $id('jt-note-in').value : '';
  // اختيار الموظف للملاحظة بيفضل في الذاكرة سواء نجح أو فشل — فتح النافذة تاني من غير جلب
  // كان بيرجّع ملاحظة العميل اللي هو مسحها (السيرفر بيحفظها كمان، بس الريل-تايم مش مضمون)
  function keepNote(){
    var nv = cleanShipNote(noteVal);
    if(sel && sel.id === ord.id) sel.ship_note = nv;
    ord.ship_note = nv;
    var r0 = findRow(ord.id); if(r0) r0.ship_note = nv;
  }
  try{
    var sess = await sb.auth.getSession();
    var tk = sess && sess.data && sess.data.session ? sess.data.session.access_token : null;
    if(!tk) throw new Error('جلسة الدخول انتهت. سجّل دخول تاني.');
    rtExpectLocal(ord.id);
    var res = await fetch(SUPABASE_URL + '/functions/v1/jt-ship', {
      method: 'POST',
      headers: { 'Content-Type':'application/json', 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + tk },
      body: JSON.stringify({ order_id: ord.id, receiver: { prov: prov, city: city, area: area }, weight_kg: w, note: noteVal,
        exchange: ord.exchange_of ? exOn : undefined, take_back: ord.exchange_of ? take : undefined })
    });
    out = await res.json().catch(function(){ return {}; });
    if(!res.ok || !out.ok) throw new Error(out.message || 'حصلت مشكلة — حاول تاني');
  }catch(e){
    rtExpectEnd(ord.id, false);
    keepNote();
    btn.disabled = false; btn.textContent = 'إنشاء البوليصة عند J&T';
    err.textContent = String(e.message || e);
    var row0 = findRow(ord.id); if(row0) row0.jt_ship_error = String(e.message || e);
    shipFail[ord.id] = String(e.message || e); updateRowIndicator(ord.id);
    return;
  }
  // نجاح: الصف والجدول بيتحدّثوا من رد J&T (البوليصة + كود الفرز)
  keepNote();
  var row = findRow(ord.id);
  if(row){ row.shipping_carrier = 'jt'; row.jt_sorting_code = out.sorting_code || null; row.jt_ship_error = null; row.ship_prov = prov; row.ship_city = city; row.ship_area = area; row.shipping_weight_kg = w; }
  if(sel && sel.id === ord.id){ sel.shipping_carrier = 'jt'; sel.jt_sorting_code = out.sorting_code || null; sel.jt_ship_error = null; }
  rtExpectEnd(ord.id, true);
  applyShipped(ord.id, (out.record && out.record.status) || 'BOSTA AUTO', out.tracking_no);
  // 🔴 jt-ship v7: الشحنة اللي اتلقت من محاولة سابقة ممكن تكون بمبلغ/منتجات قديمة (الموظف عدّل بين
  // المحاولتين) — السيرفر سجّل اللي عند J&T، والموظف لازم يعرف دلوقتي مش من البانر بعدين
  var mm = out.mismatch || null;
  if(mm && mm.cod_jt != null){
    if(sel && sel.id === ord.id) sel.jt_cod_amount = mm.cod_jt;
    if(row) row.jt_cod_amount = mm.cod_jt;
  }
  var mmMsg = mm ? ('⚠️ الشحنة كانت متعملة عند J&T من محاولة سابقة'
    + (mm.cod_jt != null && Number(mm.cod_jt) !== Number(mm.cod_sahl) ? ' بمبلغ ' + num(mm.cod_jt) + ' ج (السيستم ' + num(mm.cod_sahl) + ' ج)' : '')
    + (mm.remark_differs ? ' ومنتجاتها/ملاحظتها غير الحالية' : '')
    + ' — صلّحها عند J&T أو هنا') : '';
  toast(mm ? mmMsg : ('البوليصة اتعملت عند J&T ✓ ' + out.tracking_no + (out.sorting_code ? ' · كود الفرز ' + out.sorting_code : '')), mm ? 'er' : 'ok');
  $id('jt-note').textContent = 'رقم البوليصة: ' + out.tracking_no + '\nكود الفرز: ' + (out.sorting_code || '— (J&T مرجّعتش كود)')
    + (mm ? '\n' + mmMsg : (out.recovered ? '\n(الشحنة كانت متعملة عند J&T من محاولة سابقة — اتسجّلت من غير تكرار)' : ''));
  btn.style.display = 'none'; $id('jt-cancel').style.display = 'none';
  $id('jt-done').style.display = '';
  if(out.exchange){
    $id('jt-note').textContent += out.back_tracking_no ? '\nبوليصة الراجع: ' + out.back_tracking_no + '\nاطبع الورقتين: الأولى على الجديد، والتانية مع المندوب يلزقها على القديم.' : '';
    if(out.back_warning){ $id('jt-err').textContent = '⚠️ ' + out.back_warning; toast('⚠️ ' + out.back_warning, 'er', 9000); }
  }
  $id('jt-ex').style.display = 'none';
  $id('jt-print').textContent = out.exchange ? '🖨️ اطبع البوليصتين' : '🖨️ اطبع البوليصة المعتمدة';
  $id('jt-print').onclick = function(){ if(out.exchange) printExchangeAwb(ord.id, ord.order_uid); else printJtAwb([ord.id]); };
}

// ── تيكر الجدول ─────────────────────────────────────────────────────
// كل 30 ثانية: شحنات J&T اللي لسه في السكة على الصفحة المعروضة (شبكة أمان للريل-تايم).
var TICK_MS = (typeof window !== 'undefined' && window.__SHIP_TICK_MS) || 30000;

// حالات نهائية — الشحنة خلصت رحلتها فمفيش مسح جديد جاي ليها.
// أي حاجة غير دي على أوردر J&T معناها إنه لسه في السكة وتحديثه ممكن ييجي
// في أي لحظة.
function shipmentSettled(o){
  return statusIn(o && o.status, DELIVERED_STATUSES)
      || statusIn(o && o.status, RETURNED_STATUSES)
      || statusIn(o && o.status, CANCELLED_STATUSES);
}

export function initShipTicker(){
  setInterval(function(){
    // التاب في الخلفية أو جدول الأوردرات مش ظاهر = مفيش داعي نسأل السيرفر (v79)
    // — إلا لو نافذة تفاصيل مفتوحة (ممكن تكون اتفتحت من المحادثات/الاستثناءات)
    if(document.hidden) return;
    var pgo = $id('page-orders'), ovlEl = $id('ovl');
    if(pgo && pgo.style.display === 'none' && !(ovlEl && ovlEl.classList.contains('open'))) return;
    // صفوف الجدول في fil (الصفحة الحالية من السيرفر) — وall مخزن
    // الماليات الكسول وممكن يبقى فاضي. بنمسح الاتنين.
    var watch = [], seen = {};
    var scan = fil.concat(all);
    for(var i=0;i<scan.length;i++){
      var o = scan[i];
      if(seen[o.id]) continue;
      // 🔴 شحنة J&T لسه في السكة — شبكة أمان للريل-تايم.
      // `postgres_changes` مافيهوش replay: أي تحديث بيوصل والـsocket
      // مقفول (تاب نايمة · نت قطع · الجهاز قفل) بيضيع للأبد، والموظف
      // بيفضل بصّ على حالة قديمة والنقطة خضرا. الجلب ده بيصلّحها لوحده.
      // محصور في الصفحة المعروضة — ده اللي الموظف شايفه فعلاً.
      if(o.shipping_carrier === 'jt' && (o.tracking_no||'').trim() && !shipmentSettled(o)){
        seen[o.id] = true; watch.push(o.id);
      }
    }
    if(!watch.length || !sb || !currentTenantId) return;
    // **صامت**: مفيش أي رسم غير لو فيه تغيير فعلي من السيرفر.
    sb.from('orders').select('id,status,tracking_no,carrier_status_raw,carrier_status_at')
      .eq('tenant_id', currentTenantId).in('id', watch)
      .then(function(r){
        var changed = false;
        (r && r.data || []).forEach(function(d){
          var row = findRow(d.id);
          if(!row) return;
          if((d.tracking_no||'') !== (row.tracking_no||'') || d.status !== row.status){
            row.status = d.status; row.tracking_no = d.tracking_no;
            row.carrier_status_raw = d.carrier_status_raw;
            row.carrier_status_at = d.carrier_status_at;
            changed = true;
            delete shipFail[d.id];
            toast('🚚 طلب #' + (row.order_uid || '') + ' بقى «' + statusLabel(d.status) + '»','ok');
            // النافذة مفتوحة على نفس الأوردر؟ تتحدث معاه
            if(sel && sel.id === d.id){
              sel.status = d.status;
              sel.carrier_status_raw = d.carrier_status_raw;
              sel.carrier_status_at = d.carrier_status_at;
              try{ if($id('ovl').classList.contains('open')) renderDetail(); }catch(e){}
            }
          }
        });
        // الرسم الكامل عند تغيير الحالة الفعلي بس — ده المسموح
        if(changed){ renderTable(); loadOrdersCards(); loadBostaInventoryCard(); }
      });
  }, TICK_MS);
}
