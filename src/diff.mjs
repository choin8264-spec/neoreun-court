// 이전 수집과 새 수집을 비교해 "새로 열린 코트"를 뽑고, 즐겨찾기와 내 조건에 맞는 것을 골라냅니다.
// node src/diff.mjs 이전폴더 새폴더 prefs.json feed.json  → feed.json 갱신, 알릴 항목은 표준출력
import "../public/when.js";
import { readFile, writeFile } from "node:fs/promises";

export const key = x => x.u + "|" + (x.d || "") + "|" + (x.t || "");
export function opened(prev, next) {
  if (!prev?.ok || !next?.ok) return [];
  const had = new Set(prev.items.filter(x => x.s === "open").map(key)), last = prev.until || prev.items.map(x => x.d || "").sort().at(-1) || "";
  // 날짜가 하루 밀려 달력 끝에 새 날이 생긴 것은 취소표가 아니므로 제외. until이 있으면 다 찬 코트의 첫 취소 자리도 잡는다
  return next.items.filter(x => x.s === "open" && !had.has(key(x)) && !(x.d && x.d > last));
}
// 맞춤 알림을 정한 코트는 그 요일과 시간만, 정하지 않은 즐겨찾기는 전부
export function wanted(items, prefs, now) {
  const c = prefs.cond;
  return items.filter(x => (prefs.alerts?.[x.c] ? WHEN.ruleMatch(x, prefs.alerts[x.c], now) : (prefs.fav || []).includes(x.c)) || (c?.on && WHEN.condMatch(x, c, now)));
}
export function feedOf(old, items, at) {
  const fresh = items.map(({ c, n, place, area, free, d, t, e, from, to, u }) => Object.fromEntries(Object.entries({ c, n, place, area, free, d, t, e, from, to, u, at }).filter(([, v]) => v)));
  const seen = new Set(fresh.map(key)), limit = new Date(new Date(at) - 7 * 864e5).toISOString();
  return { items: [...fresh, ...(old?.items || []).filter(x => !seen.has(key(x)) && x.at > limit)].slice(0, 200) };
}
if (process.argv[1]?.endsWith("diff.mjs")) {
  const [, , a, b, pf, ff] = process.argv, J = async p => { try { return JSON.parse(await readFile(p, "utf8")); } catch { return null; } };
  const prefs = await J(pf) || {}, all = [];
  for (const k of ["seoul", "gmuc", "bucheon", "gangseo", "guro"]) all.push(...opened(await J(`${a}/${k}.json`), await J(`${b}/${k}.json`)));
  await writeFile(ff, JSON.stringify(feedOf(await J(ff), all, new Date().toISOString())));
  console.log(JSON.stringify({ opened: all.length, alert: wanted(all, prefs) }, null, 1));
}
