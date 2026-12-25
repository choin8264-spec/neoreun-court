# 너른코트

서울·경기 테니스장의 빈자리를 10분마다 확인해 화면에 보여 주고, 새 자리가 나면 코트별로 휴대폰에 알립니다. 받을 코트는 각자 앱에서 고릅니다.

- `src/collect.mjs` 로그인 없이 공개된 예약 현황만 읽습니다. 예약자 이름은 저장하지 않고, 자동 예약 기능은 없습니다.
- `src/tick.mjs` 이전 자료와 비교해 새로 난 자리를 찾고 알림을 보냅니다.
- `public/` 화면. `main`에 올리면 GitHub Pages에 반영됩니다.
- `data` 가지에는 가장 최근 자료 한 벌만 있습니다.

## 휴대폰 알림
코트마다 [ntfy](https://ntfy.sh) 주제가 하나씩 있습니다(`neoreun-court-코트번호`). 앱의 내 테니스 → 알림 받을 코트 고르기에서 구독합니다. 주제 이름이 공개라 다른 사람도 글을 보낼 수 있습니다. 사용자가 늘면 로그인한 서버만 보낼 수 있는 방식으로 바꾸세요.

## 비밀 설정 (선택, Settings → Secrets and variables → Actions)
| 이름 | 내용 |
| --- | --- |
| `SEOUL_API_KEY` | 서울 열린데이터광장 인증키. 없으면 서울시 코트를 건너뜁니다. |
| `NTFY_TOKEN` | 선택. ntfy가 횟수 제한으로 거절할 때만 넣습니다. |

Actions → 빈자리 확인 → Run workflow로 직접 실행하면 `neoreun-court-test`로 시험 알림을 하나 보냅니다.

값을 코드나 이슈에 적지 마세요. 이 저장소는 누구나 볼 수 있습니다.

지도 자료: © OpenStreetMap contributors, Overture Maps. 지도 동작: Leaflet 1.9.4.
