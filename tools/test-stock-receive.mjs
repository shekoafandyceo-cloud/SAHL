// «📥 استلام بضاعة» + كارت القيمة من غير السالب (1 ديسمبر — طلب المالك · v92)
//
// «مش عاوز كل يومين افضل اعمل جرد يدوي … المنتجات اللي فيها توزيعات بتبقى قارية بالسالب و دي بتأثر على … اجمالي قيمة المخزون».
//
// 1) كروت المخزون: القطع والقيمة بالعيلة ومن غير ما السالب ينقّص من غيره (29 قطعة · 18,320 ج — القديم 16 · 11,910) ·
//    بانر «أصناف بالسالب» بالأسماء («غير موزع» للأم) وزرار الاستلام · من غير سالب = مفيش بانر · صف «غير موزع (بالسالب)» في الجدول · XSS
// 2) النافذة (موظف): الزرار ظاهر ومضغوط (hit-test) و«إضافة منتج» مش ظاهر · خانة لكل صنف مستقل ولكل خاصية — الأم مالهاش خانة ·
//    المش نشط مش ظاهر · «غير موزع: -5» · البحث بيفلتر واللي اتكتب بيفضل
// 3) الكتابة والحفظ: أرقام هندي + حروف بتتشال · Enter = الخانة اللي بعدها ومابيحفظش · الملخص · `stock_receive` مرة واحدة بالسطور
//    والملاحظة وclient_id · شاشة «اتسجّل» بالأرقام · كروت الصفحة اتحدّثت
// 4) السيرفر مشغول = النافذة بالبيانات ونفس client_id في المحاولة التانية · variant_required = القايمة بتتجاب تاني
// 5) ضربة سكانر في خانة العدد (صفحة المخزون): الخانة بترجع لقيمتها ومفيش حفظ · كتابة بالإيد بسرعة البشر مابتتمسحش
// 6) التراجع من شاشة «اتسجّل»: أسباب بزراير → `stock_receive_undo` بالسبب → فورم نضيف وآخر استلامات مفتوحة
// 7) آخر استلامات: الموظف يلغي استلامه الحديث بس (مش بتاع غيره ولا القديم ولا الملغي) · الأدمن يلغي أي حاجة مااتلغتش
// 8) القفل: Escape وبرّه الصندوق مابيرموش اللي مكتوب · «إلغاء» بيقفل · من غير حاجة مكتوبة Escape بيقفل
// 9) صفحة السكانر: الزرار في الشريط (hit-test) · ضربة سكانر والنافذة مفتوحة = الخانة ترجع + `wh_scan` بالكود + النافذة فاضلة ·
//    كتابة والفوكس مش في خانة = مابتروحش لخانة السكان اللي ورا · بعد القفل الفوكس يرجع لخانة السكان
// 10) الموبايل 390: النافذة جوّه الشاشة · زرار الحفظ مضغوط · مفيش فوكس على خانة (الكيبورد مايطلعش لوحده)
// المعايرات (مرساة + حارس — المرساة المفقودة = فشل): المجموع القديم → 1 · البانر اتشال → 1 · خانة للأم → 2 · Enter بيحفظ → 3 ·
//   client_id جديد كل ضغطة → 4 · من غير إرجاع الخانة → 5 · canUndo دايماً → 7 · Escape بيقفل دايماً → 8 ·
//   من غير receiveIsOpen في captureActive → 9 · من غير onScan → 9
// تشغيل:  python3 tools/spa-server.py 8899 app &   ثم   cd tools && node --import ./clock-preload.mjs test-stock-receive.mjs
//   (من غير CLOCK — الساعة الثابتة بتوقّف حارس «أول 450ms» بتاع النافذة)
import { chromium } from 'playwright';
import fs from 'fs';

const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const ORIGIN = process.env.APP_ORIGIN || 'http://127.0.0.1:8899';
const SRC = {
  rcv: new URL('../app/js/stock/receive.js', import.meta.url),
  stock: new URL('../app/js/stock/stock.js', import.meta.url),
  wh: new URL('../app/js/warehouse/warehouse.js', import.meta.url)
};
const ROUTE = { rcv: '**/js/stock/receive.js', stock: '**/js/stock/stock.js', wh: '**/js/warehouse/warehouse.js' };
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if(!c) bad++; };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const T = 't-test-1';
const XSS = '<img src=x onerror="window.__XSS=1">';

const STOCK = [
  { id: 'p1', tenant_id: T, name: 'منظم المطبخ المتكامل', current_qty: 10, wholesale_price: 900, unit_price: 1499, active: true, parent_id: null, variant_label: null },
  { id: 'tr', tenant_id: T, name: 'تيربو بريمو', current_qty: -5, wholesale_price: 700, unit_price: 1150, active: true, parent_id: null, variant_label: null },
  { id: 'tr1', tenant_id: T, name: 'تيربو بريمو — 4 دور', current_qty: 20, wholesale_price: 680, unit_price: 1150, active: true, parent_id: 'tr', variant_label: '4 دور' },
  { id: 'tr2', tenant_id: T, name: 'تيربو بريمو — 5 دور', current_qty: -1, wholesale_price: 780, unit_price: 1465, active: true, parent_id: 'tr', variant_label: '5 دور' },
  { id: 'sl', tenant_id: T, name: 'سلم معدني', current_qty: -3, wholesale_price: 730, unit_price: 1275, active: true, parent_id: null, variant_label: null },
  { id: 'sl1', tenant_id: T, name: 'سلم معدني — 4 دور', current_qty: -5, wholesale_price: 780, unit_price: 1275, active: true, parent_id: 'sl', variant_label: '4 دور' },
  { id: 'fw', tenant_id: T, name: 'فواحه احجار', current_qty: -3, wholesale_price: 100, unit_price: 250, active: true, parent_id: null, variant_label: null },
  { id: 'xs', tenant_id: T, name: XSS, current_qty: -2, wholesale_price: 10, unit_price: 20, active: true, parent_id: null, variant_label: null },
  { id: 'old', tenant_id: T, name: 'منتج قديم', current_qty: 5, wholesale_price: 0, unit_price: 0, active: false, parent_id: null, variant_label: null }
];
// القطع: 10 + (−5+20−1) + 0 + 0 + 0 + 5 = 29 · القيمة: 9000 + (−3500+13600−780) = 18,320 — القديم (مجموع بالإشارة): 16 · 11,910
const QTY = '29', VAL = '18,320 ج';
const CLEAN = STOCK.filter(p => p.current_qty >= 0);

const BOARD = { ok: true, enabled: true, baseline_at: new Date().toISOString(), hold_cancel_requested: false, is_admin: true,
  counts: { not_scanned: 0, not_scanned_old: 0, pile: 0, pull: 0, leak: 0, leak_cancelled: 0, stale_pile: 0, courier: 0, courier_scanned: 0,
            closed_unscanned: 0, out_today: 0, in_today: 0, unmatched_lines: 0, negative_products: 0, in_delivered: 0 },
  lists: { not_scanned: [], pile: [], pull: [], leak: [], courier: [], closed_unscanned: [], in_delivered: [], today: [] },
  returns: { counts: { courier: 0, courier_done: 0, closed_today: 0, scanned_today: 0, missing: 0, missing_old: 0, transit: 0, n8n_only: 0 },
             courier: [], missing: [], scanned: [], transit: [] } };
const CODE = (n) => 'JEG0009000000' + String(n).padStart(2, '0');

// محاكاة السيرفر: stock_receive بيحرّك __STOCK ويسجّل في __RECEIPTS · __RCR(name,args) = رد مخصوص للمحاولة دي
const HOOK = `
window.__RC = []; window.__WHC = [];
window.__RPC_HOOK = function(name, args){
  if(name === 'wa_inbox_status') return { data:{ verified:true }, error:null };
  if(name === 'wh_board') return { data: window.__BOARD, error:null };
  if(name === 'wh_scan'){ window.__WHC.push(JSON.parse(JSON.stringify(args || {})));
    return { data:{ ok:true, code:'out_ok', tone:'ok', dir:'out', applied:true, scan_id:500 + window.__WHC.length,
      order:{ id:'o-1', uid:'18201', first_name:'منى', status:'BOSTA2', tracking_no:args.p_code, pieces:1, items:[{ text:'منظم المطبخ المتكامل', qty:1 }] },
      lines:[], warnings:[], options:[], dry:false }, error:null }; }
  if(String(name).indexOf('wh_') === 0) return { data:{ ok:true, code:'ok', rows:[] }, error:null };
  if(name !== 'stock_receive' && name !== 'stock_receive_undo') return null;
  window.__RC.push({ name: name, args: JSON.parse(JSON.stringify(args || {})) });
  var custom = window.__RCR ? window.__RCR(name, args || {}) : null;
  if(custom) return custom;
  var S = window.__STOCK, R = (window.__RECEIPTS = window.__RECEIPTS || []);
  if(name === 'stock_receive'){
    var id = 12 + R.length, tot = 0;
    var lines = (args.p_lines || []).map(function(l){
      var p = S.filter(function(x){ return x.id === l.product_id; })[0];
      p.current_qty += l.qty; tot += l.qty;
      return { product_id: l.product_id, name: p.name, qty: l.qty, movement_id: 'm' + l.product_id, qty_after: p.current_qty };
    });
    R.unshift({ id: id, tenant_id: '${T}', created_at: new Date().toISOString(), created_by: 'u1', created_by_name: 'أدمن الاختبار', note: args.p_note,
                lines: lines, total_qty: tot, reversed_at: null, reversed_by_name: null, reverse_reason: null });
    return { data:{ ok:true, code:'ok', receipt_id: id, lines: lines, total_qty: tot, by:'أدمن الاختبار' }, error:null };
  }
  var r = R.filter(function(x){ return x.id === args.p_receipt_id; })[0];
  if(!r) return { data:{ ok:false, code:'not_found' }, error:null };
  (r.lines || []).forEach(function(l){ var p = S.filter(function(x){ return x.id === l.product_id; })[0]; if(p) p.current_qty -= l.qty; });
  r.reversed_at = new Date().toISOString(); r.reversed_by_name = 'أدمن الاختبار'; r.reverse_reason = args.p_reason;
  return { data:{ ok:true, code:'ok', receipt_id: r.id, skipped: 0 }, error:null };
};`;

async function open(path, opts){
  opts = opts || {};
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => { console.log('  ⚠ pageerror:', e.message); bad++; });
  p.on('dialog', d => d.dismiss());
  if(opts.role) await p.addInitScript(`window.__ROLE = '${opts.role}';`);
  await p.addInitScript(STUB);
  await p.addInitScript(HOOK + `window.__STOCK = ${JSON.stringify(opts.stock || STOCK)}; window.__BOARD = ${JSON.stringify(BOARD)};
    window.__RECEIPTS = ${JSON.stringify(opts.receipts || [])};` + (opts.init || ''));
  for(const k of Object.keys(opts.patch || {})){
    const src = fs.readFileSync(SRC[k], 'utf8');
    const out = opts.patch[k](src);
    if(out === src) throw new Error('المعايرة مالقتش المرساة (درس 47): ' + k);
    await p.route(ROUTE[k], r => r.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: out }));
  }
  await p.goto(ORIGIN + path, { waitUntil: 'networkidle' });
  if(path === '/inventory'){
    await p.waitForSelector('#page-stock', { state: 'visible', timeout: 10000 });
    await p.waitForSelector('#prod-tbody table', { timeout: 8000 });
  } else {
    await p.waitForSelector('#page-warehouse', { state: 'visible', timeout: 10000 });
    await p.waitForFunction(() => document.querySelectorAll('#wh-chips .wh-chip').length > 0, null, { timeout: 8000 });
  }
  return p;
}
const hit = (p, sel) => p.evaluate((sel) => {
  const el = document.querySelector(sel); if(!el) return false;
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!x && (x === el || el.contains(x));
}, sel);
const toastTxt = p => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
const rc = (p, name) => p.evaluate(n => (window.__RC || []).filter(c => c.name === n), name);
const modal = p => p.evaluate(() => !!document.getElementById('rcv-modal'));
const val = (p, pid) => p.evaluate(pid => { const i = document.querySelector('.rcv-in[data-pid="' + pid + '"]'); return i ? i.value : null; }, pid);
async function openModal(p, sel){
  await p.click(sel || '#stock-receive-btn');
  await p.waitForSelector('#rcv-modal .rcv-in', { timeout: 6000 });
  await wait(520);                                  // حارس «أول 450ms»
}
// ضربة سكانر: keydown لكل زرار (ورا بعض من غير فجوة) + الحرف بيتكتب في الخانة اللي عليها الفوكس زي المتصفح، وEnter في الآخر
const burst = (p, code) => p.evaluate((code) => {
  const t = document.activeElement || document.body, isIn = t.tagName === 'INPUT';
  for(const ch of code.split('')){
    t.dispatchEvent(new KeyboardEvent('keydown', { code: /\d/.test(ch) ? 'Digit' + ch : 'Key' + ch, key: ch, bubbles: true, cancelable: true }));
    if(isIn){ const max = t.maxLength > 0 ? t.maxLength : 999; if(t.value.length < max){ t.value += ch; t.dispatchEvent(new Event('input', { bubbles: true })); } }
  }
  const ev = new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true });
  t.dispatchEvent(ev);
  return ev.defaultPrevented;
}, code);

// ── 1 · الكروت والبانر ──
async function cards(patch, stock){
  const p = await open('/inventory', { patch, stock });
  const R = await p.evaluate(() => {
    const neg = document.getElementById('stock-neg');
    document.querySelector('#prod-tbody tr.fam-row[data-fam="tr"]') && document.querySelector('#prod-tbody tr.fam-row[data-fam="tr"]').click();
    const pool = Array.from(document.querySelectorAll('#prod-tbody tr.var-row[data-parent="tr"] .pool-nm')).map(x => x.textContent.trim());
    const poolQty = Array.from(document.querySelectorAll('#prod-tbody tr.var-row[data-parent="tr"]')).filter(r => r.querySelector('.pool-nm')).map(r => r.querySelector('.qty-cell').textContent.trim());
    return { qty: document.getElementById('st-qty').textContent.trim(), val: document.getElementById('st-value').textContent.trim(),
      neg: neg && !neg.hidden, negTxt: neg ? neg.textContent : '', items: neg ? Array.from(neg.querySelectorAll('.stock-neg-i')).map(x => x.textContent.trim()) : [],
      btn: !!(neg && neg.querySelector('.stock-receive-btn')), img: document.querySelectorAll('#stock-neg img, #prod-tbody img').length, xss: window.__XSS || 0, pool, poolQty };
  });
  await p.context().close();
  return R;
}
const c1 = await cards();
ok(c1.qty === QTY && c1.val === VAL, '1أ) القطع والقيمة من غير ما السالب ينقّص من غيره: ' + c1.qty + ' · ' + c1.val + ' (القديم 16 · 11,910)');
ok(c1.neg && c1.items.length === 6 && c1.items.some(x => x.indexOf('تيربو بريمو (غير موزع)') === 0 && /-5$/.test(x)) && c1.items.some(x => x.indexOf('سلم معدني — 4 دور') === 0)
  && /«غير موزع» بالسالب/.test(c1.negTxt) && c1.btn, '1ب) بانر «أصناف بالسالب»: 6 أصناف بالأسماء («غير موزع» للأم) وزرار الاستلام — ' + c1.items.slice(0, 3).join(' | '));
ok(c1.pool.length === 1 && /بالسالب/.test(c1.pool[0]) && c1.poolQty[0] === '-5', '1ج) صف «غير موزع (بالسالب)» ظاهر في جدول العيلة: ' + c1.pool.join(',') + ' ' + c1.poolQty.join(','));
ok(c1.img === 0 && c1.xss === 0, '1د) اسم المنتج متهرّب في البانر والجدول (XSS)');
const c1b = await cards(null, CLEAN);
ok(!c1b.neg && c1b.items.length === 0 && c1b.qty === '35', '1هـ) من غير سالب = مفيش بانر (والقطع 35 = مجموع عادي)');
const c1x = await cards({ stock: s => s.replace("qty+=Math.max(0,fam[k].qty); val+=Math.max(0,fam[k].val);", "qty+=fam[k].qty; val+=fam[k].val;") });
ok(!(c1x.qty === QTY && c1x.val === VAL), '   (معايرة أ) المجموع بالإشارة زي القديم → 1أ بيقع (' + c1x.qty + ' · ' + c1x.val + ')');
const c1y = await cards({ stock: s => s.replace("if(!neg.length){ el.hidden=true; el.innerHTML=''; return; }", "if(neg.length>=0){ el.hidden=true; el.innerHTML=''; return; }") });
ok(!c1y.neg, '   (معايرة ب) البانر اتشال → 1ب بيقع');

// ── 2 + 3 · النافذة والحفظ (موظف) ──
async function flow(patch){
  const p = await open('/inventory', { role: 'employee', patch });
  const pre = { btnHit: await hit(p, '#stock-receive-btn'), addShown: await p.evaluate(() => { const x = document.getElementById('add-product-btn'); return !!x && x.offsetParent !== null; }) };
  await openModal(p);
  const list = await p.evaluate(() => ({
    ins: Array.from(document.querySelectorAll('#rcv-modal .rcv-in')).map(i => i.getAttribute('data-pid')),
    fams: Array.from(document.querySelectorAll('#rcv-modal .rcv-fam-h')).map(x => x.textContent.trim().split(' —')[0]),
    pool: Array.from(document.querySelectorAll('#rcv-modal .rcv-pool')).map(x => x.textContent.trim()),
    txt: document.getElementById('rcv-modal').textContent, img: document.querySelectorAll('#rcv-modal img').length,
    focus: document.activeElement && document.activeElement.id, saveOff: document.querySelector('#rcv-modal [data-rcv="save"]').disabled
  }));
  // كتابة حقيقية: أرقام هندي · حروف بتتشال · Enter = الخانة اللي بعدها
  await p.click('.rcv-in[data-pid="p1"]');
  await p.keyboard.type('٥٠');
  await p.keyboard.press('Enter');
  const afterEnter = await p.evaluate(() => ({ pid: document.activeElement && document.activeElement.getAttribute('data-pid'), calls: window.__RC.length, open: !!document.getElementById('rcv-modal') }));
  if(!(await p.$('#rcv-q'))){ await p.context().close(); return { pre, list, afterEnter }; }      // (معايرة) Enter حفظ = مفيش فورم نكمّل عليه
  await p.keyboard.type('2a0');
  // البحث بيفلتر واللي اتكتب بيفضل
  await p.fill('#rcv-q', 'سلم');
  const filt = await p.evaluate(() => Array.from(document.querySelectorAll('#rcv-modal .rcv-in')).map(i => i.getAttribute('data-pid')));
  await p.fill('#rcv-q', '');
  const kept = { p1: await val(p, 'p1'), tr1: await val(p, 'tr1') };
  await p.fill('#rcv-note', 'مورد الحديد');
  const sum = await p.evaluate(() => document.getElementById('rcv-sum').textContent);
  const saveHit = await hit(p, '#rcv-modal [data-rcv="save"]');
  await p.click('#rcv-modal [data-rcv="save"]');
  await p.waitForSelector('#rcv-modal .rcv-done', { timeout: 6000 }).catch(() => {});
  await wait(500);
  const calls = await rc(p, 'stock_receive');
  const done = await p.evaluate(() => ({ view: !!document.querySelector('#rcv-modal .rcv-done'), txt: (document.querySelector('#rcv-modal .rcv-done') || {}).textContent || '',
    its: Array.from(document.querySelectorAll('#rcv-modal .rcv-done-it')).map(x => x.textContent.replace(/\s+/g, ' ').trim()),
    qty: document.getElementById('st-qty').textContent.trim() }));
  await p.context().close();
  return { pre, list, afterEnter, filt, kept, sum, saveHit, calls, done };
}
const f = await flow();
ok(f.pre.btnHit && !f.pre.addShown, '2أ) الموظف: زرار «📥 استلام بضاعة» ظاهر ومضغوط و«إضافة منتج» مش ظاهر');
ok(JSON.stringify(f.list.ins) === JSON.stringify(['p1', 'tr1', 'tr2', 'sl1', 'fw', 'xs']) && JSON.stringify(f.list.fams) === JSON.stringify(['تيربو بريمو', 'سلم معدني'])
  && f.list.txt.indexOf('منتج قديم') < 0, '2ب) خانة لكل مستقل ولكل خاصية — الأم مالهاش خانة والمش نشط مش ظاهر: ' + f.list.ins.join(','));
ok(f.list.pool.length === 2 && /غير موزع: -5/.test(f.list.pool[0]) && f.list.img === 0 && f.list.focus === 'rcv-q' && f.list.saveOff,
  '2ج) «غير موزع: -5» تحت العيلة · الاسم متهرّب · الفوكس على البحث · «سجّل» مقفول من غير أعداد');
ok(f.afterEnter.pid === 'tr1' && f.afterEnter.calls === 0 && f.afterEnter.open, '3أ) Enter في خانة العدد = الخانة اللي بعدها ومابيحفظش');
ok(JSON.stringify(f.filt) === JSON.stringify(['sl1']) && f.kept.p1 === '50' && f.kept.tr1 === '20', '3ب) البحث بيفلتر (سلم ← خانة واحدة) واللي اتكتب بيفضل: هندي «٥٠» = 50 · «2a0» = 20');
ok(/70/.test(f.sum) && /2/.test(f.sum) && f.saveHit, '3ج) الملخص «هتضيف 70 قطعة على 2 أصناف» وزرار الحفظ مضغوط: ' + f.sum.trim());
const a0 = (f.calls[0] || {}).args || {};
ok(f.calls.length === 1 && JSON.stringify(a0.p_lines) === JSON.stringify([{ product_id: 'p1', qty: 50 }, { product_id: 'tr1', qty: 20 }]) && a0.p_note === 'مورد الحديد'
  && /^[0-9a-f-]{36}$/.test(a0.p_client_id || ''), '3د) `stock_receive` مرة واحدة بالسطور والملاحظة وclient_id');
ok(f.done.view && /70/.test(f.done.txt) && f.done.its.length === 2 && /\+50/.test(f.done.its[0]) && /60/.test(f.done.its[0]) && /\+20/.test(f.done.its[1]) && /40/.test(f.done.its[1]) && f.done.qty === '99',
  '3هـ) شاشة «اتسجّل»: +50 (الرصيد بقى 60) · +20 (40) — وكروت الصفحة اتحدّثت (99 قطعة): ' + f.done.its.join(' | '));
const f2 = await flow({ rcv: s => s.replace("    h += '<div class=\"rcv-fam\"><div class=\"rcv-fam-h\">'", "    h += rowHtml(p, p.name || '');\n    h += '<div class=\"rcv-fam\"><div class=\"rcv-fam-h\">'") });
ok(JSON.stringify(f2.list.ins) !== JSON.stringify(['p1', 'tr1', 'tr2', 'sl1', 'fw', 'xs']), '   (معايرة ج) خانة للأم → 2ب بيقع (' + f2.list.ins.join(',') + ')');
const f3 = await flow({ rcv: s => s.replace(/e\.preventDefault\(\);\s+\/\/ Enter مابيحفظش/, "e.preventDefault(); save(); return;") });
ok(!(f3.afterEnter.pid === 'tr1' && f3.afterEnter.calls === 0), '   (معايرة د) Enter بيحفظ → 3أ بيقع (نداءات ' + f3.afterEnter.calls + ')');

// ── 4 · السيرفر مشغول ثم variant_required ──
async function busy(patch){
  const p = await open('/inventory', { patch, init: `window.__N = 0; window.__RCR = function(name){ if(name !== 'stock_receive') return null; window.__N++;
    if(window.__N === 1) return { data:{ ok:false, code:'busy' }, error:null };
    if(window.__N === 2) return { data:{ ok:false, code:'variant_required', product_id:'p1', name:'x' }, error:null };
    return null; };` });
  await openModal(p);
  await p.fill('.rcv-in[data-pid="p1"]', '7');
  await p.click('#rcv-modal [data-rcv="save"]'); await wait(400);
  const a = { open: await modal(p), v: await val(p, 'p1'), toast: await toastTxt(p), done: await p.evaluate(() => !!document.querySelector('#rcv-modal .rcv-done')) };
  const q0 = await p.evaluate(() => window.__calls.filter(c => c.table === 'v_stock_products').length);
  await p.click('#rcv-modal [data-rcv="save"]'); await wait(500);
  const q1 = await p.evaluate(() => window.__calls.filter(c => c.table === 'v_stock_products').length);
  const t2 = await toastTxt(p);
  const calls = await rc(p, 'stock_receive');
  await p.context().close();
  return { a, calls, reload: q1 - q0, t2 };
}
const b4 = await busy();
ok(b4.a.open && !b4.a.done && b4.a.v === '7' && /مشغول/.test(b4.a.toast), '4أ) السيرفر مشغول = النافذة فاضلة بالعدد ورسالة واضحة');
ok(b4.calls.length === 2 && b4.calls[0].args.p_client_id === b4.calls[1].args.p_client_id, '4ب) المحاولة التانية بنفس client_id (السيرفر بيرجّع نفس النتيجة — مش استلامين)');
ok(b4.reload >= 1 && /ألوان/.test(b4.t2), '4ج) variant_required = القايمة بتتجاب تاني ورسالة «بقى ليه ألوان»');
const b4x = await busy({ rcv: s => s.replace("p_client_id: s.cid }", "p_client_id: uuid() }") });
ok(!(b4x.calls.length === 2 && b4x.calls[0].args.p_client_id === b4x.calls[1].args.p_client_id), '   (معايرة هـ) client_id جديد كل ضغطة → 4ب بيقع');

// ── 5 · ضربة سكانر في خانة العدد (صفحة المخزون) ──
async function scanIn(patch){
  const p = await open('/inventory', { patch });
  await openModal(p);
  await p.click('.rcv-in[data-pid="p1"]');
  await p.keyboard.type('12', { delay: 90 });
  const prevented = await burst(p, CODE(1));
  await wait(200);
  const a = { v: await val(p, 'p1'), toast: await toastTxt(p), prevented, calls: (await rc(p, 'stock_receive')).length, sum: await p.evaluate(() => document.getElementById('rcv-sum').textContent) };
  // كتابة بالإيد بسرعة البشر (60ms بين الزراير) في البحث + Enter = مابتتمسحش
  await p.click('#rcv-q');
  await p.keyboard.type('JEG00054', { delay: 60 });
  await p.keyboard.press('Enter');
  const hand = await p.evaluate(() => document.getElementById('rcv-q').value);
  await p.context().close();
  return { a, hand };
}
const s5 = await scanIn();
ok(s5.a.v === '12' && s5.a.prevented && /اتضرب كود/.test(s5.a.toast) && s5.a.calls === 0 && /12/.test(s5.a.sum), '5أ) ضربة سكانر في خانة العدد: الخانة رجعت «12» · رسالة · مفيش حفظ');
ok(s5.hand === 'JEG00054', '5ب) كتابة بالإيد بسرعة البشر + Enter مابتتمسحش («' + s5.hand + '»)');
const s5x = await scanIn({ rcv: s => s.replace("if(start && start.el && document.contains(start.el)){ start.el.value = start.val; onInput({ target: start.el }); }", "") });
ok(s5x.a.v !== '12', '   (معايرة و) من غير إرجاع الخانة → 5أ بيقع (الخانة بقت «' + s5x.a.v + '»)');

// ── 6 · التراجع من شاشة «اتسجّل» ──
{
  const p = await open('/inventory');
  await openModal(p);
  await p.fill('.rcv-in[data-pid="fw"]', '10');
  await p.click('#rcv-modal [data-rcv="save"]');
  await p.waitForSelector('#rcv-modal .rcv-done', { timeout: 6000 });
  await wait(300);
  const q1 = await p.evaluate(() => document.getElementById('st-qty').textContent.trim());
  await p.click('#rcv-modal [data-rcv="undo"]');
  const why = await p.evaluate(() => Array.from(document.querySelectorAll('#rcv-modal [data-rcv="why"]')).map(x => x.textContent.trim()));
  await p.click('#rcv-modal [data-rcv="why"][data-i="0"]');
  await p.waitForSelector('#rcv-modal .rcv-in', { timeout: 6000 });
  await wait(500);
  const u = await rc(p, 'stock_receive_undo');
  const st = await p.evaluate(() => ({ form: !!document.querySelector('#rcv-modal #rcv-q'), recOpen: !!(document.getElementById('rcv-rec') || {}).open,
    rev: document.querySelectorAll('#rcv-modal .rcv-rc.rev').length, revTxt: (document.querySelector('#rcv-modal .rcv-rc-x') || {}).textContent || '',
    qty: document.getElementById('st-qty').textContent.trim(), fw: (document.querySelector('.rcv-in[data-pid="fw"]') || {}).value }));
  ok(q1 === '36' && JSON.stringify(why) === JSON.stringify(['رقم غلط', 'صنف غلط', 'اتسجّل مرتين']) && u.length === 1 && u[0].args.p_receipt_id === 12 && u[0].args.p_reason === 'رقم غلط',
    '6أ) «↩️ غلطت — الغيه»: أسباب بزراير → `stock_receive_undo` بالاستلام والسبب (من غير كتابة)');
  ok(st.form && st.recOpen && st.rev === 1 && /رقم غلط/.test(st.revTxt) && st.qty === QTY && st.fw === '',
    '6ب) بعد الإلغاء: فورم نضيف · «آخر استلامات» مفتوحة وفيها «↩️ اتلغى (رقم غلط)» · الكروت رجعت ' + st.qty);
  await p.context().close();
}

// ── 7 · آخر استلامات: مين يلغي إيه ──
const mins = (m) => new Date(Date.now() - m * 60000).toISOString();
const RECS = [
  { id: 31, tenant_id: T, created_at: mins(5), created_by: 'u1', created_by_name: 'أنا', note: null, lines: [{ product_id: 'p1', name: 'منظم المطبخ المتكامل', qty: 5 }], total_qty: 5, reversed_at: null },
  { id: 30, tenant_id: T, created_at: mins(6), created_by: 'u2', created_by_name: 'زميلي', note: 'مورد', lines: [{ product_id: 'p1', name: XSS, qty: 3 }], total_qty: 3, reversed_at: null },
  { id: 29, tenant_id: T, created_at: mins(40), created_by: 'u1', created_by_name: 'أنا', note: null, lines: [{ product_id: 'fw', name: 'فواحه احجار', qty: 9 }], total_qty: 9, reversed_at: null },
  { id: 28, tenant_id: T, created_at: mins(3), created_by: 'u1', created_by_name: 'أنا', note: null, lines: [{ product_id: 'fw', name: 'فواحه احجار', qty: 2 }], total_qty: 2, reversed_at: mins(2), reversed_by_name: 'أنا', reverse_reason: 'رقم غلط' }
];
async function recent(role, patch){
  const p = await open('/inventory', { role, receipts: RECS, patch });
  await openModal(p);
  await p.click('#rcv-rec summary');
  await p.waitForSelector('#rcv-modal .rcv-rc', { timeout: 6000 });
  const R = await p.evaluate(() => ({ rows: document.querySelectorAll('#rcv-modal .rcv-rc').length,
    undo: Array.from(document.querySelectorAll('#rcv-modal .rcv-rc [data-rcv="undo"]')).map(x => Number(x.getAttribute('data-id'))),
    img: document.querySelectorAll('#rcv-modal img').length, xss: window.__XSS || 0 }));
  await p.context().close();
  return R;
}
const r7e = await recent('employee'), r7a = await recent('admin');
ok(r7e.rows === 4 && JSON.stringify(r7e.undo) === JSON.stringify([31]) && r7e.img === 0 && r7e.xss === 0, '7أ) الموظف يلغي استلامه الحديث بس — مش بتاع زميله ولا اللي عدّى 15 دقيقة ولا الملغي: [' + r7e.undo + ']');
ok(JSON.stringify(r7a.undo) === JSON.stringify([31, 30, 29]), '7ب) الأدمن يلغي أي استلام مااتلغاش: [' + r7a.undo + ']');
const r7x = await recent('employee', { rcv: s => s.replace("if(!r || r.reversed_at) return false;\n  if(isAdminUser()) return true;", "if(!r || r.reversed_at) return false;\n  if(r) return true;") });
ok(JSON.stringify(r7x.undo) !== JSON.stringify([31]), '   (معايرة ز) canUndo لأي حد → 7أ بيقع ([' + r7x.undo + '])');

// ── 8 · القفل مابيرميش اللي مكتوب ──
async function closing(patch){
  const p = await open('/inventory', { patch });
  await openModal(p);
  await p.keyboard.press('Escape'); await wait(150);
  const emptyEsc = !(await modal(p));
  await openModal(p);
  await p.fill('.rcv-in[data-pid="p1"]', '4');
  await p.keyboard.press('Escape'); await wait(150);
  const esc = await modal(p);
  if(!esc){ await p.context().close(); return { emptyEsc, esc }; }       // (معايرة) Escape قفل = مفيش نافذة نكمّل عليها
  await p.mouse.click(8, 8); await wait(150);
  const back = await modal(p);
  const kept = await val(p, 'p1');
  await p.click('#rcv-modal .rcv-acts [data-rcv="close"]'); await wait(150);
  const closed = !(await modal(p));
  await p.context().close();
  return { emptyEsc, esc, back, kept, closed };
}
const c8 = await closing();
ok(c8.emptyEsc && c8.esc && c8.back && c8.kept === '4' && c8.closed, '8) Escape من غير أعداد بيقفل · بأعداد مكتوبة Escape وبرّه الصندوق مابيرموهاش · «إلغاء» بيقفل');
const c8x = await closing({ rcv: s => s.replace("else if(st.view === 'done' || !lines().length) close();", "else close();") });
ok(!c8x.esc, '   (معايرة ح) Escape بيقفل دايماً → 8 بيقع');

// ── 9 · صفحة السكانر ──
async function wh(patch){
  const p = await open('/warehouse', { patch });
  await p.click('#wh-input');
  const btnHit = await hit(p, '#wh-receive');
  await openModal(p, '#wh-receive');
  await p.click('.rcv-in[data-pid="p1"]');
  await p.keyboard.type('12', { delay: 90 });
  await burst(p, CODE(1));
  await wait(700);
  const a = { v: await val(p, 'p1'), open: await modal(p), scans: await p.evaluate(() => window.__WHC.map(x => x.p_code)), toast: await toastTxt(p) };
  // الفوكس مش في خانة (ضغطة على عنوان النافذة) + زرار = مايروحش لخانة السكان اللي ورا
  await p.click('#rcv-modal .rcv-h b');
  await p.keyboard.press('7'); await wait(120);
  const stray = await p.evaluate(() => ({ ae: document.activeElement && document.activeElement.id, inp: document.getElementById('wh-input').value }));
  await p.evaluate(() => { const x = document.querySelector('#rcv-modal .rcv-box'); if(x) x.focus(); });
  await burst(p, CODE(2));
  await wait(700);
  const scans2 = await p.evaluate(() => window.__WHC.map(x => x.p_code));
  await p.click('#rcv-modal .rcv-acts [data-rcv="close"]'); await wait(250);
  const after = await p.evaluate(() => ({ open: !!document.getElementById('rcv-modal'), ae: document.activeElement && document.activeElement.id }));
  await p.context().close();
  return { btnHit, a, stray, scans2, after };
}
const w9 = await wh();
ok(w9.btnHit, '9أ) زرار «📥 استلام بضاعة» في شريط السكانر ظاهر ومضغوط');
ok(w9.a.v === '12' && w9.a.open && JSON.stringify(w9.a.scans) === JSON.stringify([CODE(1)]) && /السكان اتسجّل/.test(w9.a.toast),
  '9ب) ضربة سكانر والنافذة مفتوحة: الخانة «12» زي ما هي · `wh_scan` بالكود · النافذة فاضلة');
ok(w9.stray.ae !== 'wh-input' && w9.stray.inp === '', '9ج) كتابة والفوكس مش في خانة = مابتروحش لخانة السكان اللي ورا النافذة (الفوكس: ' + (w9.stray.ae || 'الصندوق') + ')');
ok(JSON.stringify(w9.scans2) === JSON.stringify([CODE(1), CODE(2)]), '9د) ضربة والفوكس على الصندوق = سكان واحد برضه (مش مرتين): ' + w9.scans2.length);
ok(!w9.after.open && w9.after.ae === 'wh-input', '9هـ) بعد القفل الفوكس يرجع لخانة السكان');
const w9x = await wh({ wh: s => s.replace("  if(receiveIsOpen()) return false;\n", "") });
ok(!(w9x.stray.ae !== 'wh-input' && w9x.stray.inp === ''), '   (معايرة ط) من غير receiveIsOpen في captureActive → 9ج بيقع (الفوكس راح «' + w9x.stray.ae + '»)');
const w9y = await wh({ wh: s => s.replace("    onScan: whReceiveScan,\n", "") });
ok(!(JSON.stringify(w9y.a.scans) === JSON.stringify([CODE(1)])), '   (معايرة ي) من غير onScan → 9ب بيقع (السكان ضاع: ' + w9y.a.scans.length + ')');

// ── 10 · الموبايل ──
{
  const p = await open('/inventory', { viewport: { width: 390, height: 844 }, role: 'employee' });
  await p.evaluate(() => document.getElementById('stock-receive-btn').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await openModal(p);
  const m = await p.evaluate(() => {
    const box = document.querySelector('#rcv-modal .rcv-box').getBoundingClientRect();
    return { w: box.width, left: box.left, right: box.right, vw: window.innerWidth, over: document.documentElement.scrollWidth > window.innerWidth + 1,
      ae: document.activeElement && document.activeElement.tagName, inW: document.querySelector('#rcv-modal .rcv-in').getBoundingClientRect().width };
  });
  await p.fill('.rcv-in[data-pid="p1"]', '3');
  const saveHit = await hit(p, '#rcv-modal [data-rcv="save"]');
  ok(m.left >= 0 && m.right <= m.vw + 1 && !m.over && m.ae !== 'INPUT' && m.inW >= 60 && saveHit,
    '10) الموبايل 390: النافذة جوّه الشاشة (' + Math.round(m.w) + 'px) · زرار الحفظ مضغوط · مفيش فوكس على خانة');
  await p.context().close();
}

await b.close();
console.log(bad ? '\n❌ ' + bad + ' فحص وقع' : '\n✅ كله تمام');
process.exit(bad ? 1 : 0);
