#!/usr/bin/env python3
"""read_file(paths=…)로 받은 파일들(클라이언트가 임시 이름으로 저장)을 sha256으로 찾아 제자리에 복사한다.
사용: python3 tools/place_files.py <받은 파일이 있는 폴더> [폴더 ...]
sync_plan.json 의 want(경로→sha256)를 기준으로 한다. 끝나면 아직 못 받은 경로 수를 출력."""
import json, sys, os, hashlib, glob, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
plan = json.load(open(os.path.join(ROOT, 'sync_plan.json'), encoding='utf-8'))
by = {}
for p, h in plan['want'].items(): by.setdefault(h, []).append(p)
placed = set()
for d in sys.argv[1:]:
    for f in glob.glob(os.path.join(d, '**', '*'), recursive=True):
        if not os.path.isfile(f): continue
        h = hashlib.sha256(open(f, 'rb').read()).hexdigest()
        for p in by.get(h, []):
            dst = os.path.join(ROOT, 'src', p) if p.endswith('.json') else os.path.join(ROOT, p)
            os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy(f, dst); placed.add(p)
left = [p for p in plan['want'] if p not in placed]
print(f'배치 완료 {len(placed)}개 · 남음 {len(left)}개', left[:10])
