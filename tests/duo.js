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
  const key = async (p, l) => { await p.focus('#pen'); await p.keyboard.insertText(l); }; // אחרי חלון שנסגר נוגעים שוב, והמקלדת נפתחת
  const letters = p => p.$$eval('.letter', e => e.map(x => x.textContent + ':' + x.dataset.pen).sort().join(' '));
  const until = async (label, f) => { const t = Date.now(); while (Date.now() - t < 12000) { if (await f()) return console.log('ok  ', label, Date.now() - t + 'ms'); await wait(80); } console.log('FAIL', label); process.exitCode = 1; };

  for (const email of ['first@example.com', 'second@example.com', 'stranger@example.com']) await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'sod12345', displayName: { f: 'דנה', s: 'יואב' }[email[0]] }) });
  const A = await phone('דנה', 'first@example.com'); await A.goto(U); await A.waitForSelector('#home:not([hidden])'); await wait(300); await A.screenshot({ path: 'shots/a-first.png' });
  await A.setInputFiles('#file', 'syn/a1.jpg'); await A.waitForSelector('#review:not([hidden])', { timeout: 30000 }); await wait(400); await A.tap('#review-ok');
  await A.waitForSelector('#play:not([hidden])'); await wait(300); await tapCell(A, 1, 11); await key(A, 'א'); await key(A, 'ב');
  await A.tap('#share'); await A.login(); await A.waitForSelector('#share-send:not([hidden])', { timeout: 20000 }); await wait(200); await A.screenshot({ path: 'shots/a-share.png' });
  const link = A.url(); await A.tap('#share-box [data-close]');
  const X = await phone('זר', 'stranger@example.com'); await X.goto(link); await X.login();
  await until('stranger is refused', async () => (await X.textContent('#login-text')).includes('stranger@example.com אין הרשאה')); await X.screenshot({ path: 'shots/x-refused.png' });
  await X.tap('#login-box [data-close]'); await until('stranger lands at home with nothing', async () => await X.isVisible('#home') && (await X.$$('#list li')).length === 0);
  const B = await phone('יואב', 'second@example.com', { colorScheme: 'dark' }); await B.goto(link); await B.login('wrong-pass'); await until('wrong password is explained', async () => (await B.textContent('#login-text')).includes('לא נכונים')); await B.screenshot({ path: 'shots/b-login.png' });
  await B.tap('#login-reset'); await until('reset mail is offered', async () => (await B.textContent('#login-text')).includes('נשלח אליה מייל'));
  await B.login(); await B.waitForSelector('#play:not([hidden])', { timeout: 20000 });
  await until('friend sees existing letters', async () => await letters(B) === 'א:0 ב:0');
  await tapCell(B, 3, 9); await key(B, 'ג'); await key(B, 'ד');
  await until('A gets B letters in B colour', async () => await letters(A) === 'א:0 ב:0 ג:1 ד:1');
  await until('A sees B cursor', async () => (await A.$$eval('.friend', e => e.map(x => x.textContent).join())) === 'יואב');
  await key(A, 'ה'); await until('B gets A letters', async () => (await letters(B)).includes('ה:0'));
  await until('B sees A cursor', async () => (await B.$$eval('.friend', e => e.map(x => x.textContent).join())) === 'דנה');
  await wait(1200); await A.screenshot({ path: 'shots/a-duo.png' }); await B.screenshot({ path: 'shots/b-duo.png' });
  await Promise.all([(async () => { for (const l of 'וזח') await key(A, l); })(), (async () => { for (const l of 'טיכ') await key(B, l); })()]);
  await until('simultaneous typing converges', async () => { const a = await letters(A); return a === await letters(B) && ['ו:0', 'ז:0', 'ח:0', 'ט:1', 'י:1', 'כ:1'].every(x => a.includes(x)); });
  await B.ctx.setOffline(true); await key(B, 'ל'); await wait(600); await B.ctx.setOffline(false);
  await until('offline letter syncs after reconnect', async () => (await letters(A)).includes('ל:1'));
  await A.tap('#more'); await A.tap('#m-name'); await A.fill('#title-in', 'שבת בבוקר'); await A.tap('#title-box .btn[value=ok]'); await until('title syncs', async () => await B.textContent('#title') === 'שבת בבוקר');
  await A.tap('#more'); await A.tap('#m-fix'); await A.waitForSelector('#review:not([hidden])'); await wait(400);
  const before = await B.textContent('#status');
  const x = await A.locator('#review-board .board').boundingBox(); await A.touchscreen.tap(x.x + 5.5 * x.width / 13, x.y + 5.5 * x.height / 13); await A.tap('#review-ok'); await A.waitForSelector('#play:not([hidden])');
  await until('cell fix syncs', async () => { const s = await B.textContent('#status'); return s !== before && s === await A.textContent('#status'); });
  await B.reload(); await B.waitForSelector('#play:not([hidden])'); await until('B reload keeps all', async () => await letters(B) === await letters(A));
  await B.tap('#play [data-act=home]'); await B.waitForSelector('#list li'); console.log('B list:', await B.textContent('#list li'));
  await until('A sees B left', async () => (await A.$$('.friend')).length === 0);
  await B.goto(link); await B.waitForSelector('#play:not([hidden])'); await wait(800);
  await B.tap('#play [data-act=home]'); await B.tap('#logout'); await until('B signed out', async () => await B.isVisible('#login')); await B.goto(link); await B.waitForSelector('#play:not([hidden])');
  await until('signed-out status', async () => (await B.textContent('#status')).includes('צריך להיכנס')); await tapCell(B, 5, 5); await key(B, 'מ');
  await B.tap('#share'); await B.login(); await B.tap('#share-box:not([hidden]) [data-close]'); await until('letter typed while signed out is sent after sign-in', async () => (await letters(A)).includes('מ:1'));
  await A.tap('#more'); await A.tap('#m-delete'); await A.tap('#ask-yes'); await A.waitForSelector('#home:not([hidden])');
  await until('B keeps own copy after owner deletes', async () => (await B.textContent('#toast')).includes('נמחק') && (await letters(B)).length > 10);
  console.log('errors', errs); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
