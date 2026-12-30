# 기술사 서브노트 앱 (PWA)

건축기계설비기술사 A등급 서브노트 98선을 휴대폰에서 **앱처럼 설치**해 공부하는 오프라인 웹앱입니다.
콘텐츠는 Claude의 "기술사 데일리 서브노트" 허브에서 매일 동기화됩니다.

## 기능
- **오늘**: 오늘 발행 노트, 진도(암기 완료 n/98), 연속 학습일, 오늘 복습할 노트
- **목록**: 검색(주제·키워드·예상문제), 분야·학습상태 필터, 출제 많은 순 정렬
- **노트 보기**: 허브 노트 원문(표·그림 포함), 이전/다음, "다시/애매/외웠어요" 평가 → 간격 반복(1·3·7·14·30·60일)
- **암기 카드**: 키워드 / 10점 압축 답안(한 줄씩 펼치기) / 예상문제 3가지 모드
- **듣기**: 예상문제 → 키워드 → 10점 답안을 한국어 음성으로 연속 재생 (출퇴근용)
- **설정**: 전체 오프라인 저장, 글자 크기, 진도 내보내기·가져오기

## 팟캐스트 (NotebookLM 음성) 넣기 — 파일 이름에 노트 번호가 없어도 됨
1. ffmpeg 설치(최초 1회): PowerShell에서 `winget install Gyan.FFmpeg` → 창을 새로 열기
2. 1단계: `python tools/compress_audio.py "팟캐스트 폴더"` → `src/audio_map.csv`(매칭표)에 제목으로 추천한 노트번호가 채워짐
3. 엑셀로 매칭표를 열어 노트번호 확인·수정 후 저장 (빈칸 = 연결 없이 넣기, 0 = 넣지 않기, 한 노트에 여러 개 가능)
4. 2단계: 같은 명령 다시 실행 → 압축(모노 40kbps, 20분≈6MB)해 `audio/`에 넣고 `data/index.json` 갱신
5. `git add -A` → `git commit -m "팟캐스트 추가"` → `git push`
파일이 늘면 같은 명령을 다시 실행: 새 파일만 표에 추가되고, 확인 후 한 번 더 실행하면 들어감.

## PC 도구 준비 (최초 1회)
`tools/build_data.py`는 BeautifulSoup가 필요합니다: `pip install beautifulsoup4`
(`compress_audio.py`도 마지막에 `build_data.py`를 실행합니다.)

## 폴더 구조
```
index.html  app.js  app.css  sw.js  manifest.webmanifest  icons/
data/index.json        ← tools/build_data.py 가 생성 (앱이 읽는 목록·암기 데이터)
src/notes.json, src/systems.json   ← 허브 목록 원본
notes/NNN.html, notes/NNN/figK.png ← 허브 서브노트 원본
sys/SNN.html,  sys/SNN/figK.png    ← 허브 계통도 노트 원본
audio/pXXXXXXXX.m4a, src/audio.json, src/audio_map.csv ← 팟캐스트 압축본·목록·매칭표
tools/build_data.py   tools/plan_sync.py   tools/place_files.py   tools/compress_audio.py
```

## 처음 설치 (PC에서 1회)
```bash
# GitHub에서 빈 공개 저장소 subnote-app 을 만든 뒤
cd subnote-app
git init -b main && git add -A && git commit -m "서브노트 앱 초기 버전"
git remote add origin https://github.com/<내아이디>/subnote-app.git
git push -u origin main
```
GitHub 저장소 → Settings → Pages → Branch `main` / `(root)` → Save.
1~2분 뒤 `https://<내아이디>.github.io/subnote-app/` 이 열립니다.

## 휴대폰에 설치
안드로이드 크롬으로 위 주소 접속 → 메뉴(⋮) → **앱 설치**(또는 홈 화면에 추가).
처음 한 번 **설정 → 전체 오프라인 저장**을 누르면 지하철·비행기에서도 열립니다.

## 매일 동기화 (예약 작업이 수행)
1. 허브 `list_files` 결과를 파일로 저장 → `python3 tools/plan_sync.py <그 파일> 80`
2. 출력된 배치마다 허브 `read_file(paths=[…])` → `python3 tools/place_files.py <받은 파일 폴더>`
3. `python3 tools/build_data.py` → `git add -A && git commit && git push`

그림이 아직 안 올라온 노트는 앱에서 "다음 동기화 때 추가됩니다"로 표시되고, 동기화가 돌 때마다 채워집니다.

## 참고
- 진도는 휴대폰의 이 앱(브라우저 저장소)에만 저장됩니다. 기기 변경 전 설정에서 내보내기.
- 공개 저장소이므로 주소를 아는 사람은 노트를 볼 수 있습니다(개인정보 없음).
- 음성은 휴대폰의 텍스트 음성 변환 엔진을 씁니다. 화면이 꺼지면 멈출 수 있습니다.
