import test from "node:test"; import assert from "node:assert/strict";
import { seoulRow, useFrom, freeTimes, parseBucheon, parseGmuc, toItem } from "../src/collect.mjs";
const row = o => ({ MINCLASSNM: "테니스장", SVCID: "S1", SVCNM: "신도림 12월 A &amp; B코트", PLACENM: "구로구>신도림테니스장", AREANM: "구로구", SVCSTATNM: "접수중", PAYATNM: "유료", SVCOPNBGNDT: "2026-11-20 00:00:00.0", SVCOPNENDDT: "2026-12-31 00:00:00.0", RCPTBGNDT: "2026-11-25 09:00:00.0", RCPTENDDT: "2026-12-31 17:00:00.0", ...o });
const NOW = "2026-12-23T01:00";
test("서울시 공식 자료 한 줄", () => {
  const x = seoulRow(row(), NOW); assert.deepEqual([x.c, x.n, x.place, x.area, x.from, x.to, x.s], ["sindorim", "신도림 12월 A & B코트", "신도림테니스장", "구로", "2026-12-01", "2026-12-31", "open"]); assert.match(x.u, /rsv_svc_id=S1$/);
  assert.equal(seoulRow(row({ SVCSTATNM: "예약마감" }), NOW), null); assert.equal(seoulRow(row({ MINCLASSNM: "풋살장" }), NOW), null); assert.equal(seoulRow(row({ RCPTENDDT: "2026-12-22 17:00:00.0" }), NOW), null);
  const y = seoulRow(row({ SVCSTATNM: "안내중", RCPTBGNDT: "2026-12-25 07:00:00.0" }), NOW); assert.deepEqual([y.s, y.at], ["soon", "2026-12-25T07:00"]);
});
test("이용 시작일은 제목으로 좁힌다", () => { const f = n => useFrom(n, "2026-12-10", "2026-12-31"); assert.equal(f("평일 12월16일~31일"), "2026-12-16"); assert.equal(f("12/16~12/31 장충"), "2026-12-16"); assert.equal(f("평일"), "2026-12-10"); assert.equal(useFrom("27년 동작", "2026-11-16", "2027-12-31"), "2027-01-01"); });
test("부천 달력은 예약가능 시간만", () => { const li = (t, s, c) => `<li class="tm liFncSubmit"><button type="submit" onclick="return fncSubmit('112','2026-12-24','${t}','n','0103');" id="x">${t}</a></li>\n<li class="${c}">${s} </li>`; assert.deepEqual(parseBucheon("예약현황" + li("12:00~14:00", "예약가능", "grn") + `<li class="tm">18:00~20:00</li><li class="red">예약완료</li>` + li("20:00~22:00", "예약완료", "red"), 112).map(x => [x.d, x.t, x.e]), [["2026-12-24", "12:00", "14:00"]]); });
test("강서·구로: 빈 시간만 남기고 예약자 이름은 버린다", () => assert.deepEqual(freeTimes([{ start_time: "09:00", end_time: "11:00", use_yn: "N", rent_amt: 8800 }, { start_time: "11:00", end_time: "14:00", use_yn: "Y", detail: "홍길동" }]), [{ t: "09:00", e: "11:00", p: 8800 }]));
test("자치구 이름: 중구는 줄이지 않는다", () => assert.equal(toItem({ id: "S", n: "a", place: "장충테니스장(중구)", fee: "", how: "" }, "open").area, "중구"));
test("모양이 바뀌면 빈 코트 0건이 아니라 오류로 알린다", () => { assert.throws(() => parseBucheon("<html>점검중</html>", 1)); assert.throws(() => parseGmuc("<html></html>")); });
test("광명 달력은 예약가능 날짜만", () => assert.deepEqual(parseGmuc(`<span>21 </span><br><font color="red">예약불가</font><td onClick="javascript:doReserv('20261222'); return false;"><span>22</span><br>예약가능</td>`).map(x => x.d), ["2026-12-22"]));

test("광명 접수 기간이 아니면 오류가 아니라 빈 목록", () => {
  assert.deepEqual(parseGmuc(`<font size="5px;">&nbsp;예약기간이 아닙니다.<br />`), []);
  assert.throws(() => parseGmuc("<!-- 예약기간이 아닙니다. --><html></html>"));
  assert.equal(parseGmuc(`<!-- 예약기간이 아닙니다. --><td onClick="javascript:doReserv('20261222'); return false;"><span>22</span><br>예약가능</td>`).length, 1);
});
