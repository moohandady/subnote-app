#!/usr/bin/env python3
"""NotebookLM 팟캐스트를 노트와 짝지어 압축·등록한다. (파일 이름에 노트 번호가 없어도 됨)

1단계  python tools/compress_audio.py "팟캐스트 폴더"
       → src/audio_map.csv(매칭표)를 만들고 끝납니다. 제목으로 노트를 추천해 채워 둡니다.
       엑셀로 열어 '노트번호' 칸만 확인·수정 → 저장(형식은 그대로).
         · 노트번호 빈칸 = 노트 연결 없이 팟캐스트 목록에만 넣기
         · 노트번호 0   = 이 파일은 넣지 않기
         · 한 노트에 여러 개를 붙여도 됩니다
2단계  같은 명령을 다시 실행 → 표대로 압축(모노 40kbps, 20분≈6MB)해 audio/ 에 넣고 data/index.json 갱신
       → git add -A / git commit -m "팟캐스트 추가" / git push
나중에 파일이 늘면 같은 명령을 다시 실행하세요. 새 파일은 표에 추천과 함께 추가되고, 확인 후 한 번 더 실행하면 들어갑니다.
필요: ffmpeg (PowerShell: winget install Gyan.FFmpeg → 창 새로 열기)"""
import csv, glob, hashlib, json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUD = os.path.join(ROOT, 'audio')
META = os.path.join(ROOT, 'src', 'audio.json')
MAP = os.path.join(ROOT, 'src', 'audio_map.csv')
EXTS = ('.m4a', '.mp3', '.wav', '.aac', '.ogg', '.webm')
COLS = ['파일명', '노트번호', '노트주제(참고)', '2순위', '3순위', '분']

# 제목만으로 애매한 것들의 추천 (공백·밑줄 무시하고 '포함' 검사)
HINTS = [('환경관리비', 15), ('결로', 1), ('4방밸브', 2), ('히트펌프', 2), ('CM', 3), ('성능점검_기술사', 4), ('밸브_교축', 4),
         ('무용접', 5), ('연료전지', 6), ('착공전확인', 8), ('송풍기', 9), ('부식', 10), ('유지관리기준', 11), ('습공기선도', 12),
         ('ZEB', 13), ('NPSH', 14), ('공동현상', 14), ('실내공기질', 16), ('24도가_춥게', 17), ('IPLV', 48), ('COP', 48),
         ('스케일', 36), ('냉매', 23)]
PARTICLE = re.compile(r'(으로|에서|에게|과|와|의|을|를|이|가|은|는|로|에|도|만)$')

def need(cmd):
    if not shutil.which(cmd):
        sys.exit(f'{cmd} 를 찾을 수 없어요. PowerShell에서  winget install Gyan.FFmpeg  실행 후 창을 새로 여세요.')

def ep_id(name):
    return 'p' + hashlib.sha1(name.encode('utf-8')).hexdigest()[:8]

def load_notes():
    d = json.load(open(os.path.join(ROOT, 'data', 'index.json'), encoding='utf-8'))
    for n in d['notes']:
        n['_txt'] = ' '.join([n['topic']] + n.get('keywords', []) + [q['text'] for q in n.get('questions', [])])
    return d['notes']

def rank(stem, notes):
    toks = [PARTICLE.sub('', t) for t in re.split(r'[_\s·,()\-]+', stem)]
    toks = [t for t in toks if len(t) >= 2 and not t.isdigit()]
    sc = {}
    for n in notes:
        s = sum(3 * (t in n['topic']) + (t in n['_txt']) for t in toks)
        if s: sc[n['n']] = s
    for key, no in HINTS:
        if key.replace('_', '') in stem.replace('_', '').replace(' ', ''):
            sc[no] = sc.get(no, 0) + 10
    return [k for k, _ in sorted(sc.items(), key=lambda kv: -kv[1])][:3]

def read_map():
    if not os.path.exists(MAP): return []
    for enc in ('utf-8-sig', 'cp949'):
        try:
            with open(MAP, encoding=enc, newline='') as f: return list(csv.DictReader(f))
        except UnicodeDecodeError: continue
    sys.exit('매칭표를 읽지 못했어요. 엑셀에서 "CSV UTF-8"로 저장해 주세요.')

def write_map(rows):
    with open(MAP, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=COLS); w.writeheader()
        for r in rows: w.writerow({c: r.get(c, '') for c in COLS})

def dur(f):
    try:
        return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f],
                                    capture_output=True, text=True).stdout.strip())
    except Exception: return 0.0

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    need('ffmpeg'); need('ffprobe')
    files = []
    for a in sys.argv[1:]:
        files += sorted(f for f in glob.glob(os.path.join(a, '*')) if f.lower().endswith(EXTS)) if os.path.isdir(a) else [a]
    byname = {os.path.basename(f): f for f in files}
    notes = load_notes(); topic = {n['n']: n['topic'] for n in notes}
    rows = read_map(); known = {r['파일명'] for r in rows}
    first = not rows
    new = [nm for nm in byname if nm not in known]
    for nm in new:
        stem = os.path.splitext(nm)[0]; c = rank(stem, notes)
        rows.append({'파일명': nm, '노트번호': c[0] if c else '', '노트주제(참고)': topic.get(c[0], '') if c else '',
                     '2순위': f"{c[1]}. {topic[c[1]]}" if len(c) > 1 else '', '3순위': f"{c[2]}. {topic[c[2]]}" if len(c) > 2 else '',
                     '분': round(dur(byname[nm]) / 60)})
    for r in rows:  # 사용자가 번호를 바꿨으면 참고 주제도 맞춰 줌
        v = str(r.get('노트번호', '')).strip()
        r['노트주제(참고)'] = topic.get(int(v), '') if v.isdigit() and int(v) else ('(넣지 않음)' if v == '0' else '(연결 없음)')
    write_map(rows)
    if first or new:
        print(f'매칭표에 {len(new)}개를 추천과 함께 적었어요 → {MAP}')
        for r in rows:
            if r['파일명'] in new: print(f"  {str(r['노트번호']):>3} ← {r['파일명']}")
        print('\n엑셀로 열어 노트번호를 확인·수정하고 저장한 뒤, 같은 명령을 한 번 더 실행하세요.')
        if first: return
    os.makedirs(AUD, exist_ok=True)
    meta, done, skip = {}, 0, 0
    old = json.load(open(META, encoding='utf-8')) if os.path.exists(META) else {}
    for r in rows:
        nm, v = r['파일명'], str(r.get('노트번호', '')).strip()
        eid = ep_id(nm); out = os.path.join(AUD, eid + '.m4a')
        if v == '0': skip += 1; continue
        if nm in new or nm not in byname:
            # 이번에 원본을 주지 않았거나 확인 전인 파일: 이미 등록된 회차는 지우지 않고 유지
            if eid in old and os.path.exists(out):
                meta[eid] = dict(old[eid])
                if nm not in new: meta[eid]['note'] = int(v) if v.isdigit() else None
            else: skip += 1
            continue
        if not (os.path.exists(out) and old.get(eid, {}).get('source') == nm):
            print(f'압축 중  {nm} …', end=' ', flush=True)
            if subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', byname[nm], '-vn', '-ac', '1', '-ar', '32000', '-c:a', 'aac',
                               '-b:a', '40k', '-movflags', '+faststart', out]).returncode:
                print('실패'); continue
            print(f'{os.path.getsize(byname[nm]) / 1048576:.1f}MB → {os.path.getsize(out) / 1048576:.1f}MB'); done += 1
        title = re.sub(r'\s+', ' ', os.path.splitext(nm)[0].replace('_', ' ')).strip()
        meta[eid] = {'title': title, 'note': int(v) if v.isdigit() else None, 'minutes': round(dur(out) / 60),
                     'file': f'audio/{eid}.m4a', 'source': nm}
    keep = {m['file'] for m in meta.values()}
    for f in glob.glob(os.path.join(AUD, '*')):  # 표에서 빠진 회차·예전 방식(001.m4a) 파일 정리
        if 'audio/' + os.path.basename(f) not in keep: os.remove(f)
    json.dump(meta, open(META, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build_data.py')])
    total = sum(os.path.getsize(p) for p in glob.glob(os.path.join(AUD, '*'))) / 1048576
    print(f'\n등록 {len(meta)}개 (새로 압축 {done}개, 제외·보류 {skip}개) · audio 합계 {total:.0f}MB')
    print('이제:  git add -A  →  git commit -m "팟캐스트 추가"  →  git push')

if __name__ == '__main__':
    main()
