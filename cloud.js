// השיתוף בזמן אמת דרך Firebase. נטען רק כשבאמת משתפים או פותחים תשחץ משותף.
import { firebaseConfig } from "./config.js";

export const enabled = Boolean(firebaseConfig.apiKey);
const V = "10.12.2";
let boot = null;

const start = () => boot ??= (async () => {
  const [{ initializeApp }, auth, fs] = await Promise.all(
    ["app", "auth", "firestore"].map(m => import(`https://www.gstatic.com/firebasejs/${V}/firebase-${m}.js`)));
  const app = initializeApp(firebaseConfig);
  const a = auth.initializeAuth(app, { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] });
  // עותק מקומי: אפשר למלא גם בלי קליטה, והאותיות נשלחות כשהרשת חוזרת.
  const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  await a.authStateReady();
  return { fs, auth, a, db };
})().catch(e => { boot = null; throw e; });

const fault = code => Object.assign(new Error(code), { code });
const limit = (p, ms = 40000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(fault("timeout")), ms))]);
const nameOf = u => (u.displayName || u.providerData[0]?.displayName || u.email || "אורח").trim().split(/[\s@]/)[0].replace(/(.)\d+$/, "$1").slice(0, 20);

// כל פעולה מול השרת דורשת כניסה. מי מורשה להיכנס נקבע ב-firestore.rules.
async function ready() {
  const { fs, a, db } = await limit(start());
  if (!a.currentUser) throw fault("signed-out");
  return { fs, db, uid: a.currentUser.uid, name: nameOf(a.currentUser) };
}

// ---------- כניסה ----------

export const user = async () => (await limit(start())).a.currentUser;

// שם משתמש הוא המייל. ב-Gmail מספיק החלק שלפני ה-@. את המשתמשים יוצרים במסך Users ב-Firebase.
const mailOf = name => { const n = name.trim().toLowerCase(); return n.includes("@") ? n : n + "@gmail.com"; };

export async function signIn(name, password) {
  const { auth, a } = await limit(start());
  return (await limit(auth.signInWithEmailAndPassword(a, mailOf(name), password))).user;
}

export async function resetPassword(name) {
  const { auth, a } = await limit(start()), mail = mailOf(name);
  await limit(auth.sendPasswordResetEmail(a, mail));
  return mail;
}

export async function allowed() {
  const { fs, db } = await ready();
  try { await limit(fs.getDocFromServer(fs.doc(db, "access", "check"))); return true; }
  catch (e) { if (e.code === "permission-denied") return false; throw e; }
}

export async function signOut() { const { auth, a } = await limit(start()); await auth.signOut(a); }

export const uid = async () => (await ready()).uid;

// ---------- תשחצים משותפים ----------

// העלאה ראשונה של תשחץ שהיה רק בטלפון. מחזיר מי העלה.
export async function share(p, buf) {
  const { fs, db, uid, name } = await ready(), ref = fs.doc(db, "puzzles", p.id);
  const old = await limit(fs.getDocFromServer(ref));
  if (old.exists()) return { uid, name, existed: true }; // ניסיון קודם הצליח בסוף
  const letters = Object.fromEntries(Object.entries(p.letters).map(([k, v]) => [k, { l: v.l, u: uid }]));
  const b = fs.writeBatch(db);
  b.set(ref, { title: p.title, rows: p.rows, cols: p.cols, cells: p.cells, links: p.links, letters, players: { [uid]: { n: name, c: 0 } }, owner: uid, thumb: p.thumb, at: Date.now(), ...(p.lib && { lib: p.lib }) });
  b.set(fs.doc(ref, "files", "image"), { data: fs.Bytes.fromUint8Array(new Uint8Array(buf)), type: "image/jpeg" });
  await limit(b.commit(), 90000);
  return { uid, name };
}

// כל התשחצים של הקבוצה, בזמן אמת. on(list, uid). מחזיר פונקציה שעוצרת.
export async function watchAll(on, fail) {
  const { fs, db, uid } = await ready();
  return fs.onSnapshot(fs.collection(db, "puzzles"), s => on(s.docs.map(d => ({ id: d.id, ...d.data() })), uid), fail);
}

// פתיחה ראשונה של תשחץ. null אם הוא לא קיים (או נמחק).
export async function fetchShared(id) {
  const { fs, db } = await ready(), ref = fs.doc(db, "puzzles", id);
  const [a, b] = await limit(Promise.all([fs.getDoc(ref), fs.getDoc(fs.doc(ref, "files", "image"))]));
  if (!a.exists() || !b.exists()) return null;
  return { data: a.data(), buf: b.data().data.toUint8Array().slice().buffer };
}

export async function removeShared(id) {
  const { fs, db } = await ready(), ref = fs.doc(db, "puzzles", id), b = fs.writeBatch(db);
  b.delete(fs.doc(ref, "files", "image")); b.delete(ref);
  await limit(b.commit());
}

const FRESH = 100000, BEAT = 45000;

// חיבור חי לתשחץ. on: { state(data), gone(), friends(list), online(bool), error(e) }
export async function connect(id, on) {
  const { fs, db, uid, name } = await ready(), ref = fs.doc(db, "puzzles", id), mine = fs.doc(ref, "cursors", uid);
  let queue = new Map(), timer = 0, last = 0, data = null, closed = false, joined = false, seen = new Map();
  const fail = e => { if (!closed) on.error(e); };

  const emit = () => {
    const letters = { ...data.letters };
    for (const [k, v] of queue) if (v) letters[k] = v; else delete letters[k];
    on.state({ ...data, letters });
  };

  // אותיות שמוקלדות ברצף נשלחות יחד, כדי לא לשלוח כתיבה נפרדת על כל אות.
  const flush = () => {
    clearTimeout(timer); timer = 0;
    if (!queue.size) return;
    const args = [...queue].flatMap(([k, v]) => [new fs.FieldPath("letters", k), v || fs.deleteField()]);
    queue = new Map(); last = Date.now();
    fs.updateDoc(ref, ...args).catch(fail);
  };

  const offDoc = fs.onSnapshot(ref, { includeMetadataChanges: true }, s => {
    if (closed) return;
    on.online(!s.metadata.fromCache);
    if (!s.exists()) { if (!s.metadata.fromCache) on.gone(); return; }
    data = s.data();
    const me = data.players[uid];
    if (!joined && !s.metadata.fromCache) {
      joined = true;
      if (!me || me.n !== name) { // בוחרים צבע עט שעוד לא תפוס
        const used = Object.values(data.players).map(p => p.c);
        let c = me ? me.c : 0; if (!me) while (used.includes(c)) c++;
        fs.updateDoc(ref, new fs.FieldPath("players", uid), { n: name, c }).catch(fail);
      }
    }
    emit();
  }, fail);

  const friends = () => {
    const now = Date.now(), list = [];
    for (const [u, f] of seen) if (u !== uid && now - f.at < FRESH) list.push({ uid: u, ...f.d });
    on.friends(list);
  };
  const offCur = fs.onSnapshot(fs.collection(ref, "cursors"), s => {
    if (closed) return;
    for (const ch of s.docChanges()) {
      if (ch.type === "removed") { seen.delete(ch.doc.id); continue; }
      const d = ch.doc.data(), known = seen.has(ch.doc.id);
      seen.set(ch.doc.id, { d, at: known ? Date.now() : Math.min(Date.now(), d.t || 0) });
    }
    friends();
  }, fail);

  let cur = null, curTimer = 0, curLast = 0;
  const sendCur = () => {
    clearTimeout(curTimer); curTimer = 0; curLast = Date.now();
    if (cur && !closed) fs.setDoc(mine, { ...cur, t: Date.now() }).catch(() => {});
  };
  const beat = setInterval(() => { friends(); if (!document.hidden && Date.now() - curLast > BEAT - 2000) sendCur(); }, BEAT / 3);
  const hide = () => { if (document.hidden) { flush(); clearTimeout(curTimer); curTimer = 0; fs.deleteDoc(mine).catch(() => {}); } else sendCur(); };
  document.addEventListener("visibilitychange", hide);
  addEventListener("pagehide", flush);

  return {
    uid,
    setLetter(k, v) { queue.set(k, v); if (Date.now() - last > 700) flush(); else timer ||= setTimeout(flush, 350); },
    setCursor(k, dir) { cur = { k, dir }; if (Date.now() - curLast > 900) sendCur(); else curTimer ||= setTimeout(sendCur, 900); },
    update(fields) { flush(); return fs.updateDoc(ref, fields).catch(fail); },
    close() {
      flush(); closed = true; offDoc(); offCur(); clearInterval(beat); clearTimeout(curTimer);
      document.removeEventListener("visibilitychange", hide); removeEventListener("pagehide", flush);
      fs.deleteDoc(mine).catch(() => {});
    },
  };
}
