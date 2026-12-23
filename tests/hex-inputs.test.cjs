'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const contract = require('../site/question-v5.js');
const bank = require('../question-bank/web-data/questions.json').questions;
const review = require('../question-bank/migration/hex-input-review-2026-12-05.json');
const exporter = require('../site/paper-export.js');
const md = require('../site/vendor/markdown-it/markdown-it.min.js')({ html: false, breaks: false });
const rule = value => ({ method: 'exact', acceptedAnswers: [value], normalize: { trimWhitespace: true, caseSensitive: false, syntax: 'hex-integer' } });

test('explicit hexadecimal scalar inputs accept prefix, case and padding without losing precision', () => {
  for (const value of ['295', '0295', '0x295', '0X000295', ' 0x0295\t']) assert.ok(contract.gradeBlank(value, rule('0x295')), value);
  for (const value of ['', '0x', '-295', '+295', '295h', '0x29 5', '295+0', '0x0x295', '661', '295.0', '0b1010010101', '<script>', '0'.repeat(4097)])
    assert.equal(contract.gradeBlank(value, rule('0x295')), false, value.slice(0, 60));
  for (const value of ['0', '0000', '0X000']) assert.ok(contract.gradeBlank(value, rule('0x0')));
  assert.ok(contract.gradeBlank('0X000FEDCBA9876543210', rule('0xfedcba9876543210')));
  assert.equal(contract.gradeBlank('fedcba9876543211', rule('0xfedcba9876543210')), false);
  assert.ok(contract.gradeBlank('0b', rule('0x0b')), 'bare 0b is hexadecimal eleven, not binary syntax');
  assert.equal(contract.normalizeHexInteger(null), null);
  const plain = { method: 'exact', acceptedAnswers: ['10'], normalize: { trimWhitespace: true, caseSensitive: false } };
  assert.equal(contract.gradeBlank('0x10', plain), false, 'unconfigured decimal/plain rules retain their meaning');
});

test('every manually reviewed hexadecimal blank has a consistent, effective display and grading contract', () => {
  let count = 0;
  for (const item of review.questions) {
    const q = bank.find(q => q.id === item.questionId); assert.ok(q, item.questionId);
    for (const slot of item.blanks) {
      const u = slot.partId ? q.parts.find(p => p.id === slot.partId) : q;
      const blanks = u.stem.blanks.filter(b => b.id === slot.blankId);
      const r = u.solution.blankAnswers.find(r => r.blankId === slot.blankId);
      assert.ok(blanks.length); assert.ok(blanks.every(b => b.prefix === '0x' && !b.input));
      assert.equal(r.normalize.syntax, 'hex-integer');
      for (const key of r.acceptedAnswers) {
        const digits = key.trim().replace(/^0x/i, '');
        for (const value of [digits, '000' + digits, '0X000' + digits.toUpperCase()]) assert.ok(contract.gradeBlank(value, r), item.questionId + '/' + slot.blankId);
      }
      assert.equal(contract.gradeBlank('WRONG', r), false);
      assert.ok(!/^0x/i.test(contract.blankReferenceText(r, blanks[0])), 'reveal must not repeat fixed prefix');
      const html = exporter.stem(u.stem, c => md.render(c.text), contract);
      assert.ok(html.includes('paper-blank-prefix'));
      assert.ok(!/0x<span class="paper-blank"/.test(html), 'source must not duplicate the display prefix');
      count++;
    }
  }
  assert.equal(count, 295); assert.equal(review.questions.length, 77);
  const reported = bank.find(q => q.id === 'q-ccb48327a3d8aa1c');
  assert.ok(contract.gradeBlanks({ 'legacy-gap-0': '0x005D5' }, reported.solution));
  assert.equal(contract.gradeBlanks({ 'legacy-gap-0': '0x0295' }, reported.solution), false, 'the old wrong page size must not remain an accepted numerical answer');
  const fixedWidth = bank.find(q => q.id === 'q-d1280ae6471deda4'); assert.ok(fixedWidth);
  assert.ok(!fixedWidth.stem.blanks.some(b => b.prefix), 'fixed-width output stays separate');
  const multibase = bank.find(q => q.id === 'q-8c4d8b2b8d02717d').solution.blankAnswers.find(r => r.blankId === 'q2-f8');
  assert.ok(contract.gradeBlank('40', multibase)); assert.ok(contract.gradeBlank('0x28', multibase));
});

test('printed and revealed repeated hex blanks keep a single prefix at each occurrence', () => {
  const stem = { format: 'markdown', text: '{{blank:x}} / {{blank:x}}', blanks: [0, 1].map(occurrence => ({ id: 'x', marker: '{{blank:x}}', occurrence, prefix: '0x' })) };
  const html = exporter.stem(stem, c => md.render(c.text), contract);
  assert.equal((html.match(/paper-blank-prefix/g) || []).length, 2);
  assert.equal((html.match(/<small>1<\/small>/g) || []).length, 2);
  assert.equal(contract.blankReferenceText(rule('0x0295'), stem.blanks[0]), '0295');
});
