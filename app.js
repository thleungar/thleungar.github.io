(function () {
'use strict';

/* =========================================================
   MCQ 練習室 — app.js
   純前端：questions.json + localStorage，無後端。
   ========================================================= */

var STORE_KEY = 'mcq-practice-state-v1';
var BACKUP_APP = 'mcq-practice-web';
var BACKUP_VERSION = 1;
var TYPE_LABEL = { mcq: '選擇題', tf: '是非題', match: '配對題' };
var LETTERS = 'ABCDEF';

var bank = { meta: null, questions: [], byId: {} };
var state = null;
var ui = {
  view: 'home',
  filter: { unit: 'all', type: 'all' },
  session: null,
  result: null,
  modalOpen: false
};

/* ---------------- 小工具 ---------------- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function now() { return Date.now(); }
function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function fmtDate(ts) {
  try {
    var d = new Date(ts);
    return d.toLocaleString('zh-HK', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function sameSet(a, b) {
  if (a.length !== b.length) return false;
  var A = a.slice().sort(function (x, y) { return x - y; });
  var B = b.slice().sort(function (x, y) { return x - y; });
  return A.every(function (v, i) { return v === B[i]; });
}
function toast(msg, ms) {
  var el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-visible');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.classList.remove('is-visible'); }, ms || 2200);
}

/* ---------------- 資料儲存 ---------------- */
function defaultState() {
  return {
    version: 1,
    updatedAt: now(),
    settings: { theme: 'auto' },
    answers: {},
    drafts: {},
    practice: {
      source: 'filter', filter: { unit: 'all', type: 'all' },
      key: '', single: [], queue: [], next: 0, history: [], hpos: -1,
      attempts: [], completed: {}, gaveUp: {}, retries: {}, pending: [],
      tick: 0, shuf: {}, done: false, round: 0
    },
    exams: { active: null, history: [] },
    lastResult: null,
    wrong: {}
  };
}

function sanitizeState(raw) {
  var s = defaultState();
  if (!raw || typeof raw !== 'object') return s;
  if (raw.settings && typeof raw.settings === 'object') {
    s.settings.theme = ['auto', 'light', 'dark'].indexOf(raw.settings.theme) >= 0 ? raw.settings.theme : 'auto';
  }
  if (raw.answers && typeof raw.answers === 'object') {
    Object.keys(raw.answers).forEach(function (id) {
      var a = raw.answers[id];
      if (!a || !Array.isArray(a.sel)) return;
      s.answers[id] = { sel: a.sel.filter(function (n) { return typeof n === 'number'; }), ok: !!a.ok, ts: a.ts || now() };
    });
  }
  if (raw.drafts && typeof raw.drafts === 'object') {
    Object.keys(raw.drafts).forEach(function (id) {
      if (Array.isArray(raw.drafts[id])) s.drafts[id] = raw.drafts[id].filter(function (n) { return typeof n === 'number'; });
    });
  }
  if (raw.practice && typeof raw.practice === 'object') {
    var p = raw.practice;
    var base = emptyPractice({ unit: 'all', type: 'all' });
    base.source = (p.source === 'wrong' || p.source === 'single') ? p.source : 'filter';
    if (p.filter && typeof p.filter === 'object') {
      base.filter = {
        unit: typeof p.filter.unit === 'string' ? p.filter.unit : 'all',
        type: typeof p.filter.type === 'string' ? p.filter.type : 'all'
      };
    }
    if (Array.isArray(p.single)) base.single = p.single.filter(function (x) { return typeof x === 'string'; });
    if (Array.isArray(p.queue)) base.queue = p.queue.filter(function (x) { return typeof x === 'string'; });
    if (Array.isArray(p.history)) base.history = p.history.filter(function (x) { return typeof x === 'string'; });
    if (Array.isArray(p.attempts)) {
      base.attempts = p.history.map(function (id, i) {
        var a = p.attempts[i];
        if (!a || !Array.isArray(a.sel)) return null;
        return { sel: a.sel.filter(function (n) { return typeof n === 'number'; }), ok: !!a.ok, at: a.at || now() };
      });
    }
    if (base.history.length && base.history.length !== p.history.length) base.attempts.length = base.history.length;
    if (Array.isArray(p.pending)) {
      base.pending = p.pending.filter(function (x) {
        return x && typeof x.id === 'string' && typeof x.due === 'number';
      }).map(function (x) { return { id: x.id, due: x.due }; });
    }
    if (p.completed && typeof p.completed === 'object') base.completed = p.completed;
    if (p.gaveUp && typeof p.gaveUp === 'object') base.gaveUp = p.gaveUp;
    if (p.retries && typeof p.retries === 'object') base.retries = p.retries;
    if (p.shuf && typeof p.shuf === 'object') base.shuf = p.shuf;
    base.next = typeof p.next === 'number' ? clamp(p.next, 0, base.queue.length) : 0;
    base.hpos = typeof p.hpos === 'number' ? clamp(p.hpos, -1, base.history.length - 1) : (base.history.length ? base.history.length - 1 : -1);
    base.tick = typeof p.tick === 'number' ? p.tick : base.history.length;
    base.done = !!p.done;
    base.round = typeof p.round === 'number' ? p.round : 0;
    base.key = typeof p.key === 'string' ? p.key : '';
    s.practice = base;
  }
  if (raw.exams && typeof raw.exams === 'object') {
    if (raw.exams.active && Array.isArray(raw.exams.active.qids)) {
      var e = raw.exams.active;
      s.exams.active = {
        id: e.id || ('exam-' + now()),
        qids: e.qids.filter(function (x) { return typeof x === 'string'; }),
        answers: (e.answers && typeof e.answers === 'object') ? e.answers : {},
        index: typeof e.index === 'number' ? e.index : 0,
        startedAt: e.startedAt || now(),
        filter: e.filter || { unit: 'all', type: 'all' }
      };
    }
    if (Array.isArray(raw.exams.history)) {
      s.exams.history = raw.exams.history.filter(function (h) { return h && typeof h.total === 'number'; }).slice(0, 50);
    }
  }
  if (raw.lastResult && Array.isArray(raw.lastResult.qids)) s.lastResult = raw.lastResult;
  if (raw.wrong && typeof raw.wrong === 'object') {
    Object.keys(raw.wrong).forEach(function (id) {
      var w = raw.wrong[id];
      if (!w || typeof w !== 'object') return;
      s.wrong[id] = {
        wrong: typeof w.wrong === 'number' ? w.wrong : 1,
        right: typeof w.right === 'number' ? w.right : 0,
        resolved: !!w.resolved,
        ts: w.ts || now()
      };
    });
  }
  return s;
}

function loadState() {
  var raw = null;
  try { raw = localStorage.getItem(STORE_KEY); }
  catch (e) { toast('瀏覽器封鎖了本機儲存，進度將無法保存。'); return defaultState(); }
  if (!raw) return defaultState();
  try {
    return sanitizeState(JSON.parse(raw));
  } catch (e) {
    try { localStorage.setItem(STORE_KEY + '.corrupt', raw); } catch (e2) {}
    toast('本機進度資料損壞，已重新開始（舊資料已備份於瀏覽器）。', 4000);
    return defaultState();
  }
}

var saveTimer = null;
function saveState(immediate) {
  state.updatedAt = now();
  var write = function () {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { toast('儲存失敗：瀏覽器空間可能已滿。'); }
  };
  if (immediate) { clearTimeout(saveTimer); write(); return; }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(write, 120);
}

/* ---------------- 題庫 ---------------- */
function loadBank() {
  return fetch('questions.json', { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (data) {
      if (!data || !Array.isArray(data.questions)) throw new Error('題庫格式不正確');
      var byId = {};
      data.questions.forEach(function (q) {
        if (!q || !q.id || !q.stem || !Array.isArray(q.options)) return;
        if (!Array.isArray(q.answer) || !q.answer.length) return;
        byId[q.id] = q;
      });
      bank.meta = data.meta || {};
      bank.questions = data.questions.filter(function (q) { return byId[q.id]; });
      bank.byId = byId;
      return bank;
    });
}

function questionOf(id) { return bank.byId[id] || null; }

function filterPool(filter) {
  return bank.questions.filter(function (q) {
    if (filter.unit !== 'all' && q.unitCode !== filter.unit) return false;
    if (filter.type !== 'all' && q.type !== filter.type) return false;
    return true;
  });
}

function filterLabel(filter) {
  var unit = '全部單元';
  if (filter.unit !== 'all') {
    var u = (bank.meta.units || []).filter(function (x) { return x.code === filter.unit; })[0];
    unit = u ? u.name.split('　').join(' ') : filter.unit;
  }
  var type = filter.type === 'all' ? '全部題型' : TYPE_LABEL[filter.type];
  return unit + ' · ' + type;
}

/* ---------------- 統計 ---------------- */
function stats() {
  var ids = Object.keys(state.answers);
  var correct = 0, wrong = 0;
  ids.forEach(function (id) {
    if (!bank.byId[id]) return;
    if (state.answers[id].ok) correct++; else wrong++;
  });
  var answered = ids.filter(function (id) { return !!bank.byId[id]; }).length;
  return {
    total: bank.questions.length,
    answered: answered,
    correct: correct,
    wrong: wrong,
    accuracy: answered ? Math.round((correct / answered) * 100) : 0
  };
}

function wrongList() {
  return Object.keys(state.wrong)
    .filter(function (id) { return !!bank.byId[id]; })
    .map(function (id) {
      var w = state.wrong[id];
      return { id: id, q: bank.byId[id], wrong: w.wrong, right: w.right, resolved: !!w.resolved, ts: w.ts };
    })
    .sort(function (a, b) { return b.ts - a.ts; });
}

/* ---------------- 練習工作階段（Fisher-Yates 隨機出題 + 重考排程） ---------------- */
var RETRY_MIN_GAP = 3;   /* 答錯後最少相隔 3 題才重考 */
var RETRY_MAX_GAP = 7;   /* 最多相隔 7 題 */
var RETRY_MAX = 5;       /* 同一題最多重考 5 次 */

function emptyPractice(filter) {
  return {
    source: 'filter',
    filter: filter ? { unit: filter.unit, type: filter.type } : { unit: 'all', type: 'all' },
    key: '', single: [],
    queue: [], next: 0,
    history: [], hpos: -1, attempts: [],
    completed: {}, gaveUp: {}, retries: {}, pending: [],
    tick: 0, shuf: {}, done: false, round: 0
  };
}

function practicePool() {
  var p = state.practice;
  if (p.source === 'single') {
    return (p.single || []).filter(function (id) { return !!bank.byId[id]; });
  }
  if (p.source === 'wrong') {
    return wrongList().map(function (x) { return x.id; });
  }
  return filterPool(p.filter).map(function (q) { return q.id; });
}

function practiceKey() {
  var p = state.practice;
  return p.source + '|' + p.filter.unit + '|' + p.filter.type + '|' + (p.single || []).join(',');
}

/* 以洗牌後的題目清單開始新一輪（保留原 UI，只重置出題狀態） */
function startPracticeRound(ids) {
  var p = state.practice;
  p.queue = shuffle(ids);
  p.next = 0;
  p.history = [];
  p.hpos = -1;
  p.attempts = [];
  p.completed = {};
  p.gaveUp = {};
  p.retries = {};
  p.pending = [];
  p.tick = 0;
  p.shuf = {};
  p.done = false;
  p.round = (p.round || 0) + 1;
  p.key = practiceKey();
  if (!p.queue.length) { p.done = true; return; }
  drawPractice();
}

/* 抽下一題：先處理到期的重考，再抽尚未出現的題目 */
function drawPractice() {
  var p = state.practice;
  if (!p.queue.length) { p.done = true; return null; }
  p.tick += 1;
  var id = null, i;
  for (i = 0; i < p.pending.length; i++) {
    if (p.pending[i].due <= p.tick) { id = p.pending.splice(i, 1)[0].id; break; }
  }
  if (!id) {
    while (p.next < p.queue.length) {
      var cand = p.queue[p.next++];
      if (p.completed[cand]) continue;
      if (p.pending.some(function (x) { return x.id === cand; })) continue;
      id = cand;
      break;
    }
  }
  if (!id && p.pending.length) {
    p.pending.sort(function (a, b) { return a.due - b.due; });
    id = p.pending.shift().id;
  }
  if (!id) { p.done = true; return null; }
  p.history.push(id);
  p.attempts.push(null);
  p.hpos = p.history.length - 1;
  p.done = false;
  return id;
}

function currentPracticeQuestion() {
  var p = state.practice;
  var id = p.hpos >= 0 ? p.history[p.hpos] : null;
  return id ? questionOf(id) : null;
}

function practiceAttempt() {
  var p = state.practice;
  if (p.hpos < 0) return null;
  return p.attempts[p.hpos] || null;
}

function practiceDoneCount() {
  return Object.keys(state.practice.completed).length;
}

function practiceLabel() {
  var p = state.practice;
  if (p.source === 'wrong') return '錯題溫習 · ' + p.queue.length + ' 題';
  if (p.source === 'single') return '單題重做';
  return filterLabel(p.filter);
}

/* 舊版（ids/index）或篩選變更時，自動重建一輪洗牌後的題目 */
function syncSession(force) {
  var p = state.practice;
  var ids = practicePool();
  var key = practiceKey();
  if (force || p.key !== key) {
    startPracticeRound(ids);
    saveState();
    return;
  }
  if (!p.done && !p.history.length) {
    startPracticeRound(ids);
    saveState();
  }
}

function startNewPracticeRound() {
  var ids = practicePool();
  if (!ids.length) { toast('此範圍沒有題目'); return; }
  startPracticeRound(ids);
  saveState(true);
  renderPractice();
  toast('已重新洗牌，共 ' + ids.length + ' 題');
}

/* 選項洗牌：回傳顯示順序（原選項索引），同一題同一輪內固定 */
function optionOrder(q) {
  var p = state.practice;
  if (!p.shuf || typeof p.shuf !== 'object') p.shuf = {};
  var n = q.options.length;
  var cur = p.shuf[q.id];
  if (Array.isArray(cur) && cur.length === n && validPerm(cur, n)) return cur;
  p.shuf[q.id] = shuffle(q.options.map(function (_, i) { return i; }));
  return p.shuf[q.id];
}
function validPerm(arr, n) {
  var seen = {}, ok = true;
  arr.forEach(function (v) {
    if (typeof v !== 'number' || v < 0 || v >= n || seen[v]) ok = false;
    seen[v] = 1;
  });
  return ok;
}
function letterOf(q, origIdx) {
  var order = optionOrder(q);
  var pos = order.indexOf(origIdx);
  return LETTERS[pos < 0 ? origIdx : pos];
}

/* 批改後更新本輪狀態：答對完成、答錯排入重考（間隔 3–7 題，上限 5 次） */
function practiceOnAnswer(q, sel, ok) {
  var p = state.practice;
  if (p.hpos < 0 || p.attempts[p.hpos]) return;
  p.attempts[p.hpos] = { sel: sel.slice(), ok: ok, at: now() };
  if (ok) {
    p.completed[q.id] = 1;
    p.pending = p.pending.filter(function (x) { return x.id !== q.id; });
    saveState(true);
    return;
  }
  var tries = p.retries[q.id] || 0;
  p.pending = p.pending.filter(function (x) { return x.id !== q.id; });
  if (tries >= RETRY_MAX) {
    p.gaveUp[q.id] = 1;
    p.completed[q.id] = 1;
  } else {
    p.retries[q.id] = tries + 1;
    var remaining = Math.max(0, p.queue.length - p.next);
    var gap = RETRY_MIN_GAP + Math.floor(Math.random() * (RETRY_MAX_GAP - RETRY_MIN_GAP + 1));
    if (remaining < RETRY_MIN_GAP) gap = Math.max(1, remaining);
    p.pending.push({ id: q.id, due: p.tick + gap });
  }
  saveState(true);
}

/* ---------------- 批改 ---------------- */
function isMulti(q) { return !!q.multi || q.answer.length > 1; }

function grade(q, sel) {
  if (!sel || !sel.length) return false;
  return sameSet(sel, q.answer);
}

function recordAnswer(q, sel) {
  var ok = grade(q, sel);
  state.answers[q.id] = { sel: sel.slice(), ok: ok, ts: now() };
  delete state.drafts[q.id];
  if (!ok) {
    var w = state.wrong[q.id] || { wrong: 0, right: 0, resolved: false, ts: now() };
    w.wrong += 1; w.resolved = false; w.ts = now();
    state.wrong[q.id] = w;
  } else if (state.wrong[q.id]) {
    var w2 = state.wrong[q.id];
    w2.right += 1; w2.resolved = true; w2.ts = now();
    state.wrong[q.id] = w2;
  }
  saveState(true);
  return ok;
}

/* ---------------- 畫面切換 ---------------- */
function showView(name) {
  ui.view = name;
  $$('.view').forEach(function (v) { v.hidden = (v.getAttribute('data-view') !== name); });
  $$('.tabbar__item').forEach(function (b) {
    var on = b.getAttribute('data-nav') === name || (name === 'result' && b.getAttribute('data-nav') === 'exam');
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'home') renderHome();
  if (name === 'practice') renderPractice();
  if (name === 'exam') renderExam();
  if (name === 'wrong') renderWrong();
  if (name === 'settings') renderSettings();
  if (name === 'result') renderResult();
}

/* ---------------- 儀表板 ---------------- */
function renderHome() {
  var s = stats();
  var cards = [
    { label: '題庫總數', value: s.total, cls: '' },
    { label: '已作答', value: s.answered, cls: '' },
    { label: '答對', value: s.correct, cls: 'stat--ok' },
    { label: '答錯', value: s.wrong, cls: 'stat--bad' },
    { label: '正確率', value: s.accuracy + '%', cls: s.accuracy >= 70 ? 'stat--ok' : '' }
  ];
  $('#stat-grid').innerHTML = cards.map(function (c) {
    return '<div class="stat ' + c.cls + '"><span class="stat__value">' + c.value +
      '</span><span class="stat__label">' + c.label + '</span></div>';
  }).join('');

  var p = state.practice;
  var total = p.queue.length;
  if (total) {
    var doneN = Math.min(practiceDoneCount(), total);
    $('#hero-hint').textContent = '上次進度：已完成 ' + doneN + ' / ' + total + ' 題 · ' + practiceLabel();
  } else {
    $('#hero-hint').textContent = '由上次進度繼續，或選擇單元開始練習。';
  }

  var units = bank.meta.units || [];
  $('#category-list').innerHTML = units.map(function (u) {
    var total = 0, done = 0;
    bank.questions.forEach(function (qq) {
      if (qq.unitCode !== u.code) return;
      total++;
      if (state.answers[qq.id]) done++;
    });
    var pct = total ? Math.round((done / total) * 100) : 0;
    return '<div class="cat">' +
      '<span class="cat__name">' + esc(u.name) + '</span>' +
      '<span class="cat__count">' + done + ' / ' + total + '</span>' +
      '<div class="cat__track"><div class="cat__fill" style="width:' + pct + '%"></div></div>' +
      '</div>';
  }).join('');
  $('#category-summary').textContent = units.length + ' 個單元';

  var hist = state.exams.history || [];
  if (!hist.length) {
    $('#history-list').innerHTML = '<div class="empty">尚未有考試紀錄，完成一次考試後會顯示在這裡。</div>';
  } else {
    $('#history-list').innerHTML = hist.slice(0, 8).map(function (h) {
      return '<div class="history"><div class="history__main">' +
        '<span class="history__date">' + fmtDate(h.at) + ' · ' + esc(h.label || '') + '</span>' +
        '<span class="history__score">' + h.correct + ' / ' + h.total +
        ' <small>（' + Math.round(h.correct / h.total * 100) + '%）</small></span>' +
        '</div><span class="badge">' + h.duration + ' 分鐘</span></div>';
    }).join('');
  }
}

/* ---------------- 練習 ---------------- */
function optionHTML(q, idx, sel, answered, letter) {
  var cls = 'option';
  var mark = '';
  if (answered) {
    var isAns = q.answer.indexOf(idx) >= 0;
    var chosen = sel.indexOf(idx) >= 0;
    if (isAns) { cls += ' is-correct'; mark = '<span class="option__mark">✔</span>'; }
    else if (chosen) { cls += ' is-wrong'; mark = '<span class="option__mark">✘</span>'; }
  } else if (sel.indexOf(idx) >= 0) {
    cls += ' is-selected';
    mark = '<span class="option__mark">' + (isMulti(q) ? '☑' : '●') + '</span>';
  }
  return '<button type="button" class="' + cls + '" data-opt="' + idx + '"' +
    (answered ? ' disabled' : '') + ' aria-pressed="' + (sel.indexOf(idx) >= 0) + '">' +
    '<span class="option__key">' + (letter || LETTERS[idx]) + '</span>' +
    '<span class="option__text">' + esc(q.options[idx]) + '</span>' + mark +
    '</button>';
}

function questionMetaHTML(q) {
  var badges = '<span class="badge badge--brand">' + esc(TYPE_LABEL[q.type] || q.type) + '</span>';
  badges += '<span class="badge">' + esc(q.unit || '') + '</span>';
  if (isMulti(q)) badges += '<span class="badge badge--warn">多選</span>';
  if (q.tag && q.tag !== '題庫擴充') badges += '<span class="badge">' + esc(q.tag) + '</span>';
  return '<div class="qmeta">' + badges + '</div>';
}

function roundDoneHTML(total, doneN) {
  var p = state.practice;
  var okN = 0;
  Object.keys(p.completed).forEach(function (id) { if (!p.gaveUp[id]) okN++; });
  var gaveUp = Object.keys(p.gaveUp).length;
  return '<div class="feedback feedback--ok" style="margin-bottom:.2rem">' +
    '<div class="feedback__title">🎉 本輪已完成</div>' +
    '<div class="feedback__body">共 ' + total + ' 題，答對 ' + okN + ' 題' +
    (gaveUp ? '（' + gaveUp + ' 題重考 ' + RETRY_MAX + ' 次後仍未答對）' : '') +
    '。可按「開始新一輪」重新洗牌再練。</div></div>';
}

function renderPractice() {
  var p = state.practice;
  syncSession(false);
  $('#filter-label').textContent = practiceLabel();
  var q = currentPracticeQuestion();
  var wrap = $('#practice-question');

  var total = p.queue.length;
  var doneN = Math.min(practiceDoneCount(), total);
  var pct = total ? Math.round(doneN / total * 100) : 0;
  $('#practice-counter').textContent = total ? (doneN + ' / ' + total) : '0 / 0';
  var bar = $('#practice-progress-bar');
  bar.style.width = pct + '%';
  $('#practice-progress').setAttribute('aria-valuenow', String(pct));

  if (!total) {
    wrap.innerHTML = '<div class="empty">此範圍沒有題目。<br>請按上方「範圍」重新選擇，或先清除篩選。</div>';
    $('#btn-prev').disabled = true; $('#btn-next').disabled = true;
    $('#btn-next').textContent = '下一題 →';
    return;
  }

  if (!q) {
    wrap.innerHTML = roundDoneHTML(total, doneN) +
      '<button class="btn btn--primary btn--block" id="btn-new-round" type="button">開始新一輪（重新洗牌）</button>';
    $('#btn-prev').disabled = true; $('#btn-next').disabled = true;
    $('#btn-next').textContent = '本輪已完成';
    return;
  }

  var attempt = practiceAttempt();
  var sel = attempt ? attempt.sel.slice() : (state.drafts[q.id] || []).slice();
  var order = optionOrder(q);
  var html = '';
  if (p.done) html += roundDoneHTML(total, doneN);
  html += '<div class="card">';
  html += questionMetaHTML(q);
  html += '<p class="qtext">' + esc(q.stem) + '</p>';
  html += '<div class="options" role="group" aria-label="選項">';
  order.forEach(function (oi, pos) { html += optionHTML(q, oi, sel, !!attempt, LETTERS[pos]); });
  html += '</div>';

  if (attempt) {
    html += '<div class="feedback ' + (attempt.ok ? 'feedback--ok' : 'feedback--bad') + '" style="margin-top:.8rem">' +
      '<div class="feedback__title">' + (attempt.ok ? '✅ 答對了' : '❌ 答錯了') + '</div>' +
      '<div class="feedback__answer">正確答案：' +
      q.answer.map(function (i) { return letterOf(q, i); }).join('、') + '　' +
      q.answer.map(function (i) { return esc(q.options[i]); }).join('；') + '</div>' +
      (q.explanation ? '<div class="feedback__body">' + esc(q.explanation) + '</div>' : '') +
      '</div>';
    if (!attempt.ok && p.retries[q.id]) {
      html += '<p class="muted small" style="margin-top:.5rem">已加入重考隊列（' + p.retries[q.id] + ' / ' + RETRY_MAX +
        '），稍後會再出現。</p>';
    }
  } else if (isMulti(q) && sel.length) {
    html += '<button class="btn btn--primary btn--block" id="btn-confirm-multi" style="margin-top:.8rem">確認答案（多選）</button>';
  } else if (isMulti(q)) {
    html += '<p class="muted small" style="margin-top:.6rem">此題可選多於一個答案，選好後按「確認答案」。</p>';
  }
  html += '</div>';
  if (p.done) {
    html += '<button class="btn btn--primary btn--block" id="btn-new-round" type="button" style="margin-top:.4rem">開始新一輪（重新洗牌）</button>';
  }
  wrap.innerHTML = html;

  var atLast = p.hpos >= p.history.length - 1;
  $('#btn-prev').disabled = p.hpos <= 0;
  $('#btn-next').disabled = atLast && p.done;
  $('#btn-next').textContent = (atLast && p.done) ? '本輪已完成' : '下一題 →';
}

function selectOption(idx) {
  var q = currentPracticeQuestion();
  if (!q) return;
  if (practiceAttempt()) return;
  if (isMulti(q)) {
    var cur = (state.drafts[q.id] || []).slice();
    var at = cur.indexOf(idx);
    if (at >= 0) cur.splice(at, 1); else cur.push(idx);
    state.drafts[q.id] = cur;
    saveState();
    renderPractice();
  } else {
    var ok = recordAnswer(q, [idx]);
    practiceOnAnswer(q, [idx], ok);
    renderPractice();
  }
}

function confirmMulti() {
  var q = currentPracticeQuestion();
  if (!q || practiceAttempt()) return;
  var sel = state.drafts[q.id] || [];
  if (!sel.length) { toast('請先選擇答案'); return; }
  var ok = recordAnswer(q, sel);
  practiceOnAnswer(q, sel, ok);
  renderPractice();
}

function movePractice(delta) {
  var p = state.practice;
  if (delta < 0) {
    if (p.hpos > 0) { p.hpos -= 1; saveState(); renderPractice(); }
    return;
  }
  if (p.hpos < p.history.length - 1) { p.hpos += 1; saveState(); renderPractice(); return; }
  if (p.done) { toast('本輪已完成，可開始新一輪'); return; }
  drawPractice();
  saveState();
  renderPractice();
}

/* ---------------- 考試 ---------------- */
function renderExam() {
  var active = state.exams.active;
  $('#exam-setup').hidden = !!active;
  $('#exam-run').hidden = !active;
  if (active) { renderExamRun(); return; }
  $('#exam-filter-summary').textContent = filterLabel(ui.filter);
  var pool = filterPool(ui.filter);
  $('#exam-pool-hint').textContent = '此範圍可抽題：' + pool.length + ' 題';
  var hist = state.exams.history || [];
  var el = $('#exam-setup');
  var old = $('.exam-last', el);
  if (old) old.remove();
  if (hist.length) {
    var h = hist[0];
    var div = document.createElement('div');
    div.className = 'exam-last muted small';
    div.style.marginTop = '.6rem';
    div.textContent = '對上一次考試：' + h.correct + ' / ' + h.total + '（' + fmtDate(h.at) + '）';
    el.appendChild(div);
  }
}

function startExam(count) {
  var pool = filterPool(ui.filter);
  if (!pool.length) { toast('此範圍沒有題目'); return; }
  var n = count === 0 ? pool.length : Math.min(count, pool.length);
  var picked = shuffle(pool).slice(0, n).map(function (q) { return q.id; });
  state.exams.active = {
    id: 'exam-' + now(),
    qids: picked,
    answers: {},
    index: 0,
    startedAt: now(),
    filter: { unit: ui.filter.unit, type: ui.filter.type }
  };
  saveState(true);
  renderExam();
  toast('已開始考試：' + picked.length + ' 題');
}

function renderExamRun() {
  var e = state.exams.active;
  if (!e) return;
  var idx = clamp(e.index, 0, e.qids.length - 1);
  var q = questionOf(e.qids[idx]);
  var wrap = $('#exam-question');
  $('#exam-progress-chip').textContent = '第 ' + (idx + 1) + ' / ' + e.qids.length + ' 題';
  var answered = Object.keys(e.answers).filter(function (k) { return (e.answers[k] || []).length; }).length;
  var pct = e.qids.length ? Math.round(answered / e.qids.length * 100) : 0;
  $('#exam-progress-bar').style.width = pct + '%';
  $('#exam-answered').textContent = '已答 ' + answered + ' / ' + e.qids.length + ' 題';

  if (!q) {
    wrap.innerHTML = '<div class="empty">題目載入失敗。</div>';
    return;
  }
  var sel = (e.answers[q.id] || []).slice();
  var html = '<div class="card">';
  html += questionMetaHTML(q);
  html += '<p class="qtext">' + esc(q.stem) + '</p>';
  html += '<div class="options" role="group" aria-label="選項">';
  q.options.forEach(function (o, i) { html += optionHTML(q, i, sel, false); });
  html += '</div>';
  html += '<p class="muted small" style="margin-top:.7rem">考試模式不顯示答案，提交後可查看解析。</p>';
  html += '</div>';
  wrap.innerHTML = html;

  $('#btn-exam-prev').disabled = idx <= 0;
  $('#btn-exam-next').disabled = idx >= e.qids.length - 1;

  $('#exam-palette').innerHTML = e.qids.map(function (id, i) {
    var ans = (e.answers[id] || []).length > 0;
    var cls = 'palette__btn' + (ans ? ' is-answered' : '') + (i === idx ? ' is-current' : '');
    return '<button type="button" class="' + cls + '" data-jump="' + i + '" aria-label="第 ' + (i + 1) + ' 題">' + (i + 1) + '</button>';
  }).join('');
}

function selectExamOption(idx) {
  var e = state.exams.active;
  if (!e) return;
  var q = questionOf(e.qids[clamp(e.index, 0, e.qids.length - 1)]);
  if (!q) return;
  var cur = (e.answers[q.id] || []).slice();
  if (isMulti(q)) {
    var at = cur.indexOf(idx);
    if (at >= 0) cur.splice(at, 1); else cur.push(idx);
  } else {
    cur = [idx];
  }
  e.answers[q.id] = cur;
  saveState(true);
  renderExamRun();
}

function jumpExam(i) {
  var e = state.exams.active;
  if (!e) return;
  e.index = clamp(i, 0, e.qids.length - 1);
  saveState();
  renderExamRun();
}

function submitExam() {
  var e = state.exams.active;
  if (!e) return;
  var unanswered = e.qids.filter(function (id) { return !(e.answers[id] || []).length; }).length;
  var doSubmit = function () {
    var correct = 0;
    e.qids.forEach(function (id) {
      var q = questionOf(id);
      if (!q) return;
      var sel = e.answers[id] || [];
      var ok = grade(q, sel);
      if (ok) correct++;
      if (sel.length) recordAnswer(q, sel);
    });
    var total = e.qids.length;
    var duration = Math.max(1, Math.round((now() - e.startedAt) / 60000));
    var entry = {
      id: e.id, at: now(), total: total, correct: correct,
      accuracy: total ? Math.round(correct / total * 100) : 0,
      duration: duration,
      label: filterLabel(e.filter || { unit: 'all', type: 'all' })
    };
    state.exams.history.unshift(entry);
    state.exams.history = state.exams.history.slice(0, 50);
    state.lastResult = {
      at: entry.at, total: total, correct: correct,
      qids: e.qids.slice(),
      answers: JSON.parse(JSON.stringify(e.answers)),
      label: entry.label
    };
    state.exams.active = null;
    ui.result = state.lastResult;
    saveState(true);
    showView('result');
    closeModal();
  };

  if (unanswered > 0) {
    openModal(
      '<div class="modal__head"><h2>還有未答題目</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
      '<div class="modal__body"><p>仍有 ' + unanswered + ' 題未作答，未答的題目將當作錯誤。確定提交嗎？</p></div>' +
      '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">繼續作答</button>' +
      '<button class="btn btn--primary" id="modal-submit">確定提交</button></div>'
    );
    $('#modal-submit').addEventListener('click', doSubmit);
  } else {
    doSubmit();
  }
}

function quitExam() {
  openModal(
    '<div class="modal__head"><h2>結束考試？</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
    '<div class="modal__body"><p>本次考試的作答將不會計分，亦不會存入紀錄。</p></div>' +
    '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">繼續考試</button>' +
    '<button class="btn btn--danger" id="modal-quit">結束考試</button></div>'
  );
  $('#modal-quit').addEventListener('click', function () {
    state.exams.active = null;
    saveState(true);
    closeModal();
    renderExam();
  });
}

/* ---------------- 成績 ---------------- */
function renderResult() {
  var r = ui.result || state.lastResult;
  if (!r) { showView('exam'); return; }
  ui.result = r;
  var pct = r.total ? Math.round(r.correct / r.total * 100) : 0;
  $('#result-score').textContent = pct + '%';
  $('#result-meta').textContent = '答對 ' + r.correct + ' / ' + r.total + ' 題 · ' + fmtDate(r.at) + ' · ' + (r.label || '');
  $('#result-review').innerHTML = r.qids.map(function (id, i) {
    var q = questionOf(id);
    if (!q) return '';
    var sel = r.answers[id] || [];
    var ok = grade(q, sel);
    return '<div class="review ' + (ok ? 'review--ok' : 'review--bad') + '">' +
      '<div class="review__stem">' + (i + 1) + '. ' + esc(q.stem) + '</div>' +
      '<div class="review__line">你的答案：<b>' + (sel.length ? sel.map(function (x) { return LETTERS[x]; }).join('、') : '未作答') + '</b>' +
      '　正確答案：<b>' + q.answer.map(function (x) { return LETTERS[x]; }).join('、') + '</b></div>' +
      '<div class="review__line">正確選項：' + q.answer.map(function (x) { return esc(q.options[x]); }).join('；') + '</div>' +
      (q.explanation ? '<div class="review__exp">' + esc(q.explanation) + '</div>' : '') +
      '</div>';
  }).join('');
}

/* ---------------- 錯題庫 ---------------- */
function renderWrong() {
  var list = wrongList();
  var unresolved = list.filter(function (x) { return !x.resolved; }).length;
  $('#wrong-summary').textContent = '共 ' + list.length + ' 題 · 待修正 ' + unresolved + ' 題';
  if (!list.length) {
    $('#wrong-list').innerHTML = '<div class="empty">還沒有錯題。繼續練習，答錯的題目會自動收集在這裡。</div>';
    $('#btn-practice-wrong').disabled = true;
    return;
  }
  $('#btn-practice-wrong').disabled = false;
  $('#wrong-list').innerHTML = list.map(function (x) {
    return '<div class="wrong">' +
      '<div class="wrong__head">' +
      '<span class="badge badge--brand">' + esc(TYPE_LABEL[x.q.type]) + '</span>' +
      '<span class="badge">' + esc(x.q.unit) + '</span>' +
      (x.resolved ? '<span class="badge badge--ok">已修正</span>' : '<span class="badge badge--bad">待修正</span>') +
      '</div>' +
      '<div class="wrong__stem">' + esc(x.q.stem) + '</div>' +
      '<div class="wrong__foot"><span class="muted small">答錯 ' + x.wrong + ' 次 · 答對 ' + x.right + ' 次</span>' +
      '<span class="wrong__actions"><button class="btn btn--ghost btn--sm" data-single="' + x.id + '">單獨練習</button></span></div>' +
      '</div>';
  }).join('');
}

/* ---------------- 設定 / 備份 ---------------- */
function renderSettings() {
  $$('#theme-seg button').forEach(function (b) {
    b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-choice') === state.settings.theme));
  });
  var last = state.updatedAt ? fmtDate(state.updatedAt) : '—';
  $('#backup-meta').textContent = '最後儲存：' + last + ' · 已作答 ' + Object.keys(state.answers).length + ' 題';
  $('#about-text').textContent = (bank.meta.title || 'MCQ 練習室') + ' · 題庫 ' + bank.questions.length +
    ' 題 · 版本 ' + (bank.meta.version || '1.0') + '。進度只存於本機瀏覽器，不會上傳。';
}

function exportBackup() {
  var payload = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    questionCount: bank.questions.length,
    state: state
  };
  var blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  var d = new Date();
  var name = 'mcq-backup-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') +
    String(d.getMinutes()).padStart(2, '0') + '.json';
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  toast('已匯出備份：' + name);
}

function validateBackup(data) {
  if (!data || typeof data !== 'object') return '檔案內容不是有效的 JSON 物件。';
  if (data.app !== BACKUP_APP) return '這不是本網站的備份檔（app 欄位不符）。';
  if (typeof data.version !== 'number') return '備份檔缺少 version 欄位。';
  if (data.version > BACKUP_VERSION) return '備份檔版本較新，請更新網站後再匯入。';
  if (!data.state || typeof data.state !== 'object') return '備份檔缺少 state 資料。';
  if (!data.state.answers || typeof data.state.answers !== 'object') return '備份檔缺少作答紀錄。';
  return null;
}

function importBackup(file) {
  var reader = new FileReader();
  reader.onload = function () {
    var data;
    try { data = JSON.parse(String(reader.result)); }
    catch (e) { toast('JSON 解析失敗，請確認檔案內容。'); return; }
    var err = validateBackup(data);
    if (err) { toast(err); return; }
    var st = sanitizeState(data.state);
    var answered = Object.keys(st.answers).length;
    openModal(
      '<div class="modal__head"><h2>確認匯入？</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
      '<div class="modal__body"><p>匯入後會覆蓋目前的進度與考試紀錄。</p>' +
      '<p class="muted small">備份時間：' + esc(data.exportedAt || '未提供') + '<br>作答紀錄：' + answered + ' 題</p></div>' +
      '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">取消</button>' +
      '<button class="btn btn--primary" id="modal-import">覆蓋並匯入</button></div>'
    );
    $('#modal-import').addEventListener('click', function () {
      state = st;
      ui.filter = { unit: 'all', type: 'all' };
      saveState(true);
      applyTheme();
      closeModal();
      showView('home');
      toast('已匯入備份（' + answered + ' 題紀錄）');
    });
  };
  reader.onerror = function () { toast('讀取檔案失敗'); };
  reader.readAsText(file);
}

function resetProgress() {
  openModal(
    '<div class="modal__head"><h2>重設練習進度？</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
    '<div class="modal__body"><p>會清除所有作答、錯題與練習位置，但保留考試紀錄。</p></div>' +
    '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">取消</button>' +
    '<button class="btn btn--danger" id="modal-reset-p">確定重設</button></div>'
  );
  $('#modal-reset-p').addEventListener('click', function () {
    state.answers = {}; state.drafts = {}; state.wrong = {};
    state.practice = emptyPractice(state.practice.filter);
    saveState(true);
    closeModal();
    showView('home');
    toast('練習進度已重設');
  });
}

function resetAll() {
  openModal(
    '<div class="modal__head"><h2>清除所有資料？</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
    '<div class="modal__body"><p>包括作答紀錄、錯題、考試紀錄、設定，全部無法復原。</p>' +
    '<p class="muted small">建議先按「匯出備份」。</p></div>' +
    '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">取消</button>' +
    '<button class="btn btn--danger" id="modal-reset-all">全部清除</button></div>'
  );
  $('#modal-reset-all').addEventListener('click', function () {
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    state = defaultState();
    ui.filter = { unit: 'all', type: 'all' };
    saveState(true);
    applyTheme();
    closeModal();
    showView('home');
    toast('已清除所有資料');
  });
}

/* ---------------- Modal ---------------- */
function openModal(html) {
  var root = $('#modal-root');
  root.innerHTML = '<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
  ui.modalOpen = true;
  document.body.style.overflow = 'hidden';
  var backdrop = $('.modal-backdrop', root);
  backdrop.addEventListener('click', function (ev) {
    if (ev.target === backdrop) closeModal();
  });
  $$('[data-close]', root).forEach(function (b) { b.addEventListener('click', closeModal); });
}
function closeModal() {
  $('#modal-root').innerHTML = '';
  ui.modalOpen = false;
  document.body.style.overflow = '';
}

/* ---------------- 範圍篩選 ---------------- */
function openFilterModal(target) {
  var units = bank.meta.units || [];
  var f = target === 'exam' ? ui.filter : state.practice.filter;
  var unitHTML = '<button class="filter-opt" data-unit="all" aria-pressed="' + (f.unit === 'all') + '">全部單元</button>' +
    units.map(function (u) {
      return '<button class="filter-opt" data-unit="' + u.code + '" aria-pressed="' + (f.unit === u.code) + '">' +
        esc(u.name.replace('　', ' ')) + '</button>';
    }).join('');
  var typeHTML = [['all', '全部題型'], ['mcq', '選擇題'], ['tf', '是非題'], ['match', '配對題']].map(function (t) {
    return '<button class="filter-opt" data-type="' + t[0] + '" aria-pressed="' + (f.type === t[0]) + '">' + t[1] + '</button>';
  }).join('');
  openModal(
    '<div class="modal__head"><h2>選擇範圍</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
    '<div class="modal__body">' +
    '<div class="filter-group"><h3>單元</h3><div class="filter-opts" id="filter-units">' + unitHTML + '</div></div>' +
    '<div class="filter-group"><h3>題型</h3><div class="filter-opts" id="filter-types">' + typeHTML + '</div></div>' +
    '</div>' +
    '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">取消</button>' +
    '<button class="btn btn--primary" id="modal-apply-filter">套用</button></div>'
  );
  var picked = { unit: f.unit, type: f.type };
  $('#modal-root').addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('.filter-opt') : null;
    if (!b) return;
    if (b.hasAttribute('data-unit')) {
      picked.unit = b.getAttribute('data-unit');
      $$('#filter-units .filter-opt').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    } else if (b.hasAttribute('data-type')) {
      picked.type = b.getAttribute('data-type');
      $$('#filter-types .filter-opt').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    }
  });
  $('#modal-apply-filter').addEventListener('click', function () {
    if (target === 'exam') {
      ui.filter = { unit: picked.unit, type: picked.type };
      closeModal();
      renderExam();
    } else {
      state.practice.filter = { unit: picked.unit, type: picked.type };
      state.practice.source = 'filter';
      state.practice.single = [];
      startPracticeRound(filterPool(state.practice.filter).map(function (q) { return q.id; }));
      saveState(true);
      closeModal();
      showView('practice');
    }
  });
}

/* ---------------- 主題 ---------------- */
function applyTheme() {
  var t = state.settings.theme || 'auto';
  document.documentElement.setAttribute('data-theme', t);
  var btn = $('#btn-theme');
  if (btn) btn.textContent = t === 'dark' ? '☀️' : (t === 'light' ? '🌙' : '🌗');
  renderSettings && null;
}
function cycleTheme() {
  var order = ['auto', 'light', 'dark'];
  var i = order.indexOf(state.settings.theme || 'auto');
  state.settings.theme = order[(i + 1) % order.length];
  applyTheme();
  saveState(true);
  if (ui.view === 'settings') renderSettings();
}

/* ---------------- 事件 ---------------- */
function bind() {
  $$('.tabbar__item').forEach(function (b) {
    b.addEventListener('click', function () { showView(b.getAttribute('data-nav')); });
  });
  $('#btn-theme').addEventListener('click', cycleTheme);
  $('#btn-backup').addEventListener('click', function () { showView('settings'); });
  $('#btn-continue').addEventListener('click', function () { showView('practice'); });
  $('#btn-quick-exam').addEventListener('click', function () {
    ui.filter = { unit: 'all', type: 'all' };
    startExam(10);
    showView('exam');
  });
  $('#btn-clear-history') && $('#btn-clear-history').addEventListener('click', function () {
    if (!state.exams.history.length) { toast('沒有紀錄'); return; }
    openModal(
      '<div class="modal__head"><h2>清除考試紀錄？</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
      '<div class="modal__body"><p>將刪除全部考試紀錄，作答與錯題資料不受影響。</p></div>' +
      '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">取消</button>' +
      '<button class="btn btn--danger" id="modal-clear-hist">清除</button></div>'
    );
    $('#modal-clear-hist').addEventListener('click', function () {
      state.exams.history = [];
      saveState(true); closeModal(); renderHome(); toast('考試紀錄已清除');
    });
  });

  $('#btn-filter').addEventListener('click', function () { openFilterModal('practice'); });
  $('#btn-prev').addEventListener('click', function () { movePractice(-1); });
  $('#btn-next').addEventListener('click', function () { movePractice(1); });
  $('#practice-question').addEventListener('click', function (ev) {
    var opt = ev.target.closest('.option');
    if (opt && !opt.disabled) { selectOption(parseInt(opt.getAttribute('data-opt'), 10)); return; }
    if (ev.target.id === 'btn-confirm-multi') confirmMulti();
    if (ev.target.id === 'btn-new-round') startNewPracticeRound();
  });

  $('#btn-exam-filter').addEventListener('click', function () { openFilterModal('exam'); });
  $('#btn-start-exam').addEventListener('click', function () {
    startExam(parseInt($('#exam-count').value, 10) || 0);
  });
  $('#exam-question').addEventListener('click', function (ev) {
    var opt = ev.target.closest('.option');
    if (opt) selectExamOption(parseInt(opt.getAttribute('data-opt'), 10));
  });
  $('#exam-palette').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-jump]');
    if (b) jumpExam(parseInt(b.getAttribute('data-jump'), 10));
  });
  $('#btn-exam-prev').addEventListener('click', function () { jumpExam((state.exams.active.index || 0) - 1); });
  $('#btn-exam-next').addEventListener('click', function () { jumpExam((state.exams.active.index || 0) + 1); });
  $('#btn-submit-exam').addEventListener('click', submitExam);
  $('#btn-exam-quit').addEventListener('click', quitExam);

  $('#btn-result-review') && $('#btn-result-review').addEventListener('click', function () {
    var el = $('#result-review');
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('#btn-result-again') && $('#btn-result-again').addEventListener('click', function () { showView('exam'); });

  $('#btn-practice-wrong').addEventListener('click', function () {
    var ids = wrongList().map(function (x) { return x.id; });
    if (!ids.length) { toast('沒有錯題'); return; }
    state.practice = emptyPractice(state.practice.filter);
    state.practice.source = 'wrong';
    startPracticeRound(ids);
    saveState(true);
    showView('practice');
  });
  $('#btn-reset-wrong').addEventListener('click', function () {
    if (!Object.keys(state.wrong).length) { toast('錯題庫已空'); return; }
    openModal(
      '<div class="modal__head"><h2>清空錯題庫？</h2><button class="modal__close" data-close="1" aria-label="關閉">✕</button></div>' +
      '<div class="modal__body"><p>會移除全部錯題記錄，作答紀錄不受影響。</p></div>' +
      '<div class="modal__foot"><button class="btn btn--ghost" data-close="1">取消</button>' +
      '<button class="btn btn--danger" id="modal-reset-w">清空</button></div>'
    );
    $('#modal-reset-w').addEventListener('click', function () {
      state.wrong = {}; saveState(true); closeModal(); renderWrong(); toast('錯題庫已清空');
    });
  });
  $('#wrong-list').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-single]');
    if (!b) return;
    var id = b.getAttribute('data-single');
    state.practice = emptyPractice(state.practice.filter);
    state.practice.source = 'single';
    state.practice.single = [id];
    startPracticeRound([id]);
    saveState(true);
    showView('practice');
  });

  $$('#theme-seg button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.settings.theme = b.getAttribute('data-theme-choice');
      applyTheme(); saveState(true); renderSettings();
    });
  });
  $('#btn-export').addEventListener('click', exportBackup);
  $('#btn-import').addEventListener('click', function () { $('#file-import').click(); });
  $('#file-import').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    if (f) importBackup(f);
    ev.target.value = '';
  });
  $('#btn-reset-progress').addEventListener('click', resetProgress);
  $('#btn-reset-all').addEventListener('click', resetAll);

  document.addEventListener('keydown', function (ev) {
    if (ui.modalOpen) {
      if (ev.key === 'Escape') closeModal();
      return;
    }
    if (ui.view === 'practice') {
      var q = currentPracticeQuestion();
      if (!q) return;
      if (ev.key === 'ArrowLeft') movePractice(-1);
      else if (ev.key === 'ArrowRight') movePractice(1);
      else if (/^[1-6]$/.test(ev.key) && !practiceAttempt()) {
        var i = parseInt(ev.key, 10) - 1;
        var map = optionOrder(q);
        if (i < q.options.length) selectOption(map[i]);
      } else if (ev.key === 'Enter' && isMulti(q) && !practiceAttempt()) { confirmMulti(); }
    } else if (ui.view === 'exam' && state.exams.active) {
      if (ev.key === 'ArrowLeft') jumpExam((state.exams.active.index || 0) - 1);
      else if (ev.key === 'ArrowRight') jumpExam((state.exams.active.index || 0) + 1);
    }
  });

  window.addEventListener('storage', function (ev) {
    if (ev.key !== STORE_KEY) return;
    state = loadState();
    applyTheme();
    showView(ui.view);
    toast('已同步其他分頁的進度');
  });
}

/* ---------------- 啟動 ---------------- */
function fatal(msg) {
  $('#main').innerHTML = '<div class="card"><h2>無法載入題庫</h2><p class="muted" style="margin-top:.5rem">' + esc(msg) + '</p>' +
    '<p class="muted small" style="margin-top:.5rem">若你是直接雙擊 index.html 開啟，瀏覽器會基於安全理由封鎖讀取 questions.json。請改用本機伺服器（例如在資料夾執行 <code>python -m http.server</code>）或部署到 GitHub Pages。</p></div>';
}

function boot() {
  state = loadState();
  applyTheme();
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      if ((state.settings.theme || 'auto') === 'auto') applyTheme();
    });
  }
  loadBank().then(function () {
    syncSession(false);
    bind();
    showView('home');
    if (state.exams.active) {
      toast('偵測到未完成的考試，已為你保留', 3200);
    }
  }).catch(function (e) {
    fatal('讀取 questions.json 失敗：' + e.message);
  });
}

/* 供自動化測試讀取狀態（不影響一般使用） */
window.__MCQ_DEBUG__ = {
  state: function () { return state; },
  bank: function () { return bank; },
  current: currentPracticeQuestion,
  attempt: practiceAttempt,
  move: movePractice,
  newRound: startNewPracticeRound,
  optionOrder: optionOrder,
  round: startPracticeRound,
  empty: emptyPractice,
  sync: syncSession
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

})();