#!/usr/bin/env python3
"""허브 list_files 결과(JSON 파일)와 저장소를 비교해, 새로 받아야 할 파일 목록을 배치로 나눠 출력한다.
사용: python3 tools/plan_sync.py <list_files 결과 파일> [최대 파일 수=80]
- 대상: notes.json, systems.json, notes/*.html, notes/NNN/*.png, sys/*.html, sys/SNN/*.png
- 제외: index.html, pdf/ (앱은 PDF를 쓰지 않음)
- 출력: sync_plan.json  {"want": {경로: sha256}, "batches": [[경로...], ...]}  (read_file paths 1회 = 32개·약 3.9MB 이하)"""
import json, sys, os, hashlib, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
raw = open(sys.argv[1], encoding='utf-8').read()
limit = int(sys.argv[2]) if len(sys.argv) > 2 else 80
# list_files 결과가 그대로 저장된 경우(텍스트 블록 배열)와 files 배열만 저장된 경우 모두 처리
files = None
try:
    j = json.loads(raw)
    if isinstance(j, dict) and 'files' in j: files = j['files']
    elif isinstance(j, list):
        for blk in j:
            t = blk.get('text', '') if isinstance(blk, dict) else ''
            if '"files"' in t: files = json.loads(t)['files']; break
        if files is None and j and isinstance(j[0], dict) and 'path' in j[0]: files = j
except Exception:
    m = re.search(r'\{"version_note".*\}', raw, re.S)
    files = json.loads(m.group(0))['files']
pat = re.compile(r'^(notes\.json|systems\.json|notes/\d{3}\.html|notes/\d{3}/[^/]+\.png|sys/S\d{2}\.html|sys/S\d{2}/[^/]+\.png)$')
def local(p):
    return os.path.join(ROOT, 'src', p) if p.endswith('.json') else os.path.join(ROOT, p)
want, sizes = {}, {}
for f in files:
    p = f.get('path', '')
    if not pat.match(p) or 'sha256' not in f: continue
    lp = local(p)
    if os.path.exists(lp) and hashlib.sha256(open(lp, 'rb').read()).hexdigest() == f['sha256']: continue
    want[p] = f['sha256']; sizes[p] = f.get('size', 0)
order = sorted(want, key=lambda p: (not p.endswith('.json'), not p.endswith('.html'), p))[:limit]
batches, cur, s = [], [], 0
for p in order:
    if cur and (len(cur) == 32 or s + sizes[p] > 3_900_000): batches.append(cur); cur, s = [], 0
    cur.append(p); s += sizes[p]
if cur: batches.append(cur)
json.dump({'want': {p: want[p] for p in order}, 'batches': batches, 'remaining_after': max(0, len(want) - len(order))},
          open(os.path.join(ROOT, 'sync_plan.json'), 'w'), ensure_ascii=False, indent=1)
print(f'받을 파일 {len(order)}개 (전체 차이 {len(want)}개) · 배치 {len(batches)}개')
for b in batches: print(json.dumps(b, ensure_ascii=False))
