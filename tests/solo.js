const { chromium, devices } = require('playwright'); const assert = require('assert');
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'he-IL' }), p = await c.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig={apiKey:""}' })); // כאן בודקים בלי שיתוף
  await p.goto('http://localhost:5055/'); await p.waitForSelector('#home:not([hidden])'); await p.waitForTimeout(300); await p.screenshot({ path: 'shots/1-home.png' });
  await p.setInputFiles('#file', 'syn/d1.jpg'); await p.waitForSelector('#review:not([hidden])', { timeout: 30000 }); await p.waitForTimeout(500);
  console.log('grid', await p.textContent('#n-rows'), await p.textContent('#n-cols')); await p.screenshot({ path: 'shots/2-review.png' });
  await p.tap('#to-corners'); await p.waitForTimeout(200); await p.screenshot({ path: 'shots/3-corners.png' });
  await p.tap('#corners-ok'); await p.waitForSelector('#review:not([hidden])'); await p.waitForTimeout(400);
  await p.tap('#review-ok'); await p.waitForSelector('#play:not([hidden])'); await p.waitForTimeout(500); await p.screenshot({ path: 'shots/4-play.png' });
  const cell = async (r, c, rows = 21, cols = 15) => { const x = await p.locator('.board').boundingBox(); await p.touchscreen.tap(x.x + (c + .5) * x.width / cols, x.y + (r + .5) * x.height / rows); await p.waitForTimeout(500); };
  await cell(1, 13); console.log('about', await p.textContent('#about-dir')); await p.screenshot({ path: 'shots/5-selected.png' });
  const key = l => p.locator('#keys button', { hasText: l }).first().tap();
  for (const l of 'שלומ') await key(l);
  await p.waitForTimeout(400); await p.screenshot({ path: 'shots/6-typed.png' });
  console.log('letters', await p.$$eval('.letter', e => e.map(x => x.textContent + x.style.left + '/' + x.style.top)));
  await p.tap('#keys .erase'); await p.waitForTimeout(300); // משבצת ריקה: חוזר אחורה ומוחק
  console.log('after erase', await p.$$eval('.letter', e => e.map(x => x.textContent).join('')), await p.textContent('#status'));
  await p.locator('#turn').isVisible() && await p.tap('#turn'); await p.waitForTimeout(400); console.log('turned', await p.textContent('#about-dir')); await p.screenshot({ path: 'shots/7-down.png' });
  await p.tap('#share'); await p.waitForTimeout(200); await p.screenshot({ path: 'shots/8-share-off.png' }); await p.tap('#share-box [data-close]');
  await p.reload(); await p.waitForSelector('#play:not([hidden])'); await p.waitForTimeout(400); console.log('after reload', await p.$$eval('.letter', e => e.map(x => x.textContent).join('')));
  await p.tap('#play [data-act=home]'); await p.waitForSelector('#list li'); await p.waitForTimeout(300); await p.screenshot({ path: 'shots/9-list.png' });
  console.log('page overflow', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); console.log('errors', errs); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
