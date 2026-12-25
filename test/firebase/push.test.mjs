// 알림 구독의 보안 규칙과 실제 읽고 쓰기. Firebase 에뮬레이터로 시험한다: npm run test:firebase
import test, { beforeEach } from "node:test"; import assert from "node:assert/strict"; import { randomBytes } from "node:crypto";
import { alarm, forget, vapidKeys } from "../../src/alarm.mjs"; import { connect, fields } from "../../src/firebase.mjs"; import { newKeys } from "../../src/webpush.mjs";
const P = process.env.GCLOUD_PROJECT || "demo-neoreun", HOST = "http://" + process.env.FIRESTORE_EMULATOR_HOST, ROOT = `projects/${P}/databases/(default)/documents`, URL_ = `${HOST}/v1/${ROOT}`;
const id = () => randomBytes(32).toString("base64url"), json = { "content-type": "application/json" };
const good = (more = {}) => ({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: newKeys().pub, auth: randomBytes(16).toString("base64url"), courts: ["gocheok"], rules: '{"gocheok":{"days":[],"times":[]}}', hi: false, ...more });
const put = async (name, data, stamp = true) => (await fetch(URL_ + ":commit", { method: "POST", headers: json, body: JSON.stringify({ writes: [{ update: { name: `${ROOT}/${name}`, fields: fields(data) }, ...(stamp && { updateTransforms: [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }] }) }] }) })).status;
const del = async name => (await fetch(URL_ + "/" + name, { method: "DELETE" })).status;
const db = await connect({ project_id: P });
beforeEach(() => fetch(`${HOST}/emulator/v1/projects/${P}/databases/(default)/documents`, { method: "DELETE" }));

test("로그인 없이 구독을 만들고 고치고 지운다", async () => { const k = "push/" + id(); assert.equal(await put(k, good()), 200); assert.equal(await put(k, good({ courts: [] })), 200); assert.equal(await del(k), 200); assert.equal(await db.get(k), null); });
test("구독은 아무도 읽거나 훑어볼 수 없다", async () => {
  const k = "push/" + id(); await put(k, good()); assert.equal((await fetch(URL_ + "/" + k)).status, 403); assert.equal((await fetch(URL_ + "/push")).status, 403);
  assert.equal((await fetch(URL_ + ":runQuery", { method: "POST", headers: json, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "push" }] } }) })).status, 403);
});
test("모양이 틀린 구독과 다른 자료는 거절한다", async () => {
  for (const bad of [{ endpoint: "https://evil.example/x" }, { endpoint: "https://fcm.googleapis.com.evil.example/x" }, { endpoint: "https://fcm.googleapis.com/" + "x".repeat(1000) }, { p256dh: "x" }, { auth: "x" }, { courts: Array(31).fill("a") }, { rules: "x".repeat(6001) }, { hi: "y" }, { more: 1 }]) assert.equal(await put("push/" + id(), good(bad)), 403, JSON.stringify(bad).slice(0, 80));
  assert.equal(await put("push/short", good()), 403); assert.equal(await put("push/" + id(), { ...good(), at: new Date(0) }, false), 403);
  assert.equal(await put("server/vapid", { pub: "x", priv: "y" }), 403); await vapidKeys(db); assert.equal((await fetch(URL_ + "/server/vapid")).status, 403); assert.equal(await del("server/vapid"), 403);
});
test("보내는 쪽: 맞는 구독만 찾아 보내고, 끊긴 구독과 오래된 구독을 지운다", async () => {
  const [a, b, c] = [id(), id(), id()]; await put("push/" + a, good({ endpoint: "https://fcm.googleapis.com/a", hi: true })); await put("push/" + b, good({ endpoint: "https://fcm.googleapis.com/b" })); await put("push/" + c, good({ endpoint: "https://fcm.googleapis.com/c", courts: ["bc-205"], rules: '{"bc-205":{}}' }));
  const keys = await vapidKeys(db), sent = [], send = async u => { sent.push(u.at(-1)); return u.endsWith("b") ? { ok: false, status: 410 } : { ok: true, status: 201 }; };
  await alarm(db, [{ c: "gocheok", d: "2026-12-26", t: "10:00", n: "고척", u: "https://e.com" }], { keys, sub: "https://e.com", now: new Date("2026-12-25T03:00:00Z"), send });
  assert.deepEqual(sent.sort(), ["a", "a", "b"]); assert.equal(await db.get("push/" + b), null); assert.equal((await db.get("push/" + a)).hi, false); assert.equal((await vapidKeys(db)).pub, keys.pub);
  assert.equal(await forget(db), 0); assert.equal(await forget(db, new Date(Date.now() + 366 * 864e5)), 2);
});
