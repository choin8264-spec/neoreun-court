import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import "../public/courts.js"; import "../public/geo.js"; import "../public/courts-kr.js"; import "../public/facts-map.js"; import "../public/facts.js";
import { average, stars, STARS_EVERY } from "../src/stars.mjs";
const by = id => COURTS.find(c => c.id === id), p = { lat: 37.5, lon: 127 }, text = (c, o) => FACTS.html(c, o).replace(/<[^>]+>/g, " ");

test("해의 위치: 한낮에는 남쪽, 겨울에 낮고 여름에 높다", () => {
  const w = FACTS.sunAt("2026-12-21", 750, p), s = FACTS.sunAt("2027-06-21", 750, p); assert.ok(Math.abs(w.alt - 29) < 1 && Math.abs(w.az - 180) < 5); assert.ok(Math.abs(s.alt - 76) < 1);
  const e = FACTS.sunAt("2027-03-21", 18 * 60 + 40, p); assert.ok(Math.abs(e.alt) < 2 && Math.abs(e.az - 270) < 3);
});
test("남북 코트는 겨울 한낮에, 동서 코트는 봄가을 아침저녁에 눈부시다", () => {
  const ns = FACTS.sun(0, "2026-12-21", p); assert.equal(ns.length, 1); assert.equal(ns[0].dir, "남쪽"); assert.ok(ns[0].s < 750 && ns[0].e > 750);
  assert.deepEqual(FACTS.sun(0, "2027-06-21", p), []); assert.deepEqual(FACTS.sun(90, "2027-03-21", p).map(o => o.dir), ["동쪽", "서쪽"]);
  const c = { id: "bc-111", indoor: false }; assert.equal(FACTS.glare(c, "2026-12-21", p, "12:00", "14:00"), "남쪽"); assert.equal(FACTS.glare(c, "2026-12-21", p, "19:00", "21:00"), ""); assert.equal(FACTS.glare({ ...c, indoor: true }, "2026-12-21", p, "12:00", "14:00"), "");
});
test("답은 많은 쪽, 같으면 최근 것. 모르는 값과 날짜는 세지 않는다", () => {
  const v = (nick, sun, at) => ({ nick, v: { sun }, t: { sun: at } });
  let t = FACTS.tally([v("가", "one", "2026-12-01"), v("나", "none", "2026-12-20"), v("다", "one", "2026-12-10")]).sun; assert.deepEqual([t.v, t.n, t.of, t.at, t.nick], ["one", 2, 3, "2026-12-10", "다"]);
  assert.equal(FACTS.tally([v("가", "one", "2026-12-01"), v("나", "none", "2026-12-20")]).sun.v, "none"); assert.deepEqual(FACTS.tally([v("가", "글", "2026-12-01"), v("나", "one", "어제"), { nick: "다" }]), {});
  assert.equal(FACTS.since("2026-12-14", new Date(2026, 11, 28)), "2주 전"); assert.equal(FACTS.since("2027-01-01", new Date(2026, 11, 28)), "오늘");
});
test("확인하지 않은 것은 모른다고 하고, 닉네임은 글자로만 넣는다", () => {
  const c = by("seongnae"); assert.match(text(c), /아직 몰라요: .*쉴 곳/); assert.match(text(by("saemul")), /컨테이너 쉼터/);
  FACTS.votes.set(c.id, [{ nick: "<b>", v: { room: "bench" }, t: { room: "2026-12-28" } }]); assert.match(FACTS.html(c), /&#60;b&#62;님이 알려/); assert.doesNotMatch(text(c), /몰라요: .*쉴 곳/); FACTS.votes.clear();
  assert.doesNotMatch(text({ id: "x", name: "실내", indoor: true }), /햇빛|비 온 뒤|바람/);
});
test("자료의 코트 번호가 목록에 있고, 답의 종류가 보안 규칙과 같다", async () => {
  for (const id of [...Object.keys(FACTMAP), ...Object.keys(FACTS.KNOWN)]) assert.ok(by(id), id); for (const f of Object.values(FACTMAP)) assert.ok(f.a == null || (f.a >= 0 && f.a < 180));
  const law = await readFile(new URL("../firebase/firestore.rules", import.meta.url), "utf8"); assert.ok(law.includes(`hasOnly([${FACTS.ASK.map(a => `'${a.k}'`).join(", ")}])`));
  for (const a of FACTS.ASK) assert.deepEqual(law.match(new RegExp(`d\\.v\\.get\\('${a.k}', '\\w+'\\) in \\[([^\\]]+)`))[1].replace(/'/g, "").split(", "), a.o.map(o => o[0]), a.k);
});
test("별점은 코트마다 평균을 내고 세 시간에 한 번만 읽는다", async () => {
  assert.deepEqual(average([{ c: "a", stars: 5 }, { c: "a", stars: 4 }, { c: "a", stars: 4 }, { c: "b", stars: 9 }]), { a: [4.3, 3] });
  let n = 0; const db = { find: async () => (n++, [{ c: "a", stars: 5, uid: "비밀" }]) }, now = new Date(), one = await stars(db, null, now);
  assert.doesNotMatch(JSON.stringify(one), /비밀/); assert.equal(await stars(db, one, new Date(+now + STARS_EVERY - 1)), one); await stars(db, one, new Date(+now + STARS_EVERY)); assert.equal(n, 2);
});
