// 코트 화면의 계산: 빈자리를 날짜 × 시각 표로 모으고, 이 코트에서 고른다면 어느 자리인지 정한다. 화면을 모르는 계산만 있어 시험하기 쉽다.
{
const { bandOf, isOff, parseDay } = WHEN;
// 항목 { x, d, … }을 "날짜|시각" 칸으로 묶는다. 시각이 없는 자리(빈 날짜만 아는 곳)는 "" 줄에 들어간다
function table(items) {
  const cells = new Map(); for (const i of items) { const k = i.d + "|" + (i.x.t || ""); cells.has(k) ? cells.get(k).xs.push(i) : cells.set(k, { k, d: i.d, t: i.x.t || "", e: i.x.e || "", xs: [i] }); }
  return { cells, rows: [...new Set([...cells.values()].map(o => o.t))].sort() };
}
// 지금 나서면 닿는 자리인가: 준비 30분에 1km마다 2분
const reach = (o, km, now) => { if (!o.t) return true; const p = parseDay(o.d); p.setHours(+o.t.slice(0, 2), +o.t.slice(3, 5)); return p - now >= (30 + 2 * Math.min(km, 60)) * 6e4; };
const spotOf = (d, t) => (isOff(d) ? "we" : "wd") + "-" + bandOf(t);
// 친 기록이 3번 이상이면 자주 치는 때(평일/주말 × 아침/낮/저녁)를 안다
function habit(plays) {
  const ps = plays.filter(b => b.t), n = {}; if (ps.length < 3) return []; for (const b of ps) { const k = spotOf(b.d, b.t); n[k] = (n[k] || 0) + 1; }
  return Object.keys(n).filter(k => n[k] >= 2 && n[k] / ps.length >= .25);
}
// o.out 실외 여부, o.rate 날씨 판단 { score, lv }(예보 전이면 null). 내 시간과 날씨를 가장 크게 보고, 하루 멀어질 때마다 1점씩 뺀다.
// 아침 8시 전은, 그리고 내 시간이 아니면 밤 8시 이후도 조금 뒤로 미룬다
const worth = (o, hit, now) => (hit(o) ? 30 : o.t >= "20:00" ? -6 : 0) - (o.t && o.t < "08:00" ? 6 : 0) + (o.out ? o.rate ? o.rate.score * .4 - (o.rate.lv === "bad" ? 60 : 0) : 12 : 30) - (parseDay(o.d) - now) / 864e5;
function best(cells, { hit = () => false, km = 0, now = new Date() } = {}) {
  const ok = cells.filter(o => reach(o, km, now)).map(o => ({ o, v: worth(o, hit, now) })).sort((a, b) => b.v - a.v || a.o.k.localeCompare(b.o.k)); return ok[0]?.o || null;
}
globalThis.SEATS = { table, reach, spotOf, habit, best };
}
