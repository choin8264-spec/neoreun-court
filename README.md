# 너른코트

서울·경기 테니스장의 빈자리를 10분마다 확인해 화면에 보여 주고, 고른 코트에 자리가 나면 휴대폰으로 알립니다.

- `src/collect.mjs` 로그인 없이 공개된 예약 현황만 읽습니다. 예약자 이름은 저장하지 않고, 자동 예약 기능은 없습니다.
- `src/tick.mjs` 이전 자료와 비교해 새로 난 자리를 찾고 알림을 보냅니다.
- `public/` 화면. `main`에 올리면 GitHub Pages에 반영됩니다.
- `data` 가지에는 가장 최근 자료 한 벌만 있습니다.

## 비밀 설정 (Settings → Secrets and variables → Actions)
| 이름 | 내용 |
| --- | --- |
| `NTFY_TOPIC` | ntfy 앱에서 구독한 주제 이름. 아는 사람은 누구나 알림을 볼 수 있으니 길고 짐작하기 어렵게 짓습니다. |
| `ALERTS` | 앱의 내 조건 화면에서 "알림 설정 복사"를 눌러 나온 글 |
| `SEOUL_API_KEY` | 서울 열린데이터광장 인증키. 없으면 서울시 코트를 건너뜁니다. |
| `NTFY_TOKEN` | 선택. ntfy가 횟수 제한으로 거절할 때만 넣습니다. |

Actions → 빈자리 확인 → Run workflow로 직접 실행하면 휴대폰으로 시험 알림을 하나 보냅니다.

값을 코드나 이슈에 적지 마세요. 이 저장소는 누구나 볼 수 있습니다.

지도 자료: © OpenStreetMap contributors, Overture Maps. 지도 동작: Leaflet 1.9.4.
