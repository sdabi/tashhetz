// זיהוי התשחץ בתמונה: מוצא את מסגרת הלוח, סופר שורות ועמודות, מיישר את התמונה,
// ומחליט אילו משבצות ריקות (למילוי) ואילו הן הגדרות.
// הקובץ לא נוגע בדף עצמו, ולכן אפשר להריץ אותו ברקע (worker.js).

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- עזרי תמונה ----------

// הקטנה לתמונת אפור על ידי ממוצע של ריבועים בגודל f.
function grayDown(src, w, h, f) {
  const W = Math.floor(w / f), H = Math.floor(h / f), out = new Float32Array(W * H), k = 1 / (f * f);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0;
    for (let j = 0; j < f; j++) {
      let p = ((y * f + j) * w + x * f) * 4;
      for (let i = 0; i < f; i++, p += 4) s += src[p] * .299 + src[p + 1] * .587 + src[p + 2] * .114;
    }
    out[y * W + x] = s * k;
  }
  return { g: out, w: W, h: H };
}

function boxMean(g, w, h, r) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - r), b = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const c = Math.max(0, x - r), d = Math.min(w, x + r + 1);
      out[y * w + x] = (I[b * (w + 1) + d] - I[a * (w + 1) + d] - I[b * (w + 1) + c] + I[a * (w + 1) + c]) / ((b - a) * (d - c));
    }
  }
  return out;
}

// עוצמת "קו" בכל נקודה: כהה יותר משני צדיה, לאורך קטע קצר (עם סבולת לשיפוע קל).
function lineMaps(g, w, h, t = 4, half = 10) {
  const mean = boxMean(g, w, h, 14);
  const vh = new Float32Array(w * h), vv = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x, m = Math.max(40, mean[p]);
    if (y >= t && y < h - t) vh[p] = clamp((Math.min(g[p - t * w], g[p + t * w]) - g[p]) / m, 0, .35);
    if (x >= t && x < w - t) vv[p] = clamp((Math.min(g[p - t], g[p + t]) - g[p]) / m, 0, .35);
  }
  const H = new Float32Array(w * h), V = new Float32Array(w * h);
  const ks = []; for (let k = -half; k <= half; k += 2) ks.push(k);
  for (const s of [-2, -1, 0, 1, 2]) {
    const oh = ks.map(k => Math.round(s * k / half) * w + k), ov = ks.map(k => k * w + Math.round(s * k / half));
    for (let y = half; y < h - half; y++) for (let x = half; x < w - half; x++) {
      const p = y * w + x; let a = 0, b = 0;
      for (let i = 0; i < ks.length; i++) { a += vh[p + oh[i]]; b += vv[p + ov[i]]; }
      a /= ks.length; b /= ks.length;
      if (a > H[p]) H[p] = a;
      if (b > V[p]) V[p] = b;
    }
  }
  return { H, V };
}

// ---------- גאומטריה ----------

function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    const d = A[i][i] || 1e-12;
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / d;
      if (!f) continue;
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
    x[i] = s / (A[i][i] || 1e-12);
  }
  return x;
}

// הומוגרפיה מהמלבן [0,W]x[0,H] אל ארבע הפינות (שמאל-למעלה, ימין-למעלה, ימין-למטה, שמאל-למטה).
function homography(W, H, q) {
  const from = [[0, 0], [W, 0], [W, H], [0, H]], A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], { x: u, y: v } = q[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const m = solve(A, b);
  return (x, y) => {
    const d = m[6] * x + m[7] * y + 1;
    return { x: (m[0] * x + m[1] * y + m[2]) / d, y: (m[3] * x + m[4] * y + m[5]) / d };
  };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const quadSize = q => ({ w: (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, h: (dist(q[0], q[3]) + dist(q[1], q[2])) / 2 });

// ---------- מציאת מסגרת הלוח ----------

function components(mask, w, h) {
  const label = new Int32Array(w * h), stack = new Int32Array(w * h), comps = [];
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || label[s]) continue;
    const id = comps.length + 1; let n = 0, top = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack[top++] = s; label[s] = id;
    while (top) {
      const p = stack[--top], x = p % w, y = (p / w) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X;
        if (mask[q] && !label[q]) { label[q] = id; stack[top++] = q; }
      }
    }
    comps.push({ id, n, x0, x1, y0, y1 });
  }
  return { label, comps };
}

// התאמת ישר a*t+b לנקודות, עם התעלמות מחריגים.
function fitLine(pts) {
  let best = null, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (pts.length < 8) return null;
  for (let i = 0; i < 400; i++) {
    const p = pts[(rnd() * pts.length) | 0], q = pts[(rnd() * pts.length) | 0];
    if (Math.abs(p[0] - q[0]) < pts.length * .2) continue;
    const a = (q[1] - p[1]) / (q[0] - p[0]), b = p[1] - a * p[0];
    if (Math.abs(a) > .6) continue;
    let s = 0;
    for (const r of pts) { const d = Math.abs(r[1] - a * r[0] - b); if (d < 5) s += 1 - d / 5; }
    if (!best || s > best.s) best = { a, b, s };
  }
  if (!best) return null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0, n = 0;
  for (const [x, y] of pts) if (Math.abs(y - best.a * x - best.b) < 5) { sx += x; sy += y; sxx += x * x; sxy += x * y; n++; }
  const d = n * sxx - sx * sx;
  if (n < 5 || !d) return best;
  const a = (n * sxy - sx * sy) / d;
  return { a, b: (sy - a * sx) / n, s: best.s };
}

function quadOf(label, c, w) {
  const L = [], R = [], T = [], B = [];
  for (let y = c.y0; y <= c.y1; y++) {
    let a = -1, b = -1;
    for (let x = c.x0; x <= c.x1; x++) if (label[y * w + x] === c.id) { if (a < 0) a = x; b = x; }
    if (a >= 0) { L.push([y, a]); R.push([y, b]); }
  }
  for (let x = c.x0; x <= c.x1; x++) {
    let a = -1, b = -1;
    for (let y = c.y0; y <= c.y1; y++) if (label[y * w + x] === c.id) { if (a < 0) a = y; b = y; }
    if (a >= 0) { T.push([x, a]); B.push([x, b]); }
  }
  // הרכיב עובה בכמה פיקסלים, אז מזיזים מעט פנימה אל מרכז הקו.
  const inset = 1.5;
  const l = fitLine(L), r = fitLine(R), t = fitLine(T), b = fitLine(B);
  if (!l || !r || !t || !b) return null;
  l.b += inset; r.b -= inset; t.b += inset; b.b -= inset;
  const cross = (v, hh) => { const y = (hh.a * v.b + hh.b) / (1 - hh.a * v.a); return { x: v.a * y + v.b, y }; };
  return [cross(l, t), cross(r, t), cross(r, b), cross(l, b)];
}

// ---------- ספירת שורות ועמודות, ויישור עדין ----------

const STRIPS = 24;

// יישור ראשוני לפי ארבע הפינות, וחישוב מפות הקווים עליו.
function flatten(gray, q, size = 1000) {
  const s = quadSize(q), k = size / Math.max(s.w, s.h), W = Math.round(s.w * k), H = Math.round(s.h * k);
  // שוליים קטנים כדי שגם קווי המסגרת ייכנסו לחישוב.
  const pad = 14, w = W + 2 * pad, h = H + 2 * pad, out = new Float32Array(w * h), map = homography(W, H, q);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = map(x - pad, y - pad), X = clamp(p.x, 0, gray.w - 1.01), Y = clamp(p.y, 0, gray.h - 1.01);
    const i = X | 0, j = Y | 0, fx = X - i, fy = Y - j, o = j * gray.w + i, g = gray.g;
    out[y * w + x] = (g[o] * (1 - fx) + g[o + 1] * fx) * (1 - fy) + (g[o + gray.w] * (1 - fx) + g[o + gray.w + 1] * fx) * fy;
  }
  const m = lineMaps(out, w, h);
  return { mh: m.H, mv: m.V, w, h, W, H, pad, map };
}

// strip[y][s] = עוצמת הקו הממוצעת בשורה y ברצועה s (או בעמודה, כשהופכים).
function strips(F, vertical) {
  const M = vertical ? F.mv : F.mh, len = vertical ? F.W : F.H, across = vertical ? F.H : F.W, n = len + 2 * F.pad;
  const out = new Float32Array(n * STRIPS);
  for (let i = 0; i < n; i++) for (let s = 0; s < STRIPS; s++) {
    const a = F.pad + Math.round(across * s / STRIPS), b = F.pad + Math.round(across * (s + 1) / STRIPS);
    let sum = 0;
    for (let j = a; j < b; j++) sum += vertical ? M[j * F.w + i] : M[i * F.w + j];
    out[i * STRIPS + s] = sum / (b - a);
  }
  // נרמול: 1 הוא קו ברור בתמונה הזאת.
  const v = Array.from(out).sort((x, y) => x - y), ref = Math.max(.02, v[Math.floor(v.length * .95)]);
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / ref);
  return { m: out, len, n, pad: F.pad };
}

function countScores(S, lo = 4, hi = 40) {
  const res = [];
  for (let n = lo; n <= hi; n++) {
    const cell = S.len / n, tol = Math.max(2, Math.round(cell * .14));
    if (cell < 14) break;
    const at = pos => {
      let sum = 0;
      const y0 = Math.round(S.pad + pos);
      for (let s = 0; s < STRIPS; s++) {
        let m = 0;
        for (let d = -tol; d <= tol; d++) { const y = y0 + d; if (y >= 0 && y < S.n) m = Math.max(m, S.m[y * STRIPS + s]); }
        sum += m;
      }
      return sum / STRIPS;
    };
    let on = 0, off = 0, low = 1;
    for (let k = 1; k < n; k++) { const v = at(k * cell); on += v; low = Math.min(low, v); }
    for (let k = 0; k < n; k++) off += at((k + .5) * cell);
    res.push({ n, score: on / (n - 1) - off / n + low * .15 });
  }
  return res;
}

const terms = (u, v, deg) => {
  const t = [];
  for (let i = 0; i <= deg; i++) for (let j = 0; i + j <= deg; j++) t.push(u ** i * v ** j);
  return t;
};

// מוצא היכן בדיוק עובר כל קו בפועל, גם כשהדף מתעקל קצת.
function mesh(F, rows, cols) {
  const cw = F.W / cols, ch = F.H / rows;
  const axis = vertical => {
    const M = vertical ? F.mv : F.mh, lines = vertical ? cols : rows, segs = vertical ? rows : cols;
    const cell = vertical ? cw : ch, seg = vertical ? ch : cw;
    const prof = (k, j, d) => { // עוצמת הקו k בקטע j, בהיסט d
      const c = Math.round(F.pad + k * cell + d);
      if (c < 0 || c >= (vertical ? F.w : F.h)) return 0;
      const a = Math.round(F.pad + (j + .12) * seg), b = Math.round(F.pad + (j + .88) * seg);
      let s = 0;
      for (let i = a; i < b; i += 2) s += vertical ? M[i * F.w + c] : M[c * F.w + i];
      return s / ((b - a) / 2);
    };
    let coef = null, deg = 0;
    const field = (k, j) => coef ? terms(k / lines - .5, (j + .5) / segs - .5, deg).reduce((s, t, i) => s + t * coef[i], 0) : 0;
    const search = (k, j, win) => {
      const c = field(k, j); let best = 0, at = c;
      for (let d = -win; d <= win; d += 1) {
        const v = prof(k, j, c + d) * (1 - .35 * Math.abs(d) / win);
        if (v > best) { best = v; at = c + d; }
      }
      return { v: best, d: at };
    };
    for (const [D, W] of [[1, .3], [2, .24], [3, .18], [4, .13]]) {
      const pts = [];
      for (let k = 0; k <= lines; k++) for (let j = 0; j < segs; j++) {
        const r = search(k, j, Math.max(3, cell * W));
        if (r.v > .015) pts.push({ k, j, ...r });
      }
      if (pts.length < 20) break;
      let c = coef && terms(0, 0, D).length === coef.length ? coef : null;
      for (let it = 0; it < 4; it++) {
        const n = terms(0, 0, D).length, A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
        for (const p of pts) {
          const t = terms(p.k / lines - .5, (p.j + .5) / segs - .5, D);
          let w = p.v;
          if (c) { const e = (p.d - t.reduce((s, x, i) => s + x * c[i], 0)) / (cell * .08 + 1); w /= 1 + e * e; }
          for (let i = 0; i < n; i++) { b[i] += w * t[i] * p.d; for (let j = 0; j < n; j++) A[i][j] += w * t[i] * t[j]; }
        }
        for (let i = 0; i < n; i++) A[i][i] += 1e-3;
        c = solve(A, b);
      }
      coef = c; deg = D;
    }
    // תיקון מקומי קטן סביב המשטח החלק
    let on = 0, off = 0;
    const local = [];
    for (let k = 0; k <= lines; k++) for (let j = 0; j < segs; j++) {
      const r = search(k, j, Math.max(2, cell * .06)); local.push(r);
      if (k > 0 && k < lines) on += r.v;
      if (k < lines) { const c = field(k, j); let m = 0; for (let d = -2; d <= 2; d++) m = Math.max(m, prof(k, j, c + cell / 2 + d)); off += m; }
    }
    const node = (k, j) => { // j הוא צומת: ממוצע שני הקטעים שלידו
      let s = 0, w = .02, base = 0, n = 0;
      for (const jj of [j - 1, j]) if (jj >= 0 && jj < segs) { const r = local[k * segs + jj], f = field(k, jj); base += f; n++; s += r.v * (r.d - f); w += r.v; }
      return base / n + s / w;
    };
    // כמה ברורים הקווים הפנימיים בכל שורה (או עמודה), לעומת מה שיש באמצע המשבצות
    const rowStrength = Array.from({ length: segs }, (_, j) => {
      let s = 0;
      for (let k = 1; k < lines; k++) {
        const c = field(k, j); let mid = 0;
        for (const q of [.3, .4, .5, .6, .7]) mid += Math.max(prof(k, j, c + cell * q), prof(k, j, c + cell * q + 2)) / 5;
        s += clamp(local[k * segs + j].v - mid * 1.3, 0, .12);
      }
      return s / (lines - 1);
    });
    return { node, rowStrength, local, segs, on: on / ((lines - 1) * segs), off: off / (lines * segs) };
  };
  const hor = axis(false), ver = axis(true), nodes = [];
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) nodes.push(F.map(c * cw + ver.node(c, r), r * ch + hor.node(r, c)));
  const quality = Math.min(hor.on / (hor.on + hor.off + .01), ver.on / (ver.on + ver.off + .01)) * Math.min(1, Math.min(hor.on, ver.on) / .06);
  // משבצת שחסרים לה שני קווי גבול או יותר נמצאת כנראה בתוך ציור או צילום
  const all = [...hor.local, ...ver.local].map(x => x.v).sort((a, b) => a - b), weak = all[all.length >> 1] * .3;
  const open = Array.from({ length: rows * cols }, (_, i) => {
    const r = (i / cols) | 0, c = i % cols;
    return (r > 0 && hor.local[r * cols + c].v < weak) + (r < rows - 1 && hor.local[(r + 1) * cols + c].v < weak)
      + (c > 0 && ver.local[c * rows + r].v < weak) + (c < cols - 1 && ver.local[(c + 1) * rows + r].v < weak) >= 2;
  });
  return { nodes, open, quality, byRow: ver.rowStrength, byCol: hor.rowStrength };
}

// טקסט או כותרת שצמודים ללוח נראים לפעמים כמו עוד שורה. בשורה אמיתית יש קווים בין המשבצות, ובטקסט אין.
function trim(m, rows, cols) {
  const edge = a => {
    const mid = [...a].sort((x, y) => x - y)[a.length >> 1]; let lo = 0, hi = a.length;
    while (lo < a.length / 3 && a[lo] < mid * .4) lo++;
    while (hi > a.length * 2 / 3 && a[hi - 1] < mid * .4) hi--;
    return [lo, hi];
  };
  const [r0, r1] = edge(m.byRow), [c0, c1] = edge(m.byCol), at = (r, c) => m.nodes[r * (cols + 1) + c];
  const nodes = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) nodes.push(at(r, c));
  return { rows: r1 - r0, cols: c1 - c0, nodes };
}

// לפעמים העמודה שליד קפל הספר (או שורה בקצה) נשארת בלי קו סוגר, ולכן לא נכנסת למסגרת.
// אם רוב קווי הלוח ממשיכים מעבר לקצה, מוסיפים עוד שורה או עמודה.
function extend(maps, gray, nodes, rows, cols) {
  let g = Array.from({ length: rows + 1 }, (_, r) => nodes.slice(r * (cols + 1), (r + 1) * (cols + 1)));
  const flip = { right: x => x, left: x => x.map(r => [...r].reverse()), bottom: x => x[0].map((_, c) => x.map(r => r[c])), top: x => x[0].map((_, c) => x.map(r => r[c]).reverse()) };
  const back = { ...flip, bottom: flip.bottom, top: x => { const n = x[0].length; return Array.from({ length: n }, (_, r) => x.map(line => line[n - 1 - r])); } };
  for (const side of ["right", "left", "bottom", "top"]) for (let round = 0; round < 3; round++) {
    const a = flip[side](g), M = side === "right" || side === "left" ? maps.H : maps.V, wide = M === maps.H, n = a[0].length;
    // עוצמת הקו לאורך הקטע p->q. shift מזיז חצי משבצת הצידה, כדי להשוות לרקע.
    const along = (p, q, shift) => {
      let s = 0;
      for (let i = 0; i < 8; i++) {
        const t = .14 + i * .06, x = Math.round(p.x + (q.x - p.x) * t + (wide ? 0 : shift)), y = Math.round(p.y + (q.y - p.y) * t + (wide ? shift : 0)), w = 2 + Math.round(t * 5);
        let m = 0;
        for (let d = -w; d <= w; d++) { const X = wide ? x : x + d, Y = wide ? y + d : y; if (X >= 0 && Y >= 0 && X < gray.w && Y < gray.h) m = Math.max(m, M[Y * gray.w + X]); }
        s += m / 8;
      }
      return s;
    };
    const next = a.map(l => { const [o, p, q] = l.slice(n - 3), k = clamp(dist(p, q) / dist(o, p), .92, 1.08); return { x: q.x + (q.x - p.x) * k, y: q.y + (q.y - p.y) * k }; });
    const half = dist(a[0][n - 1], a[1][n - 1]) / 2;
    const inside = a.map(l => along(l[n - 2], l[n - 1], 0)).sort((x, y) => x - y)[a.length >> 1];
    const hits = a.filter((l, i) => { const s = i < a.length - 1 ? 1 : -1; return along(l[n - 1], next[i], 0) - along(l[n - 1], next[i], half * s) > inside * .2; }).length;
    if (hits < a.length * .6) break;
    g = back[side](a.map((l, i) => [...l, next[i]]));
  }
  const R = g.length - 1, C = g[0].length - 1;
  return { rows: R, cols: C, quad: [g[0][0], g[0][C], g[R][C], g[R][0]] };
}

function countGrid(F) {
  const R = countScores(strips(F, false)), C = countScores(strips(F, true)), all = [];
  for (const r of R) for (const c of C)
    all.push({ rows: r.n, cols: c.n, score: r.score + c.score - .9 * Math.abs(Math.log((F.H / r.n) / (F.W / c.n))) });
  return all.sort((a, b) => b.score - a.score);
}

// ---------- הפונקציות שהאפליקציה קוראת להן ----------

const load = (src, w, h) => { const f = Math.max(1, Math.round(Math.max(w, h) / 1150)); return { f, ...grayDown(src, w, h, f) }; };
const scaleQ = (q, k) => q.map(p => ({ x: p.x * k, y: p.y * k }));

// מחזיר { quad, rows, cols, confidence }. הפינות בפיקסלים של התמונה המקורית.
export function detect(src, w, h) {
  const gray = load(src, w, h), { H, V } = lineMaps(gray.g, gray.w, gray.h);
  let best = null;
  for (const th of [.075, .04]) {
    const mask = new Uint8Array(gray.w * gray.h);
    for (let y = 1; y < gray.h - 1; y++) for (let x = 1; x < gray.w - 1; x++) {
      const p = y * gray.w + x;
      if (H[p] > th || V[p] > th) { mask[p] = mask[p - 1] = mask[p + 1] = mask[p - gray.w] = mask[p + gray.w] = 1; }
    }
    const { label, comps } = components(mask, gray.w, gray.h);
    const big = comps.filter(c => (c.x1 - c.x0) > gray.w * .25 && (c.y1 - c.y0) > gray.h * .15).sort((a, b) => b.n - a.n).slice(0, 3);
    for (const c of big) {
      const q = quadOf(label, c, gray.w);
      if (!q) continue;
      const s = quadSize(q);
      if (s.w < gray.w * .2 || s.h < gray.h * .12 || q.some(p => p.x < -gray.w * .1 || p.y < -gray.h * .1 || p.x > gray.w * 1.1 || p.y > gray.h * 1.1)) continue;
      const F = flatten(gray, q), tops = countGrid(F).slice(0, 4);
      for (const t of tops) {
        const m = mesh(F, t.rows, t.cols), total = t.score / 2 + m.quality;
        if (!best || total > best.total) best = { quad: q, rows: t.rows, cols: t.cols, m, confidence: clamp(t.score / 2 * .5 + m.quality * .6, 0, 1), total };
      }
    }
    if (best && best.confidence > .6) break;
  }
  if (best) {
    let t = trim(best.m, best.rows, best.cols);
    if (t.rows < 4 || t.cols < 4) t = { rows: best.rows, cols: best.cols, nodes: best.m.nodes };
    const e = extend({ H, V }, gray, t.nodes, t.rows, t.cols);
    return { quad: scaleQ(e.quad, gray.f), rows: e.rows, cols: e.cols, confidence: best.confidence };
  }
  const m = .08;
  return { quad: [{ x: w * m, y: h * m }, { x: w * (1 - m), y: h * m }, { x: w * (1 - m), y: h * (1 - m) }, { x: w * m, y: h * (1 - m) }], rows: 13, cols: 13, confidence: 0 };
}

// ספירה מחדש אחרי שהמשתמש הזיז פינות.
export function count(src, w, h, quad) {
  const gray = load(src, w, h), F = flatten(gray, scaleQ(quad, 1 / gray.f)), t = countGrid(F)[0];
  return { rows: t.rows, cols: t.cols };
}

// מיישר את התמונה כך שכל משבצת בדיוק במקומה. מחזיר { data, width, height, cells }.
export function rectify(src, w, h, quad, rows, cols, maxSide = 2000) {
  const gray = load(src, w, h), F = flatten(gray, scaleQ(quad, 1 / gray.f));
  const m = mesh(F, rows, cols), nodes = m.nodes.map(p => ({ x: p.x * gray.f + (gray.f - 1) / 2, y: p.y * gray.f + (gray.f - 1) / 2 }));
  const s = quadSize(quad);
  let cw = s.w / cols, ch = s.h / rows;
  const k = Math.min(1.15, 120 / Math.max(cw, ch), maxSide / Math.max(cw * cols, ch * rows));
  cw = Math.max(20, Math.round(cw * k)); ch = Math.max(20, Math.round(ch * k));
  const W = cw * cols, H = ch * rows, out = new Uint8ClampedArray(W * H * 4);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = nodes[r * (cols + 1) + c], b = nodes[r * (cols + 1) + c + 1], d = nodes[(r + 1) * (cols + 1) + c], e = nodes[(r + 1) * (cols + 1) + c + 1];
    for (let j = 0; j < ch; j++) {
      const v = (j + .5) / ch, lx = a.x + (d.x - a.x) * v, ly = a.y + (d.y - a.y) * v, rx = b.x + (e.x - b.x) * v, ry = b.y + (e.y - b.y) * v;
      let o = ((r * ch + j) * W + c * cw) * 4;
      for (let i = 0; i < cw; i++, o += 4) {
        const u = (i + .5) / cw, X = clamp(lx + (rx - lx) * u, 0, w - 1.01), Y = clamp(ly + (ry - ly) * u, 0, h - 1.01);
        const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, p = (yi * w + xi) * 4, q = p + w * 4;
        for (let z = 0; z < 3; z++)
          out[o + z] = (src[p + z] * (1 - fx) + src[p + 4 + z] * fx) * (1 - fy) + (src[q + z] * (1 - fx) + src[q + 4 + z] * fx) * fy;
        out[o + 3] = 255;
      }
    }
  }
  brighten(out, W, H, cw, ch);
  const cells = classify(out, W, H, rows, cols).replace(/\./g, (_, i) => m.open[i] ? "x" : ".");
  return { data: out, width: W, height: H, cells };
}

// מיישר תאורה: צללים וגוון צהבהב נעלמים והנייר נראה לבן, בלי לפגוע בצבעים שבדף.
function brighten(d, W, H, cw, ch) {
  const gx = Math.max(2, Math.round(W / (cw * 1.5))), gy = Math.max(2, Math.round(H / (ch * 1.5)));
  for (let z = 0; z < 3; z++) {
    let bg = new Float32Array(gx * gy);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const hist = new Uint32Array(256); let n = 0;
      const cx = (i + .5) * W / gx, cy = (j + .5) * H / gy, rx = cw * 2.2, ry = ch * 2.2;
      for (let y = Math.max(0, cy - ry) | 0; y < Math.min(H, cy + ry); y += 4) for (let x = Math.max(0, cx - rx) | 0; x < Math.min(W, cx + rx); x += 4) { hist[d[(y * W + x) * 4 + z]]++; n++; }
      let acc = 0, v = 255;
      for (; v > 0; v--) { acc += hist[v]; if (acc > n * .12) break; }
      bg[j * gx + i] = v;
    }
    const top = Array.from(bg).sort((a, b) => a - b)[Math.floor(bg.length * .8)];
    for (let i = 0; i < bg.length; i++) bg[i] = Math.max(bg[i], top * .5, 60);
    for (let it = 0; it < 2; it++) { // החלקה
      const o = new Float32Array(bg.length);
      for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
        let s = 0, n = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = i + a, Y = j + b; if (X >= 0 && Y >= 0 && X < gx && Y < gy) { s += bg[Y * gx + X]; n++; } }
        o[j * gx + i] = s / n;
      }
      bg = o;
    }
    for (let y = 0; y < H; y++) {
      const fy = clamp((y + .5) * gy / H - .5, 0, gy - 1.001), j = fy | 0, v = fy - j;
      for (let x = 0; x < W; x++) {
        const fx = clamp((x + .5) * gx / W - .5, 0, gx - 1.001), i = fx | 0, u = fx - i, o = j * gx + i;
        const b = (bg[o] * (1 - u) + bg[o + 1] * u) * (1 - v) + (bg[o + gx] * (1 - u) + bg[o + gx + 1] * u) * v, p = (y * W + x) * 4 + z;
        d[p] = d[p] * 248 / b;
      }
    }
  }
}

// מקסימום (או מינימום) בחלון נע באורך 2r+1, לאורך שורות (step=1) או עמודות (step=W)
function slide(src, W, H, r, vertical, sign) {
  const n = vertical ? H : W, lines = vertical ? W : H, step = vertical ? W : 1, jump = vertical ? 1 : W, k = 2 * r + 1;
  const m = n + 2 * r, a = new Float32Array(m), f = new Float32Array(m), g = new Float32Array(m), out = new Float32Array(src.length);
  for (let l = 0; l < lines; l++) {
    const o = l * jump;
    for (let i = 0; i < m; i++) a[i] = sign * src[o + clamp(i - r, 0, n - 1) * step];
    for (let i = 0; i < m; i++) f[i] = i % k && a[i] < f[i - 1] ? f[i - 1] : a[i];
    for (let i = m - 1; i >= 0; i--) g[i] = (i + 1) % k && i < m - 1 && a[i] < g[i + 1] ? g[i + 1] : a[i];
    for (let i = 0; i < n; i++) out[o + i * step] = sign * Math.max(g[i], f[i + k - 1]);
  }
  return out;
}

// כמה דיו יש בכל נקודה. נספרים רק סימנים קטנים, כלומר אותיות וחצים. קווי הלוח, צל של קפל בספר,
// קצה הדף ומעבר בין צבעי רקע ארוכים יותר לפחות בכיוון אחד, ולכן לא נחשבים.
function inkMap(d, W, H, cw, ch) {
  const raw = new Float32Array(W * H);
  for (let i = 0; i < raw.length; i++) raw[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
  const g = boxMean(raw, W, H, 1), r = Math.round(Math.min(cw, ch) * .19);
  const h = slide(slide(g, W, H, r, false, 1), W, H, r, false, -1), v = slide(slide(g, W, H, r, true, 1), W, H, r, true, -1);
  const ink = new Float32Array(W * H);
  for (let i = 0; i < ink.length; i++) ink[i] = Math.max(0, Math.min(h[i], v[i]) - g[i]);
  return { ink, g };
}

const inkLimit = part => Math.max(24, Float32Array.from(part).sort()[(part.length * .995) | 0] * .38);

// מדדים לכל משבצת: כמה טקסט יש בה, והאם היא מלאה בצבע כהה.
export function features(d, W, H, rows, cols) {
  const cw = W / cols, ch = H / rows, out = [], { ink: map, g } = inkMap(d, W, H, cw, ch);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x0 = Math.round((c + .13) * cw), x1 = Math.round((c + .87) * cw), y0 = Math.round((r + .13) * ch), y1 = Math.round((r + .87) * ch);
    const w = x1 - x0, h = y1 - y0, part = new Float32Array(w * h), light = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * W + x + x0; part[y * w + x] = map[p]; light[y * w + x] = g[p]; }
    const th = inkLimit(part), paper = light.sort()[(light.length * .7) | 0];
    const B = 6, blocks = new Float32Array(B * B); let ink = 0, trans = 0, mid = 0;
    for (let y = 0; y < h; y++) {
      let prev = 0;
      for (let x = 0; x < w; x++) {
        const on = part[y * w + x] > th ? 1 : 0;
        if (on) { ink++; if (x > w * .3 && x < w * .62 && y > h * .36 && y < h * .74) mid++; blocks[((y * B / h) | 0) * B + ((x * B / w) | 0)]++; }
        if (on !== prev) trans++;
        prev = on;
      }
    }
    const per = w * h / (B * B);
    out.push({ mid: mid / (w * h * .32 * .38), ink: ink / (w * h), trans: trans / h, spread: blocks.reduce((n, b) => n + (b > per * .06 ? 1 : 0), 0) / (B * B), paper });
  }
  return out;
}

// '.' למילוי, '#' הגדרה, 'x' משבצת כהה וחסומה
export function classify(d, W, H, rows, cols) {
  return features(d, W, H, rows, cols).map(f => {
    if (f.paper < 95 && f.trans < 2.5) return "x";
    const score = f.trans / 5 + f.spread / .5 + f.ink / .12; // טקסט: הרבה מעברים, פזור על כל המשבצת
    return score > .95 || f.mid > .06 ? "#" : "."; // הגדרה קצרה יושבת במרכז, וחץ תמיד בצד
  }).join("");
}

// קורא את החצים שמצוירים במשבצת הראשונה של כל מילה, כולל חצים שבורים.
// מחזיר { "h_שורה_עמודה": "שורה_עמודה של ההגדרה" }, באותו מבנה של links ב-words.js.
export function arrows(d, W, H, rows, cols, cells) {
  const cw = W / cols, ch = H / rows, links = {}, { ink } = inkMap(d, W, H, cw, ch);
  const clue = (r, c) => r >= 0 && c >= 0 && r < rows && c < cols && cells[r * cols + c] === "#";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (cells[r * cols + c] !== ".") continue;
    const x0 = Math.round((c + .045) * cw), y0 = Math.round((r + .045) * ch), w = Math.round(cw * .91), h = Math.round(ch * .91);
    const part = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) part[y * w + x] = ink[(y + y0) * W + x + x0];
    const th = inkLimit(part), { label, comps } = components(Uint8Array.from(part, v => v > th ? 1 : 0), w, h);
    for (const k of comps) {
      const bw = (k.x1 - k.x0 + 1) / w, bh = (k.y1 - k.y0 + 1) / h;
      if (Math.max(bw, bh) < .13 || Math.max(bw, bh) > .6 || k.n < w * h * .003) continue;
      const mean = (inside, val) => { let t = 0, n = 0; for (let y = k.y0; y <= k.y1; y++) for (let x = k.x0; x <= k.x1; x++) if (label[y * w + x] === k.id && inside(x, y)) { t += val(x, y); n++; } return t / n; };
      const near = .05, e = 3, X = x => x / w, Y = y => y / h;
      const say = (dir, rr, cc) => { if (clue(rr, cc)) links[`${dir}_${r}_${c}`] ??= `${rr}_${cc}`; };
      // הזנב נוגע בצד שממנו החץ בא. אם הראש רחוק מקו הזנב, החץ שבור.
      if (X(w - 1 - k.x1) < near) {
        const t = Y(mean(x => x > k.x1 - e, (_, y) => y)), down = Y(k.y1) - t, up = t - Y(k.y0);
        if (t > .12 && t < .88) say(down > .14 && down > up * 2.2 ? "v" : "h", r, c + 1);
      } else if (X(k.x0) < near) {
        const t = Y(mean(x => x < k.x0 + e, (_, y) => y)), down = Y(k.y1) - t, up = t - Y(k.y0);
        if (down > .14 && down > up * 2.2) say("v", r, c - 1);
      }
      if (Y(k.y0) < near) {
        const t = X(mean((_, y) => y < k.y0 + e, x => x)), left = t - X(k.x0), right = X(k.x1) - t;
        if (t > .12 && t < .92) say(left > .14 && left > right * 2.2 ? "h" : "v", r - 1, c);
      } else if (Y(h - 1 - k.y1) < near) {
        const t = X(mean((_, y) => y > k.y1 - e, x => x)), left = t - X(k.x0), right = X(k.x1) - t;
        if (left > .14 && left > right * 2.2) say("h", r + 1, c);
      }
    }
  }
  return links;
}
