// «لون / مقاس المنتج مش متحدد» قبل شحن J&T (1 ديسمبر — v92 · طلب المالك: المخزون مايبقاش بالسالب على «غير موزع»)
//
// منتج ليه ألوان/مقاسات في المخزون والأوردر مش محدد أنهي واحد → السكانر بيخصمه من «غير موزع» (الأم) فيبقى بالسالب.
// قبل نافذة J&T بنسأل السيرفر (`order_variant_gaps` — نفس منطق السكانر) ولو فيه سطر ناقص: تأكيد بزرارين
// «✏️ هختار الخاصية» / «اشحن كده». 🔴 تنبيه مش قفل: لون مش متعرّف في المخزون مايوقّفش الشحن، وأي عطل في السؤال
// (الدالة مش على السيرفر · خطأ · مفيش رد 4ث) = الشحن بيكمّل زي الأول.
//
//  1) فيه سطر ناقص → مودال بالاسم والزرارين · نافذة J&T مافتحتش ومفيش نداء jt-ship
//  2) «✏️ هختار الخاصية» → قايمة «الخاصية» منوّرة وعليها الفوكس + سطر جنب زرار الحفظ · مفيش شحن
//  3) «اشحن كده» → نافذة J&T بتفتح عادي
//  4) الضغط برّه الصندوق = قفل وخلاص (مش «اشحن كده»)
//  5) مفيش ناقص → النافذة بتفتح على طول (نداء واحد بالأوردر)
//  6) الدالة مش على السيرفر (PGRST202) · رد ok:false · نداء بيرمي → النافذة بتفتح
//  7) السيرفر مابيردش → النافذة بتفتح بعد ~4ث (مش قبل كده)
//  8) ضغطتين ورا بعض = سؤال واحد ومودال واحد
//  9) النافذة اتبدّلت لأوردر تاني واحنا بنسأل → مفيش مودال ولا نافذة J&T للأوردر الغلط
// 10) المودال اللي بعده (اتشحن يدوي): الزرار رجع «إلغاء» وضغطته مابتشحنش
// 11) اختار الخاصية وحفظ → السؤال التاني مفيهوش ناقص → النافذة بتفتح بالاسم الجديد
// 12) الموظف عدّل المنتجات واحنا بنسأل السيرفر (لسه ماحفظش) → مفيش مودال ولا شحن — نفس حارس 17532
// 13) kind=mismatch (المكتوب «3 دور» والسعر سعر «4 دور» — الأوردر اتعدّل بالسعر بس): المودال بيقول الاتنين ·
//     «هختار الخاصية» بتحط خاصية السعر في القايمة (لسه لازم حفظ) · الحفظة بتثبّت الاسم · kind=price بيتقال برضه
// المعايرات (مرساة + حارس — المرساة المفقودة = فشل): من غير فحص الناقص → 1 · onCancel على الضغط برّه → 4 ·
//   الاسم مابيرجعش «إلغاء» → 10 · من غير gapBusy → 8 · من غير فحص «نفس الأوردر» → 9 · من غير مهلة الـ4ث → 7
//   من غير الحارس التاني (بعد الرد) → 12 · من غير تعبئة خاصية السعر → 13
// تشغيل:  python3 tools/spa-server.py 8899 app &
//   cd tools && CLOCK=2026-10-15T10:00:00Z node --import ./clock-preload.mjs test-variant-gap.mjs
import { chromium } from 'playwright';
import fs from 'fs';

const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const URL_ = process.env.APP_URL || 'http://127.0.0.1:8899/index.html';
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if(!c) bad++; };
const b = await chromium.launch({ executablePath:'/opt/pw-browsers/chromium' });

const TURBO = 'تيربو بريمو', KITCHEN = 'منظم المطبخ المتكامل';
const LADDER = 'سلم معدني';
const PCA = [{ id:1, prov:'القاهرة', city:'مدينة نصر', area:'' }];

const PRE = `
  window.__TENANT = { shipping_provider: 'jt', has_shipping_api: false, sender_name: 'عتبة', sender_phone: '01200000000', sender_prov: 'القاهرة', sender_city: 'مدينة نصر', sender_area: 'الحي السابع', sender_street: 'شارع تجريبي 1' };
  window.__JT_PCA = ${JSON.stringify(PCA)};
  window.__STOCK = [
    { id:'k1', name:${JSON.stringify(KITCHEN)}, current_qty:10, unit_price:1499, wholesale_price:900, active:true, tenant_id:'t-test-1', parent_id:null, variant_label:null },
    { id:'tr', name:${JSON.stringify(TURBO)}, current_qty:0, unit_price:1150, wholesale_price:700, active:true, tenant_id:'t-test-1', parent_id:null, variant_label:null },
    { id:'tr1', name:${JSON.stringify(TURBO + ' — 4 دور')}, current_qty:20, unit_price:1150, wholesale_price:680, active:true, tenant_id:'t-test-1', parent_id:'tr', variant_label:'4 دور' },
    { id:'tr2', name:${JSON.stringify(TURBO + ' — 5 دور')}, current_qty:8, unit_price:1465, wholesale_price:780, active:true, tenant_id:'t-test-1', parent_id:'tr', variant_label:'5 دور' },
    { id:'sl', name:${JSON.stringify(LADDER)}, current_qty:0, unit_price:0, wholesale_price:730, active:true, tenant_id:'t-test-1', parent_id:null, variant_label:null },
    { id:'sl3', name:${JSON.stringify(LADDER + ' — 3 دور')}, current_qty:5, unit_price:1175, wholesale_price:680, active:true, tenant_id:'t-test-1', parent_id:'sl', variant_label:'3 دور' },
    { id:'sl4', name:${JSON.stringify(LADDER + ' — 4 دور')}, current_qty:5, unit_price:1275, wholesale_price:780, active:true, tenant_id:'t-test-1', parent_id:'sl', variant_label:'4 دور' }
  ];
  window.__FETCH_BODIES = []; window.__SAVES = []; window.__GAP_CALLS = [];
  // __GAP_MODE: 'gap' (الافتراضي — بيحسب من الأوردر: اسم الأم من غير خاصية = ناقص) · 'none' · 'missing' · 'notok' · 'throw' · 'hang' · رقم = تأخير بالملّي
  window.__RPC_HOOK = function(name, args){
    if(name === 'save_order_products'){
      window.__SAVES.push(args);
      var o = (window.__ORDERS || []).filter(function(x){ return x.id === args.p_order_id; })[0];
      if(o){ o.product_name = args.p_product_name; if(args.p_total_cost != null) o.total_cost = args.p_total_cost; if(args.p_prices) o.line_prices = args.p_prices; }
      return { data:{ order: Object.assign({}, o), upsell:null }, error:null };
    }
    if(name !== 'order_variant_gaps') return null;
    window.__GAP_CALLS.push(JSON.parse(JSON.stringify(args || {})));
    var m = window.__GAP_MODE || 'gap';
    var calc = function(){
      var o = (window.__ORDERS || []).filter(function(x){ return x.id === args.p_order_id; })[0];
      var gaps = [];
      String((o && o.product_name) || '').split('\\n').forEach(function(l, i){
        var n = l.replace(/^\\+\\s*/, '').replace(/\\s*\\(عدد \\d+\\)\\s*$/, '').trim();
        if(n === ${JSON.stringify(TURBO)} && !(i === 0 && o.manufacturer_note)) gaps.push({ line_no: i + 1, text: n, product_id: 'tr', name: n });
      });
      return { data:{ ok:true, gaps: gaps }, error:null };
    };
    if(m === 'none') return { data:{ ok:true, gaps:[] }, error:null };
    // السيرفر الجديد (v92): kind + props + by_price — «مكتوب 3 دور والسعر سعر 4 دور» · أو الخاصية اتعرفت من السعر بس
    if(m === 'mismatch' || m === 'price') return { data:{ ok:true, gaps:[{ line_no:1, text:${JSON.stringify(LADDER)}, product_id:'sl', name:${JSON.stringify(LADDER)},
      kind:m, props: m === 'mismatch' ? '3 دور' : null, by_price:'4 دور' }] }, error:null };
    if(m === 'missing') return { data:null, error:{ code:'PGRST202', message:'Could not find the function public.order_variant_gaps(p_order_id) in the schema cache' } };
    if(m === 'notok') return { data:{ ok:false, code:'not_allowed' }, error:null };
    if(m === 'throw') return Promise.reject(new Error('network'));
    if(m === 'hang') return new Promise(function(){});
    if(typeof m === 'number') return new Promise(function(res){ setTimeout(function(){ res(calc()); }, m); });
    return calc();
  };
  (function(){ var of = window.fetch; window.fetch = function(u, init){
    if(String(u).indexOf('/functions/v1/jt-ship') >= 0){
      var body = JSON.parse(init.body); window.__FETCH_BODIES.push(body);
      return Promise.resolve(new Response(JSON.stringify({ ok:false, error:'test' }), { status: 200, headers:{ 'Content-Type':'application/json' } }));
    }
    return of.apply(this, arguments);
  }; })();
`;
const POST = `
  (function(){
    var set = function(id, name, total){
      var o = (window.__ORDERS || []).filter(function(x){ return x.id === id; })[0];
      o.status = 'confirmed'; o.city = 'القاهره'; o.tracking_no = null; o.shipping_carrier = null;
      o.product_name = name; o.total_cost = total; o.line_prices = null; o.manufacturer_note = null; o['var'] = null;
    };
    set('o3', ${JSON.stringify(TURBO + ' (عدد 1)')}, 1150);
    set('o2', ${JSON.stringify(KITCHEN + ' (عدد 1)')}, 1499);
    set('o1', ${JSON.stringify(LADDER + ' (عدد 1)')}, 1275);
    (function(){ var o = (window.__ORDERS || []).filter(function(x){ return x.id === 'o1'; })[0];
      o.manufacturer_note = '3 دور'; o.line_prices = [{ n:${JSON.stringify(LADDER)}, p:1275, q:1 }]; })();
    var mk = window.supabase.createClient;
    window.supabase.createClient = function(){
      var c = mk.apply(this, arguments), from = c.from.bind(c);
      c.from = function(t){
        if(t !== 'jt_pca') return from(t);
        var q = { _eq:[] };
        q.select = function(){ return q; }; q.order = function(){ return q; }; q.range = function(){ return q; };
        q.eq = function(col, val){ q._eq.push([col, val]); return q; };
        q.then = function(res){
          var rows = window.__JT_PCA.filter(function(r){ return q._eq.every(function(e){ return r[e[0]] === e[1]; }); });
          return Promise.resolve({ data: rows, error:null }).then(res);
        };
        return q;
      };
      return c;
    };
  })();
`;

// patches: [[مسار الملف تحت js/, مرساة, بديل]] — الحارس بيرمي لو المرساة مالقتش حاجة (درس 47)
async function openApp(patches, init){
  const ctx = await b.newContext({ viewport:{ width:1440, height:1100 } });
  await ctx.route('**/data/jt-areas.json', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  for(const [file, a, c] of (patches || [])){
    await ctx.route('**/js/' + file, async r => {
      const res = await r.fetch(); let body = await res.text(); const before = body;
      body = body.replace(a, c);
      if(body === before) throw new Error('المعايرة مالقتش المرساة: ' + String(a).slice(0, 60));
      await r.fulfill({ response: res, body });
    });
  }
  await ctx.addInitScript(PRE + (init || ''));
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
  await p.evaluate((id) => { const tr = document.querySelector('#tbody tr[data-id="' + id + '"]'); if(tr) tr.click(); }, id);
  await p.waitForSelector('#dcnt .dsec', { timeout: 8000 });
  await p.waitForFunction(() => document.querySelectorAll('#prod-list .prod-item').length > 0, { timeout: 8000 });
  await p.waitForTimeout(250);
}
const jtOpen = p => p.evaluate(() => !!document.querySelector('#jt-modal.open'));
const cm = p => p.evaluate(() => {
  const bd = document.getElementById('cmodal-backdrop');
  return { open: getComputedStyle(bd).display !== 'none',
    title: document.getElementById('cmodal-title').textContent, sub: document.getElementById('cmodal-sub').textContent,
    okL: document.getElementById('cmodal-ok').textContent, noL: document.getElementById('cmodal-cancel').textContent };
});
const calls = p => p.evaluate(() => window.__GAP_CALLS.slice());
const ships = p => p.evaluate(() => window.__FETCH_BODIES.length);
const setMode = (p, m) => p.evaluate(m => { window.__GAP_MODE = m; window.__GAP_CALLS = []; }, m);
async function closeJt(p){ if(await jtOpen(p)){ await p.click('#jt-cancel'); await p.waitForTimeout(150); } }

// ── السيناريوهات (كل واحد بيرجّع اللي اتقاس — الفحص والمعايرة بيقروا نفس النتيجة) ──
async function sGap(p){                       // 1
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForTimeout(500);
  return { m: await cm(p), jt: await jtOpen(p), ships: await ships(p), calls: await calls(p) };
}
async function sBackdrop(p){                  // 4 — من مودال مفتوح
  await p.mouse.click(20, 20);                // برّه الصندوق (الركن) = الـbackdrop نفسه
  await p.waitForTimeout(400);
  return { m: await cm(p), jt: await jtOpen(p) };
}
async function sHang(p){                      // 7
  await setMode(p, 'hang');
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForTimeout(1500);
  const early = await jtOpen(p);
  let late = false;
  try{ await p.waitForSelector('#jt-modal.open', { timeout: 4500 }); late = true; }catch(e){ late = false; }
  return { early, late };
}
async function sDouble(p){                    // 8
  await setMode(p, 300);
  await openDetail(p, 'o3');
  await p.evaluate(() => { const x = document.getElementById('ship-auto'); x.click(); x.click(); });
  await p.waitForTimeout(900);
  return { n: (await calls(p)).length, m: await cm(p) };
}
async function sSwitch(p){                    // 9
  await setMode(p, 700);
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForTimeout(100);
  await openDetail(p, 'o2');                  // أوردر تاني يتشحن عادي (منتج من غير خصائص)
  await p.waitForTimeout(1000);
  return { m: await cm(p), jt: await jtOpen(p), n: (await calls(p)).length };
}
async function sNextModal(p){                 // 10 — بعد مودال الخاصية
  await setMode(p, 'gap');
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  await p.click('#cmodal-ok');                // «هختار الخاصية»
  await p.waitForTimeout(200);
  await p.click('#da-bs');                    // «📦 اتشحن يدوي» = مودال تاني من غير cancelLabel
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  const m = await cm(p);
  await p.click('#cmodal-cancel');
  await p.waitForTimeout(500);
  return { m, jt: await jtOpen(p), after: await cm(p) };
}

async function sDirtyWhileAsking(p){          // 12
  await setMode(p, 600);
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForTimeout(80);
  await p.fill('#prod-list .prod-price[data-idx="0"]', '1100');   // تعديل مش محفوظ والسؤال لسه في السكة
  await p.waitForTimeout(1100);
  return { m: await cm(p), jt: await jtOpen(p), toast: await p.evaluate(() => (document.getElementById('toast') || {}).textContent || '') };
}

async function sMismatch(p){                 // 13
  await setMode(p, 'mismatch');
  await openDetail(p, 'o1');
  await p.click('#ship-auto');
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  const m = await cm(p);
  await p.click('#cmodal-ok');
  await p.waitForTimeout(300);
  const ed = await p.evaluate(() => {
    const row = document.querySelector('#prod-list .prod-item');
    const vs = row.querySelector('.prod-var'), sl = row.querySelector('.prod-select'), pr = row.querySelector('.prod-price');
    return { v: vs ? vs.value : null, name: sl ? sl.value : null, price: pr ? pr.value : null, need: !!vs && vs.classList.contains('need'),
      st: (document.getElementById('prod-status') || {}).textContent || '' };
  });
  return { m, ed, jt: await jtOpen(p), saves: await p.evaluate(() => window.__SAVES.length) };
}

// ════ الفحوص ════
{
  const p = await openApp();
  const r1 = await sGap(p);
  ok(r1.m.open && /مش متحدد/.test(r1.m.title) && r1.m.sub.indexOf(TURBO) >= 0, '1) سطر ناقص → المودال باسم المنتج: «' + r1.m.title + '»');
  ok(/هختار الخاصية/.test(r1.m.okL) && r1.m.noL.trim() === 'اشحن كده', '1ب) الزرارين: «' + r1.m.okL + '» / «' + r1.m.noL + '»');
  ok(!r1.jt && r1.ships === 0, '1ج) نافذة J&T مافتحتش ومفيش نداء jt-ship');
  ok(r1.calls.length === 1 && r1.calls[0].p_order_id === 'o3', '1د) سؤال واحد للسيرفر بالأوردر');

  // 2) «هختار الخاصية»
  await p.click('#cmodal-ok');
  await p.waitForTimeout(300);
  const r2 = await p.evaluate(() => {
    const vs = Array.prototype.slice.call(document.querySelectorAll('#dcnt .prod-var')).filter(x => x.style.display !== 'none')[0];
    return { has: !!vs, need: !!vs && vs.classList.contains('need'), focus: !!vs && document.activeElement === vs,
      st: (document.getElementById('prod-status') || {}).textContent || '',
      cm: getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none' };
  });
  ok(r2.has && r2.need && r2.focus, '2) قايمة «الخاصية» منوّرة وعليها الفوكس');
  ok(/الخاصية/.test(r2.st) && /احفظ/.test(r2.st), '2ب) وسطر جنب زرار الحفظ: «' + r2.st + '»');
  ok(!r2.cm && !(await jtOpen(p)) && (await ships(p)) === 0, '2ج) المودال اتقفل ومفيش شحن');

  // 3) «اشحن كده»
  await p.click('#ship-auto');
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  await p.click('#cmodal-cancel');
  let r3 = true;
  try{ await p.waitForSelector('#jt-modal.open', { timeout: 4000 }); }catch(e){ r3 = false; }
  ok(r3, '3) «اشحن كده» → نافذة J&T فتحت');
  ok(r3 && (await p.textContent('#jt-cod')).indexOf(TURBO) >= 0, '3ب) وفيها المنتج والمبلغ');
  await closeJt(p);

  // 4) برّه الصندوق
  await p.click('#ship-auto');
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  const r4 = await sBackdrop(p);
  ok(!r4.m.open && !r4.jt, '4) الضغط برّه الصندوق = قفل وخلاص (مش «اشحن كده»)');

  // 5) مفيش ناقص
  await setMode(p, 'none');
  await p.click('#ship-auto');
  let r5 = true;
  try{ await p.waitForSelector('#jt-modal.open', { timeout: 4000 }); }catch(e){ r5 = false; }
  ok(r5 && !(await cm(p)).open && (await calls(p)).length === 1, '5) مفيش ناقص → نافذة J&T على طول (سؤال واحد ومن غير مودال)');
  await closeJt(p);

  // 6) أعطال السؤال = الشحن بيكمّل
  for(const [mode, lbl] of [['missing', 'الدالة مش على السيرفر (PGRST202)'], ['notok', 'رد ok:false'], ['throw', 'النداء رمى خطأ']]){
    await setMode(p, mode);
    await p.click('#ship-auto');
    let r6 = true;
    try{ await p.waitForSelector('#jt-modal.open', { timeout: 3000 }); }catch(e){ r6 = false; }
    ok(r6 && !(await cm(p)).open, '6) ' + lbl + ' → نافذة J&T فتحت عادي');
    await closeJt(p);
  }
  await p.context().close();
}
{
  const p = await openApp();
  const r7 = await sHang(p);
  ok(!r7.early && r7.late, '7) السيرفر مابيردش → النافذة مافتحتش في 1.5ث وفتحت بعد المهلة (~4ث)');
  await p.context().close();
}
{
  const p = await openApp();
  const r8 = await sDouble(p);
  ok(r8.n === 1 && r8.m.open, '8) ضغطتين ورا بعض = سؤال واحد (' + r8.n + ') ومودال واحد');
  await p.context().close();
}
{
  const p = await openApp();
  const r9 = await sSwitch(p);
  ok(!r9.m.open && !r9.jt && r9.n === 1, '9) النافذة اتبدّلت لأوردر تاني واحنا بنسأل → مفيش مودال ولا نافذة J&T');
  await p.context().close();
}
{
  const p = await openApp();
  const r10 = await sNextModal(p);
  ok(r10.m.open && r10.m.noL.trim() === 'إلغاء', '10) المودال اللي بعده زراره رجع «' + r10.m.noL + '»');
  ok(!r10.jt && !r10.after.open, '10ب) وضغطة «إلغاء» فيه مابتشحنش');
  await p.context().close();
}
{
  // 11) المسار الكامل: اختار الخاصية واحفظ → مفيش ناقص
  const p = await openApp();
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  await p.click('#cmodal-ok');
  await p.waitForTimeout(200);
  await p.selectOption('#dcnt .prod-var', TURBO + ' — 4 دور');
  await p.click('#save-prod');
  await p.waitForFunction(() => window.__SAVES.length === 1, null, { timeout: 4000 });
  await p.waitForTimeout(350);
  const sv = await p.evaluate(() => window.__SAVES[0]);
  ok(sv.p_product_name === TURBO + ' — 4 دور (عدد 1)', '11) الحفظة بعتت الاسم بالخاصية: «' + sv.p_product_name + '»');
  await p.click('#ship-auto');
  let r11 = true;
  try{ await p.waitForSelector('#jt-modal.open', { timeout: 4000 }); }catch(e){ r11 = false; }
  ok(r11 && !(await cm(p)).open, '11ب) بعد الحفظ الشحن فتح من غير مودال');
  ok(r11 && (await p.textContent('#jt-cod')).indexOf('4 دور') >= 0, '11ج) ونافذة J&T فيها الخاصية');
  await p.context().close();
}

{
  const p = await openApp();
  const r12 = await sDirtyWhileAsking(p);
  ok(!r12.m.open && !r12.jt, '12) تعديل مش محفوظ واحنا بنسأل → مفيش مودال ولا نافذة J&T');
  ok(/ماتحفظش/.test(r12.toast), '12ب) والرسالة بتقول السبب: «' + r12.toast + '»');
  await p.context().close();
}

{
  const p = await openApp();
  const r13 = await sMismatch(p);
  ok(r13.m.open && /محتاج تأكيد/.test(r13.m.title) && r13.m.sub.indexOf('مكتوب «3 دور» والسعر سعر «4 دور»') >= 0, '13) mismatch → المودال بيقول المكتوب والسعر: «' + r13.m.title + '»');
  ok(r13.ed.v === LADDER + ' — 4 دور' && r13.ed.name === LADDER + ' — 4 دور', '13ب) «هختار الخاصية» حطّت خاصية السعر في القايمة والمنتج: «' + r13.ed.name + '»');
  ok(r13.ed.price === '1275' && r13.ed.need && /4 دور/.test(r13.ed.st) && /حفظ/.test(r13.ed.st), '13ج) السعر زي ما هو والسطر بيقول «راجعها واحفظ»: «' + r13.ed.st + '»');
  ok(!r13.jt && r13.saves === 0, '13د) مفيش حفظ ولا شحن لوحده — الموظف هو اللي بيدوس');
  await p.click('#save-prod');
  await p.waitForFunction(() => window.__SAVES.length === 1, null, { timeout: 4000 });
  const sv = await p.evaluate(() => window.__SAVES[0]);
  ok(sv.p_product_name === LADDER + ' — 4 دور (عدد 1)' && Number(sv.p_total_cost) === 1275, '13هـ) الحفظة ثبّتت الاسم بالخاصية بنفس الإجمالي: «' + sv.p_product_name + '» · ' + sv.p_total_cost);
  // kind=price: الخاصية من السعر بس
  await setMode(p, 'price');
  await openDetail(p, 'o3');
  await p.click('#ship-auto');
  await p.waitForFunction(() => getComputedStyle(document.getElementById('cmodal-backdrop')).display !== 'none', null, { timeout: 4000 });
  const mp = await cm(p);
  ok(/محتاج تأكيد/.test(mp.title) && mp.sub.indexOf('السعر سعر «4 دور» ومش مكتوبة') >= 0, '13و) kind=price → «السعر سعر … ومش مكتوبة في الأوردر»');
  await p.context().close();
}

// ════ المعايرات ════
console.log('\n  المعايرات:');
{
  const p = await openApp([['orders/ship.js', 'if(!gaps.length){ jtShipFlow(cur); return; }', 'jtShipFlow(cur); return;']]);
  const r = await sGap(p);
  ok(!(r.m.open && !r.jt), 'معايرة أ) من غير فحص الناقص → فحص 1 بيقع (نافذة J&T فتحت من غير سؤال)');
  await p.context().close();
}
{
  const p = await openApp([['core/modal.js', "var cancelHandler=function(){ close(); };", "var cancelHandler=function(){ close(); opts.onCancel&&opts.onCancel(); };"]]);
  await sGap(p);
  const r = await sBackdrop(p);
  ok(!(!r.m.open && !r.jt), 'معايرة ب) onCancel على الضغط برّه الصندوق → فحص 4 بيقع (اتشحن بالغلط)');
  await p.context().close();
}
{
  const p = await openApp([['core/modal.js', "$id('cmodal-cancel').textContent=opts.cancelLabel||'إلغاء';", "if(opts.cancelLabel) $id('cmodal-cancel').textContent=opts.cancelLabel;"]]);
  const r = await sNextModal(p);
  ok(!(r.m.open && r.m.noL.trim() === 'إلغاء'), 'معايرة ج) الاسم مابيرجعش «إلغاء» → فحص 10 بيقع («' + r.m.noL + '»)');
  await p.context().close();
}
{
  const p = await openApp([['orders/ship.js', '  if(gapBusy) return;\n', '']]);
  const r = await sDouble(p);
  ok(!(r.n === 1), 'معايرة د) من غير gapBusy → فحص 8 بيقع (' + r.n + ' سؤال)');
  await p.context().close();
}
{
  const p = await openApp([['orders/ship.js', 'if(!cur || cur.id !== ord.id || !shippable(cur)) return;', 'if(!cur || !shippable(cur)) return;']]);
  const r = await sSwitch(p);
  ok(!(!r.m.open && !r.jt), 'معايرة هـ) من غير فحص «نفس الأوردر» → فحص 9 بيقع');
  await p.context().close();
}
{
  const p = await openApp([['orders/ship.js', 'var t = setTimeout(function(){ fin([]); }, 4000);', 'var t = 0;']]);
  const r = await sHang(p);
  ok(!(!r.early && r.late), 'معايرة و) من غير مهلة الـ4ث → فحص 7 بيقع (الشحن واقف للأبد)');
  await p.context().close();
}

{
  const p = await openApp([['orders/ship.js', '    if(blockIfProductsDirty()) return;\n    if(!gaps.length)', '    if(!gaps.length)']]);
  const r = await sDirtyWhileAsking(p);
  ok(!(!r.m.open && !r.jt), 'معايرة ز) من غير الحارس التاني (بعد الرد) → فحص 12 بيقع');
  await p.context().close();
}

{
  const p = await openApp([['orders/ship.js', "vs.dispatchEvent(new Event('change', { bubbles: true }));", '']]);
  const r = await sMismatch(p);
  ok(!(r.ed.name === LADDER + ' — 4 دور'), 'معايرة ح) من غير تعبئة خاصية السعر → فحص 13ب بيقع (المنتج فضل «' + r.ed.name + '»)');
  await p.context().close();
}

await b.close();
console.log(bad ? `\n✗ ${bad} فحص وقع` : '\n✓ كله عدّى');
process.exit(bad ? 1 : 0);
