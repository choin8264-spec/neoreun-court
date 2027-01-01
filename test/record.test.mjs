import test from "node:test"; import assert from "node:assert/strict"; import { mkdtemp, readFile, writeFile, access } from "node:fs/promises"; import { tmpdir } from "node:os";
import { record, odds, keep, RULE } from "../src/record.mjs"; import "../public/odds.js";
const ON = { g: true }, T = s => new Date(s + "+09:00"), base = T("2027-01-08T19:00"), later = (t, m) => new Date(+t + m * 6e4);
const x = (d, t = "20:00", c = "a") => ({ c, s: "open", d, t, u: "https://e.com/" + c }), S = (at, items, more = {}) => ({ g: { ok: true, at: at.toISOString(), until: "2027-01-31", covers: ["a", "b"], items, ...more } });
// 10분 간격으로 자료를 차례로 넣는다. null은 읽기 실패
function run(steps, { from = base, step = 10, rec = {} } = {}) { let old = {}, t = from; for (const s of steps) { const next = s ? S(t, s) : { g: { ok: false, items: [] } }; rec = record(rec, old, next, ON, t); old = s ? next : { g: { ...old.g, ok: false } }; t = later(t, step); } return rec.g; }
const bit = (lead, band) => 1 << (lead * 3 + band);

test("전날 저녁에 난 자리를 한 칸으로 적고, 자리의 시간과 주소는 남기지 않는다", () => {
  const r = run([[], [x("2027-01-09")]]); assert.deepEqual(r, { days: { "2027-01-08": [0, 0, 10] }, hits: { a: { "2027-01-08": bit(1, 2) } }, gone: {} });
  assert.deepEqual(run([[], [x("2027-01-09")], [x("2027-01-09"), x("2027-01-08", "21:00")]]).hits.a, { "2027-01-08": bit(1, 2) | bit(0, 2) });
});
test("읽기에 실패한 뒤나 오래 빈 뒤에 보인 자리는 세지 않는다", () => {
  assert.deepEqual(run([[], null, [x("2027-01-09")]]).hits, {}); assert.deepEqual(run([[], [x("2027-01-09")]], { step: 50 }), { days: {}, hits: {}, gone: {} });
  assert.deepEqual(run([[], null, [], [x("2027-01-09")]]).hits, { a: { "2027-01-08": bit(1, 2) } }, "다시 읽힌 다음부터는 센다");
  assert.deepEqual(run([[x("2027-01-09")]]).hits, {}, "첫 실행");
});
test("빈 화면을 읽었다가 되돌아온 자리와 결제하지 않은 예약은 세지 않는다", () => {
  assert.deepEqual(run([[x("2027-01-09")], [], [x("2027-01-09")]]).hits, {}); assert.deepEqual(run([[x("2027-01-09")], [], null, [], [x("2027-01-09")]]).hits, {});
  const long = [[x("2027-01-09")], ...Array(20).fill([]), [x("2027-01-09")]]; assert.deepEqual(run(long).hits, { a: { "2027-01-08": bit(1, 2) } }, "세 시간 넘게 찼다가 난 자리는 센다");
});
test("예약 오픈으로 한꺼번에 열린 자리는 세지 않는다", () => {
  const many = (c, n) => Array.from({ length: n }, (_, i) => x("2027-01-09", `${10 + i}:00`, c));
  assert.deepEqual(run([[], many("a", RULE.court)]).hits, {}); assert.ok(run([[], many("a", RULE.court - 1)]).hits.a);
  assert.deepEqual(run([[], [..."abcd"].flatMap(c => many(c, 3))]).hits, {}, "여러 코트에 나눠 열려도");
  assert.deepEqual(run([[], [x("2027-02-01")]]).hits, {}, "달력 끝에 생긴 날"); assert.deepEqual(run([[], [x("2027-01-09", "20:00", "새코트")]]).hits, {}, "처음 읽는 코트");
});
test("광명은 접수 기간이 아니어서 비었던 뒤에 열린 날을 세지 않는다", () => {
  const g = (at, ...ds) => ({ gmuc: { ok: true, at: at.toISOString(), until: "2027-01-31", items: ds.map(d => ({ c: "gm-city", s: "open", d, t: "", u: "https://e.com" })) } }), two = later(base, 10), go = a => record({}, g(base, ...a), g(two, ...a, "2027-01-09"), { gmuc: true }, two).gmuc.hits;
  assert.deepEqual(go([]), {}); assert.deepEqual(go(["2027-01-20"]), { "gm-city": { "2027-01-08": bit(1, 2) } });
});
test("지난 시간, 나흘 넘게 남은 자리, 한밤중은 세지 않는다", () => {
  assert.deepEqual(run([[], [x("2027-01-08", "18:00"), x("2027-01-12")]]).hits, {}); assert.deepEqual(run([[], [x("2027-01-10")]], { from: T("2027-01-09T00:10") }), { days: {}, hits: {}, gone: {} });
});
test("끄면 그 기관 기록이 지워지고, 8주가 지난 기록도 지워진다", () => {
  const s = { days: { "2027-01-08": [9, 9, 9], "2026-11-01": [9, 9, 9] }, hits: { a: { "2026-11-01": 1 } }, gone: {} };
  assert.deepEqual(record({ g: s, h: s }, {}, {}, { g: true, h: false }, base), { g: { days: { "2027-01-08": [9, 9, 9] }, hits: {}, gone: {} } });
  assert.deepEqual(record({ g: s }, {}, {}, { g: "true" }, base), {});
});
test("충분히 모이기 전에는 모으는 중, 기준을 넘을 때만 자주 난다고 한다", () => {
  const day = i => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), make = (n, hit, min = 300) => ({ g: { days: Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), [min, min, min]])), hits: { a: Object.fromEntries(Array.from({ length: hit }, (_, i) => [day(i), bit(1, 2)])) }, gone: {} } });
  const live = S(base, []), end = T("2027-02-20T12:00"), o = r => odds(r, live, end);
  assert.deepEqual(o(make(27, 27)), { a: { wait: 27 }, b: { wait: 27 } }); assert.deepEqual(o(make(28, 10)), { a: { lead: 1, band: "eve", hit: 10, of: 28 }, b: { of: 28 } });
  assert.deepEqual(o(make(28, 9)).a, { of: 28 }); assert.deepEqual(o(make(40, 13)).a, { of: 40 }, "3분의 1이 안 됨"); assert.deepEqual(o(make(40, 40, 110)).a, { wait: 0 }, "덜 지켜본 날은 치지 않음");
  assert.equal(o(make(28, 10, 190)).a.hit, 10, "절반쯤만 읽히는 부천도 모인다");
  assert.deepEqual(odds(make(28, 28), live, T(day(27) + "T23:00")).a, { wait: 27 }, "오늘은 아직 끝나지 않음");
});
test("이전 기록을 받지 못하면 덮어쓰지 않고, 모두 꺼져 있으면 만들지 않는다", async () => {
  const f = await mkdtemp(tmpdir() + "/rec-") + "/record.json", made = () => access(f + ".new").then(() => true, () => false), warn = console.log; console.log = () => {};
  try {
    const on = JSON.parse(await readFile("src/record.config.json", "utf8")), any = Object.values(on).includes(true);
    assert.deepEqual(Object.keys(on).sort(), ["bucheon", "gangseo", "gmuc", "guro"]);
    if (!any) { assert.deepEqual(await keep(f, "404", {}, {}, {}, base), {}); assert.equal(await made(), false); }
    await keep(f, "000", { odds: { 없는코트: { wait: 3 } } }, {}, {}, base).then(r => assert.deepEqual(r, {})); assert.equal(await made(), false);
    await writeFile(f, "깨진 자료"); await keep(f, "200", {}, {}, {}, base); assert.equal(await made(), false);
    await writeFile(f, JSON.stringify({ 끈기관: { days: {}, hits: {}, gone: {} } })); await keep(f, "200", {}, {}, {}, base); assert.ok(!(await readFile(f + ".new", "utf8")).includes("끈기관"));
  } finally { console.log = warn; }
});
test("화면 문구: 기록이 없으면 비우고, 모으는 동안 자주 난다고 하지 않는다", () => {
  ODDS.data({}); assert.equal(ODDS.line("a"), ""); ODDS.data({ odds: { a: { wait: 0 }, b: { wait: 12 }, c: { lead: 1, band: "eve", hit: 14, of: 30 }, d: { of: 28 } } });
  assert.match(ODDS.line("a"), /모으는 중/); assert.doesNotMatch(ODDS.line("a"), /지금까지/); assert.match(ODDS.line("b"), /12일 지켜봤어요/); assert.match(ODDS.line("c"), /전날 저녁에 자리가 자주 나요.*30일 중 14일/); assert.match(ODDS.line("d"), /뚜렷하지 않아요/); assert.equal(ODDS.line("constructor"), "");
  assert.equal(RULE.days, 28);
});
