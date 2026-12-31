/* 기술사 서브노트 — 서비스워커
   - 앱 화면(셸): 설치 시 미리 저장
   - data/index.json: 네트워크 우선(새 노트 반영), 실패 시 저장본
   - 노트·그림: 저장본 우선, 뒤에서 갱신 */
const VERSION = 'v12-2026-12-31';
const SHELL = 'shell-' + VERSION;
const CONTENT = 'content-v1';
const SHELL_FILES = ['./', 'index.html', 'app.css', 'app.js', 'practice.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;

  // 팟캐스트: '폰에 저장'한 회차는 저장본에서 구간(Range) 단위로 내어 줌 → 오프라인 재생·탐색 가능
  if (path.includes('/audio/')) {
    e.respondWith((async () => {
      const hit = await (await caches.open('audio-v1')).match(url.origin + url.pathname);
      if (!hit) return fetch(req);
      const buf = await hit.arrayBuffer(), size = buf.byteLength, type = hit.headers.get('Content-Type') || 'audio/mp4';
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
      if (!m) return new Response(buf, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
      let start = m[1] ? +m[1] : size - +m[2], end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
      if (!m[1]) start = Math.max(0, start);
      return new Response(buf.slice(start, end + 1), { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' } });
    })());
    return;
  }

  if (path.endsWith('/data/index.json')) {
    const key = url.origin + url.pathname;   // '?t=…'를 뺀 주소 하나에만 저장
    e.respondWith(fetch(req).then(async res => {
      if (!res.ok) return (await caches.match(key)) || res;   // 실패 응답은 저장하지 않고 저장본을 씀
      const copy = res.clone();
      e.waitUntil(caches.open(CONTENT).then(async c => { await c.delete(key, { ignoreSearch: true }); await c.put(key, copy); }));
      return res;
    }).catch(() => caches.match(key)));
    return;
  }

  if (/\/(notes|sys)\//.test(path)) {
    e.respondWith(caches.open(CONTENT).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      const res = await net;
      return res || new Response('', { status: 504 });
    }));
    return;
  }

  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && (req.mode === 'navigate' || SHELL_FILES.some(f => path.endsWith(f.replace('./', '/'))))) {
      const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy));
    }
    return res;
  }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : undefined)));
});
