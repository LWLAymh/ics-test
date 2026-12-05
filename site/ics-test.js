(function () {
  'use strict';

  const app = document.getElementById('ics-app');
  if (!app) return;

  const $ = (id) => document.getElementById(id);
  const ui = {
    setup: $('ics-setup'), modules: $('ics-modules'), bankSummary: $('ics-bank-summary'),
    sourcePicker: $('ics-source-picker'),
    modePicker: $('ics-mode-picker'), moduleFieldset: $('ics-module-fieldset'), moduleLegend: $('ics-module-legend'),
    selectToggle: $('ics-select-toggle'), count: $('ics-count'), countField: $('ics-count-field'),
    examType: $('ics-exam-type'), examTypeField: $('ics-exam-type-field'),
    paper: $('ics-paper'), paperField: $('ics-paper-field'), paperStatus: $('ics-paper-status'),
    start: $('ics-start'), setupError: $('ics-setup-error'), quiz: $('ics-quiz'),
    abandon: $('ics-abandon'), progressText: $('ics-progress-text'), scoreText: $('ics-score-text'),
    progressBar: $('ics-progress-bar'), questionMeta: $('ics-question-meta'),
    questionContent: $('ics-question-content'),
    answerForm: $('ics-answer-form'), answerLabel: $('ics-answer-label'), answerHint: $('ics-answer-hint'),
    choiceList: $('ics-choice-list'), answer: $('ics-answer'), submit: $('ics-submit'), skip: $('ics-skip'),
    showAnswer: $('ics-show-answer'),
    reportIssue: $('ics-report-issue'), reportStatus: $('ics-report-status'),
    issueForm: $('ics-issue-form'), issueMessage: $('ics-issue-message'),
    issueSend: $('ics-issue-send'), issueCancel: $('ics-issue-cancel'),
    mastery: $('ics-mastery'), masteryStatus: $('ics-mastery-status'), masteryNote: $('ics-mastery-note'),
    localAttempts: $('ics-local-attempts'), localAttemptNote: $('ics-local-attempt-note'),
    practiceHistory: $('ics-practice-history'), historyCount: $('ics-history-count'),
    historyWrongOnly: $('ics-history-wrong-only'), historyStatus: $('ics-history-status'),
    historyFavoritesOnly: $('ics-history-favorites-only'), historyFavorite: $('ics-history-favorite'),
    favorite: $('ics-favorite'), favoriteStatus: $('ics-favorite-status'), favoritesOnly: $('ics-favorites-only'),
    historyList: $('ics-history-list'), historyMore: $('ics-history-more'),
    historySelectAll: $('ics-history-select-all'), historySelectedCount: $('ics-history-selected-count'),
    historyClearSelection: $('ics-history-clear-selection'), historyDelete: $('ics-history-delete'),
    historyDeleteStatus: $('ics-history-delete-status'),
    siteAttempts: $('ics-site-attempts'), siteAttemptNote: $('ics-site-attempt-note'),
    feedback: $('ics-feedback'), verdict: $('ics-verdict'), reference: $('ics-reference'),
    liveStats: $('ics-live-stats'), statsSummary: $('ics-stats-summary'), statsOptions: $('ics-stats-options'), statsNote: $('ics-stats-note'), liveDot: $('ics-live-dot'),
    selfGrade: $('ics-self-grade'), next: $('ics-next'), result: $('ics-result'),
    finalScore: $('ics-final-score'), finalSummary: $('ics-final-summary'), retry: $('ics-retry'),
    reviewToggle: $('ics-review-toggle'), reviewList: $('ics-review-list'),
    previous: $('ics-previous'), finish: $('ics-finish'), resume: $('ics-resume'),
    questionGrid: $('ics-question-grid'), completionSummary: $('ics-completion-summary'),
    navigationStatus: $('ics-navigation-status'), questionHistory: $('ics-question-history'),
    minAttempts: $('ics-min-attempts'), minAttemptsField: $('ics-min-attempts-field'),
    practiceNote: $('ics-practice-note'),
    mistakesRange: $('ics-mistakes-range'), mistakesRangeField: $('ics-mistakes-range-field'),
    mistakesOrder: $('ics-mistakes-order'), mistakesOrderField: $('ics-mistakes-order-field'),
    mistakesSkipMastered: $('ics-mistakes-skip-mastered'), mistakesMasteryField: $('ics-mistakes-mastery-field'),
    issueBoard: $('ics-issue-board'), issueCount: $('ics-issue-count'),
    issueBoardStatus: $('ics-issue-board-status'), issueList: $('ics-issue-list'),
    issueMessageStatus: $('ics-issue-message-status'),
  };

  const state = {
    catalog: null, papers: [], questions: [], index: 0, score: 0, records: [], drafts: [], currentMode: '',
    bankPromise: null,
    supabase: null, statsChannel: null, currentStats: null, statsQuestionId: '', statsRevealed: false,
    issueChannel: null, reportedIssues: [], issueQuestionIndex: new Map(), issueIndexLoaded: false,
    reportedThisSession: new Set(), issueReloadTimer: null, pendingCompositeGrade: null,
    reportingQuestions: new Set(), issueDrafts: new Map(), issueFormQuestionId: '',
    mastered: new Set(), masteryPersistent: true,
    siteStats: new Map(), siteStatsLoaded: false, siteStatsChannel: null,
    siteStatsLoad: null, siteStatsChanges: [], siteStatsLoadedAt: 0,
    questionGridMarkup: null,
    issueMessages: [], issueMessageLoad: 0,
    historyQuestions: null, historyLimit: 50, historySelected: new Set(),
  };
  const contract = window.ICSQuestionV5;
  const MASTERY_KEY = 'ics-question-mastery-v1';
  const attemptCounts = window.ICSAttemptCounts.create(function () { return localStorage; });
  const favorites = window.ICSFavorites.create(function () { return localStorage; });
  favorites.refresh();
  state.communityPaper = null;
  let paperKind = 'original';
  function clearCommunityLink() {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('paper')) { url.searchParams.delete('paper'); history.replaceState(null, '', url.href); }
    } catch (_) { /* Practice must remain usable when address-bar updates are unavailable. */ }
  }
  const aiGrader = window.ICSAIGraderUI.create({ host: $('ics-api-config'), summary: $('ics-api-summary'),
    agentPanel: $('ics-agent-connection'), questionHost: ui.questionContent,
    question: function () { return ui.quiz.hidden ? null : state.questions[state.index]; }, currentAnswers: currentWrittenAnswers });
  function currentWrittenAnswers() {
    return JSON.stringify({ choices: ui.answer.value, blanks: Array.from(ui.questionContent.querySelectorAll('.ics-blank-input')).map(input => ({ scope: input.dataset.blankScope, id: input.dataset.blankId, value: input.value })),
      choicesInParts: Array.from(ui.questionContent.querySelectorAll('[data-composite-choice].selected')).map(button => ({ part: button.closest('[data-part-index]').dataset.partIndex, choice: button.dataset.compositeChoice })),
      shortAnswers: Array.from(ui.questionContent.querySelectorAll('[data-short-answer]')).map(input => ({ scope: input.dataset.shortAnswer, value: input.value })) });
  }
  const handwriting = window.ICSHandwriting.mount({ host: $('ics-handwriting'), surface: $('ics-ink-surface'), viewport: $('ics-ink-viewport'),
    question: function () { return ui.quiz.hidden ? null : state.questions[state.index]; },
    canReview: function () { return ui.feedback.hidden && !ui.quiz.hidden; },
    review: function (review) { aiGrader.reviewImages(review); }, cancelReview: function () { aiGrader.stop(); }, selfGrade: reviewHandwrittenAnswer,
    changed: function () { saveQuestionDraft(); updateNavigation(); } });
  const searchPanel = window.ICSQuestionSearch.mount({ host: $('ics-question-search'), loadBank: loadQuestionBank, practice: practiceLocalQuestion });
  $('ics-ink-surface').addEventListener('input', function () { aiGrader.stop(); });
  $('ics-ink-surface').addEventListener('click', function (event) { if (event.target.closest('[data-choice],[data-composite-choice],[data-blank-choice],#ics-show-answer,#ics-submit')) aiGrader.stop(); });
  function exportPaper(load) {
    window.ICSPaperExport.open(load, { renderContent: renderContent, renderSolution: renderSolution, contract: contract,
      source: function (q) { return [paperFor(q).displayName, q.number.display, issueTypeLabel(q.type)].join(' · '); } });
  }
  const favoritesPanel = window.ICSFavorites.mount({ host: $('ics-favorites'), store: favorites,
    loadBank: loadQuestionBank, isPublished: isPublishedQuestion, collection: contract.paperCollection,
    exportPaper: exportPaper, practice: practiceLocalQuestion, changed: refreshFavorites });
  function renderFavoriteButton() {
    const question = state.questions[state.index], saved = question && favorites.has(question.id);
    ui.favorite.textContent = saved ? '已收藏 · 取消收藏' : '收藏题目';
    ui.favorite.setAttribute('aria-pressed', String(Boolean(saved)));
    ui.favoriteStatus.textContent = !favorites.snapshot().persistent
      ? '存储不可用，部分收藏仅在当前页面临时保留。' : '';
  }
  function refreshFavorites() {
    favoritesPanel.refresh(); renderFavoriteButton(); renderPracticeHistory();
  }
  function toggleFavorite(id) {
    if (!id) return;
    if (favorites.has(id)) {
      const result = favorites.remove([id]); refreshFavorites();
      if (result.failedIds.length) {
        ui.favoriteStatus.textContent = '取消收藏失败，仍保留，请检查浏览器存储设置后重试。';
        ui.historyDeleteStatus.textContent = ui.favoriteStatus.textContent;
      }
    } else { favorites.add([id]); refreshFavorites(); }
  }
  $('ics-export-paper').addEventListener('click', function () {
    try {
      const paper = state.papers.find(function (item) { return item.id === ui.paper.value; });
      if (!paper) throw new Error('请先选择试卷或章节。');
      exportPaper(async function () {
        const bank = await loadQuestionBank();
        return { paper: paper, questions: window.ICSCommunityPapers.resolveQuestions(paper.questionIds, bank) };
      });
    } catch (error) { showSetupError(error.message); }
  });
  const community = window.ICSCommunityPapers.create({
    host: $('ics-community'), loadBank: loadQuestionBank, isPublished: isPublishedQuestion,
    collection: contract.paperCollection, visitorId: visitorId, typeset: typeset,
    history: function () { attemptCounts.refresh(); return attemptCounts.history(); }, exportPaper: exportPaper,
    favorites: function () { favorites.refresh(); return new Set(favorites.list().map(function (item) { return item.id; })); },
    renderPreview: function (q) {
      function unit(item) {
        return renderContent(item.stem) + (item.options ? '<ol>' + item.options.map(function (option) {
          return '<li>' + renderContent(option.content) + '</li>';
        }).join('') + '</ol>' : '');
      }
      return unit(q) + (q.parts || []).map(function (part) { return '<section><h4>' + escapeHtml(part.number.display) + '</h4>' + unit(part) + '</section>'; }).join('');
    },
    start: function (paper, questions) {
      state.communityPaper = paper;
      try { history.replaceState(null, '', window.ICSCommunityPapers.shareUrl(paper.id, location.href)); } catch (_) { /* Sharing still works without address-bar updates. */ }
      state.questions = questions; state.index = 0; state.score = 0; state.records = []; state.drafts = [];
      $('ics-question-map').open = !window.matchMedia('(max-width: 720px)').matches;
      ui.setup.hidden = true; ui.result.hidden = true; ui.quiz.hidden = false;
      renderQuestion();
    },
  });
  window.ICSCommunityAgent.mount(community);
  $('ics-community-share').addEventListener('click', function (event) {
    if (state.communityPaper) community.share(state.communityPaper.id, event.currentTarget);
  });
  $('ics-paper-kind').addEventListener('click', function (event) {
    const button = event.target.closest('[data-paper-kind]');
    if (!button) return;
    paperKind = button.dataset.paperKind;
    $('ics-paper-kind').querySelectorAll('button').forEach(function (item) { item.setAttribute('aria-pressed', String(item === button)); });
    updateModeUi();
  });
  function renderLocalAttempts() {
    const value = attemptCounts.snapshot();
    ui.localAttempts.textContent = value.count.toLocaleString('zh-CN');
    ui.localAttemptNote.textContent = value.persistent
      ? '重复练习计次，跳过或直接看答案不计入；仅保存在本浏览器。'
      : '浏览器存储不可用，部分次数仅在当前页面临时保留。';
    renderPracticeHistory();
  }

  function renderPracticeHistory() {
    const records = attemptCounts.history();
    ui.historyCount.textContent = records.length.toLocaleString('zh-CN') + ' 次';
    const existingIds = new Set(records.map(function (record) { return record.attemptId; }));
    state.historySelected.forEach(function (id) { if (!existingIds.has(id)) state.historySelected.delete(id); });
    if (!ui.practiceHistory.open) return;
    const filtered = records.filter(function (record) {
      return (!ui.historyWrongOnly.checked || record.points < 1) && (!ui.historyFavoritesOnly.checked || favorites.has(record.questionId));
    });
    const legacyCount = Math.max(0, attemptCounts.snapshot().count - records.length);
    ui.historyStatus.textContent = (filtered.length ? '显示 ' + Math.min(filtered.length, state.historyLimit) + ' / ' + filtered.length + ' 次作答。'
      : ui.historyFavoritesOnly.checked ? '暂无符合筛选的收藏题目记录。' : ui.historyWrongOnly.checked ? '暂无错题记录。' : '暂无作答记录，完成判分后会自动保存。') +
      ' 部分正确及自评“需要复习”也计为错题，跳过不计入。' +
      (legacyCount ? ' 此前 ' + legacyCount + ' 次作答只有累计次数，无法补回历史详情。' : '') +
      (!attemptCounts.snapshot().persistent ? ' 存储不可用，部分记录仅在当前页面临时保留。' : '') +
      (records.length && !state.historyQuestions ? ' 正在加载题目定位信息…' : '');
    ui.historyMore.hidden = filtered.length <= state.historyLimit;
    ui.historyList.innerHTML = filtered.slice(0, state.historyLimit).map(function (record) {
      const question = state.historyQuestions && state.historyQuestions.get(record.questionId);
      const paper = question && paperFor(question);
      const name = question ? [paper && paper.displayName, question.number.display, moduleTitle(question)].filter(Boolean).join(' · ') : record.questionId;
      const result = record.points === 1 ? '正确' : record.points === 0 ? '错误' : '部分正确';
      const revised = question && record.revision !== question.revision;
      return '<article class="ics-history-item"><div class="ics-history-item-head"><label class="ics-history-select">' +
        '<input type="checkbox" data-history-select="' + escapeHtml(record.attemptId) + '" aria-label="' +
        escapeHtml('选择记录：' + name + '，' + formatIssueTime(record.answeredAt)) + '"><strong>' + escapeHtml(name) + '</strong></label>' +
        '<span class="ics-history-result ' + (record.points === 1 ? 'correct' : 'incorrect') + '">' + result + ' · ' + record.points + ' 分</span></div>' +
        '<p class="ics-history-note"><time datetime="' + escapeHtml(record.answeredAt) + '">' + escapeHtml(formatIssueTime(record.answeredAt)) +
        '</time> · ' + (record.mode === 'auto' ? '自动核对' : record.mode === 'mixed' ? '自动核对＋自评' : '自评') +
        (revised ? ' · 题目已更新，重练使用最新版本' : '') + '</p>' +
        '<details class="ics-history-answer"><summary>当时的回答</summary><p>' + escapeHtml(record.answer || '查看参考答案后自评') + '</p></details>' +
        '<button class="ics-secondary" type="button" data-history-question="' + escapeHtml(record.questionId) + '"' +
        (question ? '' : ' disabled') + '>' + (question ? '再练一次' : state.historyQuestions ? '题目已下架或不在当前题库' : '正在加载题目…') + '</button> ' +
        '<button class="ics-secondary" type="button" data-history-favorite="' + escapeHtml(record.questionId) + '" aria-pressed="' + favorites.has(record.questionId) + '"' +
        (question ? '' : ' disabled') + '>' + (favorites.has(record.questionId) ? '已收藏 · 取消收藏' : '收藏题目') + '</button></article>';
    }).join('');
    updateHistorySelection();
  }

  function updateHistorySelection() {
    const controls = Array.from(ui.historyList.querySelectorAll('[data-history-select]'));
    const visibleIds = new Set(controls.map(function (control) { return control.dataset.historySelect; }));
    // Never delete records hidden by a filter or displaced beyond the page limit.
    state.historySelected.forEach(function (id) { if (!visibleIds.has(id)) state.historySelected.delete(id); });
    controls.forEach(function (control) {
      control.checked = state.historySelected.has(control.dataset.historySelect);
      control.closest('.ics-history-item').classList.toggle('is-selected', control.checked);
    });
    const count = state.historySelected.size;
    ui.historySelectedCount.textContent = '已选 ' + count + ' 条';
    ui.historySelectAll.disabled = controls.length === 0;
    ui.historySelectAll.checked = count > 0 && count === controls.length;
    ui.historySelectAll.indeterminate = count > 0 && count < controls.length;
    ui.historyClearSelection.disabled = count === 0;
    ui.historyDelete.disabled = count === 0;
    ui.historyFavorite.disabled = !attemptCounts.history().some(function (record) {
      return state.historySelected.has(record.attemptId) && state.historyQuestions && state.historyQuestions.has(record.questionId);
    });
  }

  function deleteSelectedHistory() {
    const ids = Array.from(state.historySelected);
    if (!ids.length || !window.confirm('删除选中的 ' + ids.length + ' 条本地作答记录？删除后无法恢复，本浏览器累计作答次数也会相应减少。\n不会影响全站统计、熟知标记或本次练习成绩。')) return;
    const result = attemptCounts.remove(ids);
    result.removedIds.forEach(function (id) { state.historySelected.delete(id); });
    renderLocalAttempts();
    ui.historyDeleteStatus.textContent = (result.removedIds.length ? '已删除 ' + result.removedIds.length + ' 条本地记录。' : '没有记录被删除。') +
      (result.failedIds.length ? ' 有 ' + result.failedIds.length + ' 条删除失败，记录仍保留，请检查浏览器存储权限后重试。' : '');
    const focusTarget = !ui.historyDelete.disabled ? ui.historyDelete : !ui.historySelectAll.disabled ? ui.historySelectAll : ui.practiceHistory.querySelector('summary');
    focusTarget.focus({ preventScroll: true });
  }

  async function loadPracticeHistory() {
    attemptCounts.refresh(); renderLocalAttempts();
    if (!state.catalog) { ui.historyStatus.textContent = '题库尚在加载，请稍后重新展开。'; return; }
    try {
      const questions = await loadQuestionBank();
      state.historyQuestions = new Map(questions.map(function (question) { return [question.id, question]; }));
      renderPracticeHistory();
    } catch (_) { ui.historyStatus.textContent = '题目定位加载失败；本地记录仍保留，收起后重新展开可重试。'; }
  }

  function retryHistoryQuestion(questionId) {
    const question = state.historyQuestions && state.historyQuestions.get(questionId);
    if (!question) return;
    practiceLocalQuestion(question);
  }

  function practiceLocalQuestion(question) {
    // Keep an ongoing quiz and its drafts intact. A retry is a fresh, appended
    // instance, not a mutation of the previous graded record.
    if (!ui.quiz.hidden || !ui.result.hidden) {
      saveQuestionDraft();
      state.questions.push(question);
      state.index = state.questions.length - 1;
    } else {
      state.communityPaper = null;
      clearCommunityLink();
      state.questions = [question]; state.index = 0; state.score = 0; state.records = []; state.drafts = [];
    }
    ui.setup.hidden = true; ui.result.hidden = true; ui.quiz.hidden = false;
    renderQuestion();
    window.scrollTo({ top: ui.quiz.offsetTop - 20, behavior: 'smooth' });
  }

  function applySiteStatsChange(rows, payload) {
    if (payload.eventType === 'DELETE') rows.delete(payload.old.question_id);
    else if (payload.new && payload.new.question_id) rows.set(payload.new.question_id, payload.new);
  }

  function renderSiteAttempts() {
    if (!state.siteStatsLoaded) return;
    const total = Array.from(state.siteStats.values()).reduce(function (sum, row) {
      return sum + Number(row.total_answers || 0);
    }, 0);
    ui.siteAttempts.textContent = total.toLocaleString('zh-CN');
  }

  function loadSiteAttempts() {
    if (state.siteStatsLoad) return state.siteStatsLoad;
    if (!state.supabase) {
      ui.siteAttemptNote.textContent = '统计服务暂不可用；同一浏览器、同一道题只计一次。';
      return Promise.resolve();
    }
    state.siteStatsChanges = [];
    state.siteStatsLoad = Promise.resolve().then(async function () {
      try {
        const rows = new Map();
        const pageSize = 500;
        // PostgREST limits rows per response: sum every page, including questions
        // since withdrawn from publication, rather than just the current pool.
        for (let start = 0; ; start += pageSize) {
          const result = await state.supabase.from('ics_question_stats')
            .select('question_id,total_answers,correct_answers').order('question_id').range(start, start + pageSize - 1);
          if (result.error) throw result.error;
          (result.data || []).forEach(function (row) { rows.set(row.question_id, row); });
          if (!result.data || result.data.length < pageSize) break;
        }
        state.siteStatsChanges.forEach(function (payload) { applySiteStatsChange(rows, payload); });
        state.siteStats = rows;
        state.siteStatsLoaded = true;
        state.siteStatsLoadedAt = Date.now();
        renderSiteAttempts();
        ui.siteAttemptNote.textContent = '同一浏览器、同一道题只计一次；数据来自 Supabase。';
        return true;
      } catch (_) {
        ui.siteAttemptNote.textContent = state.siteStatsLoaded
          ? '更新暂时失败，显示上次读到的累计数据。'
          : '全站统计暂不可用，请联网后重试。';
        return false;
      } finally {
        state.siteStatsLoad = null;
        state.siteStatsChanges = [];
      }
    });
    return state.siteStatsLoad;
  }

  function startSiteStatsSubscription() {
    if (!state.supabase) { loadSiteAttempts(); return; }
    state.siteStatsChannel = state.supabase.channel('ics-site-attempts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ics_question_stats' }, function (payload) {
        if (state.siteStatsLoad) state.siteStatsChanges.push(payload);
        applySiteStatsChange(state.siteStats, payload);
        renderSiteAttempts();
      }).subscribe(function (status) {
        if (status === 'SUBSCRIBED') loadSiteAttempts();
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          ui.siteAttemptNote.textContent = '实时连接中断；返回页面时会重新读取统计。';
        }
      });
    loadSiteAttempts();
  }
  function loadMastery() {
    try {
      const saved = JSON.parse(localStorage.getItem(MASTERY_KEY) || 'null');
      state.mastered = new Set(saved && saved.version === 1 && Array.isArray(saved.questionIds)
        ? saved.questionIds.filter(function (id) { return typeof id === 'string' && /^q-[a-f0-9]{8,64}$/.test(id); }) : []);
    } catch (_) {
      state.mastered = new Set();
      state.masteryPersistent = false;
    }
  }

  function renderMastery() {
    const question = state.questions[state.index];
    const mastered = question && state.mastered.has(question.id);
    ui.mastery.textContent = mastered ? '已熟知 · 取消标记' : '标记熟知';
    ui.mastery.setAttribute('aria-pressed', mastered ? 'true' : 'false');
    ui.masteryStatus.textContent = !state.masteryPersistent
      ? '浏览器存储不可用，本次标记可能无法在刷新后保留。'
      : mastered ? '已保存，后续模块随机不再抽到本题。' : '';
    ui.masteryNote.textContent = state.masteryPersistent
      ? '熟知进度仅保存在当前浏览器；模块随机跳过已熟知的题，高错题练习可选择跳过，整卷和模块全练仍保留。'
      : '浏览器存储不可用或数据损坏；当前熟知进度仅临时保留，建议检查浏览器存储设置。';
    if (!state.catalog) return;
    const sources = selectedSourceCollections();
    const publishedIds = new Set(state.papers.filter(function (paper) {
      return sources.includes(contract.paperCollection(paper));
    }).flatMap(function (paper) { return paper.questionIds; }));
    ui.modules.querySelectorAll('[data-module-progress]').forEach(function (container) {
      const module = state.catalog.modules.find(function (item) { return item.id === container.dataset.moduleProgress; });
      const ids = module.questionIds.filter(function (id) { return publishedIds.has(id); });
      const count = ids.filter(function (id) { return state.mastered.has(id); }).length;
      container.querySelector('small').textContent = ids.length + ' 道题 · 已熟知 ' + count + ' / ' + ids.length;
      const progress = container.querySelector('progress');
      progress.max = Math.max(1, ids.length); progress.value = count;
      progress.setAttribute('aria-label', module.title + '：已熟知 ' + count + ' / ' + ids.length + ' 道');
    });
  }

  function toggleMastery() {
    const question = state.questions[state.index];
    if (!question) return;
    if (state.mastered.has(question.id)) state.mastered.delete(question.id);
    else state.mastered.add(question.id);
    try {
      localStorage.setItem(MASTERY_KEY, JSON.stringify({ version: 1, questionIds: Array.from(state.mastered).sort() }));
      state.masteryPersistent = true;
    } catch (_) { state.masteryPersistent = false; }
    renderMastery();
  }
  const PUBLISHED_QUESTION_KINDS = new Set([
    'single-choice', 'multiple-choice', 'fill', 'short-answer', 'composite',
  ]);
  function createMarkdownRenderer(breaks) {
    if (!window.markdownit) return null;
    const rendererInstance = window.markdownit({ html: false, linkify: true, breaks: breaks });
    const defaultImage = rendererInstance.renderer.rules.image || function (tokens, index, options, env, renderer) {
      return renderer.renderToken(tokens, index, options);
    };
    rendererInstance.renderer.rules.image = function (tokens, index, options, env, renderer) {
      const token = tokens[index];
      const source = String(token.attrGet('src') || '').replace(/\\/g, '/');
      const asset = source.replace(/^(?:\.\.\/)+(?=assets\/)/, '');
      if (asset.startsWith('assets/')) token.attrSet('src', './web-data/' + asset);
      // 页面同时只展示一道题，题面图片应立即加载；lazy + content-visibility 会让
      // 部分浏览器长时间保留空白占位。
      token.attrSet('loading', 'eager');
      token.attrSet('decoding', 'async');
      token.attrSet('fetchpriority', 'high');
      token.attrSet('data-ics-question-image', '');
      return defaultImage(tokens, index, options, env, renderer);
    };
    return rendererInstance;
  }
  const md = createMarkdownRenderer(false);

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isPublishedQuestion(question) {
    return question.schemaVersion === contract.VERSION && question.publication.state === 'published' &&
      PUBLISHED_QUESTION_KINDS.has(question.type);
  }

  // Only authored Markdown is rendered. No content rewriting, type guessing or answer extraction.
  function renderContent(content) {
    return window.ICSSecurity.sanitizeHtml(md ? md.render(content.text) : '<pre>' + escapeHtml(content.text) + '</pre>');
  }

  function paperFor(question) { return state.papers.find(function (paper) { return paper.id === question.paperId; }); }
  function moduleTitle(question) {
    return state.catalog.modules.filter(function (module) {
      return question.classification.moduleIds.includes(module.id);
    }).map(function (module) { return module.title; }).join(' / ');
  }

  function loadQuestionBank() {
    if (!state.bankPromise) state.bankPromise = fetchJson('./web-data/' + state.catalog.questionsFile).then(function (payload) {
      contract.assertVersion(payload);
      payload.questions.forEach(contract.assertVersion);
      return payload.questions;
    }).catch(function (error) { state.bankPromise = null; throw error; });
    return state.bankPromise;
  }

  function typeset(element) {
    if (!window.MathJax || !window.MathJax.typesetPromise) return;
    if (window.MathJax.typesetClear) window.MathJax.typesetClear([element]);
    window.MathJax.typesetPromise([element]).catch(function () {});
  }

  async function fetchJson(url) {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error('读取失败（HTTP ' + response.status + '）');
    return response.json();
  }

  function quizMode() {
    const selected = ui.modePicker.querySelector('input:checked');
    return selected ? selected.value : 'random';
  }

  function visitorId() {
    const key = 'ics-quiz-visitor-id';
    try {
      let value = localStorage.getItem(key);
      if (!value) {
        value = crypto.randomUUID();
        localStorage.setItem(key, value);
      }
      return value;
    } catch (_) {
      if (!state.fallbackVisitorId) state.fallbackVisitorId = crypto.randomUUID();
      return state.fallbackVisitorId;
    }
  }

  function initSupabase() {
    const url = app.dataset.supabaseUrl;
    const key = app.dataset.supabaseKey;
    if (!url || !key || !window.supabase || !window.supabase.createClient) return;
    state.supabase = window.supabase.createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  function issueTypeLabel(kind) {
    return {
      'single-choice': '单选题', 'multiple-choice': '多选题', fill: '填空题',
      'short-answer': '简答题', composite: '复合题', choice: '选择题', legacy: '题型待确认',
    }[kind] || '题型待确认';
  }

  function formatIssueTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).format(date);
  }

  function renderIssueBoard() {
    const rows = state.reportedIssues;
    ui.issueCount.textContent = rows.length ? rows.length + ' 道待复核' : '暂无报告';
    if (!rows.length) {
      ui.issueList.innerHTML = '';
      if (!ui.issueBoardStatus.textContent) ui.issueBoardStatus.textContent = '目前没有同学报告题目问题。';
      return;
    }
    ui.issueBoardStatus.textContent = state.issueIndexLoaded ? '' : '展开后将加载题目定位信息。';
    ui.issueList.innerHTML = rows.map(function (row) {
      const question = state.issueQuestionIndex.get(row.question_id);
      const meta = question
        ? [issueTypeLabel(question.kind), question.moduleTitle, question.exam, question.questionNo]
          .filter(Boolean).map(escapeHtml).join(' · ')
        : '题目定位信息尚未加载';
      const latest = formatIssueTime(row.last_reported_at);
      const messages = state.issueMessages.filter(function (message) { return message.question_id === row.question_id; });
      const messageHtml = messages.map(function (message) {
        return '<blockquote class="ics-public-issue-message"><small>问题说明 · ' + escapeHtml(formatIssueTime(message.reported_at)) +
          '</small><p>' + escapeHtml(message.message) + '</p></blockquote>';
      }).join('');
      return '<article class="ics-issue-item">' +
        '<div class="ics-issue-item-main"><div class="ics-issue-item-head">' +
        '<code>' + escapeHtml(row.question_id) + '</code>' +
        '<button class="ics-issue-copy" type="button" data-copy-question-id="' + escapeHtml(row.question_id) + '">复制 ID</button>' +
        '</div><p class="ics-issue-item-meta">' + meta + (latest ? '<br>最近报告：' + escapeHtml(latest) : '') + '</p>' + messageHtml + '</div>' +
        '<span class="ics-issue-item-stats">' + Number(row.report_count || 0) + ' 人报告</span></article>';
    }).join('');
  }

  async function ensureIssueQuestionIndex() {
    if (state.issueIndexLoaded || !state.catalog) return;
    ui.issueBoardStatus.textContent = '正在读取题目定位信息…';
    const questions = await loadQuestionBank();
    questions.forEach(function (question) {
      const paper = paperFor(question);
      const meta = { kind: question.type, moduleTitle: moduleTitle(question),
        exam: paper ? paper.displayName : '', questionNo: question.number.display };
      state.issueQuestionIndex.set(question.id, meta);
      (question.sources || []).forEach(function (source) {
        if (source.legacyId) state.issueQuestionIndex.set(source.legacyId, meta);
      });
      (question.parts || []).forEach(function (part) {
        const partMeta = Object.assign({}, meta, { kind: part.type, questionNo: part.number.display });
        state.issueQuestionIndex.set(part.id, partMeta);
        part.sources.forEach(function (source) {
          if (source.legacyId) state.issueQuestionIndex.set(source.legacyId, partMeta);
        });
      });
    });
    state.issueIndexLoaded = true;
    renderIssueBoard();
  }

  async function loadReportedIssues() {
    if (!state.supabase) {
      ui.issueCount.textContent = '尚未连接';
      ui.issueBoardStatus.textContent = '问题上报数据库尚未连接。';
      return;
    }
    const result = await state.supabase.from('ics_question_issue_reports')
      .select('question_id,report_count,first_reported_at,last_reported_at')
      .order('last_reported_at', { ascending: false });
    if (result.error) {
      ui.issueCount.textContent = '尚未初始化';
      ui.issueBoardStatus.textContent = '问题上报功能尚未完成数据库初始化。';
      return;
    }
    state.reportedIssues = result.data || [];
    renderIssueBoard();
    if (ui.issueBoard.open) await Promise.all([ensureIssueQuestionIndex(), loadIssueMessages()]);
  }

  async function loadIssueMessages() {
    if (!state.supabase || !ui.issueBoard.open) return;
    const load = ++state.issueMessageLoad;
    const messages = [];
    try {
      for (let start = 0; ; start += 500) {
        const result = await state.supabase.from('ics_question_issue_messages')
          .select('id,question_id,message,reported_at')
          .order('reported_at', { ascending: false }).order('id', { ascending: true }).range(start, start + 499);
        if (result.error) throw new Error('无法读取问题说明');
        messages.push.apply(messages, result.data || []);
        if (!result.data || result.data.length < 500) break;
      }
      if (load !== state.issueMessageLoad) return;
      state.issueMessages = messages;
      ui.issueMessageStatus.textContent = '';
      renderIssueBoard();
    } catch (_) {
      if (load !== state.issueMessageLoad) return;
      state.issueMessages = [];
      ui.issueMessageStatus.textContent = '问题说明暂时无法读取；报告列表仍可查看。';
      renderIssueBoard();
    }
  }

  function startIssueSubscription() {
    if (!state.supabase) return;
    if (state.issueChannel) state.supabase.removeChannel(state.issueChannel);
    state.issueChannel = state.supabase.channel('ics-question-issue-board')
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'ics_question_issue_reports',
      }, function () {
        clearTimeout(state.issueReloadTimer);
        state.issueReloadTimer = setTimeout(function () { loadReportedIssues().catch(function () {}); }, 120);
      })
      .subscribe();
  }

  function closeIssueForm() {
    if (state.issueFormQuestionId) state.issueDrafts.set(state.issueFormQuestionId, ui.issueMessage.value);
    state.issueFormQuestionId = '';
    ui.issueForm.hidden = true;
    ui.reportIssue.setAttribute('aria-expanded', 'false');
  }

  function openIssueForm() {
    const question = state.questions[state.index];
    if (!question || state.reportedThisSession.has(question.id) || state.reportingQuestions.has(question.id)) return;
    if (!ui.issueForm.hidden) { closeIssueForm(); return; }
    state.issueFormQuestionId = question.id;
    ui.issueMessage.value = state.issueDrafts.get(question.id) || '';
    ui.issueMessage.disabled = false;
    ui.issueCancel.disabled = false;
    ui.issueForm.hidden = false;
    ui.reportIssue.setAttribute('aria-expanded', 'true');
    ui.issueMessage.focus();
  }

  async function reportCurrentIssue(event) {
    event.preventDefault();
    const question = state.questions[state.index];
    if (!question || state.issueFormQuestionId !== question.id || state.reportedThisSession.has(question.id) || state.reportingQuestions.has(question.id)) return;
    const message = ui.issueMessage.value.trim();
    if (message.length > 1000) { ui.reportStatus.textContent = '问题说明不能超过 1000 字。'; return; }
    state.issueDrafts.set(question.id, ui.issueMessage.value);
    state.reportingQuestions.add(question.id);
    ui.reportIssue.disabled = true;
    ui.reportIssue.textContent = '正在提交…';
    ui.issueSend.disabled = true;
    ui.issueMessage.disabled = true;
    ui.issueCancel.disabled = true;
    ui.reportStatus.textContent = '';
    try {
      if (!state.supabase) throw new Error('问题上报服务尚未连接。');
      const args = { p_question_id: question.id, p_visitor_id: visitorId() };
      let result = await state.supabase.rpc('report_ics_question_issue_with_message', Object.assign({ p_message: message }, args));
      const missingRpc = result.error && ['PGRST202', '42883'].includes(result.error.code);
      if (missingRpc && !message) result = await state.supabase.rpc('report_ics_question_issue', args);
      else if (missingRpc) throw new Error('带说明的上报尚未启用，请等待维护者执行数据库升级；说明已在本次页面内保留。');
      if (result.error) throw new Error(result.error.message);
      state.reportedThisSession.add(question.id);
      state.issueDrafts.delete(question.id);
      if (state.questions[state.index] && state.questions[state.index].id === question.id) {
        closeIssueForm();
        state.issueDrafts.delete(question.id);
        ui.reportIssue.textContent = '已报告，感谢反馈';
        ui.reportStatus.textContent = message ? '报告已提交，问题说明将公开展示在待复核列表。' : '题目 ID：' + question.id;
      }
      await loadReportedIssues().catch(function () {});
    } catch (error) {
      if (state.questions[state.index] && state.questions[state.index].id === question.id) {
        ui.reportIssue.disabled = false;
        ui.reportIssue.textContent = '反馈问题';
        ui.reportStatus.textContent = '提交失败：' + error.message;
      }
    } finally {
      state.reportingQuestions.delete(question.id);
      ui.issueSend.disabled = false;
      if (state.issueFormQuestionId === question.id || !state.issueFormQuestionId) {
        ui.issueMessage.disabled = false;
        ui.issueCancel.disabled = false;
      }
    }
  }

  function emptyStats(questionId) {
    return { question_id: questionId, total_answers: 0, correct_answers: 0, option_counts: {} };
  }

  function stopStatsSubscription() {
    if (state.supabase && state.statsChannel) state.supabase.removeChannel(state.statsChannel);
    state.statsChannel = null;
  }

  function renderLiveStats() {
    if (!state.statsRevealed) return;
    const stats = state.currentStats || emptyStats(state.statsQuestionId);
    const total = Number(stats.total_answers || 0);
    const correct = Number(stats.correct_answers || 0);
    const rate = total ? Math.round((correct / total) * 100) : 0;
    const counts = stats.option_counts || {};
    ui.liveStats.hidden = false;
    ui.statsSummary.textContent = total
      ? total + ' 人作答 · 正确率 ' + rate + '%'
      : '还没有作答记录，你是第一个';

    const choices = Array.from(ui.choiceList.querySelectorAll('[data-choice]'));
    ui.statsOptions.innerHTML = choices.map(function (button) {
      const option = button.dataset.choice;
      const count = Number(counts[option] || 0);
      const percent = total ? Math.round((count / total) * 100) : 0;
      return '<div class="ics-stats-row"><span class="ics-stats-key">' + option + '</span>' +
        '<span class="ics-stats-bar"><i style="width:' + percent + '%"></i></span>' +
        '<span class="ics-stats-value">' + count + ' 人 · ' + percent + '%</span></div>';
    }).join('');
    ui.statsNote.textContent = choices.length
      ? '多选题各选项比例之和可能超过 100%。统计会在其他同学提交后自动更新。'
      : '本题暂无选项分布；正确率包含自动核对与自评结果。';
  }

  async function loadQuestionStats(questionId) {
    stopStatsSubscription();
    state.statsQuestionId = questionId;
    state.currentStats = emptyStats(questionId);
    state.statsRevealed = false;
    ui.liveStats.hidden = true;
    ui.statsOptions.innerHTML = '';
    if (!state.supabase) return;

    const result = await state.supabase.from('ics_question_stats')
      .select('question_id,total_answers,correct_answers,option_counts,updated_at')
      .eq('question_id', questionId).maybeSingle();
    if (state.statsQuestionId !== questionId) return;
    if (!result.error && result.data) state.currentStats = result.data;
    renderLiveStats();

    state.statsChannel = state.supabase.channel('ics-question-' + questionId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'ics_question_stats', filter: 'question_id=eq.' + questionId,
      }, function (payload) {
        if (state.statsQuestionId !== questionId || !payload.new) return;
        state.currentStats = payload.new;
        renderLiveStats();
      })
      .subscribe();
  }

  async function recordRemoteStats(question, isCorrect) {
    state.statsRevealed = true;
    renderLiveStats();
    if (!state.supabase) {
      ui.statsSummary.textContent = '统计服务尚未配置';
      ui.statsOptions.innerHTML = '';
      ui.liveDot.classList.add('offline');
      ui.statsNote.textContent = '统计数据库尚未完成初始化；运行项目中的 Supabase SQL 后即可启用。';
      return;
    }
    const selected = state.currentMode === 'choice'
      ? String(ui.answer.value || '').match(/[A-H]/g) || []
      : [];
    const result = await state.supabase.rpc('record_ics_answer', {
      p_question_id: question.id,
      p_visitor_id: visitorId(),
      p_selected_options: selected,
      p_is_correct: Boolean(isCorrect),
    });
    if (!result.error) {
      const saved = Array.isArray(result.data) ? result.data[0] : result.data;
      if (saved) {
        const change = { eventType: 'UPDATE', new: saved };
        if (state.siteStatsLoad) state.siteStatsChanges.push(change);
        applySiteStatsChange(state.siteStats, change);
        renderSiteAttempts();
      }
    }
    if (state.statsQuestionId !== question.id) return;
    if (result.error) {
      ui.statsSummary.textContent = '统计服务尚未初始化';
      ui.statsOptions.innerHTML = '';
      ui.liveDot.classList.add('offline');
      ui.statsNote.textContent = '统计暂时无法提交：' + result.error.message;
      return;
    }
    const row = Array.isArray(result.data) ? result.data[0] : result.data;
    if (row) state.currentStats = row;
    ui.liveDot.classList.remove('offline');
    renderLiveStats();
  }

  function renderFillQuestion(content, partIndex) {
    const spans = contract.blankSpans(content);
    if (!spans.length) return renderContent(content) +
      '<p class="ics-composite-note">本题声明为填空题，但空位尚待人工标注；暂时查看参考答案后自评。</p>';
    let prefix = 'ICSBLANKTOKEN';
    while (content.text.includes(prefix)) prefix += 'X';
    let cursor = 0, markdown = '';
    spans.forEach(function (span, index) {
      markdown += content.text.slice(cursor, span.start) + prefix + index + 'END';
      cursor = span.end;
    });
    markdown += content.text.slice(cursor);
    let html = renderContent({ text: markdown });
    spans.forEach(function (span, index) {
      const blank = span.blank;
      const label = (blank.label || ('第 ' + (index + 1) + ' 空')) + (blank.prefix === '0x' ? '，十六进制，0x 已给出，仅填后面的数字' : '');
      const attributes = 'class="ics-blank-input" name="blank-' + (partIndex == null ? 'root' : partIndex) + '-' + index + '" ' +
        'data-blank-id="' + escapeHtml(blank.id) + '" data-blank-scope="' + (partIndex == null ? 'root' : partIndex) + '" ' +
        'data-width="' + escapeHtml(blank.width) + '" form="ics-answer-form" aria-label="' + escapeHtml(label) +
        '" autocomplete="off"' + (blank.prefix === '0x' ? ' data-prefix="0x" spellcheck="false" autocapitalize="none" inputmode="text" placeholder="十六进制"' : '');
      let control;
      if (!blank.input) {
        control = '<input ' + attributes + ' required>';
      } else if (!blank.input.multiple) {
        control = '<select ' + attributes + ' required><option value="">请选择…</option>' +
          blank.input.options.map(function (option) {
            return '<option value="' + escapeHtml(option.value) + '">' + escapeHtml(option.label) + '</option>';
          }).join('') + '</select>';
      } else {
        const menuId = 'blank-menu-' + (partIndex == null ? 'root' : partIndex) + '-' + index;
        control = '<input type="hidden" ' + attributes + ' data-multiple="true">' +
          '<button type="button" class="ics-blank-toggle" data-blank-toggle aria-haspopup="dialog" aria-expanded="false" ' +
          'aria-controls="' + menuId + '" aria-label="' + escapeHtml(label) + '，可多选">请选择… ▾</button>' +
          '<span class="ics-blank-menu" id="' + menuId + '" role="dialog" aria-label="' + escapeHtml(label) + '，可多选" hidden>' +
          '<span class="ics-blank-menu-hint">可多选</span>' + blank.input.options.map(function (option) {
            return '<label><input type="checkbox" data-blank-option value="' + escapeHtml(option.value) + '"' +
              ((blank.input.exclusiveValues || []).includes(option.value) ? ' data-exclusive="true"' : '') + '> ' +
              '<span>' + escapeHtml(option.label) + '</span></label>';
          }).join('') + '<button type="button" data-blank-close>完成</button></span>';
      }
      const input = '<span class="ics-inline-blank tex2jax_ignore"><span class="ics-blank-number">' + (index + 1) + '</span>' +
        (blank.prefix === '0x' ? '<span class="ics-blank-prefix" aria-hidden="true">0x</span>' : '') + control + '</span>';
      html = html.replace(prefix + index + 'END', function () { return input; });
    });
    return html;
  }

  function readBlankValue(input) {
    if (input.dataset.multiple === 'true') {
      try {
        const value = JSON.parse(input.value || '[]');
        return Array.isArray(value) ? value : [];
      } catch (_) { return []; }
    }
    return input.value;
  }

  function syncBlank(input) {
    if (input.dataset.multiple !== 'true') return;
    const root = input.closest('.ics-inline-blank');
    const selected = readBlankValue(input);
    const labels = [];
    root.querySelectorAll('[data-blank-option]').forEach(function (option) {
      option.checked = selected.includes(option.value);
      option.disabled = input.disabled;
      if (option.checked) labels.push(option.nextElementSibling.textContent);
    });
    const toggle = root.querySelector('[data-blank-toggle]');
    toggle.textContent = (labels.length ? labels.join('、') : '请选择…') + ' ▾';
    toggle.setAttribute('aria-label', input.getAttribute('aria-label') + '，可多选，' + (labels.join('、') || '未选择'));
    toggle.disabled = input.disabled;
    toggle.classList.toggle('missing', input.classList.contains('missing'));
  }

  function blankAnswerText(input) {
    if (input.tagName === 'SELECT') return input.selectedOptions[0].textContent;
    if (input.dataset.prefix === '0x') {
      const digits = input.value.trim().replace(/^0x/i, '');
      return digits ? '0x' + digits : '';
    }
    if (input.dataset.multiple !== 'true') return input.value.trim();
    return Array.from(input.closest('.ics-inline-blank').querySelectorAll('[data-blank-option]:checked'))
      .map(function (option) { return option.nextElementSibling.textContent; }).join('、');
  }

  function focusBlank(input) {
    syncBlank(input);
    (input.dataset.multiple === 'true' ? input.closest('.ics-inline-blank').querySelector('[data-blank-toggle]') : input).focus();
  }

  function closeBlankMenus() {
    ui.questionContent.querySelectorAll('[data-blank-toggle][aria-expanded="true"]').forEach(function (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      document.getElementById(toggle.getAttribute('aria-controls')).hidden = true;
    });
  }

  function disableQuestionControls(root) {
    closeBlankMenus();
    root.querySelectorAll('button, input, select, textarea').forEach(function (control) {
      if (!control.closest('.ics-ai-controls')) control.disabled = true;
    });
  }

  function gradeFillInputs(inputs, solution) {
    const values = {};
    inputs.forEach(function (input) { values[input.dataset.blankId] = readBlankValue(input); });
    return contract.gradeBlanks(values, solution);
  }

  function renderOptions(options, attribute) {
    return options.map(function (option) {
      return '<button class="ics-choice" type="button" ' + attribute + '="' + escapeHtml(option.id) +
        '" aria-pressed="false"><span class="ics-choice-key">' + escapeHtml(option.id) + '</span>' +
        '<span class="ics-choice-content post-content">' + renderContent(option.content) + '</span></button>';
    }).join('');
  }

  function renderShortAnswer(scope) {
    const id = 'ics-short-answer-' + scope;
    return '<div class="ics-short-answer"><label for="' + id + '">我的回答（选填）</label>' +
      '<textarea id="' + id + '" data-short-answer="' + scope + '" rows="6" maxlength="10000" ' +
      'aria-describedby="' + id + '-note" placeholder="在这里写下你的分析、计算过程或结论。"></textarea>' +
      '<p id="' + id + '-note" class="ics-composite-note">切题保留本次页面内的草稿，刷新会清除未完成的草稿。可配置 API 评测，或自行向本地 MCP Agent 请求批阅；仍由你确认自评，不会自动计分。最多 10,000 字符。</p></div>';
  }

  function renderCompositeQuestion(question) {
    const context = renderContent(question.stem);
    return (context.trim() ? '<div class="ics-composite-context">' + context + '</div>' : '') + question.parts.map(function (part, index) {
      let body = part.type === 'fill' ? renderFillQuestion(part.stem, index) : renderContent(part.stem);
      if (part.type === 'single-choice' || part.type === 'multiple-choice') {
        body += '<div class="ics-composite-choices" data-part-index="' + index + '" data-multiple="' +
          (part.type === 'multiple-choice') + '">' + renderOptions(part.options, 'data-composite-choice') + '</div>';
      } else if (part.type === 'short-answer') {
        body += renderShortAnswer(index);
      }
      if (part.solution.state !== 'available') body += '<p class="ics-composite-note">本小问答案待复核，不计分。</p>';
      return '<section class="ics-composite-part" data-composite-part="' + index + '" data-mcp-part-id="' + escapeHtml(part.id) + '"><header><h3>' +
        escapeHtml(part.number.display || ('第 ' + (index + 1) + ' 小问')) + '</h3><span>' +
        issueTypeLabel(part.type) + '</span></header><div class="ics-composite-body">' + body + '</div></section>';
    }).join('');
  }

  function renderSolution(question) {
    const solution = question.solution;
    if (question.type === 'composite') {
      const reference = renderContent(solution.reference);
      return question.parts.map(function (part, index) {
        return '<section class="ics-solution-part"><h4>' +
          escapeHtml(part.number.display || ('第 ' + (index + 1) + ' 小问')) + '</h4>' + renderSolution(part) + '</section>';
      }).join('') + (reference.trim() ? '<div class="ics-solution-context">' + reference + '</div>' : '');
    }
    if (solution.state !== 'available') return '<p>' + escapeHtml(solution.reason || '本题答案待复核，未计分。') + '</p>';
    const key = solution.grading === 'choice'
      ? '<p><strong>正确选项：' + solution.correctOptionIds.map(escapeHtml).join('、') + '</strong></p>' : '';
    const notice = solution.provenance.origin === 'ai-derived'
      ? '<p class="ics-composite-note">此参考答案含 AI 推导，请核对原卷。</p>' : '';
    return key + notice + renderContent(solution.reference);
  }

  function secureShuffle(items) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
      const random = new Uint32Array(1);
      crypto.getRandomValues(random);
      const j = random[0] % (i + 1);
      const temp = out[i]; out[i] = out[j]; out[j] = temp;
    }
    return out;
  }

  function selectedModuleIds() {
    return Array.from(ui.modules.querySelectorAll('input:checked:not(:disabled)')).map(function (input) { return input.value; });
  }

  function selectedSourceCollections() {
    return Array.from(ui.sourcePicker.querySelectorAll('input:checked')).map(function (input) { return input.value; });
  }

  function renderSourceFilters() {
    const sources = selectedSourceCollections();
    const papers = state.papers.filter(function (paper) { return sources.includes(contract.paperCollection(paper)); });
    const questionIds = new Set(papers.flatMap(function (paper) { return paper.questionIds; }));
    const oldBoxes = Array.from(ui.modules.querySelectorAll('input:not(:disabled)'));
    const oldModules = new Set(selectedModuleIds());
    const keepAll = !oldBoxes.length || oldBoxes.every(function (box) { return box.checked; });
    ui.modules.innerHTML = state.catalog.modules.map(function (module) {
      const count = module.questionIds.filter(function (id) { return questionIds.has(id); }).length;
      return '<label class="ics-module-card"><input type="checkbox" value="' + escapeHtml(module.id) + '"' +
        (count && (keepAll || oldModules.has(module.id)) ? ' checked' : '') + (count ? '' : ' disabled') + '>' +
        '<span data-module-progress="' + escapeHtml(module.id) + '"><strong>' + escapeHtml(module.number) + '. ' + escapeHtml(module.title) + '</strong>' +
        '<small>' + count + ' 道题</small><progress max="1" value="0"></progress></span></label>';
    }).join('');
    const examType = ui.examType.value;
    ui.examType.innerHTML = '<option value="">全部类型</option>';
    Array.from(new Set(papers.map(function (paper) { return contract.EXAM_LABELS[paper.examKind]; }))).forEach(function (type) {
      const option = document.createElement('option'); option.value = type; option.textContent = type; ui.examType.appendChild(option);
    });
    if (Array.from(ui.examType.options).some(function (option) { return option.value === examType; })) ui.examType.value = examType;
    const previousPaper = ui.paper.value;
    ui.paper.innerHTML = '<option value="">请选择试卷或章节</option>';
    [['pku-exam', 'PKU 真题'], ['csapp-textbook', 'CSAPP 章节习题']].forEach(function (group) {
      const items = papers.filter(function (paper) { return contract.paperCollection(paper) === group[0]; });
      if (!items.length) return;
      const optgroup = document.createElement('optgroup'); optgroup.label = group[1];
      items.forEach(function (paper) {
        const option = document.createElement('option'); option.value = paper.id;
        option.textContent = paper.displayName + '（' + paper.stats.quizQuestionCount + ' 题）'; optgroup.appendChild(option);
      });
      ui.paper.appendChild(optgroup);
    });
    if (papers.some(function (paper) { return paper.id === previousPaper; })) ui.paper.value = previousPaper;
    const pkuCount = papers.filter(function (paper) { return contract.paperCollection(paper) === 'pku-exam'; }).length;
    const chapterCount = papers.length - pkuCount;
    ui.bankSummary.textContent = questionIds.size + ' 道练习题 · ' + pkuCount + ' 份真题 · ' + chapterCount + ' 章课本习题';
    updateModeUi();
    updatePaperStatus();
    renderMastery();
    if (!sources.length) showSetupError('请至少选择一个题目来源。');
  }

  function updateSelectToggle() {
    const boxes = Array.from(ui.modules.querySelectorAll('input:not(:disabled)'));
    ui.selectToggle.textContent = boxes.length && boxes.every(function (box) { return box.checked; }) ? '取消全选' : '全选';
  }

  function updateModeUi() {
    const mode = quizMode();
    const isExam = mode === 'exam';
    const isAll = mode === 'module-all';
    ui.moduleFieldset.hidden = isExam;
    ui.selectToggle.hidden = isExam || isAll;
    ui.countField.hidden = mode !== 'random' && mode !== 'mistakes';
    ui.examTypeField.hidden = isAll || isExam;
    ui.paperField.hidden = !isExam;
    const isCommunity = isExam && paperKind === 'community';
    ui.favoritesOnly.closest('label').hidden = isCommunity;
    ui.sourcePicker.closest('.ics-scope-row').hidden = isCommunity;
    $('ics-paper-kind').hidden = !isExam;
    ui.sourcePicker.closest('fieldset').hidden = isCommunity;
    ui.paperField.hidden = !isExam || isCommunity;
    ui.start.hidden = isCommunity;
    $('ics-export-paper').hidden = !isExam || isCommunity;
    ui.start.closest('.ics-options').hidden = isCommunity;
    ui.practiceNote.hidden = isCommunity;
    community.show(isCommunity);
    ui.minAttemptsField.hidden = mode !== 'mistakes';
    ui.mistakesRangeField.hidden = mode !== 'mistakes';
    ui.mistakesOrderField.hidden = mode !== 'mistakes';
    ui.mistakesMasteryField.hidden = mode !== 'mistakes';
    ui.practiceNote.textContent = mode === 'mistakes'
      ? '先按最低人数筛选有错题，再圈定错误率最高的范围；边界错误率并列时一并纳入。默认随机抽取指定题数，也可按排名练习；统计包含自评，不足题数时练完候选题。'
      : '选择题与已配置答案的填空题自动核对，简答题查看参考答案后自评。';
    ui.moduleLegend.textContent = isAll ? '选择一个知识模块' : '知识模块（可多选）';

    if (isAll) {
      const boxes = Array.from(ui.modules.querySelectorAll('input:not(:disabled)'));
      const selected = boxes.filter(function (box) { return box.checked; });
      const keep = selected[0] || boxes[0];
      boxes.forEach(function (box) { box.checked = box === keep; });
    }
    showSetupError('');
    updateSelectToggle();
  }

  function showSetupError(message) {
    ui.setupError.textContent = message;
    ui.setupError.hidden = !message;
  }

  function updatePaperStatus() {
    const paper = state.papers.find(function (item) { return item.id === ui.paper.value; });
    $('ics-export-paper').disabled = !paper;
    if (!paper) { ui.paperStatus.textContent = ''; return; }
    const stats = paper.stats;
    ui.paperStatus.textContent = stats.quizQuestionCount + ' 道独立题目 · 单选 ' + stats.singleChoiceCount +
      ' · 多选 ' + stats.multipleChoiceCount + ' · 填空 ' + stats.fillCount +
      ' · 简答 ' + stats.shortAnswerCount + ' · 综合 ' + stats.compositeCount +
      (contract.paperCollection(paper) === 'csapp-textbook' ? '。' + paper.coverage.note : '');
  }

  async function init() {
    loadMastery();
    attemptCounts.refresh();
    renderLocalAttempts();
    initSupabase();
    startSiteStatsSubscription();
    try {
      state.catalog = await fetchJson(app.dataset.catalog);
      contract.assertVersion(state.catalog);
      const paperPayload = await fetchJson('./web-data/' + state.catalog.papersFile);
      contract.assertVersion(paperPayload);
      state.papers = (paperPayload.papers || []).filter(function (paper) {
        return Number(paper.stats.publishedQuestionCount || 0) > 0;
      });
      community.init({ client: state.supabase, catalog: state.catalog, papers: state.papers });
      favoritesPanel.init({ catalog: state.catalog, papers: state.papers });
      searchPanel.init({ catalog: state.catalog, papers: state.papers });
      renderSourceFilters();
      if (ui.practiceHistory.open) loadPracticeHistory();
      startIssueSubscription();
      loadReportedIssues().catch(function () {
        ui.issueCount.textContent = '暂时不可用';
        ui.issueBoardStatus.textContent = '报告列表暂时无法读取，不影响练习。';
      });
      ui.start.disabled = false;
      updateModeUi();
      const sharedId = window.ICSCommunityPapers.sharedPaperId(location.href);
      if (sharedId) {
        app.querySelector('[name="quiz-mode"][value="exam"]').checked = true;
        paperKind = 'community';
        $('ics-paper-kind').querySelectorAll('button').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.paperKind === paperKind)); });
        updateModeUi(); await community.openShared(sharedId);
      } else if (new URL(location.href).searchParams.has('paper')) {
        showSetupError('分享链接的卷子编号无效，请检查完整网址。');
      }
    } catch (error) {
      ui.bankSummary.textContent = '题库暂时无法读取';
      showSetupError(error.message + '。请确认站点已通过本地服务器访问，并且 web-data/catalog.json 存在。');
    }
  }

  async function rankByErrorRate(pool) {
    if (!state.supabase) throw new Error('答题统计暂时无法连接，请稍后重试。');
    // The homepage already loads the full paginated snapshot. Share that work
    // and its realtime updates instead of issuing one request per 100 questions.
    if (!state.siteStatsLoaded || Date.now() - state.siteStatsLoadedAt > 30000) {
      if (!await loadSiteAttempts()) throw new Error('无法读取历史错误率，请稍后重试。');
    }
    const ranked = window.ICSMistakePractice.rankQuestions(pool, state.siteStats, Number(ui.minAttempts.value),
      ui.mistakesSkipMastered.checked ? state.mastered : null);
    if (!ranked.length) throw new Error('当前范围没有符合条件的有错题，可降低人数门槛、取消跳过熟知或扩大范围。');
    return ranked;
  }

  async function startQuiz() {
    const mode = quizMode();
    const sources = selectedSourceCollections();
    if (!sources.length) { showSetupError('请至少选择一个题目来源。'); return; }
    const ids = mode === 'exam' ? state.catalog.modules.map(function (module) { return module.id; }) : selectedModuleIds();
    if (!ids.length) { showSetupError('请至少选择一个知识模块。'); return; }
    if (mode === 'module-all' && ids.length !== 1) { showSetupError('模块全练一次只能选择一个知识模块。'); return; }
    if (mode === 'exam' && !ui.paper.value) {
      showSetupError('请选择一份具体试卷或一个 CSAPP 章节。'); return;
    }
    showSetupError('');
    ui.start.disabled = true; ui.start.textContent = mode === 'mistakes' ? '正在读取错误率…' : '正在准备…';
    try {
      const bank = await loadQuestionBank();
      favorites.refresh();
      const examType = mode === 'module-all' || mode === 'exam' ? '' : ui.examType.value;
      let pool = bank.filter(function (question) {
        const paper = paperFor(question);
        return isPublishedQuestion(question) && paper && sources.includes(contract.paperCollection(paper)) &&
          question.classification.moduleIds.some(function (id) { return ids.includes(id); }) &&
          (!examType || (paper && contract.EXAM_LABELS[paper.examKind] === examType)) &&
          (mode !== 'exam' || question.paperId === ui.paper.value) && (!ui.favoritesOnly.checked || favorites.has(question.id));
      }).map(function (question) { return Object.assign({}, question); });

      if (!pool.length) throw new Error(ui.favoritesOnly.checked ? '当前筛选范围内没有已收藏的可用题目。可扩大范围或取消“只从我的收藏中选题”。' : '当前筛选条件下没有可用题目');
      if (mode === 'random') {
        pool = pool.filter(function (question) { return !state.mastered.has(question.id); });
        if (!pool.length) throw new Error('当前范围内的题目都已标记熟知。可扩大范围，或在模块全练 / 按卷练习中取消标记。');
      }
      if (mode === 'mistakes') pool = await rankByErrorRate(pool);

      const count = mode === 'random' || mode === 'mistakes' ? Math.min(Number(ui.count.value), pool.length) : pool.length;
      state.questions = mode === 'exam'
        ? pool.sort(function (a, b) { return Number(a.paperOrder || 0) - Number(b.paperOrder || 0); })
        : mode === 'mistakes' ? window.ICSMistakePractice.selectQuestions(pool, { coverage: ui.mistakesRange.value, count: count, order: ui.mistakesOrder.value }, secureShuffle) : secureShuffle(pool).slice(0, count);
      state.communityPaper = null;
      clearCommunityLink();
      state.index = 0; state.score = 0; state.records = []; state.drafts = [];
      $('ics-question-map').open = !window.matchMedia('(max-width: 720px)').matches;

      ui.setup.hidden = true; ui.result.hidden = true; ui.quiz.hidden = false;
      renderQuestion();
    } catch (error) {
      showSetupError(error.message);
    } finally {
      ui.start.disabled = false; ui.start.textContent = '开始练习 →';
    }
  }

  function saveQuestionDraft() {
    if (!state.questions[state.index] || ui.quiz.hidden) return;
    state.drafts[state.index] = {
      answer: ui.answer.value,
      shortAnswers: Array.from(ui.questionContent.querySelectorAll('[data-short-answer]')).map(function (input) {
        return { scope: input.dataset.shortAnswer, value: input.value };
      }),
      blanks: Array.from(ui.questionContent.querySelectorAll('.ics-blank-input')).map(function (input) {
        return { name: input.name, value: input.value };
      }),
      compositeChoices: Array.from(ui.questionContent.querySelectorAll('[data-composite-choice].selected')).map(function (button) {
        return { part: button.closest('[data-part-index]').dataset.partIndex, choice: button.dataset.compositeChoice };
      }),
      submitted: !ui.feedback.hidden,
      needsSelfGrade: !ui.selfGrade.hidden,
      pendingCompositeGrade: state.pendingCompositeGrade,
      handwrittenSelf: !!state.handwrittenSelf,
      inkPresent: handwriting.hasInk(),
      verdict: ui.verdict.textContent,
      verdictClass: ui.verdict.className,
    };
  }

  function draftHasContent(draft) {
    return draft && (draft.answer || draft.submitted || draft.inkPresent || draft.blanks.some(function (blank) { return blank.value; }) ||
      (draft.shortAnswers || []).some(function (item) { return item.value.trim(); }) || draft.compositeChoices.length);
  }

  function updateNavigation() {
    const answered = state.records.filter(function (record) { return record && typeof record.points === 'number'; }).length;
    const visited = state.records.filter(Boolean).length;
    const draft = state.drafts[state.index];
    const record = state.records[state.index];
    ui.scoreText.textContent = '已答 ' + answered + ' / ' + state.questions.length + ' · ' + state.score + ' 分';
    ui.completionSummary.textContent = answered + ' / ' + state.questions.length;
    ui.progressBar.style.width = (visited / state.questions.length * 100) + '%';
    ui.previous.disabled = state.index === 0;
    ui.next.hidden = false;
    ui.next.textContent = state.index === state.questions.length - 1 ? '查看结果 →' : '下一题 →';
    ui.navigationStatus.textContent = record && typeof record.points === 'number' ? '已作答 · ' + record.points + ' 分'
      : draft && draft.needsSelfGrade ? '请完成自评'
        : record && record.revealed ? '已看答案 · 按跳过处理'
          : record && record.mode === 'skipped' ? '已跳过，可继续作答'
          : record && record.mode === 'unavailable' ? '答案待校对，未计分'
            : draftHasContent(draft) ? '草稿已保存' : '尚未作答';
    const gridMarkup = state.questions.map(function (question, index) {
      const item = state.records[index];
      const saved = state.drafts[index];
      const status = item && typeof item.points === 'number' ? 'answered'
        : saved && saved.needsSelfGrade ? 'draft'
          : item && item.mode === 'skipped' ? 'skipped' : draftHasContent(saved) ? 'draft' : '';
      const label = status === 'answered' ? '已作答' : item && item.revealed ? '已看答案，按跳过处理'
        : status === 'skipped' ? '已跳过' : status === 'draft' ? '有草稿' : '未作答';
      return '<button type="button" data-question-index="' + index + '" class="' + status + '"' +
        (index === state.index ? ' aria-current="step"' : '') +
        ' aria-label="第 ' + (index + 1) + ' 题，' + label + '">' + (index + 1) + '</button>';
    }).join('');
    if (state.questionGridMarkup !== gridMarkup) {
      ui.questionGrid.innerHTML = gridMarkup;
      state.questionGridMarkup = gridMarkup;
    }
  }

  function highlightChoiceResults(question) {
    const correct = question.solution.grading === 'choice' ? question.solution.correctOptionIds : [];
    ui.choiceList.querySelectorAll('[data-choice]').forEach(function (button) {
      button.classList.toggle('is-correct', correct.includes(button.dataset.choice));
      button.classList.toggle('is-incorrect', correct.length > 0 && button.classList.contains('selected') && !correct.includes(button.dataset.choice));
    });
  }

  function highlightBlankResults(question) {
    if (question.solution.state !== 'available' || state.handwrittenSelf) return;
    ui.questionContent.querySelectorAll('.ics-blank-input').forEach(function (input) {
      const scope = input.dataset.blankScope;
      const unit = scope === 'root' ? question : question.parts[Number(scope)];
      const solution = unit.solution;
      const rule = (solution.blankAnswers || []).find(function (item) { return item.blankId === input.dataset.blankId; });
      const result = solution.state === 'available' && solution.grading === 'blanks'
        ? contract.gradeBlank(readBlankValue(input), rule) : null;
      const status = result === true ? 'correct' : result === false ? 'incorrect' : 'pending';
      const root = input.closest('.ics-inline-blank');
      root.dataset.result = status;
      let feedback = root.querySelector('.ics-blank-result');
      if (!feedback) {
        feedback = document.createElement('span');
        feedback.className = 'ics-blank-result';
        feedback.id = input.name + '-result';
        root.appendChild(feedback);
      }
      feedback.textContent = result === true ? '✓ 正确' : result === false ? '✕ 错误'
        : solution.state === 'available' ? '待自评' : '待校对';
      [input, root.querySelector('[data-blank-toggle]')].filter(Boolean).forEach(function (control) {
        control.setAttribute('aria-describedby', feedback.id);
        control.setAttribute('aria-invalid', String(result === false));
      });
    });
  }

  function showReferenceInQuestion(question) {
    ui.questionContent.querySelectorAll('.ics-blank-input').forEach(function (input) {
      const scope = input.dataset.blankScope, unit = scope === 'root' ? question : question.parts[Number(scope)];
      const blank = unit.stem.blanks.find(function (item) { return item.id === input.dataset.blankId; });
      const rule = unit.solution.state === 'available' && (unit.solution.blankAnswers || []).find(function (item) { return item.blankId === blank.id; });
      const text = contract.blankReferenceText(rule, blank), root = input.closest('.ics-inline-blank');
      root.removeAttribute('data-result'); root.dataset.revealed = 'true';
      const previous = root.querySelector('.ics-blank-result');
      root.querySelectorAll('.ics-blank-input, [data-blank-toggle]').forEach(function (control) {
        control.classList.remove('missing'); control.removeAttribute('aria-invalid');
        if (previous && control.getAttribute('aria-describedby') === previous.id) control.removeAttribute('aria-describedby');
        control.hidden = true;
      });
      previous?.remove(); root.querySelector('.ics-blank-reference')?.remove();
      const reference = document.createElement('span'); reference.className = 'ics-blank-reference';
      reference.dataset.width = blank.width; reference.dataset.available = String(text !== null);
      reference.setAttribute('aria-label', (blank.label || input.getAttribute('aria-label')) + '，参考答案');
      reference.textContent = text !== null ? text : unit.solution.state === 'available' ? '见下方解析' : '答案待校对';
      root.appendChild(reference);
      // The original value stays untouched: revealed keys must not become the user's draft or shared response.
    });
    function markChoices(unit, root, attribute) {
      const correct = unit.solution.state === 'available' && unit.solution.grading === 'choice' ? unit.solution.correctOptionIds : [];
      root.querySelectorAll('[' + attribute + ']').forEach(function (button) {
        button.dataset.revealed = 'true'; button.classList.remove('is-incorrect');
        const isCorrect = correct.includes(button.getAttribute(attribute)); button.classList.toggle('is-correct', isCorrect);
        button.querySelector('.ics-choice-reference')?.remove();
        if (isCorrect) {
          const label = document.createElement('span'); label.className = 'ics-choice-reference'; label.textContent = '正确答案'; button.appendChild(label);
        }
      });
    }
    markChoices(question, ui.choiceList, 'data-choice');
    (question.parts || []).forEach(function (part, index) {
      markChoices(part, ui.questionContent.querySelector('[data-composite-part="' + index + '"]'), 'data-composite-choice');
    });
  }

  function restoreQuestionDraft(question) {
    const draft = state.drafts[state.index];
    if (!draft) return;
    state.handwrittenSelf = !!draft.handwrittenSelf;
    ui.answer.value = draft.answer;
    ui.questionContent.querySelectorAll('[data-short-answer]').forEach(function (input) {
      const saved = (draft.shortAnswers || []).find(function (item) { return item.scope === input.dataset.shortAnswer; });
      if (saved) input.value = saved.value;
    });
    ui.choiceList.querySelectorAll('[data-choice]').forEach(function (button) {
      const selected = draft.answer.includes(button.dataset.choice);
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    ui.questionContent.querySelectorAll('.ics-blank-input').forEach(function (input) {
      const saved = draft.blanks.find(function (blank) { return blank.name === input.name; });
      if (saved) input.value = saved.value;
      syncBlank(input);
    });
    ui.questionContent.querySelectorAll('[data-composite-choice]').forEach(function (button) {
      const part = button.closest('[data-part-index]').dataset.partIndex;
      const selected = draft.compositeChoices.some(function (saved) { return saved.part === part && saved.choice === button.dataset.compositeChoice; });
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    if (!draft.submitted) return;
    ui.answer.disabled = true; ui.submit.disabled = true; ui.submit.hidden = true; ui.skip.hidden = true;
    ui.feedback.hidden = false; ui.selfGrade.hidden = !draft.needsSelfGrade;
    state.pendingCompositeGrade = draft.pendingCompositeGrade;
    ui.verdict.textContent = draft.verdict; ui.verdict.className = draft.verdictClass;
    ui.reference.innerHTML = renderSolution(question);

    ui.choiceList.querySelectorAll('button').forEach(function (button) { button.disabled = true; });
    disableQuestionControls(ui.questionContent);
    const revealed = state.records[state.index] && state.records[state.index].revealed;
    ui.showAnswer.hidden = revealed || !draft.needsSelfGrade;
    if (revealed) { showReferenceInQuestion(question); typeset(ui.reference); return; }
    highlightBlankResults(question);
    if (!draft.needsSelfGrade) highlightChoiceResults(question);
    typeset(ui.reference);
  }

  function renderQuestion() {
    aiGrader.stop();
    state.handwrittenSelf = false;
    renderFavoriteButton();
    $('ics-community-current').hidden = !state.communityPaper;
    $('ics-community-title').textContent = state.communityPaper ? state.communityPaper.title : '';
    $('ics-community-author').textContent = state.communityPaper ? '署名：' + state.communityPaper.author_name : '';
    const shareFeedback = $('ics-community-current').querySelector('.ics-paper-share-feedback');
    if (shareFeedback && shareFeedback.dataset.paperId !== state.communityPaper?.id) shareFeedback.remove();
    closeIssueForm();
    const q = state.questions[state.index];
    state.pendingCompositeGrade = null;
    ui.questionMeta.dataset.questionId = q.id;
    activePracticePart = null;
    const agentPanel = $('ics-agent-copy-panel');
    if (agentPanel) { agentPanel.hidden = true; $('ics-agent-prompt').value = ''; }
    const number = state.index + 1;
    const choiceQuestion = q.type === 'single-choice' || q.type === 'multiple-choice';
    const compositeQuestion = q.type === 'composite';
    state.currentMode = q.solution.state !== 'available' ? 'unavailable' : choiceQuestion ? 'choice'
      : q.type === 'fill' ? 'fill' : compositeQuestion ? 'composite' : 'short';
    const modeLabel = issueTypeLabel(q.type);

    ui.progressText.textContent = '第 ' + number + ' / ' + state.questions.length + ' 题';
    ui.questionMeta.innerHTML = '<span class="ics-mode-badge">' + modeLabel + '</span>' +
      [paperFor(q) && paperFor(q).displayName, q.number.display, moduleTitle(q)]
        .filter(Boolean).map(function (item) { return '<span>' + escapeHtml(item) + '</span>'; }).join('');
    ui.questionHistory.hidden = !q.practiceStats;
    ui.questionHistory.textContent = q.practiceStats
      ? '历史错误率 ' + Math.round(q.practiceStats.errorRate * 100) + '% · ' + q.practiceStats.total + ' 人作答 · ' + (q.practiceStats.order === 'random'
        ? '从 ' + q.practiceStats.candidateCount + ' 道高错候选随机抽取 ' + q.practiceStats.selectedCount + ' 题' : '按错误率降序练习') : '';
    ui.questionContent.innerHTML = q.type === 'fill' ? renderFillQuestion(q.stem)
      : compositeQuestion ? renderCompositeQuestion(q) : renderContent(q.stem) + (q.type === 'short-answer' ? renderShortAnswer('root') : '');

    ui.answer.value = ''; ui.answer.disabled = false; ui.submit.disabled = false; ui.skip.disabled = false;
    ui.submit.hidden = false; ui.skip.hidden = false;
    ui.showAnswer.hidden = q.solution.state !== 'available'; ui.showAnswer.disabled = false;
    const alreadyReported = state.reportedThisSession.has(q.id);
    const reporting = state.reportingQuestions.has(q.id);
    ui.reportIssue.disabled = alreadyReported || reporting;
    ui.reportIssue.textContent = alreadyReported ? '已报告，感谢反馈' : reporting ? '正在提交…' : '反馈问题';
    ui.reportStatus.textContent = alreadyReported ? '题目 ID：' + q.id : '';
    ui.issueSend.disabled = false;
    ui.issueMessage.disabled = false;
    ui.issueCancel.disabled = false;
    renderMastery();
    ui.answerForm.dataset.mode = state.currentMode;
    ui.choiceList.innerHTML = '';
    ui.choiceList.hidden = !choiceQuestion;
    ui.answerLabel.textContent = state.currentMode === 'unavailable'
      ? '本题答案尚未完成结构化校对'
      : state.currentMode === 'choice'
      ? '选择答案'
      : state.currentMode === 'fill' ? '填写答案'
        : state.currentMode === 'composite' ? '按小问完成作答'
          : '思考完成后查看参考答案';
    ui.answerHint.textContent = state.currentMode === 'unavailable'
      ? '题目仍按原卷顺序展示，本题不会计入成绩'
      : state.currentMode === 'choice'
      ? (q.type === 'multiple-choice' ? '可选择多个选项' : '点击一个选项')
      : state.currentMode === 'fill' ? '逐空填写或展开选择；标注“可多选”的空位可勾选多项'
        : state.currentMode === 'composite' ? '选择与填空自动核对；简答显示答案后自评'
          : '本题查看答案后自评';
    ui.submit.textContent = state.currentMode === 'unavailable' ? '跳过并继续'
      : (state.currentMode === 'short' || state.currentMode === 'composite')
        ? (state.currentMode === 'composite' ? '提交整题' : '显示参考答案')
        : '提交答案';
    if (choiceQuestion) {
      ui.choiceList.dataset.multiple = q.type === 'multiple-choice' ? 'true' : 'false';
      ui.choiceList.innerHTML = renderOptions(q.options, 'data-choice');
    }
    if (q.solution.state !== 'available') {
      disableQuestionControls(ui.questionContent);
      ui.choiceList.querySelectorAll('button').forEach(function (control) { control.disabled = true; });
    } else if (compositeQuestion) {
      q.parts.forEach(function (part, index) {
        if (part.solution.state === 'available') return;
        disableQuestionControls(ui.questionContent.querySelector('[data-composite-part="' + index + '"]'));
      });
    }

    ui.answerForm.hidden = false; ui.feedback.hidden = true; ui.selfGrade.hidden = true;
    ui.choiceList.classList.remove('needs-choice');
    ui.feedback.querySelector('details').open = true;
    ui.verdict.className = 'ics-verdict'; ui.reference.innerHTML = '';
    restoreQuestionDraft(q);
    aiGrader.render();
    handwriting.render();
    publishPracticeContext();
    updateNavigation();
    typeset(ui.questionContent);
    typeset(ui.choiceList);
    loadQuestionStats(q.id).catch(function () {});
    if (state.drafts[state.index] && state.drafts[state.index].submitted) {
      state.statsRevealed = true;
      renderLiveStats();
    }
    window.scrollTo({ top: Math.max(0, ui.quiz.offsetTop - 16), behavior: 'auto' });
  }



  function recordGrade(points, mode) {
    const q = state.questions[state.index];
    const previous = state.records[state.index];
    if (previous && (typeof previous.points === 'number' || previous.revealed)) return;
    state.records[state.index] = { question: q, answer: ui.answer.value.trim(), points: points, mode: mode };
    state.score = Math.round(state.records.reduce(function (total, record) {
      return total + (record && typeof record.points === 'number' ? record.points : 0);
    }, 0) * 100) / 100;
    if (typeof points === 'number') {
      // This hook runs only after grading. Skips, revealing an answer and
      // revisiting a graded record never create a completed attempt.
      attemptCounts.add(crypto.randomUUID(), { version: 1, questionId: q.id, revision: q.revision,
        answeredAt: new Date().toISOString(), points: points, mode: mode, answer: ui.answer.value.trim().slice(0, 20000) });
      renderLocalAttempts();
      recordRemoteStats(q, points === 1).catch(function () {});
      if (state.communityPaper && state.communityPaper.question_ids.includes(q.id)) community.recordParticipation(state.communityPaper.id);
    }
    ui.selfGrade.hidden = true;
    ui.submit.hidden = true; ui.skip.hidden = true;
    ui.showAnswer.hidden = true;
    highlightChoiceResults(q);
    highlightBlankResults(q);
    saveQuestionDraft();
    updateNavigation();
  }

  function evaluateComposite(question) {
    const answers = [];
    let objectiveCorrect = 0;
    let objectiveCount = 0;
    let subjectiveCount = 0;
    let firstMissing = null;
    question.parts.forEach(function (part, index) {
      const root = ui.questionContent.querySelector('[data-composite-part="' + index + '"]');
      if (!root || part.solution.state !== 'available') return;
      if (part.type === 'single-choice' || part.type === 'multiple-choice') {
        const list = root.querySelector('.ics-composite-choices');
        const selected = Array.from(list.querySelectorAll('.selected'))
          .map(function (button) { return button.dataset.compositeChoice; }).sort();
        if (!selected.length) {
          list.classList.add('needs-choice');
          if (!firstMissing) firstMissing = list;
          return;
        }
        const result = contract.gradeChoice(selected, part.solution);
        answers.push(part.number.display + '：' + selected.join(''));
        if (result !== null) {
          objectiveCount += 1;
          if (result) objectiveCorrect += 1;
        } else {
          subjectiveCount += 1;
        }
      } else if (part.type === 'fill') {
        const inputs = Array.from(root.querySelectorAll('.ics-blank-input'));
        const missing = inputs.find(function (input) { return !input.value.trim(); });
        if (missing) {
          missing.classList.add('missing');
          if (!firstMissing) firstMissing = missing;
          return;
        }
        answers.push(part.number.display + '：' + inputs.map(function (input) {
          return input.dataset.blankId + '=' + blankAnswerText(input);
        }).join('；'));
        const fillResult = gradeFillInputs(inputs, part.solution);
        if (fillResult === null) subjectiveCount += 1;
        else {
          objectiveCount += 1;
          if (fillResult) objectiveCorrect += 1;
        }
      } else {
        subjectiveCount += 1;
        const response = root.querySelector('[data-short-answer]');
        answers.push(part.number.display + '：' + (response && response.value.trim() || '查看答案后自评'));
      }
    });
    if (firstMissing) {
      if (firstMissing.matches('.ics-blank-input')) focusBlank(firstMissing);
      else if (firstMissing.focus) firstMissing.focus();
      return null;
    }
    disableQuestionControls(ui.questionContent);
    return {
      answers: answers,
      objectiveCorrect: objectiveCorrect,
      objectiveCount: objectiveCount,
      subjectiveCount: subjectiveCount,
    };
  }

  function reviewHandwrittenAnswer() {
    const q = state.questions[state.index];
    if (!q || q.solution.state !== 'available' || !ui.feedback.hidden) return;
    if (!handwriting.hasInk()) { $('ics-handwriting').querySelector('[data-ink="status"]').textContent = '本题尚无笔迹；点选或填写的答案可直接提交自动核对。'; return; }
    aiGrader.stop();
    state.handwrittenSelf = true;
    state.pendingCompositeGrade = null;
    ui.answer.value = '手写作答（笔迹仅保存在本浏览器；由用户对照参考自评）';
    ui.answer.disabled = true; ui.submit.disabled = true; ui.submit.hidden = true; ui.skip.hidden = true; ui.showAnswer.hidden = true;
    ui.choiceList.querySelectorAll('button').forEach(button => { button.disabled = true; }); disableQuestionControls(ui.questionContent);
    ui.feedback.hidden = false; ui.selfGrade.hidden = false; ui.verdict.className = 'ics-verdict';
    ui.verdict.textContent = '请结合本题笔迹、点选和填写内容核对整题，自行确认成绩；AI 建议不会自动记分。';
    ui.reference.innerHTML = renderSolution(q); typeset(ui.reference); saveQuestionDraft(); updateNavigation();
  }

  function submitAnswer(event) {
    event.preventDefault();
    if (ui.submit.disabled || (state.records[state.index] && state.records[state.index].revealed)) return;
    if (state.currentMode === 'unavailable') {
      ui.answer.value = '答案待校对，本题未计分';
      ui.submit.disabled = true; ui.skip.disabled = true;
      ui.feedback.hidden = false;
      ui.reference.innerHTML = renderSolution(state.questions[state.index]);
      ui.verdict.className = 'ics-verdict';
      ui.verdict.textContent = '本题已跳过，不计入本次成绩。';
      recordGrade(null, 'unavailable');
      return;
    }
    if (state.currentMode === 'choice' && !ui.answer.value.trim()) {
      ui.choiceList.classList.add('needs-choice');
      return;
    }
    let compositeResult = null;
    if (state.currentMode === 'fill') {
      const inputs = Array.from(ui.questionContent.querySelectorAll('.ics-blank-input'));
      const missing = inputs.find(function (input) { return !input.value.trim(); });
      if (missing) { missing.classList.add('missing'); focusBlank(missing); return; }
      ui.answer.value = inputs.map(function (input, index) {
        input.disabled = true;
        return '第 ' + (index + 1) + ' 空：' + blankAnswerText(input);
      }).join('；');
    } else if (state.currentMode === 'composite') {
      const q = state.questions[state.index];
      compositeResult = evaluateComposite(q);
      if (!compositeResult) return;
      ui.answer.value = compositeResult.answers.join('；');
    } else if (state.currentMode === 'short') {
      const response = ui.questionContent.querySelector('[data-short-answer="root"]');
      ui.answer.value = response && response.value.trim() || '查看参考答案后自评';
    }
    ui.skip.disabled = true;
    const q = state.questions[state.index];
    const fillInputs = state.currentMode === 'fill'
      ? Array.from(ui.questionContent.querySelectorAll('.ics-blank-input')) : [];
    const selected = Array.from(ui.choiceList.querySelectorAll('.selected')).map(function (button) { return button.dataset.choice; });
    const result = state.currentMode === 'choice' ? contract.gradeChoice(selected, q.solution)
      : state.currentMode === 'fill' ? gradeFillInputs(fillInputs, q.solution)
        : state.currentMode === 'composite' && compositeResult.subjectiveCount === 0 && compositeResult.objectiveCount
          ? compositeResult.objectiveCorrect === compositeResult.objectiveCount : null;

    ui.answer.disabled = true; ui.submit.disabled = true; ui.feedback.hidden = false;
    ui.submit.hidden = true; ui.skip.hidden = true;
    ui.choiceList.querySelectorAll('button').forEach(function (button) { button.disabled = true; });
    disableQuestionControls(ui.questionContent);
    ui.reference.innerHTML = renderSolution(q);
    highlightBlankResults(q);

    typeset(ui.reference);

    if (state.currentMode === 'composite' && compositeResult.subjectiveCount === 0 && compositeResult.objectiveCount) {
      const points = Math.round(compositeResult.objectiveCorrect / compositeResult.objectiveCount * 100) / 100;
      ui.verdict.className = 'ics-verdict ' + (points === 1 ? 'correct' : points === 0 ? 'incorrect' : '');
      ui.verdict.textContent = '客观小问自动核对：' + compositeResult.objectiveCorrect + ' / ' + compositeResult.objectiveCount +
        '，本题得 ' + points + ' 分。';
      recordGrade(points, 'auto');
    } else if (result === true) {
      ui.verdict.className = 'ics-verdict correct'; ui.verdict.textContent = '回答正确，得 1 分。';
      recordGrade(1, 'auto');
    } else if (result === false) {
      ui.verdict.className = 'ics-verdict incorrect'; ui.verdict.textContent = '答案不一致，本题暂得 0 分。';
      recordGrade(0, 'auto');
    } else {
      ui.verdict.textContent = state.currentMode === 'fill'
        ? '本题尚未配置可安全自动核对的逐空答案，已显示参考内容，请核对后自评。'
        : state.currentMode === 'composite'
          ? '客观小问自动核对：' + compositeResult.objectiveCorrect + ' / ' + compositeResult.objectiveCount +
            '；其余 ' + compositeResult.subjectiveCount + ' 个小问请对照答案自评。'
          : '已显示参考答案 / 解析，请根据关键点完成自评。';
      if (state.currentMode === 'composite') {
        state.pendingCompositeGrade = compositeResult;
      }
      ui.selfGrade.hidden = false;
    }
    saveQuestionDraft();
    updateNavigation();
  }

  function navigateQuestion(index) {
    if (index < 0 || index >= state.questions.length || index === state.index) return;
    saveQuestionDraft();
    state.index = index;
    renderQuestion();
  }

  function advanceQuestion() {
    if (state.index >= state.questions.length - 1) finishQuiz();
    else navigateQuestion(state.index + 1);
  }

  function skipCurrentQuestion() {
    const q = state.questions[state.index];
    if (!q || (state.records[state.index] && typeof state.records[state.index].points === 'number')) return;
    saveQuestionDraft();
    state.records[state.index] = { question: q, answer: '已跳过', points: null, mode: 'skipped' };
    advanceQuestion();
  }

  function revealCurrentAnswer() {
    const q = state.questions[state.index];
    const record = state.records[state.index];
    if (!q || q.solution.state !== 'available' || (record && (typeof record.points === 'number' || record.revealed))) return;
    // This is a skip, not a submission: never call recordGrade or either attempt ledger.
    state.records[state.index] = { question: q, answer: '直接查看答案，未作答', points: null, mode: 'skipped', revealed: true };
    state.pendingCompositeGrade = null;
    ui.answer.disabled = true; ui.submit.disabled = true; ui.skip.disabled = true;
    ui.submit.hidden = true; ui.skip.hidden = true; ui.showAnswer.hidden = true; ui.selfGrade.hidden = true;
    ui.choiceList.querySelectorAll('button').forEach(function (button) {
      button.disabled = true; button.classList.remove('is-correct', 'is-incorrect');
    });
    disableQuestionControls(ui.questionContent);
    showReferenceInQuestion(q);
    ui.feedback.hidden = false;
    ui.feedback.querySelector('details').open = true;
    ui.verdict.className = 'ics-verdict';
    ui.verdict.textContent = '已直接显示答案，本题按跳过处理，不计入成绩、做题记录或作答统计。';
    ui.reference.innerHTML = renderSolution(q);
    state.statsRevealed = true; renderLiveStats();
    typeset(ui.reference);
    saveQuestionDraft(); updateNavigation();
  }

  function finishQuiz() {
    aiGrader.stop();
    saveQuestionDraft();
    stopStatsSubscription();
    ui.quiz.hidden = true; ui.result.hidden = false;
    document.dispatchEvent(new CustomEvent('ics:practice-context', { detail: { questionId: null, partId: null } }));
    const total = state.questions.length;
    const graded = state.records.filter(function (record) { return typeof record.points === 'number'; }).length;
    const skipped = state.records.filter(function (record) { return record.mode === 'skipped'; }).length;
    const unavailable = state.records.filter(function (record) { return record.mode === 'unavailable'; }).length;
    const ungraded = total - graded - skipped - unavailable;
    const percent = graded ? Math.round((state.score / graded) * 100) : 0;
    ui.finalScore.textContent = graded ? percent + '%' : '—';
    ui.finalSummary.textContent = '本次共 ' + total + ' 题 · 已计分 ' + graded + ' 题 · 跳过 ' + skipped +
      ' 题 · 待完成 ' + ungraded + ' 题' + (unavailable ? ' · 答案待校对 ' + unavailable + ' 题' : '') +
      (graded ? '。得分 ' + state.score + ' / ' + graded + '。' : '。');
    ui.resume.textContent = ungraded || skipped ? '继续未完成的题' : '返回题目';
    ui.reviewList.hidden = true; ui.reviewToggle.textContent = '查看答题记录';
    ui.reviewList.innerHTML = state.questions.map(function (question, index) {
      const record = state.records[index];
      const draft = state.drafts[index];
      const score = record && record.revealed ? '已看答案（跳过）' : record && record.mode === 'skipped' ? '已跳过'
        : record && typeof record.points === 'number' ? record.points + ' 分' : draft && draft.needsSelfGrade ? '待自评' : '未计分';
      const originalNumber = question.number.display ? ' · ' + escapeHtml(question.number.display) : '';
      return '<button type="button" class="ics-review-item" data-review-index="' + index + '"><span class="ics-review-score">' + score + '</span>' +
        '<strong>第 ' + (index + 1) + ' 题' + originalNumber + '</strong>' +
        '<p>' + (record && record.revealed ? '仅查看参考答案，未计入作答记录'
          : record && record.mode !== 'skipped' ? '你的回答：' + escapeHtml(record.answer)
          : draftHasContent(draft) ? '已保留草稿，点击返回题目' : '尚未作答，点击返回题目') + '</p></button>';
    }).join('');
    window.scrollTo({ top: ui.result.offsetTop - 90, behavior: 'smooth' });
  }

  function resumeQuiz(index) {
    if (!state.questions.length) return;
    if (typeof index !== 'number') {
      index = state.questions.findIndex(function (question, position) {
        const record = state.records[position];
        return !record || (typeof record.points !== 'number' && record.mode !== 'unavailable');
      });
      if (index < 0) index = state.index;
    }
    ui.result.hidden = true; ui.quiz.hidden = false;
    state.index = index;
    renderQuestion();
  }

  function resetToSetup() {
    aiGrader.stop();
    stopStatsSubscription();
    ui.quiz.hidden = true; ui.result.hidden = true; ui.setup.hidden = false;
    document.dispatchEvent(new CustomEvent('ics:practice-context', { detail: { questionId: null, partId: null } }));
    showSetupError('');
    window.scrollTo({ top: ui.setup.offsetTop - 90, behavior: 'smooth' });
  }

  ui.modePicker.addEventListener('change', updateModeUi);
  ui.sourcePicker.addEventListener('change', function () { if (state.catalog) renderSourceFilters(); });
  ui.paper.addEventListener('change', updatePaperStatus);
  ui.modules.addEventListener('change', function (event) {
    if (quizMode() === 'module-all' && event.target.matches('input')) {
      ui.modules.querySelectorAll('input').forEach(function (box) { box.checked = box === event.target; });
    }
    updateSelectToggle();
  });
  ui.selectToggle.addEventListener('click', function () {
    const boxes = Array.from(ui.modules.querySelectorAll('input:not(:disabled)'));
    const allSelected = boxes.length && boxes.every(function (box) { return box.checked; });
    boxes.forEach(function (box) { box.checked = !allSelected; }); updateSelectToggle();
  });
  ui.start.addEventListener('click', startQuiz);
  ui.reportIssue.addEventListener('click', openIssueForm);
  let activePracticePart = null;
  function publishPracticeContext() {
    const q = state.questions[state.index];
    if (!q || ui.quiz.hidden) return;
    function blanks(scope) {
      const values = new Map();
      ui.questionContent.querySelectorAll('.ics-blank-input').forEach(function (input) {
        if (input.dataset.blankScope === scope) values.set(input.dataset.blankId, readBlankValue(input));
      });
      return Array.from(values, function (entry) { return { id: entry[0], value: entry[1] }; });
    }
    const draft = {
      choices: Array.from(ui.choiceList.querySelectorAll('[data-choice].selected'), button => button.dataset.choice),
      blanks: blanks('root'),
      ...(q.type === 'short-answer' ? { text: ui.questionContent.querySelector('[data-short-answer="root"]').value } : {}),
      parts: (q.parts || []).map(function (part, index) {
        const section = ui.questionContent.querySelector('[data-composite-part="' + index + '"]');
        return { id: part.id, choices: section ? Array.from(section.querySelectorAll('[data-composite-choice].selected'),
          button => button.dataset.compositeChoice) : [], blanks: blanks(String(index)),
          ...(part.type === 'short-answer' ? { text: section.querySelector('[data-short-answer]').value } : {}) };
      }),
    };
    document.dispatchEvent(new CustomEvent('ics:practice-context', {
      detail: { questionId: q.id, partId: activePracticePart, draft },
    }));
  }
  ['click', 'focusin', 'input', 'change'].forEach(function (name) {
    ui.questionContent.addEventListener(name, function (event) {
      const part = event.target.closest('[data-mcp-part-id]');
      activePracticePart = part ? part.dataset.mcpPartId : null;
      // Read after choice selection and repeated-blank mirroring have completed.
      setTimeout(publishPracticeContext, 0);
    });
  });
  ui.choiceList.addEventListener('click', () => setTimeout(publishPracticeContext, 0));
  $('ics-copy-agent').addEventListener('click', async function () {
    const q = state.questions[state.index];
    if (!q) return;
    const prompt = '请使用 ICS Test MCP 帮我理解这道题。\n' +
      'MCP 地址：https://ics-test-mcp.ics-test-mcp.workers.dev/mcp（Streamable HTTP）\n' +
      '题目 ID：' + q.id + '\n' +
      '请先调用 read_question；除非我要求查看参考答案，否则不要调用 read_answer。\n' +
      '如需报错，请先向我展示将公开的题号和说明，得到确认后再调用 report_issue。';
    const field = $('ics-agent-prompt');
    field.value = prompt;
    $('ics-agent-copy-panel').hidden = false;
    try {
      await navigator.clipboard.writeText(prompt);
      $('ics-agent-copy-status').textContent = '已复制。请粘贴到已配置此 MCP 的 Agent 对话中。';
    } catch (_) {
      $('ics-agent-copy-status').textContent = '浏览器未允许自动复制，请手动复制下面的文字。';
      field.focus(); field.select();
    }
  });
  ui.issueForm.addEventListener('submit', reportCurrentIssue);
  ui.issueCancel.addEventListener('click', function () { closeIssueForm(); ui.reportIssue.focus(); });
  ui.mastery.addEventListener('click', toggleMastery);
  ui.favorite.addEventListener('click', function () { toggleFavorite(state.questions[state.index]?.id); });
  ui.historyFavorite.addEventListener('click', function () {
    const selected = attemptCounts.history().filter(function (record) { return state.historySelected.has(record.attemptId); });
    const ids = Array.from(new Set(selected.filter(function (record) { return state.historyQuestions && state.historyQuestions.has(record.questionId); }).map(function (record) { return record.questionId; })));
    const result = favorites.add(ids); refreshFavorites();
    ui.historyDeleteStatus.textContent = '已收藏所选记录中的 ' + ids.length + ' 道可用题目（新增 ' + result.addedIds.length + ' 题，重复题不重复收藏）。' +
      (selected.some(function (record) { return !ids.includes(record.questionId); }) ? ' 已跳过下架或不可用题目。' : '') +
      (!result.persistent ? ' 部分收藏仅临时保留，刷新可能丢失。' : '');
  });
  ui.practiceHistory.addEventListener('toggle', function () { if (ui.practiceHistory.open) loadPracticeHistory(); });
  ui.historyWrongOnly.addEventListener('change', function () { state.historyLimit = 50; state.historySelected.clear(); renderPracticeHistory(); });
  ui.historyFavoritesOnly.addEventListener('change', function () { state.historyLimit = 50; state.historySelected.clear(); renderPracticeHistory(); });
  ui.historyMore.addEventListener('click', function () { state.historyLimit += 50; renderPracticeHistory(); });
  ui.historySelectAll.addEventListener('change', function () {
    state.historySelected.clear();
    if (ui.historySelectAll.checked) ui.historyList.querySelectorAll('[data-history-select]').forEach(function (control) {
      state.historySelected.add(control.dataset.historySelect);
    });
    updateHistorySelection();
  });
  ui.historyClearSelection.addEventListener('click', function () { state.historySelected.clear(); updateHistorySelection(); });
  ui.historyDelete.addEventListener('click', deleteSelectedHistory);
  ui.historyList.addEventListener('change', function (event) {
    const control = event.target.closest('[data-history-select]');
    if (!control) return;
    if (control.checked) state.historySelected.add(control.dataset.historySelect);
    else state.historySelected.delete(control.dataset.historySelect);
    updateHistorySelection();
  });
  ui.historyList.addEventListener('click', function (event) {
    const favorite = event.target.closest('[data-history-favorite]');
    if (favorite && !favorite.disabled) { toggleFavorite(favorite.dataset.historyFavorite); return; }
    const button = event.target.closest('[data-history-question]');
    if (button && !button.disabled) retryHistoryQuestion(button.dataset.historyQuestion);
  });
  window.addEventListener('storage', function (event) {
    if (event.key === null || event.key.startsWith(window.ICSFavorites.PREFIX)) { favorites.refresh(); refreshFavorites(); }
    if (event.key === MASTERY_KEY || event.key === null) { loadMastery(); renderMastery(); }
    if (event.key === null || event.key.startsWith(window.ICSAttemptCounts.PREFIX)) {
      attemptCounts.refresh(); renderLocalAttempts();
    }
  });
  window.addEventListener('online', loadSiteAttempts);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      favorites.refresh(); refreshFavorites();
      attemptCounts.refresh(); renderLocalAttempts(); loadSiteAttempts();
    }
  });
  ui.issueBoard.addEventListener('toggle', function () {
    if (ui.issueBoard.open) Promise.all([ensureIssueQuestionIndex(), loadIssueMessages()]).catch(function (error) {
      ui.issueBoardStatus.textContent = '题目定位信息加载失败：' + error.message;
    });
  });
  ui.issueList.addEventListener('click', async function (event) {
    const button = event.target.closest('[data-copy-question-id]');
    if (!button) return;
    const original = button.textContent;
    try {
      await navigator.clipboard.writeText(button.dataset.copyQuestionId);
      button.textContent = '已复制';
    } catch (_) {
      button.textContent = button.dataset.copyQuestionId;
    }
    setTimeout(function () { button.textContent = original; }, 1600);
  });
  ui.answerForm.addEventListener('submit', submitAnswer);
  ui.choiceList.addEventListener('click', function (event) {
    const button = event.target.closest('[data-choice]');
    if (!button || button.disabled) return;
    const multiple = ui.choiceList.dataset.multiple === 'true';
    if (!multiple) {
      ui.choiceList.querySelectorAll('[data-choice]').forEach(function (item) {
        const selected = item === button;
        item.classList.toggle('selected', selected);
        item.setAttribute('aria-pressed', selected ? 'true' : 'false');
      });
    } else {
      const selected = !button.classList.contains('selected');
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    }
    ui.choiceList.classList.remove('needs-choice');
    ui.answer.value = Array.from(ui.choiceList.querySelectorAll('.selected'))
      .map(function (item) { return item.dataset.choice; }).sort().join('');
  });
  ui.questionContent.addEventListener('click', function (event) {
    const button = event.target.closest('[data-composite-choice]');
    if (!button || button.disabled) return;
    const list = button.closest('.ics-composite-choices');
    const multiple = list.dataset.multiple === 'true';
    if (!multiple) {
      list.querySelectorAll('[data-composite-choice]').forEach(function (item) {
        const selected = item === button;
        item.classList.toggle('selected', selected);
        item.setAttribute('aria-pressed', selected ? 'true' : 'false');
      });
    } else {
      const selected = !button.classList.contains('selected');
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    }
    list.classList.remove('needs-choice');
  });
  ui.questionContent.addEventListener('input', function (event) {
    const input = event.target;
    if (!input.matches('.ics-blank-input')) return;
    // A pasted optional prefix belongs to the fixed decoration, not the field.
    if (input.dataset.prefix === '0x' && /^\s*0x/i.test(input.value)) input.value = input.value.trimStart().replace(/^0x/i, '');
    ui.questionContent.querySelectorAll('.ics-blank-input').forEach(function (other) {
      if (other.dataset.blankId === input.dataset.blankId && other.dataset.blankScope === input.dataset.blankScope) {
        other.value = input.value; other.classList.remove('missing');
        syncBlank(other);
      }
    });
  });
  ui.questionContent.addEventListener('change', function (event) {
    const option = event.target.closest('[data-blank-option]');
    if (!option) return;
    const root = option.closest('.ics-inline-blank');
    if (option.checked) root.querySelectorAll('[data-blank-option]').forEach(function (other) {
      if (other !== option && (option.dataset.exclusive === 'true' || other.dataset.exclusive === 'true')) other.checked = false;
    });
    const input = root.querySelector('.ics-blank-input');
    const selected = Array.from(root.querySelectorAll('[data-blank-option]:checked')).map(function (item) { return item.value; });
    input.value = selected.length ? JSON.stringify(selected) : '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  ui.questionContent.addEventListener('click', function (event) {
    const close = event.target.closest('[data-blank-close]');
    if (close) {
      const toggle = close.closest('.ics-inline-blank').querySelector('[data-blank-toggle]');
      closeBlankMenus(); toggle.focus(); return;
    }
    const toggle = event.target.closest('[data-blank-toggle]');
    if (!toggle || toggle.disabled) return;
    const wasOpen = toggle.getAttribute('aria-expanded') === 'true';
    closeBlankMenus();
    if (wasOpen) return;
    const menu = document.getElementById(toggle.getAttribute('aria-controls'));
    toggle.setAttribute('aria-expanded', 'true'); menu.hidden = false;
    const rect = toggle.getBoundingClientRect();
    const width = Math.min(260, window.innerWidth - 24);
    menu.style.width = width + 'px';
    menu.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + 'px';
    menu.style.top = (rect.bottom + menu.offsetHeight + 8 <= window.innerHeight
      ? rect.bottom + 4 : Math.max(8, rect.top - menu.offsetHeight - 4)) + 'px';
  });
  document.addEventListener('click', function (event) {
    if (!event.target.closest('.ics-inline-blank')) closeBlankMenus();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    const toggle = ui.questionContent.querySelector('[data-blank-toggle][aria-expanded="true"]');
    closeBlankMenus(); if (toggle) toggle.focus();
  });
  window.addEventListener('resize', closeBlankMenus);
  window.addEventListener('scroll', function (event) {
    if (!event.target.closest || !event.target.closest('.ics-blank-menu')) closeBlankMenus();
  }, true);
  ui.selfGrade.addEventListener('click', function (event) {
    const button = event.target.closest('[data-grade]');
    if (!button || ui.selfGrade.hidden || (state.records[state.index] && state.records[state.index].revealed)) return;
    const points = Number(button.dataset.grade);
    let finalPoints = points;
    if (state.currentMode === 'composite' && state.pendingCompositeGrade) {
      const pending = state.pendingCompositeGrade;
      const denominator = pending.objectiveCount + pending.subjectiveCount;
      finalPoints = denominator
        ? (pending.objectiveCorrect + points * pending.subjectiveCount) / denominator : points;
      finalPoints = Math.round(finalPoints * 100) / 100;
      state.pendingCompositeGrade = null;
      ui.verdict.textContent = '已完成简答自评；合并客观小问后，本题得 ' + finalPoints + ' 分。';
    } else {
      ui.verdict.textContent = '已自评：本题 ' + points + ' 分。';
    }
    ui.verdict.className = 'ics-verdict ' + (finalPoints === 1 ? 'correct' : finalPoints === 0 ? 'incorrect' : '');
    recordGrade(finalPoints, state.handwrittenSelf ? 'self' : state.currentMode === 'composite' ? 'mixed' : 'self');
  });
  ui.next.addEventListener('click', advanceQuestion);
  ui.previous.addEventListener('click', function () { navigateQuestion(state.index - 1); });
  ui.finish.addEventListener('click', finishQuiz);
  ui.resume.addEventListener('click', function () { resumeQuiz(); });
  ui.questionGrid.addEventListener('click', function (event) {
    const button = event.target.closest('[data-question-index]');
    if (button) navigateQuestion(Number(button.dataset.questionIndex));
  });
  ui.reviewList.addEventListener('click', function (event) {
    const button = event.target.closest('[data-review-index]');
    if (button) resumeQuiz(Number(button.dataset.reviewIndex));
  });
  function saveEditedDraft() { saveQuestionDraft(); updateNavigation(); }
  ui.choiceList.addEventListener('click', function () { if (!ui.submit.disabled) saveEditedDraft(); });
  ui.questionContent.addEventListener('input', saveEditedDraft);
  ui.questionContent.addEventListener('click', function (event) {
    if (event.target.closest('[data-composite-choice]') && !ui.submit.disabled) saveEditedDraft();
  });
  ui.skip.addEventListener('click', skipCurrentQuestion);
  ui.showAnswer.addEventListener('click', revealCurrentAnswer);
  ui.abandon.addEventListener('click', resetToSetup);
  ui.retry.addEventListener('click', resetToSetup);
  ui.reviewToggle.addEventListener('click', function () {
    ui.reviewList.hidden = !ui.reviewList.hidden;
    ui.reviewToggle.textContent = ui.reviewList.hidden ? '查看答题记录' : '收起答题记录';
  });
  const wechatCopy = document.querySelector('[data-copy-wechat]');
  if (wechatCopy) {
    wechatCopy.addEventListener('click', async function () {
      const hint = wechatCopy.querySelector('small');
      try {
        await navigator.clipboard.writeText(wechatCopy.dataset.copyWechat);
        hint.textContent = '已复制微信号';
        setTimeout(function () { hint.textContent = '点击复制'; }, 1800);
      } catch (_) {
        hint.textContent = '微信号：' + wechatCopy.dataset.copyWechat;
      }
    });
  }

  init();
}());
