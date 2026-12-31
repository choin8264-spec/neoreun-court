// 후기, 사진, 신고의 보안 규칙. Firebase 에뮬레이터로 시험한다: npm run test:firebase
import test, { beforeEach } from "node:test"; import assert from "node:assert/strict"; import { fields } from "../../src/firebase.mjs";
const P = "demo-reviews", HOST = "http://" + process.env.FIRESTORE_EMULATOR_HOST, ROOT = `projects/${P}/databases/(default)/documents`, URL_ = `${HOST}/v1/${ROOT}`;
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url"), NOW = "REQUEST_TIME";
// 에뮬레이터는 서명 없는 로그인 표를 받는다. who가 "owner"면 규칙을 건너뛴다
const head = (who, ok = true) => ({ "content-type": "application/json", ...(who && { authorization: "Bearer " + (who === "owner" ? "owner" : `${b64({ alg: "none", typ: "JWT" })}.${b64({ iss: "https://securetoken.google.com/" + P, aud: P, sub: who, user_id: who, iat: 1, exp: 9999999999, email: who + "@e.com", email_verified: ok, firebase: { sign_in_provider: "password", identities: {} } })}.`) }) });
const F = d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Buffer.isBuffer(v) ? { bytesValue: v.toString("base64") } : fields({ v }).v]));
const set = (name, d, at = "at") => ({ update: { name: `${ROOT}/${name}`, fields: F(d) }, ...(at && { updateTransforms: [{ fieldPath: at, setToServerValue: NOW }] }) }), mod = (name, d, at) => ({ ...set(name, d, at || ""), updateMask: { fieldPaths: Object.keys(d) }, currentDocument: { exists: true } }), rm = name => ({ delete: `${ROOT}/${name}` });
const go = async (who, writes, ok) => { const r = await fetch(URL_ + ":commit", { method: "POST", headers: head(who, ok), body: JSON.stringify({ writes }) }); if (![200, 403].includes(r.status)) assert.fail(r.status + " " + await r.text()); return r.status === 200; };
const list = async (who, col, where) => { const r = await fetch(URL_ + ":runQuery", { method: "POST", headers: head(who), body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], ...(where && { where: { fieldFilter: { field: { fieldPath: where[0] }, op: "EQUAL", value: fields({ v: where[1] }).v } } }) } }) }); return r.ok ? (await r.json()).filter(x => x.document).length : "막힘"; };
const get = async name => { const r = await fetch(URL_ + "/" + name, { headers: head("owner") }); return r.ok ? (await r.json()).fields : null; };
const rv = (u, more) => set("reviews/gocheok_" + u, { c: "gocheok", uid: u, nick: "닉" + u, stars: 5, text: "좋아요", flags: 0, hidden: false, checked: false, ...more });
const img = Buffer.alloc(1000, 1), ph = (u, n = 0, more, t) => [set(`photos/gocheok_${u}_${n}`, { c: "gocheok", uid: u, data: img, w: 10, h: 10, wait: true, flags: 0, hidden: true, checked: false, ...more }), set(`thumbs/gocheok_${u}_${n}`, { c: "gocheok", uid: u, data: img, hidden: true, ...t })];
const flag = (u, kind, id, flags, hidden = false, why = "abuse") => [set(`reports/${kind}_${id}_${u}`, { kind, target: id, uid: u, why }), mod(`${kind}/${id}`, { flags, hidden })];
beforeEach(async () => {
  await fetch(`${HOST}/emulator/v1/projects/${P}/databases/(default)/documents`, { method: "DELETE" });
  await go("owner", [..."abcdez"].map(u => set("users/" + u, { nickname: "닉" + u }, "")).concat(set("admins/z", { x: 1 }, "")));
});

test("인증한 회원만, 자기 이름으로, 코트마다 하나", async () => {
  assert.equal(await go("a", [rv("a")]), true); assert.equal(await go("a", [mod("reviews/gocheok_a", { stars: 3, text: "그냥" }, "at")]), true);
  assert.equal(await go(null, [rv("b")]), false); assert.equal(await go("b", [rv("b")], false), false); assert.equal(await go("x", [rv("x")]), false); assert.equal(await go("b", [rv("c")]), false);
  for (const bad of [{ nick: "운영자" }, { stars: 6 }, { stars: 4.5 }, { text: "가".repeat(501) }, { flags: -5 }, { checked: true }, { c: "other" }, { more: 1 }, { care: 6 }, { rest: 0 }, { floor: "5" }]) assert.equal(await go("b", [rv("b", bad)]), false, JSON.stringify(bad).slice(0, 40));
  assert.equal(await go("b", [mod("reviews/gocheok_a", { text: "바꿈" }, "at")]), false); assert.equal(await go("b", [rm("reviews/gocheok_a")]), false);
  await go("owner", [set("banned/c", { x: 1 }, "")]); assert.equal(await go("c", [rv("c")]), false); assert.equal(await go("a", [rm("reviews/gocheok_a")]), true);
});
test("바닥, 관리, 쉴 곳 별점은 골라서 남긴다", async () => {
  assert.equal(await go("a", [rv("a", { care: 4 })]), true); assert.equal(await go("a", [mod("reviews/gocheok_a", { floor: 5, rest: 1 }, "at")]), true); assert.equal(await go("a", [mod("reviews/gocheok_a", { rest: 9 }, "at")]), false);
});
test("코트 환경: 정해진 답만, 자기 이름으로 하나씩, 누구나 본다", async () => {
  const nf = (u, more) => set("infos/gocheok_" + u, { c: "gocheok", uid: u, nick: "닉" + u, v: { sun: "one", room: "room" }, t: { sun: "2026-12-28", room: "2027-01-05" }, ...more });
  assert.equal(await go("a", [nf("a")]), true); assert.equal(await go("a", [nf("a", { v: { wall: "yes" }, t: { wall: "2027-01-06" } })]), true); assert.equal(await list(null, "infos", ["c", "gocheok"]), 1);
  for (const bad of [{ nick: "운영자" }, { v: {}, t: {} }, { v: { sun: "글" }, t: { sun: "2026-12-28" } }, { v: { etc: "yes" }, t: { etc: "2026-12-28" } }, { t: { sun: "2026-12-28" } }, { t: { sun: "2026-12-28", room: "어제" } }, { t: { sun: "2026-12-28", wall: "2026-12-28" } }, { c: "other" }, { more: 1 }]) assert.equal(await go("b", [nf("b", bad)]), false, JSON.stringify(bad));
  assert.equal(await go("b", [nf("a")]), false); assert.equal(await go("b", [rm("infos/gocheok_a")]), false); assert.equal(await go("b", [nf("b")], false), false); assert.equal(await go("x", [nf("x")]), false);
  await go("owner", [set("banned/c", { x: 1 }, ""), mod("users/a", { nickname: "새닉" })]); assert.equal(await go("c", [nf("c")]), false); assert.equal(await go("a", [mod("infos/gocheok_a", { nick: "새닉" })]), true); assert.equal(await go("a", [mod("infos/gocheok_a", { nick: "남" })]), false);
  assert.equal(await go("z", [rm("infos/gocheok_a")]), true);
});
test("후기는 누구나 보고, 가려진 것은 쓴 사람과 운영자만 본다", async () => {
  assert.equal((await fetch(URL_ + "/reviews/gocheok_a", { headers: head("a") })).status, 404); await go("a", [rv("a")]); assert.equal(await list(null, "reviews", ["hidden", false]), 1); assert.equal(await list(null, "reviews"), "막힘");
  await go("z", [mod("reviews/gocheok_a", { hidden: true })]); assert.equal(await list(null, "reviews", ["hidden", false]), 0); assert.equal(await list("a", "reviews", ["uid", "a"]), 1); assert.equal(await list("b", "reviews", ["uid", "a"]), "막힘"); assert.equal(await list("z", "reviews"), 1);
  assert.equal(await go("a", [mod("reviews/gocheok_a", { hidden: false })]), false);
});
test("신고 세 건이면 가려지고, 혼자 여러 번이나 거짓 숫자는 안 된다", async () => {
  await go("a", [rv("a")]); const id = "gocheok_a";
  assert.equal(await go("a", flag("a", "reviews", id, 1)), false); assert.equal(await go("b", flag("b", "reviews", id, 3, true)), false); assert.equal(await go("b", flag("b", "reviews", id, 1, true)), false); assert.equal(await go("b", [flag("b", "reviews", id, 1)[1]]), false); assert.equal(await go("b", [flag("b", "reviews", id, 1)[0]]), false);
  assert.equal(await go("b", flag("b", "reviews", id, 1)), true); assert.equal(await go("b", flag("b", "reviews", id, 2)), false);
  assert.equal(await go("c", flag("c", "reviews", id, 2)), true); assert.equal(await go("d", flag("d", "reviews", id, 3)), false); assert.equal(await go("d", flag("d", "reviews", id, 3, true)), true); assert.equal(await list(null, "reviews", ["hidden", false]), 0);
  assert.equal(await list("b", "reports"), "막힘"); assert.equal(await list("b", "reports", ["uid", "b"]), 1); assert.equal(await list("z", "reports"), 3);
  // 운영자가 괜찮다고 하면 다시 보이고, 또 신고돼도 가려지지 않는다
  assert.equal(await go("z", [mod("reviews/" + id, { flags: 0, hidden: false, checked: true })]), true); await go("owner", [mod("reviews/" + id, { flags: 2 })]); assert.equal(await go("e", flag("e", "reviews", id, 3)), true); assert.equal(await list(null, "reviews", ["hidden", false]), 1);
});
test("사진은 운영자가 확인해야 보인다", async () => {
  assert.equal(await go("x", ph("x")), false); assert.equal(await go("b", ph("a")), false); assert.equal(await go("a", ph("a")), true); assert.equal(await list(null, "photos", ["hidden", false]), 0); assert.equal(await list("a", "photos", ["uid", "a"]), 1); assert.equal(await list("z", "photos", ["wait", true]), 1);
  assert.equal(await go("a", [mod("photos/gocheok_a_0", { hidden: false, wait: false })]), false); assert.equal(await go("a", [mod("thumbs/gocheok_a_0", { hidden: false })]), false);
  assert.equal(await go("z", [mod("photos/gocheok_a_0", { hidden: false, wait: false, flags: 0, checked: false }), mod("thumbs/gocheok_a_0", { hidden: false })]), true); assert.equal(await list(null, "photos", ["hidden", false]), 1); assert.equal(await list(null, "thumbs", ["hidden", false]), 1);
  for (const u of ["b", "c"]) assert.equal(await go(u, flag(u, "photos", "gocheok_a_0", u === "b" ? 1 : 2, false, "face")), true); assert.equal(await go("d", [...flag("d", "photos", "gocheok_a_0", 3, true, "face"), mod("thumbs/gocheok_a_0", { hidden: true })]), true); assert.equal(await list(null, "thumbs", ["hidden", false]), 0);
});
test("사진은 세 장까지, 크기와 처음 상태를 지킨다", async () => {
  await go("a", [rv("a")]); assert.equal(await go("a", [...ph("a", 0), ...ph("a", 1), ...ph("a", 2)]), true); assert.equal(await go("a", ph("a", 3)), false);
  await go("b", [rv("b")]); for (const [m, t] of [[{ data: Buffer.alloc(300001) }], [{ hidden: false }], [{ wait: false }], [{ data: "글자" }], [{}, { data: Buffer.alloc(40001) }], [{}, { hidden: false }], [{}, { c: "other" }]]) assert.equal(await go("b", ph("b", 0, m, t)), false, JSON.stringify([Object.keys(m), t && Object.keys(t)]));
  assert.equal(await go("b", [ph("b")[0]]), false); assert.equal(await go("b", [ph("b")[1]]), false); assert.equal(await go("a", [rm("photos/gocheok_a_0"), rm("thumbs/gocheok_a_0")]), true); assert.equal(await go("b", [rm("photos/gocheok_a_1")]), false);
});
test("운영자가 되거나 회원을 막는 일은 앱에서 할 수 없다", async () => {
  assert.equal(await go("a", [set("admins/a", { x: 1 }, "")]), false); assert.equal(await go("a", [set("banned/b", { x: 1 }, "")]), false); assert.equal(await go("z", [set("banned/b", { x: 1 }, "")]), true); assert.equal(await go("z", [mod("reviews/gocheok_a", { text: "x" })]).catch(() => false), false);
});
test("닉네임을 바꾸면 후기의 닉네임만 따라 바꿀 수 있다", async () => {
  await go("a", [rv("a")]); const at = (await get("reviews/gocheok_a")).at.timestampValue; assert.equal(await go("a", [mod("reviews/gocheok_a", { nick: "새닉" })]), false); await go("owner", [mod("users/a", { nickname: "새닉" })]); assert.equal(await go("a", [mod("reviews/gocheok_a", { nick: "새닉" })]), true); assert.equal((await get("reviews/gocheok_a")).at.timestampValue, at);
});
