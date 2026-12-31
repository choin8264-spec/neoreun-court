import test from "node:test"; import assert from "node:assert/strict"; import "../public/when.js"; import "../public/seats.js"; import "../public/pick.js";
const now = new Date(2026, 11, 28, 9, 0), good = { lv: "good", score: 90 }, bad = { lv: "bad", score: 5 }, me = { cells: ["wd-pm"], from: "own" };
const s = (c, o = {}) => ({ c, d: "2026-12-28", t: "14:00", km: 5, fav: false, buddy: null, played: 0, out: true, wx: good, ...o }), day = (xs, m = me) => PICK.day(xs, m, now), kinds = x => x.why.map(w => w.k);
test("평일·주말과 시간대 칸: 공휴일은 주말", () => {
  assert.equal(PICK.cellOf("2026-12-28", "06:00"), "wd-am"); assert.equal(PICK.cellOf("2026-12-26", "12:00"), "we-pm"); assert.equal(PICK.cellOf("2026-12-25", "18:00"), "we-eve");
});
test("치는 때: 고른 것이 먼저, 없으면 기록 3번부터", () => {
  const p = (d, t) => ({ d, t }), log = [p("2026-12-19", "08:00"), p("2026-12-12", "10:00"), p("2026-12-16", "19:00")];
  assert.deepEqual(PICK.taste(["wd-eve", "이상한 값"], log), { cells: ["wd-eve"], from: "own" }); assert.deepEqual(PICK.taste([], log), { cells: ["we-am"], from: "log" }); assert.deepEqual(PICK.taste([], log.slice(1)), { cells: [], from: "" });
});
test("딱이다: 시간, 날씨, 거리가 모두 맞을 때만", () => {
  const lv = (o, m) => day([s("a", o)], m).lv;
  assert.equal(lv(), "fit"); assert.equal(lv({ t: "18:00" }), "ok"); assert.equal(lv({ km: 15 }), "ok"); assert.equal(lv({ km: 15, fav: true }), "fit"); assert.equal(lv({ wx: null }), "ok"); assert.equal(lv({}, { cells: [], from: "" }), "ok"); assert.equal(lv({ out: false, wx: null }), "fit");
  assert.deepEqual(day([s("a", { wx: bad }), s("b", { wx: bad })]), { list: [], bad: 2, lv: "bad" }); assert.equal(day([]).lv, "none");
});
test("차례: 맞는 시간이 먼저, 그다음 즐겨찾기와 거리. 코트는 한 번씩", () => {
  const r = day([s("near", { km: 1, t: "19:00" }), s("mid", { km: 6 }), s("mid", { km: 6, t: "16:00" }), s("mid", { km: 6 }), s("star", { km: 9, fav: true })]);
  assert.deepEqual(r.list.map(x => x.c), ["star", "mid", "near"]); assert.deepEqual(r.list[1].more.map(x => x.t), ["16:00"]);
});
test("이유는 사실인 것만", () => {
  assert.deepEqual(kinds(day([s("a")]).list[0]), ["time", "km", "wx"]); assert.deepEqual(kinds(day([s("a", { t: "19:00", buddy: { name: "신도림", km: 3 }, played: 2, wx: null })]).list[0]), ["buddy", "played", "km", "nowx"]); assert.deepEqual(kinds(day([s("a", { buddy: { name: "먼 곳", km: 8 } })]).list[0]), ["time", "km", "wx"]);
});
test("너무 멀거나 지금 나서도 늦는 자리는 뺀다", () => {
  assert.equal(day([s("a", { km: 40 })]).list.length, 0); assert.equal(day([s("a", { km: 40, fav: true })]).list.length, 1); assert.equal(day([s("a", { t: "09:30" })]).list.length, 0); assert.equal(day([s("a", { t: "10:00" })]).list.length, 1);
});
test("처음 보여 줄 날", () => {
  const x = (...lv) => PICK.first(lv.map((l, i) => ({ d: i, lv: typeof l === "number" ? "ok" : l, list: [{ score: l }] })));
  assert.equal(x("fit", "fit"), 0); assert.equal(x(50, "bad", "fit"), 2); assert.equal(x("none", "bad", 50), 2); assert.equal(x(50, 52), 0); assert.equal(x("none", 30, 50), 2); assert.equal(x("bad", "none"), 0);
});
