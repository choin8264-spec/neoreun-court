import { test } from "node:test";
import assert from "node:assert/strict";
import "../public/courts.js";
import "../public/when.js";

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

test("빈자리를 자동으로 읽지 않는 김포·군포 코트는 규칙과 링크만 있다", () => {
  const by = id => COURTS.find(c => c.id === id), solter = by("gp-solter");
  for (const id of ["gp-solter", "gp-pungnyeon", "gunpo-plaza"]) { const c = by(id); assert.match(c.url, /^https:/); assert.ok(!c.auto, id); }
  // 오늘을 1일차로 세어 8일차 예약이 매일 13시에 열린다
  const at = h => WHEN.openFor(solter.open, "2027-01-01", new Date(2026, 11, 25, h)).open; assert.deepEqual([at(12), at(13)], [false, true]);
});
