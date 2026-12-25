// 같이 치기의 보안 규칙. Firebase 에뮬레이터로 시험한다: npm run test:firebase
import test from "node:test"; import assert from "node:assert/strict"; import { createHash, randomBytes } from "node:crypto";
import { connect, fields } from "../../src/firebase.mjs"; import { tidyPlays } from "../../src/plays.mjs";
const P = process.env.GCLOUD_PROJECT || "demo-neoreun", ROOT = `projects/${P}/databases/(default)/documents`, URL_ = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/${ROOT}`, json = { "content-type": "application/json" };
const sha = s => createHash("sha256").update(s).digest("hex"), keyAt = (s, n) => sha(s + "|" + n), lockAt = (s, n) => sha(keyAt(s, n)), newId = () => randomBytes(16).toString("base64url");
const who = (s, n = 0, more = {}) => ({ nick: "지은", yes: "11", n, lock: lockAt(s, n), ...more }), SLOTS = "bc-112|2026-12-26|12:00|14:00,gocheok|2026-12-27|10:00|", soon = () => new Date(Date.now() + 3 * 864e5);
const play = more => ({ slots: SLOTS, end: soon(), pick: -1, by: "h", key: "", people: { h: who("host") }, ...more });
const commit = async w => (await fetch(URL_ + ":commit", { method: "POST", headers: json, body: JSON.stringify({ writes: [w] }) })).status;
const make = (id, more) => commit({ update: { name: `${ROOT}/plays/${id}`, fields: fields(play(more)) }, currentDocument: { exists: false } });
const edit = (id, data, mask) => commit({ update: { name: `${ROOT}/plays/${id}`, fields: fields(data) }, updateMask: { fieldPaths: mask }, currentDocument: { exists: true } });
const join = (id, a, s, more) => edit(id, { by: a, key: "", people: { [a]: who(s, 0, more) } }, ["by", "key", "people." + a]);
const again = (id, a, s, n, more) => edit(id, { by: a, key: keyAt(s, n), people: { [a]: who(s, n + 1, more) } }, ["by", "key", "people." + a]);
const get = async id => (await fetch(`${URL_}/plays/${id}`)).status, del = async id => (await fetch(`${URL_}/plays/${id}`, { method: "DELETE" })).status;
const A = "a0123456789", B = "abcdef01234", db = await connect({ project_id: P });

test("가입 없이 만들고, 링크를 아는 사람만 읽는다. 목록은 볼 수 없다", async () => {
  const id = newId(); assert.equal(await make(id), 200); assert.equal(await get(id), 200); assert.equal(await get(newId()), 404); assert.equal((await fetch(URL_ + "/plays")).status, 403);
  assert.equal(await make(id), 409); assert.equal(await del(id), 403);
});
test("모양이 맞지 않는 약속은 만들 수 없다", async () => {
  for (const bad of [{ slots: "<b>" }, { slots: SLOTS + ",a|2026-12-26|12:00|,b|2026-12-26|12:00|,c|2026-12-26|12:00|" }, { end: new Date(Date.now() - 1e3) }, { end: new Date(Date.now() + 90 * 864e5) }, { pick: 0 }, { memo: "x" }, { people: { h: who("host"), [A]: who("a") } }, { people: { h: who("host", 0, { nick: "너무길어서안되는별명이에요" }) } }, { people: { h: who("host", 0, { nick: "<b>" }) } }, { people: { h: who("host", 0, { yes: "111" }) } }, { people: { h: who("host", 0, { phone: "010" }) } }]) assert.equal(await make(newId(), bad), 403, JSON.stringify(bad));
  assert.equal(await make("short"), 403);
});
test("친구가 답하고 고치고 지운다. 열쇠가 없으면 남의 답을 못 건드린다", async () => {
  const id = newId(); await make(id); assert.equal(await join(id, A, "a", { yes: "10" }), 200); assert.equal(await join(id, B, "b", { nick: "민수" }), 200);
  assert.equal(await join(id, A, "x"), 403); assert.equal(await again(id, A, "x", 0), 403); assert.equal(await again(id, "h", "a", 0), 403);
  assert.equal(await again(id, A, "a", 0, { yes: "01" }), 200); assert.equal(await again(id, A, "a", 0), 403); // 쓴 열쇠는 다시 못 쓴다
  assert.equal(await edit(id, { by: A, key: keyAt("a", 1), people: { [A]: who("a", 2), [B]: who("b", 1) } }, ["by", "key", "people." + A, "people." + B]), 403);
  assert.equal(await edit(id, { by: A, key: keyAt("a", 1), pick: 0, people: { [A]: who("a", 2) } }, ["by", "key", "pick", "people." + A]), 403);
  assert.equal(await edit(id, { by: B, key: keyAt("a", 1) }, ["by", "key", "people." + B]), 403); assert.equal(await edit(id, { by: A, key: keyAt("a", 1) }, ["by", "key", "people." + A]), 200);
  const p = await db.get("plays/" + id); assert.deepEqual(Object.keys(p.people).sort(), [B, "h"].sort()); assert.equal(p.slots, SLOTS);
  assert.equal(await edit(id, { slots: "bc-1|2026-12-26|12:00|" }, ["slots"]), 403); assert.equal(await edit(id, { end: soon() }, ["end"]), 403);
});
test("동시에 답해도 서로 지우지 않는다. 20명까지", async () => {
  const id = newId(), a = i => "a" + String(i).padStart(10, "0"); await make(id);
  assert.deepEqual(await Promise.all(Array.from({ length: 5 }, (_, i) => join(id, a(i), "s" + i))), Array(5).fill(200)); assert.equal(Object.keys((await db.get("plays/" + id)).people).length, 6);
  for (let i = 5; i < 19; i++) assert.equal(await join(id, a(i), "s" + i), 200); assert.equal(await join(id, a(19), "s19"), 403);
});
test("만든 사람만 시간을 정하고, 남의 답을 지우고, 모두 지운다", async () => {
  const id = newId(), host = (n, more, mask) => edit(id, { by: "h", key: keyAt("host", n), ...more, people: { h: who("host", n + 1), ...more?.people } }, ["by", "key", "people.h", ...mask]); await make(id); await join(id, A, "a"); await join(id, B, "b");
  assert.equal(await host(0, { pick: 1 }, ["pick"]), 200); assert.equal((await db.get("plays/" + id)).pick, 1); assert.equal(await host(1, { pick: 2 }, ["pick"]), 403);
  assert.equal(await host(1, { people: { [A]: who("a", 1) } }, ["people." + A]), 403); assert.equal(await host(1, {}, ["people." + A]), 200); assert.deepEqual(Object.keys((await db.get("plays/" + id)).people).sort(), [B, "h"].sort());
  const wipe = key => edit(id, { by: "h", key, people: {} }, ["by", "key", "people"]);
  assert.equal(await wipe(keyAt("x", 2)), 403); assert.equal(await del(id), 403); assert.equal(await wipe(keyAt("host", 2)), 200); assert.equal(await del(id), 200); assert.equal(await get(id), 404);
});
test("기간이 지나면 볼 수도 답할 수도 없고, 서버가 지운다", async () => {
  const id = newId(), other = newId(); await make(id, { end: new Date(Date.now() + 1500) }); await make(other); await new Promise(r => setTimeout(r, 2000));
  assert.equal(await get(id), 403); assert.equal(await join(id, A, "a"), 403); assert.equal(await tidyPlays(db), 1); assert.equal(await db.get("plays/" + id), null); assert.ok(await db.get("plays/" + other));
});
