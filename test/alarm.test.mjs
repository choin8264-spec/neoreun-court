import test from "node:test"; import assert from "node:assert/strict"; import { createECDH, createDecipheriv, createPublicKey, createVerify, generateKeyPairSync, hkdfSync, randomBytes } from "node:crypto";
import { encrypt, newKeys, sendPush, vapid } from "../src/webpush.mjs"; import { alarm, HELLO, lettersFor, MAX_EACH, note, rulesOf, vapidKeys } from "../src/alarm.mjs"; import { account, connect, fields, inSeoul, plain, release } from "../src/firebase.mjs";

const un = s => Buffer.from(s, "base64url"), now = new Date("2026-12-25T03:00:00Z"), END = "https://fcm.googleapis.com/fcm/send/";
const seat = (c, d, t) => ({ c, d, t, e: "", s: "open", free: 1, n: c + " 테니스장 A코트", u: "https://e.com/" + c });
// 브라우저 대신 암호를 푼다
function phone(n) { const e = createECDH("prime256v1"); e.generateKeys(); const auth = randomBytes(16); return { sub: { endpoint: END + n, p256dh: e.getPublicKey("base64url"), auth: auth.toString("base64url") }, open(b) { const salt = b.subarray(0, 16), as = b.subarray(21, 86), h = (k, s, i, l) => Buffer.from(hkdfSync("sha256", k, s, i, l)), ikm = h(e.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), e.getPublicKey(), as]), 32), d = createDecipheriv("aes-128-gcm", h(ikm, salt, "Content-Encoding: aes128gcm\0", 16), h(ikm, salt, "Content-Encoding: nonce\0", 12)); d.setAuthTag(b.subarray(-16)); const p = Buffer.concat([d.update(b.subarray(86, -16)), d.final()]); assert.equal(p.at(-1), 2); return JSON.parse(p.subarray(0, -1)); } }; }
const fakeDb = subs => ({ log: null, async find(col, [[f, op, v]]) { return subs.filter(s => op === "EQUAL" ? s[f] === v : s[f].some(x => v.includes(x))); }, async write(w) { this.log = w; } });
const sub = (id, p, rules, hi = false) => ({ id, ...p.sub, courts: Object.keys(rules), rules: JSON.stringify(rules), hi });

test("암호화: RFC 8291 부록 A의 예와 같다", () => {
  const out = encrypt("When I grow up, I want to be a watermelon", { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" }, un("DGv6ra1nlYgDCS1FRnbzlw"), "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw");
  assert.equal(out.toString("base64url"), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});
test("서명: 알림 서버가 공개 열쇠로 확인할 수 있다", () => {
  for (let i = 0; i < 20; i++) {
    const k = newKeys(); assert.equal(un(k.priv).length, 32); assert.equal(un(k.pub).length, 65);
    const [, t] = vapid(END + "x", k, "https://example.com/", +now).match(/^vapid t=([^,]+), k=/), [h, b, s] = t.split("."), p = un(k.pub);
    assert.ok(createVerify("SHA256").update(h + "." + b).verify({ key: createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: p.subarray(1, 33).toString("base64url"), y: p.subarray(33).toString("base64url") } }), dsaEncoding: "ieee-p1363" }, un(s)));
    const c = JSON.parse(un(b)); assert.equal(c.aud, "https://fcm.googleapis.com"); assert.ok(c.exp - now / 1e3 <= 86400);
  }
});
test("알림 서버가 아닌 주소로는 보내지 않는다", async () => {
  for (const endpoint of ["https://evil.example/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "https://fcm.googleapis.com@evil.example/x", "https://169.254.169.254/", ""]) assert.equal(await sendPush({ ...phone(1).sub, endpoint }, HELLO, newKeys(), "https://e.com", () => assert.fail("보냈다")), "gone");
});
test("고른 코트, 요일, 시간대에 맞는 사람에게만 간다", async () => {
  const a = phone("a"), b = phone("b"), c = phone("c"), got = {}, db = fakeDb([sub("a", a, { gocheok: { days: [6], times: ["am"] } }), sub("b", b, { gocheok: { days: [], times: [] }, "bc-205": { days: [], times: [] } }), sub("c", c, { gocheok: { days: [1], times: [] } })]);
  const r = await alarm(db, [seat("gocheok", "2026-12-26", "10:00"), seat("gocheok", "2026-12-27", "19:00"), seat("bc-205", "2026-12-26", "10:00")], { keys: newKeys(), sub: "https://e.com", now, send: async (u, o) => { const n = u.slice(END.length); (got[n] ||= []).push({ a, b, c }[n].open(o.body)); return { ok: true, status: 201 }; } });
  assert.deepEqual(Object.keys(got).sort(), ["a", "b"]); assert.equal(got.a.length, 1); assert.equal(got.a[0].body, "12/26(토) 10:00"); assert.equal(got.a[0].url, "https://e.com/gocheok"); assert.equal(got.b.length, 2); assert.equal(got.b[0].body, "12/26(토) 10:00\n12/27(일) 19:00");
  assert.deepEqual(r, { people: 2, sent: 3, failed: 0, gone: 0 });
});
test("처음 켠 휴대폰에 연결 알림을 한 번 보내고, 끊긴 구독은 지운다", async () => {
  const a = phone("a"), b = phone("b"), db = fakeDb([sub("a", a, {}, true), sub("b", b, { gocheok: { days: [], times: [] } })]);
  const r = await alarm(db, [seat("gocheok", "2026-12-26", "10:00")], { keys: newKeys(), sub: "https://e.com", now, send: async u => u.endsWith("b") ? { ok: false, status: 410 } : { ok: true, status: 201 } });
  assert.deepEqual(db.log, { remove: ["push/b"], patch: [["push/a", { hi: false }]] }); assert.equal(r.sent, 1);
});
test("알림 서버가 잠깐 안 되면 구독을 지우지 않는다", async () => {
  const db = fakeDb([sub("a", phone("a"), {}, true)]); const r = await alarm(db, [], { keys: newKeys(), sub: "https://e.com", now, send: async () => { throw new Error("끊김"); } }); assert.deepEqual(db.log, { remove: [], patch: [] }); assert.equal(r.failed, 1);
});
test("엉뚱한 규칙이 들어 있어도 멈추지 않는다", () => {
  for (const rules of ["", "null", "[]", "{\"gocheok\":null}", "{\"gocheok\":{\"days\":\"x\",\"times\":[1]}}"]) assert.doesNotThrow(() => lettersFor({ courts: ["gocheok"], rules }, [seat("gocheok", "2026-12-26", "10:00")], now));
  assert.deepEqual(rulesOf({ courts: ["a"], rules: "{\"a\":{\"days\":[6,9],\"times\":[\"am\",\"x\"]},\"b\":{}}" }), { a: { days: [6], times: ["am"] } }); assert.deepEqual(rulesOf({ courts: ["__proto__"], rules: "{}" }), {});
  const cs = Array.from({ length: 9 }, (_, i) => "c" + i); assert.equal(lettersFor({ courts: cs, rules: JSON.stringify(Object.fromEntries(cs.map(c => [c, {}]))) }, cs.map(c => seat(c, "2026-12-26", "10:00")), now).length, MAX_EACH);
});
test("서명 열쇠는 한 번만 만든다", async () => { let doc = null, made = 0; const db = { get: async () => doc, create: async (_, d) => { made++; doc = d; } }; const a = await vapidKeys(db), b = await vapidKeys(db); assert.equal(a.pub, b.pub); assert.equal(made, 1); });
test("서비스 계정 키를 확인하고 로그인한다", async () => {
  assert.throws(() => account("키"), /JSON/); assert.throws(() => account("{}"), /필요한 값/);
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 }), a = { project_id: "p", client_email: "x@p.iam", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) }, seen = [];
  const db = await connect(a, async (u, o) => { seen.push(u); if (u.includes("oauth2")) { const [h, b, s] = o.body.get("assertion").split("."); assert.ok(createVerify("RSA-SHA256").update(h + "." + b).verify(publicKey, un(s))); return { ok: true, json: async () => ({ access_token: "t" }) }; } assert.equal(o.headers.authorization, "Bearer t"); return { ok: false, status: 404 }; });
  assert.equal(await db.get("server/vapid"), null); assert.match(seen[1], /projects\/p\/databases\/\(default\)\/documents\/server\/vapid$/);
  const o = { a: "x", b: true, c: 3, d: ["y"], e: { f: null } }; assert.deepEqual(plain(fields(o)), o);
});
test("알림 글은 빠른 날부터, 예약 주소도 그 자리의 것", () => assert.deepEqual(note([{ ...seat("a", "2026-12-27", "10:00"), u: "https://e.com/2" }, { ...seat("a", "2026-12-26", "10:00"), u: "https://e.com/1" }]), { title: "a 테니스장 자리 났어요", message: "12/26(토) 10:00\n12/27(일) 10:00", url: "https://e.com/1" }));
test("보안 규칙: 처음에는 새로 만들고 다음부터는 바꾼다", async () => {
  for (const have of [null, { name: "x" }]) { const log = []; await release({ project: "p", ask: async (u, m = "GET", b) => { log.push([m, u.split("/projects/p/")[1]]); if (m === "GET") return have; if (u.endsWith("/rulesets")) { assert.equal(b.source.files[0].content, "규칙"); return { name: "projects/p/rulesets/1" }; } assert.equal((b.release || b).rulesetName, "projects/p/rulesets/1"); } }, "규칙"); assert.deepEqual(log, [["POST", "rulesets"], ["GET", "releases/cloud.firestore"], have ? ["PATCH", "releases/cloud.firestore"] : ["POST", "releases"]]); }
});
test("데이터베이스가 서울에 있을 때만 켠다", async () => {
  const at = d => inSeoul({ project: "p", ask: async () => d }); await at({ locationId: "asia-northeast3" }); await assert.rejects(at({ locationId: "nam5" }), /nam5/); await assert.rejects(at(null), /아직 없습니다/);
});
