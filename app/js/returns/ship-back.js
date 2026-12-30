// القطعة اللي راجعة من العميل على كارت الطلب (v97 — 30 ديسمبر، طلب المالك):
//   · استرجاع  → «🚚 اطلب مندوب Bosta» (return-ship): المندوب ياخد المنتج ويرجّعه مخزننا.
//   · استبدال  → بوليصة الرجوع اللي طلعت مع شحنة J&T (jt-ship · EX) — بتبان هنا لوحدها.
// 🔴 الحراسات كلها عند السيرفر (مندوب واحد لكل طلب · الموافقة الأول · المنطقة من قايمة Bosta). هنا الشاشة بس.
// 🔴 المندوب بفلوس: السعر ومين بيدفع مكتوبين قبل الزرار، والسعر من Bosta دلوقتي مش رقم مكتوب.
import { edgeCall } from '../core/edge.js';
import { $id, esc } from '../core/dom.js';
import { fmtDT, num } from '../core/format.js';
import { toast } from '../core/toast.js';

var LIVE = { creating: 1, requested: 1, picked: 1, transit: 1, arrived: 1 };
export var SB_ST = {
  creating:  ['⏳', 'مش متأكدين إن المندوب اتطلب. دوس الزرار تاني (مش هيتطلب مرتين)', 'warn'],
  requested: ['🕐', 'المندوب لسه مااخدش المنتج', ''],
  picked:    ['🚚', 'المندوب أخد المنتج من العميل', 'go'],
  transit:   ['🚚', 'المنتج في الطريق لينا', 'go'],
  arrived:   ['📦', 'المنتج وصل المخزن', 'ok'],
  cancelled: ['✕', 'الشحنة اتلغت والمنتج لسه مع العميل', 'warn'],
  lost:      ['🚨', 'شركة الشحن بتقول المنتج ضاع أو تلف. كلّمهم', 'bad'],
  failed:    ['✕', 'المندوب مااتطلبش', 'warn']
};
export function sbLive(r){ return (r.shipments || []).filter(function(s){ return LIVE[s.state]; })[0] || null; }
export function sbCanPickup(r){
  var l = sbLive(r);
  return r.kind === 'return' && !!r.order_id && (r.status === 'approved' || r.status === 'pickup') && (!l || l.state === 'creating');
}
// شحن المقاس/عدم الرضا على العميل رايح جاي. رايح = اللي J&T خدته فعلًا على الأوردر
export function sbCustomerPays(r, backFee){
  if(r.reason === 'defect' || !(backFee > 0)) return null;
  var out = Number(r.jt_freight) || 0;
  return { out: Math.round(out), back: Math.round(backFee), sum: Math.round(out + backFee) };
}
export function sbHtml(r){
  var l = (r.shipments || []).filter(function(s, i, a){ return LIVE[s.state] || i === a.length - 1; });   // الحيّة + آخر واحدة (المحاولات القديمة في السجل)
  return l.map(function(s){
    var d = SB_ST[s.state] || ['•', s.state, ''], w = s.carrier === 'jt' ? 'J&T' : 'Bosta', note = '';
    if(s.inspected === 'ok') note = ' · ✅ سليم واتضاف للمخزن (' + esc(s.inspected_by || '') + ')';
    else if(s.inspected === 'damaged') note = ' · ⚠️ فيه عيب، مااتضافش (' + esc(s.inspected_by || '') + ')';
    else if(s.state === 'arrived') note = ' · مستني سكان المخزن';
    var txt = s.text && ['requested', 'picked', 'transit'].indexOf(s.state) >= 0 ? '<div class="jx-muted">آخر تحديث من ' + w + ': <bdi>' + esc(s.text) + '</bdi></div>' : '';
    return '<div class="rt-ship ' + d[2] + '"><div class="rt-ship-h"><b>' + d[0] + ' ' + d[1] + '</b>' + note + '</div>'
      + '<div class="jx-muted"><bdi>' + w + '</bdi>' + (s.tracking_no ? ' · <bdi>' + esc(s.tracking_no) + '</bdi> <button type="button" class="jx-copy" data-rt="ship-copy" data-trk="' + esc(s.tracking_no) + '" title="نسخ رقم الشحنة">⧉</button>' : '')
      + (s.at ? ' · <bdi dir="rtl">' + esc(fmtDT(s.at)) + '</bdi>' : '') + (s.fee != null ? ' · ' + (s.fee_final ? 'اتكلفت ' : 'حوالي ') + num(Math.round(s.fee)) + ' ج' : '')
      + (s.items ? '<br>بياخد: ' + esc(s.items) : '') + (s.state === 'failed' && s.error ? '<br>' + esc(s.error) : '') + '</div>' + txt
      + (s.tracking_no && ['requested', 'picked', 'transit'].indexOf(s.state) >= 0 ? '<button type="button" class="jx-link" data-rt="ship-refresh" data-sid="' + esc(s.id) + '">↻ اسأل ' + w + ' دلوقتي</button>' : '') + '</div>';
  }).join('');
}
export function sbRefresh(id, btn, done){
  if(btn) btn.disabled = true;
  edgeCall('return-ship', { action: 'refresh', shipment_id: id }).then(function(r){
    if(btn) btn.disabled = false;
    toast(r.ok ? 'اتحدّثت من شركة الشحن' : r.message, r.ok ? 'ok' : 'er'); if(r.ok) done();
  });
}

// ── نافذة «اطلب مندوب» ───────────────────────────────────────────────
var st = null;   // { r, places, busy, gen, fee }
function el(){
  var bd = $id('sb-modal'); if(bd) return bd;
  bd = document.createElement('div'); bd.id = 'sb-modal'; bd.className = 'jt-bd';
  bd.innerHTML = '<div class="jt-box" role="dialog" aria-modal="true" aria-labelledby="sb-ttl">'
    + '<div class="jt-ttl" id="sb-ttl"></div><div class="jt-sub" id="sb-sub"></div><div class="jt-cod" id="sb-fee"></div>'
    + '<div class="jt-grid"><label>المحافظة<select class="fsel" id="sb-city"></select></label>'
    + '<label>المنطقة (اختار من القايمة)<input class="fsel" id="sb-dist" list="sb-dists" autocomplete="off" placeholder="اكتب أول حروفها"><datalist id="sb-dists"></datalist></label></div>'
    + '<label class="jt-note-lbl">العنوان بالتفصيل<textarea class="fsel" id="sb-addr" rows="2" maxlength="250"></textarea></label>'
    + '<div class="jt-grid sb-g2"><label>المندوب ياخد إيه<input class="fsel" id="sb-items" maxlength="200"></label>'
    + '<label>حجم الطرد<select class="fsel" id="sb-size"><option value="normal">عادي</option><option value="light_bulky">كبير وخفيف</option><option value="heavy_bulky">كبير وتقيل</option></select></label></div>'
    + '<label class="jt-note-lbl">ملاحظة للمندوب (اختياري)<textarea class="fsel" id="sb-note" rows="1" maxlength="300" placeholder="مثال: كلّمه قبل ما تنزل"></textarea></label>'
    + '<label class="jt-note-lbl">👁️ العميل هيشوف في صفحة المتابعة<textarea class="fsel" id="sb-pub" rows="3" maxlength="600"></textarea></label>'
    + '<div class="jt-err" id="sb-err" role="alert"></div>'
    + '<div class="dacts"><button type="button" class="abtn ok" id="sb-go">🚚 اطلب المندوب</button><button type="button" class="abtn" id="sb-x">إلغاء</button></div></div>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){ if(e.target === bd) close(); });
  $id('sb-x').addEventListener('click', close);
  $id('sb-go').addEventListener('click', submit);
  $id('sb-city').addEventListener('change', function(){ $id('sb-dist').value = ''; loadPlaces($id('sb-city').value); });
  $id('sb-size').addEventListener('change', loadFee);
  $id('sb-dist').addEventListener('focus', function(){ this.select(); });
  $id('sb-pub').addEventListener('input', function(){ if(st) st.pubTouched = true; });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && st) close(); });
  return bd;
}
function close(){ if(st && st.busy) return; st = null; var b = $id('sb-modal'); if(b) b.classList.remove('open'); }
function go(t, off){ var b = $id('sb-go'); b.textContent = t; b.disabled = !!off; }

export function openPickup(r, done){
  var bd = el(); st = { r: r, done: done, busy: false, gen: 0, fee: null, pubTouched: false };
  $id('sb-ttl').textContent = '🚚 مندوب Bosta ياخد المنتج · أوردر #' + r.order_uid;
  $id('sb-sub').textContent = (r.customer_name || '') + ' · ' + r.phone + '\nالمندوب بيروح للعميل ياخد المنتج ويرجّعه مخزننا. مش هيدفع للعميل ولا هياخد منه فلوس.';
  $id('sb-err').textContent = ''; $id('sb-note').value = ''; $id('sb-dist').value = ''; $id('sb-size').value = 'normal';
  $id('sb-items').value = r.product_name || ''; $id('sb-addr').value = r.address || '';
  $id('sb-fee').textContent = '⏳ بنسأل Bosta عن السعر…'; $id('sb-city').innerHTML = '<option value="">…</option>';
  bd.classList.add('open'); paintPub(); loadPlaces('');
}
function paintPub(){
  if(!st || st.pubTouched) return;
  var p = sbCustomerPays(st.r, st.fee);
  $id('sb-pub').value = 'طلبنا مندوب Bosta ياخد المنتج منك، وهيكلمك قبل ما ييجي. جهّز المنتج متغلف كويس بكل حاجته.'
    + (p ? ' مصاريف الشحن رايح جاي ' + p.sum + ' جنيه زي ما اتفقنا، وهتتخصم من المبلغ اللي هيرجعلك بعد الفحص.' : '');
}
function loadPlaces(cityId){
  var s = st, g = ++s.gen; go('⏳ بنحمّل المناطق…', true); $id('sb-err').textContent = '';
  edgeCall('return-ship', { action: 'places', request_id: s.r.id, city_id: cityId || undefined }).then(function(d){
    if(st !== s || g !== s.gen) return;
    if(!d.ok){ $id('sb-err').textContent = d.message; $id('sb-fee').textContent = ''; go('🚚 اطلب المندوب', true); return; }
    s.places = d;
    $id('sb-city').innerHTML = '<option value="">اختار المحافظة</option>' + d.cities.map(function(c){ return '<option value="' + esc(c.id) + '"' + (c.id === d.city_id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
    $id('sb-dists').innerHTML = d.districts.map(function(x){ return '<option value="' + esc(x.name) + '"></option>'; }).join('');
    var gs = d.districts.filter(function(x){ return x.id === d.district_id; })[0]; $id('sb-dist').value = gs ? gs.name : '';
    go('🚚 اطلب المندوب', !d.city_id); loadFee();
  });
}
function loadFee(){
  var s = st, c = $id('sb-city').value, z = $id('sb-size').value; if(!s) return;
  s.fee = null; paintPub();
  if(!c){ $id('sb-fee').textContent = 'اختار المحافظة عشان السعر يظهر'; return; }
  $id('sb-fee').textContent = '⏳ بنسأل Bosta عن السعر…';
  edgeCall('return-ship', { action: 'quote', city_id: c, size: z }).then(function(d){
    if(st !== s || $id('sb-city').value !== c || $id('sb-size').value !== z) return;
    if(!d.ok || !(d.fee > 0)){ $id('sb-fee').textContent = '⚠️ Bosta مارجّعتش السعر دلوقتي. الشحنة هتتحسب بسعرهم العادي.'; return; }
    s.fee = d.fee; var p = sbCustomerPays(s.r, d.fee);
    $id('sb-fee').textContent = 'سعر Bosta للشحنة دي: حوالي ' + num(Math.round(d.fee)) + ' ج\n'
      + (p ? 'الشحن على العميل رايح جاي: ' + (p.out ? p.out + ' رايح + ' + p.back + ' راجع = ' : '') + num(p.sum) + ' ج' + (p.out ? '' : ' (شحن الأوردر الأصلي مش متسجّل، زوّده)') + '. قوله المبلغ قبل ما تطلب المندوب. مابيدفعش حاجة دلوقتي، بيتخصم من فلوسه لما نحوّلها بعد الفحص.'
        : 'الشحن علينا (عيب أو غلط مننا).');
    paintPub();
  });
}
function submit(){
  var s = st, err = $id('sb-err'); if(!s || s.busy || !s.places) return;
  var name = $id('sb-dist').value.trim(), hit = s.places.districts.filter(function(x){ return x.name === name; })[0];
  var addr = $id('sb-addr').value.replace(/\s+/g, ' ').trim(), items = $id('sb-items').value.trim();
  if(!$id('sb-city').value){ err.textContent = 'اختار المحافظة'; return; }
  if(!hit){ err.textContent = 'اختار المنطقة من القايمة (Bosta مابتقبلش اسم مكتوب بإيدك)'; $id('sb-dist').focus(); return; }
  if(addr.length < 10){ err.textContent = 'العنوان قصير. كمّله عشان المندوب يوصل'; $id('sb-addr').focus(); return; }
  if(items.length < 2){ err.textContent = 'اكتب المندوب هياخد إيه'; $id('sb-items').focus(); return; }
  s.busy = true; err.textContent = ''; go('⏳ بنطلب المندوب…', true);
  edgeCall('return-ship', { action: 'create', request_id: s.r.id, city_id: $id('sb-city').value, district_id: hit.id, address: addr, size: $id('sb-size').value,
    items: items, note: $id('sb-note').value.trim(), public_note: $id('sb-pub').value.trim() }).then(function(d){
    s.busy = false;
    if(!d.ok){
      if(st === s){ err.textContent = d.lost ? 'النت فصل وإحنا مستنيين الرد. استنى دقيقة ودوس تاني، مش هيتطلب مرتين.' : d.message; go('🚚 اطلب المندوب', false); }
      if(d.error === 'exists' || d.error === 'bad_status' || d.lost) s.done();
      return;
    }
    if(st === s) close();
    toast('المندوب اتطلب ✓ رقم الشحنة ' + d.tracking_no, 'ok', 7000); s.done();
  });
}
