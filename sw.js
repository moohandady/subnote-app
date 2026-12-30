/* 기술사 서브노트 — 서비스워커
   - 앱 화면(셸): 설치 시 미리 저장
   - data/index.json: 네트워크 우선(새 노트 반영), 실패 시 저장본
   - 노트·그림: 저장본 우선, 뒤에서 갱신 */
const VERSION = 'v1-2026-12-30';
const SHELL = 'shell-' + VERSION;
const CONTENT = 'content-v1';
const SHELL_FILES = ['./', 'index.html', 'app.css', 'app.js', 'manifest.webmanifest',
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

  if (path.endsWith('/data/index.json')) {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CONTENT).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req)));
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
