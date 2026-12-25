import test from "node:test"; import assert from "node:assert/strict"; import "../public/play-core.js";
const { pack, unpack, seat, vacancies, best, endOf } = PLAY, now = new Date("2026-12-25T10:00:00Z"), u = "https://e.com/1";
const x = (d, t, e = "", more = {}) => ({ c: "bc-112", n: "원미", s: "open", free: 1, d, t, e, u, ...more });
const live = (items, more = {}) => ({ bucheon: { ok: true, at: "2026-12-25T09:55:00Z", until: "2027-01-31", covers: ["bc-112"], items, ...more } }), S = { c: "bc-112", d: "2026-12-26", t: "12:00", e: "14:00" };

test("후보 자리를 글로 바꾸고 되돌린다. 모양이 이상하면 모두 버린다", () => {
  const two = [S, { c: "gocheok", d: "2026-12-27", t: "10:00", e: "" }]; assert.deepEqual(unpack(pack(two)), two);
  for (const bad of ["", null, "bc-112|2026-12-26|12:00", pack([S]) + ",<img>|2026-12-26|12:00|", "bc 1|2026-12-26|12:00|"]) assert.deepEqual(unpack(bad), []);
});
test("자리 상태: 있음, 참, 지남, 확인 못 함", () => {
  assert.deepEqual([seat(live([x(S.d, S.t, S.e), x(S.d, S.t, S.e)]), S, now)].map(o => [o.s, o.n, o.u]), [["open", 2, u]]);
  assert.equal(seat(live([x(S.d, "14:00")]), S, now).s, "full"); assert.equal(seat(live([x(S.d, S.t, "", { free: 0 })]), S, now).s, "full");
  assert.equal(seat(live([x(S.d, S.t)]), S, new Date("2026-12-26T03:00:00Z")).s, "past");
  // 읽지 못했거나 오래됐거나 자료가 닿지 않는 날은 찼다고 말하지 않는다
  for (const l of [{}, null, live([], { ok: false }), live([], { at: "2026-12-25T06:00:00Z" }), live([], { until: "2026-12-25" })]) assert.equal(seat(l, S, now).s, "unknown");
});
test("고를 빈자리: 같은 시각은 하나로, 지난 것과 시각이 없는 것은 뺀다", () => {
  assert.deepEqual(vacancies(live([x("2026-12-27", "09:00"), x(S.d, S.t, S.e), x(S.d, S.t, S.e), x("2026-12-25", "18:00"), x("2026-12-26", ""), x("2026-12-26", "10:00", "", { free: 0 })]), now).map(s => s.d + s.t), ["2026-12-2612:00", "2026-12-2709:00"]);
});
test("가장 많이 되는 후보: 찬 자리는 빼고 두 명부터", () => {
  const p = ys => ys.map(yes => ({ yes })), o = [{ s: "open" }, { s: "full" }, { s: "unknown" }];
  assert.deepEqual(best(p(["111", "110", "011"]), o), [0, 2]); assert.deepEqual(best(p(["111"]), o), []);
});
test("약속은 마지막 후보의 다음 날이 끝날 때까지", () => assert.equal(endOf([S, { ...S, d: "2026-12-27" }]).toISOString(), "2026-12-28T15:00:00.000Z"));
