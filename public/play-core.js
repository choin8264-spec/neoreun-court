// 같이 치기: 후보 자리의 모양과 그 자리가 아직 비어 있는지 판단. 화면(play.js)과 시험이 함께 쓴다.
{
const MAX = 4, ONE = /^([a-z0-9-]{1,40})\|(20\d\d-\d\d-\d\d)\|(\d\d:\d\d)\|(\d\d:\d\d)?$/;
const key = s => [s.c, s.d, s.t].join("|");
const pack = list => list.map(s => key(s) + "|" + (s.e || "")).join(",");
// 저장된 글은 누구나 쓸 수 있으므로 모양이 맞지 않으면 버린다. 코트 이름과 주소는 저장하지 않고 앱의 목록에서만 찾는다
function unpack(text) {
  const out = []; for (const p of String(text || "").split(",").slice(0, MAX)) { const m = p.match(ONE); if (!m) return []; out.push({ c: m[1], d: m[2], t: m[3], e: m[4] || "" }); } return out;
}
const at = (d, t) => new Date(`${d}T${t}:00+09:00`);
// 후보 가운데 가장 늦은 날의 다음 날이 끝나면 약속이 지워진다
const endOf = list => new Date(+at(list.map(s => s.d).sort().at(-1), "00:00") + 2 * 864e5);
const OLD = 3 * 36e5;
// 자리 하나의 지금 상태: past 지남, open 빈자리 있음, full 찼음, unknown 확인하지 못함. n은 빈 면 수, u는 예약 페이지
function seat(live, s, now = new Date()) {
  if (at(s.d, s.t) <= now) return { s: "past" };
  const L = Object.values(live || {}).find(L => L.covers?.includes(s.c));
  if (!L || !L.ok || !(now - new Date(L.at) < OLD) || s.d > (L.until || "")) return { s: "unknown" };
  const xs = L.items.filter(x => x.c === s.c && x.d === s.d && x.t === s.t && x.s === "open" && x.free);
  return xs.length ? { s: "open", n: xs.length, u: /^https:\/\//.test(xs[0].u || "") ? xs[0].u : "", e: xs[0].e || "", at: L.at } : { s: "full", at: L.at };
}
// 고를 수 있는 빈자리: 날짜와 코트마다 시각 하나씩으로 묶는다
function vacancies(live, now = new Date()) {
  const m = new Map();
  for (const L of Object.values(live || {})) if (L.ok && now - new Date(L.at) < OLD) for (const x of L.items || []) if (x.free && x.s === "open" && x.d && x.t && ONE.test(pack([x])) && at(x.d, x.t) > now) { const k = key(x); if (!m.has(k)) m.set(k, { c: x.c, d: x.d, t: x.t, e: x.e || "" }); }
  return [...m.values()].sort((a, b) => key({ ...a, c: "" }).localeCompare(key({ ...b, c: "" })));
}
// 되는 사람이 가장 많은 후보 (찼거나 지난 자리는 뺀다). 두 명은 되어야 고른다
function best(people, seats) {
  const n = seats.map((s, i) => ["past", "full"].includes(s.s) ? 0 : people.filter(p => p.yes[i] === "1").length), top = Math.max(0, ...n); return top > 1 ? n.map((x, i) => x === top ? i : -1).filter(i => i >= 0) : [];
}
globalThis.PLAY = { MAX, key, pack, unpack, at, endOf, seat, vacancies, best };
}
