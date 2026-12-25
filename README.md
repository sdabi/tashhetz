# תשחץ ביחד

מצלמים תשחץ מהעיתון, ממלאים אותו בטלפון, ואפשר לפתור אותו יחד עם חבר בזמן אמת.

התקנה והסבר על השימוש: [מדריך-התקנה.md](מדריך-התקנה.md)

## מבנה הקוד
אתר סטטי, בלי שלב build.

| קובץ | תפקיד |
|---|---|
| `app.js` | המסכים, המילוי והשיתוף |
| `board.js` | הלוח: תמונה, סימונים, אותיות וזום |
| `words.js` | איזו מילה עוברת בכל משבצת ומה ההגדרה שלה |
| `vision.js`, `worker.js` | זיהוי הלוח בתמונה, יישור וסיווג משבצות |
| `cloud.js`, `firestore.rules` | השיתוף ב-Firebase וחוקי האבטחה |
| `local.js`, `sw.js` | שמירה בטלפון ועבודה בלי רשת |

## בדיקות
מתוך `tests/`, אחרי `npm install`:

- `node --test words.test.mjs`: ההתקדמות לאורך ההגדרות.
- `mkdir -p syn shots && node make-pages.js`, ואז `python3 photo.py a 1 0.6`, ואז `node vision.mjs a1`: זיהוי על דף מצויר שעוות כמו צילום. הדפים הם `a` עד `f`. צריך Python עם Pillow ו-numpy.
- `node solo.js`, `node extra.js`, `node duo.js`, `node rules.mjs`: האפליקציה בדפדפן, השיתוף וחוקי האבטחה. צריך שרת על התיקייה הראשית (`python3 -m http.server 5055`), ובשביל שני האחרונים גם `firebase emulators:start --only auth,firestore --project demo-tashchetz` מהתיקייה הראשית.
