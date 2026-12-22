/* 중등국어 5분 — 앱 로직 (프레임워크 없는 단일 파일 SPA)
 * 화면: 홈 · 작품/문법 카드 상세 · 스피드 퀴즈(설정/풀이/결과) · 오답노트 · 사진 오답(프리미엄)
 * 저장: localStorage (학습 진도, 오답노트, 오늘 푼 문제, 패스 체험 상태)
 */
(function () {
  "use strict";

  var DATA = window.APP_DATA;
  var META = DATA.meta;

  /* ───────── 저장 키 ───────── */
  var KEYS = {
    wrong: "korean5:v1:wrong",
    solved: "korean5:v1:solved",
    daily: "korean5:v1:daily",
    pass: "korean5:v1:pass",
    ui: "korean5:v1:ui"
  };

  var TAB_ROUTES = ["home", "quiz-setup", "wrong", "photo"];
  var ANALYSIS_STEPS = [
    "문제 글씨를 읽고 있어요",
    "틀린 표시(빨간 펜)를 찾고 있어요",
    "틀린 개념을 문제은행과 맞춰 보고 있어요",
    "비슷한 변형 문제를 만들고 있어요"
  ];

  /* ───────── 아이콘 (inline SVG) ───────── */
  var ICON = {
    back: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    camera: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.4-2h5.2L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z"/><circle cx="12" cy="13" r="3.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5 10-11"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2Zm6.5 11.5 1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z"/></svg>'
  };

  /* ───────── 작은 도구 ───────── */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function loadJSON(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* 저장 공간이 없어도 화면은 동작 */ }
  }
  function todayKey() {
    var d = new Date();
    var p = function (n) { return n < 10 ? "0" + n : "" + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function round1(n) { return Math.round(n * 10) / 10; }
  function pct(mastered, total) { return total ? Math.round((mastered / total) * 100) : 0; }

  /* ───────── 데이터 조회 ───────── */
  var WORK_MAP = {};
  DATA.works.forEach(function (w) { WORK_MAP[w.id] = w; });
  var Q_MAP = {};
  DATA.questions.forEach(function (q) { Q_MAP[q.id] = q; });

  function workById(id) { return WORK_MAP[id] || null; }
  function questionById(id) { return Q_MAP[id] || null; }
  function visibleWorks() { return DATA.works.filter(function (w) { return !w.hidden; }); }
  function workTitle(id) { var w = WORK_MAP[id]; return w ? w.title : "복습"; }
  function workQuestions(id) { return DATA.questions.filter(function (q) { return q.workId === id; }); }
  function isGrammar(w) { return w && w.type === "grammar"; }

  /* ───────── 상태 ───────── */
  var ui = loadJSON(KEYS.ui, { grade: "중1", pub: "전체" });
  if (META.grades.indexOf(ui.grade) < 0) ui.grade = "중1";
  if (["전체"].concat(META.publishers).indexOf(ui.pub) < 0) ui.pub = "전체";

  var state = {
    route: { name: "home", params: {} },
    grade: ui.grade,
    pub: ui.pub,
    quizSetup: { category: "전체", workId: "전체", count: 10 },
    quiz: null,
    result: null,
    photo: null,
    photoStep: 0,
    detailReturn: "home",
    openWrong: {},
    sheet: null,
    timers: []
  };

  function saveUI() { saveJSON(KEYS.ui, { grade: state.grade, pub: state.pub }); }

  /* ───────── 저장 데이터 접근 ───────── */
  function getWrong() { return loadJSON(KEYS.wrong, {}); }
  function saveWrong(w) { saveJSON(KEYS.wrong, w); }
  function wrongIdsSorted() {
    var w = getWrong();
    return Object.keys(w).sort(function (a, b) { return (w[b].lastAt || 0) - (w[a].lastAt || 0); });
  }
  function wrongCount() { return Object.keys(getWrong()).length; }
  function getSolved() { return loadJSON(KEYS.solved, {}); }
  function getDaily() {
    var d = loadJSON(KEYS.daily, null);
    if (!d || d.date !== todayKey()) return { date: todayKey(), solved: 0, correct: 0 };
    return d;
  }
  function bumpDaily(correct) {
    var d = getDaily();
    d.solved += 1;
    if (correct) d.correct += 1;
    saveJSON(KEYS.daily, d);
  }
  function getPass() {
    var p = loadJSON(KEYS.pass, null);
    if (!p) return { premium: false, sampleUsed: 0 };
    return p;
  }
  function setPass(p) { saveJSON(KEYS.pass, p); }

  function overallProgress() {
    var solved = getSolved();
    var list = DATA.questions.filter(function (q) { var w = workById(q.workId); return w && !w.hidden; });
    var mastered = 0;
    list.forEach(function (q) { if (solved[q.id] && solved[q.id].everCorrect) mastered += 1; });
    return { mastered: mastered, total: list.length, pct: pct(mastered, list.length) };
  }
  function workProgress(workId) {
    var qs = workQuestions(workId);
    var solved = getSolved();
    var m = 0;
    qs.forEach(function (q) { if (solved[q.id] && solved[q.id].everCorrect) m += 1; });
    return { mastered: m, total: qs.length, pct: pct(m, qs.length) };
  }
  function dailyToday() { return getDaily(); }

  /* ───────── 라우팅 ───────── */
  function clearTimers() {
    state.timers.forEach(function (t) { clearTimeout(t); });
    state.timers = [];
  }

  function setRoute(name, params) {
    clearTimers();
    state.route = { name: name, params: params || {} };
    state.sheet = null;
    render();
    try { $("main").focus({ preventScroll: true }); } catch (e) {}
    window.scrollTo(0, 0);
  }

  function rerenderKeepScroll() {
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  /* ───────── 공통 조각 ───────── */
  function subbar(action, title, icon) {
    return '<div class="topbar-inner sub-row">' +
      '<button class="icon-btn" type="button" data-action="' + action + '" aria-label="뒤로 가기">' + icon + '</button>' +
      '<h1 class="top-title">' + esc(title) + '</h1>' +
      '<span class="top-spacer" aria-hidden="true"></span>' +
      '</div>';
  }

  function topbarHTML() {
    var r = state.route.name;
    if (r === "home") {
      return '<div class="topbar-inner brand-row">' +
        '<button class="brand" type="button" data-action="tab" data-tab="home" aria-label="중등국어 5분 홈">' +
          '<span class="logo" aria-hidden="true">5<span>분</span></span>' +
          '<span class="brand-text"><strong>중등국어 5분</strong><small>줄거리·어휘·문법 5분 자습</small></span>' +
        '</button>' +
        '<span class="top-chip">중등 국어</span>' +
      '</div>';
    }
    if (r === "detail") return subbar("detail-back", state.route.params.id && isGrammar(workById(state.route.params.id)) ? "문법 카드" : "작품 카드", ICON.back);
    if (r === "quiz") return subbar("quiz-quit", "스피드 퀴즈", ICON.close);
    if (r === "result") return '<div class="topbar-inner sub-row"><span class="top-spacer"></span><h1 class="top-title">퀴즈 결과</h1><span class="top-spacer"></span></div>';
    if (r === "photo-analyzing") return subbar("photo-cancel", "AI 분석 중", ICON.back);
    if (r === "photo-result") return subbar("photo-back", "AI 분석 결과", ICON.back);
    var heads = {
      "quiz-setup": ["스피드 퀴즈", "5분이면 10문제, 틀리면 바로 해설"],
      "wrong": ["오답노트", "내가 틀린 것만 모아서 다시 풀기"],
      "photo": ["사진 오답 다시 풀기", "AI가 틀린 개념을 찾아 변형 문제로"]
    };
    var h = heads[r] || ["중등국어 5분", ""];
    return '<div class="topbar-inner tab-head">' +
      '<div class="tab-head-text"><h1 class="top-title">' + esc(h[0]) + '</h1><p class="top-sub">' + esc(h[1]) + '</p></div>' +
      '<span class="top-chip">중등 국어</span>' +
      '</div>';
  }

  /* ───────── 홈 ───────── */
  function filteredWorks() {
    return visibleWorks().filter(function (w) {
      var gradeOk = w.grades.indexOf(state.grade) >= 0;
      var pubOk = state.pub === "전체" || (w.publishers || []).indexOf(state.pub) >= 0;
      return gradeOk && pubOk;
    });
  }

  function workCardHTML(w) {
    var prog = workProgress(w.id);
    var qn = workQuestions(w.id).length;
    var badge = isGrammar(w) ? '<span class="badge badge-grammar">문법</span>' : '<span class="badge badge-novel">' + esc(w.genre) + '</span>';
    var level = w.level ? '<span class="badge badge-level">' + esc(w.level) + '</span>' : "";
    return '<article class="work-card" role="button" tabindex="0" data-action="open-work" data-id="' + w.id + '" aria-label="' + esc(w.title) + ' 카드 보기">' +
      '<div class="work-card-head">' + badge + level + '<span class="work-card-grade">' + esc(w.grades.join("·")) + '</span></div>' +
      '<h3 class="work-title">' + esc(w.title) + '</h3>' +
      '<p class="work-author">' + esc(w.author) + '</p>' +
      '<p class="work-tagline">' + esc(w.tagline) + '</p>' +
      '<div class="work-foot">' +
        '<span class="work-pubs">' + esc(w.publishers.join(" · ")) + '</span>' +
        '<span class="work-quiz">퀴즈 ' + qn + '문제 · ' + prog.mastered + '/' + qn + ' 완료</span>' +
      '</div>' +
      '<div class="work-mini-bar" aria-hidden="true"><span style="width:' + prog.pct + '%"></span></div>' +
    '</article>';
  }

  function premiumBannerHTML() {
    return '<article class="premium-banner" role="button" tabindex="0" data-action="open-photo" aria-label="사진 찍어 오답 다시 풀기 체험해 보기">' +
      '<div class="pb-top"><span class="premium-pill">' + ICON.spark + ' PREMIUM</span><span class="pb-arrow">' + ICON.arrow + '</span></div>' +
      '<h3>사진 찍어 오답 다시 풀기</h3>' +
      '<p>시험지 사진 한 장이면 AI가 틀린 개념만 골라 비슷한 변형 문제로 다시 내 줘요.</p>' +
      '<span class="pb-cta">무료 샘플로 체험해 보기</span>' +
    '</article>';
  }

  function homeHTML() {
    var wrongN = wrongCount();
    var prog = overallProgress();
    var daily = dailyToday();
    var list = filteredWorks();

    var heroTitle, heroSub, heroCta;
    if (wrongN > 0) {
      heroTitle = "틀린 문제 " + wrongN + "개, 지금 다시 풀면 기억에 남아요";
      heroSub = "시험 직전 5분이면 충분해요. 맞히면 오답노트에서 자동으로 빠져요.";
      heroCta = '<button class="btn btn-white btn-block btn-lg" type="button" data-action="wrong-start">틀린 문제만 다시 풀기 (' + wrongN + ')</button>' +
                '<button class="btn btn-hero-ghost btn-block" type="button" data-action="tab" data-tab="quiz-setup">스피드 퀴즈 새로 풀기</button>';
    } else if (daily.solved > 0) {
      heroTitle = "오늘 " + daily.solved + "문제 풀었어요. 5분만 더!";
      heroSub = "교과서 핵심 줄거리와 어휘를 퀴즈로 확인해 보세요.";
      heroCta = '<button class="btn btn-white btn-block btn-lg" type="button" data-action="tab" data-tab="quiz-setup">스피드 퀴즈 이어서 풀기</button>';
    } else {
      heroTitle = "오늘의 첫 5분, 지금 시작해요";
      heroSub = "줄거리·어휘·문법 핵심만 골라 5분에 끝내는 중등 국어 자습";
      heroCta = '<button class="btn btn-white btn-block btn-lg" type="button" data-action="tab" data-tab="quiz-setup">스피드 퀴즈 시작하기</button>';
    }

    var gradeTabs = META.grades.map(function (g) {
      var on = state.grade === g;
      return '<button class="grade-tab' + (on ? " active" : "") + '" type="button" role="tab" aria-selected="' + on + '" data-action="set-grade" data-grade="' + g + '">' + g + '</button>';
    }).join("");

    var pubChips = ["전체"].concat(META.publishers).map(function (p) {
      var on = state.pub === p;
      return '<button class="chip' + (on ? " active" : "") + '" type="button" aria-pressed="' + on + '" data-action="set-pub" data-pub="' + p + '">' + p + '</button>';
    }).join("");

    var listHTML = list.length ? list.map(workCardHTML).join("") :
      '<div class="empty-card"><strong>이 조건에 맞는 카드가 없어요</strong><p>다른 학년이나 출판사를 골라 보세요.</p>' +
      '<button class="btn btn-soft" type="button" data-action="reset-filter">전체 출판사 보기</button></div>';

    return '<section class="view view-home">' +
      '<div class="hero">' +
        '<div class="hero-row"><span class="hero-eyebrow">오늘의 5분</span><span class="hero-pill">' + (daily.solved > 0 ? "오늘 " + daily.solved + "문제" : "새 출발") + '</span></div>' +
        '<h2 class="hero-title">' + esc(heroTitle) + '</h2>' +
        '<p class="hero-sub">' + esc(heroSub) + '</p>' +
        '<div class="progress-line">' +
          '<div class="progress-label"><span>내 학습 진도</span><strong>' + prog.mastered + ' / ' + prog.total + '문제 · ' + prog.pct + '%</strong></div>' +
          '<div class="bar bar-hero" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + prog.pct + '" aria-label="내 학습 진도"><span style="width:' + prog.pct + '%"></span></div>' +
        '</div>' +
        '<div class="hero-cta">' + heroCta + '</div>' +
      '</div>' +

      '<div class="section-head">' +
        '<h2>교과서별 학습 카드</h2>' +
        '<span class="section-count">' + list.length + '개</span>' +
      '</div>' +
      '<div class="grade-tabs" role="tablist" aria-label="학년 선택">' + gradeTabs + '</div>' +
      '<div class="chip-row" role="group" aria-label="출판사 선택">' + pubChips + '</div>' +
      '<p class="filter-note">' + esc(state.grade) + ' · ' + esc(state.pub === "전체" ? "모든 출판사" : state.pub + " 교과서") + ' 수록 카드 <strong>' + list.length + '개</strong></p>' +
      '<div class="work-list">' + listHTML + '</div>' +

      premiumBannerHTML() +

      '<a class="rhetoric-link" href="rhetoric-quiz.html">' +
        '<span class="rl-ico" aria-hidden="true">문</span>' +
        '<span class="rl-body"><strong>표현법 20제</strong><span>기초 문학 표현법 16선 + 5분 확인 단답 퀴즈</span></span>' +
        '<span class="rl-go" aria-hidden="true">' + ICON.arrow + '</span>' +
      '</a>' +

      '<footer class="home-foot">' +
        '<p><strong>수록 정보 안내</strong> 중1·중2는 2022 개정 교과서, 중3은 2026년 기준 2015 개정 교과서 목차로 정리했어요. 한 출판사에 교과서가 2종이면 대표 저자를 함께 표시해요.</p>' +
        '<p>줄거리·어휘 설명·퀴즈·해설은 모두 이 앱을 위해 새로 쓴 창작 콘텐츠이며, 교과서·자습서 문구를 옮기지 않았어요.</p>' +
        '<p class="foot-ver">중등국어 5분 · 1차 프로토타입 v1</p>' +
      '</footer>' +
    '</section>';
  }

  /* ───────── 카드 상세 ───────── */
  function textbookListHTML(w) {
    return '<ul class="tb-list">' + w.textbooks.map(function (t) {
      return '<li>' +
        '<span class="tb-pub tb-' + esc(t.publisher) + '">' + esc(t.publisher) + '</span>' +
        '<div class="tb-body">' +
          '<strong>' + esc(t.grade + " " + t.volume + " · " + t.curriculum) + (t.author ? " · " + esc(t.author) : "") + '</strong>' +
          '<p>' + esc(t.unit) + (t.point ? " · " + esc(t.point) : "") + '</p>' +
        '</div>' +
      '</li>';
    }).join("") + '</ul>';
  }

  function novelDetailHTML(w) {
    var chars = w.characters.map(function (c) {
      return '<li class="char-item">' +
        '<span class="char-avatar" aria-hidden="true">' + esc(c.name.replace(/[‘’'"()·\s]/g, "").slice(0, 1) || "?") + '</span>' +
        '<div><div class="char-head"><strong>' + esc(c.name) + '</strong><span class="char-role">' + esc(c.role) + '</span></div>' +
        '<p>' + esc(c.desc) + '</p></div>' +
      '</li>';
    }).join("");

    var conflicts = (w.conflict || []).map(function (c) {
      return '<li><strong>' + esc(c.label) + '</strong><p>' + esc(c.text) + '</p></li>';
    }).join("");

    return '<section class="panel">' +
        '<h2 class="panel-title">핵심 줄거리 <span class="panel-sub">' + w.summary.length + '줄</span></h2>' +
        '<ol class="summary-list">' + w.summary.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join("") + '</ol>' +
      '</section>' +
      '<section class="panel">' +
        '<h2 class="panel-title">주요 인물</h2>' +
        '<ul class="char-list">' + chars + '</ul>' +
      '</section>' +
      '<section class="panel">' +
        '<h2 class="panel-title">갈등 정리</h2>' +
        '<ul class="conflict-list">' + conflicts + '</ul>' +
      '</section>' +
      '<section class="panel panel-points">' +
        '<h2 class="panel-title">시험 포인트</h2>' +
        '<ul class="point-list">' + w.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join("") + '</ul>' +
      '</section>';
  }

  function grammarBlocksHTML(w) {
    return w.concept.blocks.map(function (b) {
      var body = "";
      if (b.type === "table") {
        body = '<div class="g-table-wrap"><table class="g-table"><thead><tr>' +
          b.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join("") +
          '</tr></thead><tbody>' + b.rows.map(function (r) {
            return '<tr>' + r.map(function (cell, i) { return i === 0 ? '<th scope="row">' + esc(cell) + '</th>' : '<td>' + esc(cell) + '</td>'; }).join("") + '</tr>';
          }).join("") + '</tbody></table></div>';
      } else {
        body = '<ul class="g-list">' + b.items.map(function (it) { return '<li>' + esc(it) + '</li>'; }).join("") + '</ul>';
      }
      return '<div class="g-block"><h3>' + esc(b.heading) + '</h3>' + body + '</div>';
    }).join("");
  }

  function grammarDetailHTML(w) {
    return '<section class="panel concept-panel">' +
        '<div class="concept-head"><span class="concept-badge">1분 핵심 개념 카드</span><h2 class="panel-title">' + esc(w.title) + '</h2></div>' +
        '<p class="concept-oneliner">' + esc(w.concept.oneLiner) + '</p>' +
        grammarBlocksHTML(w) +
      '</section>' +
      '<section class="panel panel-points">' +
        '<h2 class="panel-title">시험 포인트</h2>' +
        '<ul class="point-list">' + w.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join("") + '</ul>' +
      '</section>';
  }

  function detailHTML() {
    var w = workById(state.route.params.id);
    if (!w) return '<section class="view"><div class="empty-card"><strong>카드를 찾을 수 없어요</strong></div></section>';
    var qs = workQuestions(w.id);
    var badges = (isGrammar(w) ? '<span class="badge badge-grammar">문법</span>' : '<span class="badge badge-novel">' + esc(w.genre) + '</span>') +
      w.grades.map(function (g) { return '<span class="badge badge-grade">' + esc(g) + '</span>'; }).join("") +
      (w.level ? '<span class="badge badge-level">' + esc(w.level) + '</span>' : "");

    var levelNote = w.levelNote ? '<div class="notice-box"><strong>' + esc(w.level) + '</strong><p>' + esc(w.levelNote) + '</p></div>' : "";

    return '<section class="view view-detail">' +
      '<div class="detail-hero">' +
        '<div class="badge-row">' + badges + '</div>' +
        '<h1 class="detail-title">' + esc(w.title) + '</h1>' +
        '<p class="detail-author">' + esc(w.author) + (w.type === "novel" ? " · " + esc(w.genre) : "") + '</p>' +
        '<p class="detail-tagline">' + esc(w.tagline) + '</p>' +
      '</div>' +
      levelNote +
      '<section class="panel">' +
        '<h2 class="panel-title">우리 교과서 수록 정보</h2>' +
        textbookListHTML(w) +
      '</section>' +
      (isGrammar(w) ? grammarDetailHTML(w) : novelDetailHTML(w)) +
      '<section class="panel">' +
        '<h2 class="panel-title">필수 어휘 <span class="panel-sub">' + w.vocab.length + '개</span></h2>' +
        '<ul class="vocab-list">' + w.vocab.map(function (v) {
          return '<li><div class="vocab-word"><strong>' + esc(v.word) + '</strong>' + (v.hanja ? '<span>' + esc(v.hanja) + '</span>' : "") + '</div><p>' + esc(v.meaning) + '</p></li>';
        }).join("") + '</ul>' +
      '</section>' +
      '<div class="sticky-cta">' +
        '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="detail-quiz" data-id="' + w.id + '">이 카드 스피드 퀴즈 ' + qs.length + '문제 풀기</button>' +
      '</div>' +
    '</section>';
  }

  /* ───────── 스피드 퀴즈 설정 ───────── */
  function poolFor(category, workId) {
    return DATA.questions.filter(function (q) {
      var w = workById(q.workId);
      if (!w || w.hidden) return false;
      if (category !== "전체" && q.category !== category) return false;
      if (workId !== "전체" && q.workId !== workId) return false;
      return true;
    });
  }

  function setupCountLabel(c) { return c === "all" ? "전체" : c + "문제"; }

  function quizSetupHTML() {
    var cfg = state.quizSetup;
    var pool = poolFor(cfg.category, cfg.workId);
    var n = cfg.count === "all" ? pool.length : Math.min(cfg.count, pool.length);

    var catChips = META.categories.map(function (c) {
      var on = cfg.category === c;
      return '<button class="chip' + (on ? " active" : "") + '" type="button" aria-pressed="' + on + '" data-action="set-qcat" data-cat="' + c + '">' + c + '</button>';
    }).join("");

    var workChips = '<button class="chip' + (cfg.workId === "전체" ? " active" : "") + '" type="button" aria-pressed="' + (cfg.workId === "전체") + '" data-action="set-qwork" data-work="전체">전체 작품</button>' +
      visibleWorks().map(function (w) {
        var on = cfg.workId === w.id;
        return '<button class="chip' + (on ? " active" : "") + '" type="button" aria-pressed="' + on + '" data-action="set-qwork" data-work="' + w.id + '">' + (isGrammar(w) ? "문법 · " : "") + esc(w.title) + '</button>';
      }).join("");

    var countChips = [5, 10, "all"].map(function (c) {
      var on = cfg.count === c;
      return '<button class="chip' + (on ? " active" : "") + '" type="button" aria-pressed="' + on + '" data-action="set-qcount" data-count="' + c + '">' + setupCountLabel(c) + '</button>';
    }).join("");

    var quick = visibleWorks().map(function (w) {
      var qn = workQuestions(w.id).length;
      return '<button class="quick-row" type="button" data-action="start-work-quiz" data-id="' + w.id + '">' +
        '<span class="quick-title">' + esc(w.title) + ' <em>' + esc(w.author) + '</em></span>' +
        '<span class="quick-side">' + qn + '문제 ' + ICON.arrow + '</span>' +
      '</button>';
    }).join("");

    var poolInfo = pool.length
      ? '조건에 맞는 문제 <strong>' + pool.length + '개</strong> 중에서 <strong>' + n + '문제</strong>를 랜덤으로 풀어요.'
      : '이 조합에는 문제가 없어요. 범위를 바꿔 보세요.';

    return '<section class="view view-quiz-setup">' +
      '<p class="page-intro">4지선다와 O/X 퀴즈가 섞여 있어요. 답을 고르면 바로 정답·해설이 나오고, 틀린 문제는 오답노트에 자동으로 모여요.</p>' +
      '<section class="panel setup-panel">' +
        '<h2 class="panel-title"><span class="step-num">1</span> 무엇을 풀까요?</h2>' +
        '<div class="chip-row wrap">' + catChips + '</div>' +
        '<h2 class="panel-title"><span class="step-num">2</span> 어떤 작품·단원?</h2>' +
        '<div class="chip-row wrap">' + workChips + '</div>' +
        '<h2 class="panel-title"><span class="step-num">3</span> 문제 수</h2>' +
        '<div class="chip-row">' + countChips + '</div>' +
        '<p class="pool-info">' + poolInfo + '</p>' +
        '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="start-quiz"' + (pool.length ? "" : " disabled") + '>' + (pool.length ? n + "문제 퀴즈 시작하기" : "문제 없음") + '</button>' +
      '</section>' +
      '<section class="panel">' +
        '<h2 class="panel-title">작품별로 바로 풀기</h2>' +
        '<div class="quick-list">' + quick + '</div>' +
      '</section>' +
    '</section>';
  }

  /* ───────── 퀴즈 풀이 ───────── */
  function choiceCircle(i) { return ["①", "②", "③", "④"][i] || String(i + 1); }
  function answerLabel(q) {
    if (q.type === "ox") return q.answer ? "O (맞다)" : "X (틀리다)";
    return choiceCircle(q.answer) + " " + q.options[q.answer];
  }
  function selectedLabel(q, sel) {
    if (sel === null || sel === undefined) return "—";
    if (q.type === "ox") return sel ? "O (맞다)" : "X (틀리다)";
    if (typeof sel === "number") return choiceCircle(sel) + " " + (q.options[sel] || "");
    return String(sel);
  }

  function quizFeedbackHTML(q, selected, correct, wasWrong) {
    var headText;
    if (correct) headText = wasWrong ? "정답! 오답노트에서 뺐어요." : "정답이에요!";
    else headText = "아쉬워요. 오답노트에 자동 저장했어요.";
    return '<div id="feedback" class="feedback ' + (correct ? "ok" : "no") + '" role="status">' +
      '<div class="fb-head"><span class="fb-icon" aria-hidden="true">' + (correct ? ICON.check : ICON.close) + '</span><strong>' + esc(headText) + '</strong></div>' +
      (correct ? "" : '<p class="fb-answer">정답은 <strong>' + esc(answerLabel(q)) + '</strong></p>') +
      '<p class="fb-explain">' + esc(q.explain) + '</p>' +
    '</div>';
  }

  function quizHTML() {
    var quiz = state.quiz;
    if (!quiz) return "";
    var q = questionById(quiz.ids[quiz.idx]);
    if (!q) return "";
    var total = quiz.ids.length;
    var answered = !!quiz.current;
    var selected = quiz.current ? quiz.current.selected : null;
    var correct = quiz.current ? quiz.current.correct : false;
    var wasWrong = quiz.current ? quiz.current.wasWrong : false;
    var isLast = quiz.idx === total - 1;
    var pctNow = Math.round(((quiz.idx + (answered ? 1 : 0)) / total) * 100);

    var body;
    if (q.type === "choice") {
      body = '<div class="options">' + q.options.map(function (opt, i) {
        var cls = "option";
        var mark = "";
        if (answered) {
          if (i === q.answer) { cls += " is-correct"; mark = "✓"; }
          else if (i === selected) { cls += " is-wrong"; mark = "✕"; }
          else cls += " is-dim";
        }
        return '<button class="' + cls + '" type="button" data-action="quiz-answer" data-val="' + i + '"' + (answered ? " disabled" : "") + '>' +
          '<span class="opt-num">' + (i + 1) + '</span>' +
          '<span class="opt-text">' + esc(opt) + '</span>' +
          '<span class="opt-mark" aria-hidden="true">' + mark + '</span>' +
        '</button>';
      }).join("") + '</div>';
    } else {
      var oCls = "ox-btn";
      var xCls = "ox-btn";
      if (answered) {
        if (q.answer === true) oCls += " is-correct"; else oCls += (selected === true ? " is-wrong" : " is-dim");
        if (q.answer === false) xCls += " is-correct"; else xCls += (selected === false ? " is-wrong" : " is-dim");
      }
      body = '<div class="ox-row">' +
        '<button class="' + oCls + '" type="button" data-action="quiz-answer" data-val="true"' + (answered ? " disabled" : "") + '><span class="ox-letter">O</span><span class="ox-cap">맞다</span></button>' +
        '<button class="' + xCls + '" type="button" data-action="quiz-answer" data-val="false"' + (answered ? " disabled" : "") + '><span class="ox-letter">X</span><span class="ox-cap">틀리다</span></button>' +
      '</div>';
    }

    var w = workById(q.workId);
    var workLabel = w && w.hidden ? "사진 오답 변형" : workTitle(q.workId);

    return '<section class="view view-quiz">' +
      '<div class="quiz-top">' +
        '<div class="quiz-meta">' +
          '<span class="badge badge-cat">' + esc(q.category) + '</span>' +
          '<span class="quiz-work">' + esc(workLabel) + '</span>' +
          '<span class="quiz-count">' + (quiz.idx + 1) + ' / ' + total + '</span>' +
        '</div>' +
        '<div class="bar bar-lg" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pctNow + '" aria-label="퀴즈 진행률"><span style="width:' + pctNow + '%"></span></div>' +
        (quiz.mode === "retry" ? '<p class="quiz-mode-note">오답노트 다시 풀기 · 맞히면 오답노트에서 빠져요</p>' : "") +
        (quiz.mode === "photo" ? '<p class="quiz-mode-note">사진 오답 변형 퀴즈 · 같은 개념을 한 번 더 확인해요</p>' : "") +
      '</div>' +
      '<div class="q-card">' +
        '<span class="q-type">' + (q.type === "ox" ? "O / X 퀴즈" : "4지선다") + '</span>' +
        '<h2 class="q-prompt">' + esc(q.prompt) + '</h2>' +
        body +
      '</div>' +
      (answered ? quizFeedbackHTML(q, selected, correct, wasWrong) : '<p class="quiz-tip">정답을 고르면 바로 해설이 나와요.</p>') +
      (answered ? '<div class="quiz-next-wrap"><button class="btn btn-primary btn-block btn-lg" type="button" data-action="quiz-next">' + (isLast ? "결과 보기" : "다음 문제") + '</button></div>' : '') +
    '</section>';
  }

  /* ───────── 결과 ───────── */
  function resultMessage(p) {
    if (p >= 90) return "거의 다 맞혔어요! 시험 준비 완료!";
    if (p >= 70) return "잘했어요! 틀린 것만 다시 보면 완벽해요";
    if (p >= 40) return "좋아요. 틀린 문제를 다시 풀어 봐요";
    return "괜찮아요. 틀린 문제만 다시 풀면 돼요!";
  }

  function resultHTML() {
    var r = state.result;
    if (!r) return "";
    var p = pct(r.correct, r.total);
    var wrongItems = r.answers.filter(function (a) { return !a.correct; });
    var color = p >= 70 ? "#0EA37A" : (p >= 40 ? "#F5A524" : "#E5484D");

    var wrongHTML = "";
    if (wrongItems.length) {
      wrongHTML = '<section class="panel">' +
        '<h2 class="panel-title">이번에 틀린 문제 <span class="panel-sub">' + wrongItems.length + '개</span></h2>' +
        '<ul class="result-wrong-list">' + wrongItems.map(function (a) {
          var q = questionById(a.qid);
          if (!q) return "";
          return '<li>' +
            '<p class="rw-prompt">' + esc(q.prompt) + '</p>' +
            '<p class="rw-line">내 답 <span class="ans-wrong">' + esc(selectedLabel(q, a.selected)) + '</span> · 정답 <span class="ans-right">' + esc(answerLabel(q)) + '</span></p>' +
            '<p class="rw-explain">' + esc(q.explain) + '</p>' +
          '</li>';
        }).join("") + '</ul>' +
      '</section>';
    }

    var extraNote = "";
    if (r.mode === "retry" && r.resolved > 0) {
      extraNote = '<p class="result-note">' + r.resolved + '개를 오답노트에서 지웠어요.' + (wrongCount() === 0 ? " 오답노트가 비었어요!" : "") + '</p>';
    }

    return '<section class="view view-result">' +
      '<div class="result-hero">' +
        '<div class="score-ring" style="--pct:' + p + '%;--ring:' + color + '" role="img" aria-label="정답률 ' + p + '%"><div><strong>' + r.correct + '</strong><span>/ ' + r.total + '</span></div></div>' +
        '<h1>' + esc(resultMessage(p)) + '</h1>' +
        '<p class="result-meta">' + esc(r.title) + (r.scopeLabel ? " · " + esc(r.scopeLabel) : "") + '</p>' +
        '<div class="result-stats">' +
          '<div><strong>' + r.correct + '</strong><span>정답</span></div>' +
          '<div><strong>' + (r.total - r.correct) + '</strong><span>오답</span></div>' +
          '<div><strong>' + r.resolved + '</strong><span>오답노트에서 뺌</span></div>' +
        '</div>' +
        extraNote +
      '</div>' +
      wrongHTML +
      '<div class="result-actions">' +
        (wrongItems.length ? '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="result-retry">틀린 문제만 다시 풀기 (' + wrongItems.length + ')</button>' : '') +
        '<button class="btn btn-soft btn-block" type="button" data-action="result-again">같은 범위로 다시 풀기</button>' +
        '<button class="btn btn-ghost btn-block" type="button" data-action="go-home">홈으로</button>' +
      '</div>' +
    '</section>';
  }

  /* ───────── 오답노트 ───────── */
  function wrongHTML() {
    var wrong = getWrong();
    var ids = wrongIdsSorted();

    if (!ids.length) {
      return '<section class="view view-wrong">' +
        '<div class="empty-card empty-wrong">' +
          '<span class="empty-ico" aria-hidden="true">' + ICON.check + '</span>' +
          '<strong>아직 틀린 문제가 없어요</strong>' +
          '<p>스피드 퀴즈를 풀면 틀린 문제가 여기에 자동으로 모여요.<br>시험 직전에 ‘틀린 문제만 다시 풀기’로 5분 만에 복습해요.</p>' +
          '<button class="btn btn-primary" type="button" data-action="tab" data-tab="quiz-setup">스피드 퀴즈 풀러 가기</button>' +
        '</div>' +
      '</section>';
    }

    var items = ids.map(function (id) {
      var q = questionById(id);
      if (!q) return "";
      var w = wrong[id];
      var opened = !!state.openWrong[id];
      var workLabel = (workById(q.workId) && workById(q.workId).hidden) ? "사진 오답 변형" : workTitle(q.workId);
      return '<li class="wrong-item">' +
        '<div class="wi-head">' +
          '<span class="badge badge-cat">' + esc(q.category) + '</span>' +
          '<span class="wi-work">' + esc(workLabel) + '</span>' +
          '<span class="wi-count">' + (w.count || 1) + '번 틀림</span>' +
        '</div>' +
        '<p class="wi-prompt">' + esc(q.prompt) + '</p>' +
        '<p class="wi-ans">내 답 <span class="ans-wrong">' + esc(selectedLabel(q, w.lastChoice)) + '</span> · 정답 <span class="ans-right">' + esc(answerLabel(q)) + '</span></p>' +
        (opened ? '<p class="wi-explain">' + esc(q.explain) + '</p>' : "") +
        '<div class="wi-actions">' +
          '<button class="mini-btn" type="button" data-action="wrong-toggle" data-id="' + q.id + '">' + (opened ? "해설 닫기" : "해설 보기") + '</button>' +
          '<button class="mini-btn danger" type="button" data-action="wrong-remove" data-id="' + q.id + '">오답노트에서 빼기</button>' +
        '</div>' +
      '</li>';
    }).join("");

    return '<section class="view view-wrong">' +
      '<div class="wrong-summary">' +
        '<div class="ws-row"><div><strong class="ws-num">' + ids.length + '</strong><span class="ws-label">개 틀린 문제</span></div><span class="ws-hint">맞히면 자동으로 빠져요</span></div>' +
        '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="wrong-start">틀린 문제만 다시 풀기 (' + ids.length + ')</button>' +
        '<button class="link-btn" type="button" data-action="wrong-clear-open">오답노트 전체 비우기</button>' +
      '</div>' +
      '<ul class="wrong-list">' + items + '</ul>' +
    '</section>';
  }

  /* ───────── 사진 오답 (프리미엄) ───────── */
  function analysisStepsHTML() {
    return ANALYSIS_STEPS.map(function (s, i) {
      var cls = i < state.photoStep ? "done" : (i === state.photoStep ? "active" : "");
      return '<li class="' + cls + '"><span class="as-dot" aria-hidden="true">' + (i < state.photoStep ? "✓" : (i + 1)) + '</span><span>' + esc(s) + '</span></li>';
    }).join("");
  }

  function photoHTML() {
    var pass = getPass();
    return '<section class="view view-photo">' +
      '<div class="photo-hero">' +
        '<span class="premium-pill">' + ICON.spark + ' ' + (pass.premium ? "패스 체험 중" : "PREMIUM") + '</span>' +
        '<h1>사진 찍어<br>오답 다시 풀기</h1>' +
        '<p>시험지·문제집에서 틀린 문제를 사진으로 찍어 올리면, AI가 틀린 개념을 찾아 <strong>비슷한 변형 문제</strong>로 다시 풀게 해 줘요.</p>' +
      '</div>' +

      '<ol class="steps">' +
        '<li><span class="step-no">1</span><div><strong>사진 올리기</strong><p>시험지·문제집의 오답 부분을 찍거나 샘플 시험지를 골라요.</p></div></li>' +
        '<li><span class="step-no">2</span><div><strong>AI가 틀린 개념 찾기</strong><p>빨간 펜 표시와 문제를 읽고 틀린 개념을 정리해요.</p></div></li>' +
        '<li><span class="step-no">3</span><div><strong>변형 퀴즈 풀기</strong><p>같은 개념을 묻는 새 문제로 다시 확인해요.</p></div></li>' +
      '</ol>' +

      '<div class="sample-card">' +
        '<img class="sample-thumb" src="assets/sample-exam.jpg" alt="중2 국어 샘플 시험지" width="120" height="160">' +
        '<div class="sample-info"><strong>샘플 시험지로 체험하기</strong><p>오답 3곳이 빨간 펜으로 표시된 중2 국어 시험지로 사진 인식부터 변형 퀴즈까지 전체 과정을 체험해요.</p></div>' +
      '</div>' +
      '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="photo-sample">샘플 시험지로 체험하기</button>' +
      '<button class="btn btn-soft btn-block" type="button" data-action="photo-upload">' + ICON.camera + ' 내 시험지 사진 올리기 <span class="btn-side">' + (pass.premium ? "체험 가능" : "유료 패스 · 체험 가능") + '</span></button>' +

      '<div class="pass-box">' +
        '<div class="pass-box-text"><strong>사진 오답 다시 풀기 이용권</strong><p>시험 직전 7일 패스 4,900원 · 월 패스 9,900원 · 한 학기 패스 24,900원</p></div>' +
        '<button class="mini-btn" type="button" data-action="paywall-open">이용권 보기</button>' +
      '</div>' +
      (pass.premium ? '<button class="link-btn" type="button" data-action="pass-off">프로토타입 패스 체험 끄기</button>' : "") +
      '<p class="proto-note">지금은 1차 프로토타입이에요. 실제 결제와 AI 서버 연결은 정식 버전에서 붙어요.</p>' +
    '</section>';
  }

  function photoAnalyzingHTML() {
    var ph = state.photo;
    if (!ph) return '<section class="view"><div class="empty-card"><strong>사진이 없어요</strong></div></section>';
    return '<section class="view view-photo-analyzing">' +
      '<div class="analyze-photo">' +
        '<img src="' + esc(ph.src) + '" alt="분석 중인 시험지 사진">' +
        '<div class="scan-line" aria-hidden="true"></div>' +
        '<div class="scan-progress"><span id="scanFill" style="width:0%"></span></div>' +
        '<span class="analyze-tag">AI 분석 중…</span>' +
      '</div>' +
      '<div class="panel analyze-panel">' +
        '<h2 class="panel-title">' + (ph.isSample ? "샘플 시험지를 분석하고 있어요" : "올린 사진을 분석하고 있어요") + '</h2>' +
        '<ul class="analysis-steps" id="photoSteps">' + analysisStepsHTML() + '</ul>' +
        '<p class="proto-note">' + (ph.isSample ? "잠시만요. 빨간 펜 표시를 읽고 변형 문제를 만들고 있어요." : "프로토타입에서는 샘플 오답으로 시연해요. 정식 버전에서는 사진 속 글씨를 AI가 실제로 판독해요.") + '</p>' +
      '</div>' +
      '<button class="btn btn-ghost btn-block" type="button" data-action="photo-cancel">분석 취소하고 돌아가기</button>' +
    '</section>';
  }

  function photoResultHTML() {
    var ph = state.photo;
    if (!ph) return "";
    var sa = DATA.sampleAnalysis;
    var items = sa.items.map(function (it) {
      return '<li class="concept-item">' +
        '<div class="cl-head"><span class="cl-no">' + esc(it.no) + '</span><span class="cl-topic">' + esc(it.topic) + '</span></div>' +
        '<h3>' + esc(it.concept) + '</h3>' +
        '<p class="cl-note">' + esc(it.note) + '</p>' +
        '<p class="cl-wrong">틀린 답 <span>' + esc(it.wrong) + '</span> → 같은 개념 변형 문제 준비 완료</p>' +
      '</li>';
    }).join("");

    return '<section class="view view-photo-result">' +
      '<div class="analysis-head">' +
        '<span class="premium-pill">' + ICON.spark + ' AI 분석 결과</span>' +
        '<h1>오답 ' + sa.items.length + '곳을 찾았어요</h1>' +
        '<p>' + (ph.isSample ? "샘플 시험지에서 읽어 낸 결과예요." : "업로드한 사진으로 시연한 분석 결과예요.") + '</p>' +
      '</div>' +
      '<div class="analysis-photo"><img src="' + esc(ph.src) + '" alt="분석한 시험지 사진"></div>' +
      '<ul class="concept-list">' + items + '</ul>' +
      '<p class="proto-note">' + (ph.isSample ? "분석 결과는 체험용 예시예요. 정식 버전에서는 사진을 올리면 같은 방식으로 AI가 틀린 개념을 찾아요." : "프로토타입에서는 사진 속 글씨를 실제로 판독하지 않고 샘플 오답으로 시연했어요. 정식 버전에서는 AI 서버가 사진을 읽어 이 결과를 만들어요.") + '</p>' +
      '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="photo-start-quiz">변형 퀴즈 ' + sa.qids.length + '문제 풀기</button>' +
      '<button class="btn btn-ghost btn-block" type="button" data-action="tab" data-tab="photo">다른 사진으로 다시 하기</button>' +
    '</section>';
  }

  /* ───────── 바텀시트 ───────── */
  function sheetHTML(kind) {
    if (kind === "paywall") {
      var pass = getPass();
      var plans = META.passes.map(function (p) {
        return '<li class="plan' + (p.badge ? " popular" : "") + '">' +
          '<div class="plan-main"><strong>' + esc(p.name) + '</strong>' + (p.badge ? '<span class="plan-badge">' + esc(p.badge) + '</span>' : "") +
          '<p>' + esc(p.desc) + ' · ' + esc(p.period) + '</p></div>' +
          '<span class="plan-price">' + esc(p.price) + '</span>' +
        '</li>';
      }).join("");
      return '<div class="sheet-grab" aria-hidden="true"></div>' +
        '<div class="sheet-head"><h2 id="sheetTitle">사진 오답 다시 풀기 이용권</h2>' +
        '<button class="icon-btn" type="button" data-action="sheet-close" aria-label="닫기">' + ICON.close + '</button></div>' +
        '<p class="sheet-desc">시험지 사진에서 틀린 개념을 찾아 변형 문제를 만드는 기능은 AI 사용료가 들어서 유료 패스 전용이에요.</p>' +
        '<ul class="plan-list">' + plans + '</ul>' +
        '<p class="proto-note">프로토타입 예시 가격이에요. 실제 결제는 연결되어 있지 않아요.</p>' +
        '<button class="btn btn-primary btn-block btn-lg" type="button" data-action="pass-demo-on">' + (pass.premium ? "패스 체험 계속하기" : "패스 체험해 보기 (프로토타입)") + '</button>' +
        '<button class="btn btn-soft btn-block" type="button" data-action="photo-sample-close">샘플로 무료 체험하기</button>' +
        '<button class="link-btn" type="button" data-action="sheet-close">닫기</button>';
    }
    if (kind === "clear-wrong") {
      var n = wrongCount();
      return '<div class="sheet-grab" aria-hidden="true"></div>' +
        '<div class="sheet-head"><h2 id="sheetTitle">오답노트를 비울까요?</h2>' +
        '<button class="icon-btn" type="button" data-action="sheet-close" aria-label="닫기">' + ICON.close + '</button></div>' +
        '<p class="sheet-desc">지금까지 모인 틀린 문제 ' + n + '개가 모두 사라져요. 되돌릴 수 없어요.</p>' +
        '<button class="btn btn-danger btn-block btn-lg" type="button" data-action="wrong-clear-confirm">모두 비우기</button>' +
        '<button class="btn btn-ghost btn-block" type="button" data-action="sheet-close">취소</button>';
    }
    return "";
  }

  function renderSheet() {
    var layer = $("sheetLayer");
    if (!state.sheet) { layer.hidden = true; $("sheet").innerHTML = ""; return; }
    $("sheet").innerHTML = sheetHTML(state.sheet);
    layer.hidden = false;
  }

  /* ───────── 토스트 ───────── */
  var toastTimer = null;
  function showToast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
      el.hidden = true;
    }, 2400);
  }

  /* ───────── 렌더 ───────── */
  function viewHTML() {
    switch (state.route.name) {
      case "home": return homeHTML();
      case "detail": return detailHTML();
      case "quiz-setup": return quizSetupHTML();
      case "quiz": return quizHTML();
      case "result": return resultHTML();
      case "wrong": return wrongHTML();
      case "photo": return photoHTML();
      case "photo-analyzing": return photoAnalyzingHTML();
      case "photo-result": return photoResultHTML();
      default: return homeHTML();
    }
  }

  function render() {
    var r = state.route.name;
    document.body.dataset.route = r;
    $("topbar").innerHTML = topbarHTML();
    $("main").innerHTML = viewHTML();

    var isTab = TAB_ROUTES.indexOf(r) >= 0;
    var tabbar = $("tabbar");
    tabbar.hidden = !isTab;
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      var on = isTab && btn.dataset.tab === r;
      btn.classList.toggle("active", on);
      if (on) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    });
    var wc = wrongCount();
    var badge = $("wrongBadge");
    badge.hidden = wc === 0;
    badge.textContent = wc > 99 ? "99+" : String(wc);

    renderSheet();

    if (r === "photo-analyzing") schedulePhotoAnalysis();
  }

  /* ───────── 퀴즈 흐름 ───────── */
  function buildSetupIds() {
    var pool = poolFor(state.quizSetup.category, state.quizSetup.workId);
    var cfg = state.quizSetup;
    var n = cfg.count === "all" ? pool.length : Math.min(cfg.count, pool.length);
    return shuffle(pool.map(function (q) { return q.id; })).slice(0, n);
  }

  function setupScopeLabel() {
    var cfg = state.quizSetup;
    var w = cfg.workId === "전체" ? "전체 작품" : workTitle(cfg.workId);
    return (cfg.category === "전체" ? "전체 범위" : cfg.category) + " · " + w;
  }

  function startQuiz(opts) {
    if (!opts.ids || !opts.ids.length) { showToast("조건에 맞는 문제가 없어요. 범위를 바꿔 보세요."); return; }
    state.quiz = {
      ids: opts.ids.slice(),
      idx: 0,
      mode: opts.mode || "normal",
      title: opts.title || "스피드 퀴즈",
      scopeLabel: opts.scopeLabel || "",
      source: opts.source || { type: "ids", ids: opts.ids.slice() },
      current: null,
      answers: []
    };
    setRoute("quiz");
  }

  function idsFromSource(src) {
    if (!src) return [];
    if (src.type === "filter") {
      var pool = poolFor(src.category, src.workId);
      var n = src.count === "all" ? pool.length : Math.min(src.count, pool.length);
      return shuffle(pool.map(function (q) { return q.id; })).slice(0, n);
    }
    return shuffle(src.ids || []);
  }

  function answerQuestion(selected) {
    var quiz = state.quiz;
    if (!quiz || quiz.current) return;
    var q = questionById(quiz.ids[quiz.idx]);
    if (!q) return;
    var correct = (selected === q.answer);

    var wrong = getWrong();
    var wasWrong = !!wrong[q.id];
    var solved = getSolved();
    var prev = solved[q.id] || { everCorrect: false, attempts: 0 };

    solved[q.id] = {
      correct: correct,
      everCorrect: !!(prev.everCorrect || correct),
      attempts: (prev.attempts || 0) + 1,
      lastAt: Date.now()
    };
    saveJSON(KEYS.solved, solved);

    if (!correct) {
      wrong[q.id] = { count: ((wrong[q.id] && wrong[q.id].count) || 0) + 1, lastAt: Date.now(), lastChoice: selected };
    } else if (wrong[q.id]) {
      delete wrong[q.id];
    }
    saveWrong(wrong);
    bumpDaily(correct);

    quiz.current = { selected: selected, correct: correct, wasWrong: wasWrong };
    quiz.answers.push({ qid: q.id, selected: selected, correct: correct, wasWrong: wasWrong });

    render();
    var fb = $("feedback");
    if (fb && fb.scrollIntoView) {
      try { fb.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
    }
  }

  function finishQuiz() {
    var quiz = state.quiz;
    if (!quiz) return;
    var correctN = quiz.answers.filter(function (a) { return a.correct; }).length;
    state.result = {
      mode: quiz.mode,
      title: quiz.title,
      scopeLabel: quiz.scopeLabel,
      source: quiz.source,
      total: quiz.answers.length,
      correct: correctN,
      resolved: quiz.answers.filter(function (a) { return a.correct && a.wasWrong; }).length,
      wrongIds: quiz.answers.filter(function (a) { return !a.correct; }).map(function (a) { return a.qid; }),
      answers: quiz.answers.slice()
    };
    state.quiz = null;
    setRoute("result");
  }

  function startWrongRetry(ids, title, scopeLabel) {
    var list = (ids && ids.length ? ids : wrongIdsSorted()).slice();
    if (!list.length) { showToast("오답노트가 비었어요. 먼저 퀴즈를 풀어 보세요."); return; }
    startQuiz({
      ids: shuffle(list),
      mode: "retry",
      title: title || "틀린 문제 다시 풀기",
      scopeLabel: scopeLabel || "오답노트에서 모은 문제",
      source: { type: "ids", ids: list }
    });
  }

  /* ───────── 사진 분석 타이머 ───────── */
  function schedulePhotoAnalysis() {
    state.photoStep = 0;
    var stepsEl = $("photoSteps");
    if (stepsEl) stepsEl.innerHTML = analysisStepsHTML();
    var fill = $("scanFill");
    if (fill) fill.style.width = "0%";

    ANALYSIS_STEPS.forEach(function (_, i) {
      var t = setTimeout(function () {
        if (state.route.name !== "photo-analyzing") return;
        state.photoStep = i + 1;
        var el = $("photoSteps");
        if (el) el.innerHTML = analysisStepsHTML();
        var f = $("scanFill");
        if (f) f.style.width = Math.round(((i + 1) / ANALYSIS_STEPS.length) * 100) + "%";
        if (i === ANALYSIS_STEPS.length - 1) {
          var t2 = setTimeout(function () {
            if (state.route.name === "photo-analyzing") setRoute("photo-result");
          }, 600);
          state.timers.push(t2);
        }
      }, 650 * (i + 1));
      state.timers.push(t);
    });
  }

  function openPaywall() { state.sheet = "paywall"; renderSheet(); try { $("sheet").focus(); } catch (e) {} }
  function closeSheet() { state.sheet = null; renderSheet(); }

  function startSamplePhoto(closeSheetFirst) {
    if (closeSheetFirst) state.sheet = null;
    state.photo = { src: "assets/sample-exam.jpg", name: "샘플 시험지", isSample: true };
    var pass = getPass(); pass.sampleUsed = (pass.sampleUsed || 0) + 1; setPass(pass);
    setRoute("photo-analyzing");
  }

  /* ───────── 이벤트 ───────── */
  document.addEventListener("click", function (e) {
    var el = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!el) return;
    var action = el.dataset.action;

    switch (action) {
      case "tab": {
        var tab = el.dataset.tab;
        if (tab && tab !== state.route.name) setRoute(tab);
        break;
      }
      case "set-grade":
        state.grade = el.dataset.grade; saveUI(); rerenderKeepScroll();
        break;
      case "set-pub":
        state.pub = el.dataset.pub; saveUI(); rerenderKeepScroll();
        break;
      case "reset-filter":
        state.pub = "전체"; saveUI(); rerenderKeepScroll();
        break;
      case "open-work":
        state.detailReturn = TAB_ROUTES.indexOf(state.route.name) >= 0 ? state.route.name : "home";
        setRoute("detail", { id: el.dataset.id });
        break;
      case "detail-back":
        setRoute(state.detailReturn || "home");
        break;
      case "detail-quiz": {
        var w = workById(el.dataset.id);
        if (!w) break;
        var qs = workQuestions(w.id).map(function (q) { return q.id; });
        startQuiz({
          ids: shuffle(qs), mode: "normal", title: w.title + " 퀴즈",
          scopeLabel: (w.grades && w.grades.length ? w.grades.join("·") + " · " : "") + (isGrammar(w) ? "문법" : w.genre),
          source: { type: "filter", category: "전체", workId: w.id, count: "all" }
        });
        break;
      }
      case "set-qcat":
        state.quizSetup.category = el.dataset.cat; rerenderKeepScroll();
        break;
      case "set-qwork":
        state.quizSetup.workId = el.dataset.work; rerenderKeepScroll();
        break;
      case "set-qcount":
        state.quizSetup.count = el.dataset.count === "all" ? "all" : parseInt(el.dataset.count, 10); rerenderKeepScroll();
        break;
      case "start-quiz": {
        var cfg = state.quizSetup;
        var pool = poolFor(cfg.category, cfg.workId);
        if (!pool.length) { showToast("조건에 맞는 문제가 없어요. 범위를 바꿔 보세요."); break; }
        var ids = buildSetupIds();
        startQuiz({
          ids: ids, mode: "normal", title: "스피드 퀴즈", scopeLabel: setupScopeLabel(),
          source: { type: "filter", category: cfg.category, workId: cfg.workId, count: cfg.count }
        });
        break;
      }
      case "start-work-quiz": {
        var w2 = workById(el.dataset.id);
        if (!w2) break;
        var ids2 = workQuestions(w2.id).map(function (q) { return q.id; });
        startQuiz({
          ids: shuffle(ids2), mode: "normal", title: w2.title + " 퀴즈",
          scopeLabel: (w2.grades && w2.grades.length ? w2.grades.join("·") + " · " : "") + (isGrammar(w2) ? "문법" : w2.genre),
          source: { type: "filter", category: "전체", workId: w2.id, count: "all" }
        });
        break;
      }
      case "quiz-answer": {
        var q = state.quiz ? questionById(state.quiz.ids[state.quiz.idx]) : null;
        if (!q) break;
        var val = q.type === "ox" ? (el.dataset.val === "true") : parseInt(el.dataset.val, 10);
        answerQuestion(val);
        break;
      }
      case "quiz-next":
        if (!state.quiz) break;
        if (state.quiz.idx < state.quiz.ids.length - 1) {
          state.quiz.idx += 1; state.quiz.current = null;
          render(); window.scrollTo(0, 0);
          try { $("main").focus({ preventScroll: true }); } catch (err) {}
        } else {
          finishQuiz();
        }
        break;
      case "quiz-quit":
        state.quiz = null;
        setRoute("quiz-setup");
        showToast("퀴즈를 그만뒀어요. 푼 문제는 오답노트에 저장돼요.");
        break;
      case "result-retry":
        if (state.result) startWrongRetry(state.result.wrongIds, "틀린 문제 다시 풀기", state.result.title + "에서 틀린 문제");
        break;
      case "result-again":
        if (!state.result) break;
        {
          var r = state.result;
          var againIds = idsFromSource(r.source);
          if (!againIds.length) { showToast("다시 풀 문제가 없어요."); break; }
          startQuiz({ ids: againIds, mode: r.mode, title: r.title, scopeLabel: r.scopeLabel, source: r.source });
        }
        break;
      case "go-home":
        state.result = null;
        setRoute("home");
        break;
      case "wrong-start":
        startWrongRetry();
        break;
      case "wrong-toggle": {
        var id = el.dataset.id;
        state.openWrong[id] = !state.openWrong[id];
        rerenderKeepScroll();
        break;
      }
      case "wrong-remove": {
        var w3 = getWrong();
        if (w3[el.dataset.id]) { delete w3[el.dataset.id]; saveWrong(w3); }
        showToast("오답노트에서 뺐어요.");
        rerenderKeepScroll();
        break;
      }
      case "wrong-clear-open":
        state.sheet = "clear-wrong"; renderSheet(); try { $("sheet").focus(); } catch (err) {}
        break;
      case "wrong-clear-confirm":
        saveWrong({});
        state.sheet = null;
        render();
        showToast("오답노트를 비웠어요.");
        break;
      case "open-photo":
        setRoute("photo");
        break;
      case "photo-sample":
        startSamplePhoto(true);
        break;
      case "photo-sample-close":
        startSamplePhoto(true);
        break;
      case "photo-upload": {
        var pass = getPass();
        if (!pass.premium) { openPaywall(); break; }
        var input = $("photoInput");
        input.value = "";
        input.click();
        break;
      }
      case "paywall-open":
        openPaywall();
        break;
      case "pass-demo-on": {
        var p1 = getPass(); p1.premium = true; setPass(p1);
        state.sheet = null; render();
        showToast("체험용 패스를 켰어요. 이제 내 사진으로도 체험할 수 있어요.");
        break;
      }
      case "pass-off": {
        var p2 = getPass(); p2.premium = false; setPass(p2);
        render();
        showToast("패스 체험을 껐어요.");
        break;
      }
      case "photo-cancel":
        state.photo = null;
        setRoute("photo");
        break;
      case "photo-back":
        state.photo = null;
        setRoute("photo");
        break;
      case "photo-start-quiz": {
        var sa = DATA.sampleAnalysis;
        startQuiz({
          ids: shuffle(sa.qids), mode: "photo", title: "사진 오답 변형 퀴즈", scopeLabel: "사진에서 찾은 오답 3개",
          source: { type: "ids", ids: sa.qids.slice() }
        });
        break;
      }
      case "sheet-close":
        closeSheet();
        break;
      default:
        break;
    }
  });

  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches('[role="button"][data-action]')) {
      e.preventDefault();
      e.target.click();
    }
    if (e.key === "Escape" && state.sheet) closeSheet();
  });

  $("photoInput").addEventListener("change", function () {
    var input = $("photoInput");
    var f = input.files && input.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { showToast("이미지 파일만 올릴 수 있어요."); return; }
    if (f.size > 12 * 1024 * 1024) { showToast("12MB 이하의 사진을 올려 주세요."); return; }
    var reader = new FileReader();
    reader.onload = function () {
      state.photo = { src: reader.result, name: f.name, isSample: false };
      setRoute("photo-analyzing");
    };
    reader.onerror = function () { showToast("사진을 읽지 못했어요. 다시 시도해 주세요."); };
    reader.readAsDataURL(f);
  });

  /* 서비스 워커 (PWA 오프라인 캐시) */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }

  /* 시작 */
  render();
})();
