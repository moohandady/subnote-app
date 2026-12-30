/* 기술사 서브노트 — 오프라인 학습 앱 (PWA) */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad3 = n => String(n).padStart(3, '0');
const view = $('#view');

/* ---------- 저장소 (이 기기·이 브라우저 전용) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('저장 공간이 부족해 진도를 저장하지 못했어요'); } }
};
let DATA = null;
let prog = store.get('sn.prog', {});          // { n: {box, due, last, views} }
let days = store.get('sn.days', []);          // 학습한 날짜 목록
let setg = Object.assign({ fs: 16, rate: 1.05, voice: '' }, store.get('sn.set', {}));
const saveProg = () => store.set('sn.prog', prog);

const today = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return today(d); };
const INTERVALS = [1, 3, 7, 14, 30, 60];

function markStudy() {
  const t = today();
  if (!days.includes(t)) { days.push(t); days = days.slice(-400); store.set('sn.days', days); }
}
function streak() {
  let s = 0; const set = new Set(days); const d = new Date();
  if (!set.has(today(d))) d.setDate(d.getDate() - 1);
  while (set.has(today(d))) { s++; d.setDate(d.getDate() - 1); }
  return s;
}
function st(n) { // 0 미학습, 1 다시, 2 학습중, 3 암기
  const p = prog[n]; if (!p || p.box == null) return 0;
  return p.box >= 3 ? 3 : p.box >= 1 ? 2 : 1;
}
const ST_LABEL = ['미학습', '다시 보기', '학습 중', '암기 완료'];
const isDue = n => { const p = prog[n]; return !!(p && p.due && p.due <= today()); };
function rate(n, r) {
  const p = prog[n] || { box: 0, views: 0 };
  let box = p.box ?? 0, gap;
  if (r === 'again') { box = 0; gap = 1; }
  else if (r === 'hard') { gap = Math.max(1, Math.round(INTERVALS[box] / 2)); }
  else { box = Math.min(box + 1, INTERVALS.length - 1); gap = INTERVALS[box]; }
  prog[n] = Object.assign(p, { box, due: addDays(gap), last: today() });
  saveProg(); markStudy();
  return gap;
}
const nextGap = (n, r) => {
  const box = prog[n]?.box ?? 0;
  if (r === 'again') return 1;
  if (r === 'hard') return Math.max(1, Math.round(INTERVALS[box] / 2));
  return INTERVALS[Math.min(box + 1, INTERVALS.length - 1)];
};

/* ---------- 공통 ---------- */
function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function setTitle(t, back) { $('#title').textContent = t; $('#backBtn').hidden = !back; }
function setTab(tab) { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); }
const noteBy = n => DATA.notes.find(x => x.n === +n);
document.documentElement.style.setProperty('--fs', setg.fs + 'px');

function itemHTML(x) {
  const s = st(x.n), due = isDue(x.n);
  return `<div class="item" data-n="${x.n}">
    <div class="no">${x.n}</div>
    <div class="tt"><b>${esc(x.topic)}</b><small>${esc(x.group)} · 출제 ${x.count}회${x.recent ? ` (최근 ${x.recent})` : ''} · ${esc(x.date)}</small></div>
    ${due ? '<span class="due">복습</span>' : ''}<span class="dot s${s}" title="${ST_LABEL[s]}"></span></div>`;
}
function bindItems(root = view) { $$('.item[data-n]', root).forEach(el => el.onclick = () => go('note/' + el.dataset.n)); }

/* ---------- 오늘 ---------- */
function vToday() {
  setTitle('기술사 서브노트'); setTab('today');
  const N = DATA.notes, last = N[N.length - 1];
  const done = N.filter(x => st(x.n) === 3).length;
  const due = N.filter(x => isDue(x.n));
  const fresh = N.filter(x => st(x.n) === 0);
  view.innerHTML = `
  <div class="card hero">
    <h2>오늘의 서브노트 · ${last.n}/${DATA.total}</h2>
    <div class="big">${esc(last.topic)}</div>
    <div class="sub">${esc(last.group)} · 출제 ${last.count}회 · ${esc(last.date)} 발행</div>
    <div class="row" style="margin-top:12px">
      <button class="btn lite" id="openLast">노트 보기</button>
      <button class="btn ghost" id="cardLast">바로 암기</button>
      <button class="btn ghost" id="listenLast">🎧 듣기</button>
    </div>
  </div>
  <div class="card">
    <h2>나의 진도</h2>
    <div class="stats">
      <div class="stat"><b>${N.length}</b><small>발행 / ${DATA.total}</small></div>
      <div class="stat"><b>${done}</b><small>암기 완료</small></div>
      <div class="stat"><b>${streak()}</b><small>연속 학습일</small></div>
    </div>
    <div class="bar"><i style="width:${(done / DATA.total * 100).toFixed(1)}%"></i></div>
    <div class="muted">98개 중 ${done}개 암기 완료 (${(done / DATA.total * 100).toFixed(0)}%) · 미학습 ${fresh.length}개</div>
  </div>
  <div class="card">
    <h2>오늘 복습할 노트 ${due.length ? `· ${due.length}개` : ''}</h2>
    ${due.length ? due.slice(0, 5).map(itemHTML).join('') + `<button class="btn block" id="startDue">복습 ${due.length}개 시작</button>`
      : `<div class="muted">오늘 복습할 노트가 없어요. ${fresh.length ? '새 노트를 암기해 보세요.' : ''}</div>
         ${fresh.length ? `<button class="btn block" style="margin-top:10px" id="startNew">미학습 노트 암기 시작 (${fresh.length})</button>` : ''}`}
  </div>
  <div class="card"><h2>최근 노트</h2>${N.slice(-4, -1).reverse().map(itemHTML).join('')}</div>
  ${DATA.upcoming?.length ? `<div class="card"><h2>다음 주제</h2><div class="muted">${DATA.upcoming.map((t, i) => `${last.n + i + 1}. ${esc(t)}`).join('<br>')}</div></div>` : ''}
  ${DATA.systems?.length ? `<div class="card"><h2>계통도 노트 · ${DATA.systems.length}/${DATA.systems_total}</h2>
    ${DATA.systems.slice().reverse().map(s => `<div class="item" data-sys="${s.id}"><div class="no">${s.id}</div><div class="tt"><b>${esc(s.topic)}</b><small>${esc(s.date)}</small></div></div>`).join('')}</div>` : ''}
  <p class="muted" style="text-align:center">데이터 갱신 ${esc(DATA.built)}</p>`;
  bindItems();
  $$('.item[data-sys]').forEach(el => el.onclick = () => go('sys/' + el.dataset.sys));
  $('#openLast').onclick = () => go('note/' + last.n);
  $('#cardLast').onclick = () => { cardState.scope = 'one:' + last.n; go('cards'); };
  $('#listenLast').onclick = () => { listenState.src = 'one:' + last.n; go('listen'); };
  $('#startDue') && ($('#startDue').onclick = () => { cardState.scope = 'due'; go('cards'); });
  $('#startNew') && ($('#startNew').onclick = () => { cardState.scope = 'new'; go('cards'); });
}

/* ---------- 목록 ---------- */
const listState = { q: '', g: '전체', s: 'all', sort: 'n' };
function vList() {
  setTitle('서브노트 목록'); setTab('list');
  const groups = ['전체', ...new Set(DATA.notes.map(x => x.group))];
  view.innerHTML = `
    <input class="search" id="q" type="search" placeholder="주제·키워드 검색 (예: NPSH, 결로)" value="${esc(listState.q)}">
    <div class="chips" id="gch">${groups.map(g => `<button class="chip ${g === listState.g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    <div class="chips" id="sch">${[['all', '전체'], ['due', '복습 대상'], ['0', '미학습'], ['1', '다시 보기'], ['2', '학습 중'], ['3', '암기 완료']]
      .map(([k, l]) => `<button class="chip ${k === listState.s ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}
      <button class="chip" id="sortBtn">정렬: ${listState.sort === 'n' ? '번호순' : '출제 많은 순'}</button></div>
    <div id="items"></div>`;
  const render = () => {
    const q = listState.q.trim().toLowerCase();
    let L = DATA.notes.filter(x =>
      (listState.g === '전체' || x.group === listState.g) &&
      (listState.s === 'all' || (listState.s === 'due' ? isDue(x.n) : st(x.n) === +listState.s)) &&
      (!q || (x.topic + ' ' + x.keywords.join(' ') + ' ' + x.questions.map(y => y.text).join(' ')).toLowerCase().includes(q)));
    L = listState.sort === 'n' ? L.sort((a, b) => b.n - a.n) : L.sort((a, b) => b.count - a.count || a.n - b.n);
    $('#items').innerHTML = L.length ? `<p class="muted">${L.length}개</p>` + L.map(itemHTML).join('') : '<div class="empty">조건에 맞는 노트가 없어요</div>';
    bindItems($('#items'));
  };
  $('#q').oninput = e => { listState.q = e.target.value; render(); };
  $$('#gch .chip').forEach(b => b.onclick = () => { listState.g = b.dataset.g; vList(); });
  $$('#sch .chip[data-s]').forEach(b => b.onclick = () => { listState.s = b.dataset.s; vList(); });
  $('#sortBtn').onclick = () => { listState.sort = listState.sort === 'n' ? 'count' : 'n'; vList(); };
  render();
}

/* ---------- 노트 보기 ---------- */
async function fetchNoteHTML(page, base) {
  const res = await fetch(page);
  if (!res.ok) throw new Error(res.status);
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  doc.querySelectorAll('script,style,.back,link').forEach(e => e.remove());
  doc.querySelectorAll('a[href$=".pdf"],a[href*="index.html"]').forEach(a => a.replaceWith(...a.childNodes));
  doc.querySelectorAll('table').forEach(t => { const w = doc.createElement('div'); w.className = 'tw'; t.replaceWith(w); w.appendChild(t); });
  doc.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('src') || '';
    if (!/^(https?:|data:|\/)/.test(src)) img.setAttribute('src', base + src);
    img.removeAttribute('style'); img.setAttribute('loading', 'lazy'); img.setAttribute('alt', '노트 그림');
  });
  return doc.body.innerHTML;
}
function fixMissingImages(root) {
  $$('img', root).forEach(img => img.addEventListener('error', () => {
    const s = document.createElement('span'); s.className = 'figmiss';
    s.textContent = navigator.onLine ? '이 그림은 아직 앱에 올라오지 않았어요 (다음 동기화 때 추가됩니다)' : '오프라인이라 그림을 불러오지 못했어요 · 설정 > 전체 오프라인 저장';
    img.replaceWith(s);
  }, { once: true }));
}
async function vNote(n) {
  const x = noteBy(n); if (!x) return go('list');
  setTitle(`${x.n}. ${x.topic}`, true); setTab('list');
  view.innerHTML = `<div class="notebar">
      <button class="btn ghost" id="prev" ${noteBy(x.n - 1) ? '' : 'disabled'}>◀ 이전</button>
      <button class="btn ghost" id="next" ${noteBy(x.n + 1) ? '' : 'disabled'}>다음 ▶</button>
      <button class="btn ghost" id="lis">🎧 듣기</button>
      <button class="btn ghost" id="crd">🃏 암기</button>
    </div><div class="note" id="note"><div class="empty">불러오는 중…</div></div>
    <div class="card" style="margin-top:12px"><h2>이 노트, 얼마나 외웠나요? <span class="muted">현재: ${ST_LABEL[st(x.n)]}</span></h2>
      <div class="rate">
        <button class="btn bad" data-r="again">다시 볼래요<small>${nextGap(x.n, 'again')}일 뒤</small></button>
        <button class="btn warn" data-r="hard">애매해요<small>${nextGap(x.n, 'hard')}일 뒤</small></button>
        <button class="btn ok" data-r="good">외웠어요<small>${nextGap(x.n, 'good')}일 뒤</small></button>
      </div></div>`;
  $('#prev').onclick = () => go('note/' + (x.n - 1), true);
  $('#next').onclick = () => go('note/' + (x.n + 1), true);
  $('#lis').onclick = () => { listenState.src = 'one:' + x.n; go('listen'); };
  $('#crd').onclick = () => { cardState.scope = 'one:' + x.n; go('cards'); };
  $$('.rate .btn').forEach(b => b.onclick = () => { const g = rate(x.n, b.dataset.r); toast(`${g}일 뒤에 다시 보여 드릴게요`); vNote(x.n); });
  prog[x.n] = Object.assign(prog[x.n] || {}, { views: (prog[x.n]?.views || 0) + 1 }); saveProg(); markStudy();
  try {
    $('#note').innerHTML = await fetchNoteHTML(x.page, 'notes/');
    fixMissingImages($('#note'));
  } catch {
    $('#note').innerHTML = `<div class="empty">노트를 불러오지 못했어요.<br>${navigator.onLine ? '잠시 후 다시 시도해 주세요.' : '오프라인 상태예요. 설정 > 전체 오프라인 저장을 미리 해 두면 어디서나 열려요.'}</div>`;
  }
  window.scrollTo(0, 0);
}
async function vSys(id) {
  const s = DATA.systems.find(x => x.id === id); if (!s) return go('today');
  setTitle(`${s.id} ${s.topic}`, true); setTab('today');
  view.innerHTML = `<div class="note" id="note"><div class="empty">불러오는 중…</div></div>`;
  try { $('#note').innerHTML = await fetchNoteHTML(s.page, 'sys/'); fixMissingImages($('#note')); }
  catch { $('#note').innerHTML = '<div class="empty">노트를 불러오지 못했어요.</div>'; }
  window.scrollTo(0, 0);
}

/* ---------- 암기 카드 ---------- */
const cardState = { mode: 'kw', scope: 'due', queue: [], i: 0, shown: false };
function buildQueue(scope) {
  const N = DATA.notes;
  if (scope.startsWith('one:')) return [+scope.slice(4)];
  let L;
  if (scope === 'due') L = N.filter(x => isDue(x.n));
  else if (scope === 'new') L = N.filter(x => st(x.n) === 0);
  else if (scope === 'weak') L = N.filter(x => st(x.n) === 1 || st(x.n) === 2);
  else if (scope.startsWith('g:')) L = N.filter(x => x.group === scope.slice(2));
  else L = N.slice();
  L = L.map(x => x.n);
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return L;
}
function vCards(reset = true) {
  setTitle('암기 카드'); setTab('cards');
  if (reset || !cardState.queue.length) { cardState.queue = buildQueue(cardState.scope); cardState.i = 0; cardState.shown = false; }
  const groups = [...new Set(DATA.notes.map(x => x.group))];
  const scopes = [['due', `오늘 복습 (${DATA.notes.filter(x => isDue(x.n)).length})`], ['new', `미학습 (${DATA.notes.filter(x => st(x.n) === 0).length})`],
    ['weak', '헷갈리는 노트'], ['all', '전체 랜덤'], ...groups.map(g => ['g:' + g, '분야: ' + g])];
  if (cardState.scope.startsWith('one:')) scopes.unshift([cardState.scope, `${cardState.scope.slice(4)}번 노트만`]);
  view.innerHTML = `
    <div class="seg" id="mode">${[['kw', '키워드'], ['short', '10점 답안'], ['q', '예상문제']].map(([k, l]) => `<button data-m="${k}" class="${cardState.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <select id="scope" style="width:100%;margin-bottom:12px">${scopes.map(([k, l]) => `<option value="${esc(k)}" ${k === cardState.scope ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <div class="card flash" id="flash"></div>`;
  $$('#mode button').forEach(b => b.onclick = () => { cardState.mode = b.dataset.m; cardState.shown = false; vCards(false); });
  $('#scope').onchange = e => { cardState.scope = e.target.value; vCards(true); };
  renderCard();
}
function renderCard() {
  const f = $('#flash'), Q = cardState.queue;
  if (!Q.length || cardState.i >= Q.length) {
    f.innerHTML = `<div class="empty">${Q.length ? `🎉 ${Q.length}장 모두 끝났어요!` : '이 범위에는 카드가 없어요.'}<br><br>
      <button class="btn" id="again">다른 범위 고르기</button></div>`;
    $('#again').onclick = () => { cardState.scope = 'all'; vCards(true); };
    return;
  }
  const x = noteBy(Q[cardState.i]), m = cardState.mode;
  const q = x.questions[m === 'q' ? Math.floor(Math.random() * x.questions.length) : 0];
  const prompt = m === 'kw' ? '채점 핵심 키워드를 떠올려 보세요' : m === 'short' ? '1교시 10점 압축 답안을 떠올려 보세요' : '답안의 뼈대(개요→본론→결론)를 떠올려 보세요';
  f.innerHTML = `
    <div class="muted">${cardState.i + 1} / ${Q.length} · ${esc(x.group)} · ${ST_LABEL[st(x.n)]}</div>
    <div class="front">${x.n}. ${esc(x.topic)}</div>
    ${m === 'q' && q ? `<div class="qtxt"><b>[${esc(q.label)}]</b> ${esc(q.text)}</div>` : ''}
    <div class="muted">${prompt}</div>
    <div class="reveal" id="rv">${cardState.shown ? revealHTML(x, m) : '<button class="btn block" id="show" style="margin-top:14px">정답 보기</button>'}</div>
    ${cardState.shown ? `<div class="rate">
      <button class="btn bad" data-r="again">몰랐어요<small>${nextGap(x.n, 'again')}일 뒤</small></button>
      <button class="btn warn" data-r="hard">애매해요<small>${nextGap(x.n, 'hard')}일 뒤</small></button>
      <button class="btn ok" data-r="good">알았어요<small>${nextGap(x.n, 'good')}일 뒤</small></button></div>
      <button class="btn ghost block" id="open" style="margin-top:8px">노트 전체 보기</button>` : ''}`;
  if (!cardState.shown) $('#show').onclick = () => { cardState.shown = true; renderCard(); };
  else {
    $$('#rv li.hide').forEach(li => li.onclick = () => li.classList.remove('hide'));
    $('#openAll') && ($('#openAll').onclick = () => $$('#rv li.hide').forEach(li => li.classList.remove('hide')));
    $$('.rate .btn', f).forEach(b => b.onclick = () => { rate(x.n, b.dataset.r); cardState.i++; cardState.shown = false; renderCard(); });
    $('#open').onclick = () => go('note/' + x.n);
  }
}
function revealHTML(x, m) {
  const kw = `<div class="kwl">${x.keywords.map(k => `<span>${esc(k)}</span>`).join('')}</div>`;
  const sh = (hide) => `<ol>${x.short.map(s => `<li class="${hide ? 'hide' : ''}">${esc(s)}</li>`).join('')}</ol>`;
  if (m === 'kw') return kw;
  if (m === 'short') return `<div class="muted">줄을 눌러 한 줄씩 확인하세요 · <a href="javascript:void 0" id="openAll">모두 펼치기</a></div>${sh(true)}`;
  return `<b>키워드</b>${kw}<b>10점 압축 답안</b>${sh(false)}`;
}

/* ---------- 듣기 (TTS) ---------- */
const listenState = { src: 'latest', parts: [], i: 0, playing: false };
const SAY = [[/∝/g, ' 비례 '], [/≥/g, ' 이상 '], [/≤/g, ' 이하 '], [/≈/g, ' 약 '], [/±/g, ' 플러스마이너스 '], [/∩/g, ' 와 '], [/→/g, ', '], [/·/g, ', '],
  [/×/g, ' 곱하기 '], [/²/g, ' 제곱'], [/³/g, ' 세제곱'], [/⁵/g, ' 5제곱'], [/Δ/g, '델타 '], [/η/g, '에타 '], [/ρ/g, '로 '], [/α/g, '알파 '], [/σ/g, '시그마 '],
  [/℃/g, '도'], [/~/g, ' 에서 '], [/\//g, ' '], [/[\[\]]/g, ' '], [/\s+/g, ' ']];
const speakable = t => SAY.reduce((s, [a, b]) => s.replace(a, b), t).trim();
function partsFor(x) {
  const P = [`서브노트 ${x.n}번. ${x.topic}.`, '예상 문제.'];
  x.questions.forEach(q => P.push(`${q.label}. ${q.text}`));
  P.push('채점 핵심 키워드.', x.keywords.join('. ') + '.');
  P.push('1교시 10점 압축 답안.');
  x.short.forEach((s, i) => P.push(`${i + 1}. ${s}`));
  return P.map(t => ({ n: x.n, t }));
}
function listenSources() {
  const due = DATA.notes.filter(x => isDue(x.n)), last = DATA.notes[DATA.notes.length - 1];
  return [['latest', `오늘 노트 (${last.n}번)`], ['due', `오늘 복습 노트 연속 (${due.length})`], ['recent5', '최근 5개 연속'],
    ...DATA.notes.slice().reverse().map(x => ['one:' + x.n, `${x.n}. ${x.topic}`])];
}
function buildParts(src) {
  const N = DATA.notes; let L;
  if (src === 'latest') L = [N[N.length - 1]];
  else if (src === 'due') L = N.filter(x => isDue(x.n));
  else if (src === 'recent5') L = N.slice(-5).reverse();
  else L = [noteBy(+src.slice(4))].filter(Boolean);
  return L.flatMap(partsFor);
}
let voices = [];
function loadVoices() { voices = (speechSynthesis.getVoices() || []).filter(v => /^ko/i.test(v.lang)); }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = () => { loadVoices(); if (location.hash.startsWith('#listen')) vListen(false); }; }
function speakNext() {
  const S = listenState;
  if (!S.playing) return;
  if (S.i >= S.parts.length) { S.playing = false; updPlayer(); toast('듣기를 마쳤어요'); markStudy(); return; }
  const u = new SpeechSynthesisUtterance(speakable(S.parts[S.i].t));
  u.lang = 'ko-KR'; u.rate = setg.rate;
  const v = voices.find(v => v.name === setg.voice) || voices[0]; if (v) u.voice = v;
  u.onend = () => { if (S.playing) { S.i++; speakNext(); } };
  u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') { S.playing = false; updPlayer(); toast('음성 재생 오류: ' + e.error); } };
  updPlayer(); speechSynthesis.speak(u);
}
function play() { if (!('speechSynthesis' in window)) return toast('이 브라우저는 음성 읽기를 지원하지 않아요');
  speechSynthesis.cancel(); listenState.playing = true; speakNext(); }
function stop() { listenState.playing = false; speechSynthesis.cancel(); updPlayer(); }
function updPlayer() {
  const S = listenState, now = $('#now'); if (!now) return;
  const p = S.parts[S.i];
  now.innerHTML = p ? `<div class="muted">${S.i + 1} / ${S.parts.length} · ${p.n}번 노트</div>${esc(p.t)}` : '<span class="muted">재생할 내용이 없어요</span>';
  $('#pp').textContent = S.playing ? '⏸' : '▶';
}
function vListen(reset = true) {
  setTitle('듣기'); setTab('listen');
  const S = listenState;
  if (reset || !S.parts.length || S.built !== S.src) { stop(); S.parts = buildParts(S.src); S.i = 0; S.built = S.src; }
  view.innerHTML = `
    <div class="card player">
      <h2>🎧 출퇴근 듣기</h2>
      <select id="src" style="width:100%">${listenSources().map(([k, l]) => `<option value="${k}" ${k === S.src ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <div class="now" id="now"></div>
      <div class="ctl">
        <button class="btn ghost" id="pv">⏮</button><button class="btn" id="pp">▶</button><button class="btn ghost" id="nx">⏭</button>
      </div>
      <label class="opt">속도 <input type="range" id="rt" min="0.7" max="1.6" step="0.05" value="${setg.rate}"><b id="rtv">${setg.rate.toFixed(2)}×</b></label>
      <label class="opt">목소리 <select id="vc">${voices.length ? voices.map(v => `<option ${v.name === setg.voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('') : '<option>기본 한국어 음성</option>'}</select></label>
      <p class="muted">예상문제 → 핵심 키워드 → 10점 압축 답안 순서로 읽어 줍니다. 휴대폰 화면이 꺼지면 멈출 수 있어요(브라우저 제약). 한국어 음성이 없으면 휴대폰 설정 &gt; 텍스트 음성 변환에서 Google 한국어 음성을 내려받으세요.</p>
    </div>`;
  $('#src').onchange = e => { S.src = e.target.value; vListen(true); };
  $('#pp').onclick = () => S.playing ? stop() : play();
  $('#pv').onclick = () => { S.i = Math.max(0, S.i - 1); S.playing ? play() : updPlayer(); };
  $('#nx').onclick = () => { S.i = Math.min(S.parts.length - 1, S.i + 1); S.playing ? play() : updPlayer(); };
  $('#rt').oninput = e => { setg.rate = +e.target.value; $('#rtv').textContent = setg.rate.toFixed(2) + '×'; store.set('sn.set', setg); };
  $('#rt').onchange = () => { if (S.playing) play(); };
  $('#vc').onchange = e => { setg.voice = e.target.value; store.set('sn.set', setg); if (S.playing) play(); };
  updPlayer();
}

/* ---------- 설정 ---------- */
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (location.hash.startsWith('#settings')) vSettings(); });
function allContentUrls() {
  const U = [];
  DATA.notes.forEach(x => { U.push(x.page); x.figs.forEach(f => U.push('notes/' + f)); });
  DATA.systems.forEach(s => { U.push(s.page); (s.figs || []).forEach(f => U.push('sys/' + f)); });
  return U;
}
async function saveAll(btn) {
  if (!('caches' in window)) return toast('이 브라우저는 오프라인 저장을 지원하지 않아요');
  try { await navigator.storage?.persist?.(); } catch { }
  const c = await caches.open('content-v1'), U = allContentUrls();
  let done = 0, fail = 0; btn.disabled = true;
  for (const u of U) {
    try { if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); else fail++; } } catch { fail++; }
    done++; if (done % 5 === 0 || done === U.length) btn.textContent = `저장 중… ${done}/${U.length}`;
  }
  btn.disabled = false; btn.textContent = '전체 오프라인 저장';
  toast(fail ? `저장 완료 (아직 올라오지 않은 그림 ${fail}개 제외)` : '모든 노트와 그림을 저장했어요. 이제 오프라인에서도 열려요', 3500);
  vSettings();
}
async function vSettings() {
  setTitle('설정'); setTab('settings');
  let usage = '';
  try { const e = await navigator.storage.estimate(); usage = `${(e.usage / 1048576).toFixed(1)} MB 사용 중`; } catch { }
  const standalone = matchMedia('(display-mode: standalone)').matches;
  view.innerHTML = `
    <div class="card"><h2>앱 설치</h2>
      ${standalone ? '<div class="muted">✅ 앱으로 설치되어 실행 중이에요.</div>'
        : installEvt ? '<button class="btn block" id="inst">홈 화면에 앱 설치</button>'
        : '<div class="muted">크롬 메뉴(⋮) → <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 누르면 앱처럼 설치돼요.</div>'}
    </div>
    <div class="card"><h2>오프라인</h2>
      <div class="muted" style="margin-bottom:8px">노트 ${DATA.notes.length}개와 그림을 휴대폰에 저장해 지하철·비행기에서도 봅니다. ${usage}</div>
      <button class="btn block" id="save">전체 오프라인 저장</button>
    </div>
    <div class="card"><h2>글자 크기</h2>
      <label class="opt">가 <input type="range" id="fs" min="14" max="21" value="${setg.fs}"> <b style="font-size:20px">가</b></label>
    </div>
    <div class="card"><h2>학습 기록</h2>
      <div class="muted" style="margin-bottom:8px">진도는 이 휴대폰의 이 앱에만 저장돼요. 기기를 바꾸기 전에 내보내 두세요.</div>
      <div class="row"><button class="btn ghost" id="exp">내보내기</button>
      <label class="btn ghost" style="display:inline-flex;align-items:center">가져오기<input type="file" id="imp" accept="application/json" hidden></label>
      <button class="btn ghost" id="rst" style="color:var(--bad)">초기화</button></div>
    </div>
    <div class="card"><h2>정보</h2><div class="muted">서브노트 ${DATA.notes.length}/${DATA.total} · 계통도 ${DATA.systems.length}/${DATA.systems_total}<br>데이터 갱신 ${esc(DATA.built)}<br>새 노트는 매일 아침 자동으로 추가돼요 (인터넷 연결 시 반영).</div>
      <button class="btn ghost block" id="upd" style="margin-top:10px">지금 새 노트 확인</button></div>`;
  $('#inst') && ($('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; vSettings(); });
  $('#save').onclick = e => saveAll(e.target);
  $('#fs').oninput = e => { setg.fs = +e.target.value; document.documentElement.style.setProperty('--fs', setg.fs + 'px'); store.set('sn.set', setg); };
  $('#exp').onclick = () => {
    const blob = new Blob([JSON.stringify({ prog, days, setg, at: new Date().toISOString() }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `서브노트_진도_${today()}.json`; a.click();
  };
  $('#imp').onchange = async e => {
    try { const j = JSON.parse(await e.target.files[0].text()); prog = j.prog || {}; days = j.days || []; saveProg(); store.set('sn.days', days); toast('진도를 가져왔어요'); vSettings(); }
    catch { toast('파일을 읽지 못했어요'); }
  };
  $('#rst').onclick = () => { if (confirm('모든 학습 기록을 지울까요?')) { prog = {}; days = []; saveProg(); store.set('sn.days', days); toast('초기화했어요'); } };
  $('#upd').onclick = async () => { await loadData(true); toast(`최신 상태예요 · 노트 ${DATA.notes.length}개`); vSettings(); };
}

/* ---------- 라우팅 ---------- */
function go(h, replace) {
  if (replace || location.hash === '#' + h) { history.replaceState(null, '', '#' + h); route(); }
  else location.hash = h;
}
function route() {
  if (!DATA) return;
  const [p, a] = location.hash.replace(/^#/, '').split('/');
  ({ list: vList, note: () => vNote(a), sys: () => vSys(a), cards: () => vCards(true), listen: () => vListen(false), settings: vSettings }[p] || vToday)();
}
window.addEventListener('hashchange', route);
$('#backBtn').onclick = () => history.length > 1 ? history.back() : go('list');
$$('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
const netUpd = () => $('#net').classList.toggle('off', !navigator.onLine);
addEventListener('online', netUpd); addEventListener('offline', netUpd); netUpd();

async function loadData(force) {
  try {
    const r = await fetch('data/index.json' + (force ? '?t=' + Date.now() : ''), { cache: 'no-store' });
    DATA = await r.json();
  } catch {
    const c = await caches.match('data/index.json'); if (c) DATA = await c.json();
  }
  if (!DATA) { view.innerHTML = '<div class="empty">데이터를 불러오지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.</div>'; return; }
  const lastN = DATA.notes[DATA.notes.length - 1]?.n, seen = store.get('sn.seenMax', 0);
  if (seen && lastN > seen) toast(`새 서브노트 ${lastN}번 「${DATA.notes[DATA.notes.length - 1].topic}」이 도착했어요`, 4000);
  store.set('sn.seenMax', lastN);
}
(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  await loadData();
  route();
})();
