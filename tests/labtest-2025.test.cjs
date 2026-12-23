'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const bank = require('../question-bank/web-data/questions.json').questions;
const paper = require('../question-bank/web-data/papers.json').papers.find(p => p.id === 'p-9c11139ca386240d');
const api = require('../site/question-v5.js');
const questions = paper.questionIds.map(id => bank.find(q => q.id === id));
const question = n => questions[n - 1];

test('2025 Labtest preserves all fifty source questions and grades the reviewed single/multiple choices', () => {
  const expected = 'B C A C C B B B C A C A D A B B A C D B D A C C D D B D D D C D B C B C A AD A C B C B A A B A B AD CD'.split(' ');
  assert.equal(questions.length, 50); assert.equal(expected.length, 50);
  assert.equal(paper.coverage.state, 'complete');
  for (const [i, q] of questions.entries()) {
    assert.equal(q.paperOrder, i + 1); assert.equal(q.number.minor.display, String(i + 1));
    assert.equal(q.publication.state, 'published');
    assert.equal(q.solution.provenance.origin, 'ai-derived'); assert.equal(q.solution.provenance.crossChecked, false);
    assert.deepEqual(q.options.map(o => o.id), ['A', 'B', 'C', 'D']);
    assert.deepEqual(q.solution.correctOptionIds, expected[i].split(''));
    assert.equal(q.type, expected[i].length > 1 ? 'multiple-choice' : 'single-choice');
    assert.ok(api.gradeChoice(expected[i], q.solution));
    assert.equal(api.gradeChoice('', q.solution), false);
    for (const choice of ['A', 'B', 'C', 'D']) assert.equal(api.gradeChoice(choice, q.solution), expected[i] === choice);
    assert.ok(q.stem.text.trim() && q.solution.reference.text.trim());
    assert.equal(q.stem.blanks?.length || 0, 0, 'underscores in these code listings are deliberate choice prompts');
  }
  assert.deepEqual(questions.filter(q => q.type === 'multiple-choice').map(q => q.paperOrder), [38, 49, 50]);
  for (const n of [11, 13, 14, 15, 26, 39]) assert.match(question(n).stem.text, /```/);
});

test('DataLab saturation, parity, byte exchange and odd-bit masks match independent bit-level checks', () => {
  const satCandidates = [x => (x ^ (x + 1)) >> 31, x => (x ^ (x - 1)) >> 31,
    x => (x ^ (x << 1)) >> 31, x => (x ^ (x >> 1)) >> 31];
  const inputs = [-2147483648, -1073741825, -1073741824, -1, 0, 1, 1073741823, 1073741824, 2147483647];
  for (let i = 0; i < 1024; i++) inputs.push(Math.imul(i + 1, 2654435761));
  assert.deepEqual(satCandidates.map(f => inputs.every(x => f(x) === (x * 2 < -2147483648 || x * 2 > 2147483647 ? -1 : 0))), [false, false, true, false]);
  for (let bit = 0; bit < 32; bit++) {
    const x = 1 << bit;
    assert.equal(((x ^ (x >> 16)) >>> 15) & 1, ((x >>> 15) ^ (x >>> 31)) & 1);
  }
  const swapCandidates = [[3, '^'], [8, '^'], [3, '|'], [8, '|']];
  assert.deepEqual(swapCandidates.map(([shift, op]) => inputs.every(x => {
    for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) {
      const bytes = Buffer.alloc(4); bytes.writeInt32LE(x); [bytes[n], bytes[m]] = [bytes[m], bytes[n]];
      const n8 = n << shift, m8 = m << shift;
      const delta = (op === '^' ? (x >> m8) ^ (x >> n8) : (x >> m8) | (x >> n8)) & 255;
      const actual = op === '^' ? x ^ (delta << n8) ^ (delta << m8) : (x ^ (delta << n8)) | (delta << m8);
      if (actual !== bytes.readInt32LE()) return false;
    }
    return true;
  })), [true, false, false, false]);
  assert.equal(((0xaa | (0xaa << 8)) | ((0xaa | (0xaa << 8)) << 16)) >>> 0, 0xaaaaaaaa);
});

test('float_half candidate D handles normal/subnormal boundary, ties, signs, infinities and NaNs', () => {
  const data = new DataView(new ArrayBuffer(4));
  function reference(bits) {
    if ((bits & 0x7fffffff) > 0x7f800000) return bits;
    data.setUint32(0, bits); const half = data.getFloat32(0) * 0.5;
    data.setFloat32(0, half); return data.getUint32(0);
  }
  function candidate(uf, hidden, shift) {
    const sign = uf >>> 31; let exp = (uf >>> 23) & 255, frac = uf & 0x7fffff;
    const round = (frac & 3) === 3 ? 1 : 0;
    if (exp === 0) frac = (frac >>> 1) + round;
    else if (exp < 255 && --exp === 0) frac = (frac >>> 1) + round + hidden;
    return ((sign << 31) | (exp << shift) | frac) >>> 0;
  }
  const inputs = [];
  for (const sign of [0, 0x80000000]) for (const exp of [0, 1, 2, 126, 127, 254, 255])
    for (const frac of [0, 1, 2, 3, 4, 5, 0x3fffff, 0x400000, 0x7ffffc, 0x7ffffd, 0x7ffffe, 0x7fffff]) inputs.push((sign | (exp << 23) | frac) >>> 0);
  assert.deepEqual([[0x800000, 8], [0x800000, 23], [0x400000, 8], [0x400000, 23]].map(([h, s]) => inputs.every(x => candidate(x, h, s) === reference(x))), [false, false, false, true]);
  assert.match(question(13).stem.text, /`0\.5 \* f`/);
});

test('both BombLab arithmetic questions have the stated unique non-exploding choice', () => {
  const sequences = question(19).options.map(o => o.content.text.replace(/`/g, '').split(/\s+/).map(Number));
  assert.deepEqual(sequences.map(xs => xs[0] >= 0 && xs.slice(1).every((x, i) => x === 2 * xs[i] - 1)), [false, false, false, true]);
  const table = Buffer.from('add5ffff5fd5ffffb4d5ffffbbd5ffffc2d5ffffc9d5ffffd0d5ffffd7d5ffff', 'hex');
  assert.ok(question(20).stem.text.includes('4320 add5ffff 5fd5ffff b4d5ffff bbd5ffff'));
  const branches = new Map([[0x18cd, [0x2bf, 0]], [0x187f, [0, 0]], [0x18d4, [0, 1]], [0x18db, [0, 2]],
    [0x18e2, [0, 3]], [0x18e9, [0, 4]], [0x18f0, [0, 5]], [0x18f7, [0, 6]]]);
  const ops = [-0x31a, 0x299, -0x304, 0x304, -0x304, 0x304, -0x304];
  const expectedFor = index => { const [initial, offset] = branches.get(0x4320 + table.readInt32LE(index * 4)); return initial + ops.slice(offset).reduce((a, b) => a + b, 0); };
  assert.equal(expectedFor(0), 0xffffff3a | 0); assert.equal(expectedFor(1), -901);
  assert.deepEqual(question(20).options.map(o => { const [i, x] = o.content.text.split(/\s+/).map(Number); return i >= 0 && i <= 5 && x === expectedFor(i); }), [false, true, false, false]);
});

test('AttackLab payload bytes, return chain and string pointer agree without assuming a C array size', () => {
  const q = question(25), payload = q.stem.text.slice(q.stem.text.indexOf('/* padding'));
  const rows = payload.split('\n').filter(line => /^(?:[\da-f]{2}\s*)+$/i.test(line));
  const bytes = Buffer.from(rows.join(' ').replace(/\s/g, ''), 'hex');
  assert.equal(bytes.length, 97); assert.ok(bytes.subarray(0, 56).every(b => b === 0));
  const base = 0x5566bd48;
  assert.equal(Number(bytes.readBigUInt64LE(56)), base + 80);
  assert.equal(Number(bytes.readBigUInt64LE(64)), base + 87);
  assert.equal(Number(bytes.readBigUInt64LE(72)), 0x401e98);
  assert.equal(bytes.readUInt32LE(83), base + 88);
  assert.equal(bytes[87], 0xc3); assert.equal(bytes.subarray(88, 96).toString(), '2d6fc2d5'); assert.equal(bytes[96], 0);
  assert.equal(base + 64, 0x5566bd88); assert.equal((base + 80) % 16, 8);
  assert.match(q.options[0].content.text, /偏移/); assert.doesNotMatch(q.options[0].content.text, /缓冲区的大小/);
  assert.match(q.stem.text, /movq \$0x5566bda0, %rdi/);
});
