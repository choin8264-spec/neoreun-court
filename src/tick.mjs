// GitHub Actions에서 10분마다 한 번 실행합니다: node src/tick.mjs 자료폴더
// 이전 자료와 비교해 새로 난 자리를 찾고, 코트와 요일·시간대마다 따로 있는 ntfy 주제로 보냅니다.
// 받을 코트는 쓰는 사람이 자기 휴대폰에서 고르므로, 누가 무엇을 받는지는 여기에 남지 않습니다.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { collect } from "./collect.mjs";
import { opened, feedOf } from "./diff.mjs"; // public/when.js(WHEN)도 함께 불러온다
import { weather } from "./weather.mjs";
import { requests } from "./requests.mjs";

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

// 코트마다 전체 주제 하나와 요일·시간대 주제(예: neoreun-court-gocheok-sat-am)가 있다. 이름은 public/when.js에서 만든다
const { topicOf, slotKeys } = WHEN;
// 주제마다 알림 하나. 한꺼번에 많이 열려도 휴대폰이 계속 울리지 않게 한다. 횟수 제한에 걸릴 때를 생각해 넓은 주제부터 보낸다
export function messages(items) {
  const by = new Map();
  for (const x of items) if (topicOf(x.c)) for (const k of slotKeys(x)) { const t = topicOf(x.c, k); by.has(t) ? by.get(t).list.push(x) : by.set(t, { k, list: [x] }); }
  const rank = k => k === "all" ? 0 : /^w[de]-/.test(k) ? 1 : 2;
  return [...by].sort((a, b) => rank(a[1].k) - rank(b[1].k)).map(([topic, { list }]) => {
    const when = x => [x.d ? day(x.d) : "", x.t ? x.t + (x.e ? "~" + x.e : "") : ""].filter(Boolean).join(" ") || x.n;
    const s = [...new Set(list.sort((a, b) => ((a.d || "") + (a.t || "")).localeCompare((b.d || "") + (b.t || ""))).map(when))], name = list[0].free ? list[0].n.replace(/ \S*코트( \S)?$| [A-Z\d]+$/, "") : list[0].place || list[0].n;
    return { topic, title: `${name} ${list[0].d ? "자리 났어요" : "접수 열렸어요"}`, message: s.slice(0, 6).join("\n") + (s.length > 6 ? `\n외 ${s.length - 6}개` : ""), click: list[0].u };
  });
}
// ntfy는 한 번에 60개쯤까지만 받는다. 넘치면 좁은 주제부터 다음으로 미루지 않고 뺀다
export const MAX_PUSH = 55;
export const TEST = { topic: topicOf("test"), title: "너른코트 시험 알림", message: "이 알림이 보이면 휴대폰 연결이 끝났어요." };
export const quiet = now => { const h = (now.getUTCHours() + 9) % 24; return h >= 23 || h < 7; };

// 토큰은 없어도 됩니다. ntfy가 접속 횟수 제한으로 거절할 때 무료 계정의 토큰을 넣습니다
export async function push(list, token = "", send = fetch) {
  let failed = 0;
  for (const m of list) { try { const r = await send("https://ntfy.sh/", { method: "POST", headers: token ? { authorization: "Bearer " + token } : {}, body: JSON.stringify({ tags: ["tennis"], priority: 4, ...m }), signal: AbortSignal.timeout(15000) }); if (!r.ok) failed++; } catch { failed++; } }
  return failed;
}

if (process.argv[1]?.endsWith("tick.mjs")) {
  const dir = process.argv[2] || "data", file = dir + "/live.json", now = new Date(), { NTFY_TOKEN, SEOUL_API_KEY, TEST_PUSH } = process.env;
  let old = {};
  try { old = JSON.parse(await readFile(file, "utf8")); } catch { console.log("이전 자료 없음. 이번에는 비교하지 않습니다."); }
  // 직접 실행하면 시험 알림을 하나 보낸다. 조용한 시간에도 보낸다
  if (TEST_PUSH === "true") console.log(await push([TEST], NTFY_TOKEN) ? "::warning::시험 알림을 보내지 못했습니다." : "시험 알림을 보냈습니다.");
  const next = await collect(); if (!SEOUL_API_KEY) delete next.seoul;
  const { live, news } = merge(old.live || {}, next, now);
  // 날씨는 한 시간에 한 번만 새로 받는다. 받지 못하면 이전 예보를 남기고, 오래된 예보는 앱이 숨긴다
  let sky = old.weather || null;
  if (!sky || now - new Date(sky.at) > 55 * 6e4) try { sky = await weather(now); console.log("날씨", Object.keys(sky.pts).length + "곳"); } catch (e) { console.log("::warning::날씨를 받지 못함: " + e.message); }
  // 사용자가 알려 준 코트를 저장소 이슈로 옮긴다. 실패해도 빈자리 확인은 계속한다
  let asked = old.asked || "";
  if (process.env.GH_TOKEN && process.env.GITHUB_REPOSITORY) try { const q = await requests({ since: asked, token: process.env.GH_TOKEN, repo: process.env.GITHUB_REPOSITORY }); asked = q.since; if (q.made) console.log("새 코트 요청", q.made + "건"); } catch (e) { console.log("::warning::코트 요청을 옮기지 못함: " + e.message); }
  await mkdir(dir, { recursive: true });
  await writeFile(file, JSON.stringify({ at: now.toISOString(), live, weather: sky, asked, feed: feedOf({ items: old.feed || [] }, news, now.toISOString()).items }));
  for (const [k, v] of Object.entries(live)) console.log(k, v.ok ? v.items.length + "건" : "::warning::" + k + " 읽지 못함: " + v.err);
  if (news.length && !quiet(now)) { const all = messages(news), failed = await push(all.slice(0, MAX_PUSH), NTFY_TOKEN); if (all.length > MAX_PUSH) console.log(`::warning::한 번에 보낼 수 있는 수를 넘어 알림 ${all.length - MAX_PUSH}개를 뺐습니다.`); if (failed) console.log("::warning::알림 " + failed + "개를 보내지 못했습니다."); }
  if (!Object.values(live).some(v => v.ok)) process.exitCode = 1;
}
