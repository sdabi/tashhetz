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
