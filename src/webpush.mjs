// 휴대폰으로 바로 보내는 웹 푸시. 내용은 받는 브라우저만 풀 수 있게 암호화합니다 (RFC 8291, 8188, 8292).
import { createCipheriv, createECDH, createPrivateKey, createSign, hkdfSync, randomBytes } from "node:crypto";

const un = s => Buffer.from(s, "base64url"), hk = (key, salt, info, n) => Buffer.from(hkdfSync("sha256", key, salt, info, n));
// 구독 주소는 누구나 적어 넣을 수 있으므로 브라우저 회사의 알림 서버로만 보낸다. firebase/firestore.rules의 목록과 같아야 한다
export const HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;

// 비밀 열쇠는 앞자리가 0이면 32바이트보다 짧게 나오므로 바이트로 채운다
export function newKeys() { const e = createECDH("prime256v1"); e.generateKeys(); return { pub: e.getPublicKey("base64url"), priv: Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32).toString("base64url") }; }

export function encrypt(text, { p256dh, auth }, salt = randomBytes(16), priv) {
  const me = createECDH("prime256v1"); if (priv) me.setPrivateKey(un(priv)); else me.generateKeys();
  const mine = me.getPublicKey(), theirs = un(p256dh), ikm = hk(me.computeSecret(theirs), un(auth), Buffer.concat([Buffer.from("WebPush: info\0"), theirs, mine]), 32);
  const c = createCipheriv("aes-128-gcm", hk(ikm, salt, "Content-Encoding: aes128gcm\0", 16), hk(ikm, salt, "Content-Encoding: nonce\0", 12)), size = Buffer.alloc(4); size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, c.update(text), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
}
export function vapid(endpoint, keys, sub, now = Date.now()) {
  const p = un(keys.pub), key = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: keys.priv, x: p.subarray(1, 33).toString("base64url"), y: p.subarray(33).toString("base64url") } });
  const body = [{ typ: "JWT", alg: "ES256" }, { aud: new URL(endpoint).origin, exp: Math.floor(now / 1e3) + 12 * 3600, sub }].map(x => Buffer.from(JSON.stringify(x)).toString("base64url")).join(".");
  return `vapid t=${body}.${createSign("SHA256").update(body).sign({ key, dsaEncoding: "ieee-p1363" }, "base64url")}, k=${keys.pub}`;
}
// "ok", "gone"(구독이 끝나 지워도 됨), "fail"
export async function sendPush(s, msg, keys, sub, send = fetch) {
  if (!HOSTS.test(s.endpoint || "")) return "gone";
  let body; try { body = encrypt(JSON.stringify(msg), s); } catch { return "gone"; } // 열쇠가 엉터리인 구독
  try {
    const r = await send(s.endpoint, { method: "POST", redirect: "error", headers: { authorization: vapid(s.endpoint, keys, sub), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "3600", urgency: "high" }, body, signal: AbortSignal.timeout(15000) });
    return r.ok ? "ok" : r.status === 404 || r.status === 410 ? "gone" : "fail";
  } catch { return "fail"; }
}
