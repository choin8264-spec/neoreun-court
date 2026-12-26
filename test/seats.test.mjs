import test from "node:test"; import assert from "node:assert/strict"; import "../public/when.js"; import "../public/seats.js";
const { table, habit, best, reach } = SEATS, now = new Date(2026, 11, 26, 15, 0);
const i = (d, t, e = "") => ({ d, x: { d, t, e } }), o = (d, t, more = {}) => ({ k: d + "|" + t, d, t, out: true, rate: null, ...more }), wx = (score, lv) => ({ rate: { score, lv } });

test("같은 날 같은 시각은 한 칸으로 묶고, 시각 줄은 이른 순서다", () => {
  const t = table([i("2026-12-28", "18:00", "20:00"), i("2026-12-27", "08:00", "10:00"), i("2026-12-28", "18:00", "20:00"), i("2026-12-27", "")]);
  assert.deepEqual(t.rows, ["", "08:00", "18:00"]); assert.equal(t.cells.get("2026-12-28|18:00").xs.length, 2); assert.equal(t.cells.get("2026-12-28|18:00").e, "20:00"); assert.equal(t.cells.size, 3);
});
test("고를 자리: 날씨가 나쁜 자리는 다른 자리가 있으면 고르지 않는다", () => {
  const bad = o("2026-12-27", "10:00", wx(20, "bad")), later = o("2027-01-05", "10:00"), good = o("2026-12-29", "14:00", wx(90, "good"));
  assert.equal(best([bad, later], { now }), later); assert.equal(best([bad, later, good], { now }), good); assert.equal(best([bad], { now }), bad); assert.equal(best([], { now }), null);
});
test("고를 자리: 내 시간이 먼저이고, 내 시간이라도 비가 오면 고르지 않는다", () => {
  const day = o("2026-12-28", "14:00", wx(70, "good")), eve = o("2026-12-29", "20:00", wx(60, "ok")), hit = x => x.t === "20:00";
  assert.equal(best([day, eve], { now }), day); assert.equal(best([day, eve], { now, hit }), eve); assert.equal(best([day, { ...eve, ...wx(10, "bad") }], { now, hit }), day);
});
test("고를 자리: 정한 시간이 없으면 새벽과 늦은 밤을 뒤로 미룬다", () => assert.equal(best([o("2027-01-03", "06:00"), o("2027-01-03", "10:00")], { now }).t, "10:00"));
test("지금 나서도 늦는 자리는 고르지 않는다", () => {
  assert.equal(reach(o("2026-12-26", "15:20"), 1, now), false); assert.equal(reach(o("2026-12-26", "16:00"), 5, now), true); assert.equal(reach(o("2026-12-26", "16:00"), 20, now), false); assert.equal(reach(o("2026-12-26", ""), 5, now), true);
});
test("자주 치는 시간은 기록 3번부터 안다", () => {
  const b = (d, t) => ({ d, t }); assert.deepEqual(habit([b("2026-12-26", "10:00"), b("2026-12-20", "09:00")]), []);
  assert.deepEqual(habit([b("2026-12-26", "10:00"), b("2026-12-20", "09:00"), b("2026-12-22", "20:00")]), ["we-am"]);
});
