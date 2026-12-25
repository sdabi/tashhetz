// ההיגיון של התשחץ: איזו מילה עוברת במשבצת, איפה היא מתחילה, ומה ההגדרה שלה.
// כיוונים: "h" מאוזן (מימין לשמאל, כמו כתיבה בעברית), "v" מאונך (מלמעלה למטה).

export const keyOf = (r, c) => `${r}_${c}`;
export const parseKey = k => { const [r, c] = k.split("_").map(Number); return { r, c }; };

const STEP = { h: [0, -1], v: [1, 0] };
// איפה יכולה לשבת ההגדרה ביחס למשבצת הראשונה: קודם במקום הרגיל, ואז עם חץ שבור.
const CLUE_AT = { h: [[0, 1], [-1, 0], [1, 0]], v: [[-1, 0], [0, 1], [0, -1]] };

export class Puzzle {
  constructor({ rows, cols, cells, links }) {
    this.rows = rows; this.cols = cols; this.cells = cells; this.links = links || {};
    this.build();
  }

  type(r, c) { return r < 0 || c < 0 || r >= this.rows || c >= this.cols ? null : this.cells[r * this.cols + c]; }
  isFill(r, c) { return this.type(r, c) === "."; }

  build() {
    this.runs = new Map(); this.at = { h: new Map(), v: new Map() };
    for (const dir of ["h", "v"]) for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const [dr, dc] = STEP[dir];
      if (!this.isFill(r, c) || this.isFill(r - dr, c - dc)) continue;
      const cells = [];
      for (let y = r, x = c; this.isFill(y, x); y += dr, x += dc) cells.push(keyOf(y, x));
      if (cells.length < 2) continue;
      const run = { id: `${dir}_${r}_${c}`, dir, cells };
      run.options = CLUE_AT[dir].map(([a, b]) => [r + a, c + b]).filter(([y, x]) => this.type(y, x) === "#").map(([y, x]) => keyOf(y, x));
      this.runs.set(run.id, run);
      cells.forEach(k => this.at[dir].set(k, run));
    }
    this.assign();
  }

  // לכל מילה הגדרה אחת. links מגיע מהחצים שבתמונה (או מבחירה ידנית) והוא קובע.
  // למילים בלי חץ מנחשים: ההגדרה הסמוכה, ועדיף אחת שעוד אין לה מילה.
  assign() {
    const load = new Map();
    const add = (k, n) => load.set(k, (load.get(k) || 0) + n);
    for (const run of this.runs.values()) {
      run.sure = run.options.includes(this.links[run.id]);
      if (run.sure) { run.clue = this.links[run.id]; add(run.clue, 1); }
    }
    const taken = new Set(load.keys());
    for (const run of this.runs.values()) if (!run.sure) { run.clue = run.options.find(k => !taken.has(k)) || run.options[0] || null; if (run.clue) add(run.clue, 1); }
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const k = keyOf(r, c);
      if (this.type(r, c) !== "#" || load.get(k)) continue;
      const run = [...this.runs.values()].find(x => !x.sure && x.options.includes(k) && load.get(x.clue) > 1);
      if (run) { add(run.clue, -1); run.clue = k; add(k, 1); }
    }
  }

  run(key, dir) { return this.at[dir].get(key) || null; }

  // מה לבחור כשנוגעים במשבצת, לפי מה שמסומן עכשיו.
  tap(key, cur) {
    const { r, c } = parseKey(key);
    if (this.isFill(r, c)) {
      const h = this.run(key, "h"), v = this.run(key, "v");
      if (!h && !v) return { key, dir: cur?.dir || "h" };
      if (!h || !v) return { key, dir: h ? "h" : "v" };
      if (cur?.key === key) return { key, dir: cur.dir === "h" ? "v" : "h" }; // נגיעה שנייה מחליפה כיוון
      const now = cur && this.run(cur.key, cur.dir);
      if (now?.cells.includes(key)) return { key, dir: cur.dir };
      const score = x => (x.cells[0] === key ? 1 : 0) + (x.cells[0] === key && x.sure ? 2 : 0); // תחילת מילה עדיפה, ועוד יותר אם יש שם חץ
      return { key, dir: score(h) !== score(v) ? (score(h) > score(v) ? "h" : "v") : cur?.dir || "h" };
    }
    // נגיעה בהגדרה: עוברים לתחילת המילה שלה. נגיעה נוספת עוברת למילה הבאה של אותה הגדרה.
    const own = [...this.runs.values()].filter(x => x.clue === key), sure = own.filter(x => x.sure);
    const list = sure.length ? sure : own.length ? own : [...this.runs.values()].filter(x => x.options.includes(key));
    if (!list.length) return null;
    const i = cur ? list.indexOf(this.run(cur.key, cur.dir)) : -1, next = list[(i + 1) % list.length];
    return { key: next.cells[0], dir: next.dir };
  }

  // המשבצת הבאה (1) או הקודמת (-1) באותה מילה, או null בקצה.
  step(key, dir, by) {
    const run = this.run(key, dir);
    return run ? run.cells[run.cells.indexOf(key) + by] || null : null;
  }

  get fillCount() { return [...this.cells].filter(x => x === ".").length; }
}

// אותיות סופיות נכתבות בתשחץ כאות רגילה.
const FINALS = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
export const toLetter = ch => FINALS[ch] || (/^[א-ת]$/.test(ch) ? ch : null);
