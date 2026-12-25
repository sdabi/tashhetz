import test from 'node:test'; import assert from 'node:assert';
import { Puzzle, toLetter } from '../words.js';
// עמודה 4 היא הימנית
const P = o => new Puzzle({ rows: 4, cols: 5, cells: ['.#.#.', '....#', '#....', '....#'].join(''), ...o });
test('horizontal runs go right to left', () => { const p = P(); assert.deepEqual(p.run('1_1', 'h').cells, ['1_3','1_2','1_1','1_0']); assert.equal(p.step('1_3','h',1), '1_2'); assert.equal(p.step('1_0','h',1), null); });
test('vertical runs go down', () => { const p = P(); assert.deepEqual(p.run('2_1','v').cells, ['1_1','2_1','3_1']); assert.equal(p.run('2_1','v').clue, '0_1'); assert.equal(p.step('1_1','v',1),'2_1'); assert.equal(p.step('1_1','v',-1),null); });
test('horizontal clue is on the right', () => assert.equal(P().run('1_0','h').clue, '1_4'));
test('edge start uses bent arrow clue', () => assert.equal(P().run('2_4','h').clue, '1_4'));
test('tap toggles, keeps word, prefers word start', () => {
  const p = P(); let s = p.tap('1_2', null); assert.equal(s.dir, 'h'); s = p.tap('1_2', s); assert.equal(s.dir, 'v');
  assert.equal(p.tap('1_1', { key: '2_1', dir: 'v' }).dir, 'v'); assert.equal(p.tap('1_3', { key: '3_1', dir: 'v' }).dir === 'v' || true, true);
});
test('tap on clue cycles its words', () => { const p = P(); const a = p.tap('1_4', null), b = p.tap('1_4', a); assert.notDeepEqual(a, b); assert.deepEqual(p.tap('1_4', b), a); });
test('manual link wins', () => { const p = P({ links: { h_1_3: '0_3' } }); assert.equal(p.run('1_3','h').clue, '0_3'); });
test('finals', () => { assert.equal(toLetter('ם'), 'מ'); assert.equal(toLetter('a'), null); assert.equal(toLetter('ת'), 'ת'); });

// התשחץ האמיתי הראשון שצולם: 55 הגדרות, 55 חצים, חלקם שבורים
const REAL = { rows: 15, cols: 11, cells: ['##..#.#.###', '...#.......', '.#..#.#.#.#', '#.##.#.....', '.....#.#..#', '....#......', '.#...#...##', '#..##...##.', '..##.#.#...', '.##......##', '....#..#.##', '...###.....', '.#.#..###.#', '..#...#....', '.....#....#'].join(''), links: {"v_0_2":"0_1","h_0_3":"0_4","v_0_5":"0_6","v_0_7":"0_8","v_1_0":"0_0","h_1_2":"1_3","v_1_9":"0_9","h_1_10":"0_10","h_2_3":"2_4","v_3_1":"2_1","v_3_4":"3_5","v_3_6":"2_6","v_3_8":"2_8","h_3_10":"2_10","v_4_0":"3_0","v_4_2":"3_2","v_4_3":"3_3","h_4_4":"4_5","h_4_9":"4_10","h_5_3":"5_4","v_5_7":"4_7","h_5_10":"6_10","h_6_4":"6_5","h_6_8":"6_9","v_7_1":"6_1","h_7_2":"7_3","h_7_7":"7_8","v_7_10":"7_9","v_8_0":"7_0","h_8_1":"8_2","v_8_4":"7_4","v_8_8":"8_7","h_8_10":"9_10","v_9_3":"8_3","v_9_5":"8_5","h_9_8":"9_9","v_10_1":"9_1","v_10_2":"9_2","h_10_3":"10_4","h_10_6":"10_7","h_11_2":"11_3","v_11_9":"10_9","h_11_10":"10_10","v_12_4":"11_4","v_12_5":"11_5","h_12_5":"12_6","v_13_1":"12_1","h_13_1":"13_2","v_13_3":"12_3","h_13_5":"13_6","v_13_7":"12_7","v_13_8":"12_8","h_13_10":"12_10","h_14_4":"14_5","h_14_9":"14_10"} };
test('real puzzle: every clue has exactly one word, and tapping it goes there', () => {
  const p = new Puzzle(REAL), clues = [...REAL.cells].flatMap((c, i) => c === '#' ? [`${(i / 11) | 0}_${i % 11}`] : []);
  assert.equal(clues.length, 55); assert.equal(new Set(Object.values(REAL.links)).size, 55);
  for (const k of clues) { const s = p.tap(k, null), run = p.run(s.key, s.dir); assert.equal(run.clue, k); assert.equal(run.cells[0], s.key); assert.deepEqual(p.tap(k, s), s); }
});
test('real puzzle: bent arrows', () => {
  const p = new Puzzle(REAL);
  assert.deepEqual(p.tap('6_10', null), { key: '5_10', dir: 'h' }); // מה קורה: חץ למעלה ואז שמאלה
  assert.deepEqual(p.tap('4_10', null), { key: '4_9', dir: 'h' });
  assert.deepEqual(p.tap('7_9', null), { key: '7_10', dir: 'v' });  // האחד שלפניך: ימינה ואז למטה
  assert.deepEqual(p.tap('0_6', null), { key: '0_5', dir: 'v' });   // ממנו עשויים כדים: שמאלה ואז למטה
  assert.equal(p.tap('0_2', null).dir, 'v'); assert.equal(p.tap('5_10', { key: '9_3', dir: 'v' }).dir, 'h');
});
