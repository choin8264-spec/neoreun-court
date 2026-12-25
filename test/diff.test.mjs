import test from "node:test"; import assert from "node:assert/strict"; import { opened, wanted, feedOf } from "../src/diff.mjs";
const now = new Date(2026, 11, 22), o = (u, x = {}) => ({ s: "open", u, n: "평일 야간(19시~21시) B코트", area: "구로", from: "2026-12-01", to: "2026-12-31", c: "yk-a", ...x }), L = (...items) => ({ ok: true, items });
test("마감됐다 다시 열린 것만", () => assert.deepEqual(opened(L(o("1"), o("2", { s: "soon" })), L(o("1"), o("2"), o("3"))).map(x => x.u), ["2", "3"]));
test("달력 끝에 밀려 생긴 날은 제외, 중간에 생긴 날은 포함", () => assert.deepEqual(opened(L(o("g", { d: "2026-12-29" })), L(o("g", { d: "2026-12-24" }), o("g", { d: "2026-12-30" }))).map(x => x.d), ["2026-12-24"]));
test("읽기 실패 뒤에는 전부 새로 열린 것으로 보지 않음", () => assert.equal(opened({ ok: false, items: [] }, L(o("1"))).length, 0));
test("즐겨찾기 또는 내 조건", () => {
  const c = { on: true, days: [1, 2, 3, 4, 5], times: ["eve"], areas: ["구로"] };
  assert.equal(wanted([o("1")], { fav: [], cond: c }, now).length, 1); assert.equal(wanted([o("1")], { cond: { ...c, days: [0, 6] } }, now).length, 0);
  assert.equal(wanted([o("1")], { cond: { ...c, areas: ["금천"] } }, now).length, 0); assert.equal(wanted([o("1")], { cond: { ...c, on: false }, fav: ["yk-a"] }, now).length, 1);
});
test("소식은 7일치만, 중복 없이", () => { const f = feedOf({ items: [{ u: "1", at: "2026-12-20T00:00:00Z" }, { u: "9", at: "2026-12-01T00:00:00Z" }] }, [o("1")], "2026-12-22T00:00:00.000Z"); assert.deepEqual(f.items.map(x => [x.u, x.at]), [["1", "2026-12-22T00:00:00.000Z"]]); });
test("코트 번호", () => assert.deepEqual(["12월 평일 B코트", "3번 코트 평일", "테니스장 2면 (조명)", "2027년 중랑물재생센터 테니스장 A", "서남센터 테니스장7번 코트", "코트이용(주말)", "테니스장1(평일)"].map(WHEN.courtNo), ["B", "3번", "2번", "A", "7번", "", "1번"]));
test("다 찬 코트에 난 첫 취소 자리", () => { const p = { ok: true, items: [], until: "2026-12-31" }; assert.deepEqual(opened(p, L(o("g", { d: "2026-12-26" }), o("g", { d: "2027-01-01" }))).map(x => x.d), ["2026-12-26"]); });
