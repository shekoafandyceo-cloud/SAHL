// v97: طلب المندوب وشحنة الاستبدال من كارت الطلب، والسكانر — الواجهة الحقيقية ← الدوال الحقيقية (return-ship · jt-ship) ← Postgres محلي
// وشركات شحن متقلّدة. محتاج: bash returns-dryrun/local-reset.sh ثم returns-dryrun/up.sh · الاستخدام: node test-returns-ship.mjs [فولدر-صور]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const rq = createRequire(process.env.NODE_PKGS || import.meta.url); const { chromium } = rq('playwright'), pg = rq('pg');
const SHOTS = process.argv[2], PORT = 8896, O = `http://127.0.0.1:${PORT}`, FN = { 'return-ship': 'http://127.0.0.1:5596', 'jt-ship': 'http://127.0.0.1:5595' }, C = 'http://127.0.0.1:5597';
const T = '9c58b214-f11d-4de5-afc7-a0de0b903f36', EMP = '00000000-0000-4000-8000-0000000000e1', P = '00000000-0000-4000-8000-0000000000c1', oid = (k) => '00000000-0000-4000-8000-0000000' + k;
const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const srv = spawn('python3', [fileURLToPath(new URL('./spa-server.py', import.meta.url)), String(PORT), fileURLToPath(new URL('../app', import.meta.url))], { stdio: 'ignore' });
const db = new pg.Pool({ database: 'returns_dry' });
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log(c ? '  ✓' : '  ✗', m, c ? '' : JSON.stringify(x)?.slice(0, 600)); };
const asUser = async (sql, a = []) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local role authenticated'); await c.query(`select set_config('request.jwt.claim.sub',$1,true)`, [EMP]); const r = await c.query(sql, a); await c.query('commit'); return r.rows; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const one = async (q, a = []) => (await db.query(q, a)).rows[0], ctl = (o) => fetch(C + '/__ctl', { method: 'POST', body: JSON.stringify(o) }), log = async () => (await fetch(C + '/__log')).json();
await db.query(`delete from return_shipments; delete from return_requests; delete from wh_scan_lines; delete from wh_scans; delete from test_moves; delete from orders where exchange_of is not null`);
await ctl({ mode: '', bosta: [], jt: [], log: [], state: {}, trace: {} });
await db.query(`update orders set address='شارع 9 مدينة السلام عمارة 5 الدور التالت', ship_prov='القاهرة', ship_city='السلام', ship_area='النهضة', city='القاهرة', jt_freight=50.16, shipping_carrier='jt' where tenant_id=$1`, [T]);
await db.query(`update orders set customer_name='أحمد محمد' where order_uid='90001'; update orders set customer_name='سارة علي' where order_uid='90002'`);
const mk = async (k, kind, reason, d) => (await one(`insert into return_requests (tenant_id, order_id, order_uid, phone, kind, reason, description, status, delivered_at) select tenant_id, id, order_uid, phone, $2, $3, $4, 'approved', now() - interval '4 days' from orders where id=$1 returning id`, [oid(k), kind, reason, d])).id;
const rRet = await mk('90001', 'return', 'not_suitable', 'المقاس كبير على المكان ومحتاج أرجّعه. المنتج سليم زي ما هو.'), rEx = await mk('90002', 'exchange', 'defect', 'رجل السلم الخلفية معووجة ومش ثابت على الأرض.');
const exId = (await one(`insert into orders (tenant_id, order_uid, phone, customer_name, product_name, total_cost, city, address, status, exchange_of, ship_prov, ship_city, ship_area, shipping_weight_kg, customer_notes) values ($1,'W-901','01000000002','سارة علي','سلم معدني 3 دور (عدد 1)',0,'القاهرة','شارع 9 مدينة السلام عمارة 5','confirmed',$2,'القاهرة','السلام','النهضة',4,'استبدال لأوردر #90002 — المنتج القديم: سلم معدني 3 دور (عدد 1)') returning id`, [T, oid('90002')])).id;

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--headless=shell'] }); const errs = [];
async function open(path, o = {}) {
  const ctx = await b.newContext({ viewport: o.viewport || { width: 1440, height: 950 }, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const pull = async () => ({ rows: await asUser('select * from v_return_requests order by order_uid'), orders: (await db.query('select * from orders where tenant_id=$1', [T])).rows, ships: await asUser('select * from return_shipments') });
  await ctx.exposeFunction('__pgPull', pull);
  await ctx.exposeFunction('__pgRpc', async (f, a) => f === 'return_request_set' ? (await asUser('select return_request_set($1,$2,$3,$4,$5) r', [a.p_id, a.p_from, a.p_to, a.p_public_note, a.p_staff_note]))[0].r
    : f === 'wh_scan' ? (await asUser('select wh_scan($1,$2) r', [a.p_code, a.p_client_id]))[0].r : f === 'wh_unknown_in' ? (await asUser('select wh_unknown_in($1,$2,$3) r', [a.p_code, JSON.stringify(a.p_items), a.p_client_id]))[0].r
    : (await asUser('select wh_return_damaged($1) r', [a.p_code]))[0].r);
  await ctx.exposeFunction('__ef', async (slug, body) => { const r = await fetch(FN[slug], { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + EMP }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; });
  const L = JSON.stringify(await pull()).replaceAll(T, 't-test-1').replaceAll('<', '\\u003c');
  await ctx.addInitScript(`window.__ROLE='employee'; window.__TENANT={shipping_provider:'jt',has_shipping_api:false,sender_name:'عتبة',sender_phone:'01200000000'};`); await ctx.addInitScript(STUB);
  await ctx.addInitScript(`(function(){ var tn=function(x){return JSON.parse(JSON.stringify(x).split('${T}').join('t-test-1'));};
    var put=function(l){ window.__RETURNS=l.rows; window.__RETURN_SHIPS=l.ships; l.orders.forEach(function(o){ var a=window.__ORDERS,i=a.findIndex(function(x){return x.id===o.id;}); if(i<0) a.unshift(o); else Object.assign(a[i],o); }); };
    put(${L}); window.__STOCK_ONLY=1; window.__pull=function(){ return window.__pgPull().then(function(l){ put(tn(l)); }); };
    window.__RPC_HOOK=function(f,a){ if(['return_request_set','wh_scan','wh_unknown_in','wh_return_damaged'].indexOf(f)<0) return null; return window.__pgRpc(f,a).then(function(r){ return window.__pull().then(function(){ return {data:r,error:null}; }); }); };
    var of=window.fetch; window.fetch=function(u,o){ u=String(u); if(u.indexOf('/functions/v1/')<0) return of.apply(window,arguments); var s=u.split('/functions/v1/')[1]; window.__CALLS=(window.__CALLS||[]); var bd=JSON.parse(o.body); window.__CALLS.push([s,bd]);
      if(window.__LOSE){ return Promise.reject(new TypeError('Failed to fetch')); }
      return window.__ef(s,bd).then(function(r){ return window.__pull().then(function(){ return {ok:r.status<400,status:r.status,json:function(){return Promise.resolve(r.body);}}; }); }); };
    var mc=window.supabase.createClient; window.supabase.createClient=function(){ var c=mc.apply(this,arguments),from=c.from.bind(c); c.from=function(t){ var rows=t==='jt_pca'?[{id:1,prov:'القاهرة',city:'السلام',area:''},{id:2,prov:'الجيزة',city:'الدقي',area:''}]:t==='v_stock_products'?[{id:'${P}',name:'سلم معدني 3 دور',active:true,current_qty:5,unit_price:750,parent_id:null}]:null; if(!rows) return from(t);
      var q={}; ['select','order','eq','in','limit'].forEach(function(k){q[k]=function(){return q;};}); q.range=function(a){return Promise.resolve({data:a?[]:rows,error:null});}; q.then=function(f,g){return Promise.resolve({data:rows,error:null}).then(f,g);}; return q; }; return c; }; })();`);
  ctx.setDefaultTimeout(8000); await ctx.route((u) => u.protocol !== 'blob:' && u.hostname !== '127.0.0.1', (r) => r.abort());
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(O + path, { waitUntil: 'networkidle' }); await p.waitForSelector('#app', { state: 'visible' }); await p.waitForTimeout(400); return p;
}
const shot = async (p, f) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${f}.png` }); }, card = (p, o) => p.locator('.rt-card', { hasText: 'أوردر #' + o }), wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const stage = async (p, s) => { await p.click(`[data-rt-stage="${s}"]`); await p.waitForTimeout(150); }, wait = (p) => p.waitForTimeout(700), v = (p, s) => p.locator(s).inputValue();

console.log('1) استرجاع: اطلب مندوب Bosta');
let p = await open('/returns'); await p.waitForSelector('#rt-chips .jx-chip'); await stage(p, 'approved');
ok(await card(p, '90001').locator('[data-rt="pickup"]').count() === 1 && await card(p, '90002').locator('[data-rt="pickup"]').count() === 0, 'الزرار على الاسترجاع بس'); await shot(p, '1-card');
await card(p, '90001').locator('[data-rt="pickup"]').click(); await p.waitForFunction(() => /111|112/.test(document.querySelector('#sb-fee').textContent));
let fee = await p.locator('#sb-fee').innerText(); ok(/حوالي 112 ج/.test(fee) && /50 رايح \+ 112 راجع = 162 ج/.test(fee) && /يتخصم من فلوسه/.test(fee), 'السعر من Bosta، والشحن رايح جاي على العميل بالرقم', fee);
ok(/النهض/.test(await v(p, '#sb-dist')) && /شارع 9/.test(await v(p, '#sb-addr')) && /سلم/.test(await v(p, '#sb-items')) && /162 جنيه/.test(await v(p, '#sb-pub')), 'المنطقة والعنوان والمنتج ورسالة العميل جاهزين'); await shot(p, '2-pickup');
await p.fill('#sb-dist', 'منطقة من دماغي'); await p.click('#sb-go'); ok(/من القايمة/.test(await p.locator('#sb-err').innerText()) && !(await log()).bosta.length, 'منطقة مكتوبة بالإيد مابتتبعتش');
await p.selectOption('#sb-city', 'GIZ').catch(async () => p.selectOption('#sb-city', { index: 2 })); await p.waitForFunction(() => !document.querySelector('#sb-go').disabled); ok(await v(p, '#sb-dist') !== 'منطقة من دماغي', 'تغيير المحافظة بيفضّي المنطقة');
await p.selectOption('#sb-city', 'CAI'); await p.waitForFunction(() => !document.querySelector('#sb-go').disabled && /حوالي 112/.test(document.querySelector('#sb-fee').textContent));
await ctl({ mode: 'reject' }); await p.click('#sb-go'); await wait(p); ok(/Bosta رفضت/.test(await p.locator('#sb-err').innerText()) && !(await p.locator('#sb-go').isDisabled()), 'رفض: السبب بيبان والنافذة مفتوحة', await p.locator('#sb-err').innerText()); await ctl({ mode: '' });
await p.evaluate(() => { window.__LOSE = 1; }); await p.click('#sb-go'); await wait(p); ok(/مش هيتطلب مرتين/.test(await p.locator('#sb-err').innerText()), 'النت فصل = «دوس تاني»'); await p.evaluate(() => { window.__LOSE = 0; });
await p.dblclick('#sb-go'); await wait(p); let L = await log(); ok(L.bosta.length === 1 && !(await p.locator('#sb-modal').evaluate((e) => e.classList.contains('open'))), 'دبل كليك = مندوب واحد', L.bosta.length);
let t = await card(p, '90001').innerText(); ok(/المندوب لسه مااخدش/.test(t) && /حوالي 112 ج/.test(t) && await card(p, '90001').locator('[data-rt="pickup"]').count() === 0 && (await one('select status from return_requests where id=$1', [rRet])).status === 'pickup', 'الكارت: رقم الشحنة والسعر، والزرار راح', t); await shot(p, '3-requested');
const s1 = await one('select * from return_shipments where request_id=$1 and state <> $2', [rRet, 'failed']);
await card(p, '90001').locator('[data-to="cancelled"]').click(); ok(/لسه شغالة/.test(await p.locator('#cmodal-sub').innerText()), 'إلغاء والمندوب مطلوب = تنبيه'); await p.click('#cmodal-cancel');
await ctl({ state: { [s1.tracking_no]: { state: { code: 23, value: 'Picked up' }, timeline: [] } } }); await card(p, '90001').locator('[data-rt="ship-refresh"]').click(); await wait(p); ok(/المندوب أخد المنتج/.test(await card(p, '90001').innerText()), '«اسأل Bosta دلوقتي»', await card(p, '90001').innerText());

console.log('2) استبدال: J&T');
t = await card(p, '90002').innerText(); ok(/W-901/.test(t) && /لسه ماتشحنش/.test(t) && await card(p, '90002').locator('[data-rt="exchange"]').count() === 0, 'أوردر الاستبدال بيقول لسه ماتشحنش', t);
await card(p, '90002').locator('[data-rt="open-ex"]').click(); await p.waitForSelector('#ship-auto'); await p.click('#ship-auto'); await p.waitForSelector('#jt-modal.open'); await p.waitForFunction(() => !document.querySelector('#jt-go').disabled);
ok(await p.locator('#jt-ex').isVisible() && await p.locator('#jt-ex-on').isChecked() && await v(p, '#jt-take') === 'سلم معدني 3 دور (عدد 1)', 'المندوب ياخد القديم: متعلّم، والمنتج مكتوب', await v(p, '#jt-take')); await p.locator('#jt-ex').scrollIntoViewIfNeeded(); await shot(p, '4-jt');
await p.fill('#jt-take', ''); await p.click('#jt-go'); ok(/هياخد إيه/.test(await p.locator('#jt-err').innerText()) && !(await log()).jt.length, 'من غير القديم مابيتبعتش'); await p.fill('#jt-take', 'سلم معدني 3 دور القديم');
await p.click('#jt-go'); await p.waitForSelector('#jt-done', { state: 'visible' }); L = await log(); ok(L.jt.length && L.log.find((x) => x[1] === 'order/addOrder')[2].expressType === 'EX', 'شحنة استبدال', L.jt);
ok(/بوليصة الراجع: JEG/.test(await p.locator('#jt-note').innerText()) && /البوليصتين/.test(await p.locator('#jt-print').innerText()), 'رقم الراجع، و«اطبع البوليصتين»'); await p.locator('#jt-print').scrollIntoViewIfNeeded(); await shot(p, '5-jt-done');
const [pop] = await Promise.all([p.context().waitForEvent('page'), p.click('#jt-print')]); await p.waitForTimeout(900); ok((await p.evaluate(() => window.__CALLS)).some((c) => c[0] === 'return-ship' && c[1].action === 'awb') && (pop.isClosed() || /^blob:/.test(pop.url()) || pop.url() === 'about:blank'), 'البوليصتين من J&T نفسها', pop.url()); if (!pop.isClosed()) await pop.close();
await p.click('#jt-close'); await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector('#ovl').classList.remove('open')); await p.click('#rt-refresh'); await wait(p);
t = await card(p, '90002').innerText(); ok(/J&T · JEG/.test(t) && /اطبع البوليصتين/.test(t), 'الكارت شايف بوليصة الراجع', t);
let dbl = await p.evaluate(async () => { const m = await import('/js/orders/order-form.js'); return [m.ofReqShip({ reason: 'not_suitable', freight: 50.16 }), m.ofReqShip({ reason: 'defect', freight: 50 }), m.ofReqShip(undefined)]; }); ok(dbl.join() === '75,0,0', 'شحن الاستبدال على العميل للمقاس بس', dbl);

console.log('3) السكانر');
let w = await open('/warehouse'); const s2 = await one('select * from return_shipments where request_id=$1', [rEx]); const type = async (c) => { await w.click('#wh-input'); await w.keyboard.type(c, { delay: 2 }); await w.keyboard.press('Enter'); await w.waitForTimeout(700); };
await type(s2.tracking_no); t = await w.locator('#wh-result').innerText(); ok(/راجع من عميل/.test(t) && /#90002/.test(t) && /معووجة/.test(t) && /سليم، ضيفه/.test(t) && /فيه عيب، متضيفوش/.test(t), 'الكارت: من أنهي أوردر والعميل قال إيه', t); await shot(w, '6-scan');
ok((await one('select count(*)::int c from test_moves')).c === 0 && (await one('select status from return_requests where id=$1', [rEx])).status === 'inspect', '🔴 الضربة مابتضيفش مخزون · الطلب بقى «بيتفحص»');
await w.click('[data-wh-act="ret-bad"]'); await w.waitForTimeout(500); ok((await one('select inspected from return_shipments where id=$1', [s2.id])).inspected === 'damaged' && (await one('select count(*)::int c from test_moves')).c === 0, '«فيه عيب» = علامة بس');
await type(s1.tracking_no); t = await w.locator('#wh-result').innerText(); ok(/#90001/.test(t), 'رقم Bosta المسجّل بيتقري', t); await w.click('#wh-result [data-wh-act="unk-open"]'); await w.waitForTimeout(600); ok(/راجع من أوردر #90001/.test(await w.locator('#wh-unk').innerText()), 'نافذة الإضافة عارفة الأوردر'); await shot(w, '7-stock-in');
await w.locator('.wh-unk-p').first().click(); await w.click('[data-whu="save"]'); await w.waitForTimeout(700); ok((await one('select inspected from return_shipments where id=$1', [s1.id])).inspected === 'ok' && (await one('select count(*)::int c from test_moves')).c === 1, '«سليم» = قطعة واحدة دخلت');
await p.bringToFront(); await p.evaluate(() => window.__pull()); await p.click('#rt-refresh'); await wait(p); await stage(p, 'inspect'); t = await p.locator('#rt-list').innerText(); ok(/سليم واتضاف للمخزن/.test(t) && /فيه عيب، مااتضافش/.test(t), 'نتيجة الفحص على الكارتين', t); await shot(p, '8-inspected');

console.log('4) موبايل وليلي وأخطاء');
let m = await open('/returns', { viewport: { width: 390, height: 844 } }); await stage(m, 'all'); ok(await wide(m) <= 0, 'الموبايل مضبوط', await wide(m)); await db.query(`update return_shipments set state='cancelled' where request_id=$1`, [rRet]); await db.query(`update return_requests set status='approved' where id=$1`, [rRet]); await m.evaluate(() => window.__pull()); await m.click('#rt-refresh'); await wait(m); await stage(m, 'approved'); await card(m, '90001').locator('[data-rt="pickup"]').click(); await m.waitForFunction(() => /حوالي 112/.test(document.querySelector('#sb-fee').textContent)); await shot(m, '9-mobile');
ok(await m.evaluate(() => { const r = document.querySelector('#sb-modal .jt-box').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight + 1; }), 'النافذة جوّه الشاشة'); await m.evaluate(() => document.documentElement.classList.add('dark')); await shot(m, '10-dark');
ok(errs.length === 0, 'مفيش أخطاء JS', errs);
console.log(bad ? `\n✗ ${bad} من ${n} وقعوا` : `\n✓ ${n} فحص عدّوا`); await b.close(); await db.end(); srv.kill(); process.exit(bad ? 1 : 0);
