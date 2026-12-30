// صفحة السياسة returns-site/policy.html: النص المعتمد كله موجود + موبايل وديسكتوب + الـCSP. الاستخدام: node test-returns-policy.mjs <new-policy.md> [فولدر-صور]
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const rq = createRequire(process.env.NODE_PKGS || import.meta.url); const { chromium } = rq('playwright');
const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'returns-site'), [MD, SHOTS] = process.argv.slice(2);
const csp = /Content-Security-Policy: (.+)/.exec(fs.readFileSync(SITE + '/_headers', 'utf8'))[1];
const T = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };
// Cloudflare Pages: /policy = policy.html
const srv = http.createServer((q, s) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/') f = '/index.html'; else if (!path.extname(f)) f += '.html'; const p = path.join(SITE, f); if (!p.startsWith(SITE) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'text/plain', 'content-security-policy': csp }); s.end(fs.readFileSync(p)); }).listen(5596);
let bad = 0, n = 0; const ok = (c, m, x) => { n++; if (!c) bad++; console.log(c ? '  ✓' : '  ✗', m, c ? '' : JSON.stringify(x)); };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--headless=shell'] });
const squash = (s) => s.replace(/[*#`]/g, '').replace(/\s+/g, ' ').trim();
for (const [name, w, h, mob] of [['mobile', 390, 844, true], ['small', 320, 640, true], ['desktop', 1366, 850, false]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mob ? 2 : 1, isMobile: mob, hasTouch: mob, locale: 'ar-EG' }); const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://127.0.0.1:5596/policy'); await p.evaluate(() => document.fonts.ready);
  ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, name + ': مفيش سكرول بالعرض');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/policy-${name}.png`, fullPage: true });
  if (name === 'mobile') {
    const all = squash(await p.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); return document.body.innerText; }));
    // الخلاصة والتواصل متوزّعين على الصفحة بشكل تاني: بيتفحصوا لوحدهم
    const lines = fs.readFileSync(MD, 'utf8').split(/\r?\n/).map((l) => squash(l.replace(/^\s*(?:-|\d+\.)\s+/, ''))).filter(Boolean);
    const skip = new Set(['الخلاصة', 'للتواصل', ...lines.slice(lines.indexOf('الخلاصة') + 1, lines.indexOf('قبل ما تستلم'))]);
    const miss = lines.filter((l) => !skip.has(l) && !all.includes(l)); ok(!miss.length, `النص المعتمد كله موجود حرفيًا (${lines.length - skip.size} سطر)`, miss);
    ok(/لو فيه عيب أو غلط مننا 30 يوم من يوم الاستلام، والشحن كله علينا\. لو المنتج مش مناسب ليك 14 يوم من يوم الاستلام/.test(all) && all.includes('من حقك تعاين طلبك قبل ما تستلمه وتدفع.'), 'الخلاصة: 30 و14 والمعاينة', all.slice(0, 500));
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/policy-open.png`, fullPage: true });
    const broken = await p.evaluate(() => [...document.querySelectorAll('.jump a')].filter((a) => !document.querySelector(a.getAttribute('href'))).length); ok(!broken, 'لينكات المحتويات كلها ليها قسم');
    await p.click('.sum .btn'); await p.waitForSelector('#find'); ok(new URL(p.url()).pathname === '/', 'الزرار بيودّي لصفحة الطلب');
    const [pop] = await Promise.all([ctx.waitForEvent('page'), p.click('footer a:has-text("سياسة")')]); await pop.waitForLoadState(); ok(new URL(pop.url()).pathname === '/policy', 'صفحة الطلب بتودّي للسياسة');
  }
  ok(!errs.length, name + ': مفيش أخطاء ولا CSP', errs); await ctx.close();
}
await b.close(); srv.close(); console.log(bad ? `✗ ${bad} من ${n}` : `✅ ${n}/${n}`); process.exit(bad ? 1 : 0);
