// «📥 استلام بضاعة» (1 ديسمبر — طلب المالك · v92)
//
// «مش عاوز كل يومين افضل اعمل جرد يدوي عشان اظبط ارقام المخزون». القياس: السالب أغلبه بضاعة داخلة من المورد
// مابتتسجّلش — الأوردرات بتتخصم بالسكانر والوارد محدش بيكتبه، فكل كام يوم الرقم بيتظبط بالإيد (تعديل 28 نوفمبر
// زوّد 447 قطعة في مرة). النافذة دي هي الطريق: الموظف بيكتب العدد قدّام كل صنف وصل → `stock_receive` على
// السيرفر بيضيفه حركة «دخول» باسمه.
//
// 🔴 المنتج اللي ليه خصائص (ألوان/مقاسات) مالوش خانة على الأم — العدد على الخاصية بس (السيرفر بيرفض `variant_required`).
//    وارد على «غير موزع» = نفس المشكلة اللي بنحلّها.
// 🔴 client_id ثابت لكل محاولة استلام: ضغطتين أو رد ضاع = نفس النتيجة من السيرفر (مش استلامين).
// 🔴 مفيش Enter بيحفظ: الحفظ بضغطة على الزرار بس. Enter في خانة العدد = الخانة اللي بعدها.
// 🔴 السكانر ضرب والنافذة مفتوحة (بتتفتح من صفحة السكانر): الأرقام كانت هتتكتب كعدد. الضربة بتتعرف من سرعتها/شكلها،
//    الخانة بترجع لقيمتها قبلها، والكود بيروح للسكان (`onScan`) — نفس حارس مودال السكانر وخانة الجرد.
// 🔴 التراجع من غير كتابة (أسباب بزراير): صاحب الاستلام خلال 15 دقيقة أو الأدمن — السيرفر هو الحكم.
// الـEgress: المنتجات (50 صف) مرة مع الفتح · آخر استلامات لما القسم يتفتح بس.

import { $id, esc } from '../core/dom.js';
import { fmtDT, num, toLatinDigits } from '../core/format.js';
import { swallow } from '../core/log.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { currentRole, currentTenantId, currentUser } from '../auth/auth.js';
import { createKeyBuffer, isEndKey } from '../warehouse/scan-code.js';

var OPEN_GUARD_MS = 450;          // الضغطة التانية من دبل كليك اللي فتح النافذة
var MAX_LINES = 40;               // = السيرفر
var BIG_QTY = 1000;               // تنبيه «رقم كبير» (مش منع)
var UNDO_MIN = 15;                // الموظف يتراجع عن استلامه خلال 15 دقيقة (السيرفر هو الحكم)
var REASONS = ['رقم غلط', 'صنف غلط', 'اتسجّل مرتين'];

var st = null;        // {cid, view, qty:{pid:n}, note, q, busy, onDone, onScan, openedAt, res, undoFor, recOpen}
var prods = null, prodsErr = false, prodsGen = 0;
var recs = null, recsErr = false, recsGen = 0;
var keys = createKeyBuffer();
var wired = false;

function uuid(){
  try{ if(window.crypto && crypto.randomUUID) return crypto.randomUUID(); }catch(e){ /* قديم */ }
  return 'x'.repeat(8).replace(/x/g, function(){ return Math.floor(Math.random() * 16).toString(16); }) + '-4000-8000-0000-' + String(Date.now()).slice(-12).padStart(12, '0');
}
function isAdminUser(){ return currentRole === 'admin'; }
function box(){ return $id('rcv-modal'); }
function autoFocusOk(){
  try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return false; }catch(e){ /* قديم */ }
  return !(window.innerWidth && window.innerWidth <= 768);
}

export function receiveIsOpen(){ return !!st; }

// opts: onDone(res) بعد استلام/تراجع ناجح · onScan(code) لو السكانر ضرب والنافذة مفتوحة · onClose() لما تتقفل
export function receiveOpen(opts){
  if(st) return;
  if(!sb || !currentTenantId){ toast('سجّل دخول الأول', 'er'); return; }
  opts = opts || {};
  st = { cid: uuid(), view: 'form', qty: {}, note: '', q: '', busy: false, onDone: opts.onDone, onScan: opts.onScan, onClose: opts.onClose,
         openedAt: Date.now(), res: null, undoFor: null, recOpen: false };
  prods = null; prodsErr = false; recs = null; recsErr = false;
  keys.reset();
  wire();
  render();
  focusIn();
  loadProducts();
}

// الفوكس بيدخل النافذة دايماً (صفحة السكانر: لو فضل في خانة السكان اللي وراها، أي كتابة كانت بتروح هناك) —
// على الموبايل للصندوق نفسه مش لخانة (الكيبورد مايطلعش لوحده)
function focusIn(){
  var el = box(); if(!el) return;
  var t = autoFocusOk() ? $id('rcv-q') : el.querySelector('.rcv-box');
  if(!t) t = el.querySelector('.rcv-box');
  if(t){ try{ t.focus({ preventScroll: true }); }catch(e){ try{ t.focus(); }catch(e2){ /* مفيش فوكس */ } } }
}

function close(){
  var s = st;
  st = null;
  var el = box(); if(el) el.remove();
  if(s && typeof s.onClose === 'function'){ try{ s.onClose(); }catch(e){ swallow('receive/onClose', e); } }
}

function wire(){
  if(wired) return;
  wired = true;
  document.addEventListener('keydown', onKey, true);
}

// ── البيانات ─────────────────────────────────────────────────────────
function loadProducts(){
  var gen = ++prodsGen, s = st;
  prodsErr = false;
  Promise.resolve(sb.from('v_stock_products').select('id,name,parent_id,variant_label,active,current_qty').eq('tenant_id', currentTenantId)
    .order('name', { ascending: true })).then(function(r){
    if(gen !== prodsGen || st !== s) return;
    if(r.error){ prodsErr = true; renderList(); return; }
    prods = (r.data || []).filter(function(p){ return p.active !== false; });
    // صنف اتشال أو بقى ليه خصائص وهو مكتوب قدّامه عدد = العدد بيتشال (السيرفر كان هيرفض الطلب كله)
    var ok = {};
    receivable().forEach(function(p){ ok[p.id] = 1; });
    Object.keys(s.qty).forEach(function(pid){ if(!ok[pid]) delete s.qty[pid]; });
    renderList(); renderSum();
  }, function(e){ if(gen !== prodsGen || st !== s) return; prodsErr = true; swallow('receive/products', e); renderList(); });
}

function loadRecs(){
  var gen = ++recsGen, s = st;
  recsErr = false;
  Promise.resolve(sb.from('stock_receipts').select('id,created_at,created_by,created_by_name,note,lines,total_qty,reversed_at,reversed_by_name,reverse_reason')
    .eq('tenant_id', currentTenantId).order('created_at', { ascending: false }).limit(10)).then(function(r){
    if(gen !== recsGen || st !== s) return;
    if(r.error){ recsErr = true; recs = null; } else recs = r.data || [];
    renderRecs();
  }, function(e){ if(gen !== recsGen || st !== s) return; recsErr = true; recs = null; swallow('receive/recent', e); renderRecs(); });
}

// العيلات: الأم اللي ليها خصائص نشطة مالهاش خانة — الخصائص بس
function families(){
  var kids = {}, top = [], ids = {};
  (prods || []).forEach(function(p){ ids[p.id] = 1; });
  (prods || []).forEach(function(p){
    if(p.parent_id && ids[p.parent_id]) (kids[p.parent_id] = kids[p.parent_id] || []).push(p);
    else top.push(p);     // منتج مستقل · أو خاصية أمها مش نشطة (بتتعرض باسمها الكامل)
  });
  return top.map(function(p){ return { p: p, kids: kids[p.id] || [] }; });
}
function receivable(){
  var out = [];
  families().forEach(function(f){ if(f.kids.length) f.kids.forEach(function(c){ out.push(c); }); else out.push(f.p); });
  return out;
}

function lines(){
  if(!st) return [];
  return Object.keys(st.qty).filter(function(pid){ return st.qty[pid] > 0; }).map(function(pid){ return { product_id: pid, qty: st.qty[pid] }; });
}

// ── الرسم ────────────────────────────────────────────────────────────
function curHtml(q){
  var n = Number(q) || 0;
  return '<span class="rcv-cur' + (n < 0 ? ' neg' : '') + '">الرصيد <b dir="ltr">' + esc(String(n)) + '</b></span>';
}
function rowHtml(p, label){
  var v = st.qty[p.id];
  return '<label class="rcv-row' + (v ? ' has' : '') + '" data-pid="' + esc(p.id) + '">'
    + '<span class="rcv-nm">' + esc(label) + '</span>' + curHtml(p.current_qty)
    + '<input class="rcv-in" type="text" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0" dir="ltr" aria-label="العدد اللي وصل من ' + esc(p.name || label) + '"'
    + ' data-pid="' + esc(p.id) + '" value="' + (v ? esc(String(v)) : '') + '"></label>';
}
function match(text){
  var q = (st.q || '').trim().toLowerCase();
  return !q || String(text || '').toLowerCase().indexOf(q) >= 0;
}
function listHtml(){
  if(prodsErr) return '<div class="wh-empty">مقدرناش نجيب المنتجات. <button type="button" class="wh-btn wh-btn-ghost wh-btn-sm" data-rcv="reload">↻ حاول تاني</button></div>';
  if(!prods) return '<div class="wh-empty">بنحمّل المنتجات…</div>';
  var h = '', shown = 0;
  families().forEach(function(f){
    var p = f.p;
    if(!f.kids.length){
      if(!match(p.name)) return;
      h += rowHtml(p, p.name || ''); shown++; return;
    }
    var famHit = match(p.name);
    var ks = f.kids.filter(function(c){ return famHit || match(c.variant_label) || match(c.name); });
    if(!ks.length) return;
    var pool = Number(p.current_qty) || 0;
    h += '<div class="rcv-fam"><div class="rcv-fam-h">' + esc(p.name || '') + ' <span>— اكتب العدد قدّام كل لون / مقاس</span></div>';
    ks.forEach(function(c){ h += rowHtml(c, c.variant_label || c.name || ''); shown++; });
    if(pool !== 0) h += '<div class="rcv-pool' + (pool < 0 ? ' neg' : '') + '">غير موزع: <b dir="ltr">' + esc(String(pool)) + '</b>'
      + (pool < 0 ? ' — طرود خرجت ولونها مش متحدد' : ' — قطع لسه ماتوزّعتش على الألوان') + '</div>';
    h += '</div>';
  });
  if(!shown) return '<div class="wh-empty">' + ((st.q || '').trim() ? 'مفيش صنف بالاسم ده — جرّب كلمة تانية.' : 'مفيش منتجات في المخزون.') + '</div>';
  return h;
}
function sumText(){
  var ls = lines(), tot = ls.reduce(function(s, l){ return s + l.qty; }, 0);
  if(!ls.length) return 'اكتب العدد قدّام كل صنف وصل.';
  var big = ls.some(function(l){ return l.qty >= BIG_QTY; });
  return 'هتضيف <b dir="ltr">' + esc(num(tot)) + '</b> قطعة على <b dir="ltr">' + ls.length + '</b> ' + (ls.length === 1 ? 'صنف' : 'أصناف')
    + (ls.length > MAX_LINES ? ' · <span class="bad">⚠️ أكتر من ' + MAX_LINES + ' صنف — سجّلهم على مرتين</span>' : '')
    + (big ? ' · <span class="bad">⚠️ فيه رقم كبير — راجعه</span>' : '');
}
function saveLabel(){ return st.busy ? '⏳ بيتسجّل…' : '✅ سجّل الاستلام'; }
function canSave(){ var n = lines().length; return !st.busy && n > 0 && n <= MAX_LINES; }

function reasonsHtml(id){
  return '<div class="rcv-why"><span>ليه بتلغيه؟</span>'
    + REASONS.map(function(r, i){ return '<button type="button" class="wh-btn wh-btn-sm" data-rcv="why" data-id="' + esc(String(id)) + '" data-i="' + i + '"' + (st.busy ? ' disabled' : '') + '>' + esc(r) + '</button>'; }).join('')
    + '<button type="button" class="wh-btn wh-btn-ghost wh-btn-sm" data-rcv="why-x">رجوع</button></div>';
}

function canUndo(r){
  if(!r || r.reversed_at) return false;
  if(isAdminUser()) return true;
  if(!currentUser || r.created_by !== currentUser.id) return false;
  return Date.now() - new Date(r.created_at).getTime() < UNDO_MIN * 60000;
}
function recsHtml(){
  if(recsErr) return '<div class="wh-empty">مقدرناش نجيب آخر الاستلامات. <button type="button" class="wh-btn wh-btn-ghost wh-btn-sm" data-rcv="recs">↻</button></div>';
  if(!recs) return '<div class="wh-empty">بنحمّل…</div>';
  if(!recs.length) return '<div class="wh-empty">لسه مفيش استلامات متسجّلة.</div>';
  return recs.map(function(r){
    var ls = Array.isArray(r.lines) ? r.lines : [];
    var items = ls.map(function(l){ return esc(l.name || '') + ' <b dir="ltr">+' + esc(String(l.qty)) + '</b>'; }).join(' · ');
    var h = '<div class="rcv-rc' + (r.reversed_at ? ' rev' : '') + '">'
      + '<div class="rcv-rc-h"><b dir="ltr">#' + esc(String(r.id)) + '</b> · ' + esc(fmtDT(r.created_at)) + ' · ' + esc(r.created_by_name || '') + ' · <b dir="ltr">' + esc(num(r.total_qty)) + '</b> قطعة'
      + (canUndo(r) && st.undoFor !== r.id ? '<button type="button" class="wh-btn wh-btn-ghost wh-btn-sm wh-btn-danger" data-rcv="undo" data-id="' + esc(String(r.id)) + '">↩️ الغيه</button>' : '') + '</div>'
      + '<div class="rcv-rc-l">' + items + (r.note ? ' — ' + esc(r.note) : '') + '</div>';
    if(r.reversed_at) h += '<div class="rcv-rc-x">↩️ اتلغى' + (r.reverse_reason ? ' (' + esc(r.reverse_reason) + ')' : '') + (r.reversed_by_name ? ' — ' + esc(r.reversed_by_name) : '') + '</div>';
    if(st.undoFor === r.id) h += reasonsHtml(r.id);
    return h + '</div>';
  }).join('');
}

function doneHtml(){
  var res = st.res || {}, ls = Array.isArray(res.lines) ? res.lines : [];
  var h = '<div class="rcv-done"><div class="rcv-done-h">✅ ' + (res.replay ? 'الاستلام ده متسجّل' : 'اتسجّل')
    + ' — <b dir="ltr">' + esc(num(res.total_qty)) + '</b> قطعة دخلت المخزن <span class="rcv-id" dir="ltr">#' + esc(String(res.receipt_id)) + '</span></div><div class="rcv-done-l">';
  ls.forEach(function(l){
    h += '<div class="rcv-done-it"><span class="rcv-nm">' + esc(l.name || '') + '</span><b class="rcv-plus" dir="ltr">+' + esc(String(l.qty)) + '</b>'
      + (typeof l.qty_after === 'number' && !res.replay ? '<span class="rcv-cur' + (l.qty_after < 0 ? ' neg' : '') + '">الرصيد بقى <b dir="ltr">' + esc(String(l.qty_after)) + '</b></span>' : '') + '</div>';
  });
  h += '</div>';
  if(st.undoFor === res.receipt_id) h += reasonsHtml(res.receipt_id);
  h += '<div class="rcv-acts"><button type="button" class="wh-btn wh-btn-main" data-rcv="close">تمام</button>'
    + '<button type="button" class="wh-btn" data-rcv="again">📥 استلام تاني</button>'
    + (st.undoFor === res.receipt_id ? '' : '<button type="button" class="wh-btn wh-btn-ghost wh-btn-danger" data-rcv="undo" data-id="' + esc(String(res.receipt_id)) + '">↩️ غلطت — الغيه</button>')
    + '</div></div>';
  return h;
}

function render(){
  if(!st) return;
  var el = box();
  if(!el){
    el = document.createElement('div');
    el.id = 'rcv-modal';
    el.className = 'rcv-bd';
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('toggle', onToggle, true);     // `toggle` مابيعملش bubble
    document.body.appendChild(el);
  }
  var h = '<div class="rcv-box" role="dialog" aria-label="استلام بضاعة" tabindex="-1">'
    + '<div class="rcv-h"><b>📥 استلام بضاعة</b><button type="button" class="wh-btn wh-btn-ghost wh-btn-sm" data-rcv="close" aria-label="اقفل">✖</button></div>';
  if(st.view === 'done') h += doneHtml();
  else {
    h += '<div class="wh-hint">بضاعة جديدة دخلت المخزن؟ اكتب العدد قدّام كل صنف ودوس «سجّل الاستلام» — بيتضاف على الرصيد وبيتسجّل باسمك.</div>'
      + '<input class="rcv-q" id="rcv-q" type="text" autocomplete="off" placeholder="🔍 دوّر على المنتج…" value="' + esc(st.q) + '">'
      + '<div class="rcv-list" id="rcv-list">' + listHtml() + '</div>'
      + '<input class="rcv-note" id="rcv-note" type="text" autocomplete="off" maxlength="120" placeholder="ملاحظة — اختياري (اسم المورد / رقم الفاتورة)" value="' + esc(st.note) + '">'
      + '<div class="rcv-sum" id="rcv-sum">' + sumText() + '</div>'
      + '<div class="rcv-acts"><button type="button" class="wh-btn wh-btn-in" data-rcv="save"' + (canSave() ? '' : ' disabled') + '>' + saveLabel() + '</button>'
      + '<button type="button" class="wh-btn wh-btn-ghost" data-rcv="close">إلغاء</button></div>'
      + '<details class="rcv-rec" id="rcv-rec"' + (st.recOpen ? ' open' : '') + '><summary>🕘 آخر استلامات</summary><div id="rcv-recs">' + (st.recOpen ? recsHtml() : '') + '</div></details>';
  }
  el.innerHTML = h + '</div>';
}
// القايمة لوحدها (بحث · تحميل) — الخانة اللي الموظف بيكتب فيها مابتترسمش من تحت إيده غير لما هو يغيّر البحث
function renderList(){
  var l = $id('rcv-list'); if(!l || !st) return;
  l.innerHTML = listHtml();
}
function renderSum(){
  var el = box(); if(!el || !st) return;
  var s = $id('rcv-sum'), b = el.querySelector('[data-rcv="save"]');
  if(s) s.innerHTML = sumText();
  if(b){ b.disabled = !canSave(); b.textContent = saveLabel(); }
}
function renderRecs(){
  var r = $id('rcv-recs'); if(!r || !st) return;
  r.innerHTML = st.recOpen ? recsHtml() : '';
}

// ── الأحداث ──────────────────────────────────────────────────────────
function onToggle(e){
  if(!st || !e.target || e.target.id !== 'rcv-rec') return;
  st.recOpen = !!e.target.open;
  if(st.recOpen && !recs) loadRecs();
  renderRecs();
}

function onInput(e){
  if(!st) return;
  var t = e.target;
  if(!t || !t.classList) return;
  if(t.id === 'rcv-q'){ st.q = t.value; renderList(); return; }
  if(t.id === 'rcv-note'){ st.note = t.value; return; }
  if(!t.classList.contains('rcv-in')) return;
  var raw = toLatinDigits(String(t.value || '')).replace(/[^0-9]/g, '').slice(0, 4);
  if(raw !== t.value) t.value = raw;
  var pid = t.getAttribute('data-pid'), n = parseInt(raw, 10) || 0;
  if(n > 0) st.qty[pid] = n; else delete st.qty[pid];
  var row = t.closest ? t.closest('.rcv-row') : null;
  if(row) row.classList.toggle('has', n > 0);
  renderSum();
}

function onClick(e){
  if(!st) return;
  if(Date.now() - (st.openedAt || 0) < OPEN_GUARD_MS) return;
  var t = e.target.closest ? e.target.closest('[data-rcv]') : null;
  var a = t ? t.getAttribute('data-rcv') : (e.target === e.currentTarget ? 'backdrop' : '');
  if(!a) return;
  if(e.detail > 1) return;                                   // ضغطة مكررة = مرة واحدة
  if(a === 'backdrop'){ if(!st.busy && st.view === 'form' && !lines().length) close(); return; }   // برّه الصندوق: بيقفل بس لو مفيش حاجة مكتوبة
  if(a === 'close'){ if(!st.busy) close(); return; }
  if(a === 'reload'){ loadProducts(); renderList(); return; }
  if(a === 'recs'){ loadRecs(); renderRecs(); return; }
  if(st.busy) return;
  if(a === 'save'){ save(); return; }
  if(a === 'again'){ var s = st; st = { cid: uuid(), view: 'form', qty: {}, note: '', q: '', busy: false, onDone: s.onDone, onScan: s.onScan, onClose: s.onClose, openedAt: 0, res: null, undoFor: null, recOpen: false };
    prods = null; recs = null; render(); focusIn(); loadProducts(); return; }
  if(a === 'undo'){ st.undoFor = Number(t.getAttribute('data-id')); if(st.view === 'done') render(); else renderRecs(); return; }
  if(a === 'why-x'){ st.undoFor = null; if(st.view === 'done') render(); else renderRecs(); return; }
  if(a === 'why'){ undo(Number(t.getAttribute('data-id')), REASONS[Number(t.getAttribute('data-i'))] || REASONS[0]); return; }
}

var ERR = {
  variant_required: 'الصنف ده بقى ليه ألوان/مقاسات — اكتب العدد قدّام اللون. القايمة اتحدّثت',
  bad_product: 'فيه صنف اتشال من المخزون — القايمة اتحدّثت، راجعها ودوس «سجّل» تاني',
  bad_args: 'الأرقام مش مظبوطة — راجعها ودوس «سجّل» تاني',
  busy: 'السيرفر مشغول — دوس «سجّل» تاني',
  not_authenticated: 'الجلسة خلصت — سجّل دخول تاني ودوس «سجّل»',
  not_allowed: 'حسابك مالوش صلاحية على المخزون'
};

function save(){
  if(!st || !canSave() || !sb) return;
  var s = st, ls = lines();
  s.busy = true; renderSum();
  Promise.resolve(sb.rpc('stock_receive', { p_lines: ls, p_note: (s.note || '').trim() || null, p_client_id: s.cid })).then(function(r){
    s.busy = false;
    var res = (r && !r.error && r.data) || null;
    if(!res){
      if(st === s) renderSum();
      var missing = r && r.error && (r.error.code === 'PGRST202' || r.error.code === '42883');
      toast(missing ? 'السيرفر لسه ماتحدّثش للاستلام — كلّم الأدمن' : 'مقدرناش نسجّل (النت؟) — دوس «سجّل» تاني', 'er');
      return;
    }
    if(!res.ok){
      if(st === s){
        if(res.code === 'variant_required' || res.code === 'bad_product') loadProducts(); else renderSum();
      }
      toast(ERR[res.code] || 'حصلت مشكلة — دوس «سجّل» تاني', 'er');
      return;
    }
    if(st === s){ s.view = 'done'; s.res = res; s.undoFor = null; recs = null; render(); }
    else toast('📥 الاستلام اتسجّل (' + num(res.total_qty) + ' قطعة)', 'ok');
    if(typeof s.onDone === 'function'){ try{ s.onDone(res); }catch(e){ swallow('receive/onDone', e); } }
  }, function(e){
    s.busy = false;
    if(st === s) renderSum();
    swallow('receive/save', e);
    toast('مقدرناش نسجّل (النت؟) — دوس «سجّل» تاني', 'er');
  });
}

var UNDO_ERR = {
  already_reversed: 'الاستلام ده اتلغى قبل كده',
  too_late: 'عدّى أكتر من ' + UNDO_MIN + ' دقيقة — الإلغاء بعد كده للأدمن',
  not_allowed: 'الإلغاء لصاحب الاستلام (خلال ' + UNDO_MIN + ' دقيقة) أو الأدمن',
  not_found: 'الاستلام ده مش موجود',
  busy: 'السيرفر مشغول — جرّب تاني',
  not_authenticated: 'الجلسة خلصت — سجّل دخول تاني'
};

function undo(id, reason){
  if(!st || st.busy || !sb || !id) return;
  var s = st;
  s.busy = true;
  if(s.view === 'done') render(); else renderRecs();
  Promise.resolve(sb.rpc('stock_receive_undo', { p_receipt_id: id, p_reason: reason })).then(function(r){
    s.busy = false;
    var res = (r && !r.error && r.data) || null;
    if(!res || !res.ok){
      if(st === s){ if(res && (res.code === 'already_reversed' || res.code === 'too_late')){ s.undoFor = null; if(s.view !== 'done') loadRecs(); }
        if(s.view === 'done') render(); else renderRecs(); }
      toast((res && UNDO_ERR[res.code]) || 'الإلغاء ماتمّش — جرّب تاني', 'er');
      return;
    }
    toast('↩️ الاستلام اتلغى — الأرقام رجعت زي ما كانت', 'ok');
    if(st === s){
      // رجوع لفورم نضيف (لو كان بيلغي من شاشة «اتسجّل») · من القايمة: القايمة والأرصدة بيتحدّثوا واللي مكتوب بيفضل
      s.undoFor = null;
      if(s.view === 'done'){ s.view = 'form'; s.res = null; s.qty = {}; s.note = ''; s.cid = uuid(); s.recOpen = true; recs = null; render(); loadProducts(); loadRecs(); }
      else { loadRecs(); loadProducts(); }
    }
    if(typeof s.onDone === 'function'){ try{ s.onDone(res); }catch(e){ swallow('receive/onDone', e); } }
  }, function(e){
    s.busy = false;
    if(st === s){ if(s.view === 'done') render(); else renderRecs(); }
    swallow('receive/undo', e);
    toast('الإلغاء ماتمّش (النت؟) — جرّب تاني', 'er');
  });
}

// ── الكيبورد: Escape · Enter = الخانة اللي بعدها · ضربة السكانر ────────
function onKey(e){
  if(!st) return;
  var el = box(), ae = document.activeElement;
  var mine = !!(el && ae && el.contains(ae) && ae.tagName === 'INPUT');
  if(e.key === 'Escape'){
    keys.reset();
    if(st.busy) return;
    if(st.undoFor){ st.undoFor = null; if(st.view === 'done') render(); else renderRecs(); }
    else if(st.view === 'done' || !lines().length) close();     // فيه أعداد مكتوبة = Escape مايرميهاش
    return;
  }
  if(isEndKey(e)){
    // كود بوليصة بشكله (JEG + 12 رقم) أو أي ضربة بسرعة السكانر (≥ 8 زراير ورا بعض بمتوسط ≤ 35ms) — نفس حدود مودال السكانر
    var tail = keys.tail(15), start = keys.markAt(15), wt = keys.timing(15);
    var bn = keys.burstLen(120), bt = keys.timing(bn), bTail = keys.tail(bn);
    var hit = /^[JU]EG\d{12}$/.test(tail) && wt.n >= 15 && wt.avg <= 50 && wt.max <= 300;
    if(!hit && bn >= 8 && bt.avg <= 35 && bt.max <= 120 && !/^(.)\1+$/.test(bTail)){ tail = bTail; start = keys.markAt(bn); hit = true; }
    keys.reset();
    if(hit){
      e.preventDefault();
      if(e.stopImmediatePropagation) e.stopImmediatePropagation();
      // الخانة اللي الضربة اتكتبت فيها بترجع لقيمتها قبل أول زرار
      if(start && start.el && document.contains(start.el)){ start.el.value = start.val; onInput({ target: start.el }); }
      if(typeof st.onScan === 'function'){ try{ st.onScan(tail); }catch(err){ swallow('receive/onScan', err); } }
      else toast('📦 اتضرب كود والنافذة مفتوحة — اتشال. السكان بيتعمل من «سكانر المخزن»', 'er');
      return;
    }
    if(e.ctrlKey && (e.code === 'KeyJ' || e.code === 'KeyM')) e.preventDefault();
    if((e.key === 'Enter' || e.code === 'NumpadEnter') && mine){
      e.preventDefault();                                      // Enter مابيحفظش
      if(ae.classList.contains('rcv-in')){
        var all = Array.prototype.slice.call(el.querySelectorAll('.rcv-in'));
        var i = all.indexOf(ae);
        if(i >= 0 && all[i + 1]){ all[i + 1].focus(); all[i + 1].select(); }
      }
    }
    return;
  }
  keys.push(e, mine ? { el: ae, val: ae.value } : null);
}

// للهارنس: حالة داخلية للقراية بس
export function receiveDebugState(){
  return st ? { view: st.view, qty: Object.assign({}, st.qty), busy: st.busy, cid: st.cid, undoFor: st.undoFor } : null;
}
