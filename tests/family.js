const { chromium, devices } = require('playwright'), fs = require('fs');
const U = 'http://localhost:5055/', wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async (name, mail, opt = {}) => {
    const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'he-IL', ...opt }), p = await c.newPage();
    await c.route('https://www.gstatic.com/firebasejs/10.12.2/*', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync('node_modules/firebase/' + r.request().url().split('/').pop()) }));
    await c.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig={apiKey:"x",projectId:"demo-tashchetz",appId:"1:1:web:1"}' }));
    await c.route('**/cloud.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync('../cloud.js', 'utf8')
      .replace('  await a.authStateReady();', '  auth.connectAuthEmulator(a,"http://127.0.0.1:9099",{disableWarnings:true}); fs.connectFirestoreEmulator(db,"127.0.0.1",8080);\n  await a.authStateReady();') }));
    p.on('pageerror', e => errs.push(name + ' ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push(name + ' ' + m.text())); p.ctx = c;
    p.login = async (pass = 'sod12345') => { await p.fill('#login-name', mail); await p.fill('#login-pass', pass); await p.tap('#login-go'); }; return p;
  };
  const tapCell = async (p, r, c) => { const x = await p.locator('#play-board .board').boundingBox(); await p.touchscreen.tap(x.x + (c + .5) * x.width / 13, x.y + (r + .5) * x.height / 13); await wait(450); };
  const key = (p, l) => p.keyboard.insertText(l);
  const letters = p => p.$$eval('.letter', e => e.map(x => x.textContent + ':' + x.dataset.pen).sort().join(' '));
  const until = async (label, f) => { const t = Date.now(); while (Date.now() - t < 12000) { if (await f()) return console.log('ok  ', label, Date.now() - t + 'ms'); await wait(80); } console.log('FAIL', label); process.exitCode = 1; };

  for (const email of ['first@example.com', 'second@example.com', 'stranger@example.com']) await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'sod12345', displayName: { f: 'דנה', s: 'יואב' }[email[0]] }) });
  const A = await phone('דנה', 'first@example.com'), B = await phone('יואב', 'second@example.com');
  for (const p of [A, B]) { await p.goto(U); await p.tap('#login'); await p.login(); await p.waitForSelector('#logout:not([hidden])'); }
  await A.setInputFiles('#file', 'syn/a1.jpg'); await A.waitForSelector('#review:not([hidden])', { timeout: 30000 }); await A.tap('#review-ok');
  await A.waitForSelector('#play:not([hidden])'); await tapCell(A, 1, 11); await key(A, 'א'); await key(A, 'ב'); // בזמן ההעלאה
  await until('puzzle appears at B by itself', async () => (await B.$$('#list li')).length === 1);
  await until('letters typed during upload arrive', async () => /^2 /.test(await B.textContent('#list small'))); console.log('B list:', await B.textContent('#list li')); await B.screenshot({ path: 'shots/family-home.png' });
  await B.tap('#list a'); await B.waitForSelector('#play:not([hidden])'); await until('B opens without a link', async () => await letters(B) === 'א:0 ב:0');
  await tapCell(B, 3, 9); await key(B, 'ג'); await until('A gets B letter', async () => (await letters(A)).includes('ג:1'));
  await B.tap('#play [data-act=home]'); await B.tap('#list .icon'); await B.tap('#ask-yes'); await until('B hides it', async () => (await B.$$('#list li')).length === 0);
  await B.reload(); await B.waitForSelector('#home:not([hidden])'); await wait(1500); await until('stays hidden after reload, A keeps it', async () => (await B.$$('#list li')).length === 0 && (await letters(A)).includes('ג:1'));
  await A.tap('#play [data-act=home]'); await A.waitForSelector('#start'); await A.tap('#start'); await A.waitForSelector('#play:not([hidden])');
  await until('library puzzle reaches B', async () => (await B.textContent('#list')).includes(await A.textContent('#title')));
  await B.tap('#list a'); await B.waitForSelector('#play:not([hidden])'); await until('B opens the same library puzzle', async () => B.url() === A.url());
  { // ניקוד: דנה כותבת את התשובה הראשונה ושניהם רואים
    const lib = await (await fetch(new URL('puzzles.json', U))).json(), num = (await A.textContent('#title')).match(/\d+/)[0], q = lib.find(x => x.id === 'k' + num), key0 = Object.keys(q.links).find(k => k.startsWith('v_1_')), k0 = +key0.split('_')[2];
    const x = await A.locator('#play-board .board').boundingBox(); await A.touchscreen.tap(x.x + (k0 + .5) * x.width / q.cols, x.y + 1.5 * x.height / q.rows); await wait(500);
    if (!(await A.locator('#about-dir use').getAttribute('href')).includes('down')) await A.tap('#turn');
    for (let r = 1; r < q.rows && q.solution[r * q.cols + k0] !== '#'; r++) await key(A, q.solution[r * q.cols + k0]);
    await until('A score', async () => /אני 1/.test(await A.textContent('#score'))); await until('B sees A score', async () => /דנה 1/.test(await B.textContent('#score'))); await B.screenshot({ path: 'shots/score.png' });
    await B.tap('#play [data-act=home]'); await until('home total', async () => await B.isVisible('#total') && /דנה 1/.test(await B.textContent('#total-row'))); await B.screenshot({ path: 'shots/score-home.png' });
  }
  console.log('errors', errs.filter(e => !/TUNNEL/.test(e))); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
