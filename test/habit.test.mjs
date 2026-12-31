import test from "node:test"; import assert from "node:assert/strict"; import { readFile } from "node:fs/promises"; import "../public/when.js"; import "../public/sky.js";
import { wanted } from "../src/diff.mjs"; import { pack, points, weather, DAYS, HOURS } from "../src/weather.mjs";
const { ruleKeys, ruleMatch, slotKeys, topicOf, streak, lastWeeks, weekOf } = WHEN, R = (days, times = []) => ({ days, times }), at = (d, t) => ({ d, t, e: "" });

test("맞춤 알림: 고른 요일과 시간을 가장 적은 묶음으로", () => {
  assert.deepEqual(ruleKeys(R([6], ["am"])), ["sat-am"]); assert.deepEqual(ruleKeys(R([1, 2, 3, 4, 5], ["eve"])), ["wd-eve"]); assert.deepEqual(ruleKeys(R([0, 6], ["am", "pm"])), ["we-am", "we-pm"]);
  assert.deepEqual(ruleKeys(R([])), ["all"]); assert.deepEqual(ruleKeys(R([], ["eve"])), ["wd-eve", "we-eve"]); assert.deepEqual(ruleKeys(R([1, 2, 3, 4, 5, 6], ["eve"])), ["wd-eve", "sat-eve"]);
  assert.deepEqual(ruleKeys(R([6]), false), ["sat-day"]); assert.deepEqual(ruleKeys(R([6])), ["sat-am", "sat-pm", "sat-eve"]);
});
test("맞춤 알림: 맞는 자리만", () => {
  assert.equal(ruleMatch(at("2026-12-26", "10:00"), R([6], ["am"])), true); assert.equal(ruleMatch(at("2026-12-26", "18:00"), R([6], ["am"])), false); assert.equal(ruleMatch(at("2026-12-27", "10:00"), R([6], ["am"])), false);
  // 공휴일인 금요일: 금요일을 고른 사람과 주말을 고른 사람에게는 맞고, 평일을 고른 사람에게는 맞지 않는다
  const xmas = at("2026-12-25", "19:00"); assert.deepEqual([R([5]), R([0, 6]), R([1, 2, 3, 4, 5])].map(r => ruleMatch(xmas, r)), [true, true, false]);
  assert.equal(ruleMatch(at("2026-12-26", ""), R([6], ["am"])), true);
});
test("규칙에 맞는 자리는 구독한 주제 가운데 딱 하나로 온다", () => {
  for (const days of [[], [6], [1, 2, 3, 4, 5], [0, 6], [1, 3], [5, 6, 0]]) for (const times of [[], ["am"], ["pm", "eve"]]) for (const d of ["2026-12-28", "2026-12-26", "2026-12-27", "2026-12-30"]) for (const t of ["06:00", "12:00", "20:00"]) {
    const keys = ruleKeys(R(days, times)), n = slotKeys(at(d, t)).filter(k => keys.includes(k)).length; assert.equal(n, ruleMatch(at(d, t), R(days, times)) ? 1 : 0, JSON.stringify([days, times, d, t]));
  }
});
test("주제 이름은 64자를 넘지 않는다", () => { assert.equal(topicOf("gocheok", "sat-am"), "neoreun-court-gocheok-sat-am"); assert.ok(topicOf("a".repeat(40), "sun-eve").length <= 64); assert.equal(topicOf("yk-장충테니스장"), ""); });
test("대화방 알림: 규칙이 있으면 즐겨찾기보다 규칙을 따른다", () => {
  const xs = [{ c: "gocheok", ...at("2026-12-26", "10:00") }, { c: "gocheok", ...at("2026-12-28", "10:00") }, { c: "bc-205", ...at("2026-12-28", "10:00") }];
  assert.equal(wanted(xs, { fav: ["gocheok", "bc-205"], alerts: { gocheok: R([6]) } }).length, 2); assert.equal(wanted(xs, { fav: ["gocheok"] }).length, 2);
});
test("연속 주: 이번 주에 아직 안 쳤어도 끊기지 않는다", () => {
  const now = new Date(2026, 11, 25); assert.equal(weekOf("2026-12-27"), "2026-12-21"); assert.equal(weekOf("2027-01-01"), "2026-12-28"); assert.equal(lastWeeks(12, now).at(-1), "2026-12-21");
  assert.deepEqual(streak(["2026-12-20", "2026-12-08"], now), { n: 2, thisWeek: false }); assert.deepEqual(streak(["2026-12-21", "2026-12-24", "2026-12-14", "2026-11-30"], now), { n: 2, thisWeek: true });
  assert.deepEqual(streak(["2026-12-08"], now), { n: 0, thisWeek: false }); assert.deepEqual(streak([], now), { n: 0, thisWeek: false });
});

const now = new Date("2026-12-25T03:00:00Z"), body = (over = {}) => { const time = [], h = { temperature_2m: [], precipitation_probability: [], precipitation: [], wind_speed_10m: [], weather_code: [] }; for (let d = 0; d < DAYS; d++) for (let k = 0; k < 24; k++) { time.push(`${new Date(Date.UTC(2026, 11, 25 + d)).toISOString().slice(0, 10)}T${String(k).padStart(2, "0")}:00`); const o = { t: 12, r: 0, p: 0, w: 2, c: 0, ...over[`${d}-${k}`] }; h.temperature_2m.push(o.t); h.precipitation_probability.push(o.r); h.precipitation.push(o.p); h.wind_speed_10m.push(o.w); h.weather_code.push(o.c); } return { hourly: { time, ...h } }; };
const P = { lat: 37.5, lon: 126.9 }, W = over => pack([body(over)], ["37.5,126.9"], now);
test("날씨: 비, 젖은 코트, 바람, 추위를 가린다", () => {
  const w = W({ "0-10": { r: 90, p: 2, c: 61 }, "0-15": { w: 10 }, "1-9": { t: -8 }, "1-12": { t: 2 }, "2-9": { p: 1, c: 73 } }), y = (d, h) => { const o = SKY.hour(w, P, d, h); return [o.lv, o.why]; };
  assert.deepEqual(y("2026-12-25", 10), ["bad", "비"]); assert.deepEqual(y("2026-12-25", 11), ["ok", "젖은 코트"]); assert.deepEqual(y("2026-12-25", 14), ["good", ""]); assert.deepEqual(y("2026-12-25", 15), ["bad", "강풍"]);
  assert.deepEqual(y("2026-12-26", 9), ["bad", "한파"]); assert.deepEqual(y("2026-12-26", 12), ["ok", "추위"]); assert.deepEqual(y("2026-12-27", 9), ["bad", "눈"]);
  assert.equal(SKY.span(w, P, "2026-12-25", 9, 12).why, "비");
});
test("날씨: 하루 가운데 칠 만한 가장 긴 시간", () => {
  const w = W({ "0-10": { r: 90, p: 2, c: 61 } }), x = SKY.day(w, P, "2026-12-25"); assert.deepEqual([x.lv, x.a, x.b], ["good", 14, 22]); assert.equal(SKY.title(x, "오늘"), "오늘 14~22시, 치기 좋아요");
  assert.equal(SKY.title(SKY.day(w, P, "2026-12-26"), "내일"), "내일 종일, 치기 좋아요");
  const rain = W(Object.fromEntries(Array.from({ length: 24 }, (_, h) => ["0-" + h, { r: 95, p: 3, c: 63 }]))); assert.equal(SKY.title(SKY.day(rain, P, "2026-12-25"), "오늘"), "오늘, 실내가 좋아요");
});
test("날씨가 없거나 멀거나 오래되면 아무것도 보이지 않는다", () => {
  const w = W(); assert.equal(SKY.hour(w, P, "2027-01-02", 10), null); assert.equal(SKY.hour(w, P, "2026-12-24", 10), null); assert.equal(SKY.hour(w, { lat: 35, lon: 129 }, "2026-12-25", 10), null); assert.equal(SKY.day(null, P, "2026-12-25"), null); assert.equal(SKY.hour(w, null, "2026-12-25", 10), null);
  assert.equal(SKY.fresh(w, +now + 3e5), true); assert.equal(SKY.fresh(w, +now + 13 * 36e5), false); assert.equal(SKY.fresh(null), false);
});
test("테니스 지수는 판단과 같은 칸에 있고, 일몰 시각은 실제와 2분 안쪽이다", () => {
  const w = W({ "0-10": { r: 90, p: 2, c: 61 }, "1-12": { t: 2 }, "1-9": { t: -8 } }), s = (d, h) => SKY.hour(w, P, d, h).score;
  assert.equal(s("2026-12-25", 14), 100); assert.ok(s("2026-12-25", 10) < 40); assert.ok(s("2026-12-26", 12) >= 40 && s("2026-12-26", 12) < 70); assert.ok(s("2026-12-26", 9) < 40);
  // 서울 12월 25일 17:20, 6월 21일 19:57 무렵
  const m = t => +t.slice(0, 2) * 60 + +t.slice(3); assert.ok(Math.abs(m(SKY.sunset("2026-12-25", { lat: 37.57, lon: 126.98 })) - m("17:20")) <= 2); assert.ok(Math.abs(m(SKY.sunset("2026-06-21", { lat: 37.57, lon: 126.98 })) - m("19:57")) <= 2);
});
test("날씨 받기: 모든 코트 근처에 지점이 있고, 이상한 응답은 버린다", async () => {
  const keys = points(), w = await weather(now, async u => { assert.equal(new URL(u).searchParams.get("latitude").split(",").length, keys.length); return JSON.stringify(keys.map(() => body())); });
  for (const [id, [lat, lon]] of Object.entries(GEO)) assert.ok(SKY.hour(w, { lat, lon }, "2026-12-26", 10), id);
  assert.equal(w.pts[keys[0]].t.length, DAYS * HOURS); await assert.rejects(weather(now, async () => '{"error":true}')); assert.throws(() => pack([body()], keys, now));
});
test("화면 문구의 글자가 글꼴에 모두 있다 (없으면 tools/make-font.py 실행)", async () => {
  const has = new Set(await readFile("tools/font-chars.txt", "utf8")); let text = ""; for (const f of ["app.js", "alerts.js", "odds.js", "seats.js", "pick.js", "sky.js", "index.html", "courts.js", "play.js", "play.html", "facts.js", "photos.js"]) text += await readFile("public/" + f, "utf8");
  assert.deepEqual([...new Set(text.match(/[가-힣]/g))].filter(c => !has.has(c)), []);
});

test("날짜 칸의 날씨 기호", () => {
  const hrs = (d, a, b, o) => Object.fromEntries(Array.from({ length: b - a }, (_, i) => [`${d}-${a + i}`, o])), w = W({ ...hrs(1, 9, 12, { p: 1, c: 61, r: 80 }), ...hrs(2, 9, 12, { p: 1, c: 73 }), ...hrs(3, 6, 22, { c: 3 }), ...hrs(4, 9, 14, { w: 10 }) });
  assert.deepEqual([25, 26, 27, 28, 29].map(d => SKY.day(w, P, "2026-12-" + d).sign), ["sun", "rain", "snow", "cloud", "wind"]);
});
test("코트 요청을 이슈로 옮긴다: 겹치는 것, 꾸밈 글자, 많은 양", async () => {
  const { requests, TOPIC } = await import("../src/requests.mjs"); assert.ok((await readFile("public/app.js", "utf8")).includes(`const REQUESTS = "${TOPIC}"`));
  const msg = (id, name, message = "안양") => JSON.stringify({ id, event: "message", title: "코트 요청: " + name, message }), sent = []; let asked = "";
  const call = lines => async (u, o) => u.includes("ntfy.sh") ? (asked = u, { ok: true, text: async () => lines.join("\n") }) : o.method ? (sent.push(JSON.parse(o.body)), { ok: true }) : { ok: true, json: async () => [{ title: "코트 요청: 이미 있음" }] };
  const r = await requests({ since: "abcdef123456", token: "t", repo: "a/b", call: call(["{깨진 줄", JSON.stringify({ id: "x", event: "message", title: "광고" }), msg("id0001", "이미 있음"), msg("id0002", "@someone <b>새물</b> `공원`", "안양\n```\n@all"), msg("id0003", "원시")]) });
  assert.deepEqual(r, { since: "id0003", made: 2 }); assert.match(asked, /since=abcdef123456$/); assert.equal(sent[0].title, "코트 요청: someone b 새물 /b 공원"); assert.ok(!/@|```\n.*```\n.*```/s.test(sent[0].body));
  const many = await requests({ token: "t", repo: "a/b", call: call(Array.from({ length: 9 }, (_, i) => msg("many0" + i, "코트" + i))) }); assert.deepEqual(many, { since: "many04", made: 5 }); assert.match(asked, /since=12h$/);
});
