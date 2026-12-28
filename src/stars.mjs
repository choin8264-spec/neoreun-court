// 목록 카드에 보여 줄 코트별 별점. 휴대폰마다 후기를 모두 읽지 않게 세 시간에 한 번 여기서 모아 live.json에 넣는다
// { at, m: { 코트번호: [평균, 후기 수] } }. 회원 번호나 닉네임은 넣지 않는다
export const STARS_EVERY = 3 * 36e5;
export function average(rows) {
  const by = {};
  for (const r of rows) if (r.c && r.stars >= 1 && r.stars <= 5) { const g = by[r.c] ||= [0, 0]; g[0] += r.stars; g[1]++; }
  return Object.fromEntries(Object.entries(by).map(([c, [sum, n]]) => [c, [Math.round(sum / n * 10) / 10, n]]));
}
export async function stars(db, old, now = new Date()) {
  if (old?.at && now - new Date(old.at) < STARS_EVERY) return old;
  return { at: now.toISOString(), m: average(await db.find("reviews", [["hidden", "EQUAL", false]], 5000)) };
}
