// تاب «الاستبدال والاسترجاع» (v96 — 29 ديسمبر، طلب المالك): الطلبات اللي العملاء عملوها بإيدهم من returns.3ataba.com.
//
// المسار: العميل بيقدّم ← الطلب بينزل هنا «جديد» (شارة + toast لحظي) ← الفريق يراجع الصور والفيديو ويوافق أو يرفض ←
//   المندوب يستلم ← عبدالله يفحص ← خلص. والعميل شايف الحالة والرسالة في صفحة المتابعة أول ما تتحفظ.
//
// 🔴 القواعد عند السيرفر (return_request_set) مش هنا: مين يعدّل · الانتقالات المسموحة · السبب المطلوب مع الرفض · مفيش
//   «خلص» قبل الفحص (قرار المالك 25 ديسمبر) · «زميل غيّرها» (stale). القايمة هنا نسخة منها عشان الأزرار بس.
// 🔴 خانتين كلام مختلفتين: «رسالة للعميل» بتظهر له في الصفحة · «ملاحظة للفريق» عمرها ما بتطلع. ملصّق عليهم مين بيشوف إيه.
// ⚠️ Egress: الصور بلينك موقّع بيتكاش 50 دقيقة وبتتحمّل lazy · الفيديو مابينزلش غير بضغطة.
// ⚠️ الزرار في القايمة مخفي لحد ما الجدول يرد — الواجهة ممكن تترفع قبل الـmigration من غير ما حد يشوف تاب بايظة.
import { $id, esc } from '../core/dom.js';
import { emptyState } from '../core/empty.js';
import { fmtDT, num } from '../core/format.js';
import { renderLoadError } from '../core/loaderr.js';
import { swallow } from '../core/log.js';
import { showModal } from '../core/modal.js';
import { openOwnTab } from '../core/router.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { veilDone } from '../core/veil.js';
import { copyTextToClipboard } from '../ui/clipboard.js';
import { currentRole, currentTenantId } from '../auth/auth.js';
import { CANCELLED_STATUSES, RETURNED_STATUSES, statusIn, statusLabel } from '../core/constants.js';
import { tourActive } from '../tour/tour.js';
import { openDetail } from '../orders/detail.js';
import { openOrderForm } from '../orders/order-form.js';
import { waIdFromPhone, waRequestOpenChat } from '../inbox/inbox.js';
import { showPage } from '../main.js';
import { printExchangeAwb } from '../orders/exchange-awb.js';
import { openNewRequest, setNewRequestDone } from './new-request.js';
import { openPickup, sbCanPickup, sbHtml, sbLive, sbRefresh } from './ship-back.js';

var RT_LIMIT = 400;
var RT_POLL_MS = 60000;
var RT_REFUND_DAYS = 7;      // السياسة: رد الفلوس خلال 7 أيام من رجوع المنتج
var DAY_MS = 86400000;

export var RT_ST = {
  'new':     { t: 'جديد',               c: 'red' },
  review:    { t: 'تحت المراجعة',       c: 'blue' },
  need_info: { t: 'مستنيين العميل',     c: 'amber' },
  approved:  { t: 'اتوافق عليه',        c: 'green' },
  pickup:    { t: 'المندوب هيستلم',     c: 'green' },
  inspect:   { t: 'رجع وبيتفحص',        c: 'purple' },
  done:      { t: 'خلص',                c: 'gray' },
  rejected:  { t: 'مرفوض',              c: 'gray' },
  cancelled: { t: 'ملغي',               c: 'gray' }
};
export var RT_STAGES = [
  ['new',      '📥 جديدة',            ['new']],
  ['review',   '👀 تحت المراجعة',     ['review', 'need_info']],
  ['approved', '🚚 اتوافق ومستنية المنتج', ['approved', 'pickup']],
  ['inspect',  '🔍 رجعت وبتتفحص',     ['inspect']],
  ['closed',   '🏁 اتقفلت',           ['done', 'rejected', 'cancelled']],
  ['all',      '🗂️ الكل',            null]
];
// نسخة من app.return_next — الأدمن بس بيزيد عليها فتح المقفول
var RT_NEXT = {
  'new':     ['review', 'approved', 'need_info', 'rejected', 'cancelled'],
  review:    ['approved', 'need_info', 'rejected', 'cancelled'],
  need_info: ['review', 'approved', 'rejected', 'cancelled'],
  approved:  ['pickup', 'inspect', 'cancelled'],
  pickup:    ['inspect', 'approved', 'cancelled'],
  inspect:   ['done', 'rejected']
};
var RT_ACT = {
  review: '👀 ابدأ المراجعة', approved: '✅ وافق', need_info: '❓ اطلب حاجة من العميل', pickup: '🚚 المندوب هيستلم',
  inspect: '📦 المنتج وصل، ابدأ الفحص', rejected: '✕ ارفض', cancelled: 'إلغاء الطلب'
};
export var RT_ERR = {
  not_allowed: 'حسابك مش مفعّل على متجر', not_found: 'الطلب ده مش موجود. اعمل ↻',
  stale: 'زميلك غيّر حالة الطلب دلوقتي. القايمة اتحدثت، راجعها.', bad_move: 'الخطوة دي مش متاحة من الحالة الحالية',
  need_note: 'اكتب للعميل السبب الأول', need_inspect: 'لازم المنتج يرجع ويتفحص الأول',
  other_active: 'العميل قدّم طلب تاني على نفس الأوردر، كمّل عليه'
};

export var rtRows = [];
var rtById = {}, rtStage = 'new', rtQ = '', rtLoadedAt = 0, rtGen = 0;
var rtDrafts = {};           // id → { pub, staff } لسه مااتحفظوش
var rtSaving = {}, rtLogOpen = {}, rtUrls = {};
var rtChannel = null, rtEvT = null, rtPoll = null, rtPending = false, rtKnown = null;

// ── منطق نقي (بيتفحص في الهارنس) ─────────────────────────────────────
function rtYmd(v){ return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(v)); }
export function rtDays(from, to){ return Math.round((Date.parse(rtYmd(to)) - Date.parse(rtYmd(from))) / DAY_MS); }
export function rtDaysTxt(n){ return n <= 0 ? 'النهارده' : n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم'; }
export function rtNextFor(status, admin){
  if(RT_NEXT[status]) return RT_NEXT[status];
  return admin ? ['review'] : [];
}
export function rtActLabel(to, kind, from){
  if(to === 'done') return kind === 'exchange' ? '🏁 الاستبدال تم' : '🏁 الفلوس رجعت للعميل';
  if(to === 'review' && !RT_NEXT[from]) return '↶ افتح الطلب تاني';
  if(to === 'approved' && from === 'pickup') return '↶ المندوب ماجاش';
  return RT_ACT[to] || to;
}
// كام يوم فاضل على آخر ميعاد لرد الفلوس — null لو مش استرجاع مستني فلوس
export function rtRefundLeft(r, now){
  if(!r || r.kind !== 'return' || r.status !== 'inspect' || !r.received_at) return null;
  return RT_REFUND_DAYS - rtDays(r.received_at, now);
}
function rtFold(s){
  return String(s == null ? '' : s).toLowerCase().replace(/[٠-٩]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}
export function rtFilter(rows, stage, q){
  var set = null;
  for(var i = 0; i < RT_STAGES.length; i++) if(RT_STAGES[i][0] === stage) set = RT_STAGES[i][2];
  var k = rtFold(q).trim().replace(/^#/, '');
  // البحث بيدوّر في كل المراحل: اللي بيدوّر على أوردر مش عارف هو واقف فين
  var out = rows.filter(function(r){
    if(k) return [r.order_uid, r.phone, r.customer_name, r.product_name].some(function(v){ return rtFold(v).indexOf(k) >= 0; });
    return !set || set.indexOf(r.status) >= 0;
  });
  // المفتوح: الأقدم الأول (اللي مستني أكتر) · المقفول والكل: الأحدث الأول
  if(!k && stage !== 'closed' && stage !== 'all') out.sort(function(a, b){ return a.created_at < b.created_at ? -1 : 1; });
  return out;
}
export function rtCounts(rows){
  var o = {};
  RT_STAGES.forEach(function(s){ o[s[0]] = s[2] ? rows.filter(function(r){ return s[2].indexOf(r.status) >= 0; }).length : rows.length; });
  return o;
}

// ── التحميل ──────────────────────────────────────────────────────────
function rtVisible(){ var p = $id('page-returns'); return !!p && p.style.display !== 'none'; }
export function loadReturns(then){
  if(!sb || !currentTenantId){ veilDone('returns'); return; }
  var g = ++rtGen;
  sb.from('v_return_requests').select('*').eq('tenant_id', currentTenantId).order('created_at', { ascending: false }).limit(RT_LIMIT).then(function(r){
    if(g !== rtGen) return;
    veilDone('returns');
    if(r.error){ swallow('returns/load', r.error); if(!rtLoadedAt) renderLoadError('returns'); return; }
    rtRows = r.data || []; rtById = {};
    rtRows.forEach(function(x){ rtById[x.id] = x; });
    rtLoadedAt = Date.now();
    rtSetBadge(rtCounts(rtRows)['new']);
    rtRender();
    rtEnsureRealtime(); rtStartPoll();
    if(typeof then === 'function') then();
  });
}
function rtStartPoll(){
  if(rtPoll) return;
  rtPoll = setInterval(function(){
    if(!rtVisible()){ clearInterval(rtPoll); rtPoll = null; return; }
    if(!document.hidden && !tourActive) loadReturns();
  }, RT_POLL_MS);
}

function rtSetBadge(n){
  var nav = $id('nav-returns'), b = $id('rt-nav-badge');
  if(nav) nav.style.display = '';
  if(!b) return;
  b.textContent = n > 99 ? '99+' : String(n); b.title = n + ' طلب جديد لسه محدش راجعه';
  b.style.display = n > 0 ? 'inline-flex' : 'none';
}
// بتتنادى من loadAll (بعد الدخول ومع كل ↻): عدّ الجديد بس، من غير صفوف
export function rtRefreshNavBadge(){
  if(!sb || !currentTenantId || tourActive) return;
  sb.from('return_requests').select('id').eq('tenant_id', currentTenantId).eq('status', 'new').limit(200).then(function(r){
    if(r.error) return;                     // الجدول لسه مش موجود = الزرار بيفضل مخفي
    rtNoteNew(r.data || []);
    rtSetBadge((r.data || []).length);
    rtEnsureRealtime();
  });
}
function rtNoteNew(list){
  var fresh = rtKnown ? list.filter(function(x){ return !rtKnown[x.id]; }).length : 0;
  rtKnown = rtKnown || {};
  list.forEach(function(x){ rtKnown[x.id] = 1; });
  if(fresh) toast(fresh === 1 ? '🔁 طلب استبدال أو استرجاع جديد من عميل' : '🔁 ' + fresh + ' طلبات استبدال واسترجاع جديدة', 'ok', 6000);
}
function rtEnsureRealtime(){
  if(rtChannel || !sb || !currentTenantId) return;
  try{
    rtChannel = sb.channel('returns-' + currentTenantId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'return_requests', filter: 'tenant_id=eq.' + currentTenantId }, function(){
        clearTimeout(rtEvT);
        rtEvT = setTimeout(function(){ if(tourActive) return; rtRefreshNavBadge(); if(rtVisible()) loadReturns(); }, 600);
      }).subscribe();
  }catch(e){ swallow('returns/realtime', e); rtChannel = null; }
}

// ── الرسم ────────────────────────────────────────────────────────────
function rtTyping(){ var a = document.activeElement; return !!(a && a.closest && a.closest('#rt-list') && a.tagName === 'TEXTAREA'); }
function rtRender(force){
  var c = rtCounts(rtRows);
  $id('rt-chips').innerHTML = RT_STAGES.map(function(s){
    return '<button type="button" class="jx-chip' + (rtStage === s[0] && !rtQ ? ' on' : '') + '" data-rt-stage="' + s[0] + '">' + s[1] + ' <span class="n">' + c[s[0]] + '</span></button>';
  }).join('');
  // موظف بيكتب رسالة: مانرسمش تحت إيده — اللي كتبه محفوظ والشريط بيقوله فيه جديد
  if(!force && rtTyping()){ rtPending = true; $id('rt-newbar').style.display = ''; return; }
  rtPending = false; $id('rt-newbar').style.display = 'none';
  var rows = rtFilter(rtRows, rtStage, rtQ), box = $id('rt-list');
  if(!rows.length){
    box.innerHTML = emptyState(rtQ ? { icon: '🔎', title: 'مفيش طلب بالبحث ده', sub: 'جرّب رقم الأوردر أو الموبايل كامل.' }
      : rtStage === 'new' ? { icon: '✅', title: 'مفيش طلبات جديدة', sub: 'أول ما عميل يقدّم طلب من الصفحة هينزل هنا لوحده.' }
      : { icon: '📭', title: 'مفيش طلبات في المرحلة دي', sub: '' });
    return;
  }
  var now = Date.now();
  box.innerHTML = rows.map(function(r){ return rtCard(r, now); }).join('');
  rtSign(rows);
}

// (v98) قال «عيب» بعد 14 يوم: السليم في الوقت ده مرفوض، فالفريق يتأكد من العيب الأول
export function rtOver14(r){
  if(r.reason !== 'defect' || !r.delivered_at || ['new', 'review', 'need_info'].indexOf(r.status) < 0) return false;
  return (new Date(r.created_at) - new Date(r.delivered_at)) / 86400000 > 14;
}
function rtCard(r, now){
  var st = RT_ST[r.status] || { t: r.status, c: 'gray' }, closed = !RT_NEXT[r.status], d = rtDays(r.created_at, closed && r.closed_at ? r.closed_at : now);
  var slow = !closed && (r.status === 'new' ? d >= 1 : d >= 7), left = rtRefundLeft(r, now), paid = r.jt_cod_amount != null ? r.jt_cod_amount : r.total_cost;
  var pills = '<span class="rt-pill k-' + r.kind + '">' + (r.kind === 'exchange' ? '🔁 استبدال' : '↩️ استرجاع') + '</span>'
    + '<span class="rt-pill">' + (r.reason === 'defect' ? (r.source === 'staff' ? '' : 'العميل بيقول: ') + 'عيب أو غلط مننا · الشحن علينا' : 'سليم بس مش مناسب · ' + (r.kind === 'exchange' ? 'شحن واحد على العميل' : 'الشحن رايح جاي على العميل')) + '</span>'
    + (r.source === 'staff' ? '<span class="rt-pill">✍️ فتحه ' + esc(r.created_by_name || 'موظف') + '</span>' : '')
    + (!(r.files || []).length ? '<span class="rt-pill warn">📷 من غير صور</span>' : '')
    + (r.late ? '<span class="rt-pill warn">⏰ عدّى المدة</span>' : rtOver14(r) ? '<span class="rt-pill warn">⏰ عدّى 14 يوم: لو المنتج طلع سليم، ارفضه</span>' : '')
    + (!r.delivered_at ? '<span class="rt-pill warn">📍 مكانش متسجّل إنه اتسلّم وقت الطلب</span>' : '')
    + (left != null ? '<span class="rt-pill' + (left <= 2 ? ' bad' : '') + '">💸 ' + (left > 0 ? 'باقي ' + rtDaysTxt(left) + ' على آخر ميعاد لرد الفلوس' : left === 0 ? 'آخر ميعاد لرد الفلوس النهارده' : 'ميعاد رد الفلوس عدّى من ' + rtDaysTxt(-left)) + '</span>' : '');
  var ex = (r.exchange_orders || []).map(function(e){ return '<button type="button" class="jx-link" data-rt="open-ex" data-oid="' + esc(e.id) + '">🔁 أوردر الاستبدال #' + esc(e.uid) + '</button> <span class="jx-muted">' + esc(statusLabel(e.status)) + (!e.tracking_no && !rtDead(e.status) ? ' · لسه ماتشحنش، افتحه ودوس «🚚 شحن J&T»' : '') + '</span>'
    + (e.tracking_no ? ' <button type="button" class="jx-link" data-rt="ex-print" data-oid="' + esc(e.id) + '" data-uid="' + esc(e.uid) + '">🖨️ اطبع البوليصتين</button>' : ''); }).join('<br>');
  var media = (r.files || []).map(function(f, i){
    return f.kind === 'video' ? '<button type="button" class="rt-th rt-vid" data-rt="media" data-i="' + i + '" title="شغّل الفيديو">▶<small>' + num(Math.max(1, Math.round(f.size / 1048576))) + ' ميجا</small></button>'
      : '<button type="button" class="rt-th" data-rt="media" data-i="' + i + '" title="كبّر الصورة"><img alt="صورة ' + (i + 1) + ' من العميل" loading="lazy" data-path="' + esc(f.path) + '"' + (rtUrls[f.path] ? ' src="' + esc(rtUrls[f.path].u) + '"' : '') + '></button>';
  }).join('');
  return '<article class="jx-card rt-card s-' + st.c + (rtSaving[r.id] ? ' is-saving' : '') + '" data-id="' + esc(r.id) + '">'
    + '<div class="jx-head"><div class="jx-hrow"><span class="rt-st s-' + st.c + '">' + st.t + '</span>'
    + '<button type="button" class="jx-link rt-uid" data-rt="order">أوردر #' + esc(r.order_uid) + '</button>'
    + '<span class="rt-age' + (slow ? ' slow' : '') + '">' + (closed ? 'اتقفل بعد ' + (d === 0 ? 'أقل من يوم' : rtDaysTxt(d)) : d === 0 ? 'اتقدّم النهارده' : 'بقاله ' + rtDaysTxt(d)) + '</span></div>'
    + '<div class="rt-pills">' + pills + '</div></div>'
    + '<div class="jx-body rt-body"><div class="rt-info">'
    + '<div class="rt-desc">' + esc(r.description) + '</div><div class="rt-media">' + media + '</div>'
    + '<div class="rt-meta"><div class="jx-line"><b>' + esc(r.customer_name || '—') + '</b> · <a class="jx-tel" href="tel:' + esc(r.phone) + '">' + esc(r.phone) + '</a>'
    + '<button type="button" class="jx-copy" data-rt="copy" title="نسخ الموبايل">⧉</button>' + (r.city ? ' · ' + esc(r.city) : '') + '</div>'
    + '<div class="jx-line">' + esc(r.product_name || '—') + (paid != null ? ' · ' + num(paid) + ' ج' : '') + '</div>'
    + '<div class="jx-line jx-muted">اتقدّم ' + esc(fmtDT(r.created_at)) + (r.delivered_at ? ' · استلم الأوردر ' + esc(fmtDT(r.delivered_at)) : '') + '</div>'
    + (ex ? '<div class="jx-line">' + ex + '</div>' : '') + '</div>' + sbHtml(r)
    + '<div class="rt-foot"><button type="button" class="jx-btn jx-chat" data-rt="chat">💬 شات</button>'
    + (r.kind === 'exchange' && ['approved', 'pickup', 'inspect'].indexOf(r.status) >= 0 && !(r.exchange_orders || []).some(function(e){ return !rtDead(e.status); }) ? '<button type="button" class="jx-btn rt-go" data-rt="exchange">🔁 اعمل أوردر الاستبدال</button>' : '')
    + (sbCanPickup(r) ? '<button type="button" class="jx-btn rt-go" data-rt="pickup">🚚 اطلب مندوب Bosta</button>' : '')
    + '<button type="button" class="jx-btn" data-rt="log">📜 السجل</button></div>'
    + '<div class="rt-log" data-log="' + esc(r.id) + '"' + (rtLogOpen[r.id] ? '' : ' hidden') + '>' + (rtLogOpen[r.id] || '') + '</div></div>'
    + rtActHtml(r) + '</div></article>';
}
// أوردر استبدال اتلغى أو رجع = العميل محتاج واحد جديد
function rtDead(s){ return statusIn(s, CANCELLED_STATUSES) || statusIn(s, RETURNED_STATUSES); }
function rtActHtml(r){
  var dr = rtDrafts[r.id] || {}, next = rtNextFor(r.status, currentRole === 'admin'), off = rtSaving[r.id] ? ' disabled' : '';
  // فيه زرار شحنة أزرق على الكارت = هو الخطوة الأساسية، و«المندوب هيستلم» بقى للي اتطلب برّه سهل
  var byHand = r.status === 'approved' && (sbCanPickup(r) || r.kind === 'exchange' && !sbLive(r));
  var main = byHand ? null : next[0], h = '<div class="jx-act rt-act">';
  if(r.public_note) h += '<div class="rt-seen"><b>العميل شايف دلوقتي:</b> ' + esc(r.public_note) + '</div>';
  if(next.length) h += '<label class="jx-field"><span class="jx-lbl">👁️ رسالة للعميل (بتظهر له في صفحة المتابعة)</span><textarea class="jx-note rt-pub" maxlength="600" rows="2" placeholder="مثال: المندوب هيعدّي عليك يوم الأحد من 12 لـ 5">' + esc(dr.pub || '') + '</textarea></label>';
  h += '<label class="jx-field"><span class="jx-lbl">🔒 ملاحظة للفريق بس</span><textarea class="jx-note rt-staff" maxlength="2000" rows="2">' + esc(dr.staff != null ? dr.staff : (r.staff_note || '')) + '</textarea></label><div class="jx-btns">';
  h += next.map(function(to){
    return '<button type="button" class="jx-btn' + (to === main ? ' rt-main' : to === 'rejected' || to === 'cancelled' ? ' rt-no' : '') + '" data-rt="move" data-to="' + to + '"' + off + '>' + (byHand && to === 'pickup' ? '✍️ المندوب اتطلب برّه سهل' : rtActLabel(to, r.kind, r.status)) + '</button>';
  }).join('');
  h += '<button type="button" class="jx-btn" data-rt="save"' + off + '>💾 احفظ الكلام بس</button></div>';
  if(r.handled_by_name) h += '<div class="jx-muted">آخر تعديل: ' + esc(r.handled_by_name) + ' · ' + esc(fmtDT(r.updated_at)) + '</div>';
  return h + '</div>';
}

// لينكات الصور: اللي مش في الكاش بس، والوسم بياخد الـsrc لما اللينك ينزل
function rtSign(rows){
  var now = Date.now(), need = [];
  rows.slice(0, 60).forEach(function(r){ (r.files || []).forEach(function(f){ if(f.kind === 'image' && !(rtUrls[f.path] && rtUrls[f.path].x > now)) need.push(f.path); }); });
  if(!need.length) return;
  Promise.resolve(sb.storage.from('return-media').createSignedUrls(need, 3600)).then(function(res){
    ((res && res.data) || []).forEach(function(d, i){ if(d && d.signedUrl) rtUrls[d.path || need[i]] = { u: d.signedUrl, x: now + 50 * 60000 }; });
    $id('rt-list').querySelectorAll('img[data-path]').forEach(function(im){ var u = rtUrls[im.getAttribute('data-path')]; if(u && !im.getAttribute('src')) im.src = u.u; });
  }).catch(function(e){ swallow('returns/sign', e); });
}
function rtOpenMedia(r, i){
  var f = (r.files || [])[i]; if(!f) return;
  Promise.resolve(sb.storage.from('return-media').createSignedUrls([f.path], 3600)).then(function(res){
    var u = res && res.data && res.data[0] && res.data[0].signedUrl;
    if(!u){ toast('مقدرناش نفتح الملف. جرّب تاني', 'er'); return; }
    var bd = document.createElement('div'); bd.className = 'rt-lb'; bd.setAttribute('role', 'dialog'); bd.setAttribute('aria-modal', 'true');
    var m = document.createElement(f.kind === 'video' ? 'video' : 'img'); m.src = u;
    if(f.kind === 'video'){ m.controls = true; m.autoplay = true; m.playsInline = true; } else m.alt = 'صورة من العميل';
    var x = document.createElement('button'); x.type = 'button'; x.className = 'rt-lb-x'; x.textContent = '✕ إغلاق';
    var close = function(){ document.removeEventListener('keydown', onKey, true); bd.remove(); };
    var onKey = function(e){ if(e.key === 'Escape'){ e.stopPropagation(); close(); } };
    bd.addEventListener('click', function(e){ if(e.target === bd || e.target === x) close(); });
    document.addEventListener('keydown', onKey, true);
    bd.appendChild(m); bd.appendChild(x); document.body.appendChild(bd); x.focus();
  });
}

// ── الأفعال ──────────────────────────────────────────────────────────
function rtCardEl(id){ return document.querySelector('#rt-list .rt-card[data-id="' + id + '"]'); }
function rtRead(id){
  var c = rtCardEl(id), p = c && c.querySelector('.rt-pub'), s = c && c.querySelector('.rt-staff');
  return { pub: p ? p.value.trim() : '', staff: s ? s.value.trim() : '' };
}
export function rtSave(r, to){
  if(rtSaving[r.id]) return;
  var v = rtRead(r.id);
  if((to === 'rejected' || to === 'need_info') && !v.pub){
    var p = rtCardEl(r.id).querySelector('.rt-pub'); p.classList.add('rt-miss'); p.focus(); toast(RT_ERR.need_note, 'er'); return;
  }
  var go = function(){
    rtSaving[r.id] = true; rtDrafts[r.id] = v; rtRender(true);
    // حفظ الكلام من غير نقل: خانة العميل الفاضية = سيب الرسالة اللي قدامه زي ما هي
    sb.rpc('return_request_set', { p_id: r.id, p_from: r.status, p_to: to || null, p_public_note: v.pub || (to ? null : r.public_note), p_staff_note: v.staff || null }).then(function(res){
      delete rtSaving[r.id];
      var d = res.data || {};
      if(res.error || !d.ok){ toast(RT_ERR[d.error] || 'ماتسجّلتش. جرّب تاني', 'er'); if(res.error) swallow('returns/save', res.error); if(d.error === 'stale') loadReturns(); else rtRender(true); return; }
      delete rtDrafts[r.id]; delete rtLogOpen[r.id];
      toast(to ? 'الطلب بقى «' + RT_ST[to].t + '»، والعميل شايف ده دلوقتي' : 'الكلام اتحفظ', 'ok');
      loadReturns();
    }, function(e){ delete rtSaving[r.id]; swallow('returns/save', e); toast('النت فصل. جرّب تاني', 'er'); rtRender(true); });
  };
  // مندوب مطلوب ولسه مااخدش المنتج: قفل الطلب هنا مابيلغيش الشحنة عندهم
  var lv = sbLive(r), warn = lv && lv.state !== 'arrived' && (to === 'cancelled' || (to === 'approved' && r.status === 'pickup'))
    ? '\n⚠️ فيه شحنة ' + (lv.carrier === 'jt' ? 'J&T' : 'Bosta') + ' لسه شغالة' + (lv.tracking_no ? ' (' + lv.tracking_no + ')' : '') + '. إلغاءها بيتعمل من موقعهم، الزرار ده مابيلغيهاش.' : '';
  if(to === 'done' || to === 'rejected' || to === 'cancelled' || warn){
    showModal({ icon: to === 'done' ? '🏁' : '⚠️', title: rtActLabel(to, r.kind, r.status) + ' · أوردر #' + r.order_uid,
      sub: to === 'done' ? (r.kind === 'return' ? 'أكّد إن المبلغ اتحوّل للعميل فعلًا' + (r.reason === 'defect' ? '' : ' بعد خصم الشحن رايح جاي') + '. هيشوف «فلوسك رجعت».' : 'أكّد إن المنتج البديل وصل للعميل. هيشوف «الاستبدال تم».')
        : to === 'rejected' ? 'العميل هيشوف الرفض والسبب: «' + v.pub + '»' : to === 'cancelled' ? 'العميل هيقدر يقدّم طلب جديد على نفس الأوردر.' + warn : 'الطلب هيرجع «اتوافق عليه».' + warn,
      okLabel: 'تأكيد', okColor: to === 'done' || to === 'approved' ? null : 'var(--red)', onOk: go });
    return;
  }
  go();
}
function rtToggleLog(id){
  var box = document.querySelector('[data-log="' + id + '"]'); if(!box) return;
  if(rtLogOpen[id]){ delete rtLogOpen[id]; box.hidden = true; return; }
  sb.from('return_request_log').select('at,by_name,from_status,to_status,public_note,staff_note').eq('request_id', id).order('id', { ascending: true }).limit(100).then(function(r){
    if(r.error){ toast('السجل ماتحمّلش. جرّب تاني', 'er'); return; }
    rtLogOpen[id] = (r.data || []).map(function(l){
      return '<div class="rt-lg"><span class="jx-muted">' + esc(fmtDT(l.at)) + '</span> <b>' + esc(l.by_name || '—') + '</b> '
        + (l.to_status ? (l.from_status ? '← ' + (RT_ST[l.to_status] || {}).t : 'قدّم الطلب') : 'عدّل الكلام')
        + (l.public_note ? '<br>👁️ ' + esc(l.public_note) : '') + (l.staff_note ? '<br>🔒 ' + esc(l.staff_note) : '') + '</div>';
    }).join('') || '<span class="jx-muted">مفيش حركات</span>';
    var b2 = document.querySelector('[data-log="' + id + '"]'); if(b2){ b2.innerHTML = rtLogOpen[id]; b2.hidden = false; }
  });
}
function rtExchange(r){
  sb.from('orders').select('*').eq('id', r.order_id).eq('tenant_id', currentTenantId).single().then(function(o){
    if(o.error || !o.data){ toast('الأوردر الأصلي مش موجود', 'er'); return; }
    openOrderForm({ mode: 'exchange', order: o.data, request: { reason: r.reason, freight: Number(r.jt_freight) || 0 } });
  });
}
function rtChat(r){
  var wa = waIdFromPhone(r.phone); if(!wa){ toast('رقم العميل مش مفهوم', 'er'); return; }
  var q = { wa: wa, name: r.customer_name || '', phone: r.phone };
  if(openOwnTab('inbox')){ waRequestOpenChat(q, false); return; }
  waRequestOpenChat(q, true); showPage('inbox');
}

// الطلب اتفتح من فورم «طلب جديد» (من التاب أو من نافذة الأوردر): وديه لكارته، ولو اتوافق عليه افتح الخطوة الجاية على طول
function rtAfterNew(d){
  var o = $id('ovl'); if(o) o.classList.remove('open');
  if(!rtVisible()) showPage('returns');
  loadReturns(function(){
    var r = rtById[d.id]; if(!r) return;
    rtQ = ''; $id('rt-search').value = '';
    RT_STAGES.forEach(function(s){ if(s[2] && s[2].indexOf(r.status) >= 0) rtStage = s[0]; });
    rtRender(true);
    var c = rtCardEl(r.id); if(c){ c.scrollIntoView({ block: 'center' }); c.classList.add('is-hit'); setTimeout(function(){ c.classList.remove('is-hit'); }, 2500); }
    if(d.approved && r.status === 'approved'){ if(r.kind === 'return') openPickup(r, loadReturns); else rtExchange(r); }
  });
}

export function initReturns(){
  var pg = $id('page-returns'); if(!pg) return;
  setNewRequestDone(rtAfterNew);
  $id('rt-new').addEventListener('click', function(){ openNewRequest(); });
  pg.addEventListener('click', function(e){
    var s = e.target.closest('[data-rt-stage]');
    if(s){ rtStage = s.getAttribute('data-rt-stage'); rtQ = ''; $id('rt-search').value = ''; rtRender(true); return; }
    var b = e.target.closest('[data-rt]'); if(!b) return;
    var card = b.closest('.rt-card'), r = card && rtById[card.getAttribute('data-id')]; if(!r) return;
    var a = b.getAttribute('data-rt');
    if(a === 'move') rtSave(r, b.getAttribute('data-to'));
    else if(a === 'save') rtSave(r, null);
    else if(a === 'media') rtOpenMedia(r, Number(b.getAttribute('data-i')));
    else if(a === 'log') rtToggleLog(r.id);
    else if(a === 'chat') rtChat(r);
    else if(a === 'copy'){ copyTextToClipboard(r.phone, 'الموبايل'); }
    else if(a === 'order'){ if(r.order_id) openDetail(r.order_id); else toast('الأوردر ده اتمسح من سهل', 'er'); }
    else if(a === 'open-ex') openDetail(b.getAttribute('data-oid'));
    else if(a === 'exchange') rtExchange(r);
    else if(a === 'pickup') openPickup(r, loadReturns);
    else if(a === 'ex-print') printExchangeAwb(b.getAttribute('data-oid'), b.getAttribute('data-uid'));
    else if(a === 'ship-copy') copyTextToClipboard(b.getAttribute('data-trk'), 'رقم الشحنة');
    else if(a === 'ship-refresh') sbRefresh(b.getAttribute('data-sid'), b, loadReturns);
  });
  pg.addEventListener('input', function(e){
    var t = e.target;
    if(t.id === 'rt-search'){ rtQ = t.value.trim(); rtRender(true); return; }
    var c = t.closest('.rt-card'); if(!c) return;
    t.classList.remove('rt-miss'); rtDrafts[c.getAttribute('data-id')] = rtRead(c.getAttribute('data-id'));
  });
  $id('rt-refresh').addEventListener('click', function(){ loadReturns(); });
  $id('rt-newbar').addEventListener('click', function(){ rtRender(true); });
  pg.addEventListener('focusout', function(){ if(rtPending) setTimeout(function(){ if(rtPending && !rtTyping()) rtRender(); }, 250); });
}
