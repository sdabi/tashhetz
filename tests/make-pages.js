const { chromium } = require('playwright'); const fs = require('fs');
const words = 'עיר בצפון|כלי נגינה|נהר באירופה|שם של אישה|מטבע יפני|חיית טרף גדולה|ההיפך מיום|פרי הדר|אחד החושים|בירת צרפת|סוג של ריקוד|מילת שאלה|מאכל איטלקי|חלק בפנים|צבע הים|ספר תנ"ך|זמר ישראלי ידוע|כינוי גוף|אבן חן ירוקה|עץ מחטני|יחידת אורך|מקום לינה למטיילים|לא ישן|קול של כבשה|ראש השנה|בן זוג|מדינה באסיה|תבלין חריף|חג האביב|מזל אוויר'.split('|');
let seed = 1; const R = () => (seed = (seed * 48271) % 2147483647) / 2147483647, pick = a => a[(R() * a.length) | 0];
function grid(rows, cols, pic) {
  const g = Array.from({ length: rows }, () => Array(cols).fill('.'));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const top = r === 0 && (cols - 1 - c) % 2 === 0, right = c === cols - 1 && r % 2 === 0;
    const free = (r < 1 || g[r - 1][c] === '.') && (c < 1 || g[r][c - 1] === '.');
    if (top || right || (r > 1 && c < cols - 2 && free && R() < .2)) g[r][c] = '#';
  }
  if (pic) for (let r = pic[0]; r < pic[2]; r++) for (let c = pic[1]; c < pic[3]; c++) g[r][c] = 'P';
  return g;
}
const specs = [
  { n: 'a', rows: 13, cols: 13, cell: 74, line: 2, lc: '#111', bg: '#e3e3e3' },
  { n: 'b', rows: 17, cols: 14, cell: 66, line: 1.5, lc: '#555', bg: '#fff', pic: [6, 5, 11, 9] },
  { n: 'c', rows: 11, cols: 11, cell: 90, line: 2, lc: '#222', bg: '#cfe8f7', split: 1 },
  { n: 'd', rows: 21, cols: 15, cell: 54, line: 1.5, lc: '#333', bg: '#fff2a8', split: 1 },
  { n: 'e', rows: 10, cols: 16, cell: 70, line: 1, lc: '#777', bg: '#fff' },
  { n: 'f', rows: 15, cols: 15, cell: 64, line: 2.5, lc: '#0a4c86', bg: '#d9ecd0', pic: [0, 0, 5, 5], split: 1 },
];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1300, height: 1500 }, deviceScaleFactor: 2 });
  for (const s of specs) {
    seed = s.n.charCodeAt(0) * 977; const g = grid(s.rows, s.cols, s.pic);
    let h = '';
    g.forEach((row, r) => row.forEach((v, c) => {
      const st = `left:${c * s.cell}px;top:${r * s.cell}px;width:${s.cell}px;height:${s.cell}px;`;
      if (v === 'P') return;
      const fs = s.cell * .185;
      if (v === '#') {
        const two = s.split && R() < .35;
        h += `<div class=q style="${st}background:${s.bg};font-size:${two ? fs * .85 : fs}px">` + (two ? `<i>${pick(words)}</i><hr><i>${pick(words)}</i>` : `<i>${pick(words)} ${R() < .5 ? pick(words) : ''}</i>`) + '</div>';
      } else {
        const up = r && g[r - 1][c] === '#', rt = c < s.cols - 1 && g[r][c + 1] === '#';
        h += `<div class=e style="${st}">` + (up ? '<u style="left:50%;top:0;border-top:7px solid #111;border-left:5px solid transparent;border-right:5px solid transparent;margin-left:-5px"></u>' : '') + (rt ? '<u style="right:0;top:40%;border-right:7px solid #111;border-top:5px solid transparent;border-bottom:5px solid transparent"></u>' : '') + (R() < .06 ? `<small>${(R() * 9 | 0) + 1}</small>` : '') + '</div>';
      }
    }));
    if (s.pic) { const [a, e, d, f] = s.pic; h += `<div style="position:absolute;left:${e * s.cell}px;top:${a * s.cell}px;width:${(f - e) * s.cell}px;height:${(d - a) * s.cell}px;border:${s.line / 2}px solid ${s.lc};background:radial-gradient(circle at 40% 35%,#e8c39a 0 22%,#7a5238 23% 30%,#4d86a8 31% 60%,#2c4a3a)"></div>`; }
    const W = s.cols * s.cell, H = s.rows * s.cell;
    const para = Array.from({ length: 60 }, () => pick(words)).join(' ');
    await p.setContent(`<html dir=rtl><style>body{margin:0;background:#f3f1ea;width:1300px;height:1500px;position:relative;font-family:"FreeSans"}
      .g{position:absolute;left:${(1300 - W) / 2}px;top:190px;width:${W}px;height:${H}px;direction:ltr;outline:${s.line * 1.2}px solid ${s.lc}}
      .g div{position:absolute;box-sizing:border-box}.q,.e{border:${s.line / 2}px solid ${s.lc}}.q{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;direction:rtl;line-height:1.05;overflow:hidden;font-weight:600}
      i{font-style:normal}hr{width:100%;border:0;border-top:1px solid ${s.lc};margin:2px 0}u{position:absolute}small{position:absolute;left:3px;bottom:1px;font-size:11px}
      h1{position:absolute;right:60px;top:20px;margin:0;font-size:60px}p{position:absolute;right:60px;top:100px;width:1180px;font-size:16px;margin:0;height:70px;overflow:hidden}.b{top:${Math.min(1420, 210 + H)}px;height:200px}</style>
      <h1>תשחץ סוף שבוע</h1><p>${para}</p><p class=b>${para}</p><div class=g>${h}</div></html>`);
    await p.screenshot({ path: `syn/${s.n}.png` });
    fs.writeFileSync(`syn/${s.n}.json`, JSON.stringify({ rows: s.rows, cols: s.cols, cells: g.map(r => r.join('')).join(''), box: [(1300 - W) / 2, 190, W, H].map(v => v * 2) }));
  }
  await b.close();
})();
