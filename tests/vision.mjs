import fs from 'fs'; import { execFileSync } from 'child_process';
import * as V from '../vision.js';
const f = process.argv[2], n = f[0], t = JSON.parse(fs.readFileSync(`syn/${n}.json`));
const raw = execFileSync('python3', ['-c', `import sys\nfrom PIL import Image\nim=Image.open('syn/${f}.jpg').convert('RGBA');sys.stdout.buffer.write(im.width.to_bytes(4,'little')+im.height.to_bytes(4,'little')+im.tobytes())`], { maxBuffer: 1e9 });
const w = raw.readUInt32LE(0), h = raw.readUInt32LE(4), d = new Uint8ClampedArray(raw.buffer, raw.byteOffset + 8, w * h * 4);
const t0 = Date.now(), g = V.detect(d, w, h), t1 = Date.now();
let msg = `${f}: truth ${t.rows}x${t.cols} got ${g.rows}x${g.cols} conf ${g.confidence.toFixed(2)} ${t1 - t0}ms`;
const o = V.rectify(d, w, h, g.quad, g.rows, g.cols);
if (g.rows === t.rows && g.cols === t.cols) {
  let pic = 0, bad = 0, fill = 0; const errs = [];
  [...t.cells].forEach((c, i) => { if (c === 'P') { if (o.cells[i] === '.') pic++; return; } fill++; if ((c === '.') !== (o.cells[i] === '.')) { bad++; errs.push(`${(i / t.cols) | 0},${i % t.cols}:${c}`); } });
  const F=V.features(o.data,o.width,o.height,g.rows,g.cols).map(f=>f.trans/5+f.spread/.5+f.ink/.12), a=F.filter((_,i)=>t.cells[i]==='#').sort((x,y)=>x-y), b=F.filter((_,i)=>t.cells[i]==='.').sort((x,y)=>y-x);
  msg += ` clue-min ${a.slice(0,4).map(v=>v.toFixed(2))} fill-max ${b.slice(0,4).map(v=>v.toFixed(2))}`;
  msg += ` picture-as-fill ${pic} | cells wrong ${bad}/${fill} ${errs.slice(0, 6).join(' ')}`;
}
console.log(msg + ` arrows ${Object.keys(V.arrows(o.data, o.width, o.height, g.rows, g.cols, o.cells)).length} rectify ${Date.now() - t1}ms ${o.width}x${o.height}`);
fs.writeFileSync(`syn/${f}.rgba`, o.data); 
execFileSync('python3', ['-c', `from PIL import Image\nImage.frombytes('RGBA',(${o.width},${o.height}),open('syn/${f}.rgba','rb').read()).convert('RGB').save('syn/${f}-out.jpg',quality=80)`]); fs.unlinkSync(`syn/${f}.rgba`);
