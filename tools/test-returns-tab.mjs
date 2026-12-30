// تاب «الاستبدال والاسترجاع» في سهل على Chromium ← الواجهة الحقيقية ← return_request_set الحقيقية على Postgres المحلي
// (مش رد متألّف)، والطلب نفسه جاي من الـEdge Function زي ما العميل هيبعته. شوف tools/returns-dryrun/.
// محتاج: returns_dry + shim + return-form شغالين · الاستخدام: node test-returns-tab.mjs [فولدر-صور]
import { createRequire } from 'node:module'; import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const rq = createRequire(process.env.NODE_PKGS || import.meta.url); const { chromium } = rq('playwright'), pg = rq('pg');
const SHOTS = process.argv[2], EF = 'http://127.0.0.1:5598', PORT = 8897, O = `http://127.0.0.1:${PORT}`;
const T = '9c58b214-f11d-4de5-afc7-a0de0b903f36', ADM = '00000000-0000-4000-8000-0000000000a1', EMP = '00000000-0000-4000-8000-0000000000e1';
const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const srv = spawn('python3', [fileURLToPath(new URL('./spa-server.py', import.meta.url)), String(PORT), fileURLToPath(new URL('../app', import.meta.url))], { stdio: 'ignore' });
const db = new pg.Pool({ database: 'returns_dry' });
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log(c ? '  ✓' : '  ✗', m, c ? '' : JSON.stringify(x)); };
const asUser = async (uid, sql, a = []) => { const c = await db.connect(); try { await c.query('begin'); await c.query('set local role authenticated'); await c.query(`select set_config('request.jwt.claim.sub',$1,true)`, [uid]); const r = await c.query(sql, a); await c.query('commit'); return r.rows; } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); } };
const ef = async (b) => (await fetch(EF, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.9.' + Math.floor(Math.random() * 250) + '.7' }, body: JSON.stringify(b) })).json();
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 1)]), MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(800, 2)]);
const send = async (order, phone, kind, reason, description) => {
  const c = await ef({ action: 'check', order, phone }), u = await ef({ action: 'upload', token: c.token, files: [{ kind: 'image', mime: 'image/jpeg', size: JPG.length }, { kind: 'image', mime: 'image/jpeg', size: JPG.length }, { kind: 'video', mime: 'video/mp4', size: MP4.length }] });
  for (const [i, b, t] of [[0, JPG, 'image/jpeg'], [1, JPG, 'image/jpeg'], [2, MP4, 'video/mp4']]) await fetch(u.urls[i], { method: 'PUT', headers: { 'content-type': t }, body: b });
  return ef({ action: 'submit', token: c.token, upload_id: u.upload_id, kind, reason, description });
};
await db.query('delete from return_form_hits; delete from return_requests; delete from return_uploads; delete from storage.objects');
await db.query(`update orders set customer_name = 'عميل <img src=x id=xss>' where order_uid = '90007'`);
const r1 = await send('90001', '01000000001', 'exchange', 'defect', 'رجل السلم الخلفية معووجة ومش ثابت على الأرض. عايز واحد بداله.');
const r2 = await send('90002', '01000000002', 'return', 'defect', 'المنتج وصل فيه كسر في الرجل ومحتاج أرجّعه.');
ok(r1.ok && r2.ok, 'طلبين دخلوا من صفحة العميل', [r1, r2]);
await db.query(`update return_requests set created_at = now() - interval '2 days' where order_uid = '90001'`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--headless=shell'] });
const errs = [];
async function open(role, path, o = {}) {
  const uid = role === 'admin' ? ADM : EMP, ctx = await b.newContext({ viewport: o.viewport || { width: 1440, height: 950 }, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  await ctx.exposeFunction('__pgList', async () => ({ rows: (await asUser(uid, 'select * from v_return_requests')), log: await asUser(uid, 'select * from return_request_log order by id') }));
  await ctx.exposeFunction('__pgSet', async (a) => (await asUser(uid, 'select return_request_set($1,$2,$3,$4,$5) r', [a.p_id, a.p_from, a.p_to, a.p_public_note, a.p_staff_note]))[0].r);
  const list = JSON.parse(JSON.stringify({ rows: await asUser(uid, 'select * from v_return_requests'), log: await asUser(uid, 'select * from return_request_log order by id') }));
  const fix = (x) => JSON.stringify(x).replaceAll(T, 't-test-1').replaceAll('<', '\\u003c');
  await ctx.addInitScript(`window.__ROLE='${role}';${o.missing ? 'window.__RETURNS_MISSING=true;' : ''}`); await ctx.addInitScript(STUB);
  await ctx.addInitScript(`(function(){ var tn=function(x){return JSON.parse(JSON.stringify(x).split('${T}').join('t-test-1'));};
    window.__RETURNS=${fix(list.rows)}; window.__RETURN_LOG=${fix(list.log)}; var PIC='data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="%23c9d4dd"/></svg>';
    window.__MEDIA={}; window.__RETURNS.forEach(function(r){ (r.files||[]).forEach(function(f){ window.__MEDIA[f.path]=PIC; }); });
    window.__pull=function(){ return window.__pgList().then(function(l){ window.__RETURNS=tn(l.rows); window.__RETURN_LOG=tn(l.log); }); };
    window.__RPC_HOOK=function(name,a){ if(name!=='return_request_set') return null; return window.__pgSet(a).then(function(r){ return window.__pull().then(function(){ return {data:r,error:null}; }); }); }; })();`);
  ctx.setDefaultTimeout(6000); await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.goto(O + path, { waitUntil: 'networkidle' }); await p.waitForSelector('#app', { state: 'visible' }); await p.waitForTimeout(400); return p;
}
const shot = async (p, f) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${f}.png` }); };
const txt = (p, s) => p.locator(s).innerText(), st = async (o) => (await db.query('select * from return_requests where order_uid=$1 order by created_at desc limit 1', [o])).rows[0];
const card = (p, o) => p.locator('.rt-card', { hasText: '#' + o }), stage = (p, k) => p.click(`[data-rt-stage="${k}"]`), wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const act = async (p, o, to, note) => { if (note) await card(p, o).locator('.rt-pub').fill(note); await card(p, o).locator(`[data-to="${to}"]`).click(); await p.waitForTimeout(350); };
const confirm = async (p) => { await p.click('#cmodal-ok'); await p.waitForTimeout(400); };
for (let i = 0; i < 30; i++) { try { await fetch(O); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }

console.log('1) النزول والشكل');
let p = await open('employee', '/orders');
ok(await p.locator('#nav-returns').isVisible() && await txt(p, '#rt-nav-badge') === '2', 'الزرار ظاهر للموظف وعليه 2', await txt(p, '#rt-nav-badge'));
await p.click('#nav-returns'); await p.waitForSelector('.rt-card');
ok(new URL(p.url()).pathname === '/returns' && /الاستبدال والاسترجاع/.test(await p.title()), 'لينك وعنوان لوحدهم', p.url());
ok((await p.locator('.rt-card .rt-uid').allInnerTexts()).join() === 'أوردر #90001,أوردر #90002', 'الأقدم فوق');
const c1 = await card(p, '90001').innerText(); ok(/بقاله يومين/.test(c1) && /🔁 استبدال/.test(c1) && /معووجة/.test(c1) && /01000000001/.test(c1), 'الكارت: المدة والنوع والوصف والموبايل', c1);
ok(/عدّى 14 يوم: لو المنتج طلع سليم، ارفضه/.test(await card(p, '90002').innerText()) && !/عدّى/.test(await card(p, '90001').innerText()), 'عيب بعد 20 يوم = تنبيه للفريق');
ok(await card(p, '90001').locator('img[src]').count() === 2 && await card(p, '90001').locator('.rt-vid').count() === 1 && await p.locator('video').count() === 0, 'صورتين وفيديو مابينزلش لوحده');
await shot(p, 'sahl-list');
await card(p, '90001').locator('.rt-vid').click(); await p.waitForTimeout(150); ok(await p.locator('.rt-lb video').count() === 1, 'الفيديو بيفتح بضغطة'); await p.keyboard.press('Escape'); ok(await p.locator('.rt-lb').count() === 0, 'Esc بيقفله');

console.log('2) الحالات والعميل');
await act(p, '90001', 'rejected'); ok((await st('90001')).status === 'new' && await p.locator('.rt-miss').count() === 1, 'رفض من غير سبب مابيتبعتش');
await card(p, '90001').locator('.rt-staff').fill('ملاحظة سرية للفريق'); await act(p, '90001', 'approved', 'وافقنا. هنكلمك نحدد ميعاد المندوب.');
ok((await st('90001')).status === 'approved' && await txt(p, '#rt-nav-badge') === '1' && await p.locator('.rt-card').count() === 1, 'موافقة: اتحفظت والشارة نزلت');
let pub = await ef({ action: 'check', order: '90001', phone: '01000000001' }); ok(pub.request.status === 'approved' && /ميعاد المندوب/.test(pub.request.note) && !/سرية|موظف/.test(JSON.stringify(pub)), 'العميل شايف الحالة والرسالة، ومش شايف ملاحظة الفريق', pub);
await stage(p, 'approved'); ok(await card(p, '90001').locator('[data-rt="exchange"]').count() === 1, '«اعمل أوردر الاستبدال» بعد الموافقة');
ok(await card(p, '90001').locator('[data-to="done"]').count() === 0, 'مفيش «خلص» قبل الفحص');
await act(p, '90001', 'pickup'); await act(p, '90001', 'inspect'); await stage(p, 'inspect'); await act(p, '90001', 'done'); ok((await st('90001')).status === 'inspect', '«خلص» بيسأل الأول'); await shot(p, 'sahl-confirm'); await confirm(p);
ok((await st('90001')).status === 'done', 'خلص بعد التأكيد'); await stage(p, 'closed'); await card(p, '90001').locator('[data-rt="log"]').click(); await p.waitForTimeout(200);
ok(await card(p, '90001').locator('.rt-lg').count() === 5 && await card(p, '90001').locator('[data-rt="move"]').count() === 0, 'السجل 5 حركات · المقفول للموظف من غير أزرار', await card(p, '90001').locator('.rt-lg').count());

console.log('3) زميل ولحظي وكتابة');
await stage(p, 'new'); await db.query(`update return_requests set status='review' where order_uid='90002'`); await act(p, '90002', 'approved'); ok((await st('90002')).status === 'review' && /زميلك غيّر/.test(await p.locator('body').innerText()), 'زميل غيّرها = رسالة من غير ما تدوس عليه');
const fire = () => p.evaluate(async () => { await window.__pull(); window.__RT_ON.filter((h) => h.opts.table === 'return_requests').forEach((h) => h.cb({})); });
await fire(); await p.waitForTimeout(900); await stage(p, 'review'); await card(p, '90002').locator('.rt-pub').click(); await p.keyboard.type('لسه بكتب');
await send('90007', '01000000007', 'return', 'defect', 'وصلني مكسور من الجنب وفيه خدوش كتير.'); await fire(); await p.waitForTimeout(900);
ok(await txt(p, '#rt-nav-badge') === '1' && /طلب استبدال أو استرجاع جديد/.test(await p.locator('body').innerText()), 'طلب جديد: شارة وتنبيه لحظي');
ok(await card(p, '90002').locator('.rt-pub').inputValue() === 'لسه بكتب' && await p.locator('#rt-newbar').isVisible(), 'اللي بيكتب مابيتمسحش'); await p.click('#rt-newbar'); ok(await card(p, '90002').locator('.rt-pub').inputValue() === 'لسه بكتب', 'والكلام فاضل بعد التحديث');
await p.fill('#rt-search', '٩٠٠٠٧'); await p.waitForTimeout(100); ok(await p.locator('.rt-card').count() === 1 && await p.locator('#xss').count() === 0, 'بحث بأرقام عربي في كل المراحل · اسم فيه HTML = نص');
await card(p, '90007').locator('[data-rt="chat"]').click(); await p.waitForTimeout(500); ok(p.context().pages().length > 1 || /chats/.test(p.url()), 'زرار الشات');

console.log('4) الأدمن والموبايل والليلي وقبل الـmigration');
let a = await open('admin', '/returns'); await a.waitForSelector('.rt-card'); await stage(a, 'closed'); ok(await card(a, '90001').locator('[data-to="review"]').count() === 1, 'الأدمن بيفتح المقفول');
await a.evaluate(() => document.documentElement.classList.add('dark')); await stage(a, 'all'); await shot(a, 'sahl-dark'); ok(await wide(a) <= 0, 'من غير سكرول بالعرض');
let m = await open('admin', '/returns', { viewport: { width: 390, height: 844 } }); await m.waitForSelector('.rt-card'); await stage(m, 'all'); ok(await wide(m) <= 0, 'الموبايل مضبوط', await wide(m)); await shot(m, 'sahl-mobile');
let z = await open('employee', '/orders', { missing: true }); ok(!await z.locator('#nav-returns').isVisible(), 'قبل الـmigration الزرار مخفي');
ok(errs.length === 0, 'مفيش أخطاء JS', errs);
console.log(bad ? `\n✗ ${bad} من ${n} وقعوا` : `\n✓ ${n} فحص عدّوا`); await b.close(); await db.end(); srv.kill(); process.exit(bad ? 1 : 0);
