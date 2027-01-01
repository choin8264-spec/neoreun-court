// 취소 자리 예보의 기록. 새 자리가 "언제 났는지"만 코트와 날짜별로 작게 쌓는다. 사이트를 따로 읽지 않고 10분 확인 결과를 다시 쓴다.
// 기관마다 src/record.config.json에서 켠다. 끄면 다음 확인 때 그 기관의 기록과 화면 안내를 모두 지운다.
// 남기는 것: 날짜마다 지켜본 시간(분)과, 코트마다 자리가 난 때(며칠 전 × 아침·낮·저녁) 표시. 자리의 시간, 코트 번호, 주소는 남기지 않는다.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { key, opened } from "./diff.mjs";

export const RULE = {
  gap: 40,       // 두 확인 사이가 이보다 길면(분) 그 사이의 변화는 세지 않는다
  court: 4,      // 한 코트에 한꺼번에 이만큼 열리면 예약 오픈으로 본다
  source: 10,    // 한 기관에 한꺼번에 이만큼 열려도 예약 오픈으로 본다
  back: 3,       // 사라졌다가 이 시간 안에 다시 보인 자리는 결제하지 않은 예약이나 읽기 오류로 본다
  leads: 4,      // 당일, 전날, 이틀 전, 사흘 전까지만 센다
  watched: 120,  // 여섯 시간 가운데 이만큼(분) 지켜본 때만 하루로 친다. 부천은 자주 읽지 못해 절반쯤만 지켜본다. 덜 지켜본 날은 자리를 놓칠 뿐 더 세지는 않는다
  keep: 56,      // 기록은 8주만 남긴다
  days: 28,      // 이만큼 지켜본 뒤에 보여 준다. 모든 요일이 네 번씩 들어간다
  hits: 10, rate: 1 / 3 // "자주"라고 말하려면 10일 이상, 그리고 지켜본 날의 3분의 1 이상
};
const DAY = 864e5, MIN = 6e4, kst = t => new Date(+t + 9 * 36e5).toISOString(), COVERS = { gmuc: ["gm-city"] };
const BANDS = ["am", "pm", "eve"], bandAt = t => Math.floor(kst(t).slice(11, 13) / 6) - 1; // 자정부터 6시까지는 -1
const short = x => createHash("sha256").update(key(x)).digest("base64url").slice(0, 10);

// rec: { 기관: { days: { 날짜: [아침, 낮, 저녁 분] }, hits: { 코트: { 날짜: 비트 } }, gone: { 자리: 사라진 시각 } } }
// old는 지난번 live, next는 이번에 읽은 결과다. 켜지 않은 기관은 결과에 넣지 않으므로 그대로 지워진다
export function record(rec, old, next, on, now) {
  const out = {}, floor = kst(now - RULE.keep * DAY).slice(0, 10), recent = o => Object.fromEntries(Object.entries(o || {}).filter(([d]) => d > floor));
  for (const k of Object.keys(on).filter(k => on[k] === true)) {
    const r = rec?.[k], s = out[k] = { days: recent(r?.days), hits: Object.fromEntries(Object.entries(r?.hits || {}).map(([c, h]) => [c, recent(h)]).filter(([, h]) => Object.keys(h).length)), gone: Object.fromEntries(Object.entries(r?.gone || {}).filter(([, t]) => now - t < RULE.back * 36e5)) };
    const p = old?.[k], n = next[k]; if (!n?.ok || !p?.items) continue;
    const has = new Set(n.items.filter(x => x.s === "open").map(short)), back = new Set(Object.keys(s.gone));
    for (const x of p.items) if (x.s === "open" && x.d && !has.has(short(x))) s.gone[short(x)] ??= +now;
    for (const h of has) delete s.gone[h];
    // 광명은 접수 기간이 아닐 때도 빈 목록으로 읽히므로, 빈 목록 다음에 생긴 날은 접수 시작으로 보고 세지 않는다
    // 지난번에 읽지 못했거나 오래 비었으면 언제 난 자리인지 알 수 없다. 이번 결과는 다음 비교의 기준으로만 쓴다
    const at = new Date(n.at), gap = (at - new Date(p.at)) / MIN, band = bandAt(at); if (!p.ok || (k in COVERS && !p.items.length) || !(gap > 0 && gap <= RULE.gap) || band < 0) continue;
    const today = kst(at).slice(0, 10), clock = kst(at).slice(11, 16); (s.days[today] ||= [0, 0, 0])[band] += Math.round(gap);
    const fresh = opened(p, n).filter(x => x.d); if (fresh.length >= RULE.source) continue;
    for (const [c, list] of Map.groupBy(fresh, x => x.c)) if (list.length < RULE.court && (!p.covers || p.covers.includes(c))) for (const x of list) {
      const lead = Math.round((new Date(x.d) - new Date(today)) / DAY);
      if (lead < 0 || lead >= RULE.leads || back.has(short(x)) || (!lead && x.t && x.t <= clock)) continue;
      const h = s.hits[c] ||= {}; h[today] |= 1 << (lead * 3 + band);
    }
  }
  return out;
}
// 화면에 보낼 것만 뽑는다. 모으는 중 { wait: 지켜본 날 }, 뚜렷한 때가 없음 { of }, 자주 나는 때 { lead, band, hit, of }
export function odds(rec, live, now) {
  const out = {}, today = kst(now).slice(0, 10);
  for (const [k, s] of Object.entries(rec)) {
    const seen = BANDS.map((_, b) => Object.keys(s.days).filter(d => d < today && s.days[d][b] >= RULE.watched)), least = Math.min(...seen.map(x => x.length));
    for (const c of live[k]?.covers || COVERS[k] || []) {
      let best = null;
      seen.forEach((days, b) => { if (days.length >= RULE.days) for (let lead = 0; lead < RULE.leads; lead++) {
        const hit = days.filter(d => s.hits[c]?.[d] >> (lead * 3 + b) & 1).length;
        if (hit >= RULE.hits && hit / days.length >= RULE.rate && (!best || hit / days.length > best.hit / best.of)) best = { lead, band: BANDS[b], hit, of: days.length };
      } });
      out[c] = best || (least >= RULE.days ? { of: least } : { wait: least });
    }
  }
  return out;
}
// 기록 파일을 읽어 고쳐 쓰고 화면에 보낼 것을 돌려준다. state는 받아 온 결과(HTTP 상태)다.
// 이전 기록을 받지 못했으면 덮어쓰지 않도록 파일을 만들지 않고, 화면 안내는 켜진 기관의 이전 것을 남긴다
export async function keep(file, state, old, next, live, now) {
  const on = JSON.parse(await readFile(new URL("record.config.json", import.meta.url), "utf8")), any = Object.values(on).includes(true);
  if (state === "404" && !any) return {};
  try {
    if (!["200", "404"].includes(state)) throw new Error("HTTP " + state);
    const was = state === "200" ? await readFile(file, "utf8") : "", rec = record(was ? JSON.parse(was) : {}, old.live, next, on, now), text = JSON.stringify(rec);
    if (text !== was) await writeFile(file + ".new", text); return odds(rec, live, now);
  } catch (e) {
    if (state) console.log("::warning::취소 자리 기록을 이번에는 건너뜀: " + e.message);
    const mine = new Set(Object.keys(on).filter(k => on[k] === true).flatMap(k => live[k]?.covers || COVERS[k] || [])); return Object.fromEntries(Object.entries(old.odds || {}).filter(([c]) => mine.has(c)));
  }
}
