// ספריית התשחצים המוכנים: הגדרות ופתרונות מתוך puzzles.json, וציור של הלוח כתמונה.
// מכאן והלאה תשחץ מהספרייה מתנהג כמו תשחץ שצולם, ובנוסף אפשר לבדוק אותו.
let all = null;
export const library = () => all ??= fetch("puzzles.json").then(r => { if (!r.ok) throw new Error("library"); return r.json(); }).catch(e => { all = null; throw e; });

export const level = p => p.rows < 10 ? "קטן" : p.rows < 12 ? "בינוני" : "גדול";
export const nameOf = p => `תשחץ ${p.id.slice(1)} מהספרייה`;

const FONT = '-apple-system, "Segoe UI", "Noto Sans Hebrew", Arial, sans-serif';

// שובר את ההגדרה לשורות בגודל הגדול ביותר שנכנס למלבן
function write(x, text, cx, cy, w, h) {
  const words = text.split(" ");
  for (let size = 34; size >= 12; size--) {
    x.font = `600 ${size}px ${FONT}`;
    const lines = [];
    for (const word of words) { const last = lines.at(-1); if (last && x.measureText(last + " " + word).width <= w) lines[lines.length - 1] += " " + word; else lines.push(word); }
    const lh = size * 1.12;
    if (size > 12 && (lines.length * lh > h || lines.some(l => x.measureText(l).width > w))) continue;
    lines.forEach((l, i) => x.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lh));
    return;
  }
}

export function drawPuzzle(p, S = 132) {
  const c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = p.cols * S; c.height = p.rows * S;
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.textAlign = "center"; x.textBaseline = "middle"; x.direction = "rtl";
  for (let r = 0; r < p.rows; r++) for (let k = 0; k < p.cols; k++) {
    if (p.cells[r * p.cols + k] === ".") continue;
    const q = p.clues[`${r}_${k}`], X = k * S, Y = r * S;
    x.fillStyle = q ? "#fff3b8" : "#c9cfdb"; x.fillRect(X, Y, S, S);
    if (!q) continue;
    x.fillStyle = "#14171f";
    if (q.h && q.v) {
      write(x, q.h, X + S / 2, Y + S * .25, S - 12, S / 2 - 8); write(x, q.v, X + S / 2, Y + S * .75, S - 12, S / 2 - 8);
      x.fillRect(X, Y + S / 2 - 1, S, 2);
    } else write(x, q.h || q.v, X + S / 2, Y + S / 2, S - 12, S - 12);
  }
  x.fillStyle = "#14171f";
  for (let r = 0; r <= p.rows; r++) x.fillRect(0, Math.min(r * S - 1.5, c.height - 3), c.width, 3);
  for (let k = 0; k <= p.cols; k++) x.fillRect(Math.min(k * S - 1.5, c.width - 3), 0, 3, c.height);
  const tri = (...v) => { x.beginPath(); x.moveTo(v[0], v[1]); x.lineTo(v[2], v[3]); x.lineTo(v[4], v[5]); x.fill(); };
  for (const [key, q] of Object.entries(p.clues)) { // חץ קטן בתחילת כל מילה
    const [r, k] = key.split("_").map(Number), X = k * S, Y = r * S, a = S * .09, y = Y + S * (q.v ? .25 : .5);
    if (q.h) tri(X, y - a, X, y + a, X - a * 1.3, y);
    if (q.v) tri(X + S / 2 - a, Y + S, X + S / 2 + a, Y + S, X + S / 2, Y + S + a * 1.3);
  }
  return c;
}

// true אם המילה מלאה ונכונה, false אם מלאה עם טעות, null אם עוד לא מלאה
export function verdict(run, letters, solution, cols) {
  let ok = true;
  for (const k of run.cells) {
    if (!letters[k]) return null;
    const [r, c] = k.split("_").map(Number);
    if (letters[k].l !== solution[r * cols + c]) ok = false;
  }
  return ok;
}
