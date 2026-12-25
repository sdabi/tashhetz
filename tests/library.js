const { chromium, devices } = require('playwright'), assert = require('assert'), fs = require('fs');
(async () => {
  const lib = JSON.parse(fs.readFileSync('../puzzles.json', 'utf8')), { Puzzle } = await import('../words.js');
  for (const p of lib) { // לכל מילה בלוח יש הגדרה וחץ, וההפך
    const z = new Puzzle(p); assert.equal(z.runs.size, Object.keys(p.links).length, p.id);
    for (const r of z.runs.values()) assert(r.sure && p.clues[r.clue][r.dir], p.id + r.id);
  }
  console.log('library ok', lib.length);
  const b = await chromium.launch(), c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'he-IL' }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:5055/'); await p.tap('#to-library'); await p.waitForSelector('#shelf button'); await p.waitForTimeout(200); await p.screenshot({ path: 'shots/lib-1.png' });
  await p.tap('#shelf li:nth-child(8) button'); await p.waitForSelector('#play:not([hidden])'); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/lib-2.png' });
  const q = lib[7], z = new Puzzle(q), box = async () => p.locator('#play-board .board').boundingBox();
  const type = async (run, bad) => {
    const [r, k] = run.cells[0].split('_').map(Number), x = await box();
    await p.evaluate(() => { document.querySelector('#play-board').scrollTo(0, 0); }); const y = await box();
    await p.mouse.click(y.x + (k + .5) * y.width / q.cols, y.y + (r + .5) * y.height / q.rows);
    if (!(await p.locator('#about-dir use').getAttribute('href')).includes(run.dir === 'h' ? 'left' : 'down')) await p.tap('#turn');
    for (const [i, cell] of run.cells.entries()) { const [a, d] = cell.split('_').map(Number); let l = q.solution[a * q.cols + d]; if (bad && i === 0) l = l === 'א' ? 'ב' : 'א'; await p.locator('#keys button', { hasText: l }).first().tap(); }
  };
  const hs = [...z.runs.values()].filter(r => r.dir === 'h');
  await type(hs[0]); assert.equal(await p.locator('.check.good').count(), 1); assert((await p.textContent('#about-dir')).includes('נכון'));
  await type(hs[1], true); assert.equal(await p.locator('.check.bad').count(), 1); assert((await p.textContent('#about-dir')).includes('טעות')); await p.waitForTimeout(300); await p.screenshot({ path: 'shots/lib-3.png' });
  await type(hs[1]); assert.equal(await p.locator('.check.bad').count(), 0);
  await p.waitForTimeout(600); await p.reload(); await p.waitForSelector('.check.good'); assert.equal(await p.locator('.check.good').count() >= 2, true);
  const id = p.url(); await p.goBack().catch(() => {}); await p.goto('http://localhost:5055/#library'); await p.waitForSelector('#shelf button'); await p.tap('#shelf li:nth-child(8) button'); await p.waitForSelector('#play:not([hidden])'); assert.equal(p.url(), id);
  console.log('play ok, errors', errs); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
