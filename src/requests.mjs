// 앱의 "찾으시는 코트가 없나요?"로 온 요청을 저장소 이슈로 옮깁니다. ntfy는 글을 12시간만 두기 때문입니다.
// 누구나 보낼 수 있는 글이라 길이와 개수를 제한하고, 내용은 꾸밈없이 글자로만 적습니다.
export const TOPIC = "neoreun-court-requests"; // public/app.js의 REQUESTS와 같아야 한다
const MAX_RUN = 5, MAX_OPEN = 60;
const plain = (s, n) => String(s || "").replace(/[\u0000-\u001f\u007f`<>@#[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

export function parse(text) {
  return text.split("\n").filter(Boolean).flatMap(l => { try { const m = JSON.parse(l); return m.event === "message" && /^코트 요청: /.test(m.title || "") ? [m] : []; } catch { return []; } })
    .map(m => ({ id: String(m.id), name: plain(m.title.slice(7), 60), lines: String(m.message || "").split("\n").slice(0, 3).map(x => plain(x, 300)).filter(Boolean) })).filter(x => x.name);
}
export async function requests({ since, token, repo, call = fetch }) {
  const r = await call(`https://ntfy.sh/${TOPIC}/json?poll=1&since=${/^[A-Za-z0-9]{6,20}$/.test(since || "") ? since : "12h"}`, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error("ntfy HTTP " + r.status);
  const list = parse(await r.text()); if (!list.length) return { since: since || "", made: 0 };
  const api = `https://api.github.com/repos/${repo}/issues`, headers = { authorization: "Bearer " + token, accept: "application/vnd.github+json" };
  const o = await call(`${api}?state=open&per_page=100`, { headers, signal: AbortSignal.timeout(15000) }); if (!o.ok) throw new Error("이슈 목록 HTTP " + o.status);
  const have = new Set((await o.json()).map(x => x.title)); let made = 0, last = since || "";
  for (const x of list) {
    const title = "코트 요청: " + x.name;
    if (!have.has(title)) {
      if (made >= MAX_RUN || have.size >= MAX_OPEN) break; // 남은 것은 다음 실행에서 이어 간다
      const p = await call(api, { method: "POST", headers, body: JSON.stringify({ title, body: "앱에서 온 요청입니다. 내용은 확인되지 않았습니다.\n\n```\n" + (x.lines.join("\n") || "추가 정보 없음") + "\n```" }), signal: AbortSignal.timeout(15000) });
      if (!p.ok) throw new Error("이슈 만들기 HTTP " + p.status); have.add(title); made++;
    }
    last = x.id;
  }
  return { since: last, made };
}
