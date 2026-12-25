"""בונה את puzzles.json: תשחצים מקוריים מתוך clues.txt. הרצה: python3 tools/make-library.py"""
import json, os, random, sys, time
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); FIN = str.maketrans("ךםןףץ", "כמנפצ")
BANK = []
for line in open(os.path.join(HERE, "clues.txt"), encoding="utf8"):
    if line.strip():
        w, t = line.strip().split("|"); assert all("א" <= x <= "ת" for x in w), line; BANK.append((w.translate(FIN), t))
STEP = {"h": (0, -1), "v": (1, 0)}

def build(rows, cols, words, rnd):
    g, clue, used, placed, fence = {}, {}, set(), [], set()   # fence: סוף מילה, אסור שתהיה שם אות
    where = {}
    def fits(w, r, c, d):
        dr, dc = STEP[d]; n = len(w); kr, kc = r - dr, c - dc; er, ec = r + dr * n, c + dc * n
        if not (0 <= kr < rows and 0 <= kc < cols) or (kr, kc) in g or d in clue.get((kr, kc), {}): return -1
        lr, lc = er - dr, ec - dc
        if not (0 <= lr < rows and 0 <= lc < cols) or (er, ec) in g: return -1
        x = 0
        for i, ch in enumerate(w):
            p = (r + dr * i, c + dc * i)
            if p in clue or p in fence: return -1
            if p in g:
                if g[p] != ch or d in where[p]: return -1
                x += 1
            elif (p[0] + dc, p[1] + dr) in g or (p[0] - dc, p[1] - dr) in g: return -1
        return x if x < n else -1
    def put(w, t, r, c, d):
        dr, dc = STEP[d]; cells = []
        for i, ch in enumerate(w):
            p = (r + dr * i, c + dc * i); g[p] = ch; where.setdefault(p, set()).add(d); cells.append(p)
        clue.setdefault((r - dr, c - dc), {})[d] = t; fence.add((r + dr * len(w), c + dc * len(w)))
        used.add(w); placed.append((w, t, r, c, d))
    long = [x for x in words if 5 <= len(x[0]) <= cols - 1]
    w, t = rnd.choice(long[:40]); put(w, t, rnd.randrange(1, 3), cols - 2, "h")
    while True:
        best = []
        for w, t in words:
            if w in used: continue
            for p, ch in g.items():
                if len(where[p]) == 2: continue
                d = "v" if "h" in where[p] else "h"
                for i, x in enumerate(w):
                    if x != ch: continue
                    r, c = p[0] - STEP[d][0] * i, p[1] - STEP[d][1] * i; s = fits(w, r, c, d)
                    if s > 0:
                        k = (r - STEP[d][0], c - STEP[d][1])
                        best.append((s * 3 + (len(w) - s) * .45 + (2 if k in clue else 0) + rnd.random() * 2.5, w, t, r, c, d))
        if not best: break
        put(*max(best)[1:])
    return g, clue, placed

def job(a):
    rows, cols, words, seed, secs = a; rnd = random.Random(seed); end = time.time() + secs; best = None
    while time.time() < end:
        ws = words[:]; rnd.shuffle(ws); g, clue, placed = build(rows, cols, ws[:300], rnd)
        s = len(g) + len(clue) + 2 * len(placed)
        if not best or s > best[0]: best = (s, g, clue, placed)
    return best[1:]

if __name__ == "__main__":
    FILE = os.path.join(HERE, "..", "puzzles.json")
    keep = [dict(p, old=True) for p in json.load(open(FILE, encoding="utf8")) if not p["id"].startswith("g")]  # כבר לא בספרייה, אבל מי שהתחיל צריך את הפתרון
    plan = [(23, 13)] * 20; left = BANK[:]; out = []; n = os.cpu_count() or 2; count = {}
    with Pool(n) as pool:
        for i, (R, C) in enumerate(plan):
            left = sorted(BANK, key=lambda x: (count.get(x[0], 0), random.Random(x[0] + x[1] + str(i)).random()))[:420]
            g, clue, placed = max(pool.map(job, [(R, C, left, i * 100 + k, 3.8) for k in range(n)]), key=lambda b: len(b[0]) + len(b[1]) + 2 * len(b[2]))
            assert len(placed) >= 40, "פחות מ-40 הגדרות"
            for w, *_ in placed: count[w] = count.get(w, 0) + 1
            cells = "".join("." if (r, c) in g else "#" for r in range(R) for c in range(C)); links = {}; clues = {}
            for w, t, r, c, d in placed:
                k = f"{r - STEP[d][0]}_{c - STEP[d][1]}"; links[f"{d}_{r}_{c}"] = k; clues.setdefault(k, {})[d] = t
            out.append(dict(id=f"g{i + 1}", rows=R, cols=C, cells=cells, links=links, clues=clues, solution="".join(g.get((r, c), "#") for r in range(R) for c in range(C))))
            print(i + 1, R, C, "words", len(placed), "letters", len(g), f"used {(len(g) + len(clue)) / R / C:.0%}", flush=True)
    json.dump(out + keep, open(FILE, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
