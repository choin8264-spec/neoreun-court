# 너른코트

서울·경기 테니스장의 빈자리를 10분마다 확인해 화면에 보여 주고, 새 자리가 나면 코트별로 휴대폰에 알립니다. 받을 코트는 각자 앱에서 고릅니다.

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

## 취소 자리 예보
"전날 저녁에 자리가 자주 나요"처럼 코트마다 새 자리가 자주 나는 때를 코트 창에 보여 줍니다. 10분 확인 결과를 다시 쓸 뿐, 예약 사이트를 더 읽지 않습니다.

- **켜고 끄기:** `src/record.config.json`에서 기관마다 `true`나 `false`로 정합니다(`bucheon` 부천, `gangseo` 강서, `guro` 고척, `gmuc` 광명). 처음에는 모두 꺼져 있고, 꺼진 기관은 쌓지도 보여 주지도 않습니다.
- **지우기:** 기관이 거절하면 `false`로 바꿔 `main`에 올리세요. 다음 10분 확인 때 그 기관의 기록과 화면 안내가 지워집니다. `record` 가지에는 늘 한 벌만 있어 옛 기록이 가지에 남지 않습니다. 덮어쓴 커밋은 GitHub이 정리할 때까지 커밋 번호를 아는 사람에게 보일 수 있습니다.
- **쌓는 것:** 날짜마다 지켜본 시간(분), 코트마다 자리가 난 때(당일~사흘 전 × 아침·낮·저녁)의 표시만 8주 동안 둡니다. 사라진 자리는 다시 보이는지 가리려고 줄인 값으로 3시간만 둡니다. 저장소가 공개라 이 기록도 누구나 볼 수 있습니다.
- **세지 않는 것:** 읽기에 실패한 바로 뒤나 40분 넘게 비었던 뒤에 보인 자리, 사라졌다가 3시간 안에 다시 보인 자리, 한 코트에 4자리 또는 한 기관에 10자리 이상 한꺼번에 열린 것(예약 오픈), 자정부터 오전 6시 사이에 난 자리.
- **보여 주는 기준:** 28일 이상 지켜보고, 같은 때에 10일 이상이면서 지켜본 날의 3분의 1 이상 자리가 났을 때만 "자주"라고 말합니다. 그 전에는 "모으는 중"만 보입니다. 하루는 여섯 시간 가운데 네 시간 이상 지켜봤을 때만 셉니다.

기준은 `src/record.mjs`의 `RULE`에, 화면은 `public/odds.js`에 있습니다. 새로 난 자리를 모두 취소로 볼 수는 없어서(기관이 직접 푼 자리 등) 화면에는 "자리가 나요"라고 적습니다.

## 날씨
`src/weather.mjs`가 한 시간에 한 번 [Open-Meteo](https://open-meteo.com/) 예보(CC BY 4.0)를 받아 같은 자료 파일에 넣습니다. 칠 만한지 가르는 기준은 `public/sky.js`의 `judge`에, 테니스 지수(0~100점) 계산은 `score`에 있습니다. 기온 12~24도, 바람 초속 2m 이하, 비 0%가 100점입니다. 무료 사용은 비상업용만 됩니다. 광고를 붙이거나 돈을 받으면 유료 요금제나 기상청 자료로 바꾸세요.

## 화면
빈자리(`#find`), 지도(`#map-view`), 오픈 일정(`#schedule`), 내 테니스(`#my`) 네 탭입니다. 날짜를 고르지 않으면 앞으로 2주 빈자리를 모아 보여 줍니다. 지도의 숫자는 빈자리 수, 묶음 아래 작은 숫자는 코트 수입니다. 오픈 달력은 `courts.js`의 `open` 규칙과 공지된 접수만 씁니다. 지역 버튼의 묶음은 `app.js`의 `REGIONS`에 있고, 표에 없는 지역은 가장 가까운 묶음에 들어갑니다.

## 디자인
색은 `style.css` 맨 위에 모아 두었습니다. 주황은 누르는 것, 연두는 빈자리 수, 먹색은 고른 날짜입니다. 글꼴은 SUIT(OFL)에서 한글 2,350자와 화면에 나오는 글자만 남긴 것입니다. `public/img`의 코트 그림은 3D로 만든 예시이며 실제 코트 사진이 아닙니다. 문구를 고친 뒤 `npm test`가 빠진 글자를 알리면 `tools/make-font.py`를 다시 실행하세요.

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
