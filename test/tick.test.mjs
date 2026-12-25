import test from "node:test"; import assert from "node:assert/strict"; import { merge, messages, push, quiet } from "../src/tick.mjs";
const { topicOf } = WHEN, whole = list => messages(list).filter(m => !/-(am|pm|eve|day)$/.test(m.topic));
const now = new Date("2026-12-24T06:00:00Z"), at = h => new Date(now - h * 36e5).toISOString();
const x = (d, t, more = {}) => ({ c: "gocheok", n: "고척근린공원 테니스장 A코트", s: "open", free: 1, d, t, e: "12:00", u: "https://e.com/" + d, ...more }), S = (h, ok, ...items) => ({ ok, at: at(h), until: "2026-12-31", items });
test("한 번 읽지 못해도 그 사이 난 자리를 잡는다", () => {
  const a = merge({ g: S(0.3, true) }, { g: { ok: false, err: "끊김", items: [] } }, now); assert.equal(a.live.g.ok, false); assert.equal(a.news.length, 0);
  assert.equal(merge(a.live, { g: S(0, true, x("2026-12-26", "10:00")) }, now).news.length, 1);
});
test("오래된 자료나 첫 실행과는 비교하지 않는다", () => { assert.equal(merge({ g: S(5, true) }, { g: S(0, true, x("2026-12-26", "10:00")) }, now).news.length, 0); assert.equal(merge({}, { g: S(0, true, x("2026-12-26", "10:00")) }, now).news.length, 0); });
test("코트마다 알림 하나로 묶는다", () => {
  const m = whole([x("2026-12-27", "10:00"), x("2026-12-26", "10:00"), x("2026-12-26", "10:00", { n: "고척근린공원 테니스장 B코트" }), { c: "sindorim", n: "12월 평일 B코트", place: "신도림테니스장", s: "open", u: "https://e.com/s" }]);
  assert.deepEqual(m, [{ topic: "neoreun-court-gocheok", title: "고척근린공원 테니스장 자리 났어요", message: "12/26(토) 10:00~12:00\n12/27(일) 10:00~12:00", click: "https://e.com/2026-12-26" }, { topic: "neoreun-court-sindorim", title: "신도림테니스장 접수 열렸어요", message: "12월 평일 B코트", click: "https://e.com/s" }]);
});
test("보낼 때 실패해도 멈추지 않는다", async () => { let n = 0; assert.equal(await push([{ title: "a" }, { title: "b" }], "", async () => { if (!n++) throw new Error("x"); return { ok: true }; }), 1); assert.equal(n, 2); });
test("밤 11시부터 아침 7시까지는 보내지 않는다", () => assert.deepEqual(["T13:59Z", "T14:00Z", "T21:59Z", "T22:00Z"].map(t => quiet(new Date("2026-12-24" + t))), [false, true, true, false]));

test("코트마다 다른 주제로, 이름을 쓸 수 없는 코트는 건너뛴다", async () => {
  assert.equal(topicOf("yk-장충테니스장"), ""); assert.deepEqual(messages([x("2026-12-26", "10:00", { c: "yk-장충테니스장" })]), []);
  const sent = []; await push(whole([x("2026-12-26", "10:00"), x("2026-12-26", "10:00", { c: "bc-205" })]), "", async (u, o) => { sent.push(JSON.parse(o.body).topic); return { ok: true }; }); assert.deepEqual(sent, ["neoreun-court-gocheok", "neoreun-court-bc-205"]);
});
test("요일과 시간대 주제로도 보낸다", () => {
  const m = messages([x("2026-12-26", "10:00"), x("2026-12-28", "19:00")]).map(m => m.topic.replace("neoreun-court-gocheok", ""));
  assert.deepEqual(m, ["", "-we-am", "-wd-eve", "-sat-am", "-mon-eve"]);
  assert.deepEqual(messages([x("2026-12-26", "", { c: "gm-city" })]).map(m => m.topic.replace("neoreun-court-gm-city", "")), ["", "-we-day", "-sat-day"]);
});
