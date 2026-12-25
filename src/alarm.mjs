// 앱에서 켠 알림 보내기. 새로 난 자리를 구독마다 정한 코트, 요일, 시간대와 맞춰 봅니다.
import "../public/when.js";
import { newKeys, sendPush } from "./webpush.mjs";

const WD = "일월화수목금토";
const day = d => { const [y, m, n] = d.split("-").map(Number); return `${m}/${n}(${WD[new Date(Date.UTC(y, m - 1, n)).getUTCDay()]})`; };
// 같은 코트의 자리 여러 개를 알림 하나의 제목과 글로 만든다
export function note(list) {
  const when = x => [x.d ? day(x.d) : "", x.t ? x.t + (x.e ? "~" + x.e : "") : ""].filter(Boolean).join(" ") || x.n;
  const all = [...list].sort((a, b) => ((a.d || "") + (a.t || "")).localeCompare((b.d || "") + (b.t || ""))), s = [...new Set(all.map(when))], x = all[0], name = x.free ? x.n.replace(/ \S*코트( \S)?$| [A-Z\d]+$/, "") : x.place || x.n;
  return { title: `${name} ${x.d ? "자리 났어요" : "접수 열렸어요"}`, message: s.slice(0, 6).join("\n") + (s.length > 6 ? `\n외 ${s.length - 6}개` : ""), url: x.u };
}

// 구독에 적힌 규칙은 누구나 쓸 수 있는 글이라, 모양이 맞는 것만 남긴다
export function rulesOf(s) {
  let r; try { r = JSON.parse(s.rules); } catch { return {}; } if (!r || typeof r !== "object") return {};
  const nums = v => Array.isArray(v) ? v.filter(d => Number.isInteger(d) && d >= 0 && d < 7) : [], times = v => Array.isArray(v) ? v.filter(t => ["am", "pm", "eve"].includes(t)) : [];
  return Object.fromEntries((Array.isArray(s.courts) ? s.courts : []).filter(c => Object.hasOwn(r, c)).slice(0, 30).map(c => [c, { days: nums(r[c]?.days), times: times(r[c]?.times) }]));
}
export const MAX_EACH = 4; // 한 사람에게 한 번에 보내는 알림 수. 나머지는 앱의 받은 알림에서 본다
export function lettersFor(s, news, now) {
  const rules = rulesOf(s), by = new Map();
  for (const x of news) if (rules[x.c] && WHEN.ruleMatch(x, rules[x.c], now)) by.has(x.c) ? by.get(x.c).push(x) : by.set(x.c, [x]);
  return [...by].slice(0, MAX_EACH).map(([c, list]) => { const n = note(list); return { title: n.title, body: n.message, url: /^https:\/\//.test(n.url || "") ? n.url : "", tag: "court-" + c }; });
}
export const HELLO = { title: "휴대폰 알림이 연결됐어요", body: "고른 코트에 자리가 나면 이렇게 알려 드려요.", url: "", tag: "hello" };

export async function vapidKeys(db) {
  const have = await db.get("server/vapid"); if (have?.pub && have.priv) return have;
  const made = newKeys();
  try { await db.create("server/vapid", made); return made; } catch (e) { const again = await db.get("server/vapid"); if (again?.pub) return again; throw e; }
}
// 새 자리와 맞는 구독, 방금 켠 구독만 읽는다. 그래야 무료 읽기 횟수 안에서 많은 사람이 쓸 수 있다
export async function alarm(db, news, { keys, sub, now = new Date(), send = fetch }) {
  const subs = new Map(), ids = [...new Set(news.map(x => x.c).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 30) for (const s of await db.find("push", [["courts", "ARRAY_CONTAINS_ANY", ids.slice(i, i + 30)]], 3000)) subs.set(s.id, s);
  for (const s of await db.find("push", [["hi", "EQUAL", true]], 100)) subs.set(s.id, s);
  const all = [...subs.values()], gone = [], greeted = [], n = { people: 0, sent: 0, failed: 0 };
  const one = async s => {
    const mail = [...(s.hi === true ? [HELLO] : []), ...lettersFor(s, news, now)]; let ok = 0;
    for (const m of mail) { const r = await sendPush(s, m, keys, sub, send); if (r === "gone") { gone.push("push/" + s.id); return; } r === "ok" ? ok++ : n.failed++; }
    if (ok) { n.people++; n.sent += ok; if (s.hi === true) greeted.push(["push/" + s.id, { hi: false }]); }
  };
  for (let i = 0; i < all.length; i += 25) await Promise.all(all.slice(i, i + 25).map(one));
  await db.write({ remove: gone, patch: greeted });
  return { ...n, gone: gone.length };
}
// 앱을 1년 동안 한 번도 열지 않은 구독은 지운다 (처리방침에 적은 기간)
export async function forget(db, now = new Date()) {
  const old = await db.find("push", [["at", "LESS_THAN", new Date(now - 365 * 864e5)]], 400); if (old.length) await db.write({ remove: old.map(s => "push/" + s.id) }); return old.length;
}
