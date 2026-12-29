# Rising Star 앱

전주 사회인야구팀 Rising Star의 기록, 라인업, 개인 일지를 한곳에서 보는 웹앱. 지금의 정적 페이지(저장소 맨 위)는 그대로 두고 여기서 새로 만든다.

## 켜 보기
```
cd app
npm install
npm run dev
npm test
npm run preview:one   # dist/rising-star.html 한 파일
```

## 들어 있는 것
- 홈(다음 경기, 공지, 내 기록, 최근 경기, 순위, 오늘 루틴), 선수단, 선수, 경기 목록과 박스스코어, 순위, 상대 보기
- 화면의 공통 규칙(글자, 간격, 줄, 색)은 `src/ui/app.css` 맨 위에 적어 두었다. 폰과 PC가 같은 규칙을 쓰고 배치만 다르다(899px까지 폰). 홈은 `src/ui/home.tsx`
- 글꼴 Pretendard(SIL OFL)는 `src/ui/fonts/`에 넣어 두었다
- 라인업: 참석 투표 → 타순과 수비(참석한 사람만 후보) → 출력. 출력은 둘: 팀 공유용 엑셀(`src/core/order.ts`의 `TEAM_FORM`), 상대팀 제출용(`LEAGUE_FORM`, 협회 양식을 받으면 채운다). 엑셀은 `src/core/xlsx.ts`가 라이브러리 없이 만든다
- 내 야구: 기록, 일정, 일지, 루틴(주간, 워밍업 50분과 30분), 연습(타격 기본기 3종)
- `src/core/stats.ts` 시즌 기록과 순위를 경기 기록에서 계산. 방어율은 지금 페이지처럼 7이닝 기준, 승점은 승 3 무 1, 4사구에는 사구가 들어가고 WHIP도 4사구로 센다
- `src/core/sample.ts` 화면을 채우는 예시 리그. 다른 팀, 선수, 기록은 지어낸 것
- 일지와 루틴은 `../data/games.json`, `../data/routine.json`을 그대로 읽는다. 앱에서 새로 적은 것은 그 기기에만 남는다. 공지, 참석, 라인업도 같다
- `src/core/warmup.json`, `src/core/batting.json`은 `../warmup.html`, `../batting.html`의 글을 `scripts/practice.mjs`로 옮긴 것
- `crawler/` 내려받은 박스스코어를 읽어 합계를 확인하고 더한다. 지어낸 HTML로만 시험했고 jbsa 실제 페이지로는 아직 못 돌려 봤다

## 아직 없는 것
- jbsa에서 직접 받기: 실제 페이지의 표 모양(홈과 원정 순서, 머리글 이름, 회차 기록 낱말)을 먼저 확인해야 한다
- 전화번호 로그인, 감독과 팀원 권한, 여러 기기에서 같이 보기(Firebase)

이 저장소는 공개라서 실제 리그 기록(다른 선수 이름)은 올리지 않는다. `app/data/`는 git에서 빠져 있다.
