const { chromium, devices } = require('playwright'), assert = require('assert'), fs = require('fs');
(async () => {
  const lib = JSON.parse(fs.readFileSync('../puzzles.json', 'utf8')), { Puzzle } = await import('../words.js');
  for (const p of lib) { // לכל מילה בלוח יש הגדרה וחץ, וההפך
    const z = new Puzzle(p); assert.equal(z.runs.size, Object.keys(p.links).length, p.id);
    for (const r of z.runs.values()) assert(r.sure && p.clues[r.clue][r.dir], p.id + r.id);
  }
  console.log('library ok', lib.length);
  setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 32000).unref();
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'he-IL' }), p = await c.newPage().then(p => (p.setDefaultTimeout(6000), p)), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:5055/'); 
  await p.tap('#start'); await p.waitForSelector('#play:not([hidden])'); await p.waitForTimeout(400); assert(lib.filter(x => !x.old).every(x => Object.keys(x.links).length >= 40)); await p.screenshot({ path: 'shots/lib-2.png' });
  const q = lib.filter(x => !x.old)[(await p.textContent('#title')).match(/\d+/)[0] - 1], z = new Puzzle(q), box = async () => p.locator('#play-board .board').boundingBox();
  const type = async (run, bad) => {
    const [r, k] = run.cells[0].split('_').map(Number); await p.waitForTimeout(350);
await p.evaluate(([r, k, R, C]) => { const h = document.querySelector('#play-board'), b = h.querySelector('.board'); h.scrollTo({ left: (k + .5) / C * b.offsetWidth - h.clientWidth / 2, top: (r + .5) / R * b.offsetHeight - h.clientHeight / 2, behavior: 'instant' }); }, [r, k, q.rows, q.cols]);
    await p.waitForTimeout(150); const y = await box();
    await p.mouse.click(y.x + (k + .5) * y.width / q.cols, y.y + (r + .5) * y.height / q.rows);
    if (!(await p.locator('#about-dir use').getAttribute('href')).includes(run.dir === 'h' ? 'left' : 'down')) await p.tap('#turn');
    for (const [i, cell] of run.cells.entries()) { const [a, d] = cell.split('_').map(Number); let l = q.solution[a * q.cols + d]; if (bad && i === 0) l = l === 'א' ? 'ב' : 'א'; await p.keyboard.insertText(l); }
  };
  // המילה המאוזנת הראשונה, ואחת מאוזנת אחרת שלא נוגעת בה
  const hs = [...z.runs.values()].filter(r => r.dir === 'h' && +r.cells[0].split('_')[0] < 6), at = k => p.evaluate(k => [...document.querySelectorAll('.letter')].map(e => e.textContent).join(''), k);
  await type(hs[0]); assert.equal(await p.locator('.check.good').count(), 1); assert((await p.textContent('#about-dir')).includes('נכון'));
  const full = await at(); await p.keyboard.press('Backspace'); // מחיקה ואות אחרת על מילה נעולה
  for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace');
  await p.keyboard.insertText('ט'); assert.equal(await at(), full); assert.equal(await p.locator('.check.good').count(), 1);
  assert.equal((await p.textContent('#score')).trim(), 'אני 1'); assert.equal(await p.evaluate(() => document.activeElement.id), 'pen');
  // מילה מאונכת שעוברת במילה הנעולה: מקלידים את כולה, כולל האות הנעולה
  const v = [...z.runs.values()].find(r => r.dir === 'v' && r.cells.some(k => hs[0].cells.includes(k))); await type(v); assert.equal(await p.locator('.check.good').count(), 2);
  hs[1] = hs.slice(1).find(h => !h.cells.some(k => v.cells.includes(k)));
  await type(hs[1], true); await p.screenshot({ path: 'shots/lib-3.png' }); assert.equal(await p.locator('.check.bad').count(), 1); assert((await p.textContent('#about-dir')).includes('טעות')); await p.waitForTimeout(300); await p.screenshot({ path: 'shots/lib-3.png' });
  await type(hs[1]); assert.equal(await p.locator('.check.bad').count(), 0);
  await p.waitForTimeout(600); await p.reload(); await p.waitForSelector('.check.good'); assert.equal(await p.locator('.check.good').count() >= 3, true);
  { // נגיעה שנייה באותה משבצת עוברת להגדרה שחוצה אותה
    const both = [...z.runs.values()].filter(r => r.dir === 'h').flatMap(r => r.cells).find(k => z.run(k, 'v') && +k.split('_')[0] < 4), [r, k] = both.split('_').map(Number), y = await box(), dir = () => p.locator('#about-dir use').getAttribute('href'), hit = () => p.touchscreen.tap(y.x + (k + .5) * y.width / q.cols, y.y + (r + .5) * y.height / q.rows);
    await p.evaluate(() => { document.querySelector('#play-board').scrollTo(0, 0); }); await p.waitForTimeout(200); Object.assign(y, await box()); await hit(); await p.waitForTimeout(500); Object.assign(y, await box()); const one = await dir(); await hit(); await p.waitForTimeout(200); assert.notEqual(await dir(), one);
  }
  const first = await p.textContent('#title'); await p.goto('http://localhost:5055/'); await p.waitForSelector('#list li'); await p.tap('#start'); await p.waitForSelector('#play:not([hidden])'); assert.notEqual(await p.textContent('#title'), first); // תשחץ חדש, לא אותו אחד
  await p.goto('http://localhost:5055/'); await p.waitForSelector('#list li'); await p.waitForTimeout(300); await p.screenshot({ path: 'shots/home-new.png' }); await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(200); await p.screenshot({ path: 'shots/home-dark.png' });
  console.log('play ok, errors', errs); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
