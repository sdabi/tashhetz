const { chromium, devices } = require('playwright'), fs = require('fs');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(), errs = [];
  const c = await b.newContext({ ...devices['iPhone SE'], viewport: { width: 375, height: 600 }, defaultBrowserType: undefined, locale: 'he-IL' }), p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await c.route('**/app.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync('../app.js', 'utf8').replace('location.protocol === "https:"', 'true') }));
  await p.goto('http://localhost:5055/'); await p.waitForSelector('#home:not([hidden])'); await wait(400); await p.screenshot({ path: 'shots/s-home.png' });
  await p.setInputFiles('#file', 'syn/f1.jpg'); await p.waitForSelector('#review:not([hidden])', { timeout: 30000 }); await wait(400); await p.screenshot({ path: 'shots/s-review.png' });
  await p.tap('#review-ok'); await p.waitForSelector('#play:not([hidden])'); await wait(400);
  const box = () => p.locator('#play-board .board').boundingBox(), w0 = (await box()).width, cdp = await c.newCDPSession(p);
  // צביטה: הנקודה שבין האצבעות צריכה להישאר במקום
  const mid = { x: 180, y: 220 }, touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: mid.x - d, y: mid.y, id: 1 }, { x: mid.x + d, y: mid.y, id: 2 }] : [] });
  const at = async () => { const x = await box(); return [(mid.x - x.x) / x.width, (mid.y - x.y) / x.height].map(v => v.toFixed(3)).join(); };
  const f0 = await at(); await touch('touchStart', 40); for (let d = 45; d <= 90; d += 5) { await touch('touchMove', d); await wait(16); } await touch('touchEnd', 0); await wait(200);
  console.log('pinch', w0, '->', (await box()).width.toFixed(0), 'anchor', f0, '->', await at());
  const tapCell = async (r, cc) => { const x = await box(); await p.touchscreen.tap(x.x + (cc + .5) * x.width / 15, x.y + (r + .5) * x.height / 15); await wait(500); };
  await tapCell(5, 8); await p.locator('#keys button', { hasText: 'ש' }).first().tap(); await wait(400); await p.screenshot({ path: 'shots/s-play.png' });
  // כל הלוח
  await p.tap('#zoom'); await wait(500); const x = await box(), h = await p.locator('#play-board').boundingBox(); console.log('fit all', x.height <= h.height + 1 && x.width <= h.width + 1); await p.screenshot({ path: 'shots/s-all.png' });
  // מחזיר לכיוון השני בנגיעה שנייה
  const about = () => p.textContent('#about-dir');
  await tapCell(8, 4); const d1 = await p.getAttribute('#turn use', 'href'); await tapCellNow(p, 8, 4, box); const d2 = await p.getAttribute('#turn use', 'href'); console.log('second tap flips', d1, d2, await about());
  // בלי רשת
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await wait(1200); await c.setOffline(true); await p.reload(); await p.waitForSelector('#play:not([hidden])', { timeout: 8000 }); await wait(300);
  console.log('offline open', await p.$$eval('.letter', e => e.map(x => x.textContent).join('')), await p.evaluate(() => document.fonts.check('20px Pen', 'א')));
  console.log('errors', errs); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
async function tapCellNow(p, r, c, box) { const x = await box(); await p.touchscreen.tap(x.x + (c + .5) * x.width / 15, x.y + (r + .5) * x.height / 15); await wait(400); }
