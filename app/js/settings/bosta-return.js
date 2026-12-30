// حساب Bosta تاني للاسترجاع بس (v97 — 31 ديسمبر، طلب المالك: عنده حسابين وواحد أرخص).
// 🔴 المفتاح بيتكتب هنا ويروح للسيرفر على طول (return-ship ← الـVault): عمره ما بيرجع للشاشة، والخانة بتتفضّى بعد الحفظ.
//    مفتاح الشحن الحالي (tenants.shipping_api_key) مابيتلمسش. السيرفر بيرفض أي حد غير الأدمن.
// الترتيب مقصود: مفتاح ← سعر الحسابين جنب بعض وعنوان المخزن ← «استخدمه». من غير الخطوة التالتة مفيش حاجة بتتغيّر.
import { edgeCall } from '../core/edge.js';
import { $id, esc } from '../core/dom.js';
import { fmtDT, num } from '../core/format.js';
import { showModal } from '../core/modal.js';
import { toast } from '../core/toast.js';

var state = null, cmp = null, wired = false;
var call = function(a, x){ return edgeCall('return-ship', Object.assign({ action: 'account_' + a }, x || {})); };
// المجموع على المحافظات اللي الاتنين ردّوا فيها بس
export function brDiff(rows){
  var a = 0, b = 0, n = 0; (rows || []).forEach(function(r){ if(r.main > 0 && r.alt > 0){ a += r.main; b += r.alt; n++; } });
  return n ? { n: n, avg: Math.round((a - b) / n * 100) / 100 } : null;
}
export function loadBostaReturn(){
  var card = $id('br-card'); if(!card) return;
  if(!wired){ wired = true; $id('br-save').addEventListener('click', save); card.addEventListener('click', onClick); $id('br-size').addEventListener('change', function(){ if(state && state.set) compare(); }); }
  call('status').then(function(d){ card.style.display = d.ok ? '' : 'none'; if(!d.ok) return; state = d; paint(); if(d.set) compare(); });
}
function paint(){
  var s = state; $id('br-key').placeholder = s.set ? 'فيه مفتاح محفوظ. الصق واحد جديد لو عايز تغيّره' : 'الصق الـ API Key هنا';
  $id('br-state').innerHTML = !s.set ? 'كل الاسترجاعات بتطلع على الحساب الحالي.'
    : (s.enabled ? '✅ <b>الاسترجاعات الجديدة بتطلع على الحساب ده</b> · المنتجات بترجع على: ' + esc(s.location || '') : '⏸️ المفتاح محفوظ، بس لسه مش مستخدم. قارن السعر تحت وبعدين دوس «استخدمه».')
      + '<div class="jx-muted">اتحفظ ' + esc(fmtDT(s.at)) + (s.by ? ' · ' + esc(s.by) : '') + ' · المفتاح مابيظهرش تاني لأي حد</div>';
  $id('br-more').style.display = s.set ? '' : 'none';
  $id('br-off').style.display = s.set && s.enabled ? '' : 'none';
}
function compare(){
  cmp = null; $id('br-table').innerHTML = '⏳ بنسأل Bosta عن أسعار الحسابين…'; $id('br-locs').innerHTML = '';
  var z = $id('br-size').value;
  call('compare', { size: z }).then(function(d){
    if($id('br-size').value !== z) return;
    if(!d.ok){ $id('br-table').textContent = '⚠️ ' + d.message; return; }
    cmp = d; var f = function(v){ return v == null ? '؟' : num(v) + ' ج'; }, df = brDiff(d.rows);
    $id('br-table').innerHTML = '<table class="br-t"><thead><tr><th>المندوب ياخد من</th><th>الحساب الحالي</th><th>حساب الاسترجاع</th><th>الفرق</th></tr></thead><tbody>'
      + d.rows.map(function(r){ var x = r.main > 0 && r.alt > 0 ? Math.round((r.main - r.alt) * 100) / 100 : null;
        return '<tr><td>' + esc(r.city) + '</td><td>' + f(r.main) + '</td><td>' + f(r.alt) + '</td><td class="' + (x > 0 ? 'up' : x < 0 ? 'dn' : '') + '">' + (x == null ? '؟' : x > 0 ? 'أوفر ' + num(x) + ' ج' : x < 0 ? 'أغلى ' + num(-x) + ' ج' : 'زي بعض') + '</td></tr>'; }).join('') + '</tbody></table>'
      + (df ? '<div class="br-sum">' + (df.avg > 0 ? '👍 حساب الاسترجاع أوفر ' + num(df.avg) + ' ج في الشحنة في المتوسط' : df.avg < 0 ? '👎 حساب الاسترجاع أغلى ' + num(-df.avg) + ' ج في الشحنة في المتوسط' : 'السعر زي بعض') + '</div>' : '');
    $id('br-locs').innerHTML = !d.locations.length ? '⚠️ الحساب ده مفيهوش عنوان مخزن. ضيفه من موقع Bosta الأول (Pickup locations).'
      : '<div class="nr-q">المنتجات ترجع على أنهي عنوان؟</div>' + d.locations.map(function(l){
        return '<label class="nr-opt br-loc"><input type="radio" name="br-loc" value="' + esc(l.id) + '"' + (l.same ? ' checked' : '') + '><span><b>' + esc(l.text || 'عنوان من غير اسم') + '</b><small>' + (l.same ? '✅ نفس منطقة مخزنكم الحالي' : '⚠️ منطقة مختلفة عن مخزنكم الحالي' + (d.main_location ? ' (' + esc(d.main_location) + ')' : '')) + '</small></span></label>'; }).join('')
        + '<button type="button" class="sbtn settings-save-btn" data-br="use">' + (state.enabled ? '💾 غيّر العنوان' : '✅ استخدمه للاسترجاع') + '</button>';
  });
}
function save(){
  var i = $id('br-key'), k = i.value.trim(), b = $id('br-save'); if(!k){ toast('الصق المفتاح الأول', 'er'); i.focus(); return; }
  b.disabled = true; b.textContent = '⏳ بنتأكد من Bosta…';
  call('save', { key: k }).then(function(d){
    b.disabled = false; b.textContent = '💾 احفظ واتأكد'; k = '';
    if(!d.ok){ toast(d.message, 'er', 7000); return; }
    i.value = ''; toast('المفتاح شغال واتحفظ ✓ قارن السعر تحت', 'ok'); loadBostaReturn();
  });
}
function onClick(e){
  var t = e.target.closest('[data-br]'); if(!t) return; var a = t.getAttribute('data-br');
  if(a === 'use'){
    var r = document.querySelector('#br-card input[name="br-loc"]:checked'); if(!r){ toast('اختار العنوان اللي المنتجات هترجع عليه', 'er'); return; }
    var l = cmp.locations.filter(function(x){ return x.id === r.value; })[0];
    showModal({ icon: '🚚', title: 'الاسترجاعات الجديدة تطلع على الحساب ده؟', sub: 'المنتجات هترجع على: ' + l.text + (l.same ? '' : '\n⚠️ ده مش نفس منطقة مخزنكم الحالي. اتأكد إنه صح.') + '\nشحن الأوردرات والاستبدال مش هيتغيروا.', okLabel: 'استخدمه', onOk: function(){ set(true, r.value); } });
  } else if(a === 'off') set(false);
  else if(a === 'rm') showModal({ icon: '🗑️', title: 'تشيل حساب الاسترجاع؟', sub: 'المفتاح هيتمسح من سهل، والاسترجاعات ترجع على الحساب الحالي.', okLabel: 'شيله', okColor: 'var(--red)', onOk: function(){ call('remove').then(function(d){ toast(d.ok ? 'اتمسح ✓' : d.message, d.ok ? 'ok' : 'er'); loadBostaReturn(); }); } });
}
function set(on, id){ call('use', { on: on, location_id: id }).then(function(d){ toast(d.ok ? (on ? 'الاسترجاعات الجديدة هتطلع على الحساب ده ✓' : 'رجعنا للحساب الحالي ✓') : d.message, d.ok ? 'ok' : 'er'); if(d.ok) loadBostaReturn(); }); }
