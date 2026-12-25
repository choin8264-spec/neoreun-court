import test from "node:test"; import assert from "node:assert/strict"; import "../public/when.js";
const { dayFits, hours, onDate, openFor } = WHEN, fit = (n, d) => dayFits(n, d).ok, lab = (n, d) => hours({ n }, d)?.label ?? null;
test("요일", () => {
  assert.equal(fit("평일 주간", "2026-12-24"), true); assert.equal(fit("평일 주간", "2026-12-25"), false); assert.equal(fit("평일", "2026-12-26"), false);
  assert.equal(fit("주말,공휴일", "2026-12-25"), true); assert.equal(fit("주말", "2026-12-27"), true); assert.equal(fit("주말", "2026-12-28"), false);
  assert.equal(fit("(일)독산테니스장", "2026-12-26"), false); assert.equal(fit("(일)독산테니스장", "2026-12-27"), true);
  assert.equal(fit("평일 야간 및 일요일", "2026-12-26"), false); assert.equal(fit("평일 야간 및 일요일", "2026-12-27"), true);
  assert.deepEqual(dayFits("예약 12월15일(화) 13시", "2026-12-24"), { ok: true, known: false });
});
test("시간대", () => {
  assert.equal(lab("신도림 12월 평일 B코트 야간 접수(19시~21시 )"), "19~21시"); assert.equal(lab("낮 8시~18시"), "08~18시"); assert.equal(lab("(주중야간) 19:00~21:00"), "19~21시");
  assert.equal(lab("평일 주간 B코트 12월16일~31일"), "주간"); assert.equal(lab("12/16~12/31 장충 9번코트(평일야간)"), "야간"); assert.equal(lab("평일 새벽,주간"), "새벽·주간"); assert.equal(lab("3번 코트 평일"), null);
  assert.equal(lab("평일 야간 및 주말", "2026-12-26"), null); assert.equal(lab("평일 야간 및 주말", "2026-12-24"), "야간");
  assert.equal(lab("1면 조명쪽 (주민 전용)"), null); assert.equal(lab("1면 조명쪽 (주민 전용 시설) 조명"), "야간");
});
test("이용기간 밖은 제외", () => { const x = { n: "평일", from: "2026-12-01", to: "2026-12-31" }; assert.equal(onDate(x, "2026-12-31"), true); assert.equal(onDate(x, "2027-01-04"), false); });
test("오픈 규칙", () => {
  const now = new Date(2026, 11, 22, 12), roll = [{ type: "rolling", days: 7, time: "09:30", label: "일반" }], mon = [{ type: "monthly", day: 2, time: "21:00", label: "" }];
  assert.equal(openFor(roll, "2026-12-29", now).open, true); assert.equal(openFor(roll, "2026-12-30", now).open, false);
  assert.equal(openFor(mon, "2027-01-10", now).open, true); assert.equal(openFor(mon, "2027-02-10", now).open, false);
});
