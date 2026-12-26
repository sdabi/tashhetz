import * as local from "./local.js";
import * as cloud from "./cloud.js";
import { Board } from "./board.js";
import { Puzzle, toLetter, parseKey, keyOf } from "./words.js";
import { arrows } from "./vision.js";
import { library, nameOf, drawPuzzle, verdict, scores } from "./library.js";

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const icon = name => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS(s.namespaceURI, "use"); u.setAttribute("href", "#i-" + name); s.append(u); return s; };

// ---------- כלים כלליים ----------

let toastTimer;
function toast(text, ms = 3200) {
  $("toast").textContent = text; $("toast").classList.add("on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").classList.remove("on"), ms);
}
function busy(text) { $("busy").hidden = !text; if (text) $("busy-text").textContent = text; }
function show(id) {
  for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id;
  const probe = getComputedStyle(document.body).backgroundColor;
  document.querySelector("meta[name=theme-color]").content = probe; // הסרגל של הדפדפן בצבע של המסך
}

// פותח חלון ומחזיר true אם אישרו
function dialog(id, focus) {
  const d = $(id);
  return new Promise(ok => { d.returnValue = ""; d.onclose = () => ok(d.returnValue === "ok"); d.showModal(); if (focus) { $(focus).focus(); $(focus).select(); } });
}
function confirmBox(title, text, yes) { $("ask-title").textContent = title; $("ask-text").textContent = text; $("ask-yes").textContent = yes; return dialog("ask-box"); }
for (const d of document.querySelectorAll("dialog")) d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-close]")) d.close(""); });

const store = { get(k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* מצב פרטי */ } } };

// מוודא שיש כניסה, ואם צריך פותח את חלון הכניסה. false אם ביטלו.
async function signedIn() {
  if (store.get("who")) { if (await cloud.user()) return true; store.set("who", ""); }
  const buttons = [$("login-go"), $("login-reset")], say = t => { $("login-text").textContent = t; };
  const act = async (text, f) => {
    say(text); for (const b of buttons) b.disabled = true;
    try { await f(); } catch (e) { console.error(e); say(cloudError(e)); }
    for (const b of buttons) b.disabled = false;
  };
  say("נכנסים פעם אחת, והטלפון זוכר."); $("login-pass").value = "";
  $("login-form").onsubmit = e => {
    e.preventDefault();
    act("נכנס…", async () => {
      const u = await cloud.signIn($("login-name").value, $("login-pass").value);
      if (await cloud.allowed()) { store.set("who", u.email); return $("login-box").close("ok"); }
      await cloud.signOut(); say(`לכתובת ${u.email} אין הרשאה.`);
    });
  };
  $("login-reset").onclick = () => {
    if (!$("login-name").value.trim()) return say("קודם כותבים שם משתמש, ואז לוחצים שוב.");
    act("שולח…", async () => say(`אם הכתובת ${await cloud.resetPassword($("login-name").value)} רשומה, נשלח אליה מייל לבחירת סיסמה. כדאי לבדוק גם בספאם.`));
  };
  return dialog("login-box");
}

const newId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, "-").replace(/\//g, "_");
const linkTo = id => `${location.origin}${location.pathname}#p=${id}`;

// ---------- ניווט ----------

const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };
const home = () => { if (location.hash) location.hash = ""; else route(); };
const replace = hash => { history.replaceState(null, "", hash); route(); };
let turn = 0;

async function route() {
  const my = ++turn;
  closeGame(); closeReview(); stopWatch();
  const m = location.hash.match(/^#(p|fix)=([\w-]+)$/);
  try {
    if (m?.[1] === "p") return await openGame(m[2], my);
    if (m?.[1] === "fix") return await openFix(m[2], my);
    if (location.hash === "#new" && draft) return draft.out ? openReview() : openCorners();
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    draft = null; await showHome(my);
  } catch (e) { console.error(e); busy(""); toast("משהו השתבש. אפשר לנסות שוב."); if (m) home(); }
}
addEventListener("hashchange", route);
document.addEventListener("click", e => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (act === "home") home();
  if (act === "back") { if (fixing) replace("#p=" + fixing.id); else home(); }
});

// ---------- בית ----------

let stopWatch = () => {}, group = []; // group: מה שהקבוצה שיתפה, כפי שנראה לאחרונה
const hidden = () => store.get("hidden").split(" ").filter(Boolean); // תשחצים של אחרים שהוסתרו בטלפון הזה

async function showHome(my) {
  const mine = await local.all();
  if (my !== turn) return;
  stopWatch(); drawList(mine);
  const who = cloud.enabled && store.get("who");
  $("who").hidden = !cloud.enabled; $("total").hidden = true; $("logout").hidden = !who; $("login").hidden = !!who;
  $("who-text").textContent = who ? `מחובר: ${who}. כל תשחץ חדש מופיע אצל כל הקבוצה.` : "נכנסים כדי לראות את התשחצים של הקבוצה.";
  show("home");
  if (!who) return;
  let off = null, stopped = false; stopWatch = () => { stopped = true; off?.(); };
  for (const p of mine) if (p.auto && !p.shared) publish(p.id).catch(console.error); // העלאה שלא הסתיימה קודם
  cloud.watchAll(async (all, uid) => {
    group = all; const now = await local.all(), have = new Map(now.map(p => [p.id, p])), skip = hidden();
    if (stopped) return;
    for (const d of all) {
      const p = have.get(d.id);
      if (!p) { if (!skip.includes(d.id)) now.push({ ...d, shared: true, me: uid, updatedAt: d.at || 0, fresh: true }); }
      else if (p.shared && !p.pending && !p.push) Object.assign(p, { title: d.title, cells: d.cells, letters: d.letters, players: d.players });
    }
    drawList(now.sort((x, y) => y.updatedAt - x.updatedAt)); drawTotal(all, uid);
  }, console.error).then(f => { off = f; if (stopped) f(); }).catch(console.error);
}

// סיכום של כל התשחצים שהקבוצה פותרת עכשיו
async function drawTotal(all, uid) {
  const sum = {}, who = {}; let list;
  try { list = await library(); } catch { return; }
  for (const d of all) {
    for (const [u, x] of Object.entries(d.players || {})) who[u] = x;
    const s = d.lib && list.find(p => p.id === d.lib)?.solution; if (!s) continue;
    for (const [u, n] of Object.entries(scores(d, new Puzzle(d), s))) sum[u] = (sum[u] || 0) + n;
  }
  const rows = Object.keys(who).map((u, i) => ({ name: u === uid ? "אני" : who[u].n, pen: i % 6, n: sum[u] || 0 }));
  $("total").hidden = !Object.keys(sum).length; $("total-row").replaceChildren(...scoreRow(rows));
}

function drawList(list) {
  $("list-title").hidden = !list.length;
  $("list").replaceChildren(...list.map(p => {
    const total = [...p.cells].filter(c => c === ".").length, n = Object.keys(p.letters).length;
    const others = p.shared ? Object.entries(p.players || {}).filter(([u]) => u !== p.me).map(([, x]) => x.n) : [];
    const del = make("button", { className: "icon", ariaLabel: `מחיקת ${p.title}`, onclick: async () => { if (await removePuzzle(p)) showHome(turn); } }, icon("trash"));
    return make("li", {}, make("a", { href: "#p=" + p.id },
      make("img", { src: p.thumb || "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", alt: "" }),
      make("span", { className: "txt" }, make("strong", { textContent: p.title }),
        make("small", { textContent: (n === total ? "הושלם" : `${n} מתוך ${total}`) + (p.fresh ? (p.owner === p.me ? " · שלי" : ` · מאת ${p.players?.[p.owner]?.n || "הקבוצה"}`) : others.length ? ` · עם ${others.join(", ")}` : p.shared ? " · משותף" : "") }),
        make("progress", { max: total || 1, value: n }))), del);
  }));
}
$("login").onclick = async () => { try { if (await signedIn()) showHome(turn); } catch (e) { toast(cloudError(e)); } };
$("logout").onclick = async () => { try { await cloud.signOut(); store.set("who", ""); showHome(turn); } catch (e) { toast(cloudError(e)); } };

async function removePuzzle(p) {
  const mine = p.shared && p.owner === p.me;
  if (!await confirmBox("למחוק את התשחץ?", mine ? "הוא יימחק גם אצל שאר הקבוצה." : p.shared ? "הוא יימחק רק מהטלפון הזה." : "אי אפשר לשחזר אותו אחר כך.", "מחיקה")) return false;
  if (mine) {
    try { if (!await signedIn()) return false; } catch (e) { toast(cloudError(e)); return false; }
    busy("מוחק…");
    try { await cloud.removeShared(p.id); } catch { busy(""); toast("אין חיבור לרשת. אפשר לנסות שוב מאוחר יותר."); return false; }
    busy("");
  } else if (p.shared) store.set("hidden", [...hidden(), p.id].slice(-200).join(" "));
  await local.remove(p.id);
  return true;
}

// מעלה תשחץ לקבוצה ברקע. אפשר להמשיך למלא בזמן ההעלאה, ומה שהשתנה בינתיים נשלח אחריה.
const uploads = new Map();
async function upload(id) {
  const live = async () => game?.p.id === id ? game.p : local.get(id);
  const p = await live(); if (!p || p.shared) return;
  const sent = structuredClone(p), { uid, name, existed } = await cloud.share(sent, await local.image(id));
  const q = await live();
  if (!q) return cloud.removeShared(id); // התשחץ נמחק בזמן ההעלאה
  const pending = {};
  for (const k of new Set([...Object.keys(sent.letters), ...Object.keys(q.letters)])) if (existed || sent.letters[k]?.l !== q.letters[k]?.l) pending[k] = q.letters[k] || null;
  if (Object.keys(pending).length) q.pending = pending;
  if (existed || q.title !== sent.title || q.cells !== sent.cells || JSON.stringify(q.links) !== JSON.stringify(sent.links)) q.push = { title: q.title, cells: q.cells, links: q.links, gone: [] };
  for (const v of Object.values(q.letters)) v.u = uid;
  Object.assign(q, { shared: true, auto: false, me: uid, owner: uid, players: { [uid]: { n: name, c: 0 } } });
  await local.save(q);
  if (game?.p === q) { attach(game); render(); }
}
function publish(id) {
  if (!uploads.has(id)) uploads.set(id, upload(id).finally(() => uploads.delete(id)));
  return uploads.get(id);
}
const autoPublish = g => publish(g.p.id).catch(e => { console.error(e); if (!g.closed) g.retry = setTimeout(() => { if (!g.closed) autoPublish(g); }, 20000); });

// ---------- תשחץ חדש ----------

// בוחר תשחץ שעוד לא התחילו, לא כאן ולא בקבוצה
$("start").onclick = async () => {
  let list, mine;
  try { [list, mine] = await Promise.all([library(), local.all()]); } catch (e) { console.error(e); return toast("התשחץ לא נטען. אפשר לנסות שוב כשיש קליטה."); }
  const used = new Set((store.get("used") + " " + [...group, ...mine].map(p => p.lib || "").join(" ")).split(" ")), all = list.filter(p => !p.old);
  let free = all.filter(p => !used.has(p.id));
  if (!free.length) { store.set("used", ""); free = all; toast("סיימתם את כל התשחצים, אז מתחילים סבב חדש."); }
  const p = free[Math.floor(Math.random() * free.length)];
  if (await startFromLibrary(p)) store.set("used", store.get("used") + " " + p.id);
};

async function startFromLibrary(src) {
  busy("פותח…");
  try {
    const canvas = drawPuzzle(src), small = make("canvas", { width: 160, height: Math.round(160 * src.rows / src.cols) });
    const sx = small.getContext("2d"); sx.imageSmoothingQuality = "high"; sx.drawImage(canvas, 0, 0, small.width, small.height);
    const p = { id: newId(), lib: src.id, title: nameOf(src), rows: src.rows, cols: src.cols, cells: src.cells, links: src.links, letters: {}, thumb: small.toDataURL("image/jpeg", .7), updatedAt: Date.now(), shared: false };
    if (cloud.enabled && store.get("who")) p.auto = true;
    await local.create(p, await (await toJpeg(canvas, .85)).arrayBuffer());
    busy(""); go("#p=" + p.id); return true;
  } catch (e) { console.error(e); busy(""); toast("השמירה נכשלה. אולי נגמר המקום בטלפון."); }
}

// ---------- תמונה חדשה ----------

let draft = null, worker = null, asks = new Map(), askId = 0;
function ask(op, args, move = []) {
  if (!worker) {
    worker = new Worker("./worker.js", { type: "module" });
    worker.onmessage = ({ data }) => { const a = asks.get(data.id); asks.delete(data.id); if (data.error) a?.no(new Error(data.error)); else a?.ok(data.result); };
    worker.onerror = () => { for (const a of asks.values()) a.no(new Error("worker")); asks.clear(); worker = null; };
  }
  return new Promise((ok, no) => { asks.set(++askId, { ok, no }); worker.postMessage({ id: askId, op, args }, move); });
}

$("file").onchange = async e => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  busy("מחפש את הלוח בתמונה…");
  try {
    const url = URL.createObjectURL(file), img = new Image();
    img.src = url;
    try { await img.decode(); } catch { busy(""); return toast("לא הצלחתי לפתוח את התמונה. אפשר לנסות תמונה אחרת."); }
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight)), canvas = $("photo");
    canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height); URL.revokeObjectURL(url);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
    await ask("load", { data: d.data, width: d.width, height: d.height }, [d.data.buffer]);
    draft = { w: canvas.width, h: canvas.height, ...await ask("detect") };
    if (draft.confidence > .55) await rectify(); // בטוח מספיק: ישר לבדיקה
    busy(""); go("#new");
  } catch (err) { console.error(err); busy(""); toast("העיבוד נכשל. אפשר לנסות שוב, או תמונה אחרת."); }
};

async function rectify() {
  const { quad, rows, cols } = draft;
  const out = await ask("rectify", { quad, rows, cols });
  draft.out = out; draft.cells = [...out.cells];
}

// --- סימון פינות ---

const NAMES = ["פינה שמאלית עליונה", "פינה ימנית עליונה", "פינה ימנית תחתונה", "פינה שמאלית תחתונה"];
function openCorners() {
  show("corners");
  $("corners-tip").textContent = draft.confidence > .55 ? "גוררים את ארבע הנקודות אל פינות הלוח." : "לא הייתי בטוח איפה הלוח. גוררים את ארבע הנקודות אל הפינות שלו.";
  const stage = $("stage"), box = $("photo-box"), s = Math.min((stage.clientWidth - 48) / draft.w, (stage.clientHeight - 48) / draft.h);
  Object.assign(box.style, { width: draft.w * s + "px", height: draft.h * s + "px", left: (stage.clientWidth - draft.w * s) / 2 + "px", top: (stage.clientHeight - draft.h * s) / 2 + "px" });
  const poly = $("frame").querySelector("polygon"), L = $("loupe"), lx = L.getContext("2d");
  for (const c of box.querySelectorAll(".corner")) c.remove();
  const hs = draft.quad.map((p, i) => {
    const h = make("button", { className: "corner", ariaLabel: NAMES[i] }); let grab = null;
    const set = (x, y) => { p.x = Math.max(0, Math.min(draft.w, x)); p.y = Math.max(0, Math.min(draft.h, y)); draft.moved = true; draw(); };
    h.onpointerdown = e => { e.preventDefault(); h.setPointerCapture(e.pointerId); grab = { x: p.x - e.clientX / s, y: p.y - e.clientY / s }; loupe(p); };
    h.onpointermove = e => { if (grab) { set(e.clientX / s + grab.x, e.clientY / s + grab.y); loupe(p); } };
    h.onpointerup = h.onpointercancel = () => { grab = null; L.hidden = true; };
    h.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); set(p.x + d[0] * 3 / s, p.y + d[1] * 3 / s); } };
    box.append(h); return h;
  });
  // זכוכית מגדלת מעל האצבע
  const loupe = p => {
    const r = 26 / s; L.hidden = false; lx.fillStyle = "#fff"; lx.fillRect(0, 0, 240, 240);
    lx.drawImage($("photo"), p.x - r, p.y - r, r * 2, r * 2, 0, 0, 240, 240);
    lx.strokeStyle = "#1b3fc4"; lx.lineWidth = 3; lx.beginPath(); lx.moveTo(120, 90); lx.lineTo(120, 150); lx.moveTo(90, 120); lx.lineTo(150, 120); lx.stroke();
    const x = box.offsetLeft + p.x * s, y = box.offsetTop + p.y * s;
    L.style.left = Math.max(4, Math.min(stage.clientWidth - 124, x - 60)) + "px"; L.style.top = (y > 160 ? y - 160 : y + 50) + "px";
  };
  const draw = () => {
    poly.setAttribute("points", draft.quad.map(p => `${p.x * s},${p.y * s}`).join(" "));
    draft.quad.forEach((p, i) => { hs[i].style.left = p.x * s + "px"; hs[i].style.top = p.y * s + "px"; });
  };
  draw();
}

$("corners-ok").onclick = async () => {
  busy("מיישר את התמונה…");
  try {
    if (draft.moved || !draft.confidence) Object.assign(draft, await ask("count", { quad: draft.quad }));
    draft.moved = false; await rectify(); openReview();
  } catch (e) { console.error(e); toast("לא הצלחתי ליישר. בדקו שהנקודות על פינות הלוח."); }
  busy("");
};

// --- בדיקת המשבצות (גם לתיקון תשחץ קיים) ---

let review = null, fixing = null;
function closeReview() { review?.board.destroy(); if (review) URL.revokeObjectURL(review.url); review = null; fixing = null; }

const toCanvas = (out, w = out.width) => {
  const c = make("canvas", { width: out.width, height: out.height });
  c.getContext("2d").putImageData(new ImageData(out.data, out.width, out.height), 0, 0);
  if (w === out.width) return c;
  const s = make("canvas", { width: w, height: Math.round(w * out.height / out.width) });
  const x = s.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, s.width, s.height);
  return s;
};
const toJpeg = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("jpeg")), "image/jpeg", q));

function editor(cells, rows, cols) { // לוח שנגיעה בו מחליפה בין "למילוי" ל"לא למילוי"
  const board = new Board($("review-board"), k => {
    const { r, c } = parseKey(k), i = r * cols + c;
    cells[i] = cells[i] === "." ? "#" : "."; board.showCells(cells);
  });
  return board;
}

async function openReview() {
  closeReview(); show("review");
  $("review-title").textContent = "בדיקה קצרה"; $("counts").hidden = false; $("review-ok").textContent = "מתחילים למלא";
  $("n-rows").textContent = draft.rows; $("n-cols").textContent = draft.cols;
  const blob = await toJpeg(toCanvas(draft.out), .85), url = URL.createObjectURL(blob), board = editor(draft.cells, draft.rows, draft.cols);
  review = { board, url };
  await board.load(url, draft.rows, draft.cols); board.fit("all", false); board.showCells(draft.cells);
}

let countTimer;
$("counts").onclick = e => {
  const b = e.target.closest("[data-n]"); if (!b) return;
  draft[b.dataset.n] = Math.max(3, Math.min(50, draft[b.dataset.n] + Number(b.dataset.d)));
  $("n-" + b.dataset.n).textContent = draft[b.dataset.n];
  clearTimeout(countTimer);
  countTimer = setTimeout(async () => { try { await rectify(); if (review && !fixing) await openReview(); } catch (err) { console.error(err); toast("לא הצלחתי לחלק את הלוח כך."); } }, 450);
};
$("to-corners").onclick = () => { closeReview(); openCorners(); };

$("review-ok").onclick = async () => {
  if (fixing) return saveFix();
  if (!draft.cells.includes(".")) return toast("אין אף משבצת למילוי. נוגעים במשבצות הריקות כדי לסמן אותן.");
  busy("שומר…");
  try {
    let blob = null; // Firestore מגביל כל מסמך ל-1MB, אז מכווצים עד שנכנס
    for (const [w, q] of [[1, .8], [1, .68], [.85, .68], [.7, .65], [.55, .6]]) {
      blob = await toJpeg(toCanvas(draft.out, Math.round(draft.out.width * w)), q);
      if (blob.size < 960000) break;
    }
    const thumb = toCanvas(draft.out, 160).toDataURL("image/jpeg", .7);
    const names = new Set((await local.all()).map(p => p.title)), base = "תשחץ " + new Date().toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
    let title = base; for (let i = 2; names.has(title); i++) title = `${base} (${i})`;
    const p = { id: newId(), title, rows: draft.rows, cols: draft.cols, cells: draft.cells.join(""), links: arrows(draft.out.data, draft.out.width, draft.out.height, draft.rows, draft.cols, draft.cells), letters: {}, thumb, updatedAt: Date.now(), shared: false };
    if (cloud.enabled && store.get("who")) p.auto = true; // עולה לבד לכל הקבוצה
    await local.create(p, await blob.arrayBuffer());
    navigator.storage?.persist?.().catch(() => {});
    draft = null; ask("drop"); $("photo").width = $("photo").height = 1;
    busy(""); replace("#p=" + p.id);
  } catch (e) { console.error(e); busy(""); toast("השמירה נכשלה. אולי נגמר המקום בטלפון."); }
};

async function openFix(id, my) {
  const p = await local.get(id), buf = p && await local.image(id);
  if (my !== turn) return;
  if (!buf) return home();
  show("review");
  $("review-title").textContent = "תיקון משבצות"; $("counts").hidden = true; $("review-ok").textContent = "שמירה";
  fixing = { id, p, cells: [...p.cells] };
  const url = URL.createObjectURL(new Blob([buf], { type: "image/jpeg" })), board = editor(fixing.cells, p.rows, p.cols);
  review = { board, url };
  await board.load(url, p.rows, p.cols); board.fit("all", false); board.showCells(fixing.cells);
}

async function saveFix() {
  const { id, p, cells } = fixing, now = cells.join("");
  if (now !== p.cells) {
    const gone = Object.keys(p.letters).filter(k => { const { r, c } = parseKey(k); return cells[r * p.cols + c] !== "."; });
    p.cells = now; for (const k of gone) delete p.letters[k];
    const img = review.board.img, c = make("canvas", { width: img.naturalWidth, height: img.naturalHeight }), x = c.getContext("2d");
    x.drawImage(img, 0, 0);
    p.links = { ...arrows(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, p.rows, p.cols, cells), ...p.links };
    p.push = { cells: now, links: p.links, gone }; // יישלח לחברים כשהמשחק ייפתח
    await local.save(p);
  }
  replace("#p=" + id);
}

// ---------- המשחק ----------

let game = null;

function closeGame() {
  const g = game; if (!g) return;
  game = null; g.closed = true; g.link?.close(); g.board.destroy(); URL.revokeObjectURL(g.url);
  clearTimeout(g.timer); local.save(g.p).catch(console.error);
}

async function openGame(id, my) {
  let p = await local.get(id), buf = p && await local.image(id);
  if (my !== turn) return;
  if (!buf) {
    p = await joinShared(id, my);
    if (my !== turn) return;
    if (!p) return replace(location.pathname + location.search);
    buf = await local.image(id);
  }
  let blob = new Blob([buf], { type: "image/jpeg" }), src = null;
  if (p.lib) try { // מציירים מחדש, כדי שתיקון של הגדרה יגיע גם למי שכבר התחיל. בלי קליטה נשארים עם התמונה השמורה ובלי סימון
    src = (await library()).find(x => x.id === p.lib);
    if (src) blob = await toJpeg(drawPuzzle(src), .85);
  } catch (e) { console.error(e); }
  if (my !== turn) return;
  show("play");
  const url = URL.createObjectURL(blob);
  const g = game = { p, url, puz: new Puzzle(p), sel: null, friends: [], online: false };
  g.board = new Board($("play-board"), k => tap(k));
  await g.board.load(url, p.rows, p.cols);
  if (g.closed) return;
  g.solution = src?.solution; $("score").hidden = true;
  $("m-fix").hidden = !!p.lib;
  render(); select(null); zoomIcon();
  if (p.shared) attach(g); else if (p.auto && store.get("who")) autoPublish(g);
}

async function joinShared(id, my) {
  if (!cloud.enabled) { toast("התשחץ הזה לא נמצא בטלפון, והשיתוף עוד לא הופעל."); return null; }
  show("");
  try {
    if (!await signedIn() || my !== turn) return null;
    busy("פותח את התשחץ המשותף…");
    const got = await cloud.fetchShared(id);
    if (!got) { toast("התשחץ הזה לא נמצא. אולי הוא נמחק.", 5000); return null; }
    const d = got.data, img = new Image(), url = URL.createObjectURL(new Blob([got.buf], { type: "image/jpeg" }));
    img.src = url; await img.decode();
    const c = make("canvas", { width: 160, height: Math.round(160 * img.naturalHeight / img.naturalWidth) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const p = { id, title: d.title, rows: d.rows, cols: d.cols, cells: d.cells, links: d.links, letters: d.letters, players: d.players, owner: d.owner, ...(d.lib && { lib: d.lib }), me: await cloud.uid(), thumb: c.toDataURL("image/jpeg", .7), updatedAt: Date.now(), shared: true };
    await local.create(p, got.buf);
    return p;
  } catch (e) { console.error(e); toast(cloudError(e), 5000); return null; } finally { busy(""); }
}

const cloudError = e => e?.code === "signed-out" ? "צריך להיכנס קודם."
  : /invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(e?.code || "") ? "שם המשתמש או הסיסמה לא נכונים."
  : e?.code === "auth/too-many-requests" ? "היו יותר מדי ניסיונות. אפשר לנסות שוב עוד כמה דקות."
  : e?.code === "permission-denied" ? "לחשבון הזה אין הרשאה."
  : /configuration|operation-not-allowed|api-key|invalid-continue/.test(e?.code || "") ? "הכניסה לא מוגדרת נכון ב-Firebase. כדאי לבדוק את שלבי ההתקנה."
  : "אין חיבור כרגע. אפשר לנסות שוב עוד רגע.";

function attach(g) {
  const { p } = g;
  cloud.connect(p.id, {
    state(d) {
      if (g.closed) return;
      const changed = d.cells !== p.cells || JSON.stringify(d.links) !== JSON.stringify(p.links);
      Object.assign(p, { title: d.title, cells: d.cells, links: d.links, letters: d.letters, players: d.players, owner: d.owner });
      for (const [k, v] of Object.entries(p.pending || {})) if (v) p.letters[k] = v; else delete p.letters[k];
      if (changed) { g.puz = new Puzzle(p); if (g.sel && !g.puz.isFill(...Object.values(parseKey(g.sel.key)))) select(null); else select(g.sel); }
      keep(); render(); if (g.sel) renderStrip();
    },
    gone() { p.shared = false; g.link?.close(); g.link = null; g.friends = []; keep(); render(); toast("התשחץ נמחק אצל מי ששיתף אותו. העותק נשאר אצלך.", 5000); },
    friends(list) { if (!g.closed) { g.friends = list; renderPeople(); } },
    online(on) { if (g.online !== on) { g.online = on; renderStatus(); } },
    error(e) { console.error(e); if (!g.closed) toast(cloudError(e)); },
  }).then(link => {
    if (g.closed) return link.close();
    g.link = link; g.out = false; p.me = link.uid;
    if (p.push) { const { title, cells, links, gone } = p.push; delete p.push; link.update({ cells, links, ...(title && { title }) }); for (const k of gone) link.setLetter(k, null); }
    for (const [k, v] of Object.entries(p.pending || {})) link.setLetter(k, v && { l: v.l, u: link.uid });
    delete p.pending; keep();
    if (g.sel) link.setCursor(g.sel.key, g.sel.dir);
  }).catch(e => {
    if (g.closed) return;
    if (e.code === "signed-out") { g.out = true; return renderStatus(); } // לחיצה על כפתור השיתוף פותחת כניסה
    console.error(e); renderStatus(); g.retry = setTimeout(() => { if (!g.closed && !g.link) attach(g); }, 15000);
  });
}

function keep() { const g = game; if (!g) return; g.p.updatedAt = Date.now(); clearTimeout(g.timer); g.timer = setTimeout(() => local.save(g.p).catch(console.error), 300); }
addEventListener("pagehide", () => { if (game) local.save(game.p).catch(() => {}); });

// --- ציור ---

const penOf = u => (game.p.players?.[u ?? game.p.me]?.c ?? 0) % 6;
const check = run => game.solution ? verdict(run, game.p.letters, game.solution, game.p.cols) : null;
function renderChecks() {
  if (!game.solution) return;
  const list = [...game.puz.runs.values()].map(run => ({ cells: run.cells, ok: check(run) })), solved = list.every(x => x.ok);
  game.board.showChecks(list.filter(x => x.ok !== null).sort((a, b) => b.ok - a.ok)); // טעות מצוירת מעל נכון
  if (solved && game.solved === false) {
    const best = Object.entries(scores(game.p, game.puz, game.solution)).sort((a, b) => b[1] - a[1]), who = best[1] && best[0][1] > best[1][1] ? game.p.players?.[best[0][0]]?.n : "";
    toast(who ? `פתרתם את הכול! במקום הראשון: ${who}, עם ${best[0][1]} הגדרות.` : "כל הכבוד, פתרתם את הכול!", 7000);
  };
  game.solved = solved; renderScore();
}

// שורת ניקוד: [{ name, pen, n }], מהגבוה לנמוך
const scoreRow = list => list.sort((a, b) => b.n - a.n).map((x, i) => {
  const d = make("span", { className: i === 0 && x.n && list[1]?.n !== x.n ? "lead" : "" }, make("i"), x.name + " ", make("b", { textContent: x.n })); d.dataset.pen = x.pen; return d;
});
function renderScore() {
  const { p, puz, solution } = game, sum = scores(p, puz, solution), ids = new Set([...Object.keys(p.players || {}), ...Object.keys(sum), p.me ?? ""]);
  $("score").hidden = false;
  $("score").replaceChildren(...scoreRow([...ids].map(u => ({ name: u === (p.me ?? "") ? "אני" : p.players?.[u]?.n || "חבר", pen: penOf(u || undefined), n: sum[u] || 0 }))));
}
function render() { game.board.letters(game.p.letters, penOf); renderChecks(); $("title").textContent = game.p.title; renderPeople(); renderStatus(); }

function renderStatus() {
  const { p, puz } = game, n = Object.keys(p.letters).length, total = puz.fillCount;
  $("status").textContent = (game.solved ? "הכול נכון ✓" : n >= total ? "כל המשבצות מלאות" : `${n} מתוך ${total}`) + (p.shared && !game.online ? (game.out ? " · צריך להיכנס כדי לסנכרן" : " · לא מחובר, יסתנכרן אחר כך") : "");
}

function renderPeople() {
  const { p, friends } = game, on = new Set(friends.map(f => f.uid));
  $("people").replaceChildren(...(p.shared ? Object.entries(p.players || {}).filter(([u]) => u !== p.me).slice(0, 4) : []).map(([u, x]) => {
    const b = make("b", { textContent: [...x.n][0] || "?", title: on.has(u) ? `${x.n} כאן עכשיו` : x.n, className: on.has(u) ? "" : "off" });
    b.dataset.pen = penOf(u); return b;
  }));
  game.board.showFriends(friends.filter(f => f.k).map(f => ({ k: f.k, name: p.players?.[f.uid]?.n || "", pen: penOf(f.uid) })));
}

function renderStrip() {
  const { sel, puz, p, board } = game, run = sel && puz.run(sel.key, sel.dir);
  $("strip").hidden = !sel; $("about").hidden = !run; $("slots").hidden = !sel;
  $("clue").hidden = !run?.clue; $("turn").hidden = !sel || !(puz.run(sel.key, "h") && puz.run(sel.key, "v"));
  if (!sel) return;
  if (run) {
    $("about-dir").replaceChildren(icon(sel.dir === "h" ? "left" : "down"), `${run.cells.length} אותיות`);
    const ok = check(run);
    if (ok !== null) $("about-dir").append(make("b", { className: ok ? "good" : "bad", textContent: ok ? "✓ נכון, נעול" : "✗ יש טעות" }));
    $("other").hidden = !!p.lib || run.options.length < 2;
  }
  $("turn").replaceChildren(icon(sel.dir === "h" ? "down" : "left"));
  $("turn").ariaLabel = sel.dir === "h" ? "מעבר למאונך" : "מעבר למאוזן";
  $("slots").style.setProperty("--n", run?.cells.length || 1); // במילה ארוכה האותיות קטנות יותר
  $("slots").replaceChildren(...(run?.cells || [sel.key]).map((k, i) => {
    const b = make("button", { textContent: p.letters[k]?.l || "", ariaLabel: `אות ${i + 1}${p.letters[k] ? ": " + p.letters[k].l : ", ריקה"}`, onclick: () => { openPen(); select({ key: k, dir: sel.dir }); } });
    if (k === sel.key) b.setAttribute("aria-current", "true");
    return b;
  }));
  if (run?.clue && $("clue").dataset.k !== game.p.id + run.clue) { // ההגדרה עצמה, מוגדלת מתוך התמונה
    const { r, c } = parseKey(run.clue), img = board.img, w = img.naturalWidth / p.cols, h = img.naturalHeight / p.rows, m = .03, cv = $("clue");
    cv.height = 300; cv.width = Math.round(300 * w / h);
    const x = cv.getContext("2d"); x.imageSmoothingQuality = "high";
    x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, 300);
    x.drawImage(img, (c - m) * w, (r - m) * h, w * (1 + 2 * m), h * (1 + 2 * m), 0, 0, cv.width, 300);
    cv.dataset.k = game.p.id + run.clue; cv.setAttribute("role", "img"); cv.ariaLabel = "ההגדרה, מתוך התמונה";
  }
}

function select(sel, reveal = true) {
  if (!sel) pen.blur();
  const g = game, run = sel && g.puz.run(sel.key, sel.dir);
  g.sel = sel; g.board.select(sel?.key, run); renderStrip();
  if (!sel) return;
  if (reveal) g.board.reveal(sel.key, run);
  g.link?.setCursor(sel.key, sel.dir);
}

// --- מילוי ---

const SMALL = 34, COMFY = 44;
function tap(key) {
  const g = game, sel = g.puz.tap(key, g.sel); // נגיעה שנייה באותה משבצת עוברת להגדרה שחוצה אותה
  if (!sel) return;
  openPen();
  if (g.board.mode && g.board.cw < SMALL) { // הלוח כולו על המסך: מתקרבים אל המילה
    select(sel, false);
    const run = g.puz.run(sel.key, sel.dir), ks = run && run.cells.length * COMFY < g.board.host.clientWidth ? [run.cells[0], run.cells.at(-1)] : [sel.key];
    const ps = ks.map(parseKey), mid = f => (ps[0][f] + ps.at(-1)[f] + 1) / 2;
    g.board.zoomTo(COMFY * g.p.cols, { x: mid("c") / g.p.cols, y: mid("r") / g.p.rows }); setTimeout(zoomIcon, 280);
  } else select(sel);
}

function put(key, l) {
  const { p, link } = game, v = l ? { l, ...(p.me ? { u: p.me } : {}) } : null;
  if (v) p.letters[key] = v; else delete p.letters[key];
  if (link) link.setLetter(key, v); else if (p.shared) (p.pending ||= {})[key] = v;
  game.board.letters(p.letters, penOf); renderChecks(); renderStatus(); keep();
}

// אות במילה שכבר סומנה כנכונה נעולה: אי אפשר לשנות או למחוק אותה
const locked = key => !!game.solution && ["h", "v"].some(d => { const run = game.puz.run(key, d); return run && check(run); });

function type(l) {
  const { puz, p } = game; let { sel } = game;
  if (!sel) return toast("קודם נוגעים במשבצת.");
  if (locked(sel.key)) { // מי שמקליד את כל המילה עובר מעל האות הנעולה, ומי שדילג עליה ממשיך במשבצת הבאה
    const same = p.letters[sel.key].l === l; let k = puz.step(sel.key, sel.dir, 1);
    if (!same) while (k && locked(k)) k = puz.step(k, sel.dir, 1);
    if (same && k) return select({ key: k, dir: sel.dir });
    if (!k) return toast("האותיות האלה נכונות ונעולות.");
    sel = { key: k, dir: sel.dir };
  }
  const before = Object.keys(p.letters).length;
  if (p.letters[sel.key]?.l !== l) put(sel.key, l); // אותה אות שוב לא עוברת לזכות מי שהקליד אותה שנית
  const run = puz.run(sel.key, sel.dir), next = puz.step(sel.key, sel.dir, 1);
  select({ key: next || sel.key, dir: sel.dir });
  if (run && !next && run.cells.every(k => p.letters[k]) && check(run) !== false) game.board.flash();
  const n = Object.keys(p.letters).length;
  if (n > before && n === puz.fillCount && !game.solved) toast(game.solution ? "כל המשבצות מלאות. נשאר לתקן את המילים האדומות." : "כל המשבצות מלאות. כל הכבוד!", 5000);
}

function erase() {
  const { sel, puz, p } = game;
  if (!sel) return;
  if (p.letters[sel.key] && !locked(sel.key)) { put(sel.key, null); return renderStrip(); }
  const prev = puz.step(sel.key, sel.dir, -1);
  if (!prev) return;
  if (p.letters[prev] && !locked(prev)) put(prev, null);
  select({ key: prev, dir: sel.dir });
}

const flip = () => { openPen(); const { sel, puz } = game; if (sel) { const dir = sel.dir === "h" ? "v" : "h"; if (puz.run(sel.key, dir)) select({ key: sel.key, dir }); } };
$("turn").onclick = flip;
$("other").onclick = () => {
  const { sel, puz, p, link } = game, run = puz.run(sel.key, sel.dir), next = run.options[(run.options.indexOf(run.clue) + 1) % run.options.length];
  p.links = { ...p.links, [run.id]: next }; game.puz = new Puzzle(p); link?.update({ links: p.links }); keep(); select(sel);
};

const zoomIcon = () => game && $("zoom").replaceChildren(icon(game.board.cw > SMALL ? "out" : "in"));
$("zoom").onclick = () => {
  const g = game, b = g.board;
  if (b.cw > SMALL) b.fit("all");
  else { const p = g.sel && parseKey(g.sel.key); b.zoomTo(COMFY * g.p.cols, p ? { x: (p.c + .5) / g.p.cols, y: (p.r + .5) / g.p.rows } : null); }
  setTimeout(zoomIcon, 280);
};
$("play-board").addEventListener("touchend", zoomIcon, { passive: true });

// --- מקלדת ---

// המקלדת הרגילה של הטלפון כותבת לשדה נסתר. תמיד יש בו תו אחד, כדי שגם מחיקה תורגש.
const pen = $("pen"), BLANK = "\u00a0";
const resetPen = () => { pen.value = BLANK; pen.setSelectionRange(1, 1); };
function openPen() { if (document.activeElement !== pen) pen.focus({ preventScroll: true }); resetPen(); } // רק מתוך נגיעה, אחרת אייפון לא פותח מקלדת
let composing = false;
function readPen() {
  const text = pen.value; resetPen();
  if (!game) return;
  if (!text.includes(BLANK) && !text) return erase();
  for (const x of text) { const l = toLetter(x); if (l) type(l); else if (x === " ") flip(); }
}
pen.addEventListener("compositionstart", () => { composing = true; });
pen.addEventListener("compositionend", () => { composing = false; readPen(); });
pen.addEventListener("input", () => { if (!composing) readPen(); });
for (const id of ["play-board", "strip"]) $(id).addEventListener("mousedown", e => e.preventDefault()); // נגיעה בלוח לא סוגרת את המקלדת
pen.addEventListener("blur", () => { composing = false; });

// כשהמקלדת פתוחה, המשחק מצטמצם לחלק שנשאר גלוי מעליה
const view = window.visualViewport;
function fitView() {
  const s = $("play").style, open = view.scale < 1.05 && innerHeight - view.height > 80;
  s.height = open ? view.height + "px" : ""; s.bottom = open ? "auto" : ""; s.top = open ? view.offsetTop + "px" : "";
  $("play").classList.toggle("typing", open);
  if (open && game?.sel) requestAnimationFrame(() => { if (game?.sel) game.board.reveal(game.sel.key, game.puz.run(game.sel.key, game.sel.dir)); });
}
if (view) { view.addEventListener("resize", fitView); view.addEventListener("scroll", fitView); }

const LATIN = { KeyT: "א", KeyC: "ב", KeyD: "ג", KeyS: "ד", KeyV: "ה", KeyU: "ו", KeyZ: "ז", KeyJ: "ח", KeyY: "ט", KeyH: "י", KeyF: "כ", KeyL: "כ", KeyK: "ל", KeyN: "מ", KeyO: "מ", KeyB: "נ", KeyI: "נ", KeyX: "ס", KeyG: "ע", KeyP: "פ", Semicolon: "פ", KeyM: "צ", Period: "צ", KeyE: "ק", KeyR: "ר", KeyA: "ש", Comma: "ת" };
document.addEventListener("keydown", e => {
  if (!game || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || !$("busy").hidden) return;
  const { sel, puz } = game, arrow = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  const l = toLetter(e.key) || (/^[א-ת]$/.test(e.key) ? null : LATIN[e.code]);
  if (e.isComposing || e.keyCode === 229) return; // מקלדת של טלפון: האות מגיעה דרך השדה הנסתר
  if (l) { e.preventDefault(); type(l); }
  else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); erase(); }
  else if (e.key === "Enter" && e.target === pen) pen.blur();
  else if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); flip(); }
  else if (arrow && sel) {
    e.preventDefault();
    let { r, c } = parseKey(sel.key);
    do { r += arrow[0]; c += arrow[1]; } while (puz.type(r, c) && !puz.isFill(r, c)); // מדלגים על הגדרות
    const dir = arrow[0] ? "v" : "h";
    if (puz.isFill(r, c)) select({ key: keyOf(r, c), dir: puz.run(keyOf(r, c), dir) ? dir : sel.dir });
  }
});

// --- שיתוף ---

$("share").onclick = async () => {
  const g = game, { p } = g, wait = on => { $("share-wait").hidden = !on; $("share-send").hidden = $("share-copy").hidden = on; };
  if (!cloud.enabled) {
    wait(false); $("share-send").hidden = $("share-copy").hidden = true;
    $("share-text").textContent = "השיתוף עוד לא הופעל באפליקציה הזאת. מי שהתקין אותה צריך לחבר אותה ל-Firebase, לפי מדריך ההתקנה.";
    return dialog("share-box");
  }
  try { if (!await signedIn() || g.closed) return; } catch (e) { console.error(e); return toast(cloudError(e), 5000); }
  if (!p.shared) {
    wait(true); $("share-text").textContent = "מעלה את התמונה…"; dialog("share-box");
    try {
      await publish(p.id);
    } catch (e) { console.error(e); $("share-box").close(""); return toast(cloudError(e), 5000); }
  } else { if (!g.link) attach(g); dialog("share-box"); }
  wait(false); $("share-text").textContent = "החבר פותח את הקישור, נכנס עם שם משתמש וסיסמה וממלא יחד איתך, כל אחד בצבע שלו. מי שבקבוצה רואה את התשחץ גם במסך הבית, בלי קישור.";
};
$("share-send").onclick = async () => {
  const text = "פותרים תשחץ ביחד:", url = linkTo(game.p.id);
  if (navigator.share) { try { await navigator.share({ title: game.p.title, text, url }); $("share-box").close(""); } catch { /* ביטלו */ } }
  else open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener");
};
$("share-copy").onclick = async () => {
  const url = linkTo(game.p.id);
  try { await navigator.clipboard.writeText(url); toast("הקישור הועתק."); $("share-box").close(""); } catch { prompt("הקישור לתשחץ:", url); }
};

// --- תפריט ---

$("more").onclick = () => dialog("menu-box");
const menu = fn => () => { $("menu-box").close(""); fn(game); };
$("m-name").onclick = menu(async g => {
  $("title-in").value = g.p.title;
  if (!await dialog("title-box", "title-in")) return;
  const t = $("title-in").value.trim(); if (!t || g.closed) return;
  g.p.title = t; g.link?.update({ title: t }); keep(); render();
});
$("m-fix").onclick = menu(g => go("#fix=" + g.p.id));
$("m-clear").onclick = menu(async g => {
  if (!await confirmBox("למחוק את כל האותיות?", g.p.shared ? "הן יימחקו גם אצל מי שפותר איתך." : "התמונה וההגדרות יישארו.", "מחיקת האותיות") || g.closed) return;
  if (g.p.shared && !g.link) return toast("אין חיבור כרגע. אפשר לנסות שוב עוד רגע.");
  g.p.letters = {}; g.link?.update({ letters: {} }); keep(); render(); renderStrip();
});
$("m-delete").onclick = menu(async g => {
  const p = g.p;
  if (!await removePuzzle(p)) return;
  g.closed = true; g.link?.close(); g.board.destroy(); URL.revokeObjectURL(g.url); clearTimeout(g.timer); game = null; home();
});

// ---------- התחלה ----------

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(console.error);
route();
