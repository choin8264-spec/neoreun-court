// "오늘 딱이다": 확인된 빈자리 가운데 이 사람에게 맞는 자리를 고르고 이유를 붙인다. 화면을 모르는 계산만 있어 시험하기 쉽다.
// 빈자리를 읽지 못하는 코트는 여기에 들어오지 않는다. 기준값은 앱이 정한 것이며 여기서만 바꾼다.
{
const { bandOf, isOff, parseDay } = WHEN;
const FAR = 25, NEAR = 10, BUDDY = 4;
const BANDS = ["am", "pm", "eve"], CELLS = ["wd", "we"].flatMap(a => BANDS.map(b => a + "-" + b));
// 자리 하나가 들어가는 칸: 평일/주말(공휴일 포함) × 아침/낮/저녁
const cellOf = (d, t) => (isOff(d) ? "we" : "wd") + "-" + bandOf(t);
// 언제 치는 사람인지: 직접 고른 칸이 먼저이고, 없으면 친 기록 3번 이상에서 자주 나온 칸을 쓴다
function taste(when, plays = []) {
  const own = (when || []).filter(k => CELLS.includes(k)); if (own.length) return { cells: own, from: "own" };
  const ps = plays.filter(b => b.t); if (ps.length < 3) return { cells: [], from: "" };
  const n = {}; for (const b of ps) { const k = cellOf(b.d, b.t); n[k] = (n[k] || 0) + 1; }
  const cells = CELLS.filter(k => n[k] >= 2 && n[k] / ps.length >= .25); return { cells, from: cells.length ? "log" : "" };
}
// 지금 나서도 닿을 수 있는 자리인가: 준비 30분에 1km마다 2분
const reach = (d, t, km, now) => { const p = parseDay(d); p.setHours(+t.slice(0, 2), +t.slice(3, 5)); return p - now >= (30 + 2 * Math.min(km, 60)) * 6e4; };
/* s: { c, d, t, km, rough, fav, buddy:{name,km}|null, played, wx:SKY.span 결과|null, out:실외 여부 }
   딱: 고른 시간이고, 날씨를 알고 나쁘지 않으며, 즐겨찾기이거나 가까운 자리 */
function judge(s, me) {
  const cell = cellOf(s.d, s.t), hit = me.cells.includes(cell), wet = s.out && s.wx?.lv === "bad", known = !s.out || !!s.wx;
  const why = [];
  if (hit) why.push({ k: "time", cell, from: me.from });
  if (s.fav) why.push({ k: "fav" }); else if (s.buddy && s.buddy.km <= BUDDY) why.push({ k: "buddy", ...s.buddy });
  if (s.played >= 2) why.push({ k: "played", n: s.played });
  if (s.km < 999) why.push({ k: "km", km: s.km, rough: s.rough });
  why.push(s.out ? s.wx ? { k: "wx", ...s.wx } : { k: "nowx" } : { k: "roof" });
  const score = (hit ? 30 : me.cells.length ? 0 : 12) + (s.out ? s.wx ? s.wx.score * .35 : 12 : 28) + 20 * Math.max(0, 1 - s.km / FAR) + (s.fav ? 18 : s.buddy && s.buddy.km <= BUDDY ? 7 : 0) + Math.min(8, 2 * (s.played || 0));
  return { ...s, cell, why, score, lv: wet ? "bad" : hit && known && (s.fav || s.km <= NEAR) ? "fit" : "ok" };
}
// 하루치 추천: 코트마다 가장 좋은 자리 하나와 같은 날 다른 시간. 날씨가 나빠 뺀 자리는 수만 알려 준다
function day(slots, me, now = new Date()) {
  const by = new Map(); let bad = 0;
  for (const s of slots) {
    if (!s.t || (s.km > FAR && !s.fav) || !reach(s.d, s.t, s.km, now)) continue;
    const j = judge(s, me); if (j.lv === "bad") { bad++; continue; }
    by.has(s.c) ? by.get(s.c).push(j) : by.set(s.c, [j]);
  }
  const rank = (a, b) => (b.lv === "fit") - (a.lv === "fit") || b.score - a.score || a.km - b.km || a.t.localeCompare(b.t);
  const list = [...by.values()].map(xs => { xs.sort(rank); const seen = new Set([xs[0].t]); return { ...xs[0], more: xs.filter(x => !seen.has(x.t) && seen.add(x.t)).sort((a, b) => a.t.localeCompare(b.t)) }; }).sort(rank);
  return { list, bad, lv: list[0]?.lv || (bad ? "bad" : "none") };
}
// 처음 보여 줄 날: 가장 가까운 딱인 날. 없으면 점수가 높은 날이고, 하루 멀어질 때마다 3점씩 뺀다
function first(days) {
  const fit = days.find(x => x.lv === "fit"); if (fit) return fit.d;
  const worth = (x, i) => x.list[0].score - 3 * i, ok = days.map((x, i) => [x, i]).filter(([x]) => x.lv === "ok").sort((a, b) => worth(...b) - worth(...a))[0]; return (ok ? ok[0] : days[0])?.d;
}
globalThis.PICK = { CELLS, FAR, cellOf, taste, reach, judge, day, first };
}
