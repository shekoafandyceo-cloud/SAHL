// لقطة معاينة للمالك: الشارة والتفاصيل والبانر بالشكل الجديد (نسبة من غير عدّ) — الستب، من غير شبكة.
//   python3 tools/spa-server.py 8899 app &   ثم   node tools/ship-rank-dryrun/shot.mjs <مجلد الخرج>
import { chromium } from 'playwright';
import fs from 'fs';
const OUT = process.argv[2] || '/tmp';
const STUB = fs.readFileSync(new URL('../stub.js', import.meta.url), 'utf8');
const URL_ = process.env.APP_URL || 'http://127.0.0.1:8899/index.html';
const FIX = `(function(){
  var base = window.__ORDERS.find(function(x){ return x.id === 'o2'; });
  var names = ['منى', 'أحمد', 'سارة', 'محمود', 'هدى', 'كريم'];
  var keep = [];
  var mk = function(i, patch){ keep.push(Object.assign({}, base, { id: 'p' + i, order_uid: '2170' + i, customer_name: names[i - 1], phone: '0100000010' + i,
     eo_rate: null, eo_rate_alt: null, alt_phone: null, customer_ranking: null, status: 'pending' }, patch)); };
  var ro = function(ph, rate){ return { phone10: ph, found: true, delivered: null, returned: null, rate: rate, bosta_rate: rate, rate_only: true }; };
  var cnt = function(ph, d, r){ return { phone10: ph, found: true, delivered: d, returned: r, rate: Math.round(10000 * d / (d + r)) / 100 }; };
  var nf = function(ph){ return { phone10: ph, found: false, delivered: 0, returned: 0, rate: null }; };
  var row = function(pr, al){ return { ship_rank: pr.rate, ship_rank_n: pr.rate_only ? null : (pr.found ? pr.delivered + pr.returned : 0),
     ship_rank_alt: al ? al.rate : null, ship_rank_alt_n: al ? (al.rate_only ? null : 0) : null,
     ship_rank_at: '2026-12-17T11:00:00+00:00', ship_rank_raw: { at: '2026-12-17T11:00:00+00:00', primary: pr, alt: al, unknown_checks: 0 } }; };
  mk(1, row(cnt('1000000101', 22, 2), null));          // بالعدّ (زي قبل 16 ديسمبر)
  mk(2, row(ro('1000000102', 83.33), null));           // نسبة من غير عدّ — جامد
  mk(3, row(ro('1000000103', 62.5), null));            // متوسط
  mk(4, row(ro('1000000104', 15), null));              // زبالة
  mk(5, row(ro('1000000105', 0), null));               // 0%
  mk(6, row(nf('1000000106'), null));                  // جديد بجد
  window.__ORDERS.length = 0; keep.forEach(function(o){ window.__ORDERS.push(o); });
  window.__TENANT = { shipping_provider: 'jt' };
  window.__HEALTH = { enabled: true, now: '2026-12-17T12:10:00Z', trace_last_ok: '2026-12-17T12:05:00Z', trace_last_run: '2026-12-17T12:05:00Z', trace_last_error: null,
    rank_enabled: true, rank_stale: 9, rank_last_error: 'rate_limited', rank_gate: 'backoff', rank_next_try: '2026-12-17T18:01:02+00:00', rank_fails: 321, rank_cron_active: true };
  window.__RPC_HOOK = function(n){ if(n === 'jt_sync_health') return { data: window.__HEALTH, error: null }; };
})();`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await p.addInitScript(STUB);
await p.addInitScript(FIX);
await p.goto(URL_, { waitUntil: 'networkidle' });
await p.waitForSelector('#page-orders', { state: 'visible' });
await p.waitForFunction(() => document.querySelectorAll('#tbody tr[data-id]').length >= 6);
await p.waitForTimeout(400);
const box = async (sel) => { const el = await p.$(sel); return el ? await el.boundingBox() : null; };
const al = await box('#jt-sync-alert');
if(al && al.height > 5) await p.screenshot({ path: OUT + '/1-banner.png', clip: { x: al.x, y: al.y, width: al.width, height: al.height } });
const tbl = await p.evaluateHandle(() => document.querySelector('#tbody').closest('table') || document.querySelector('#tbody'));
await tbl.asElement().screenshot({ path: OUT + '/2-table.png' });
const titles = await p.evaluate(() => Array.from(document.querySelectorAll('#tbody tr[data-id] td.nm .ds-badge')).map(b => b.textContent + ' ← ' + b.title));
console.log(titles.join('\n'));
for(const [id, name] of [['p2', '3-detail-rate-only'], ['p1', '4-detail-counted']]){
  await p.evaluate(i => { const tr = document.querySelector('#tbody tr[data-id="' + i + '"]'); if(tr) tr.click(); }, id);
  await p.waitForFunction(() => document.querySelector('#dcnt #ds-sec'), null, { timeout: 8000 });
  await p.waitForTimeout(250);
  await p.locator('#ds-sec').screenshot({ path: OUT + '/' + name + '.png' });
  await p.evaluate(() => { const c = document.querySelector('#ovl .dclose, #ovl [data-act="closeDetail"]'); if(c) c.click(); else document.getElementById('ovl').classList.remove('open'); });
  await p.waitForTimeout(120);
}
await b.close();
