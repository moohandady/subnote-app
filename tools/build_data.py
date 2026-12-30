#!/usr/bin/env python3
"""허브에서 받아 온 notes/·sys/·src/*.json 으로 앱용 data/index.json 을 만든다.
사용: python3 tools/build_data.py   (저장소 루트에서 실행)"""
import json, os, re, glob, datetime
from bs4 import BeautifulSoup

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)

def text(el):
    return re.sub(r'\s+', ' ', el.get_text(' ', strip=True)).replace(' ,', ',').replace(' .', '.').strip()

def parse_note(path):
    s = BeautifulSoup(open(path, encoding='utf-8').read(), 'html.parser')
    qs = []
    for q in s.select('.q'):
        b = q.find('b'); label = text(b).strip('[]') if b else ''
        if b: b.extract()
        qs.append({'label': label, 'text': text(q)})
    kws = [text(k) for k in s.select('.kw span')]
    short = []
    for h in s.find_all('h2'):
        if '압축' in h.get_text():
            lst = h.find_next_sibling(['ol', 'ul'])
            if lst: short = [text(li) for li in lst.find_all('li', recursive=False)]
    figs = sorted({img.get('src') for img in s.find_all('img') if img.get('src')})
    meta = s.select_one('.hd .meta')
    return {'questions': qs, 'keywords': kws, 'short': short,
            'figs': figs, 'meta': text(meta) if meta else ''}

def main():
    notes = json.load(open(P('src', 'notes.json'), encoding='utf-8'))
    out = []
    for it in sorted(notes['notes'], key=lambda x: x['n']):
        f = P(it['page'])
        if not os.path.exists(f):
            continue
        d = dict(it); d.update(parse_note(f))
        d['figs_ok'] = all(os.path.exists(P('notes', fg)) for fg in d['figs'])
        d.pop('pdf', None)
        out.append(d)
    # 팟캐스트: src/audio.json = {"회차id": {"title", "note", "minutes", "file"}}
    ameta = json.load(open(P('src', 'audio.json'), encoding='utf-8')) if os.path.exists(P('src', 'audio.json')) else {}
    pods = []
    for k, m in ameta.items():
        f = m.get('file', '')
        if f and os.path.exists(P(f)):
            pods.append({'id': k, 'title': m.get('title', k), 'note': m.get('note'), 'minutes': m.get('minutes'),
                         'file': f, 'mb': round(os.path.getsize(P(f)) / 1048576, 1)})
    pods.sort(key=lambda e: (e['note'] or 999, e['title']))
    systems = []
    if os.path.exists(P('src', 'systems.json')):
        sj = json.load(open(P('src', 'systems.json'), encoding='utf-8'))
        for it in sj.get('items', []):
            if os.path.exists(P(it['page'])):
                e = {k: it[k] for k in ('id', 'topic', 'date', 'page') if k in it}
                sp = BeautifulSoup(open(P(it['page']), encoding='utf-8').read(), 'html.parser')
                e['figs'] = sorted({i.get('src') for i in sp.find_all('img') if i.get('src')})
                systems.append(e)
        sys_total = sj.get('total', len(systems))
    else:
        sys_total = 0
    data = {'built': datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime('%Y-%m-%d %H:%M'),
            'total': notes.get('total', 98), 'upcoming': notes.get('upcoming', []),
            'notes': out, 'podcasts': pods, 'systems': systems, 'systems_total': sys_total}
    os.makedirs(P('data'), exist_ok=True)
    json.dump(data, open(P('data', 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    miss = [n['n'] for n in out if not n['figs_ok']]
    print(f"notes {len(out)} · systems {len(systems)} · 팟캐스트 {len(pods)}개 · 그림 누락 노트 {len(miss)}개 {miss[:10]}")

if __name__ == '__main__':
    main()
