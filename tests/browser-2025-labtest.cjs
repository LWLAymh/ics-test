'use strict';
// Course-paper acceptance test. Real provider, Worker and Supabase requests are blocked.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..'), paperId = 'p-9c11139ca386240d';
const bank = require('../_site/web-data/questions.json').questions;
const paper = require('../_site/web-data/papers.json').papers.find(p => p.id === paperId);
const questions = paper.questionIds.map(id => bank.find(q => q.id === id));
const source = fs.readFileSync(path.join(root, 'site/ics-test.js'), 'utf8').replace('  init();', '  window.__test = {state, ui, renderQuestion}; init();');
function stub() {
  window.supabase = { createClient() { return {
    from() { return { select() { return this; }, order() { return this; }, eq() { return this; }, maybeSingle() { return Promise.resolve({ data: null }); },
      in() { return Promise.resolve({ data: [] }); }, range() { return Promise.resolve({ data: [] }); }, then(resolve, reject) { return Promise.resolve({ data: [] }).then(resolve, reject); } }; },
    channel() { return { on() { return this; }, subscribe() { return this; } }; }, removeChannel() {},
    rpc() { return Promise.resolve({ data: [] }); },
  }; } };
}
async function fixture(page, q) {
  await page.evaluate(async question => {
    const { state, ui, renderQuestion } = window.__test;
    state.questions = [question]; state.index = 0; state.records = []; state.drafts = []; state.score = 0;
    ui.setup.hidden = true; ui.result.hidden = true; ui.quiz.hidden = false; renderQuestion();
    await MathJax.startup.promise; await MathJax.typesetPromise([ui.questionContent]);
  }, q);
}
async function run() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 950 } }), errors = [], remote = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = process.env.ICS_TEST_URL || 'http://127.0.0.1:4189/';
    await page.route('**/vendor/supabase/supabase.js', r => r.fulfill({ contentType: 'application/javascript', body: '(' + stub.toString() + ')();' }));
    await page.route('**/ics-test.js', r => r.fulfill({ contentType: 'application/javascript', body: source }));
    await page.route(u => /^https?:$/.test(u.protocol) && u.origin !== new URL(url).origin, r => { remote.push(r.request().url()); return r.abort(); });
    await page.goto(url); await page.waitForFunction(() => !document.querySelector('#ics-start').disabled);
    await page.locator('[name="quiz-mode"][value="exam"]').check(); await page.locator('#ics-paper').selectOption(paperId);
    await page.locator('#ics-start').click();
    await page.waitForFunction(() => !document.querySelector('#ics-quiz').hidden && window.__test.state.questions.length > 0);
    assert.deepEqual(await page.evaluate(() => window.__test.state.questions.map(q => q.id)), paper.questionIds);
    for (const q of questions) {
      await fixture(page, q);
      assert.equal(await page.locator('.ics-choice').count(), 4);
      assert.equal(await page.locator('#ics-question-content [data-blank-id]').count(), 0);
      const markdown = require('../site/vendor/markdown-it/markdown-it.min.js')();
      const fenced = markdown.parse(q.stem.text, {}).filter(t => t.type === 'fence').length;
      assert.equal(await page.locator('#ics-question-content pre').count(), fenced);
      assert.equal(await page.locator('mjx-merror').count(), 0);
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 950 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), q.number.display + ' overflow ' + width);
      }
      await page.setViewportSize({ width: 1280, height: 950 });
      for (const id of q.solution.correctOptionIds) await page.locator('[data-choice="' + id + '"]').click();
      await page.locator('#ics-submit').click();
      assert.equal(await page.evaluate(() => window.__test.state.records[0].points), 1, q.number.display + ' correct');
      assert.equal(await page.locator('.ics-choice.is-correct').count(), q.solution.correctOptionIds.length);
      if (process.env.ICS_SCREENSHOTS && [5, 9, 13, 17, 20, 25, 28, 30, 36, 40, 49, 50].includes(q.paperOrder)) {
        fs.mkdirSync(process.env.ICS_SCREENSHOTS, { recursive: true });
        for (const width of [1280, 390]) {
          await page.setViewportSize({ width, height: 950 });
          await page.locator('#ics-quiz').screenshot({ path: path.join(process.env.ICS_SCREENSHOTS, 'labtest-' + q.paperOrder + '-' + width + '.png') });
        }
        await page.setViewportSize({ width: 1280, height: 950 });
      }
      await fixture(page, q);
      const wrong = q.paperOrder === 30 ? 'B' : q.options.find(o => !q.solution.correctOptionIds.includes(o.id)).id;
      await page.locator('[data-choice="' + wrong + '"]').click(); await page.locator('#ics-submit').click();
      assert.equal(await page.evaluate(() => window.__test.state.records[0].points), 0, q.number.display + ' wrong');
    }
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await fixture(page, questions[39]);
    assert.equal(await page.locator('#ics-choice-list pre code').count(), 4, 'all waitfg candidates retain their code blocks');
    if (process.env.ICS_SCREENSHOTS) await page.locator('#ics-quiz').screenshot({ path: path.join(process.env.ICS_SCREENSHOTS, 'labtest-40-dark.png') });
    await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'light'); window.__test.ui.quiz.hidden = true; window.__test.ui.setup.hidden = false; });
    const opened = page.waitForEvent('popup'); await page.locator('#ics-export-paper').click(); const preview = await opened;
    await preview.waitForFunction(() => document.querySelector('#print-save') && !document.querySelector('#print-save').disabled, null, { timeout: 90000 });
    assert.deepEqual(await preview.locator('#paper-questions > article').evaluateAll(nodes => nodes.map(n => n.dataset.questionId)), paper.questionIds);
    await preview.locator('#print-answers').check(); await preview.waitForFunction(() => !document.querySelector('#print-save').disabled);
    assert.equal(await preview.locator('#paper-answers > article').count(), 50);
    assert.equal(await preview.locator('mjx-merror').count(), 0);
    if (process.env.ICS_LABTEST_PDF) await preview.pdf({ path: process.env.ICS_LABTEST_PDF, format: 'A4', printBackground: true });
    await preview.close();
    assert.deepEqual(remote, []); assert.deepEqual(errors, []);
    console.log(JSON.stringify({ paper: paper.displayName, questions: 50, gradedCases: 100, multiSelect: [38, 49, 50], printQuestions: 50, printAnswers: 50, remoteRequests: 0 }));
  } finally { await browser.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
