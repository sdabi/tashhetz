"""בונה את puzzles.json: תשחצים מקוריים וצפופים מתוך clues.txt. הרצה: python3 tools/make-library.py 10 [קובץ]
מוסיף 10 תשחצים חדשים ולא נוגע בקיימים, כי אולי כבר התחילו אותם. בקובץ אפשר לתת הגדרות שחשוב לשבץ.
השורה העליונה והעמודה הימנית הן הגדרות, ובפנים כל משבצת היא אות או הגדרה. הבנייה הולכת משבצת אחר משבצת
(מימין לשמאל, מלמעלה למטה) ושומרת בכל שלב את הלוחות החלקיים הטובים ביותר."""
import json, math, os, random, sys, time
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); FIN = str.maketrans("ךםןףץ", "כמנפצ")
CLUES = {}
for line in open(os.path.join(HERE, "clues.txt"), encoding="utf8"):
    if line.strip():
        w, t = line.strip().split("|"); assert all("א" <= x <= "ת" for x in w), line; CLUES.setdefault(w.translate(FIN), []).append(t)
R, C, BEAM = 19, 12, 700
# מילים נדירות: משתמשים בהן רק כשאין ברירה
RARE = {w.translate(FIN) for w in "ליש עפר אשד בטא רז אץ אוץ מך ביב לץ טף אמנ רש פת הס נא ארס אסם עכב מלל נשך ניב רד שה פז תאו פור שתל מתן אשל רם מור פרע נהרה מעצרה רהב תווך כסות נאקה בכר נהי רפש נוקד אמה עריץ".split()}
WANT = {}
if len(sys.argv) > 2:
    for line in open(sys.argv[2], encoding="utf8"):
        if "|" in line: w, t = line.strip().split("|"); WANT.setdefault(w.translate(FIN), []).append(t)

def trie(words, most):
    """לכל התחלה של מילה: אילו אותיות אפשר להוסיף, וכמה מילים נשארות אפשריות"""
    nxt, cnt = {}, {}
    for w in words:
        if len(w) > most: continue
        for i in range(len(w)): nxt.setdefault(w[:i], set()).add(w[i])
        for i in range(len(w) + 1): cnt[w[:i]] = cnt.get(w[:i], 0) + 1
    return nxt, {k: math.log(v) for k, v in cnt.items()}

def build(seed, count):
    rnd = random.Random(seed); H, W = R - 1, C - 1; words = set(CLUES)
    tries = [trie(words, n) for n in range(max(H, W) + 1)]
    worth = {w: len(w) * .75 - .5 * count.get(w, 0) + rnd.random() * .8 - (1.5 if w in RARE and w not in WANT else 0)
             + (2.2 if any(not count.get((w, t)) for t in WANT.get(w, ())) else 0) for w in words}
    # מצב: ניקוד, שורה נוכחית (תחילת מילה), תחילת מילה בכל עמודה, מילים ששומשו, משבצות
    beam = [(0.0, "", ("",) * W, frozenset(), "")]
    for i in range(H * W):
        r, c = divmod(i, W); nh, ch = tries[W]; nv, cv = tries[H]; new = []
        left, down = W - c - 1, H - r - 1
        for s, h, vs, used, g in beam:
            if c == 0: h = ""
            v = vs[c]
            def close(p, u):  # סוגר רצף: ריק, אות בודדת, או מילה שלמה שעוד לא הופיעה
                if len(p) < 2: return 0, u
                return (worth[p], u | {p}) if p in words and p not in u else None
            # אות
            for x in nh.get(h, ()) & nv.get(v, ()) if h in nh and v in nv else ():
                hh, vv = h + x, v + x; u, a = used, 1.0
                if left == 0:
                    k = close(hh, u)
                    if not k: continue
                    a += k[0] - (1.6 if len(hh) == 1 else 0); u = k[1]
                elif not (tries_ok(hh, left)): continue
                if down == 0:
                    k = close(vv, u)
                    if not k: continue
                    a += k[0] - (1.6 if len(vv) == 1 else 0); u = k[1]
                elif not tries_ok(vv, down): continue
                if left == 0 and len(hh) == 1 and down == 0 and len(vv) == 1: continue
                a += .7 * ((ways(vv, down) if down else 0) - (ways(v, down + 1) if v else 0)) + .55 * ((ways(hh, left) if left else 0) - (ways(h, left + 1) if h else 0))
                new.append((s + a, hh, vs[:c] + (vv,) + vs[c + 1:], u, g + x))
            # הגדרה: סוגרת את שני הרצפים, וחייבת להתחיל לפחות אחד חדש
            idle = 5 if left < 2 and down < 2 else 0  # משבצת אטומה בלי הגדרה: רק כשאין ברירה
            if c == 0 or r == 0: 
                if rnd.random() < .7: continue
            k = close(h, used)
            if not k: continue
            q = close(v, k[1])
            if not q: continue
            if len(h) == 1 and c and len(g) >= 1:  # אות בודדת בשורה חייבת להיות חלק ממילה מאונכת
                if len(vs[c - 1]) < 2 and down < 1: continue
            a = k[0] + q[0] - 2.2 - idle - (1.3 if len(h) == 1 else 0) - (1.3 if len(v) == 1 else 0)
            if g and c and g[-1] == "#": a -= 2.5
            if r and g[-W] == "#": a -= 2.5
            if left < 2: a -= 1
            if down < 2: a -= 1
            a -= .55 * (ways(h, left + 1) if h else 0) + .7 * (ways(v, down + 1) if v else 0)
            new.append((s + a, "", vs[:c] + ("",) + vs[c + 1:], q[1], g + "#"))
        if not new: return None
        new.sort(key=lambda b: -(b[0] + 0))
        beam, seen = [], {}
        for b in new:  # שומר על גיוון: לא יותר מדי לוחות עם אותו סוף
            k = b[4][-W - 2:]; seen[k] = seen.get(k, 0) + 1
            if seen[k] <= 3: beam.append(b)
            if len(beam) >= BEAM: break
    for b in beam:
        p = lay(b[4], count, rnd)
        if p: return b[0], p
    return None

OK = {}
def tries_ok(p, room):
    """אפשר להשלים את ההתחלה למילה במקום שנשאר, או לעצור כאן"""
    k = (p, room)
    if k not in OK: OK[k] = len(p) == 1 or any(w.startswith(p) and len(w) - len(p) <= room for w in CLUES)
    return OK[k]

WAYS = {}
def ways(p, room):
    k = (p, room)
    if k not in WAYS: WAYS[k] = math.log(sum(w.startswith(p) and len(w) - len(p) <= room for w in CLUES) + (.3 if len(p) == 1 else 0) or 1e-3)
    return WAYS[k]

def lay(inner, count, rnd):
    g = [["#"] * C] + [list(inner[i * (C - 1):(i + 1) * (C - 1)])[::-1] + ["#"] for i in range(R - 1)]
    links, clues, placed = {}, {}, []; cover = set(); said = set()
    for d, dr, dc in (("h", 0, -1), ("v", 1, 0)):
        for r in range(R):
            for c in range(C):
                if g[r][c] == "#" or g[r - dr][c - dc] != "#": continue
                w, a, b = "", r, c
                while a < R and b >= 0 and g[a][b] != "#": w += g[a][b]; a += dr; b += dc
                if len(w) < 2: continue
                ts = CLUES.get(w)
                if not ts: return None
                ts = [t for t in ts if t not in said]  # הגדרה לא חוזרת באותו לוח, גם לא עם תשובה אחרת
                if not ts: return None
                t = min(ts, key=lambda t: (count.get((w, t), 0), t not in WANT.get(w, ()), rnd.random())); said.add(t); k = f"{r - dr}_{c - dc}"
                links[f"{d}_{r}_{c}"] = k; clues.setdefault(k, {})[d] = t; placed.append(w)
                cover |= {(r + dr * i, c + dc * i) for i in range(len(w))}
    letters = sum(x != "#" for row in g for x in row)
    if len(cover) < letters or len(set(placed)) < len(placed): return None
    return dict(rows=R, cols=C, cells="".join("#" if x == "#" else "." for row in g for x in row), links=links, clues=clues,
                solution="".join(x for row in g for x in row)), placed, letters

def job(a): return build(*a)

if __name__ == "__main__":
    FILE = os.path.join(HERE, "..", "puzzles.json")
    have = json.load(open(FILE, encoding="utf8")); now = [p for p in have if not p.get("old")]; old = [p for p in have if p.get("old")]
    def words_of(p):
        for key, k in p["links"].items():
            d, r, c = key.split("_"); r, c, w = int(r), int(c), ""
            while r < p["rows"] and c >= 0 and p["solution"][r * p["cols"] + c] != "#": w += p["solution"][r * p["cols"] + c]; r += d == "v"; c -= d == "h"
            yield w, p["clues"][k][d]
    count = {}
    def add(p):
        for w, t in words_of(p): count[w] = count.get(w, 0) + 1; count[w, t] = count.get((w, t), 0) + 1
    for p in now: add(p)
    out, n, seed, first = [], os.cpu_count() or 2, 5000, len(now) + 1; want = int(sys.argv[1]); end = seed + 100 * n
    with Pool(n) as pool:
        while len(out) < want:
            got = [x for x in pool.map(job, [(seed + k, count) for k in range(n)]) if x]; seed += n
            assert seed < end, "לא נמצאו מספיק לוחות"
            for _, (p, placed, letters) in sorted(got, key=lambda x: -x[0])[:2]:
                if len(out) == want: break
                blank = sum(p["solution"][i] == "#" and f"{i // C}_{i % C}" not in p["clues"] for i in range(R * C))
                if len(placed) < 40 or blank > 10: continue
                out.append(dict(id=f"k{first + len(out)}", **p)); add(p)
                print(len(out), "words", len(placed), "letters", letters, "blank", blank, "avg", round(sum(map(len, placed)) / len(placed), 2), flush=True)
    top = sorted(((v, k) for k, v in count.items() if isinstance(k, str)), reverse=True)[:6]
    print("wanted clues placed", sum(bool(count.get((w, t))) for w in WANT for t in WANT[w]), "of", sum(map(len, WANT.values())), "most used", top)
    json.dump(now + out + old, open(FILE, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
