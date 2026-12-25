// שמירה בטלפון עצמו (IndexedDB): פרטי התשחצים במקום אחד והתמונות במקום אחר, כדי שהרשימה תיפתח מהר.
let dbp;
const open = () => dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open("tashchetz", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("puzzles", { keyPath: "id" }); r.result.createObjectStore("images"); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; no(r.error); };
});

const run = async (mode, fn) => {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(["puzzles", "images"], mode), req = fn(t.objectStore("puzzles"), t.objectStore("images"));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};

export const all = async () => (await run("readonly", p => p.getAll())).sort((a, b) => b.updatedAt - a.updatedAt);
export const get = id => run("readonly", p => p.get(id));
export const save = p => run("readwrite", s => s.put(p));
export const image = id => run("readonly", (_, i) => i.get(id));
export const create = (p, buf) => run("readwrite", (s, i) => { i.put(buf, p.id); return s.put(p); });
export const remove = id => run("readwrite", (s, i) => { i.delete(id); return s.delete(id); });
