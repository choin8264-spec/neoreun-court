// GitHub Actions에서 10분마다 한 번 실행합니다: node src/tick.mjs 자료폴더
// 이전 자료와 비교해 새로 난 자리를 찾고, 고른 코트의 것만 휴대폰(ntfy)으로 보냅니다.
// 기록은 누구나 볼 수 있으므로 어떤 코트를 골랐는지, 무엇을 보냈는지는 적지 않습니다.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { collect } from "./collect.mjs";
import { opened, wanted, feedOf } from "./diff.mjs";

const HOUR = 36e5, WD = "일월화수목금토";
const day = d => { const [y, m, n] = d.split("-").map(Number); return `${m}/${n}(${WD[new Date(Date.UTC(y, m - 1, n)).getUTCDay()]})`; };

// 이번에 읽지 못한 곳은 이전 자료를 남기고 ok를 끈다. 3시간이 지난 자료와는 비교하지 않는다
export function merge(old, next, now) {
  const live = {}, news = [];
  for (const [k, n] of Object.entries(next)) {
    const p = old[k];
    if (!n.ok) { live[k] = p?.items ? { ...p, ok: false, err: n.err } : n; continue; }
    live[k] = n;
    if (p?.items && p.at && now - new Date(p.at) < 3 * HOUR) news.push(...opened({ ...p, ok: true }, n));
  }
  return { live, news };
}

// 코트마다 알림 하나. 한꺼번에 많이 열려도 휴대폰이 계속 울리지 않게 한다
export function messages(items) {
  const by = Map.groupBy(items, x => x.c);
  return [...by.values()].slice(0, 5).map(list => {
    const when = x => [x.d ? day(x.d) : "", x.t ? x.t + (x.e ? "~" + x.e : "") : ""].filter(Boolean).join(" ") || x.n;
    const s = [...new Set(list.sort((a, b) => ((a.d || "") + (a.t || "")).localeCompare((b.d || "") + (b.t || ""))).map(when))], name = list[0].free ? list[0].n.replace(/ \S*코트( \S)?$| [A-Z\d]+$/, "") : list[0].place || list[0].n;
    return { title: `${name} ${list[0].d ? "자리 났어요" : "접수 열렸어요"}`, message: s.slice(0, 6).join("\n") + (s.length > 6 ? `\n외 ${s.length - 6}개` : ""), click: list[0].u };
  });
}
export const TEST = { title: "너른코트 시험 알림", message: "이 알림이 보이면 휴대폰 연결이 끝났어요." };
export const quiet = now => { const h = (now.getUTCHours() + 9) % 24; return h >= 23 || h < 7; };

// 토큰은 없어도 됩니다. ntfy가 접속 횟수 제한으로 거절할 때 무료 계정의 토큰을 넣습니다
export async function push(list, topic, token = "", send = fetch) {
  let failed = 0;
  for (const m of list) { try { const r = await send("https://ntfy.sh/", { method: "POST", headers: token ? { authorization: "Bearer " + token } : {}, body: JSON.stringify({ topic, tags: ["tennis"], priority: 4, ...m }), signal: AbortSignal.timeout(15000) }); if (!r.ok) failed++; } catch { failed++; } }
  return failed;
}

if (process.argv[1]?.endsWith("tick.mjs")) {
  const dir = process.argv[2] || "data", file = dir + "/live.json", now = new Date(), { NTFY_TOPIC, NTFY_TOKEN, ALERTS, SEOUL_API_KEY, TEST_PUSH } = process.env;
  let old = {}, prefs = null;
  try { old = JSON.parse(await readFile(file, "utf8")); } catch { console.log("이전 자료 없음. 이번에는 비교하지 않습니다."); }
  if (ALERTS) try { prefs = JSON.parse(ALERTS); } catch { console.log("::warning::ALERTS의 모양이 잘못됐습니다. 앱에서 다시 복사해 주세요."); }
  // 직접 실행하면 시험 알림을 하나 보낸다. 조용한 시간에도 보낸다
  if (TEST_PUSH === "true") {
    if (!NTFY_TOPIC) console.log("::warning::NTFY_TOPIC이 비어 있어 시험 알림을 보내지 못했습니다.");
    else console.log(await push([TEST], NTFY_TOPIC, NTFY_TOKEN) ? "::warning::시험 알림을 보내지 못했습니다." : "시험 알림을 보냈습니다.");
    if (!prefs) console.log("::warning::ALERTS가 비어 있어 자리가 나도 알림을 보내지 않습니다.");
  }
  const next = await collect(); if (!SEOUL_API_KEY) delete next.seoul;
  const { live, news } = merge(old.live || {}, next, now);
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify({ at: now.toISOString(), live, feed: feedOf({ items: old.feed || [] }, news, now.toISOString()).items }));
  for (const [k, v] of Object.entries(live)) console.log(k, v.ok ? v.items.length + "건" : "::warning::" + k + " 읽지 못함: " + v.err);
  if (NTFY_TOPIC && prefs && !quiet(now)) { const failed = await push(messages(wanted(news, prefs, now)), NTFY_TOPIC, NTFY_TOKEN); if (failed) console.log("::warning::알림을 보내지 못한 것이 있습니다."); }
  if (!Object.values(live).some(v => v.ok)) process.exitCode = 1;
}
