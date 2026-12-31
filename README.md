# 너른코트

전국 테니스장을 지도와 목록에서 보여 주고, 서울·경기 일부의 빈자리를 10분마다 확인해 새 자리가 나면 코트별로 휴대폰에 알립니다. 받을 코트는 각자 앱에서 고릅니다.

- `src/collect.mjs` 로그인 없이 공개된 예약 현황만 읽습니다. 예약자 이름은 저장하지 않고, 자동 예약 기능은 없습니다.
- `src/tick.mjs` 이전 자료와 비교해 새로 난 자리를 찾고 알림을 보냅니다.
- `public/` 화면. `main`에 올리면 GitHub Pages에 반영됩니다.
- `data` 가지에는 가장 최근 자료 한 벌만 있습니다.

## 앱 알림
앱에서 바로 켜는 휴대폰 알림(웹 푸시)입니다. 가입이나 다른 앱이 필요 없습니다.

- `public/alerts.js`, `alerts.css`, `sw.js` 켜기·끄기, 받은 알림, 알림을 눌렀을 때. 받은 알림은 `live.json`의 `feed`에서 고른 코트만 추린 것이라 알림을 켜지 않아도 보입니다.
- `src/alarm.mjs` 10분 확인 때 새 자리와 맞는 구독을 찾아 보냅니다. `src/webpush.mjs`가 암호화와 서명을, `src/firebase.mjs`가 Firestore와의 연결을 맡습니다.
- `firebase/firestore.rules` 구독은 쓰고 지울 수만 있고 아무도 읽을 수 없습니다. 내용이 바뀌면 다음 10분 확인 때 자동으로 올라갑니다.
- 켜는 조건 두 가지: `FIREBASE_SERVICE_ACCOUNT` 비밀 값, 그리고 `account/site.config.json`의 운영자·연락처·시행일(처리방침 `account/privacy.html`에 들어감). 하나라도 없으면 앱은 아래 ntfy 방법을 안내합니다.
- 알림 서명 열쇠는 처음 실행할 때 만들어 Firestore의 `server/vapid`에 둡니다. 지우면 모두 다시 켜야 합니다.

시험: `npm run test:firebase` (Java 21 이상 필요)

## 같이 치기
빈자리를 네 개까지 골라 링크로 보내면 친구들이 가입 없이 되는 시간을 누릅니다. 앱과 따로 도는 `play.html` 한 화면입니다.

- `public/play.js`, `play.css` 만들기, 답하기, 정하기. `public/play-core.js`는 후보의 모양과 "그사이 찼는지" 판단입니다. 빈자리는 앱과 같은 `live.json`에서 읽습니다.
- 다른 화면에서 이을 때: `play.html?s=bc-112|2026-12-26|12:00,…`(후보를 고른 채로), `play.html?c=bc-112&d=2026-12-26`(그 코트와 날짜부터)
- 약속 하나가 Firestore의 `plays` 문서 하나입니다. 문서 이름(128비트 무작위)이 곧 링크이고 목록은 볼 수 없습니다. 답마다 자물쇠가 있어 쓴 브라우저에서만 고칠 수 있고, 만든 사람만 시간을 정합니다. 규칙은 `firebase/firestore.rules`에 있습니다.
- 마지막 후보 날짜의 다음 날까지만 보이고, `src/plays.mjs`가 하루에 한 번 지웁니다.
- `account/site.config.json`의 `play.from` 날짜부터 열립니다. 지우면 꺼집니다. 처리방침에도 이 날짜가 적힙니다.

## 로그인, 후기와 사진
`account/`에 따로 있고, `account/site.config.json`에 운영자·연락처·시행일과 Firebase 값이 모두 있을 때만 `src/pages.mjs`가 묶어서 켭니다. 값이 비어 있으면 앱은 후기 없이 지금처럼 동작합니다. Firebase 값(`apiKey` 등)은 공개돼도 되는 값이고, 서비스 계정 키는 여기에 넣으면 안 됩니다.

- `account.js` 가입, 로그인, 찾기, 내 정보, 탈퇴. 앱을 보는 데는 로그인이 필요 없고 후기를 쓰거나 신고할 때만 묻습니다.
- `reviews.js` 후기, 사진, 신고, 운영자 확인. 사진은 휴대폰에서 줄이며 위치 정보를 지우고, Firestore에 한 장 300KB까지 저장합니다. Cloud Storage는 카드 등록(Blaze 요금제)이 필요해 쓰지 않습니다. Firestore 무료 한도는 저장 1GiB, 하루 읽기 5만 번입니다.
- `privacy.html`, `terms.html` 켠 기능의 내용만 남겨 공개합니다. 처리하는 정보가 바뀌면 함께 고치고 `policyVersion`과 시행일을 올리세요.
- `OPERATIONS.md` 공개 전 점검표와 운영자가 할 일

**운영자 정하기:** 앱에서 가입하고, Firebase 콘솔의 Authentication → Users에서 자기 "사용자 UID"를 복사합니다. Firestore → 컬렉션 시작 → 컬렉션 ID `admins`, 문서 ID에 UID를 붙여 넣고 저장합니다(칸은 아무 값이나 하나). 앱을 새로 열면 내 테니스에 "운영자 확인"이 보입니다.

## ntfy 알림
코트마다 [ntfy](https://ntfy.sh) 주제가 있습니다. 전체는 `neoreun-court-코트번호`, 요일과 시간대를 고르면 `neoreun-court-gocheok-sat-am`처럼 뒤에 묶음이 붙습니다. 묶음은 `public/when.js`의 `slotKeys`(보내는 쪽)와 `ruleKeys`(받는 쪽)가 정합니다. 공휴일은 주말(`we`)에 들어갑니다. 앱의 내 테니스 → 맞춤 알림에서 고르고 구독합니다. 고른 내용은 그 휴대폰에만 저장됩니다.

주제 이름이 공개라 다른 사람도 글을 보낼 수 있습니다. 사용자가 늘면 로그인한 서버만 보낼 수 있는 방식으로 바꾸세요. ntfy의 횟수 제한 때문에 한 번에 55개까지만 보냅니다(`MAX_PUSH`).

## 날씨
`src/weather.mjs`가 한 시간에 한 번 [Open-Meteo](https://open-meteo.com/) 예보(CC BY 4.0)를 받아 같은 자료 파일에 넣습니다. 칠 만한지 가르는 기준은 `public/sky.js`의 `judge`에, 테니스 지수(0~100점) 계산은 `score`에 있습니다. 기온 12~24도, 바람 초속 2m 이하, 비 0%가 100점입니다. 무료 사용은 비상업용만 됩니다. 광고를 붙이거나 돈을 받으면 유료 요금제나 기상청 자료로 바꾸세요.

## 화면
빈자리(`#find`), 지도(`#map-view`), 오픈 일정(`#schedule`), 내 테니스(`#my`) 네 탭입니다. 날짜를 고르지 않으면 앞으로 2주 빈자리를 모아 보여 줍니다. 지도의 숫자는 빈자리 수, 묶음 아래 작은 숫자는 코트 수입니다. 오픈 달력은 `courts.js`의 `open` 규칙과 공지된 접수만 씁니다. 지역 버튼의 묶음은 `app.js`의 `REGIONS`에 있고, 표에 없는 지역은 가장 가까운 묶음에 들어갑니다. 지역은 여러 곳을 함께 고를 수 있고, 필터에서 구와 시로 좁힙니다. "실내"를 누르면 빈자리 대신 빌릴 수 있는 실내 코트를 거리순으로 보여 주고(`V.indoor`), 테니스 지수가 좋지 않은 날에는 실내를 권하는 띠가 나옵니다(`drawWarm`).

## 코트 화면
코트를 누르면 앞으로 2주를 날짜 × 시각 표 하나로 보여 줍니다(`app.js`의 `courtSheet`). 색이 진할수록 치기 좋은 시간이고, 노란 점은 24시간 안에 새로 난 자리입니다. 위의 먹색 칸은 처음에 앱이 고른 자리이며, 표를 누르면 그 자리로 바뀝니다. 고르는 기준은 `public/seats.js`의 `worth`에 있습니다(내 알림·조건·친 기록의 시간, 날씨, 가까운 날짜). 같은 시간에 15km 안에서 빈 다른 코트도 보여 주며, 빈자리를 읽지 못하는 코트에서는 이 목록이 대신 나옵니다.

## 코트 환경과 별점
코트 화면의 "코트 환경"은 `public/facts.js`가 그립니다. 확인하지 못한 것은 "아직 몰라요"로 남기고, 줄마다 출처를 적습니다.

- 확인된 것: `facts.js`의 `KNOWN`(공식 시설 안내 등에서 하나씩 확인), `public/facts-map.js`(`tools/make-facts.py`가 지도 자료로 만든 코트 방향, 조명, 가까운 시설), 코트 목록의 바닥과 야간 요금.
- 햇빛: 코트 방향과 해의 위치로, 해가 앞쪽 30도 안에 높이 5~45도로 있는 시간을 계산합니다. 건물과 나무 그늘은 모릅니다.
- 회원의 답: Firestore의 `infos`에 한 사람이 코트마다 하나. 가장 많은 답을 답한 사람 수, 때와 함께 보여 줍니다. 물음을 바꾸면 `facts.js`의 `ASK`와 `firebase/firestore.rules`를 함께 고칩니다.
- `account/site.config.json`의 `info.from` 날짜부터 정보와 바닥·관리·쉴 곳 별점을 받습니다. 처리방침과 약관에도 이 날짜가 적힙니다. 사진만 올리는 것은 날짜와 상관없이 됩니다.
- 목록 카드의 별점은 `src/stars.mjs`가 세 시간에 한 번 모아 `live.json`에 넣습니다.

## 전국 코트
`public/courts.js`는 하나씩 확인한 서울·경기 코트, `public/courts-kr.js`는 공공자료로 만든 전국 목록입니다. 전국 목록은 위치와 종류를 알려 주는 데까지만 쓰고, 확인하지 못한 가격과 예약 방법은 비워 둡니다. 한 곳을 확인하면 `courts.js`로 옮기고 전국 목록에서 지우세요.

- 공공 코트: 문화체육관광부 [전국 공공체육시설 현황](https://www.data.go.kr/data/15119078/fileData.do)(2021년 12월, 공공누리 제1유형)에 경남, 전남, 충북, 제주와 시군구가 낸 최근 자료를 덧씌웠습니다. 2024년판은 상업적 이용 금지라 쓰지 않았습니다. 코트마다 쓴 자료가 앱의 "출처"에 있습니다.
- 사설과 레슨장: 소상공인시장진흥공단 [상가(상권)정보](https://www.data.go.kr/data/15083033/fileData.do)(2026년 9월). 상호와 층으로 나눈 것이라 실제와 다를 수 있습니다.
- 위치 정확도 0 시설 위치, 1 근처, 2 동네 중심, 3 시·군·구 중심. 3은 지도에 핀을 찍지 않습니다.
- 지도 그림: Overture Maps(2026-12-16)와 OpenStreetMap에서 뽑았습니다. `public/map.json`은 전국 바탕, `public/map/`은 확대 10단계 타일 하나씩의 자세한 조각이고 가까이 볼 때 그 자리만 받습니다.
- 날씨는 서울·경기의 코트 자리에 전국 시군구 중심을 띄엄띄엄 더해 받습니다(`src/weather.mjs`).

## 디자인
색은 `style.css` 맨 위에 모아 두었습니다. 주황은 누르는 것, 연두는 빈자리 수, 먹색은 고른 날짜입니다. 글꼴은 SUIT(OFL)에서 한글 2,350자와 화면에 나오는 글자만 남긴 것입니다. 코트 사진은 이용자가 올린 사진, `public/photos.js`의 실제 사진, 예시 그림 순서로 씁니다. `photos.js`에는 상업적 이용과 변경이 모두 허락된 사진(공공누리 제1유형, CC0, CC BY, CC BY-SA)만 출처, 이용 조건과 함께 넣으세요. `public/img`의 `real-`로 시작하지 않는 코트 그림은 3D로 만든 예시이며 실제 코트 사진이 아닙니다. 문구를 고친 뒤 `npm test`가 빠진 글자를 알리면 `tools/make-font.py`를 다시 실행하세요.

## 코트 요청
앱의 "찾으시는 코트가 없나요?"로 보낸 글은 10분 확인 때 이 저장소의 [이슈](../../issues)로 옮겨집니다(`src/requests.mjs`). 바로 받고 싶으면 ntfy에서 `neoreun-court-requests`를 구독하세요. 누구나 보낼 수 있으니 이름과 주소를 확인한 뒤 `public/courts.js`에 넣으세요.

## 10분마다 실행
GitHub 예약 실행은 자주 늦거나 빠져서, cron-job.org가 오전 6시부터 다음 날 오전 1시까지 10분마다 이 저장소의 "빈자리 확인"을 부릅니다. 이 저장소의 Actions 쓰기 권한만 있는 GitHub 키를 쓰고, 키는 cron-job.org에만 둡니다. 키가 만료되면 새로 만들어 바꿔 넣으세요.

    POST https://api.github.com/repos/choin8264-spec/neoreun-court/actions/workflows/check.yml/dispatches
    {"ref":"main","inputs":{"test":"false"}}

## 비밀 설정 (선택, Settings → Secrets and variables → Actions)
| 이름 | 내용 |
| --- | --- |
| `SEOUL_API_KEY` | 서울 열린데이터광장 인증키. 없으면 서울시 코트를 건너뜁니다. |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase 서비스 계정 키(JSON 전체). 없으면 앱 알림을 건너뜁니다. |
| `NTFY_TOKEN` | 선택. ntfy가 횟수 제한으로 거절할 때만 넣습니다. |

Actions → 빈자리 확인 → Run workflow로 직접 실행하면 `neoreun-court-test`로 시험 알림을 하나 보냅니다.

값을 코드나 이슈에 적지 마세요. 이 저장소는 누구나 볼 수 있습니다.

지도 자료: © OpenStreetMap contributors, Overture Maps. 지도 동작: Leaflet 1.9.4.
