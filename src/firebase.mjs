// Firebase와 이야기하는 부분. 라이브러리 없이 REST로만 씁니다.
// 서비스 계정 키는 GitHub Secrets의 FIREBASE_SERVICE_ACCOUNT에만 두고, 여기서는 환경 변수로 받습니다.
import { createSign } from "node:crypto";

const b64 = v => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const SCOPE = "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase https://www.googleapis.com/auth/cloud-platform";

export function account(text) {
  let a; try { a = JSON.parse(text); } catch { throw new Error("FIREBASE_SERVICE_ACCOUNT가 JSON이 아닙니다. 내려받은 파일의 내용을 { 부터 } 까지 모두 넣었는지 확인하세요."); }
  if (!a.project_id || !a.client_email || !a.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT에 필요한 값이 없습니다. 서비스 계정 키 파일이 맞는지 확인하세요.");
  return a;
}
async function tokenOf(a, call, now = Date.now()) {
  const iat = Math.floor(now / 1e3), body = b64({ alg: "RS256", typ: "JWT" }) + "." + b64({ iss: a.client_email, scope: SCOPE, aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 });
  const r = await call("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: body + "." + createSign("RSA-SHA256").update(body).sign(a.private_key, "base64url") }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("Firebase 로그인 HTTP " + r.status); return (await r.json()).access_token;
}

// Firestore 값 바꾸기
const enc = v => v === null ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : typeof v === "number" ? { doubleValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === "object" ? { mapValue: { fields: fields(v) } } : { stringValue: String(v) };
export const fields = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const dec = v => "integerValue" in v ? +v.integerValue : "arrayValue" in v ? (v.arrayValue.values || []).map(dec) : "mapValue" in v ? plain(v.mapValue.fields) : Object.values(v)[0];
export const plain = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, dec(v)]));

// FIRESTORE_EMULATOR_HOST가 있으면 시험용 에뮬레이터를 쓴다
export async function connect(a, call = fetch) {
  const emu = process.env.FIRESTORE_EMULATOR_HOST, token = emu ? "owner" : await tokenOf(a, call), P = "projects/" + a.project_id, root = P + "/databases/(default)/documents", base = (emu ? "http://" + emu : "https://firestore.googleapis.com") + "/v1/";
  const ask = async (url, method = "GET", body) => {
    const r = await call(url, { method, headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    if (r.status === 404 && method === "GET") return null;
    if (!r.ok) throw Object.assign(new Error(`Firebase HTTP ${r.status}: ${(await r.text()).replace(/\s+/g, " ").slice(0, 200)}`), { status: r.status });
    return r.json();
  };
  const row = d => ({ id: d.name.split("/").at(-1), ...plain(d.fields) });
  return {
    ask, project: a.project_id,
    async get(path) { const d = await ask(base + root + "/" + path); return d && row(d); },
    create: (path, data) => ask(`${base}${root}/${path}?currentDocument.exists=false`, "PATCH", { fields: fields(data) }),
    // where: [[칸, 비교, 값], ...]. 칸이 여럿이어도 색인을 따로 만들 필요가 없는 조건만 쓴다
    async find(col, where, limit = 500) {
      const fs = where.map(([f, op, v]) => ({ fieldFilter: { field: { fieldPath: f }, op, value: enc(v) } }));
      const r = await ask(`${base}${root}:runQuery`, "POST", { structuredQuery: { from: [{ collectionId: col }], where: fs.length > 1 ? { compositeFilter: { op: "AND", filters: fs } } : fs[0], limit } });
      return r.filter(x => x.document).map(x => row(x.document));
    },
    // 지우기와 한두 칸 고치기를 한 번에. 그사이 지워진 문서는 되살리지 않는다
    async write({ remove = [], patch = [] }) {
      const ws = [...remove.map(p => ({ delete: `${root}/${p}` })), ...patch.map(([p, data]) => ({ update: { name: `${root}/${p}`, fields: fields(data) }, updateMask: { fieldPaths: Object.keys(data) }, currentDocument: { exists: true } }))];
      for (let i = 0; i < ws.length; i += 400) await ask(`${base}${root}:batchWrite`, "POST", { writes: ws.slice(i, i + 400) });
    }
  };
}

// 처리방침에 서울에 보관한다고 적었으므로, 데이터베이스가 다른 곳에 있으면 켜지 않는다
export async function inSeoul(db) {
  const d = await db.ask(`https://firestore.googleapis.com/v1/projects/${db.project}/databases/(default)`); if (!d) throw new Error("Firestore 데이터베이스가 아직 없습니다.");
  if (d.locationId !== "asia-northeast3") throw new Error(`Firestore 위치가 서울이 아닙니다(${d.locationId}). 지우고 asia-northeast3로 다시 만들어야 합니다.`);
}
// 보안 규칙 올리기. src/tick.mjs가 firebase/firestore.rules의 내용이 바뀌었을 때 부른다
export async function release(db, content) {
  const api = "https://firebaserules.googleapis.com/v1/projects/" + db.project, name = `projects/${db.project}/releases/cloud.firestore`;
  const set = await db.ask(api + "/rulesets", "POST", { source: { files: [{ name: "firestore.rules", content }] } });
  if (await db.ask(api + "/releases/cloud.firestore")) await db.ask(api + "/releases/cloud.firestore", "PATCH", { release: { name, rulesetName: set.name } });
  else await db.ask(api + "/releases", "POST", { name, rulesetName: set.name });
  return set.name;
}
