// بلاغ المالك (30 نوفمبر — v91): العميل داس «4 دور مدور» بالغلط وهو عايز «5 دور مربع». الموظف عدّل
// الأوردر، و«خصائص المنتج» فضلت «4 أدوار مدور» — اتطبعت في البوليصة والتغليف اتلغبط، والجرد اتخصم غلط.
//
// السبب: الخصائص نص من الموقع (manufacturer_note / var) والمحرر بيحفظ product_name والسعر بس.
// الحل: قايمة «الخاصية» جنب المنتج (مراية لقايمة المنتج — اختيار خاصية = اسم البنت «أم — لابل») +
// السيرفر (save_order_products) بيشيل خصائص الموقع لما السطر اللي بتوصفه يتبدّل.
//
// اللي بيتأكد هنا (الستب — من غير أي شبكة · منطق السيرفر نفسه اتجرّب بترانزاكشن راجعة على الحي):
//  1) الفتح: القايمة بتظهر جنب المنتج اللي ليه خصائص وبتفتح على اختيار العميل (order_variant_hint —
//     نداء واحد) · قايمة المنتج لسه على الأم · مفيش «تعديل» وهمي (الشحن مش مقفول) · الحفظ من غير لمسة
//     مابيغيّرش الاسم
//  2) تغيير الخاصية: قايمة المنتج بتتحوّل لاسم البنت · السعر = سعر الخاصية · الحفظ بيبعت الاسم والسعر
//     الجداد · سطر «خصائص المنتج» القديم بيختفي بعد رد السيرفر والشارة بتتشال من الأوردر
//  3) تعديل سعر بس والخاصية تلقائية: الاسم بيتثبّت بالخاصية (السكانر بيتجاهل خصائص الموقع بعد أي تعديل)
//     وأسعار السطور بتمشي مع الاسم الجديد
//  4) مالوش حل (اللون مش في المخزون): «زي ما العميل طلب: …» — مفيش تثبيت ومفيش تحذير
//  5) منتج تاني بخصائص من غير اختيار: «— اختار الخاصية —» بلون التحذير · الاختيار بيظبط الاسم والسعر
//  6) منتج من غير خصائص: مفيش قايمة · أوردر الخاصية في اسمه أصلاً: القايمة على أخواتها ومفيش نداء
//  7) بوليصة J&T: مفيش نداء ومفيش تثبيت — تصحيح الإجمالي لمبلغ J&T بيتبعت بالاسم المحفوظ بالحرف
//  8) أوردر تاني بنفس المنتج: كل واحد على خاصيته هو
//  9) سيرفر قبل الـmigration (الرد من غير العمودين): مفيش حاجة بتتغيّر ولا بتقع
// 10) تنبيه السعر (مش قفل): الموظف كتب سعر خاصية تانية وساب الخاصية (عادة «سلم معدني 3 دور بسعر الـ4») =
//     رسالة باسم الخاصية + القايمة بلون التحذير · سعر خاصيتين = مفيش تنبيه · سعر تاني = مفيش تنبيه
// 11) المعايرات: شيل التثبيت · التثبيت على المقفول · البصمة بتشوف التلقائي · الخصائص القديمة
//     مابتتشالش من الشاشة · من غير تنبيه السعر — كل واحدة لازم توقّع فحصها
import { chromium } from 'playwright';
import fs from 'fs';

const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const URL_ = process.env.APP_URL || 'http://127.0.0.1:8899/index.html';
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if(!c) bad++; };
const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

const T = 't-test-1';
const FAM = 'تيربو تست', TRO = 'ترولي تست', SOLO = 'منتج مستقل';
const K = l => FAM + ' — ' + l;
const STOCK = [
  // الأم = «غير موزع» (بالسالب زي الحي) وسعرها غير سعر أي خاصية — عشان خلط الأسعار يبان
  { id:'p1', tenant_id:T, name:FAM,              current_qty:-5, wholesale_price:680, unit_price:1285, active:true, parent_id:null, variant_label:null },
  { id:'c1', tenant_id:T, name:K('4 دور'),       current_qty:5,  wholesale_price:580, unit_price:1150, active:true, parent_id:'p1', variant_label:'4 دور' },
  { id:'c2', tenant_id:T, name:K('4 دور مربع'),  current_qty:25, wholesale_price:700, unit_price:1295, active:true, parent_id:'p1', variant_label:'4 دور مربع' },
  { id:'c3', tenant_id:T, name:K('5 دور'),       current_qty:1,  wholesale_price:680, unit_price:1395, active:true, parent_id:'p1', variant_label:'5 دور' },
  { id:'c4', tenant_id:T, name:K('5 دور مربع'),  current_qty:7,  wholesale_price:820, unit_price:1465, active:true, parent_id:'p1', variant_label:'5 دور مربع' },
  { id:'p2', tenant_id:T, name:TRO,              current_qty:0,  wholesale_price:700, unit_price:1349, active:true, parent_id:null, variant_label:null },
  { id:'c5', tenant_id:T, name:TRO + ' — أسود',  current_qty:2,  wholesale_price:700, unit_price:1300, active:true, parent_id:'p2', variant_label:'أسود' },
  { id:'c6', tenant_id:T, name:TRO + ' — بينك',  current_qty:2,  wholesale_price:700, unit_price:1349, active:true, parent_id:'p2', variant_label:'بينك' },
  // نفس سعر «بينك» — السعر مايدلّش على خاصية واحدة (فحص 10)
  { id:'c7', tenant_id:T, name:TRO + ' — منت',   current_qty:1,  wholesale_price:700, unit_price:1349, active:true, parent_id:'p2', variant_label:'منت' },
  { id:'p3', tenant_id:T, name:SOLO,             current_qty:3,  wholesale_price:50,  unit_price:80,   active:true, parent_id:null, variant_label:null }
];

// السيرفر المزيّف بقاعدة الـmigration بالحرف: السطر اللي الخصائص بتوصفه (أول سطر في المحفوظ) مالوش
// وجود بنفس الاسم في الجديد = العمودين بيتصفّروا. `__OLD_SERVER` = رد من غير العمودين خالص.
const PRE = `
  window.__STOCK = ${JSON.stringify(STOCK)};
  window.__SAVES = []; window.__HINTS = [];
  window.__HINT_MAP = { '4 أدوار مدور': ${JSON.stringify(K('4 دور'))}, '5 أدوار مربع': ${JSON.stringify(K('5 دور مربع'))} };
  window.__RPC_HOOK = function(name, args){
    args = args || {};   // (v93) فيه نداءات من غير باراميترات (kpi_board) — الهوك كان بيرمي عليها
    var o = (window.__ORDERS || []).filter(function(x){ return x.id === args.p_order_id; })[0];
    var first = function(s){ return String(s || '').split('\\n')[0].replace(/^\\+\\s*/, '').replace(/\\s*\\(عدد\\s*\\d+\\)\\s*$/, '').trim(); };
    if(name === 'order_variant_hint'){
      window.__HINTS.push(args.p_order_id);
      var props = o && (o.manufacturer_note || o['var']);
      var child = props && window.__HINT_MAP[props];
      if(!child) return { data:{ ok:true, child_id:null, props:props || null }, error:null };
      return { data:{ ok:true, child_id:'x', child_name:child, parent_name:first(o.product_name), props:props }, error:null };
    }
    if(name !== 'save_order_products') return null;
    window.__SAVES.push(JSON.parse(JSON.stringify(args)));
    if(!o) return { data:null, error:{ message:'order_not_found' } };
    var locked = o.shipping_carrier === 'jt' && String(o.tracking_no || '').trim();
    var names = function(s){ return String(s || '').split('\\n').map(function(l){ return l.replace(/^\\+\\s*/, '').trim(); }).filter(Boolean).sort().join('|'); };
    var goods = names(o.product_name) !== names(args.p_product_name);
    if(locked && goods) return { data:null, error:{ message:'jt_waybill_locked' } };
    var k1 = first(o.product_name);
    var still = String(args.p_product_name || '').split('\\n').some(function(l){ return first(l) === k1; });
    o.product_name = args.p_product_name;
    if(args.p_total_cost != null) o.total_cost = args.p_total_cost;
    if(args.p_prices) o.line_prices = args.p_prices;
    var out = Object.assign({}, o);
    if(window.__OLD_SERVER){ delete out.manufacturer_note; delete out['var']; }
    else if(goods && !still){
      out.manufacturer_note = null; out['var'] = null;
      // ⚠️ الستب بيرجّع صف الأوردر نفسه لنافذة التفاصيل (مش نسخة) — لو صفّرنا العمودين هنا على طول، الواجهة
      // كانت هتشوفهم متصفّرين **قبل** الرد وماتعرفش إن حاجة اتغيّرت. السيرفر الحقيقي صف منفصل، فبنأجّلها.
      setTimeout(function(){ o.manufacturer_note = null; o['var'] = null; }, 0);
    }
    return { data:{ order: out, upsell:null }, error:null };
  };
`;
// o3 = أوردر الموقع بالشكل الحي (20562): اسم الأم + خصائص الموقع · o6 = نفس المنتج بخصائص تانية ·
// o2 = نفس الشكل وبوليصته اتعملت · o1 = الخاصية في الاسم أصلاً · o5 = لون مش في المخزون
const POST = `
  (function(){
    var by = function(id){ return (window.__ORDERS || []).filter(function(x){ return x.id === id; })[0]; };
    var set = function(id, patch){ var o = by(id); for(var k in patch) o[k] = patch[k]; };
    set('o3', { status:'confirmed', tracking_no:null, product_name:${JSON.stringify(FAM + ' (عدد 1)')}, manufacturer_note:'4 أدوار مدور', 'var':'4 أدوار', total_cost:1150, line_prices:null });
    set('o6', { status:'confirmed', tracking_no:null, product_name:${JSON.stringify(FAM + ' (عدد 1)')}, manufacturer_note:'5 أدوار مربع', 'var':'5 أدوار', total_cost:1465, line_prices:null });
    set('o2', { status:'BOSTA AUTO', shipping_carrier:'jt', tracking_no:'JEG000587976107', product_name:${JSON.stringify(FAM + ' (عدد 1)')}, manufacturer_note:'4 أدوار مدور', 'var':'4 أدوار', total_cost:1150, jt_cod_amount:1100, line_prices:null });
    set('o1', { status:'confirmed', tracking_no:null, product_name:${JSON.stringify(K('5 دور') + ' (عدد 1)')}, manufacturer_note:null, 'var':null, total_cost:1395, line_prices:null, inventory_cost_snapshot:0 });
    set('o5', { status:'confirmed', tracking_no:null, product_name:${JSON.stringify(TRO + ' (عدد 1)')}, manufacturer_note:'روز', 'var':'روز', total_cost:1349, line_prices:null, inventory_cost_snapshot:0 });
  })();
`;

// patches: [[ملف, مرساة, بديل]] — الحارس بيرمي لو المرساة مالقتش حاجة (درس 47)
async function openApp(patches, extra){
  const ctx = await b.newContext({ viewport:{ width:1440, height:1100 } });
  // كل مرساة لنفس الملف بتتطبّق في رد واحد (route لكل ملف — مش لكل مرساة، التاني كان هيدوس على الأول)
  const byFile = {};
  for(const [file, a, c] of (patches || [])) (byFile[file] = byFile[file] || []).push([a, c]);
  for(const file of Object.keys(byFile)){
    await ctx.route('**/js/orders/' + file, async r => {
      const res = await r.fetch(); let body = await res.text();
      for(const [a, c] of byFile[file]){
        const before = body;
        body = body.replace(a, c);
        if(body === before) throw new Error('المعايرة مالقتش المرساة: ' + String(a).slice(0, 60));
      }
      await r.fulfill({ response: res, body });
    });
  }
  await ctx.addInitScript(PRE);
  if(extra) await ctx.addInitScript(extra);
  await ctx.addInitScript(STUB);
  await ctx.addInitScript(POST);
  const p = await ctx.newPage();
  p.on('pageerror', e => { console.log('  ⚠ pageerror:', e.message); bad++; });
  await p.goto(URL_, { waitUntil:'networkidle' });
  await p.waitForSelector('#page-orders', { state:'visible' });
  await p.waitForFunction(() => document.querySelectorAll('#tbody tr[data-id]').length > 0);
  return p;
}
async function openDetail(p, id){
  await p.evaluate(() => { const ov = document.getElementById('ovl'); if(ov) ov.classList.remove('open'); });
  await p.evaluate(async (id) => (await import('/js/orders/detail.js')).openDetail(id), id);
  await p.waitForFunction((id) => {
    const t = (document.getElementById('dtit') || {}).textContent || '';
    return document.querySelectorAll('#prod-list .prod-item').length > 0 && t.indexOf('جاري') < 0;
  }, id, { timeout: 8000 });
  await p.waitForTimeout(300);
}
// حالة صفوف المحرر: قايمة المنتج · قايمة الخاصية (ظاهرة؟ قيمتها · تلقائي؟ تحذير؟ اختياراتها) · السعر
const rows = p => p.evaluate(() => [...document.querySelectorAll('#prod-list .prod-item')].map(r => {
  const sl = r.querySelector('.prod-select'), vs = r.querySelector('.prod-var'), pr = r.querySelector('.prod-price');
  const shown = !!vs && getComputedStyle(vs).display !== 'none' && vs.getBoundingClientRect().width > 0;
  return { prod: sl.value, shown, v: vs ? vs.value : null, auto: !!vs && vs.getAttribute('data-auto') === '1',
           need: !!vs && vs.classList.contains('need'), opts: vs ? [...vs.options].map(o => o.textContent) : [],
           txt: vs && vs.selectedOptions[0] ? vs.selectedOptions[0].textContent : '', price: pr ? pr.value : null };
}));
const propsRowTxt = p => p.evaluate(() => {
  const r = document.getElementById('prop-row');
  return r && getComputedStyle(r).display !== 'none' ? r.textContent.replace(/\s+/g, ' ').trim() : null;
});
const dirty = p => p.evaluate(async () => (await import('/js/orders/products-editor.js')).productsEditorDirty());
const saves = p => p.evaluate(() => window.__SAVES);
const hints = p => p.evaluate(() => window.__HINTS);
// درس 35: تفاعل حقيقي — selectOption/fill/click بتستنى إن العنصر ظاهر وشغّال ومش مدفون، مش el.click()
const rowLoc = (p, i) => p.locator('#prod-list .prod-item').nth(i);
async function pickVariant(p, rowIdx, child){
  await rowLoc(p, rowIdx).locator('.prod-var').selectOption(child, { timeout: 4000 });
  await p.waitForTimeout(80);
}
async function pickProduct(p, rowIdx, name){
  await rowLoc(p, rowIdx).locator('.prod-select').selectOption(name, { timeout: 4000 });
  await p.waitForTimeout(80);
}
async function setPrice(p, rowIdx, val){
  await rowLoc(p, rowIdx).locator('.prod-price').fill(val, { timeout: 4000 });
}
async function save(p){
  await p.click('#save-prod', { timeout: 4000 });
  await p.waitForTimeout(350);
}
const selOrder = p => p.evaluate(async () => {
  const s = (await import('/js/orders/state.js')).sel;
  return s ? { name: s.product_name, note: s.manufacturer_note, v: s['var'], total: s.total_cost, lp: s.line_prices } : null;
});

// ════ 1) الفتح على اختيار العميل ════
async function scenarioOpen(p){
  await openDetail(p, 'o3');
  const r = (await rows(p))[0], h = await hints(p), d = await dirty(p);
  const pass = r.shown && r.auto && r.v === K('4 دور') && r.prod === FAM && h.length === 1 && h[0] === 'o3' && !d;
  return { pass, r, h, d };
}
{
  console.log('──── 1) الفتح: القايمة على اختيار العميل ────');
  const p = await openApp();
  const { r, h, d } = await scenarioOpen(p);
  ok(r.shown, 'قايمة «الخاصية» ظاهرة جنب المنتج اللي ليه خصائص');
  ok(r.v === K('4 دور') && r.auto, `وفاتحة على الخاصية اللي «4 أدوار مدور» بتتحلّ ليها — «${r.txt}» (تلقائي: ${r.auto})`);
  ok(r.opts.length === 4 && r.opts.every(t => t.indexOf('متاح') > 0), `وفيها الأربع خصائص بالمتاح — ${JSON.stringify(r.opts)}`);
  ok(r.prod === FAM, `قايمة المنتج لسه على الأم — «${r.prod}»`);
  ok(r.price === '1150', `والسعر زي ما هو (إجمالي الأوردر) مش سعر الخاصية ولا الأم — ${r.price}`);
  ok(h.length === 1 && h[0] === 'o3', `order_variant_hint اتنادت مرة واحدة للأوردر ده — ${JSON.stringify(h)}`);
  ok(d === false, 'مفيش «تعديل» وهمي — حارس الشحن مش شايف حاجة');
  ok(String(await propsRowTxt(p)).indexOf('4 أدوار مدور') >= 0, `سطر «خصائص المنتج» لسه ظاهر باختيار العميل — «${await propsRowTxt(p)}»`);
  await save(p);
  const s = (await saves(p)).pop();
  ok(s && s.p_product_name === FAM + ' (عدد 1)' && s.p_total_cost === null && s.p_prices === null,
     `حفظ من غير لمسة: الاسم المحفوظ + null/null — ${JSON.stringify(s)}`);
  ok((await propsRowTxt(p)) !== null, 'وسطر الخصائص لسه مكانه');
  await p.context().close();
}

// ════ 2) بلاغ المالك: تغيير الخاصية ════
async function scenarioSwitch(p){
  await openDetail(p, 'o3');
  await pickVariant(p, 0, K('5 دور مربع'));
  const mid = (await rows(p))[0], d = await dirty(p);
  await save(p);
  const s = (await saves(p)).pop(), after = (await rows(p))[0], so = await selOrder(p), pr = await propsRowTxt(p);
  return { mid, d, s, after, so, pr };
}
{
  console.log('──── 2) تغيير الخاصية (4 دور مدور ← 5 دور مربع) ────');
  const p = await openApp();
  const { mid, d, s, after, so, pr } = await scenarioSwitch(p);
  ok(mid.prod === K('5 دور مربع'), `قايمة المنتج اتحوّلت لاسم الخاصية — «${mid.prod}»`);
  ok(mid.price === '1465', `والسعر بقى سعر الخاصية — ${mid.price} [مش 1150 ولا 1285]`);
  ok(mid.v === K('5 دور مربع') && !mid.auto, 'وقايمة الخاصية عليها ومش «تلقائي»');
  ok(d === true, 'والتعديل ده بيتشاف (الشحن ممنوع لحد الحفظ)');
  ok(s && s.p_product_name === K('5 دور مربع') + ' (عدد 1)', `الحفظ بعت اسم الخاصية — «${s && s.p_product_name}»`);
  ok(s && s.p_total_cost === 1465, `والإجمالي الجديد — ${s && s.p_total_cost}`);
  ok(s && s.p_prices && s.p_prices[0].n === K('5 دور مربع') && s.p_prices[0].p === 1465, `وسعر السطر باسم الخاصية — ${JSON.stringify(s && s.p_prices)}`);
  ok(pr === null, 'سطر «خصائص المنتج» القديم اختفى بعد رد السيرفر');
  ok(so && so.note === null && so.v === null, `والخصائص اتشالت من الأوردر المفتوح — ${JSON.stringify(so && [so.note, so.v])}`);
  ok(after.prod === K('5 دور مربع') && after.v === K('5 دور مربع') && after.price === '1465', `والمحرر على المحفوظ الجديد — ${JSON.stringify([after.prod, after.price])}`);
  ok((await dirty(p)) === false, 'ومفيش تعديل معلّق بعد الحفظ');
  // النسخ بقى من غير اللاحقة القديمة
  await p.evaluate(() => {
    window.__COPIED = [];
    Object.defineProperty(navigator, 'clipboard', { configurable:true, value:{ writeText: t => { window.__COPIED.push(t); return Promise.resolve(); } } });
  });
  await p.click('#copy-prod', { timeout: 4000 });
  await p.waitForTimeout(200);
  const copied = await p.evaluate(() => (window.__COPIED || [])[0] || '');
  ok(copied === K('5 دور مربع') + ' (عدد 1)', `«نسخ كل المنتجات» من غير «4 أدوار مدور» — «${copied}»`);
  await p.context().close();
}

// ════ 3) تعديل سعر بس والخاصية تلقائية = الاسم بيتثبّت ════
async function scenarioPin(p){
  await openDetail(p, 'o3');
  await setPrice(p, 0, '1100');
  await save(p);
  return { s: (await saves(p)).pop(), so: await selOrder(p), after: (await rows(p))[0], pr: await propsRowTxt(p) };
}
{
  console.log('──── 3) تعديل سعر بس: الخاصية بتتثبّت في الاسم ────');
  const p = await openApp();
  const { s, so, after, pr } = await scenarioPin(p);
  ok(s && s.p_product_name === K('4 دور') + ' (عدد 1)', `الاسم اتبعت بالخاصية — «${s && s.p_product_name}» [السكانر بيتجاهل خصائص الموقع بعد أي تعديل]`);
  ok(s && s.p_total_cost === 1100, `والإجمالي = السعر المكتوب — ${s && s.p_total_cost}`);
  ok(s && s.p_prices && s.p_prices[0].n === K('4 دور') && s.p_prices[0].p === 1100, `وسعر السطر ماشي مع الاسم الجديد — ${JSON.stringify(s && s.p_prices)}`);
  ok(pr === null && so && so.note === null, 'وخصائص الموقع اتشالت (الخاصية بقت في الاسم)');
  ok(after.prod === K('4 دور') && after.price === '1100', `والمحرر فتح على الاسم والسعر المحفوظين — ${JSON.stringify([after.prod, after.price])}`);
  await p.context().close();
}

// ════ 4) مالوش حل ════
{
  console.log('──── 4) لون مش في المخزون: زي ما العميل طلب ────');
  const p = await openApp();
  await openDetail(p, 'o5');
  const r = (await rows(p))[0];
  ok(r.shown && r.v === '' && !r.auto, 'القايمة ظاهرة ومش على خاصية');
  ok(r.txt === 'زي ما العميل طلب: روز', `وبتقول اختيار العميل زي ما هو — «${r.txt}»`);
  ok(!r.need, 'ومن غير لون التحذير (الخصائص لسه بتوصف السطر وبتتطبع)');
  await setPrice(p, 0, '1300');
  await save(p);
  const s = (await saves(p)).pop();
  ok(s && s.p_product_name === TRO + ' (عدد 1)' && s.p_total_cost === 1300, `تعديل السعر: مفيش تثبيت — «${s && s.p_product_name}»`);
  ok(String(await propsRowTxt(p)).indexOf('روز') >= 0, `وسطر الخصائص لسه ظاهر — «${await propsRowTxt(p)}»`);
  await p.context().close();
}

// ════ 5) منتج تاني بخصائص ════
{
  console.log('──── 5) منتج تاني بخصائص من غير اختيار ────');
  const p = await openApp();
  await openDetail(p, 'o3');
  await p.click('#prod-add', { timeout: 4000 });
  await pickProduct(p, 1, TRO);
  let r = await rows(p);
  ok(r[1].shown && r[1].v === '' && r[1].txt === '— اختار الخاصية —', `الصف الجديد: «${r[1].txt}»`);
  ok(r[1].need, 'وبلون التحذير — التغليف مش هيعرف اللون');
  ok(r[0].auto && r[0].v === K('4 دور'), 'والصف الأول لسه على اختيار العميل');
  await pickVariant(p, 1, TRO + ' — أسود');
  r = await rows(p);
  ok(r[1].prod === TRO + ' — أسود' && r[1].price === '1300' && !r[1].need, `الاختيار ظبط الاسم والسعر — ${JSON.stringify([r[1].prod, r[1].price])}`);
  await save(p);
  const s = (await saves(p)).pop();
  ok(s && s.p_product_name === K('4 دور') + ' (عدد 1)\n+ ' + TRO + ' — أسود (عدد 1)', `الحفظ: السطرين بخصائصهم — ${JSON.stringify(s && s.p_product_name)}`);
  ok(s && s.p_total_cost === 2450, `والإجمالي 1150 + 1300 — ${s && s.p_total_cost}`);
  await p.context().close();
}

// ════ 6) من غير خصائص · الخاصية في الاسم ════
{
  console.log('──── 6) منتج من غير خصائص · خاصية في الاسم أصلاً ────');
  const p = await openApp();
  await openDetail(p, 'o3');
  await pickProduct(p, 0, SOLO);
  let r = (await rows(p))[0];
  ok(!r.shown, 'منتج من غير خصائص: مفيش قايمة خاصية');
  await save(p);
  ok((await propsRowTxt(p)) === null, 'والمنتج اتبدّل = سطر الخصائص القديم اختفى');
  const before = (await hints(p)).length;
  await openDetail(p, 'o1');
  r = (await rows(p))[0];
  ok(r.shown && r.v === K('5 دور') && !r.auto && r.opts.length === 4, `الخاصية في الاسم: القايمة على أخواتها — «${r.txt}» من ${r.opts.length}`);
  ok((await hints(p)).length === before, 'ومفيش نداء order_variant_hint (مفيش خصائص موقع)');
  await p.context().close();
}

// ════ 7) بوليصة J&T ════
async function scenarioLocked(p){
  await openDetail(p, 'o2');
  const r = (await rows(p))[0], h = await hints(p);
  await setPrice(p, 0, '1100');
  await save(p);
  return { r, h, s: (await saves(p)).pop(), status: await p.evaluate(() => (document.getElementById('prod-status') || {}).textContent || '') };
}
{
  console.log('──── 7) بوليصة J&T: مفيش نداء ومفيش تثبيت ────');
  const p = await openApp();
  const { r, h, s, status } = await scenarioLocked(p);
  ok(h.indexOf('o2') < 0, `مفيش نداء للأوردر المقفول — ${JSON.stringify(h)}`);
  ok(!r.auto && r.txt === 'زي ما العميل طلب: 4 أدوار مدور', `والقايمة بتقول اختيار العميل — «${r.txt}»`);
  ok(s && s.p_product_name === FAM + ' (عدد 1)' && s.p_total_cost === 1100, `تصحيح الإجمالي لمبلغ J&T اتبعت بالاسم المحفوظ بالحرف — «${s && s.p_product_name}» / ${s && s.p_total_cost}`);
  ok(status.indexOf('🔒') < 0 && status.indexOf('تم الحفظ') >= 0, `والسيرفر قبله (مش مقفول) — «${status}»`);
  await p.context().close();
}

// ════ 8) كل أوردر بخاصيته ════
{
  console.log('──── 8) أوردر تاني بنفس المنتج ────');
  const p = await openApp();
  await openDetail(p, 'o3');
  await openDetail(p, 'o6');
  const r6 = (await rows(p))[0];
  ok(r6.auto && r6.v === K('5 دور مربع'), `الأوردر التاني على خاصيته هو مش بتاعة اللي قبله — «${r6.txt}»`);
  ok(r6.price === '1465', `وسعره زي ما هو — ${r6.price}`);
  await openDetail(p, 'o3');
  const r3 = (await rows(p))[0];
  ok(r3.auto && r3.v === K('4 دور'), `والأول بيرجع لخاصيته — «${r3.txt}»`);
  await p.context().close();
}

// ════ 9) سيرفر قبل الـmigration ════
{
  console.log('──── 9) سيرفر قديم: الرد من غير العمودين ────');
  const p = await openApp(null, 'window.__OLD_SERVER = true;');
  await openDetail(p, 'o3');
  await pickVariant(p, 0, K('5 دور مربع'));
  await save(p);
  const s = (await saves(p)).pop(), so = await selOrder(p);
  ok(s && s.p_product_name === K('5 دور مربع') + ' (عدد 1)', 'الحفظ اتبعت عادي');
  ok(so && so.note === '4 أدوار مدور', `والخصائص ماتلمستش من الواجهة لوحدها — «${so && so.note}» (السيرفر هو صاحب القرار)`);
  ok((await propsRowTxt(p)) !== null, 'وسطر الخصائص لسه ظاهر');
  await p.context().close();
}

// ════ 10) تنبيه السعر ════
const toastTxt = p => p.evaluate(() => { const t = document.getElementById('toast'); return t && t.classList.contains('show') ? t.textContent : ''; });
async function typePrice(p, rowIdx, val){
  const inp = rowLoc(p, rowIdx).locator('.prod-price');
  await inp.click({ timeout: 4000 });
  await inp.fill(val);
  await p.keyboard.press('Tab');           // الخروج من الخانة = change (زي الموظف)
  await p.waitForTimeout(120);
}
async function scenarioNudge(p){
  await openDetail(p, 'o3');
  await p.evaluate(() => { document.getElementById('toast').className = 'toast'; });
  await typePrice(p, 0, '1465');
  return { t: await toastTxt(p), r: (await rows(p))[0] };
}
{
  console.log('──── 10) تنبيه السعر: سعر خاصية تانية والخاصية زي ما هي ────');
  const p = await openApp();
  const { t, r } = await scenarioNudge(p);
  ok(t.indexOf('«5 دور مربع»') >= 0 && t.indexOf('الخاصية') >= 0, `رسالة باسم الخاصية اللي السعر بتاعها — «${t}»`);
  ok(r.need && r.v === K('4 دور'), 'والقايمة اتعلّمت بلون التحذير وهي لسه على خاصيتها (تنبيه مش تغيير)');
  ok(r.price === '1465', 'والسعر المكتوب زي ما هو');
  await pickVariant(p, 0, K('5 دور مربع'));
  const r2 = (await rows(p))[0];
  ok(!r2.need && r2.prod === K('5 دور مربع') && r2.price === '1465', 'اختار الخاصية = التحذير راح والاسم والسعر ماشيين مع بعض');
  // سعر مالوش خاصية (خصم) = مفيش تنبيه
  await p.evaluate(() => { document.getElementById('toast').className = 'toast'; });
  await typePrice(p, 0, '1400');
  ok((await toastTxt(p)) === '' && !(await rows(p))[0].need, 'سعر مش بتاع أي خاصية (خصم): مفيش تنبيه');
  // سعر خاصيتين زي بعض = مايدلّش على واحدة
  await openDetail(p, 'o5');
  await p.evaluate(() => { document.getElementById('toast').className = 'toast'; });
  await typePrice(p, 0, '1349');
  ok((await toastTxt(p)) === '', `سعر خاصيتين (بينك ومنت): مفيش تنبيه — «${await toastTxt(p)}»`);
  await typePrice(p, 0, '1300');
  ok((await toastTxt(p)).indexOf('«أسود»') >= 0, `وسعر خاصية واحدة على صف من غير خاصية: تنبيه — «${await toastTxt(p)}»`);
  await p.context().close();
}

// ════ 11) المعايرات ════
console.log('──── 11) المعايرات ────');
{
  const p = await openApp([['products-editor.js', 'if(!noChange && !jtWaybillLocked(ord) && !exchangeLocked(ord)){', 'if(false){']]);
  const { s } = await scenarioPin(p);
  ok(!(s && s.p_product_name === K('4 دور') + ' (عدد 1)'), `معايرة أ) شيل التثبيت → فحص 3 بيقع («${s && s.p_product_name}»)`);
  await p.context().close();
}
{
  const p = await openApp([['products-editor.js', "if(jtWaybillLocked(o) || exchangeLocked(o)) return;", ''],
                           ['products-editor.js', "if(jtWaybillLocked(sel) || exchangeLocked(sel)) return '';", ''],
                           ['products-editor.js', 'if(!noChange && !jtWaybillLocked(ord) && !exchangeLocked(ord)){', 'if(!noChange){']]);
  const { s, status } = await scenarioLocked(p);
  ok(!(s && s.p_product_name === FAM + ' (عدد 1)') && status.indexOf('🔒') >= 0, `معايرة ب) التثبيت على المقفول → تصحيح مبلغ J&T بيترفض (فحص 7 بيقع) — «${s && s.p_product_name}»`);
  await p.context().close();
}
{
  const p = await openApp([['products-editor.js', "if(explicit && name){", "if(name){"]]);
  const { d } = await scenarioOpen(p);
  ok(d === true, 'معايرة ج) البصمة بتشوف الخاصية التلقائية → «تعديل» وهمي بيقفل الشحن (فحص 1 بيقع)');
  await p.context().close();
}
{
  const p = await openApp([['products-editor.js', "if($id('prop-row')) $id('prop-row').style.display = 'none';", '']]);
  const { pr } = await scenarioSwitch(p);
  ok(pr !== null, 'معايرة د) من غير إخفاء السطر «4 أدوار مدور» بتفضل قدام الموظف → فحص 2 بيقع');
  await p.context().close();
}

{
  const p = await openApp([['products-editor.js', "if(same.length !== 1 || same[0].name === (vs.value || '')) return;", 'return;']]);
  const { t, r } = await scenarioNudge(p);
  ok(t === '' && !r.need, 'معايرة هـ) من غير تنبيه السعر الموظف يكتب سعر الـ«5 دور مربع» والخاصية تفضل «4 دور» في صمت → فحص 10 بيقع');
  await p.context().close();
}

await b.close();
console.log(bad ? `\n❌ ${bad} فحص وقع` : '\n✅ تمام');
process.exit(bad ? 1 : 0);
