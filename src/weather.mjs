// 시간별 날씨 예보. Open-Meteo(인증키 없음, 비상업용 무료, CC BY 4.0)에서 코트가 있는 약 10km 칸마다 하나씩 받습니다.
// 이 주소에 광고를 붙이면 상업용이 되므로 유료 요금제나 기상청 자료로 바꿔야 합니다.
import "../public/geo.js";
import "../public/courts.js";
import { get } from "./collect.mjs";

export const DAYS = 8, H0 = 6, HOURS = 18; // 오전 6시부터 밤 11시까지
const VARS = { t: "temperature_2m", r: "precipitation_probability", p: "precipitation", w: "wind_speed_10m", c: "weather_code" };
const cell = ([a, b]) => a.toFixed(1) + "," + b.toFixed(1);
// 서울·경기의 코트 자리에, 나머지 지역은 시군구 중심을 30km쯤 띄엄띄엄 더한다(앱은 0.3도 안의 가장 가까운 칸을 쓴다)
const near = [...Object.values(GEO), ...Object.values(AREAS)].map(cell);
await import("../public/courts-kr.js");
export const points = () => { const on = [...new Set(near)], far = (k, d) => { const [a, b] = k.split(",").map(Number); return on.every(o => { const [c, e] = o.split(",").map(Number); return Math.hypot(a - c, (b - e) * .8) > d; }); }; for (const [from, d] of [[AREAS, .22], [GEO, .28]]) for (const k of [...new Set(Object.values(from).map(cell))].sort()) if (far(k, d)) on.push(k); return on.sort(); };
const kst = (now, add = 0) => new Date(+now + 9 * 36e5 + add * 864e5).toISOString().slice(0, 10);

// 응답을 앱이 읽는 모양으로 줄인다: 칸마다 날짜 × 시간 순서의 숫자 배열
export function pack(list, keys, now) {
  const from = kst(now), pts = {};
  if (list.length !== keys.length) throw new Error("날씨 자료의 지점 수가 다릅니다");
  list.forEach((x, i) => {
    const at = new Map(x.hourly.time.map((t, k) => [t, k])), o = pts[keys[i]] = {};
    for (const [k, name] of Object.entries(VARS)) o[k] = Array.from({ length: DAYS * HOURS }, (_, n) => { const v = x.hourly[name]?.[at.get(`${kst(now, Math.floor(n / HOURS))}T${String(H0 + n % HOURS).padStart(2, "0")}:00`)]; return v == null ? null : k === "p" ? Math.round(v * 10) / 10 : Math.round(v); });
  });
  if (!Object.values(pts).some(o => o.t.some(v => v != null))) throw new Error("날씨 자료가 비었습니다");
  return { at: now.toISOString(), from, days: DAYS, pts };
}
export async function weather(now = new Date(), read = get) {
  const keys = points(), q = new URLSearchParams({ latitude: keys.map(k => k.split(",")[0]).join(), longitude: keys.map(k => k.split(",")[1]).join(), hourly: Object.values(VARS).join(), wind_speed_unit: "ms", timezone: "Asia/Seoul", start_date: kst(now), end_date: kst(now, DAYS - 1) });
  const j = JSON.parse(await read("https://api.open-meteo.com/v1/forecast?" + q, 2));
  return pack(Array.isArray(j) ? j : [j], keys, now);
}
