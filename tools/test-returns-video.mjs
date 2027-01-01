// فيديو صفحة الطلبات لما الموبايل يغيّر الملف بعد الاختيار (ERR_UPLOAD_FILE_CHANGED — كروم أندرويد).
// محتاج tools/returns-dryrun/up.sh شغال. الاستخدام: node test-returns-video.mjs [فولدر-صور] · SITE=فولدر صفحة تانية للمقارنة · BEFORE=1 يثبت إن النسخة القديمة بتقع
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const rq = createRequire(process.env.NODE_PKGS || import.meta.url); const { chromium } = rq('playwright'); const pg = rq('pg');
const SITE = process.env.SITE || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'returns-site'), SHOTS = process.argv[2], BEFORE = !!process.env.BEFORE;
const EF = 'http://127.0.0.1:5598', PORT = 5594, REAL = 'https://gdphjfhelxaofugyiknb.supabase.co/functions/v1/return-form';
const csp = /Content-Security-Policy: (.+)/.exec(fs.readFileSync(SITE + '/_headers', 'utf8'))[1].replace('https://gdphjfhelxaofugyiknb.supabase.co', EF + ' http://127.0.0.1:5599');
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
const srv = http.createServer((q, s) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/') f = '/index.html'; const p = path.join(SITE, f); if (!p.startsWith(SITE) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); } let b = fs.readFileSync(p); if (f === '/app.js') b = b.toString().replace(REAL, EF); s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain', 'content-security-policy': csp }); s.end(b); }).listen(PORT);
const db = new pg.Pool({ database: 'returns_dry' }), DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vid-'));
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log(c ? '  ✓' : '  ✗', m, c ? '' : JSON.stringify(x)); };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--headless=shell'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-EG' });
// mp4 بأول 12 بايت صح (اللي السيرفر بيفحصه) وحشو
const mp4 = (name, mb) => { const f = path.join(DIR, name), u = Buffer.alloc(Math.round(mb * 1048576), 7); Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]).copy(u); fs.writeFileSync(f, u); return f; };
const jpg = async (p) => Buffer.from(await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 900; c.height = 700; const g = c.getContext('2d'); g.fillStyle = '#c9d4dd'; g.fillRect(0, 0, 900, 700); return c.toDataURL('image/jpeg').split(',')[1]; }), 'base64');
const txt = (p, s) => p.locator(s).innerText(), shot = async (p, f) => { if (SHOTS) { await p.locator('#f-vid').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SHOTS}/${f}.png` }); } };
async function open(init) {
  await db.query('delete from return_form_hits; delete from return_requests; delete from return_uploads');
  const p = await ctx.newPage(); p.net = []; p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('requestfailed', (r) => { if (r.method() === 'PUT') p.net.push(r.failure().errorText); }); p.on('requestfinished', (r) => { if (r.method() === 'PUT') p.net.push('ok'); });
  if (init) await p.addInitScript(init);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.fill('#order', '90001'); await p.fill('#phone', '01000000001'); await p.click('#find-go'); await p.waitForSelector('#req', { state: 'visible' });
  await p.click('label:has(input[value=exchange])'); await p.click('label:has(input[value=defect])'); await p.fill('#desc', 'رجل السلم الخلفية معووجة ومش ثابت على الأرض.');
  await p.setInputFiles('#img', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await jpg(p) }); await p.waitForSelector('#shots .shot'); return p;
}
const sent = (p) => p.waitForSelector('#state .st-head', { timeout: 40000 }).then(() => true, () => false);
const size = async () => (await db.query(`select f.size from return_request_files f where f.kind='video'`)).rows.map((x) => Number(x.size));

console.log('1) الملف اتغيّر بعد الاختيار — زي اللي حصل مع العملاء');
{ const f = mp4('a.mp4', 4.3), was = fs.statSync(f).size, p = await open(); await p.setInputFiles('#vid', f); await p.waitForSelector('#vids .shot');
  fs.utimesSync(f, new Date(), new Date(Date.now() + 60000)); const t = Date.now(); await p.click('#req-go');
  if (BEFORE) { await p.waitForFunction(() => document.getElementById('req-msg').textContent, null, { timeout: 30000 }); console.log('   رد المتصفح:', p.net.join(' · '), `| ${((Date.now() - t) / 1000).toFixed(1)} ث |`, await txt(p, '#req-msg'));
    ok(p.net[0] === 'ok' && p.net.slice(1).length === 3 && p.net.slice(1).every((x) => x === 'net::ERR_UPLOAD_FILE_CHANGED') && Date.now() - t < 9000, 'القديمة: الصورة وصلت والفيديو وقف 3 مرات قبل ما يبدأ', p.net); await b.close(); srv.close(); await db.end(); process.exit(bad ? 1 : 0); }
  ok(await sent(p) && p.net.join() === 'ok,ok', 'الطلب اتسجّل من أول مرة', p.net); ok((await size())[0] === was, 'الفيديو وصل بنفس حجمه', await size()); ok(!p.errs.length, 'مفيش أخطاء', p.errs); await p.close(); }
{ const f = mp4('b.mp4', 2), p = await open(); await p.setInputFiles('#vid', f); await p.waitForSelector('#vids .shot'); fs.unlinkSync(f); await p.click('#req-go'); ok(await sent(p), 'حتى لو الملف اتمسح بعد الاختيار', p.net); await p.close(); }

console.log('2) أكبر فيديو مسموح');
{ const f = mp4('c.mp4', 49.2), p = await open(); const t = Date.now(); await p.setInputFiles('#vid', f); await p.waitForSelector('#vids .shot'); const ms = Date.now() - t; fs.utimesSync(f, new Date(), new Date(Date.now() + 60000)); await p.click('#req-go');
  ok(await sent(p) && (await size())[0] === Math.round(49.2 * 1048576), `49.2 ميجا وصل (التجهيز ${ms}ms)`, [p.net, await size()]); await p.close(); }

console.log('3) ملف مابيتقريش خالص');
{ const p = await open(() => { const o = Blob.prototype.arrayBuffer; window.__bad = 99; Blob.prototype.arrayBuffer = function () { return window.__bad-- > 0 ? Promise.reject(new DOMException('x', 'NotReadableError')) : o.call(this); }; });
  const f = mp4('d.mp4', 1); await p.setInputFiles('#vid', f); await p.waitForFunction(() => document.querySelector('#f-vid .msg').textContent);
  ok(/اختاره تاني/.test(await txt(p, '#f-vid .msg')) && await p.locator('#vids .shot').count() === 0 && await p.locator('#vid').isEnabled() && /إضافة فيديو/.test(await txt(p, '#vid-add')), 'رسالة واضحة وقت الاختيار والزرار رجع', await txt(p, '#f-vid')); await shot(p, 'unreadable');
  ok(await p.locator('#vid').getAttribute('accept') === null, 'المرة الجاية من «الملفات»');
  await p.evaluate(() => { window.__bad = 1; }); await p.setInputFiles('#vid', f); await p.waitForSelector('#vids .shot'); ok(await txt(p, '#f-vid .msg') === '', 'نفس الملف تاني: غلطة واحدة بتعدّي لوحدها'); await p.click('#req-go'); ok(await sent(p), 'واتبعت', p.net);
  await p.close(); }
{ const p = await open(); await p.setInputFiles('#vid', { name: 'e.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(0) }); await p.waitForFunction(() => document.querySelector('#f-vid .msg').textContent); ok(/نقرا الفيديو/.test(await txt(p, '#f-vid .msg')), 'ملف فاضي'); await p.close(); }

console.log('4) الإرسال والفيديو لسه بيتجهّز');
{ const p = await open(() => { const o = Blob.prototype.arrayBuffer; Blob.prototype.arrayBuffer = async function () { await new Promise((r) => setTimeout(r, 350)); return o.call(this); }; });
  await p.setInputFiles('#vid', mp4('f.mp4', 12)); await p.waitForTimeout(450); ok(/بنجهّز الفيديو/.test(await txt(p, '#vid-add')) && await p.locator('#vid').isDisabled(), 'بيقول إنه بيجهّز', await txt(p, '#vid-add')); await shot(p, 'reading');
  await p.click('#req-go'); ok(/لسه بيتجهّز/.test(await txt(p, '#req-msg')) && !p.net.length, 'مابيبعتش ناقص', await txt(p, '#req-msg')); await p.waitForSelector('#vids .shot'); ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'مفيش سكرول بالعرض');
  await p.click('#vids .shot button'); ok(await p.locator('#vid-add').isVisible() && /إضافة فيديو/.test(await txt(p, '#vid-add')), 'شيل الفيديو بيرجّع الزرار'); await p.close(); }

fs.rmSync(DIR, { recursive: true, force: true });
console.log(bad ? `\n✗ ${bad} من ${n} وقعوا` : `\n✓ ${n} فحص عدّوا`); await b.close(); srv.close(); await db.end(); process.exit(bad ? 1 : 0);
