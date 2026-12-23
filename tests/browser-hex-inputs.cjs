'use strict';
// All provider/Worker/Supabase traffic is mocked or blocked; no real attempts.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const bank = require('../_site/web-data/questions.json').questions;
const source = fs.readFileSync(path.join(root, 'site/ics-test.js'), 'utf8').replace('  init();', '  window.__test = {state, ui, renderQuestion}; init();');
function stub() {
  window.__writes = [];
  window.supabase = { createClient() { return {
    from() { return { select() { return this; }, order() { return this; }, eq() { return this; }, maybeSingle() { return Promise.resolve({ data: null }); },
      in() { return Promise.resolve({ data: [] }); }, range() { return Promise.resolve({ data: [] }); },
      then(resolve, reject) { return Promise.resolve({ data: [] }).then(resolve, reject); } }; },
    channel() { return { on() { return this; }, subscribe() { return this; } }; }, removeChannel() {},
    rpc(name, args) { window.__writes.push({ name, args }); return Promise.resolve({ data: null }); },
  }; } };
}
async function fixture(page, q) {
  await page.evaluate(question => {
    const { state, ui, renderQuestion } = window.__test;
    state.questions = [question]; state.index = 0; state.records = []; state.drafts = []; state.score = 0;
    ui.setup.hidden = true; ui.result.hidden = true; ui.quiz.hidden = false; renderQuestion();
  }, q);
}
async function run() {
  const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 950 } }), errors = [], remote = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = process.env.ICS_TEST_URL || 'http://127.0.0.1:4189/';
    await page.route('**/vendor/supabase/supabase.js', route => route.fulfill({ contentType: 'application/javascript', body: '(' + stub.toString() + ')();' }));
    await page.route('**/ics-test.js', route => route.fulfill({ contentType: 'application/javascript', body: source }));
    await page.route(u => /^https?:$/.test(u.protocol) && u.origin !== new URL(url).origin, route => { remote.push(route.request().url()); return route.abort(); });
    await page.goto(url); await page.waitForFunction(() => !document.querySelector('#ics-start').disabled);
    const reported = bank.find(q => q.id === 'q-ccb48327a3d8aa1c');
    await fixture(page, reported);
    const input = page.locator('input[data-prefix="0x"]');
    assert.equal(await input.count(), 1); assert.equal(await page.locator('.ics-blank-prefix').innerText(), '0x');
    assert.match(await input.getAttribute('aria-label'), /0x 已给出/);
    for (const theme of ['light', 'dark']) {
      await page.evaluate(value => document.documentElement.setAttribute('data-theme', value), theme);
      assert.ok(await page.locator('.ics-blank-prefix').evaluate(n => getComputedStyle(n).color !== getComputedStyle(document.body).backgroundColor));
      if (process.env.ICS_SCREENSHOTS) {
        fs.mkdirSync(process.env.ICS_SCREENSHOTS, { recursive: true });
        await page.locator('.ics-inline-blank').screenshot({ path: path.join(process.env.ICS_SCREENSHOTS, 'hex-field-' + theme + '.png') });
      }
    }
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await input.fill('0X005D5'); assert.equal(await input.inputValue(), '005D5');
    await page.locator('#ics-submit').click();
    assert.equal(await page.evaluate(() => window.__test.state.records[0].points), 1);
    assert.match(await page.evaluate(() => window.__test.state.records[0].answer), /0x005D5/);
    assert.equal(await page.locator('.ics-inline-blank[data-result="correct"]').count(), 1);
    await fixture(page, reported); await input.fill('0x0295'); await page.locator('#ics-submit').click();
    assert.equal(await page.evaluate(() => window.__test.state.records[0].points), 0);
    assert.equal(await page.locator('.ics-inline-blank[data-result="incorrect"]').count(), 1);

    // Reference reveal keeps one prefix, shows just the digits, and creates no attempt.
    await fixture(page, reported); const attemptsBefore = await page.locator('#ics-local-attempts').innerText();
    await page.locator('#ics-show-answer').click();
    assert.equal(await page.locator('.ics-blank-reference').innerText(), '5d5');
    assert.equal(await page.locator('.ics-blank-prefix').count(), 1);
    assert.equal(await page.locator('#ics-local-attempts').innerText(), attemptsBefore);
    assert.equal(await page.evaluate(() => window.__test.state.records[0].mode), 'skipped');
    assert.equal(await page.locator('#ics-question-content table').count(), 3);
    await page.evaluate(async () => { await MathJax.startup.promise; await MathJax.typesetPromise([document.querySelector('#ics-question-content'), document.querySelector('#ics-reference')]); });
    assert.equal(await page.locator('mjx-merror').count(), 0);
    if (process.env.ICS_SCREENSHOTS) {
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 950 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.locator('#ics-quiz').screenshot({ path: path.join(process.env.ICS_SCREENSHOTS, 'restored-translation-' + width + '.png') });
      }
      await page.setViewportSize({ width: 1280, height: 950 });
    }

    // Actual composite, inline-code and table layouts, including a pre-existing source prefix.
    for (const id of ['q-25dbe016122b4a0d', 'q-3469f6f994d8a49f', 'q-766f1527a77ef647', 'q-beb1170e1a0ed2fe']) {
      const q = bank.find(q => q.id === id); await fixture(page, q);
      const expected = [q, ...(q.parts || [])].reduce((n, u) => n + (u.stem.blanks || []).filter(b => b.prefix === '0x').length, 0);
      assert.equal(await page.locator('input[data-prefix="0x"]').count(), expected);
      assert.equal(await page.locator('.ics-blank-prefix').count(), expected);
      assert.equal(await page.locator('.ics-inline-blank:has(.ics-blank-prefix)').evaluateAll(nodes => nodes.some(n => /0x$/i.test(n.previousSibling?.textContent || ''))), false);
      await page.locator('#ics-show-answer').click();
      assert.equal(await page.locator('.ics-inline-blank:has(.ics-blank-prefix) .ics-blank-reference').evaluateAll(nodes => nodes.some(n => /^0x/i.test(n.textContent))), false);
      for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 950 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.ok(await page.locator('.ics-blank-prefix').evaluateAll(nodes => nodes.every(n => { const r=n.getBoundingClientRect(); return r.width > 0 && r.height > 0; })));
        if (process.env.ICS_SCREENSHOTS) {
          fs.mkdirSync(process.env.ICS_SCREENSHOTS, { recursive: true });
          await page.locator('#ics-question-content').screenshot({ path: path.join(process.env.ICS_SCREENSHOTS, id + '-hex-' + width + '.png') });
        }
      }
      await page.setViewportSize({ width: 1280, height: 950 });
    }
    // Real print preview must use the same fixed prefix as the live question.
    await page.evaluate(() => { window.__test.ui.quiz.hidden = true; window.__test.ui.setup.hidden = false; });
    await page.locator('[name="quiz-mode"][value="exam"]').check(); await page.locator('#ics-paper').selectOption(reported.paperId);
    const opened = page.waitForEvent('popup'); await page.locator('#ics-export-paper').click(); const preview = await opened;
    await preview.waitForFunction(() => document.querySelector('#print-save') && !document.querySelector('#print-save').disabled, null, { timeout: 90000 });
    assert.equal(await preview.locator('[data-question-id="' + reported.id + '"] .paper-blank-prefix').innerText(), '0x');
    await preview.close();
    assert.deepEqual(remote, []); assert.deepEqual(errors, []);
    console.log('Hex inputs passed: padded answers, fixed prefix, per-blank feedback, history, reveal, composites, mobile and print.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
