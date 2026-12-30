// صفحة العميل على متصفح موبايل حقيقي ← Edge Function محلية ← Postgres محلي (شوف tools/returns-dryrun/).
// الـCSP بتتطبّق من _headers نفسها. الاستخدام: node test-returns-page.mjs [فولدر-صور]
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const rq = createRequire(process.env.NODE_PKGS || import.meta.url); const { chromium } = rq('playwright'); const pg = rq('pg');
const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'returns-site'), SHOTS = process.argv[2];
const EF = 'http://127.0.0.1:5598', PORT = 5594, REAL = 'https://gdphjfhelxaofugyiknb.supabase.co/functions/v1/return-form';
const csp = /Content-Security-Policy: (.+)/.exec(fs.readFileSync(SITE + '/_headers', 'utf8'))[1].replace('https://gdphjfhelxaofugyiknb.supabase.co', EF + ' http://127.0.0.1:5599');
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const srv = http.createServer((q, s) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/') f = '/index.html'; const p = path.join(SITE, f); if (!p.startsWith(SITE) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); } let b = fs.readFileSync(p); if (f === '/app.js') b = b.toString().replace(REAL, EF); s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain', 'content-security-policy': csp }); s.end(b); }).listen(PORT);
const db = new pg.Pool({ database: 'returns_dry' });
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log(c ? '  ✓' : '  ✗', m, c ? '' : JSON.stringify(x)); };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--headless=shell'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-EG' });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const shot = async (f, full = true) => { if (SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${SHOTS}/${f}.png`, fullPage: full }); } };
const vis = (s) => p.locator(s).isVisible(), txt = (s) => p.locator(s).innerText();
const find = async (o, ph) => { await p.fill('#order', o); await p.fill('#phone', ph); await p.click('#find-go'); await p.waitForFunction(() => !document.getElementById('find-go').disabled); await p.waitForTimeout(60); };
const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await db.query('delete from return_form_hits; delete from return_requests; delete from return_uploads');

// فيديو webm حقيقي وصورة كبيرة من المتصفح نفسه
await p.goto(`http://127.0.0.1:${PORT}/`); await p.evaluate(() => document.fonts.ready);
const mk = await b.newPage(); const media = await mk.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); let i = 0;
  const draw = () => { g.fillStyle = '#c9d4dd'; g.fillRect(0, 0, 640, 360); g.fillStyle = '#5b6b7a'; g.fillRect(200 + (i++ % 40), 60, 180, 250); g.fillStyle = '#fff'; g.font = '30px sans-serif'; g.fillText('TEST', 250, 200); };
  draw(); const t = setInterval(draw, 40), rec = new MediaRecorder(c.captureStream(25), { mimeType: 'video/webm' }), ch = []; rec.ondataavailable = (e) => ch.push(e.data); rec.start(); await new Promise((r) => setTimeout(r, 900)); await new Promise((r) => { rec.onstop = r; rec.stop(); }); clearInterval(t);
  const d = document.createElement('canvas'); d.width = 4000; d.height = 3000; const q = d.getContext('2d'); q.fillStyle = '#dde5ea'; q.fillRect(0, 0, 4000, 3000); q.fillStyle = '#7a8794'; q.fillRect(1200, 500, 1500, 2100); q.fillStyle = '#c81e2c'; q.fillRect(1500, 2200, 300, 120);
  const b64 = async (x) => { const u = new Uint8Array(await x.arrayBuffer()); let s = ''; for (const k of u) s += String.fromCharCode(k); return btoa(s); };
  return { v: await b64(new Blob(ch)), i: await b64(await new Promise((r) => d.toBlob(r, 'image/png'))) };
}); await mk.close();
const VID = { name: 'v.webm', mimeType: 'video/webm', buffer: Buffer.from(media.v, 'base64') }, IMG = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(media.i, 'base64') };

console.log('1) البداية والأخطاء'); await shot('1-start');
ok(await wide() <= 0, 'مفيش سكرول بالعرض', await wide());
await p.click('#find-go'); ok(/رقم الأوردر/.test(await txt('#order-msg')) && /11 رقم/.test(await txt('#phone-msg')), 'فاضي = رسالتين');
await find('90001', '01000000009'); ok(/مش مطابقين/.test(await txt('#order-msg')) && !(await p.locator('#f-order').getAttribute('class')).includes('taken') && !await vis('#state'), 'موبايل غلط = رسالة عادية من غير الأحمر');
await find('90003', '01000000003'); ok(/لسه ما خرجش/.test(await txt('#state')) && !await vis('#req'), 'لسه ماخرجش');
await p.click('#tab-track'); await find('90001', '01000000001'); ok(/مفيش طلب/.test(await txt('#state')), 'متابعة أوردر من غير طلب');
await p.click('#state .btn'); ok(await vis('#req') && /سلم معدني/.test(await txt('#p-name')), 'من المتابعة لفورم الطلب على طول');

console.log('2) الطلب');
await p.click('#req-go'); ok(await p.locator('#req .bad').count() === 5, 'كل الخانات مطلوبة: 5 رسايل', await p.locator('#req .bad').count());
await p.click('label:has(input[value=exchange])'); await p.click('label:has(input[value=defect])');
await p.fill('#desc', 'رجل السلم الخلفية معووجة ومش ثابت على الأرض. عايز واحد بداله نفس المقاس.');
await p.setInputFiles('#vid', { name: 'big.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(1024) }); await p.click('#vids .shot button');
await p.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(51 * 1048576)], 'x.mp4', { type: 'video/mp4' })); const i = document.getElementById('vid'); i.files = dt.files; i.dispatchEvent(new Event('change')); });
ok(/51 ميجا/.test(await p.locator('#f-vid .msg').innerText()), 'فيديو كبير = رسالة بالحجم');
await p.setInputFiles('#vid', { name: 'x.avi', mimeType: 'video/avi', buffer: Buffer.alloc(900) }); ok(/مش مدعوم/.test(await p.locator('#f-vid .msg').innerText()), 'نوع مش مدعوم');
await p.setInputFiles('#img', { name: 'z.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') }); await p.waitForFunction(() => document.querySelector('#f-img .msg').textContent); ok(/مش بتتفتح/.test(await p.locator('#f-img .msg').innerText()), 'صورة بايظة');
await p.setInputFiles('#img', Array(7).fill(IMG)); await p.waitForFunction(() => document.querySelectorAll('#shots .shot').length === 6 && document.querySelector('#f-img .msg').textContent); ok(/6 صور/.test(await p.locator('#f-img .msg').innerText()), '7 صور = بياخد 6');
for (let i = 0; i < 4; i++) await p.click('#shots .shot button'); await p.setInputFiles('#vid', VID); await p.waitForTimeout(300);
ok(await wide() <= 0, 'الفورم جوّه عرض الموبايل'); await shot('2-form');
await p.route('**/storage/v1/object/upload/sign/**', async (r) => { await new Promise((x) => setTimeout(x, 500)); r.continue(); });
await p.click('#req-go'); await p.waitForTimeout(700); ok(await vis('#up') && await p.locator('#req-go').isDisabled(), 'شريط التقدّم والزرار مقفول'); await shot('3-upload', false);
await p.waitForSelector('#state .st-head', { timeout: 15000 }); ok(/استلمنا طلبك/.test(await txt('#state h2')) && !await vis('#req'), 'اتسجّل'); await shot('4-sent');
const row = (await db.query('select r.kind, r.reason, r.status, (select json_agg(f.* order by sort) from return_request_files f where f.request_id=r.id) f from return_requests r')).rows; ok(row.length === 1 && row[0].f.length === 3 && row[0].f[0].size < 400000 && row[0].f[2].mime === 'video/webm', 'في الداتابيز: صورتين مضغوطين وفيديو', row);

console.log('3) الأحمر والمتابعة');
await p.click('#tab-new'); await find('90001', '01000000001');
const bg = await p.locator('#order').evaluate((e) => getComputedStyle(e).backgroundColor); ok(bg === 'rgb(200, 30, 44)' && /عليه طلب قبل كده/.test(await txt('#order-msg')) && await vis('#state .st-head') && !await vis('#req'), 'رقم الأوردر نوّر أحمر والحالة تحته', bg); await shot('5-red');
await p.fill('#order', '90002'); ok(!(await p.locator('#f-order').getAttribute('class')).includes('taken') && !await vis('#state'), 'الأحمر بيروح أول ما الرقم يتغيّر');
const upd = (st, days, note, extra = '') => db.query(`update return_requests set status=$1, public_note=$2, created_at=now()-($3||' days')::interval ${extra}`, [st, note, days]);
await db.query(`insert into return_request_log (tenant_id, request_id, to_status) select tenant_id, id, s from return_requests, unnest(array['review','approved','pickup']) s`);
await upd('pickup', 3, 'المندوب هيعدّي عليك يوم الخميس من 12 لـ 5. خليك جاهز بالسلم وكل القطع.');
await p.click('#tab-track'); await find('90001', '01000000001'); let s = await txt('#state');
ok(/بقاله\s*3 أيام/.test(s) && /المنتج البديل في الطريق ليك/.test(s) && /الخميس/.test(s) && !(await p.locator('#f-order').getAttribute('class')).includes('taken'), 'المتابعة: 3 أيام + الحالة + الرسالة، من غير أحمر', s); await shot('6-track');
await upd('rejected', 5, '<img src=x onerror=alert(1)> السلم فيه كسر من الاستخدام', ', closed_at=now()'); await find('90001', '01000000001'); s = await txt('#state');
ok(/ما اتقبلش/.test(s) && /<img src=x/.test(s) && await p.locator('#state img').count() === 0 && await p.locator('.steps').count() === 0, 'مرفوض بالسبب، والـHTML نص عادي', s); await shot('7-rejected');
await upd('done', 6, null, ', closed_at=now()'); await find('90001', '01000000001'); s = await txt('#state'); ok(/الاستبدال تم/.test(s) && /خلص في\s*6 أيام/.test(s), 'خلص في 6 أيام', s); await shot('8-done');
await upd('inspect', 12, null, `, kind='return', closed_at=null`); await find('90001', '01000000001'); s = await txt('#state'); ok(/12 يوم/.test(s) && /7 أيام/.test(s) && /فلوسك رجعت/.test(s), 'استرجاع بيتفحص: وعد الـ7 أيام', s);

console.log('4) المتأخر وعرض 320');
await p.click('#tab-new'); await find('90002', '01000000002'); await p.click('label:has(input[value=not_suitable])'); ok(/20 يوم/.test(await txt('#r-late')) && /مش هينفع نقبل/.test(await txt('#r-late')) && await p.locator('#req-go').isDisabled(), 'سليم بعد 20 يوم = مرفوض وزرار الإرسال مقفول'); await shot('9-late'); await p.click('label:has(input[value=defect])'); ok(!await vis('#r-late') && !await p.locator('#req-go').isDisabled(), 'عيب بعد 20 يوم = مفتوح'); await p.click('label:has(input[value=exchange])'); ok(/مرة واحدة/.test(await txt('#ns-ship')), 'استبدال = شحن واحد'); await p.click('label:has(input[value=return])'); ok(/رايح جاي/.test(await txt('#ns-ship')), 'استرجاع = رايح جاي');
await p.setViewportSize({ width: 320, height: 640 }); ok(await wide() <= 0, 'موبايل 320'); await p.goto(`http://127.0.0.1:${PORT}/?track`); ok(await p.locator('#tab-track').getAttribute('aria-selected') === 'true', '?track بيفتح المتابعة');
const real = errs.filter((e) => !/401|429|Failed to load resource/.test(e)); ok(real.length === 0, 'مفيش أخطاء ولا رفض من الـCSP', real);
console.log(bad ? `\n✗ ${bad} من ${n} وقعوا` : `\n✓ ${n} فحص عدّوا`); await b.close(); srv.close(); await db.end(); process.exit(bad ? 1 : 0);
