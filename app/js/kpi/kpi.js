// شاشة الصبح — البونص الجماعي + أرقام الموظف (v93 · 5 ديسمبر 2026 — طلب المالك)
//
// «عاوز شاشة الـKPI بتاع البونص الجماعي … يكون ظاهر لكل واحد فيهم ع جهازه الصبح» — جوّه سهل.
//
// - نداء واحد `kpi_board()`: السيرفر بيحسب العدّ والمتصفح بيحسب النسبة منه بس. كاش 10 دقايق (Egress —
//   قاعدة v82): مع الدخول و↻ وفتح النافذة — مفيش poll ولا ريل-تايم.
// - الدالة مش على السيرفر · الشاشة مقفولة للموظف · مفيش إعداد للمتجر = ولا عنصر بيبان (متوافقة الاتجاهين).
// - النافذة بتفتح لوحدها مرة في اليوم لكل مستخدم على الجهاز (`sahl_kpi_seen_<uid>` = يوم القاهرة من
//   السيرفر) والتاب ظاهرة ومن 6 الصبح — وبعدها من زرار «نسبة التسليم» في الشريط.
// - التاب المفتوحة من إمبارح: `rollCheck` (فحص محلي كل 5 دقايق ومع رجوع التاب) بيجيب اليوم الجديد بنداء واحد.
// - 🔴 المستويات والمبالغ والأسماء من السيرفر (`kpi_settings`) — مفيش رقم مكافأة محفور هنا.
// - 🔴 «الهدف اتحقق؟» بيتحسب بالأعداد الصحيحة (`kpiReached`) مش بالنسبة المقرّبة، والنسبة بتتعرض بالقطع
//   لتحت — «78.0%» ماتظهرش غير لو الهدف اتحقق فعلاً (دي أرقام ناس بتتحاسب عليها).
// - من غير فوكس على زرار ومن غير Enter: السكانر (صفحة المخزن) بيكتب Enter بعد كل بوليصة.

import { $id, esc } from '../core/dom.js';
import { num, stripBidi } from '../core/format.js';
import { sb } from '../core/supabase.js';
import { swallow } from '../core/log.js';
import { showModal } from '../core/modal.js';
import { currentUser } from '../auth/auth.js';
import { tourActive } from '../tour/tour.js';
import { attRefresh, attBind, attHolds, attAct, attKpiLine, attKpiCard, attKpiAdmin, attKpiFoot, initAtt } from '../att/att.js';

export var KPI_TTL_MS = 10 * 60 * 1000;      // عمر الكاش
export var KPI_OPEN_STALE_MS = 2 * 60 * 1000; // فتح النافذة بكاش أقدم من كده = جلب في الخلفية
export var KPI_MORNING_HOUR = 6;              // «شاشة الصبح» ماتفتحش لوحدها قبل 6 الصبح (القاهرة) — بعد نص الليل مش صبح
export var KPI_ROLL_TICK_MS = 5 * 60 * 1000;  // فحص محلي من غير شبكة: التاب مفتوحة من إمبارح واليوم اتغيّر؟
export var KPI_ROLL_RETRY_MS = 30 * 60 * 1000; // أقل مدة بين محاولتين جلب من الفحص ده (ونافذة مفتوحة أرقامها أقدم من كده بتتحدّث)
export var KPI_BUSY_MS = 60 * 1000;           // آخر ضغطة كيبورد من أقل من كده = الموظف بيكتب/بيضرب — الفتح التلقائي يستنى
export var KPI_TEAM_MIN = 30;                 // أقل عدد شحنات محسومة عشان الشهر الحالي يبقى في الواجهة
export var KPI_CLOSING_DAYS = 10;             // أول 10 أيام: الشهر اللي فات لسه بيتقفل وهو اللي في الواجهة
export var KPI_RESCUE_MIN = 20;
export var KPI_REPLY_MIN = 10;                // أقل عدد ردود عشان النسبة تتعرض

var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
var ORD_M = ['الأول', 'التاني', 'التالت', 'الرابع', 'الخامس'];
var ORD_F = ['الأولى', 'التانية', 'التالتة', 'الرابعة', 'الخامسة'];

var kpi = { uid: null, data: null, at: 0, off: false, gen: 0, flight: false, pending: false, busy: false, err: '', day: '', rollAt: 0, keyAt: 0 };

// ───────────────────────── منطق نقي (الهارنس بيستورده) ─────────────────────────

export function kpiMonthName(ymd){
  var m = parseInt(String(ymd || '').split('-')[1], 10);
  return AR_MONTHS[m - 1] || '';
}

function n0(v){ v = Number(v); return isFinite(v) && v > 0 ? v : 0; }

// النسبة من العدّ — null لو مفيش مقام
export function kpiRate(a, b){
  a = n0(a); b = n0(b);
  return (a + b) > 0 ? (a / (a + b)) * 100 : null;
}

// الهدف اتحقق؟ — بالأعداد (39 من 50 = 78% بالظبط، والقسمة العشرية ممكن تطلّعها 77.99999)
export function kpiReached(a, b, tierRate){
  a = n0(a); b = n0(b);
  if ((a + b) <= 0) return false;
  return a * 100 >= Number(tierRate) * (a + b) - 1e-9;
}

// العرض: خانة عشرية واحدة بالقطع لتحت
export function kpiPct(x){
  if (x == null || !isFinite(x)) return '—';
  return (Math.floor(x * 10 + 1e-9) / 10).toFixed(1) + '%';
}

function cleanTiers(tiers){
  return (Array.isArray(tiers) ? tiers : [])
    .map(function(t){ return { rate: Number(t && t.rate), amount: Number(t && t.amount) }; })
    .filter(function(t){ return isFinite(t.rate) && isFinite(t.amount) && t.rate > 0; })
    .sort(function(x, y){ return x.rate - y.rate; });
}

// حالة المستويات: got = فهرس أعلى مستوى اتحقق (-1 = ولا واحد) · next = اللي بعده · gap = الفرق بالنقط
export function kpiTierState(a, b, tiers){
  var ts = cleanTiers(tiers), rate = kpiRate(a, b), got = -1;
  for (var i = 0; i < ts.length; i++) if (kpiReached(a, b, ts[i].rate)) got = i;
  var next = (got + 1 < ts.length) ? ts[got + 1] : null;
  return { tiers: ts, rate: rate, got: got, next: next, gap: (next && rate != null) ? Math.max(next.rate - rate, 0) : null };
}

// «فاضل كام نقطة» — بالتقريب لفوق (ماتظهرش «0.0») وبالصيغة العربي
export function kpiPts(g){
  var v = Math.max(Math.ceil(Number(g) * 10 - 1e-9) / 10, 0.1);
  if (Math.abs(v - Math.round(v)) < 1e-9) {
    var n = Math.round(v);
    return n === 1 ? 'نقطة واحدة' : n === 2 ? 'نقطتين' : (n <= 10 ? n + ' نقط' : n + ' نقطة');
  }
  return v.toFixed(1) + ' نقطة';
}

export function kpiShips(n){
  n = Math.round(n0(n));
  return n === 1 ? 'شحنة واحدة' : n === 2 ? 'شحنتين' : (n >= 3 && n <= 10 ? num(n) + ' شحنات' : num(n) + ' شحنة');
}

function monthOf(x){
  x = x || {};
  return { start: x.start || '', delivered: n0(x.delivered), returned: n0(x.returned), open: n0(x.open), ships: n0(x.ships) };
}

// أنهي شهر في الواجهة: أول 10 أيام (أو لسه مفيش شحنات كفاية اتحسمت) = الشهر اللي بيتقفل — بعدها الشهر الحالي.
// 🔴 ليه بالأيام مش بـ«نص الشحنات اتحسم»: التسليم بيتحسم في يوم–3 والمرتجع بياخد أسبوع وأكتر، فنسبة أول الشهر
//    منفوخة دايماً (اتقاس 5 ديسمبر: 84 اتسلّم و11 رجع = «88.4%» و31 لسه في الطريق أغلبهم استثناءات).
export function kpiPickMonth(cur, prev, min, day){
  var c = monthOf(cur), p = monthOf(prev), cRes = c.delivered + c.returned, pRes = p.delivered + p.returned;
  var early = isFinite(day) && day >= 1 && day <= KPI_CLOSING_DAYS;
  if (pRes > 0 && (early || cRes < (min || 1))) return { main: 'prev', m: p, other: c };
  return { main: 'cur', m: c, other: p };
}

export function kpiDay(ymd){ return parseInt(String(ymd || '').split('-')[2], 10); }

// أقل تقدير: لو كل اللي في الطريق رجع
export function kpiWorst(m){
  var t = n0(m.delivered) + n0(m.returned) + n0(m.open);
  return t > 0 ? (n0(m.delivered) / t) * 100 : null;
}

// مقياس الشريط من المستويات نفسها: 78/80/85 → 70..88 (زي التصميم المعتمد)
export function kpiScale(tiers){
  var ts = cleanTiers(tiers);
  if (!ts.length) return { lo: 0, hi: 100 };
  var first = ts[0].rate, last = ts[ts.length - 1].rate, pad = Math.max(last - first, 5);
  return { lo: Math.max(Math.round(first - pad * 1.2), 0), hi: Math.min(Math.round(last + pad * 0.4), 100) };
}

export function kpiPos(x, sc){
  if (x == null || !isFinite(x) || sc.hi <= sc.lo) return 0;
  return Math.min(Math.max((x - sc.lo) / (sc.hi - sc.lo), 0), 1) * 100;
}

function egp(v){ return num(Math.round(Number(v) || 0)) + ' جنيه'; }

// '19:00' → «7:00 م»
export function kpiClock(hm){
  var p = String(hm || '').split(':'), h = parseInt(p[0], 10), m = parseInt(p[1], 10);
  if (!isFinite(h)) return '';
  var h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + (isFinite(m) && m < 10 ? '0' : '') + (isFinite(m) ? m : 0) + (h < 12 ? ' ص' : ' م');
}

function joinNames(a){
  a = (Array.isArray(a) ? a : []).filter(Boolean);
  return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(' و') + ' و' + a[a.length - 1];
}

// سطور كارت الفريق — مصدر واحد للنافذة وللهارنس
export function kpiTeamLines(st, closed){
  if (st.rate == null) return ['لسه مفيش شحنات اتحسمت.'];
  if (!st.tiers.length) return [];
  if (st.got < 0) return ['فاضل ' + kpiPts(st.gap) + ' على أول هدف.'];
  var t = st.tiers[st.got], pay = (closed ? 'الشهر قفل على كده: ' : 'لو الشهر قفل كده: ') + egp(t.amount) + ' لكل واحد.';
  if (!st.next) return ['أعلى هدف اتحقق. ' + pay];
  return ['الهدف ' + (ORD_M[st.got] || (st.got + 1)) + ' اتحقق. ' + pay,
          'فاضل ' + kpiPts(st.gap) + ' على هدف الـ ' + egp(st.next.amount) + '.'];
}

// سطور كارت شخصي (الرد · الإنقاذ): المبلغ بيتقسم على split
export function kpiPersonalLines(st, split, closed){
  split = Math.max(Math.round(Number(split) || 1), 1);
  function share(t){ return split > 1 ? egp(t.amount / split) + ' لكل واحد' : egp(t.amount); }
  if (st.rate == null || !st.tiers.length) return [];
  if (st.got < 0) return ['فاضل ' + kpiPts(st.gap) + ' على أول درجة: ' + share(st.next) + '.'];
  var t = st.tiers[st.got], pay = (closed ? 'الشهر قفل على كده: ' : 'لو الشهر قفل كده: ') + share(t) + '.';
  if (!st.next) return ['أعلى درجة اتحققت. ' + pay];
  return ['الدرجة ' + (ORD_F[st.got] || (st.got + 1)) + ' اتحققت. ' + pay,
          'فاضل ' + kpiPts(st.gap) + ' على درجة الـ ' + share(st.next) + '.'];
}

// شرط مكافأة الإنقاذ: التعامل مع الاستثناء في معاده
export function kpiHandle(h){
  h = h || {};
  var tot = n0(h.in_shift) + n0(h.off_due), ok = n0(h.in_1h) + n0(h.off_ok), min = Number(h.min);
  if (!isFinite(min)) min = 90;
  return { total: tot, ok: ok, rate: tot > 0 ? (ok / tot) * 100 : null, min: min, pass: tot > 0 ? kpiReached(ok, tot - ok, min) : null };
}

// رقم الشريط (الزرار): نسبة الشهر اللي في الواجهة
export function kpiChipState(d){
  if (!d || !d.team) return null;
  var pick = kpiPickMonth(d.team.cur, d.team.prev, KPI_TEAM_MIN, kpiDay(d.today));
  var rate = kpiRate(pick.m.delivered, pick.m.returned);
  return { text: kpiPct(rate), month: kpiMonthName(pick.m.start), main: pick.main };
}

// ───────────────────────── الرسم ─────────────────────────

function barHtml(rate, tiers, got){
  var sc = kpiScale(tiers), ts = cleanTiers(tiers), w = rate == null ? 0 : Math.max(kpiPos(rate, sc), 2);
  // 🔴 المواضع بـ`right` الفيزيائي مش `inset-inline-start`: اللوحة RTL دايماً، والخاصية المنطقية على عنصر عليه
  //    dir="ltr" بتتحسب من الشمال — التسميات كانت بتطلع معكوسة عن العلامات (اتشافت في أول لقطة).
  var h = '<div class="kpi-bar"><div class="kpi-fill" style="width:' + w.toFixed(1) + '%"></div>';
  ts.forEach(function(t, i){ h += '<i class="kpi-tick' + (i <= got ? ' on' : '') + '" style="right:' + kpiPos(t.rate, sc).toFixed(1) + '%"></i>'; });
  h += '</div><div class="kpi-ticks">';
  ts.forEach(function(t){ h += '<i style="right:' + kpiPos(t.rate, sc).toFixed(1) + '%"><span dir="ltr">' + esc(String(t.rate)) + '%</span></i>'; });
  return h + '</div>';
}

// الرقم الكبير — النقطة العشرية في خط المونو واخدة عرض رقم كامل، فبتتضيّق (CSS)
function bigHtml(pctText){
  return esc(pctText).replace('.', '<span class="kpi-dot">.</span>');
}

function tiersHtml(st, split, sm){
  split = Math.max(Math.round(Number(split) || 1), 1);
  if (!st.tiers.length) return '';
  var h = '<div class="kpi-tiers' + (sm ? ' sm' : '') + '" style="grid-template-columns:repeat(' + st.tiers.length + ',minmax(0,1fr))">';
  st.tiers.forEach(function(t, i){
    h += '<div class="kpi-tier' + (i <= st.got ? ' on' : '') + (i === st.got ? ' top' : '') + '">'
      + '<div class="kpi-tier-r">عند <span dir="ltr">' + esc(String(t.rate)) + '%</span></div>'
      + '<div class="kpi-tier-a">' + esc(egp(t.amount / split)) + '</div></div>';
  });
  return h + '</div>';
}

function linesHtml(lines){
  return lines.map(function(l, i){ return '<div class="kpi-line' + (i === 0 ? ' first' : '') + '">' + esc(l) + '</div>'; }).join('');
}

function statsHtml(m){
  return '<div class="kpi-stats">'
    + '<div class="g"><span>اتسلّم</span><b dir="ltr">' + num(m.delivered) + '</b></div>'
    + '<div class="r"><span>اترجع</span><b dir="ltr">' + num(m.returned) + '</b></div>'
    + '<div class="b"><span>في الطريق</span><b dir="ltr">' + num(m.open) + '</b></div></div>';
}

function chipSvg(){
  return '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>';
}

function teamCardHtml(team, day){
  team = team || {};
  var pick = kpiPickMonth(team.cur, team.prev, KPI_TEAM_MIN, day), m = pick.m, o = pick.other;
  var st = kpiTierState(m.delivered, m.returned, team.tiers);
  var closing = pick.main === 'prev', closed = closing && m.open === 0;
  var mn = kpiMonthName(m.start), on = kpiMonthName(o.start);
  var title = closing ? (mn + (closed ? ' اتقفل على' : ' بيتقفل على')) : ('نسبة تسليم ' + mn + ' لحد النهارده');
  var side = closing ? (closed ? 'كل الشحنات اتحسمت' : 'فاضل ' + kpiShips(m.open) + ' في الطريق')
    : ('اتحسم ' + num(m.delivered + m.returned) + ' من ' + num(m.delivered + m.returned + m.open) + ' شحنة');
  var h = '<div class="kpi-card" id="kpi-team">'
    + '<div class="kpi-card-top"><span class="kpi-card-t" id="kpi-team-title">' + esc(title) + '</span><span class="kpi-card-s">' + esc(side) + '</span></div>'
    + '<div class="kpi-big" dir="ltr" id="kpi-team-rate">' + bigHtml(kpiPct(st.rate)) + '</div>'
    + barHtml(st.rate, team.tiers, st.got) + tiersHtml(st, 1)
    + '<div class="kpi-msg" id="kpi-team-msg">' + linesHtml(kpiTeamLines(st, closed)) + '</div>';
  // الشهر الحالي لسه فيه شحنات في الطريق = النسبة ممكن تنزل — «على أقل تقدير» جنبها دايماً
  if (!closing && m.open > 0 && st.rate != null)
    h += '<div class="kpi-note" id="kpi-team-low">على أقل تقدير (لو كل اللي في الطريق رجع): <b dir="ltr">' + esc(kpiPct(kpiWorst(m))) + '</b></div>';
  h += '</div>';
  // كارت العدّ: الشهر الجديد وهو لسه في أوله — أو تفاصيل الشهر اللي في الواجهة
  h += '<div class="kpi-card sub" id="kpi-team-sub">';
  if (closing) {
    h += '<span class="kpi-card-t">' + esc(on) + ' لسه في أوله</span>' + statsHtml(o);
  } else {
    h += '<span class="kpi-card-t">' + esc(mn) + ' لحد النهارده</span>' + statsHtml(m);
    var pr = kpiRate(o.delivered, o.returned);
    if (pr != null) h += '<div class="kpi-note">' + esc(on + (o.open > 0 ? ' بيتقفل على ' : ' اتقفل على ')) + '<b dir="ltr">' + esc(kpiPct(pr)) + '</b></div>';
  }
  h += '</div>';
  var y = team.yday || {};
  h += '<div class="kpi-yday" id="kpi-yday"><span class="t">امبارح</span><span class="g">اتسلّم <b dir="ltr">' + num(n0(y.delivered)) + '</b></span><span class="r">اترجع <b dir="ltr">' + num(n0(y.returned)) + '</b></span></div>';
  return h;
}

function tagHtml(names, mine){
  var s = joinNames(names);
  if (!s) return '';
  return '<span class="kpi-tag gray">' + esc(mine ? 'مشتركة مع ' + s : s) + '</span>';
}

function replyCardHtml(rp, month){
  var n = n0(rp.n), hit = n0(rp.hit), split = Math.max(Math.round(Number(rp.split) || 1), 1);
  var enough = n >= KPI_REPLY_MIN;
  var st = kpiTierState(enough ? hit : 0, enough ? n - hit : 0, rp.tiers);
  var w = rp.window || {};
  var h = '<div class="kpi-card" id="kpi-reply">'
    + '<div class="kpi-card-top"><span class="kpi-card-t">سرعة الرد على الواتساب</span>' + tagHtml(rp.team, rp.mine === true) + '</div>'
    + '<div class="kpi-big sm" dir="ltr" id="kpi-reply-rate">' + bigHtml(kpiPct(st.rate)) + '</div>'
    + barHtml(st.rate, rp.tiers, st.got) + tiersHtml(st, split, true)
    + '<div class="kpi-msg">';
  if (!enough) h += '<div class="kpi-line first">لسه مفيش ردود كفاية في ' + esc(month) + ' عشان النسبة تتحسب.</div>';
  else h += '<div class="kpi-line first">' + esc(month) + ' لحد دلوقتي: اترد على ' + num(hit) + ' من ' + num(n) + ' عميل في أقل من 10 دقايق.</div>' + linesHtml(kpiPersonalLines(st, split, false)).replace('kpi-line first', 'kpi-line');
  h += '</div>';
  var bits = [], y = rp.yday || {}, t = rp.today || {};
  if (n0(y.n) > 0) bits.push('امبارح: ' + num(n0(y.hit)) + ' من ' + num(n0(y.n)));
  if (n0(t.n) > 0) bits.push('النهارده: ' + num(n0(t.hit)) + ' من ' + num(n0(t.n)));
  if (bits.length) h += '<div class="kpi-note">' + esc(bits.join(' · ')) + '</div>';
  h += '<div class="kpi-fine">بيتحسب من ' + esc(kpiClock(w.from)) + ' لحد ' + esc(kpiClock(w.to)) + ' — الجمعة ورسايل الشكر مش محسوبة.</div></div>';
  return h;
}

function rescueCardHtml(rs, day){
  var pick = kpiPickMonth(rs.cur, rs.prev, KPI_RESCUE_MIN, day), m = pick.m, o = pick.other;
  var st = kpiTierState(m.delivered, m.returned, rs.tiers);
  var closing = pick.main === 'prev', closed = closing && m.open === 0;
  var mn = kpiMonthName(m.start), on = kpiMonthName(o.start);
  var h = '<div class="kpi-card" id="kpi-rescue">'
    + '<div class="kpi-card-top"><span class="kpi-card-t">إنقاذ الاستثناءات</span>'
    + (rs.mine === true ? '<span class="kpi-card-s">' + esc(mn + (closing ? '' : ' لحد دلوقتي')) + '</span>' : tagHtml(rs.team, false)) + '</div>'
    + '<div class="kpi-big sm" dir="ltr" id="kpi-rescue-rate">' + bigHtml(kpiPct(st.rate)) + '</div>'
    + barHtml(st.rate, rs.tiers, st.got) + tiersHtml(st, 1, true)
    + '<div class="kpi-msg">';
  if (st.rate == null) h += '<div class="kpi-line first">لسه مفيش استثناءات اتحسمت.</div>';
  else h += '<div class="kpi-line first">' + esc(mn) + ': من ' + kpiShips(m.delivered + m.returned) + ' عليها استثناء واتحسمت، اتسلّم ' + num(m.delivered) + '.</div>'
    + linesHtml(kpiPersonalLines(st, 1, closed)).replace('kpi-line first', 'kpi-line');
  h += '</div>';
  // 🔴 شرط التعامل بيتحسب على السيرفر للشهر **الحالي** بس (`handle`) — حتى لو الكارت عارض الشهر اللي بيتقفل.
  //    فالسطر بيقول اسم الشهر صراحةً: «دلوقتي» لوحدها تحت أرقام نوفمبر كانت هتتقري على إنها بتاعة نوفمبر.
  var hd = kpiHandle(rs.handle);
  if (hd.rate != null) {
    h += '<div class="kpi-cond ' + (hd.pass ? 'ok' : 'bad') + '" id="kpi-cond">شرط المكافأة: التعامل مع <span dir="ltr">' + esc(String(hd.min)) + '%</span> من الاستثناءات في معادها — '
      + esc(kpiMonthName(rs.cur.start)) + ' لحد دلوقتي: <b dir="ltr">' + esc(kpiPct(hd.rate)) + '</b> (' + num(hd.ok) + ' من ' + num(hd.total) + ').</div>';
  }
  if (closing && (o.delivered + o.returned + o.open) > 0)
    h += '<div class="kpi-note">' + esc(on) + ' لحد دلوقتي: اتسلّم ' + num(o.delivered) + ' · رجع ' + num(o.returned) + ' · لسه مفتوح ' + num(o.open) + '</div>';
  h += '<div class="kpi-fine">معاد التعامل: ساعة لو الاستثناء جه في وقت الشغل، وقبل آخر يوم الشغل اللي بعده لو جه بالليل أو الجمعة.</div></div>';
  return h;
}

function greetHtml(d){
  var hr = 9;
  try { hr = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }).format(new Date(d.now)), 10); } catch (e) { hr = 9; }
  if (!isFinite(hr)) hr = 9;
  return (hr < 12 ? 'صباح الخير' : 'مساء الخير') + ' يا ' + (d.name || '');
}

function updText(d){
  try { return 'آخر تحديث ' + stripBidi(new Date(d.now).toLocaleTimeString('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' })); }
  catch (e) { return ''; }
}

function footHtml(d){
  var h = '<div class="kpi-foot">';
  if (d.is_admin) {
    h += '<div class="kpi-admin" id="kpi-admin"><span>' + (d.enabled ? '✅ الفريق شايف الشاشة دي.' : '🔒 الشاشة دي مقفولة للفريق — انت بس اللي شايفها.') + '</span>'
      + '<button type="button" class="kpi-toggle" id="kpi-toggle" data-on="' + (d.enabled ? '0' : '1') + '">' + (d.enabled ? 'اقفلها' : 'افتحها للفريق') + '</button>'
      + attKpiAdmin()            // «👥 الحضور» (v94)
      + (kpi.err ? '<span class="kpi-err">' + esc(kpi.err) + '</span>' : '') + '</div>';
  } else {
    var af = attKpiFoot();       // موظف على كمبيوتر: اعتماد الجهاز كجهاز شركة (v94)
    if (af) h += '<div class="kpi-admin">' + af + '</div>';
  }
  h += '<span class="kpi-upd" id="kpi-upd">' + esc(updText(d)) + '</span>'
    + '<button type="button" class="kpi-go" id="kpi-go">يلا نبدأ</button></div>';
  return h;
}

function boxHtml(d){
  var personal = '', mon = kpiMonthName(d.reply && d.reply.start ? d.reply.start : (d.today || ''));
  if (d.reply) personal += replyCardHtml(d.reply, mon);
  if (d.rescue) personal += rescueCardHtml(d.rescue, kpiDay(d.today));
  personal += attKpiCard();      // كارت «المواعيد» (v94) — فاضي لو الحضور مش متفعّل على الموظف
  var h = '<div class="kpi-scroll" id="kpi-scroll"><div class="kpi-head"><div><h2 id="kpi-title">' + esc(greetHtml(d)) + '</h2>'
    + '<p class="kpi-sub">' + (d.is_admin ? 'ده موقف الفريق وأرقام الموظفين النهارده.' : 'ده موقف الفريق وموقفك انت النهارده.') + '</p></div>'
    + '<div class="kpi-tags">' + (d.trial ? '<span class="kpi-tag blue" title="الأرقام للمتابعة بس — لسه مفيش صرف ولا خصم">شهر تجربة</span>' : '')
    + '<button type="button" class="kpi-x" id="kpi-x" aria-label="قفل">✕</button></div></div>'
    + attKpiLine()               // «حضورك اتسجل 10:52، في الميعاد» (v94)
    + '<div class="kpi-cols' + (personal ? '' : ' one') + '">'
    + '<div class="kpi-col"><div class="kpi-h">الفريق كله</div>' + teamCardHtml(d.team, kpiDay(d.today)) + '</div>'
    + (personal ? '<div class="kpi-col"><div class="kpi-h">' + (d.is_admin ? 'أرقام الموظفين' : 'أرقامك انت') + '</div>' + personal + '</div>' : '')
    + '</div>';
  if (d.trial) h += '<div class="kpi-trial">شهر تجربة: الأرقام دي للمتابعة بس — لسه مفيش صرف ولا خصم.</div>';
  return h + '</div>' + footHtml(d);
}

// ───────────────────────── النافذة والزرار ─────────────────────────

// يوم وساعة القاهرة لوقت معيّن — null لو Intl وقع (ساعتها مفيش فتح بعد نص الليل ولا متابعة لتغيّر اليوم)
export function kpiCairo(ms){
  try {
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
    var o = {};
    parts.forEach(function(x){ o[x.type] = x.value; });
    var h = parseInt(o.hour, 10);
    if (!o.year || !o.month || !o.day || !isFinite(h)) return null;
    return { day: o.year + '-' + o.month + '-' + o.day, hour: h % 24 };
  } catch (e) { return null; }
}
// «دلوقتي» بساعة السيرفر: وقت آخر رد + اللي عدّى من ساعتها على الجهاز — ساعة جهاز غلط ماتبوّظش «النهارده»
function nowMs(){
  var d = kpi.data, t = d && d.now ? Date.parse(d.now) : NaN;
  return isFinite(t) && kpi.at ? t + (Date.now() - kpi.at) : Date.now();
}

function seenKey(){ return 'sahl_kpi_seen_' + (kpi.uid || ''); }
function seenToday(d){ try { return localStorage.getItem(seenKey()) === String(d.today || ''); } catch (e) { return false; } }
function markSeen(d){ try { if (d && d.today) localStorage.setItem(seenKey(), String(d.today)); } catch (e) { swallow('kpi/markSeen', e); } }

function isOpen(){ var bd = $id('kpi-bd'); return !!(bd && bd.classList.contains('open')); }

function build(){
  if ($id('kpi-bd')) return;
  var bd = document.createElement('div');
  bd.className = 'kpi-bd';
  bd.id = 'kpi-bd';
  bd.innerHTML = '<section class="kpi-box" id="kpi-box" role="dialog" aria-modal="true" aria-labelledby="kpi-title" tabindex="-1"></section>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){
    var t = e.target;
    if (t === bd) { kpiClose(); return; }
    var b = t && t.closest ? t.closest('button') : null;
    if (!b) return;
    if (b.id === 'kpi-go' || b.id === 'kpi-x') kpiClose();
    else if (b.id === 'kpi-toggle') toggleAsk(b.getAttribute('data-on') === '1');
    else if (b.getAttribute('data-att')) attAct(b.getAttribute('data-att'));
  });
  // Esc بيقفل النافذة دي بس (capture على window — زي نافذة سبب الإلغاء). مودال التأكيد فوقها بيتقفل بزراره.
  window.addEventListener('keydown', function(e){
    if (e.key !== 'Escape' || !isOpen()) return;
    var cm = $id('cmodal-backdrop');
    if (cm && cm.style.display !== 'none' && cm.style.display !== '') return;
    // ورقة الحضور / نافذة الأدمن فوقها: Esc بتاعهم هما (الهاندلر ده متسجّل قبلهم على نفس الـwindow فبيشتغل الأول)
    if (document.querySelector('.att-bd.open, .attm-bd.open')) return;
    e.stopPropagation(); kpiClose();
  }, true);
}

function render(){
  var box = $id('kpi-box');
  if (!box || !kpi.data) return;
  var old = $id('kpi-scroll'), sc = old ? old.scrollTop : 0;
  box.innerHTML = boxHtml(kpi.data);
  var now = $id('kpi-scroll');
  if (now) now.scrollTop = sc;
}

function renderChip(){
  var chip = $id('kpi-chip'), d = kpi.data;
  var show = !!(d && d.ok && d.configured !== false && d.team && (d.enabled || d.is_admin));
  if (!show) { if (chip) chip.remove(); return; }
  var tr = document.querySelector('.topbar .tright');
  if (!tr) return;
  if (!chip) {
    chip = document.createElement('button');
    chip.type = 'button';
    chip.id = 'kpi-chip';
    chip.className = 'kpi-chip';
    chip.addEventListener('click', function(){ kpiOpen(false); });
    tr.insertBefore(chip, tr.firstChild);
  }
  var cs = kpiChipState(d) || { text: '—', month: '' };
  chip.classList.toggle('off', !!(d.is_admin && !d.enabled));
  chip.title = 'نسبة تسليم ' + cs.month + (d.is_admin && !d.enabled ? ' — الشاشة مقفولة للفريق' : '') + ' · اضغط للتفاصيل';
  chip.innerHTML = chipSvg() + '<span class="kpi-chip-l">نسبة التسليم</span><b dir="ltr">' + bigHtml(cs.text) + '</b>';
}

export function kpiOpen(auto){
  var d = kpi.data;
  if (!d || !d.team) return;
  build();
  kpi.err = '';
  render();
  var bd = $id('kpi-bd');
  bd.classList.add('open');
  var box = $id('kpi-box'), scr = $id('kpi-scroll');
  if (scr) scr.scrollTop = 0;
  try { box.focus({ preventScroll: true }); } catch (e) { swallow('kpi/focus', e); }
  markSeen(d);
  // فتح بالزرار وكاش قديم = أرقام جديدة في الخلفية (النافذة بتترسم تاني لما توصل)
  if (!auto && Date.now() - kpi.at > KPI_OPEN_STALE_MS) kpiRefresh(true);
}

export function kpiClose(){
  var bd = $id('kpi-bd');
  if (bd) bd.classList.remove('open');
  kpi.pending = false;
}

function tourUp(){
  if (tourActive) return true;
  var c = $id('tour-center');
  return !!(c && c.style.display && c.style.display !== 'none');
}

// الموظف مشغول؟ (نافذة تانية مفتوحة · لسه بيكتب أو بيضرب سكانر) — النافذة ماتفتحش لوحدها فوق شغله ولا تخطف الفوكس
// من خانة بيكتب فيها: بتستنى (`pending`) والفحص الجاي (`rollCheck` — فوكس · رجوع التاب · كل 5 دقايق) بيفتحها.
// وقت تحميل الصفحة مفيش نافذة ولا ضغطة (والدخول بحساب بيصفّر `keyAt`) فالفتح بيبقى فوري زي ما هو.
function userBusy(){
  try {
    if (document.querySelector('.ovl.open, .jt-bd.open, .rcv-bd, .wh-unk-bd, .att-bd.open, .attm-bd.open')) return true;   // `.rcv-bd`/`.wh-unk-bd` بيتشالوا من الـDOM لما يتقفلوا
    var cm = $id('cmodal-backdrop');
    if (cm && cm.style.display && cm.style.display !== 'none') return true;
  } catch (e) { swallow('kpi/busy', e); }
  return !!(kpi.keyAt && Date.now() - kpi.keyAt < KPI_BUSY_MS);
}

// الفتح التلقائي: مرة في اليوم · الشاشة مفتوحة للفريق · التاب ظاهرة · مفيش جولة · من 6 الصبح · الموظف مش مشغول
function maybeAuto(){
  var d = kpi.data;
  if (!d || !d.ok || !d.enabled || !d.team || isOpen() || tourUp() || seenToday(d)) { kpi.pending = false; return; }
  // بعد نص الليل ولسه مش صبح (المالك شغّال بالليل · جهاز سايبينه مفتوح) = ماتفتحش — `rollCheck` بيفتحها بعد 6
  var c = kpiCairo(nowMs());
  if (c && c.hour < KPI_MORNING_HOUR) { kpi.pending = false; return; }
  // ورقة تسجيل الحضور (v94) ليها الأولوية: لسه بتتقري أو مفتوحة = نستنى — وهي بتنادي `kick` لما تخلص
  if (document.hidden || userBusy() || attHolds()) { kpi.pending = true; return; }
  kpi.pending = false;
  kpiOpen(true);
}

// 🔴 التاب اللي بتفضل مفتوحة من إمبارح (المحادثات والسكانر مفتوحين طول اليوم): `loadAll` مابتتنادهاش تاني، فمن غير
//    الفحص ده الشاشة عمرها ما كانت هتفتح «الصبح» غير بعد ريلود. فحص **محلي** (من غير شبكة) كل 5 دقايق ومع رجوع
//    التاب/الفوكس: اليوم اتغيّر = نداء واحد لليوم الجديد (والنافذة بتفتح منه) · نفس اليوم ولسه ماتشافتش وعدّت 6
//    الصبح = بتفتح. مش poll: نداء في اليوم لكل تاب، ومحاولة تانية بعد نص ساعة بس لو اللي قبلها وقعت.
function rollCheck(){
  var d = kpi.data;
  if (!d || d.ok !== true || d.configured === false || kpi.off || kpi.flight || document.hidden || tourActive) return;
  var now = Date.now(), c = kpiCairo(nowMs());
  if (!c) return;
  var canFetch = now - kpi.rollAt >= KPI_ROLL_RETRY_MS;
  // النافذة مفتوحة وأرقامها قديمة (فتحت لوحدها بدري والموظف لسه جاي) = تتحدّث وهي مفتوحة
  if (isOpen()) {
    if ((c.day !== kpi.day || now - kpi.at > KPI_ROLL_RETRY_MS) && canFetch) { kpi.rollAt = now; kpiRefresh(true); }
    return;
  }
  if (c.hour < KPI_MORNING_HOUR) return;
  if (c.day !== kpi.day) { if (canFetch) { kpi.rollAt = now; kpiRefresh(true); } return; }
  if (!d.enabled || !d.team || tourUp() || seenToday(d)) return;
  if (now - kpi.at > KPI_ROLL_RETRY_MS) { if (canFetch) { kpi.rollAt = now; kpiRefresh(true); } }
  else maybeAuto();
}

function toggleAsk(on){
  if (kpi.busy) return;
  showModal({
    icon: on ? '👀' : '🔒',
    title: on ? 'تفتح الشاشة للفريق؟' : 'تقفل الشاشة على الفريق؟',
    sub: on ? 'كل موظف هيشوف نسبة تسليم الفريق وأرقامه هو أول ما يفتح سهل كل يوم، وزرار «نسبة التسليم» هيبان عنده فوق.'
            : 'الموظفين مش هيشوفوا النافذة ولا الزرار. انت هتفضل شايفها.',
    okLabel: on ? 'افتحها' : 'اقفلها',
    onOk: function(){ toggleDo(on); }
  });
}

function toggleDo(on){
  if (kpi.busy || !sb) return;
  kpi.busy = true; kpi.err = '';
  var uid = kpi.uid;
  sb.rpc('kpi_set_enabled', { p_on: !!on }).then(function(r){
    kpi.busy = false;
    if (kpi.uid !== uid || !kpi.data) return;
    var res = r && r.data;
    if (r && r.error || !res || res.ok !== true) {
      kpi.err = res && res.error === 'admin_only' ? 'الصلاحية دي للأدمن بس.' : 'ماتحفظش — جرّب تاني.';
    } else {
      kpi.data.enabled = res.enabled === true;
    }
    render(); renderChip();
  }, function(e){
    kpi.busy = false; kpi.err = 'ماتحفظش — جرّب تاني.';
    swallow('kpi/toggle', e);
    if (kpi.uid === uid) render();
  });
}

function missingFn(err){
  if (!err) return false;
  var c = String(err.code || ''), m = String(err.message || '');
  return c === 'PGRST202' || c === '42883' || c === '404' || m.indexOf('kpi_board') >= 0;
}

// بيتنادى من loadAll (بعد الدخول ومع كل ↻). force = تخطّي الكاش.
export function kpiRefresh(force){
  if (!sb || !currentUser || !currentUser.id || tourActive) return;
  if (kpi.uid !== currentUser.id) {
    kpi = { uid: currentUser.id, data: null, at: 0, off: false, gen: kpi.gen + 1, flight: false, pending: false, busy: false, err: '', day: '', rollAt: 0, keyAt: 0 };
    renderChip(); kpiClose();
  }
  attRefresh(!!force);           // الحضور (v94) — نداء لوحده بكاشه، ومش مربوط بإن `kpi_board` موجودة
  if (kpi.off) return;
  if (!force && kpi.data && Date.now() - kpi.at < KPI_TTL_MS) { renderChip(); maybeAuto(); return; }
  if (kpi.flight) return;
  kpi.flight = true;
  var gen = kpi.gen, uid = kpi.uid, q;
  // النداء ده آخر سطر في loadAll — أي رمية منه (حتى متزامنة) ماينفعش تسيب `flight` معلّق ولا توصل لمسار التحميل
  try { q = sb.rpc('kpi_board'); } catch (e) { kpi.flight = false; swallow('kpi/refresh', e); return; }
  Promise.resolve(q).then(function(r){
    if (gen !== kpi.gen || uid !== kpi.uid) return;
    kpi.flight = false;
    if (r && r.error) { if (missingFn(r.error)) kpi.off = true; return; }
    var d = r && r.data;
    if (!d || d.ok !== true) { kpi.data = null; kpi.at = Date.now(); renderChip(); kpiClose(); return; }
    kpi.data = d; kpi.at = Date.now();
    // يوم الرد ده (من السيرفر، أو من ساعة الجهاز لو الرد من غير أرقام — موظف والشاشة مقفولة) — `rollCheck` بيقارن بيه
    var cd = kpiCairo(Date.now());
    kpi.day = String(d.today || (cd ? cd.day : '') || '');
    renderChip();
    if (!(d.enabled || d.is_admin) || !d.team) { kpiClose(); return; }
    // النافذة مفتوحة وقدام الموظف والأرقام اتجددت (حتى ليوم جديد) = اتشافت — ماتفتحش تاني بعد ما يقفلها
    if (isOpen()) { render(); if (!document.hidden) markSeen(d); } else maybeAuto();
  }, function(e){
    if (gen === kpi.gen) kpi.flight = false;
    swallow('kpi/refresh', e);
  });
}

export function initKpi(){
  attBind({
    rerender: function(){ if (isOpen()) render(); },
    openKpi: function(){ kpiOpen(true); },
    kick: function(){ if (kpi.pending) maybeAuto(); },
    busy: userBusy
  });
  initAtt();
  // التاب كانت في الخلفية وقت التحميل = النافذة بتستنى لحد ما تبان
  document.addEventListener('visibilitychange', function(){
    if (document.hidden) return;
    if (kpi.pending) maybeAuto();
    rollCheck();
  });
  window.addEventListener('focus', rollCheck);
  setInterval(rollCheck, KPI_ROLL_TICK_MS);
  window.addEventListener('keydown', function(){ kpi.keyAt = Date.now(); }, true);
  // تاب تانية عرضت النافذة النهارده = دي ماتعرضهاش تاني
  window.addEventListener('storage', function(e){
    if (e && e.key === seenKey() && kpi.pending && kpi.data && seenToday(kpi.data)) kpi.pending = false;
  });
}

// للهارنس بس
export function kpiDebugState(){ return { uid: kpi.uid, at: kpi.at, off: kpi.off, pending: kpi.pending, has: !!kpi.data, open: isOpen(), day: kpi.day, rollAt: kpi.rollAt }; }
