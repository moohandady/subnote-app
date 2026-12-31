/* 답안훈련 — 시간을 재며 직접 쓰고, 키워드·구성으로 스스로 채점 */
'use strict';

const PARTS = {
  10: [
    { h: 'Ⅰ. 정의(개요)', tip: '무엇인지 1~2문장. 핵심 원리를 넣기', rows: 3 },
    { h: 'Ⅱ. 핵심 내용', tip: '원인·원리·특징을 번호로. 판정식이나 간단한 비교표', rows: 8 },
    { h: 'Ⅲ. 대책·의견', tip: '대책과 설계·시공·운영을 잇는 의견 1~2줄', rows: 3 }
  ],
  25: [
    { h: 'Ⅰ. 개요', tip: '정의 1~2문장 + 왜 문제가 되는지(배경·피해)', rows: 4 },
    { h: 'Ⅱ. 본론', tip: '1. 원리·발생조건  2. 종류 비교표  3. 판정·계산  4. 대책(건축·설비·운영)', rows: 16 },
    { h: 'Ⅲ. 결론', tip: '요약 + 설계·시공·운영을 잇는 내 의견', rows: 4 },
    { h: '현장 실무 사례', tip: '점검·시공에서 겪는 사례 1개와 개선 제안', rows: 4 }
  ]
};
const LIMIT = { 10: 10 * 60, 25: 25 * 60 };   // 권장: 1점당 1분
const CHECKS = ['개요에서 용어를 정의했다', '번호와 소제목으로 구분했다', '비교표를 넣었다', '그림을 그렸다', '결론에 내 의견을 썼다'];

let draft = store.get('sn.draft', null);   // 쓰는 중인 답안
let answers = store.get('sn.ans', []);     // 제출한 답안
let levels = store.get('sn.lv', {});       // { '노트-배점': 도달한 단계 }
const LEVELS = { 1: '1단계 덧쓰기', 2: '2단계 빈칸', 3: '3단계 뼈대', 4: '4단계 백지' };
const LEVEL_DESC = { 1: '모범답안 전체(100%) 위에 그대로 덧씁니다', 2: '핵심어를 포함해 약 40%를 가립니다', 3: '각 줄의 첫머리만(약 25%) 보입니다', 4: '아무것도 없이 시간을 재며 씁니다' };
const PASS = 80;                           // 모범답안 단어를 이만큼 쓰면 다음 단계 권장
const levelOf = (n, pts) => levels[n + '-' + pts] || 1;
const writeState = { pts: 10, n: 0, level: 0 };   // level 0 = 이 주제에서 도달한 단계
const saveDraft = () => store.set('sn.draft', draft);
const saveAnswers = () => store.set('sn.ans', answers);
const qOf = (x, pts) => (x.questions.find(q => q.label.includes(pts + '점')) || x.questions[0]).text;
const elapsed = () => Math.floor((Date.now() - draft.start) / 1000);
const mmss = s => `${s < 0 ? '+' : ''}${fmt(Math.abs(s))}`;

function newItem(n, pts) { return { n, pts, text: PARTS[pts].map(() => ''), strokes: [] }; }
function startSession(list, limit, hint) {
  if (draft && !confirm('쓰던 답안을 버리고 새로 시작할까요?')) return;
  draft = { items: list, cur: 0, start: Date.now(), limit, hint };
  saveDraft(); markStudy(); go('write/run');
}
// 아직 안 쓴 주제를 먼저, 그다음 출제 많은 순
function recommend() {
  const tried = new Set(answers.flatMap(a => a.items.map(i => i.n)));
  return DATA.notes.slice().sort((a, b) => tried.has(a.n) - tried.has(b.n) || b.count - a.count || a.n - b.n)[0].n;
}
// 노트에서 모범답안을 [구성 번호, 한 줄] 목록으로 뽑는다
async function loadFigs(x) {
  const res = await fetch(x.page); if (!res.ok) throw 0;
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  return [...doc.querySelectorAll('.fig')].map(e => {
    const img = e.querySelector('img');
    return { src: img && 'notes/' + img.getAttribute('src'), cap: e.textContent.replace(/\s+/g, ' ').trim() };
  });
}
async function buildModel(x, pts) {
  if (pts === 10) return { lines: x.short.map((s, i) => [i === 0 ? 0 : i === x.short.length - 1 ? 2 : 1, s]), figs: [] };
  const res = await fetch(x.page); if (!res.ok) throw 0;
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const lines = [], figs = [], clean = e => e.textContent.replace(/\s+/g, ' ').trim();
  const head = [...doc.querySelectorAll('h2')].find(h => h.textContent.includes('25점'));
  let sec = 0;
  for (let e = head?.nextElementSibling; e && e.tagName !== 'H2'; e = e.nextElementSibling) {
    if (e.tagName === 'H3') sec = e.textContent.trim().startsWith('Ⅲ') ? 2 : e.textContent.trim().startsWith('Ⅱ') ? 1 : 0;
    else if (e.matches('.fig')) { const img = e.querySelector('img'); figs.push({ src: img && 'notes/' + img.getAttribute('src'), cap: clean(e) }); }
    else if (e.matches('.box')) lines.push([3, clean(e)]);
    else if (e.tagName === 'TABLE') e.querySelectorAll('tr').forEach(tr => lines.push([sec, [...tr.children].map(clean).join(' | ')]));
    else if (e.tagName === 'OL' || e.tagName === 'UL') [...e.children].forEach((li, i) => lines.push([sec, `${i + 1}) ${clean(li)}`]));
    else if (clean(e)) lines.push([sec, clean(e)]);
  }
  if (!lines.length) throw 0;
  return { lines, figs };
}
async function startWrite(n, pts, level) {
  const figs = await loadFigs(noteBy(n)).catch(() => []);
  if (level === 4) return startSession([Object.assign(newItem(n, pts), { level, figs, figStrokes: figs.map(() => []) })], LIMIT[pts], false);
  try {
    const m = await buildModel(noteBy(n), pts);
    startSession([Object.assign(newItem(n, pts), { level, model: m.lines, figs, figStrokes: figs.map(() => []), lines: m.lines.map(() => '') })], 0, false);
  } catch { toast('모범답안을 불러오지 못했어요'); }
}
// 가릴 단어는 늘 같게 정해서, 다시 열어도 빈칸 위치가 바뀌지 않는다
// 내가 쓴 글자와 남은 모범답안을 한 겹에 이어서 그린다.
// 두 겹을 포개면 기기마다 줄바꿈·글자 폭이 달라 어긋나므로, 입력창의 글씨와 커서는 감춘다.
function traceHTML(line, level, keywords, typed = '', caret = -1) {
  const kw = keywords.join(' ');
  const model = [];   // [글자, 가림 여부]
  let w = -1;
  line.split(/(\s+)/).forEach(tok => {
    if (!tok.trim()) return Array.from(tok).forEach(c => model.push([c, false]));
    w++;
    const isKw = tok.length > 1 && kw.includes(tok.replace(/[.,:()]/g, ''));
    const hide = level === 2 ? isKw || w % 4 === 2 : level === 3 ? w > 0 && w % 8 !== 0 : false;
    Array.from(tok).forEach(c => model.push([c, hide]));
  });
  const mine = Array.from(typed);
  const at = caret < 0 ? -1 : Array.from(typed.slice(0, caret)).length;
  const mark = '<b class="cur"></b>';
  let html = mine.map((c, i) => (i === at ? mark : '') + esc(c)).join('') + (at === mine.length ? mark : '');
  let run = '', hidden = false;
  const flush = () => { if (run) html += `<${hidden ? 'i' : 'span'}>${esc(run)}</${hidden ? 'i' : 'span'}>`; run = ''; };
  model.slice(mine.length).forEach(([c, h]) => { if (h !== hidden) { flush(); hidden = h; } run += c; });
  flush();
  return html;
}
// 모범답안의 단어 중 내가 쓴 비율
function coverage(it) {
  const norm = s => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  const mine = norm(it.lines.join(''));
  const words = it.model.flatMap(([, t]) => t.split(/\s+/)).map(norm).filter(w => w.length > 1);
  return words.length ? Math.round(words.filter(w => mine.includes(w)).length / words.length * 100) : 0;
}
function mockList(pts, count) {
  const L = DATA.notes.map(x => x.n);
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return L.slice(0, count).map(n => newItem(n, pts));
}

function vWrite(a) {
  setTab('write');
  document.body.classList.remove('drawing');
  if (a === 'run') return draft ? vRun() : go('write', true);
  if (a) return vReview(+a);
  setTitle('답안훈련');
  if (!noteBy(writeState.n)) writeState.n = recommend();
  const lv = writeState.level || levelOf(writeState.n, writeState.pts);
  const total = it => it.items.reduce((s, i) => s + (i.score ?? 0), 0);
  view.innerHTML = `
    ${draft ? '<div class="card"><h2>쓰던 답안이 있어요</h2><button class="btn block" id="resume">이어 쓰기</button></div>' : ''}
    <div class="card"><h2>답안 쓰는 요령</h2>
      <details><summary>10점 (단답형) 구성</summary><ol>${PARTS[10].map(p => `<li><b>${p.h}</b> — ${p.tip}</li>`).join('')}</ol></details>
      <details><summary>25점 (논술형) 구성</summary><ol>${PARTS[25].map(p => `<li><b>${p.h}</b> — ${p.tip}</li>`).join('')}</ol></details>
      <details><summary>쓰는 순서와 시간</summary><ol>
        <li>문제에서 묻는 항목에 밑줄 긋듯 나눠 보고, 그 항목을 소제목으로 씁니다.</li>
        <li>쓰기 전 1~2분은 목차와 그림을 먼저 정합니다.</li>
        <li>문장은 짧게, 나열은 번호로, 비교는 표로 씁니다.</li>
        <li>시간은 1점당 1분(10점 10분, 25점 25분)을 목표로 합니다. 넘기면 멈추고 결론부터 씁니다.</li>
        <li>제출한 뒤 빠진 키워드를 확인하고 며칠 뒤 다시 씁니다.</li></ol></details>
    </div>
    <div class="card"><h2>한 문제 쓰기</h2>
      <div class="seg" id="wpts">${[10, 25].map(p => `<button data-p="${p}" class="${writeState.pts === p ? 'on' : ''}">${p}점 · ${LIMIT[p] / 60}분</button>`).join('')}</div>
      <select id="wn" style="width:100%">${DATA.notes.slice().sort((x, y) => y.count - x.count || x.n - y.n).map(x => `<option value="${x.n}" ${x.n === writeState.n ? 'selected' : ''}>${x.n}. ${esc(x.topic)} (출제 ${x.count}회)</option>`).join('')}</select>
      <div class="seg" id="wlv" style="margin-top:12px">${[1, 2, 3, 4].map(l => `<button data-l="${l}" class="${lv === l ? 'on' : ''}">${LEVELS[l].replace(' ', '<br>')}</button>`).join('')}</div>
      <p class="muted">${LEVEL_DESC[lv]}. 이 주제의 권장 단계는 ${levelOf(writeState.n, writeState.pts)}단계입니다.</p>
      <button class="btn block" id="wgo">쓰기 시작</button>
    </div>
    <div class="card"><h2>실전 모의 · 100분</h2>
      <div class="muted" style="margin-bottom:8px">주제는 무작위이고 도움말 없이 씁니다. 배점 합계 100점으로 맞춘 연습용 구성입니다.</div>
      <div class="row"><button class="btn ghost" id="m10">10점 × 10문제</button><button class="btn ghost" id="m25">25점 × 4문제</button></div>
    </div>
    <div class="card"><h2>제출한 답안 ${answers.length ? `· ${answers.length}` : ''}</h2>
      ${answers.length ? answers.slice().reverse().map(r => {
        const x = noteBy(r.items[0].n), graded = r.items.every(i => i.score != null);
        return `<div class="item" data-a="${r.id}"><div class="no">${r.items.length > 1 ? '모의' : r.items[0].pts}</div>
          <div class="tt"><b>${esc(x ? x.topic : r.items[0].n + '번')}${r.items.length > 1 ? ` 외 ${r.items.length - 1}` : ''}</b>
          <small>${esc(r.at)} · ${fmt(r.used)} 사용 · ${r.items[0].model ? `${LEVELS[r.items[0].level]} ${coverage(r.items[0])}%` : graded ? `${total(r)} / ${r.items.reduce((s, i) => s + i.pts, 0)}점` : '채점 전'}</small></div></div>`; }).join('') : '<div class="muted">아직 없어요.</div>'}
    </div>`;
  $('#resume') && ($('#resume').onclick = () => go('write/run'));
  $$('#wpts button').forEach(b => b.onclick = () => { writeState.pts = +b.dataset.p; writeState.level = 0; vWrite(); });
  $('#wn').onchange = e => { writeState.n = +e.target.value; writeState.level = 0; vWrite(); };
  $$('#wlv button').forEach(b => b.onclick = () => { writeState.level = +b.dataset.l; vWrite(); });
  $('#wgo').onclick = () => startWrite(writeState.n, writeState.pts, lv);
  $('#m10').onclick = () => startSession(mockList(10, 10), 100 * 60, false);
  $('#m25').onclick = () => startSession(mockList(25, 4), 100 * 60, false);
  $$('.item[data-a]').forEach(el => el.onclick = () => go('write/' + el.dataset.a));
}

/* ---------- 그림판 (가로 1000 기준, 세로는 캔버스 높이) ---------- */
function paint(cv, strokes) {
  const c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#1d1d1d';
  strokes.forEach(s => {
    c.beginPath(); c.moveTo(s[0], s[1]);
    for (let i = 0; i < s.length; i += 2) c.lineTo(s[i], s[i + 1]);
    c.stroke();
  });
}
function bindPad(cv, strokes, onChange) {
  let cur = null;
  const pt = e => { const r = cv.getBoundingClientRect(); // 90도 돌려 그리는 중이면 화면의 세로가 그림의 가로가 된다
    const [u, v] = cv.closest('.figp.big.turn') ? [(e.clientY - r.top) / r.height, (r.right - e.clientX) / r.width]
      : [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    return [Math.round(u * cv.width), Math.round(v * cv.height)]; };
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = pt(e); strokes.push(cur); paint(cv, strokes); };
  cv.onpointermove = e => { if (!cur) return; cur.push(...pt(e)); paint(cv, strokes); };
  cv.onpointerup = cv.onpointercancel = () => { if (cur) { cur = null; onChange(); } };
  paint(cv, strokes);
}

/* ---------- 모범 그림 따라 그리기 ---------- */
const FIG_HINT = { 1: '그림 위에 그대로 따라 그리세요', 2: '아주 옅은 밑그림을 보고 그리세요', 3: '안 보고 그리다가 막히면 3초만 보세요', 4: '안 보고 그리세요. 제출하면 비교할 수 있어요' };
const drawn = q => q.strokes.length || q.figStrokes?.some(f => f.length);
function figHTML(it, review) {
  return it.figs.map((f, k) => `<div class="figp" data-f="${k}">
    <div class="muted">${esc(f.cap)}</div>
    <div class="figbox ${review ? 'rev' : 'lv' + (it.level || 4)}">
      <img src="${esc(f.src || '')}" alt="모범답안 그림"><canvas class="pad ${review ? 'view' : ''}" width="1000" height="700"></canvas>
    </div>
    ${review ? (f.src ? '<div class="muted">모범 그림</div><img class="model-fig" src="' + esc(f.src) + '" alt="모범 그림">' : '') : `<div class="row" style="margin-top:6px">
      <button class="btn f-big">크게 그리기</button><button class="btn ghost f-undo">한 획 지우기</button><button class="btn ghost f-wipe">모두 지우기</button>
      ${it.level === 3 ? '<button class="btn ghost f-peek">3초 보기</button>' : ''}</div>`}
  </div>`).join('');
}
function bindFigs(root, it, review) {
  $$('.figp', root).forEach(el => {
    const k = +el.dataset.f, box = $('.figbox', el), img = $('img', box), cv = $('canvas', box);
    const strokes = it.figStrokes[k];
    const missing = () => { box.classList.add('nofig'); $('.muted', el).insertAdjacentHTML('beforeend', '<br>그림 파일이 아직 없어요. 설명을 보고 그려 보세요.'); paint(cv, strokes); };
    // 그림 비율에 맞춰 캔버스 높이를 정해야 선이 같은 자리에 남는다
    const sized = () => { cv.height = Math.round(1000 * img.naturalHeight / img.naturalWidth); box.style.aspectRatio = `1000 / ${cv.height}`; paint(cv, strokes); };
    if (!img.getAttribute('src')) missing();
    else if (img.complete) img.naturalWidth ? sized() : missing();
    else { img.onload = sized; img.onerror = missing; }
    if (review) return paint(cv, strokes);
    bindPad(cv, strokes, saveDraft);
    $('.f-big', el).onclick = e => {
      const on = el.classList.toggle('big');
      e.target.textContent = on ? '닫기' : '크게 그리기';
      el.classList.toggle('turn', on && innerHeight > innerWidth && cv.width > cv.height);
      document.body.classList.toggle('drawing', on);
      box.style.width = '';
      if (!on) return;
      // 버튼 줄(72px)과 여백을 뺀 화면에 그림 전체가 들어가는 가장 큰 크기
      const W = innerWidth - 16, H = innerHeight - 88, k = cv.width / cv.height;
      box.style.width = (el.classList.contains('turn') ? Math.min(H, W * k) : Math.min(W, H * k)) + 'px';
    };
    $('.f-undo', el).onclick = () => { strokes.pop(); paint(cv, strokes); saveDraft(); };
    $('.f-wipe', el).onclick = () => { if (strokes.length && confirm('이 그림을 모두 지울까요?')) { strokes.length = 0; paint(cv, strokes); saveDraft(); } };
    $('.f-peek', el) && ($('.f-peek', el).onclick = () => { box.classList.add('peek'); setTimeout(() => box.classList.remove('peek'), 3000); });
  });
}

/* ---------- 쓰기 화면 ---------- */
function vRun() {
  const it = draft.items[draft.cur], x = noteBy(it.n);
  if (!x) { draft = null; saveDraft(); return go('write', true); }
  setTitle(it.model ? LEVELS[it.level] : '답안 작성', true);
  const traceBody = () => PARTS[it.pts].map((p, s) => {
    const rows = it.model.map(([sec, t], i) => sec !== s ? '' : `<div class="trace"><div class="ghost">${traceHTML(t, it.level, x.keywords, it.lines[i])}</div><textarea class="ln" data-i="${i}" spellcheck="false" autocapitalize="off" aria-label="${esc(p.h)} 덧쓰기">${esc(it.lines[i])}</textarea></div>`).join('');
    return rows ? `<div class="card"><h2>${p.h}</h2>${rows}</div>` : '';
  }).join('');
  view.innerHTML = `
    <div class="notebar wbar">
      <b id="wtimer"></b><span class="muted" id="wcount"></span>
      <button class="btn" id="wsubmit" style="margin-left:auto">제출</button>
    </div>
    ${draft.items.length > 1 ? `<div class="chips" id="wnav">${draft.items.map((q, i) => `<button class="chip ${i === draft.cur ? 'on' : ''}" data-i="${i}">${i + 1}번${q.text.some(t => t.trim()) || drawn(q) ? ' ✓' : ''}</button>`).join('')}</div>` : ''}
    <div class="card"><div class="muted">${it.pts}점</div><div class="qtext">${esc(qOf(x, it.pts))}</div></div>
    ${it.model ? traceBody() : PARTS[it.pts].map((p, i) => `<div class="card"><h2>${p.h}</h2>
      <textarea class="ans" data-i="${i}" rows="${p.rows}" placeholder="">${esc(it.text[i])}</textarea></div>`).join('')}
    ${it.figs?.length ? `<div class="card"><h2>그림 연습</h2><p class="muted">${FIG_HINT[it.level || 4]}</p>${figHTML(it)}</div>` : ''}
    <div class="card"><h2>${it.figs?.length ? '자유 그림' : '그림'}</h2><canvas class="pad" id="pad" width="1000" height="700"></canvas>
      <div class="row" style="margin-top:8px"><button class="btn ghost" id="undo">한 획 지우기</button><button class="btn ghost" id="wipe">모두 지우기</button></div></div>
    <button class="btn ghost block" id="quit" style="color:var(--bad)">쓰기 그만두기</button>`;
  const count = () => $('#wcount').textContent = `${it.text.join('').replace(/\s/g, '').length}자`;
  $$('.ans').forEach(t => t.oninput = () => { it.text[+t.dataset.i] = t.value; count(); saveDraft(); });
  $$('.ln').forEach(t => {
    const i = +t.dataset.i;
    const draw = () => t.previousElementSibling.innerHTML = traceHTML(it.model[i][1], it.level, x.keywords, t.value, document.activeElement === t ? t.selectionStart : -1);
    t.oninput = () => {
      if (t.value.includes('\n')) t.value = t.value.replace(/\n/g, ' ');
      it.lines[i] = t.value;
      it.text = PARTS[it.pts].map((p, s) => it.model.map(([sec], k) => sec === s ? it.lines[k] : '').filter(Boolean).join('\n'));
      draw(); count(); saveDraft();
    };
    t.onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
    t.onfocus = t.onblur = t.onkeyup = t.onclick = draw;
    t.onselect = draw;
  });
  if (it.figs?.length) { it.figStrokes ||= it.figs.map(() => []); bindFigs(view, it); }
  const cv = $('#pad'); bindPad(cv, it.strokes, saveDraft);
  $('#undo').onclick = () => { it.strokes.pop(); paint(cv, it.strokes); saveDraft(); };
  $('#wipe').onclick = () => { if (it.strokes.length && confirm('그림을 모두 지울까요?')) { it.strokes.length = 0; paint(cv, it.strokes); saveDraft(); } };
  $$('#wnav .chip').forEach(b => b.onclick = () => { draft.cur = +b.dataset.i; saveDraft(); vRun(); window.scrollTo(0, 0); });
  $('#quit').onclick = () => { if (confirm('쓰던 답안을 지우고 그만둘까요?')) { draft = null; saveDraft(); go('write', true); } };
  $('#wsubmit').onclick = submitDraft;
  count(); tick();
}
function tick() {
  const el = $('#wtimer'); if (!el || !draft) return;
  if (!draft.limit) { el.textContent = `⏱ ${fmt(elapsed())} 경과`; el.classList.remove('over'); return; }
  const left = draft.limit - elapsed();
  el.textContent = left >= 0 ? `⏱ ${fmt(left)} 남음` : `⏱ ${mmss(-left)} 초과`;
  el.classList.toggle('over', left < 0);
}
setInterval(tick, 1000);
function submitDraft() {
  const empty = draft.items.filter(q => !q.text.some(t => t.trim()) && !drawn(q)).length;
  if (!confirm(empty ? `비어 있는 문제가 ${empty}개 있어요. 제출할까요?` : '답안을 제출할까요? 제출하면 고칠 수 없어요.')) return;
  const rec = { id: Date.now(), at: today(), used: elapsed(), limit: draft.limit, items: draft.items };
  answers.push(rec); answers = answers.slice(-60); saveAnswers();
  rec.items.filter(i => i.model && coverage(i) >= PASS).forEach(i => {
    levels[i.n + '-' + i.pts] = Math.max(levelOf(i.n, i.pts), Math.min(4, i.level + 1)); store.set('sn.lv', levels);
  });
  writeState.level = 0;
  draft = null; saveDraft(); markStudy(); go('write/' + rec.id, true);
}

/* ---------- 채점 화면 ---------- */
// 띄어쓰기·대소문자를 무시하고, 괄호 앞뒤 중 하나만 써도 찾은 것으로 표시
function kwFound(kw, text) {
  const norm = s => s.toLowerCase().replace(/[\s·\-]/g, '');
  const body = norm(text);
  const cand = [kw, kw.split('(')[0], (kw.match(/\(([^)]+)\)/) || [])[1], (kw.match(/^[가-힣\s·]+/) || [])[0]];
  return cand.some(c => c && norm(c).length >= 2 && body.includes(norm(c)));
}
function vReview(id) {
  const rec = answers.find(r => r.id === id); if (!rec) return go('write', true);
  setTitle('채점', true);
  const tr = rec.items[0].model ? rec.items[0] : null, cov = tr ? coverage(tr) : 0, next = tr ? (cov >= PASS ? Math.min(4, tr.level + 1) : tr.level) : 0;
  view.innerHTML = `
    ${tr ? `<div class="card hero"><h2>${LEVELS[tr.level]} 결과</h2><div class="big">모범답안 단어의 ${cov}%를 썼어요</div>
      <div class="sub">${cov >= PASS ? (tr.level === 4 ? '' : `${PASS}% 이상이라 다음 단계를 권합니다.`) : `${PASS}%를 넘으면 다음 단계로 올라갑니다.`}</div>
      <button class="btn lite" id="gnext" style="margin-top:10px">${LEVELS[next]} 시작</button></div>` : ''}
    <div class="card"><h2>${esc(rec.at)} · ${fmt(rec.used)} 사용${rec.limit ? ` / 제한 ${fmt(rec.limit)}` : ''}</h2>
      <div class="muted">${!rec.limit ? '' : rec.used <= rec.limit ? '시간 안에 제출했어요.' : `${fmt(rec.used - rec.limit)} 초과했어요.`} 키워드 자동 표시는 글자만 비교한 참고용이니 직접 고쳐 주세요. 그림 속 글자는 찾지 못해요.</div></div>
    ${rec.items.map((it, k) => {
      const x = noteBy(it.n);
      if (!x) return '';
      const text = it.text.join('\n');
      const hit = it.hit || x.keywords.map((w, i) => kwFound(w, text) ? i : -1).filter(i => i >= 0);
      return `<div class="card rv" data-k="${k}">
        <h2>${k + 1}. ${esc(x.topic)} · ${it.pts}점</h2>
        <div class="qtext">${esc(qOf(x, it.pts))}</div>
        <h3>내 답안</h3>
        ${PARTS[it.pts].map((p, i) => `<b>${p.h}</b><div class="mine">${esc(it.text[i]) || '<span class="muted">(비어 있음)</span>'}</div>`).join('')}
        ${it.strokes.length ? '<canvas class="pad view" width="1000" height="700"></canvas>' : ''}
        ${it.figs?.length ? `<h3>그림 비교</h3><p class="muted">축·구성요소·화살표·라벨이 빠지지 않았는지 확인하세요.</p>${figHTML(Object.assign(it, { figStrokes: it.figStrokes || it.figs.map(() => []) }), true)}` : ''}
        <h3>채점 핵심 키워드</h3>
        <div class="checks">${x.keywords.map((w, i) => `<label><input type="checkbox" class="kw" value="${i}" ${hit.includes(i) ? 'checked' : ''}> ${esc(w)}</label>`).join('')}</div>
        <h3>구성 점검</h3>
        <div class="checks">${CHECKS.map((c, i) => `<label><input type="checkbox" class="ck" value="${i}" ${it.checks?.includes(i) ? 'checked' : ''}> ${c}</label>`).join('')}</div>
        <details><summary>모범 답안 보기</summary>
          ${it.pts === 10 ? `<ol>${x.short.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : '<div class="note model">불러오는 중…</div>'}</details>
        <label class="opt">내 점수 <input type="number" class="score" min="0" max="${it.pts}" inputmode="numeric" value="${it.score ?? ''}"> / ${it.pts}점</label>
      </div>`;
    }).join('')}
    <button class="btn block" id="gsave">채점 저장</button>
    <button class="btn ghost block" id="gdel" style="margin-top:8px;color:var(--bad)">이 답안 지우기</button>`;
  $('#gnext') && ($('#gnext').onclick = () => startWrite(tr.n, tr.pts, next));
  $$('.rv').forEach(card => {
    const it = rec.items[+card.dataset.k], x = noteBy(it.n), cv = $(':scope > canvas', card);
    if (cv) paint(cv, it.strokes);
    if (it.figs?.length) bindFigs(card, it, true);
    const m = $('.model', card);
    if (m) $('details', card).ontoggle = async () => {
      if (m.dataset.done || !$('details', card).open) return;
      try { m.innerHTML = await fetchNoteHTML(x.page, 'notes/'); fixMissingImages(m); m.dataset.done = 1; }
      catch { m.textContent = '노트를 불러오지 못했어요.'; }
    };
  });
  $('#gsave').onclick = () => {
    $$('.rv').forEach(card => {
      const it = rec.items[+card.dataset.k], v = $('.score', card).value;
      it.hit = $$('.kw:checked', card).map(e => +e.value);
      it.checks = $$('.ck:checked', card).map(e => +e.value);
      it.score = v === '' ? null : Math.min(it.pts, Math.max(0, +v));
    });
    saveAnswers(); toast('채점을 저장했어요'); go('write');
  };
  $('#gdel').onclick = () => { if (confirm('이 답안을 지울까요? 되돌릴 수 없어요.')) { answers = answers.filter(r => r !== rec); saveAnswers(); go('write', true); } };
  window.scrollTo(0, 0);
}
