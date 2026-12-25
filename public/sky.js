// 날씨 판단: 실외에서 칠 만한지. 기준값은 앱이 정한 참고용이며 여기서만 바꿉니다.
{
const H0 = 6, HOURS = 18;
const RANK = { bad: 0, ok: 1, good: 2 };
// 짧은 말은 빈자리 옆에, 긴 말은 첫 화면 제목에
const SAY = { "추위": "춥지만 칠 만해요", "더위": "덥지만 칠 만해요", "바람": "바람이 조금 있어요", "비 조금": "비가 올 수도 있어요", "젖은 코트": "코트가 젖었을 수 있어요" };
const isSnow = c => (c >= 71 && c <= 77) || c === 85 || c === 86, isWet = c => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
function near(wx, p) {
  let best = null, bd = .3;
  for (const k in wx?.pts || {}) { const [a, b] = k.split(",").map(Number), d = Math.hypot(a - p.lat, (b - p.lon) * .8); if (d < bd) { bd = d; best = wx.pts[k]; } }
  return best;
}
const gap = (a, b) => { const n = s => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }; return (n(b) - n(a)) / 864e5; };
// 12시간이 지난 예보는 쓰지 않는다
const fresh = (wx, now = Date.now()) => !!wx?.at && now - new Date(wx.at) < 12 * 36e5;
function hour(wx, p, d, h) {
  const s = p && near(wx, p), day = s ? gap(wx.from, d) : -1; if (day < 0 || day >= wx.days || h < H0 || h >= H0 + HOURS) return null;
  const i = day * HOURS + h - H0; if (s.t[i] == null) return null;
  return judge({ h, t: s.t[i], r: s.r[i] ?? 0, p: s.p[i] ?? 0, w: s.w[i] ?? 0, c: s.c[i] ?? 0, wet: [1, 2, 3].some(k => h - k >= H0 && (s.p[i - k] ?? 0) >= .3) });
}
function judge(o) {
  const snow = isSnow(o.c), rain = !snow && ((isWet(o.c) && o.p >= .1) || o.p >= .3 || o.r >= 70);
  const [lv, why] = snow ? ["bad", "눈"] : rain ? ["bad", "비"] : o.w >= 9 ? ["bad", "강풍"] : o.t <= -6 ? ["bad", "한파"] : o.t >= 34 ? ["bad", "폭염"]
    : o.wet ? ["ok", "젖은 코트"] : o.r >= 40 ? ["ok", "비 조금"] : o.w >= 6 ? ["ok", "바람"] : o.t <= 4 ? ["ok", "추위"] : o.t >= 30 ? ["ok", "더위"] : ["good", ""];
  return { ...o, lv, why, score: score(o, lv), icon: snow ? "snow" : rain ? "rain" : o.w >= 9 ? "wind" : o.c >= 3 ? "cloud" : o.h >= 18 || o.h < 7 ? "moon" : o.c === 2 ? "part" : "sun" };
}
// 테니스 지수(0~100): 기온 12~24도, 바람 2m/s 이하, 비 0%를 100점으로 두고 깎는다. 판단(lv)과 어긋나지 않게 칸을 나눈다: 좋음 70~, 보통 40~69, 나쁨 ~39
const BAND = { good: [70, 100], ok: [40, 69], bad: [0, 39] };
function score(o, lv) {
  const cut = Math.max(0, 12 - o.t) * 2.6 + Math.max(0, o.t - 24) * 4.5 + Math.max(0, o.w - 2) * 5 + o.r * .35 + (o.wet ? 20 : 0) + (lv === "bad" ? 35 : 0);
  return Math.round(Math.min(BAND[lv][1], Math.max(BAND[lv][0], 100 - cut)));
}
// 해 지는 시각(한국 시각). 1~2분 차이가 날 수 있는 간단한 계산
function sunset(d, p) {
  const [y, m, k] = d.split("-").map(Number), r = Math.PI / 180, n = (Date.UTC(y, m - 1, k) - Date.UTC(y, 0, 0)) / 864e5, b = 2 * Math.PI * (n - 81) / 364, eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b), dec = 23.45 * r * Math.sin(2 * Math.PI * (284 + n) / 365);
  const w = Math.acos((Math.sin(-.833 * r) - Math.sin(p.lat * r) * Math.sin(dec)) / (Math.cos(p.lat * r) * Math.cos(dec))) / r, t = Math.round(720 + 4 * (135 - p.lon) - eq + 4 * w);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
// 한 자리의 시간 전체를 보고 가장 나쁜 때를 대표로 삼는다
function span(wx, p, d, a, b) {
  const hs = []; for (let h = a; h < Math.max(b, a + 1); h++) { const o = hour(wx, p, d, h); if (o) hs.push(o); }
  return hs.length ? hs.reduce((x, y) => RANK[y.lv] < RANK[x.lv] ? y : x) : null;
}
// 하루 가운데 칠 만한 가장 긴 시간(2시간 이상). from은 오늘 이미 지난 시간을 빼는 데 쓴다
function day(wx, p, d, from = H0) {
  const hs = []; for (let h = Math.max(H0, from); h < 22; h++) { const o = hour(wx, p, d, h); if (o) hs.push(o); }
  if (!hs.length) return null;
  const run = min => { let best = [], cur = []; for (const o of hs) { if (RANK[o.lv] >= min) { cur.push(o); if (cur.length > best.length) best = cur; } else cur = []; } return best.length >= Math.min(2, hs.length) ? best : null; };
  const good = run(2), best = good || run(1), src = best || hs, cnt = {};
  for (const o of src) if (o.why) cnt[o.why] = (cnt[o.why] || 0) + 1;
  const mid = src[Math.floor(src.length / 2)];
  return { hs, score: Math.round(src.reduce((a, o) => a + o.score, 0) / src.length), lv: good ? "good" : best ? "ok" : "bad", a: best?.[0].h, b: best && best.at(-1).h + 1, all: best?.length === hs.length, why: Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0] || "", lo: Math.min(...hs.map(o => o.t)), hi: Math.max(...hs.map(o => o.t)), r: Math.max(...hs.map(o => o.r)), w: Math.max(...hs.map(o => o.w)), icon: mid.icon, sign: signOf(hs) };
}
// 날짜 칸에 쓰는 하루 기호: 비나 눈이 2시간 이상이면 그것, 강풍이 4시간 이상이면 바람, 아니면 하늘 상태
function signOf(hs) {
  const n = k => hs.filter(o => o.icon === k).length, wet = Math.min(2, hs.length); if (n("snow") >= wet) return "snow"; if (n("rain") >= wet) return "rain"; if (n("wind") >= Math.min(4, hs.length)) return "wind";
  const c = hs.map(o => Math.min(o.c, 3)).sort((a, b) => a - b)[Math.floor(hs.length / 2)]; return c >= 3 ? "cloud" : c === 2 ? "part" : "sun";
}
const title = (x, word) => x.lv === "bad" ? `${word}, 실내가 좋아요` : `${word} ${x.all ? "종일" : `${x.a}~${x.b}시`}, ${x.lv === "good" ? "치기 좋아요" : SAY[x.why] || "칠 만해요"}`;
globalThis.SKY = { sunset, fresh, hour, judge, span, day, title };
}
