import { test } from "node:test";
import assert from "node:assert/strict";
import "../public/courts.js";

test("사설 코트는 정기대관이 아니라 하루 단위 예약 페이지로 이어진다", () => {
  const xs = COURTS.filter(c => c.kind === "private");
  assert.ok(xs.length > 80);
  for (const c of xs) {
    assert.doesNotMatch(c.url, /yeondaegwan/, c.name);
    assert.notEqual(c.rent, "regular", c.name);
    assert.doesNotMatch(c.priceText + c.note, /연대관|정기대관|undefined|NaN/, c.name);
    assert.ok(c.price > 0, c.name);
  }
});
