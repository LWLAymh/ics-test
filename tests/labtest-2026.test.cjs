'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { gradeChoice } = require('../site/question-v5.js');
const { index, search } = require('../site/question-search.js');
const { papers } = require('../question-bank/web-data/papers.json');
const { questions } = require('../question-bank/web-data/questions.json');
const { modules } = require('../question-bank/web-data/catalog.json');

test('2026 Labtest matches the L0–L8 answer sheet, including every distractor', () => {
  const paper = papers.find(p => p.year === 2026 && p.examKind === 'lab-quiz');
  const keys = ['CBBBBAAAAB', 'CCDBC', 'ADCAC', 'CABBC', 'BCAAB', 'CBDBC', 'BDAAB', 'CDCBC', 'DCDBC'];
  assert.equal(paper.sourceCollection, 'pku-exam');
  assert.equal(paper.questionIds.length, 50);
  assert.deepEqual(search(index(questions, papers, modules), '2026 Labtest').map(r => r.question.id), paper.questionIds);
  let n = 0;
  for (const [lab, row] of keys.entries()) {
    for (const key of row) {
      const id = paper.questionIds[n++];
      const q = questions.find(item => item.id === id);
      assert.equal(q.paperOrder, n);
      assert.equal(q.number.major.display, 'L' + lab);
      assert.equal(q.number.minor.display, String(n));
      assert.equal(q.publication.state, 'published');
      assert.equal(q.type, 'single-choice');
      assert.deepEqual(q.options.map(o => o.id), ['A', 'B', 'C', 'D']);
      assert.ok(q.solution.reference.text.startsWith('答案：' + key + '。'), 'reference ' + n);
      for (const opt of q.options) assert.equal(gradeChoice(opt.id, q.solution), opt.id === key, 'Q' + n + ' ' + opt.id);
    }
  }
});
