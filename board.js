// הלוח: התמונה, הסימונים והאותיות שעליה, זום בצביטה וגלילה.
import { parseKey } from "./words.js";

const el = (cls, parent) => { const d = document.createElement("div"); d.className = cls; parent?.append(d); return d; };
const calm = matchMedia("(prefers-reduced-motion: reduce)");

export class Board {
  constructor(host, onTap) {
    this.host = host; host.classList.add("scroller"); host.replaceChildren();
    this.box = el("board", host);
    this.img = document.createElement("img"); this.img.alt = "תמונת התשחץ"; this.img.draggable = false; this.box.append(this.img);
    this.checks = el("checks", this.box);
    this.marks = el("marks", this.box);
    this.word = el("word", this.marks); this.clue = el("clue-mark", this.marks); this.cell = el("cell-mark", this.marks);
    this.pens = el("pens", this.box); this.friends = el("friends", this.box);
    this.els = new Map();
    this.box.addEventListener("click", e => {
      const b = this.box.getBoundingClientRect(), c = Math.floor((e.clientX - b.left) / b.width * this.cols), r = Math.floor((e.clientY - b.top) / b.height * this.rows);
      if (r >= 0 && c >= 0 && r < this.rows && c < this.cols) onTap(`${r}_${c}`);
    });
    this.pinch();
    this.ro = new ResizeObserver(() => { if (this.mode) this.fit(this.mode, false); else this.setWidth(this.width); });
    this.ro.observe(host);
  }

  destroy() { this.ro.disconnect(); this.host.replaceChildren(); }

  async load(url, rows, cols) {
    this.rows = rows; this.cols = cols;
    this.img.src = url; await this.img.decode();
    this.ratio = this.img.naturalHeight / this.img.naturalWidth;
    this.fit("width", false);
  }

  get cw() { return this.width / this.cols; }
  get minWidth() { return Math.min(this.host.clientWidth, this.host.clientHeight / this.ratio); }

  setWidth(w) {
    if (!this.ratio || !this.host.clientWidth) return;
    this.width = Math.max(this.minWidth, Math.min(w, this.cols * 110));
    this.box.style.width = this.width + "px"; this.box.style.height = this.width * this.ratio + "px";
    this.box.style.fontSize = Math.min(this.cw, this.width * this.ratio / this.rows) * .68 + "px";
  }

  // "all": כל הלוח על המסך. "width": לרוחב המסך.
  fit(mode, animate = true) {
    if (!this.ratio) return;
    this.mode = mode;
    const w = mode === "all" ? this.minWidth : this.host.clientWidth;
    if (animate) this.zoomTo(w, null, mode); else this.setWidth(w);
  }

  // משנה גודל כך שהנקודה (fx,fy בחלקים של הלוח) נעה אל מרכז המסך.
  zoomTo(w, focus, mode = null) {
    this.mode = mode;
    const h = this.host, from = this.width;
    w = Math.max(this.minWidth, Math.min(w, this.cols * 110));
    const f = focus || { x: (h.scrollLeft + h.clientWidth / 2) / this.box.offsetWidth, y: (h.scrollTop + h.clientHeight / 2) / this.box.offsetHeight };
    const s0 = { x: f.x * this.box.offsetWidth - h.scrollLeft, y: f.y * this.box.offsetHeight - h.scrollTop }, s1 = { x: h.clientWidth / 2, y: h.clientHeight / 2 };
    const t0 = performance.now(), dur = calm.matches ? 0 : 240;
    cancelAnimationFrame(this.raf);
    const tick = t => {
      const k = dur ? Math.min(1, Math.max(0, t - t0) / dur) : 1, e = 1 - (1 - k) ** 3;
      this.setWidth(from + (w - from) * e);
      h.scrollLeft = f.x * this.width - (s0.x + (s1.x - s0.x) * e); h.scrollTop = f.y * this.width * this.ratio - (s0.y + (s1.y - s0.y) * e);
      if (k < 1) this.raf = requestAnimationFrame(tick);
    };
    tick(t0);
  }

  pinch() {
    const h = this.host; let g = null;
    const info = t => { const b = h.getBoundingClientRect(), [p, q] = t; return { d: Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY), x: (p.clientX + q.clientX) / 2 - b.left, y: (p.clientY + q.clientY) / 2 - b.top }; };
    const begin = e => {
      if (e.touches.length !== 2) return;
      cancelAnimationFrame(this.raf); this.mode = null;
      const i = info(e.touches);
      g = { d: i.d, w: this.width, fx: (h.scrollLeft + i.x - this.box.offsetLeft) / this.width, fy: (h.scrollTop + i.y - this.box.offsetTop) / (this.width * this.ratio) };
    };
    h.addEventListener("touchstart", begin, { passive: true });
    h.addEventListener("touchmove", e => {
      if (!g || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const i = info(e.touches);
      this.setWidth(g.w * i.d / g.d);
      h.scrollLeft = g.fx * this.width + this.box.offsetLeft - i.x; h.scrollTop = g.fy * this.width * this.ratio + this.box.offsetTop - i.y;
    }, { passive: false });
    const end = e => { if (e.touches.length < 2) g = null; };
    h.addEventListener("touchend", end); h.addEventListener("touchcancel", end);
    h.addEventListener("gesturestart", e => e.preventDefault()); // ספארי: בלי זום של הדף כולו
    h.addEventListener("wheel", e => {
      if (!e.ctrlKey) return;
      e.preventDefault(); this.mode = null;
      const b = h.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, fx = (h.scrollLeft + x - this.box.offsetLeft) / this.width, fy = (h.scrollTop + y - this.box.offsetTop) / (this.width * this.ratio);
      this.setWidth(this.width * Math.exp(-e.deltaY / 200));
      h.scrollLeft = fx * this.width + this.box.offsetLeft - x; h.scrollTop = fy * this.width * this.ratio + this.box.offsetTop - y;
    }, { passive: false });
  }

  place(e, a, b = a) { // ממקם אלמנט מעל המשבצות שבין a ל-b
    const p = parseKey(a), q = parseKey(b), r = Math.min(p.r, q.r), c = Math.min(p.c, q.c);
    e.style.left = c / this.cols * 100 + "%"; e.style.top = r / this.rows * 100 + "%";
    e.style.width = (Math.abs(p.c - q.c) + 1) / this.cols * 100 + "%"; e.style.height = (Math.abs(p.r - q.r) + 1) / this.rows * 100 + "%";
  }

  select(key, run) {
    this.marks.hidden = !key;
    if (!key) return;
    this.place(this.cell, key);
    this.word.hidden = !run; if (run) this.place(this.word, run.cells[0], run.cells.at(-1));
    this.clue.hidden = !run?.clue; if (run?.clue) this.place(this.clue, run.clue);
  }

  // דואג שהמשבצת הפעילה, ואם אפשר כל המילה, יהיו על המסך.
  reveal(key, run) {
    const h = this.host, ch = this.width * this.ratio / this.rows, cw = this.cw;
    const span = (ks, k, size, view) => { const v = ks.map(x => parseKey(x)[k]); return { a: Math.min(...v) * size, b: (Math.max(...v) + 1) * size, fits: (Math.max(...v) - Math.min(...v) + 1) * size <= view }; };
    const go = (k, size, view, now) => {
      const cells = run ? [...run.cells, ...(run.clue ? [run.clue] : [])] : [key];
      let s = span(cells, k, size, view - 8);
      if (!s.fits) { s = span([key], k, size, view); s.a -= size * 1.3; s.b += size * 1.3; }
      return s.a < now ? s.a - 4 : s.b > now + view ? s.b - view + 4 : now;
    };
    const left = go("c", cw, h.clientWidth, h.scrollLeft), top = go("r", ch, h.clientHeight, h.scrollTop);
    if (Math.abs(left - h.scrollLeft) > 1 || Math.abs(top - h.scrollTop) > 1) h.scrollTo({ left, top, behavior: calm.matches ? "auto" : "smooth" });
  }

  letters(map, colorOf) {
    for (const [k, e] of this.els) if (!map[k]) { e.remove(); this.els.delete(k); }
    for (const k in map) {
      let e = this.els.get(k);
      if (!e) { e = el("letter", this.pens); this.place(e, k); this.els.set(k, e); }
      if (e.textContent !== map[k].l) e.textContent = map[k].l;
      e.dataset.pen = colorOf(map[k].u);
    }
  }

  showFriends(list) { // [{ k, name, pen }]
    this.friends.replaceChildren(...list.map(f => {
      const d = el("friend"); d.dataset.pen = f.pen; this.place(d, f.k);
      const n = document.createElement("span"); n.textContent = f.name; d.append(n);
      return d;
    }));
  }

  showChecks(list) { // [{ cells, ok }] מילים מלאות, נכונות או לא
    this.checks.replaceChildren(...list.map(({ cells, ok }) => { const d = el(ok ? "check good" : "check bad"); this.place(d, cells[0], cells.at(-1)); return d; }));
  }

  flash() { this.word.classList.remove("done"); void this.word.offsetWidth; this.word.classList.add("done"); }

  // מצב תיקון: צובע את המשבצות שלמילוי
  showCells(cells) {
    this.pens.replaceChildren(...[...cells].flatMap((t, i) => {
      if (t !== ".") return [];
      const d = el("fill"); this.place(d, `${(i / this.cols) | 0}_${i % this.cols}`); return [d];
    }));
  }
}
