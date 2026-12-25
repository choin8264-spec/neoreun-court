import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import "../public/courts.js";
import "../public/geo.js";
import "../public/courts-kr.js";
const app = await readFile(new URL("../public/app.js", import.meta.url), "utf8");
const REGIONS = new Function(app.match(/const REGIONS = \{[^]*?\n\};/)[0] + " return REGIONS;")();
const kr = COURTS.filter(c => c.kr);

test("전국 코트는 번호가 겹치지 않고 종류와 지역, 링크, 출처가 있다", () => {
  assert.equal(new Set(COURTS.map(c => c.id)).size, COURTS.length); assert.ok(kr.length > 1500);
  for (const c of kr) {
    assert.ok(["public", "private", "lesson"].includes(c.kind) && [true, false, null, "both"].includes(c.indoor), c.name);
    assert.ok(AREAS[c.area], c.area); assert.match(c.url, /^https:\/\//); assert.match(c.src, /^https:\/\//); assert.match(c.phone || "02-000-0000", /^0\d{1,2}-\d{3,4}-\d{4}$/);
    assert.doesNotMatch(c.name + c.note + c.courts, /undefined|NaN|null/, c.id);
    if (c.price == null) assert.doesNotMatch(c.priceText, /\d/, c.name); // 확인하지 않은 가격은 적지 않는다
  }
});
test("코트 위치는 우리나라 안이고 적힌 지역에서 멀지 않다", () => {
  for (const c of kr) {
    const [la, lo] = GEO[c.id], [a, b] = AREAS[c.area], d = Math.hypot(la - a, (lo - b) * .8) * 111;
    assert.ok(la > 33 && la < 38.7 && lo > 124.5 && lo < 131, c.name); assert.ok(d < (/옹진|신안|울릉/.test(c.area) ? 200 : 60), `${c.area} ${c.name} ${Math.round(d)}km`);
  }
});
test("모든 지역이 지역 버튼 하나에 들어 있다", () => {
  const all = Object.values(REGIONS).flatMap(r => r[1].split(","));
  assert.equal(new Set(all).size, all.length); for (const a of new Set(COURTS.map(c => c.area))) assert.ok(all.includes(a), a); for (const a of all) assert.ok(AREAS[a], a);
});
test("지도 조각은 바탕에 적힌 것과 같고, 바탕은 휴대폰에서 받을 만한 크기다", async () => {
  const dir = new URL("../public/map/", import.meta.url), text = await readFile(new URL("../public/map.json", import.meta.url), "utf8"), files = (await readdir(dir)).map(f => f.replace(".json", ""));
  assert.deepEqual(files.sort(), [...JSON.parse(text).cells].sort()); assert.ok(text.length < 1.6e6);
});
