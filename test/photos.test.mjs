import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import "../public/courts.js";
import "../public/geo.js";
import "../public/courts-kr.js";
import "../public/photos.js";

test("코트 사진은 모두 이용이 허락된 것이고 출처와 조건이 적혀 있다", async () => {
  for (const [id, p] of Object.entries(PHOTOS)) {
    assert.ok(COURTS.some(c => c.id === id), id + ": 없는 코트");
    assert.match(p.file, /^real-[a-z0-9-]+\.webp$/, id);
    assert.equal((await readFile("public/img/" + p.file)).toString("latin1", 8, 12), "WEBP", id);
    for (const k of ["by", "title", "edit"]) assert.ok(p[k], `${id}: ${k}`);
    assert.match(p.src, /^https:\/\//, id); assert.match(p.terms, /^https:\/\//, id);
    // NC(상업적 이용 금지), ND(변경 금지), 공공누리 제2~4유형은 쓸 수 없다
    assert.match(p.license, /^(공공누리 제1유형|CC0( 1\.0)?|CC BY(-SA)? \d\.\d( [A-Z]{2})?)$/, id);
  }
});
