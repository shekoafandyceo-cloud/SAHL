// «➕ طلب جديد» (v97 — 31 ديسمبر، سؤال المالك): العميل كلّم الفريق على واتساب أو تليفون ومافتحش الصفحة بنفسه.
// الموظف بيكتب **رقم الأوردر بس**، وسهل بيجيب الاسم والموبايل والعنوان والمنتج والمدفوع من الأوردر.
// نفس الفورم من مكانين: زرار التاب، وزرار «استبدال أو استرجاع» جوّه الأوردر اللي اتسلّم (الرقم بيبقى مكتوب).
// 🔴 القواعد عند السيرفر (return_staff_open): اتسلّم بس · طلب واحد لكل أوردر · «عدّى المدة» · اسم الموظف بيتسجّل.
import { $id, esc } from '../core/dom.js';
import { fmtDT, num } from '../core/format.js';
import { swallow } from '../core/log.js';
import { sb } from '../core/supabase.js';
import { toast } from '../core/toast.js';
import { tourActive } from '../tour/tour.js';

var ERR = {
  not_allowed: 'حسابك مش مفعّل على متجر', bad_order: 'اكتب رقم الأوردر', not_found: 'مفيش أوردر بالرقم ده. راجع الرقم',
  not_delivered: 'الأوردر ده لسه مااتسلّمش', exists: 'الأوردر ده عليه طلب شغال بالفعل', need_note: 'اكتب العميل قال إيه (كلمتين كفاية)',
  bad_kind: 'اختار استبدال ولا استرجاع', bad_reason: 'اختار السبب', late: 'المنتج السليم آخره 14 يوم من الاستلام، فالطلب مرفوض', bad_phone: 'موبايل العميل في الأوردر مش رقم مصري صالح. صلّحه الأول'
};
var WHY = {
  not_shipped: 'الأوردر ده لسه مااتشحنش. عدّله أو الغيه من الأوردر نفسه', cancelled: 'الأوردر ده ملغي', returned: 'الأوردر ده رجع خلاص',
  unconfirmed: 'الأوردر ده لسه مش متسجّل إنه اتسلّم. استنى شركة الشحن تأكّد، أو خلّي حالته «تم التسليم» لو متأكد'
};
var st = null, onDone = null, timer = null;      // st: { gen, order, found, busy }
export function setNewRequestDone(fn){ onDone = fn; }
// عدّى المدة؟ نفس حساب السيرفر (30 يوم للعيب · 14 للي مش مناسب)
export function nrLate(days, reason){ return days != null && !!reason && days > (reason === 'defect' ? 30 : 14); }

function days(n){ return n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n + ' يوم'; }
function radio(name, val, t, sub){
  return '<label class="nr-opt"><input type="radio" name="' + name + '" value="' + val + '"><span><b>' + t + '</b><small>' + sub + '</small></span></label>';
}
function el(){
  var bd = $id('nr-modal'); if(bd) return bd;
  bd = document.createElement('div'); bd.id = 'nr-modal'; bd.className = 'jt-bd';
  bd.innerHTML = '<div class="jt-box" role="dialog" aria-modal="true" aria-labelledby="nr-ttl">'
    + '<div class="jt-ttl" id="nr-ttl">➕ طلب استبدال أو استرجاع</div>'
    + '<div class="jt-sub">اكتب رقم الأوردر بس، وسهل هيجيب بيانات العميل لوحده.</div>'
    + '<div class="nr-find"><input class="fsel" id="nr-uid" inputmode="text" autocomplete="off" maxlength="20" placeholder="رقم الأوردر" aria-label="رقم الأوردر"><button type="button" class="jx-btn" id="nr-find">🔎 هات البيانات</button></div>'
    + '<div id="nr-order" aria-live="polite"></div>'
    + '<div id="nr-rest" style="display:none">'
    + '<div class="nr-q">العميل عايز إيه؟</div><div class="nr-opts">' + radio('nr-kind', 'exchange', '🔁 استبدال', 'المندوب يسلّم الجديد وياخد القديم') + radio('nr-kind', 'return', '↩️ استرجاع', 'المندوب ياخد المنتج، والفلوس ترجع بعد الفحص') + '</div>'
    + '<div class="nr-q">ليه؟</div><div class="nr-opts">' + radio('nr-reason', 'defect', 'عيب أو غلط مننا', 'الشحن علينا') + radio('nr-reason', 'not_suitable', 'سليم بس مش مناسب', '<i id="nr-ns">الشحن على العميل</i>') + '</div>'
    + '<div class="nr-late" id="nr-late" style="display:none"></div>'
    + '<label class="jt-note-lbl">العميل قال إيه؟<textarea class="fsel" id="nr-note" rows="2" maxlength="1500" placeholder="مثال: رجل السلم معووجة"></textarea></label>'
    + '<div class="jx-muted nr-pics">📷 الطلب هيتعلّم «من غير صور». اطلبها من العميل على الشات قبل ما توافق.</div></div>'
    + '<div class="jt-err" id="nr-err" role="alert"></div>'
    + '<div class="dacts"><button type="button" class="abtn ok" id="nr-go" disabled>✅ افتحه ووافق عليه</button><button type="button" class="abtn bs" id="nr-review" disabled>👀 افتحه للمراجعة</button><button type="button" class="abtn" id="nr-x">إلغاء</button></div></div>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){ if(e.target === bd) close(); });
  $id('nr-x').addEventListener('click', close);
  $id('nr-find').addEventListener('click', find);
  $id('nr-go').addEventListener('click', function(){ submit(true); });
  $id('nr-review').addEventListener('click', function(){ submit(false); });
  $id('nr-uid').addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); find(); } });
  $id('nr-uid').addEventListener('input', function(){
    if(!st || st.busy) return;
    st.gen++; reset(); clearTimeout(timer);
    if(this.value.replace(/[^0-9A-Za-z٠-٩]/g, '').length >= 4) timer = setTimeout(find, 600);
  });
  bd.addEventListener('change', function(e){ if(/^nr-(kind|reason)$/.test(e.target.name || '')){ $id('nr-err').textContent = ''; late(); } });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && st) close(); });
  return bd;
}
function close(){ if(st && st.busy) return; st = null; clearTimeout(timer); var b = $id('nr-modal'); if(b) b.classList.remove('open'); }
function val(n){ var x = document.querySelector('#nr-modal input[name="' + n + '"]:checked'); return x ? x.value : ''; }
function btns(on){ $id('nr-go').disabled = !on; $id('nr-review').disabled = !on; }
function reset(){ st.order = null; $id('nr-order').innerHTML = ''; $id('nr-rest').style.display = 'none'; $id('nr-err').textContent = ''; btns(false); }
function late(){
  var o = st && st.order, r = val('nr-reason'), on = !!o && nrLate(o.days, r);
  $id('nr-late').style.display = on ? '' : 'none';
  var no = on && r !== 'defect', k = val('nr-kind');      // (v98) سليم بعد 14 يوم = مرفوض من الأول (السيرفر بيمنعه برضه)
  if(on) $id('nr-late').textContent = '⏰ الأوردر اتسلّم من ' + days(o.days) + (no ? '. المنتج السليم آخره 14 يوم، فالطلب مرفوض ومش هيتفتح.' : '، والسياسة 30 يوم للعيب. تقدر تكمّل لو قررتوا تساعدوه.');
  $id('nr-late').classList.toggle('no', no); if(st && !st.busy) btns(!!o && !no);
  $id('nr-ns').textContent = k === 'exchange' ? 'شحن واحد على العميل' : k === 'return' ? 'الشحن رايح جاي على العميل' : 'الشحن على العميل';
}

// opts.uid: جاي من نافذة الأوردر
export function openNewRequest(opts){
  if(tourActive){ toast('مش متاح أثناء الجولة', 'er'); return; }
  var bd = el(); st = { gen: 0, order: null, busy: false };
  bd.querySelectorAll('input[type=radio]').forEach(function(x){ x.checked = false; });
  $id('nr-note').value = ''; $id('nr-uid').value = (opts && opts.uid) || ''; reset(); late();
  bd.classList.add('open');
  if(opts && opts.uid) find(); else setTimeout(function(){ $id('nr-uid').focus(); }, 60);
}
function find(){
  var s = st, q = $id('nr-uid').value.trim(); if(!s || s.busy) return;
  clearTimeout(timer); reset();
  if(!q){ $id('nr-err').textContent = ERR.bad_order; return; }
  var g = ++s.gen, box = $id('nr-order'); box.innerHTML = '<div class="nr-card">⏳ بنجيب بيانات الأوردر…</div>';
  Promise.resolve(sb.rpc('return_staff_find', { p_order: q })).then(function(r){
    if(st !== s || g !== s.gen) return;
    var d = (r && !r.error && r.data) || null; box.innerHTML = '';
    if(!d){ $id('nr-err').textContent = 'مقدرناش نجيب الأوردر. جرّب تاني'; if(r && r.error) swallow('new-request/find', r.error); return; }
    if(!d.ok){ $id('nr-err').textContent = ERR[d.error] || 'جرّب تاني'; return; }
    var o = d.order;
    box.innerHTML = '<div class="nr-card' + (d.state === 'open' ? '' : ' bad') + '"><b>#' + esc(o.uid) + ' · ' + esc(o.name || '—') + '</b>'
      + '<div><bdi>' + esc(o.phone || '') + '</bdi>' + (o.alt_phone ? ' · <bdi>' + esc(o.alt_phone) + '</bdi>' : '') + '</div>'
      + '<div>' + esc([o.city, o.address].filter(Boolean).join(' · ')) + '</div>'
      + '<div>📦 ' + esc(o.product || '—') + (o.paid != null ? ' · ' + num(o.paid) + ' ج' : '') + '</div>'
      + (o.delivered_at ? '<div class="jx-muted">اتسلّم ' + esc(fmtDT(o.delivered_at)) + (o.days > 0 ? ' (من ' + days(o.days) + ')' : '') + '</div>' : '') + '</div>';
    if(d.state === 'exists'){
      $id('nr-err').textContent = ERR.exists;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'jx-link'; b.textContent = 'افتح الطلب الموجود';
      b.addEventListener('click', function(){ var id = d.request_id; close(); if(onDone) onDone({ id: id, existing: true }); }); box.appendChild(b); return;
    }
    if(d.state !== 'open'){ $id('nr-err').textContent = WHY[d.why] || ERR.not_delivered; return; }
    s.order = o; $id('nr-rest').style.display = ''; btns(true); late();
  }, function(e){ if(st === s && g === s.gen){ box.innerHTML = ''; $id('nr-err').textContent = 'النت فصل. جرّب تاني'; } swallow('new-request/find', e); });
}
function submit(approve){
  var s = st, err = $id('nr-err'); if(!s || s.busy || !s.order) return;
  var kind = val('nr-kind'), reason = val('nr-reason'), note = $id('nr-note').value.trim();
  if(!kind){ err.textContent = ERR.bad_kind; return; }
  if(!reason){ err.textContent = ERR.bad_reason; return; }
  if(note.length < 3){ err.textContent = ERR.need_note; $id('nr-note').focus(); return; }
  s.busy = true; err.textContent = ''; btns(false);
  Promise.resolve(sb.rpc('return_staff_open', { p_order_id: s.order.id, p_kind: kind, p_reason: reason, p_note: note, p_approve: approve })).then(function(r){
    s.busy = false; var d = (r && !r.error && r.data) || {};
    if(!d.ok){ if(r && r.error) swallow('new-request/open', r.error); if(st === s){ err.textContent = ERR[d.error] || 'مااتفتحش. جرّب تاني'; btns(true); } return; }
    if(st === s) close();
    toast('الطلب اتفتح ✓ أوردر #' + s.order.uid, 'ok'); if(onDone) onDone({ id: d.id, approved: approve, kind: kind });
  }, function(e){ s.busy = false; swallow('new-request/open', e); if(st === s){ err.textContent = 'النت فصل. دوس تاني، مش هيتفتح مرتين'; btns(true); } });
}
