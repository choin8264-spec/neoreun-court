// 같이 치기: 빈자리 몇 개를 골라 링크로 보내면 친구들이 되는 시간을 누른다. 가입이 필요 없고 앱(app.js)과 따로 돈다.
// 주소: play.html 만들기, play.html?s=코트|날짜|시각,… 골라 둔 채로 만들기, play.html?c=코트 그 코트부터, play.html#약속번호 답하기
{
const { MAX, key, pack, unpack, at, endOf, seat, vacancies, best } = PLAY, { ymd, parseDay, isOff } = WHEN;
const app = document.querySelector("#app"), meta = n => document.querySelector(`meta[name="baro:${n}"]`)?.content || "";
const PROJECT = meta("play"), FROM = meta("play-from"), DATA = meta("data") || "/api/live", POLICY = meta("policy"), HOST = meta("play-host") || "https://firestore.googleapis.com";
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), WD = "일월화수목금토", BRAND = "너른코트";
const dayText = d => { const p = parseDay(d); return `${p.getMonth() + 1}월 ${p.getDate()}일 (${WD[p.getDay()]})`; }, timeText = s => s.t + (s.e ? "~" + s.e : "");
const COURT = new Map(COURTS.map(c => [c.id, c])), nameOf = c => COURT.get(c)?.name || "테니스장", io = c => c?.indoor === true ? "실내" : c?.indoor === false ? "실외" : c?.indoor === "both" ? "실내·실외" : "";
const NICK = /^[\uac00-\ud7a3ㄱ-ㅎㅏ-ㅣA-Za-z0-9 ._-]{1,10}$/;

// ── 이 브라우저에만 두는 것: 별명, 내가 만들거나 답한 약속의 열쇠. 저장이 막힌 브라우저에서는 닫을 때까지만 기억한다 ──
let mem = null;
function mine() { if (!mem) { try { mem = JSON.parse(localStorage.getItem("baro-play")); } catch {} mem = { nick: "", list: {}, ...mem }; for (const [k, v] of Object.entries(mem.list)) if (!(v.end > Date.now())) delete mem.list[k]; } return mem; }
function keep(id, v) { const m = mine(); if (id) { if (v) m.list[id] = { ...m.list[id], ...v }; else delete m.list[id]; } try { localStorage.setItem("baro-play", JSON.stringify(m)); } catch {} }

// ── 서버: Firestore REST. 약속 하나가 문서 하나다 ──
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""), rand = n => crypto.getRandomValues(new Uint8Array(n));
const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
// 답마다 자물쇠(lock)를 함께 둔다. 고칠 때는 그 자물쇠의 열쇠(key)를 보이고 새 자물쇠로 바꾼다. 그래서 링크를 아는 사람도 남의 답은 못 고친다
const keyAt = (secret, n) => sha(secret + "|" + n), lockAt = async (secret, n) => sha(await keyAt(secret, n));
const ROOT = `projects/${PROJECT}/databases/(default)/documents`, api = HOST + "/v1/" + ROOT;
const str = v => ({ stringValue: v }), int = v => ({ integerValue: String(v) }), person = p => ({ mapValue: { fields: { nick: str(p.nick), yes: str(p.yes), n: int(p.n), lock: str(p.lock) } } });
async function commit(write) {
  const r = await fetch(api + ":commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ writes: [write] }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
}
async function load(id) {
  const r = await fetch(`${api}/plays/${id}`, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (r.status === 404 || r.status === 403) return null; if (!r.ok) throw new Error("HTTP " + r.status);
  const f = (await r.json()).fields || {}, slots = unpack(f.slots?.stringValue), people = Object.entries(f.people?.mapValue?.fields || {}).map(([k, v]) => { const x = v.mapValue?.fields || {}; return { a: k, nick: x.nick?.stringValue || "", yes: x.yes?.stringValue || "", n: +x.n?.integerValue || 0 }; }).sort((a, b) => (b.a === "h") - (a.a === "h") || a.nick.localeCompare(b.nick, "ko"));
  return slots.length && people.some(p => p.a === "h") ? { id, slots, people, pick: +(f.pick?.integerValue ?? -1), end: +new Date(f.end?.timestampValue) } : null;
}
async function make(slots, nick) {
  const id = btoa(String.fromCharCode(...rand(16))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), s = hex(rand(16)), end = endOf(slots);
  keep(id, { a: "h", s, end: +end, t: title(slots) }); // 이름을 먼저 적어 둔다. 저장 뒤 화면이 꺼져도 지울 수 있게
  try { await commit({ update: { name: `${ROOT}/plays/${id}`, fields: { slots: str(pack(slots)), end: { timestampValue: end.toISOString() }, pick: int(-1), by: str("h"), key: str(""), people: { mapValue: { fields: { h: person({ nick, yes: "1".repeat(slots.length), n: 0, lock: await lockAt(s, 0) }) } } } } }, currentDocument: { exists: false } }); }
  catch (e) { if (e.status) keep(id, null); throw e; }
  return id;
}
// 내 답을 바꾸는 일은 모두 여기로: 답하기, 고치기, 빠지기, 그리고 만든 사람의 정하기, 내보내기, 지우기
async function change(id, { nick, yes, leave = false, pick, drop, wipe = false }) {
  const now = await load(id); if (!now) throw new Error("없는 약속");
  let me = mine().list[id], old = me && now.people.find(p => p.a === me.a);
  if (!old) { if (leave) return keep(id, null); me = { a: "a" + hex(rand(5)), s: hex(rand(16)) }; keep(id, { ...me, end: now.end, t: title(now.slots) }); }
  const n = old ? old.n + 1 : 0, fields = { by: str(me.a), key: str(old ? await keyAt(me.s, old.n) : "") }, mask = ["by", "key"], people = {};
  if (wipe) mask.push("people");
  else { mask.push("people." + me.a); if (!leave) people[me.a] = person({ nick: nick ?? old.nick, yes: yes ?? old.yes, n, lock: await lockAt(me.s, n) }); }
  if (drop) mask.push("people." + drop); if (pick != null) { mask.push("pick"); fields.pick = int(pick); }
  await commit({ update: { name: `${ROOT}/plays/${id}`, fields: { ...fields, people: { mapValue: { fields: people } } } }, updateMask: { fieldPaths: mask }, currentDocument: { exists: true } });
  if (wipe) await commit({ delete: `${ROOT}/plays/${id}` }).catch(() => {}); // 글은 이미 비웠다. 남은 빈 문서는 서버가 치운다
  if (leave || wipe) keep(id, null);
}
const title = slots => { const cs = [...new Set(slots.map(s => nameOf(s.c)))]; return `${dayText(slots[0].d)} ${cs[0]}${slots.length > 1 ? ` 외 ${slots.length - 1}개` : ""}`; };

// ── 화면 ──
let live = null, wx = null, play = null, draft = null, busy = false, tt;
const toast = s => { const el = document.querySelector("#toast"); el.innerHTML = s ? `<b>${esc(s)}</b>` : ""; clearTimeout(tt); if (s) tt = setTimeout(() => toast(""), 2800); };
const brand = more => `<div class="brand"><a href="./">${BRAND}</a>${more || ""}</div>`, notice = () => POLICY ? ` <a href="${esc(POLICY)}" target="_blank" rel="noopener">개인정보 처리방침</a>` : "";
async function readLive() { try { const r = await fetch(DATA, { cache: "no-cache", signal: AbortSignal.timeout(20000) }); if (r.ok) { const j = await r.json(); live = j.live || {}; wx = j.weather || null; } } catch {} live ||= {}; }
const ago = t => { const m = Math.max(0, Math.round((Date.now() - new Date(t)) / 6e4)); return m < 1 ? "방금" : m < 60 ? m + "분 전" : Math.floor(m / 60) + "시간 전"; };
function skyText(s) {
  const c = COURT.get(s.c), g = GEO[s.c] || AREAS[c?.area]; if (c?.indoor !== false || !g || !SKY.fresh(wx)) return "";
  const a = +s.t.slice(0, 2), o = SKY.span(wx, { lat: g[0], lon: g[1] }, s.d, a, s.e ? Math.max(a + 1, Math.ceil(+s.e.slice(0, 2) + s.e.slice(3) / 60)) : a + 1); return o ? `<span>${esc(`${o.t}°${o.why ? " " + o.why : ""}`)}</span>` : "";
}
const stateText = o => ({ open: `<b class="open">빈자리 있어요${o.n > 1 ? ` (${o.n}면)` : ""}</b>`, full: `<b class="full">그사이 다 찼어요</b>`, past: "<b>지난 시간이에요</b>", unknown: "<b>빈자리를 지금 확인하지 못했어요</b>" })[o.s];
const placeText = s => { const c = COURT.get(s.c); return `<span class="place">${esc(nameOf(s.c))}<small>${esc([c?.area, io(c)].filter(Boolean).join(" · "))}</small></span>`; };
const CHECK = `<span class="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg></span>`;
const link = id => location.origin + location.pathname + "#" + id;

function drawPlay() {
  const p = play, me = mine().list[p.id], my = me && p.people.find(x => x.a === me.a), host = me?.a === "h" && !!my, seats = p.slots.map(s => seat(live, s)), top = best(p.people, seats), won = p.slots[p.pick], owner = p.people.find(x => x.a === "h").nick;
  if (!draft) draft = { yes: p.slots.map((_, i) => my?.yes[i] === "1"), nick: my?.nick || mine().nick || "" };
  const off = i => ["past", "full"].includes(seats[i].s), n = draft.yes.filter(Boolean).length, changed = !my || draft.nick.trim() !== my.nick || draft.yes.some((y, i) => y !== (my.yes[i] === "1")), all = seats.every((_, i) => off(i)), seen = seats.map(s => s.at).filter(Boolean).sort()[0];
  const names = i => p.people.filter(x => x.yes[i] === "1");
  const decided = won && (() => { const o = seats[p.pick], c = COURT.get(won.c), u = o.u || (/^https:\/\//.test(c?.url || "") ? c.url : "");
    return `<section class="done"><p>이때 만나요</p><p class="big">${esc(dayText(won.d))}<br>${esc(timeText(won))}</p><p><b>${esc(nameOf(won.c))}</b> · ${esc(names(p.pick).map(x => x.nick).join(", ") || "아직 되는 사람이 없어요")}</p>
      ${o.s === "full" ? `<p class="bad">지금은 빈자리가 없어요. 우리가 예약한 게 아니라면 다른 시간으로 바꿔야 해요.</p>` : o.s === "past" ? "" : `<p class="bad">아직 예약된 건 아니에요. 한 사람이 직접 예약해 주세요.</p>${u ? `<a class="go ball" href="${esc(u)}" target="_blank" rel="noopener">예약 페이지 열기</a>` : ""}`}
      ${o.s === "past" ? "" : `<div class="row"><a class="go alt" href="${esc(calendar(won))}" target="_blank" rel="noopener">캘린더에 넣기</a><button class="go alt" data-do="tell">친구에게 알리기</button></div>`}</section>`; })();
  app.innerHTML = brand(`<a href="play.html">새로 만들기</a>`) + (decided || `<h1>${host ? "친구들의 답을 기다려요" : `${esc(owner)}님이 테니스<br>같이 치재요`}</h1><p class="sub">${host ? "친구가 답하면 여기에 보여요. 시간을 정하면 모두에게 보여요." : "되는 시간을 모두 눌러 주세요. 가입하지 않아도 돼요."}</p>`) +
    (host && !won ? `<section class="box share"><button class="go" data-do="share">${navigator.share ? "카톡으로 보내기" : "보낼 글 복사하기"}</button><p class="fine">이 링크를 아는 사람만 볼 수 있어요.</p></section>` : "") +
    (all && !won ? `<section class="box share"><p class="warn"><b>남은 후보가 없어요.</b></p><p class="sub">모두 찼거나 지난 시간이에요. 다른 자리로 새로 만들어 보세요.</p><a class="go alt" href="play.html">다른 자리 고르기</a></section>` : "") +
    (won ? "<h2>다른 후보와 답</h2>" : "") + `<div class="slots">${p.slots.map((s, i) => `<article class="slot${draft.yes[i] ? " on" : ""}${off(i) ? " off" : ""}"><button class="tap" data-slot="${i}" aria-pressed="${draft.yes[i]}"${off(i) ? " disabled" : ""}><span><span class="day">${esc(dayText(s.d))}</span><span class="time">${esc(timeText(s))}</span>${placeText(s)}<span class="state">${stateText(seats[i])}${skyText(s)}</span></span>${CHECK}</button>
      ${names(i).length ? `<div class="who"><b>${names(i).length}명 돼요</b>${names(i).map(x => `<span>${esc(x.nick)}</span>`).join("")}${top.includes(i) && !won ? `<em class="top" style="font-style:normal">가장 많아요</em>` : ""}</div>` : ""}${host && !off(i) && p.pick !== i ? `<button class="fix" data-fix="${i}">${won ? "이 시간으로 바꾸기" : "이 시간으로 정하기"}</button>` : ""}</article>`).join("")}</div>
    ${seen ? `<p class="fine" style="margin-top:10px">빈자리는 ${ago(seen)}에 확인했어요. 보는 사이에도 찰 수 있어요.</p>` : ""}
    ${all ? "" : `<form class="box send"><label>별명<input id="nick" maxlength="10" autocomplete="off" placeholder="친구가 알아볼 이름" value="${esc(draft.nick)}"></label><button class="go${my || n ? "" : " alt"}"${changed ? "" : " disabled"}>${my ? (changed ? "고친 답 보내기" : "답을 보냈어요") : n ? `되는 시간 ${n}개 보내기` : "모두 안 돼요"}</button>${my ? "" : `<p class="fine">별명과 고른 시간은 이 링크를 아는 사람만 봐요. ${esc(dayText(ymd(new Date(p.end - 1))))}이 지나면 지워요.${notice()}</p>`}</form>`}
    <h2>답한 사람 ${p.people.length}명</h2><div class="people">${p.people.map(x => { const k = p.slots.map((s, i) => x.yes[i] === "1" ? i + 1 : 0).filter(Boolean).length; return `<div><b>${esc(x.nick)}</b><span>${x.a === "h" ? "만든 사람 · " : ""}${k ? `${k}개 시간 돼요` : "되는 시간이 없어요"}</span>${host && x.a !== "h" ? `<button class="txt" data-drop="${esc(x.a)}">내보내기</button>` : ""}</div>`; }).join("")}</div>
    ${host ? `<button class="txt" data-do="wipe">이 약속 지우기</button>` : my ? `<button class="txt" data-do="leave">내 답 지우기</button>` : `<p class="fine" style="margin-top:12px">이 약속을 만든 분은 처음 만든 브라우저에서 열어야 시간을 정할 수 있어요.</p>`}`;
  document.title = won ? "테니스 시간이 정해졌어요" : "테니스 같이 치기";
}
function calendar(s) {
  const f = d => d.toISOString().replace(/[-:]|\.\d+/g, ""), a = at(s.d, s.t), b = s.e ? at(s.d, s.e) : new Date(+a + 36e5);
  return "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: "테니스", dates: f(a) + "/" + f(b), location: nameOf(s.c) });
}
// 공유 창이 있으면 카카오톡을 바로 고르고, 없으면(카카오톡 안, 컴퓨터) 글을 복사한다
async function send(text, url) {
  if (navigator.share) try { return await navigator.share({ text, url }); } catch (e) { if (e.name === "AbortError") return; }
  const all = text + "\n" + url;
  try { await navigator.clipboard.writeText(all); toast("복사했어요. 카톡에 붙여 넣으세요."); } catch {
    const t = document.createElement("textarea"); t.value = all; t.style.cssText = "position:fixed;top:0;opacity:0"; t.readOnly = true; document.body.append(t); t.select(); t.setSelectionRange(0, all.length); const ok = document.execCommand("copy"); t.remove();
    if (ok) return toast("복사했어요. 카톡에 붙여 넣으세요.");
    if (!document.querySelector(".url")) document.querySelector(".share,.done")?.insertAdjacentHTML("beforeend", `<p class="url">${esc(url)}</p>`); toast("아래 주소를 길게 눌러 복사해 주세요.");
  }
}
const fail = e => { console.error(e); toast(e.status === 403 ? "저장하지 못했어요. 새로고침하고 다시 눌러 주세요." : "인터넷 연결을 확인하고 다시 눌러 주세요."); };
async function act(job, ok) {
  if (busy) return; busy = true; document.querySelectorAll("button").forEach(b => b.disabled = true);
  try { await job(); draft = null; play = await load(play.id); if (ok) toast(ok); } catch (e) { fail(e); } finally { busy = false; } play ? drawPlay() : gone();
}
const gone = () => { app.innerHTML = brand() + `<h1>볼 수 없는 약속이에요</h1><p class="sub">날짜가 지났거나 만든 사람이 지웠어요. 주소가 잘렸을 수도 있어요.</p><div class="slots"><a class="go" href="play.html">새 약속 만들기</a></div>`; };
async function openPlay(id) {
  play = null; draft = null; app.innerHTML = `<p class="wait">불러오는 중이에요.</p>`;
  try { [play] = await Promise.all([load(id), live || readLive()]); } catch (e) { console.error(e); app.innerHTML = brand() + `<h1>불러오지 못했어요</h1><p class="sub">인터넷 연결을 확인해 주세요.</p><div class="slots"><button class="go" data-do="again">다시 열기</button></div>`; return; }
  if (!play) return gone(); drawPlay(); scrollTo(0, 0);
}
// 열어 둔 동안 1분마다, 그리고 다시 돌아왔을 때 새 답과 빈자리를 받는다. 별명을 쓰는 중에는 건드리지 않는다
async function refresh() {
  if (document.hidden || busy || !play || document.activeElement?.id === "nick") return; const id = play.id;
  try { const [p] = await Promise.all([load(id), readLive()]); if (busy || play?.id !== id || document.activeElement?.id === "nick") return; play = p; p ? drawPlay() : gone(); } catch {}
}
setInterval(refresh, 6e4); document.addEventListener("visibilitychange", refresh);

// ── 만들기 ──
const pick = { list: [], day: "", step: 1 }; let spots = [], prefs = {}, first = "";
const far = c => { const g = GEO[c] || AREAS[COURT.get(c)?.area], l = prefs.loc; if (!g || !l) return null; const r = Math.PI / 180, x = (l.lon - g[1]) * Math.cos(g[0] * r), y = l.lat - g[0]; return Math.hypot(x, y) * 111.2; };
const rank = c => (c === first ? 0 : prefs.fav?.includes(c) ? 1 : 2) * 1e4 + (far(c) ?? 0);
function drawMake() {
  const list = Object.entries(mine().list).sort((a, b) => a[1].end - b[1].end), days = [...new Set(spots.map(s => s.d))];
  if (pick.step === 2) {
    app.innerHTML = brand() + `<h1>친구에게 보낼까요?</h1><p class="sub">친구가 되는 시간을 누르면 바로 보여요.</p><div class="slots">${pick.list.map(s => `<article class="slot"><div class="tap"><span><span class="day">${esc(dayText(s.d))}</span><span class="time">${esc(timeText(s))}</span>${placeText(s)}</span></div></article>`).join("")}</div>
      <form class="box send"><label>내 별명<input id="nick" maxlength="10" autocomplete="off" placeholder="친구가 알아볼 이름" value="${esc(mine().nick)}"></label><button class="go">보낼 링크 만들기</button><p class="fine">별명과 고른 시간은 링크를 아는 사람만 봐요. ${esc(dayText(ymd(new Date(endOf(pick.list) - 1))))}이 지나면 지워요. 자리를 잡아 두는 건 아니에요.${notice()}</p></form><button class="txt" data-do="back">시간 다시 고르기</button>`;
    return scrollTo(0, 0);
  }
  if (!days.includes(pick.day)) pick.day = days[0] || "";
  const by = new Map(); for (const s of spots) if (s.d === pick.day) by.has(s.c) ? by.get(s.c).push(s) : by.set(s.c, [s]);
  const left = document.querySelector(".days")?.scrollLeft, has = s => pick.list.some(x => key(x) === key(s));
  app.innerHTML = brand() + `<h1>친구와 언제 칠까요?</h1><p class="sub">빈자리를 ${MAX}개까지 골라 보내면 친구들이 되는 시간을 눌러요.</p>` +
    (list.length ? `<div class="mine">${list.map(([id, v]) => `<a href="#${esc(id)}"><span>${esc(v.t)}<small>${v.a === "h" ? "내가 만든 약속" : "내가 답한 약속"}</small></span>›</a>`).join("")}</div>` : "") +
    (days.length ? `<div class="days" role="group" aria-label="날짜">${days.map(d => { const p = parseDay(d), n = pick.list.filter(s => s.d === d).length; return `<button data-day="${d}" class="${isOff(d) ? "hol" : ""}" aria-pressed="${d === pick.day}" aria-label="${dayText(d)}">${WD[p.getDay()]}<b>${p.getDate()}</b>${n ? `<i>${n}</i>` : ""}</button>`; }).join("")}</div>
      ${[...by].sort((a, b) => rank(a[0]) - rank(b[0])).map(([c, ss]) => { const k = far(c), x = COURT.get(c); return `<article class="court"><h3>${esc(nameOf(c))}</h3><p>${esc([x?.area, io(x), k == null ? "" : k.toFixed(1) + "km"].filter(Boolean).join(" · "))}</p><div class="times">${ss.map(s => `<button data-spot="${esc(key(s))}" aria-pressed="${has(s)}">${esc(timeText(s))}</button>`).join("")}</div></article>`; }).join("")}
      <div class="bar"><button class="go" data-do="next"${pick.list.length ? "" : " disabled"}>${pick.list.length ? `${pick.list.length}개 골랐어요. 다음` : "칠 시간을 눌러 주세요"}</button></div>`
      : `<div class="slots"><div class="box"><p><b>지금은 고를 빈자리를 불러오지 못했어요.</b></p><p class="sub">잠시 뒤 다시 열어 주세요.</p><button class="go alt" data-do="again">다시 열기</button></div></div>`);
  const el = document.querySelector(".days"); if (el) el.scrollLeft = left ?? Math.max(0, (el.querySelector("[aria-pressed=true]")?.offsetLeft || 0) - 76);
}
async function openMake() {
  play = null; draft = null;
  if (!PROJECT || (FROM && ymd(new Date()) < FROM)) { app.innerHTML = brand() + `<h1>같이 치기는 준비 중이에요</h1><p class="sub">${PROJECT ? `${esc(dayText(FROM))}부터 쓸 수 있어요.` : "조금만 기다려 주세요."}</p>`; return; }
  try { prefs = JSON.parse(localStorage.getItem("baro-prefs")) || {}; } catch {}
  if (!live) await readLive(); spots = vacancies(live).filter(s => COURT.has(s.c)); pick.step = 1;
  const q = new URLSearchParams(location.search), want = (q.get("s") || "").split(","); first = q.get("c") || "";
  if (!pick.list.length) pick.list = want.map(w => spots.find(s => key(s) === w.split("|").slice(0, 3).join("|"))).filter((s, i, a) => s && a.indexOf(s) === i).slice(0, MAX);
  else pick.list = pick.list.filter(s => spots.some(x => key(x) === key(s)));
  if (want[0] && pick.list.length < want.length) toast("그사이 찬 자리는 뺐어요.");
  pick.day = pick.list[0]?.d || (spots.some(s => s.d === q.get("d")) ? q.get("d") : first && spots.find(s => s.c === first)?.d) || ""; drawMake();
}

document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b || b.disabled || busy) return; const d = b.dataset;
  if ("slot" in d) { draft.yes[d.slot] = !draft.yes[d.slot]; drawPlay(); document.querySelector(`[data-slot="${d.slot}"]`).focus({ preventScroll: true }); }
  else if ("fix" in d) act(() => change(play.id, { pick: +d.fix }), "시간을 정했어요. 친구에게 알려 주세요.").then(() => scrollTo(0, 0));
  else if ("drop" in d) { if (confirm("이 사람의 답을 지울까요?")) act(() => change(play.id, { drop: d.drop }), "답을 지웠어요."); }
  else if ("day" in d) { pick.day = d.day; drawMake(); }
  else if ("spot" in d) { const s = spots.find(s => key(s) === d.spot), i = pick.list.findIndex(x => key(x) === d.spot); if (i >= 0) pick.list.splice(i, 1); else if (pick.list.length >= MAX) return toast(`${MAX}개까지 고를 수 있어요.`); else pick.list.push(s); pick.list.sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t)); drawMake(); }
  else if (d.do === "next") { pick.step = 2; drawMake(); }
  else if (d.do === "back") { pick.step = 1; drawMake(); }
  else if (d.do === "again") location.reload();
  else if (d.do === "share") send(`테니스 같이 칠래요?\n되는 시간을 눌러 주세요.\n${play.slots.map(s => `${dayText(s.d)} ${timeText(s)} ${nameOf(s.c)}`).join("\n")}`, link(play.id));
  else if (d.do === "tell") { const s = play.slots[play.pick]; send(`테니스 시간이 정해졌어요!\n${dayText(s.d)} ${timeText(s)}\n${nameOf(s.c)}`, link(play.id)); }
  else if (d.do === "leave") { if (confirm("내 별명과 답을 지울까요?")) act(() => change(play.id, { leave: true }), "답을 지웠어요."); }
  else if (d.do === "wipe") { if (confirm("약속과 모든 답을 지울까요? 되돌릴 수 없어요.")) act(() => change(play.id, { wipe: true }), "약속을 지웠어요."); }
});
document.addEventListener("input", e => { if (e.target.id === "nick" && draft) { draft.nick = e.target.value; const my = play.people.find(x => x.a === mine().list[play.id]?.a), b = document.querySelector(".send .go"); if (my) { const same = draft.nick.trim() === my.nick && draft.yes.every((y, i) => y === (my.yes[i] === "1")); b.disabled = same; b.textContent = same ? "답을 보냈어요" : "고친 답 보내기"; } } });
document.addEventListener("submit", async e => {
  e.preventDefault(); if (busy) return; const nick = document.querySelector("#nick").value.trim();
  if (!NICK.test(nick)) { toast(nick ? "별명은 한글, 영문, 숫자로 10자까지 쓸 수 있어요." : "별명을 적어 주세요."); return document.querySelector("#nick").focus(); }
  mine().nick = nick; keep(); document.activeElement?.blur();
  if (play) { const yes = play.slots.map((_, i) => draft.yes[i] ? "1" : "0").join(""), kept = draft; await act(() => change(play.id, { nick, yes }), "답을 보냈어요."); if (play && !play.people.some(p => p.a === mine().list[play.id]?.a && p.nick === nick && p.yes === yes)) { draft = kept; drawPlay(); } return; }
  busy = true; const b = document.querySelector(".send .go"); b.disabled = true; b.textContent = "만드는 중이에요";
  try { const id = await make(pick.list, nick); pick.list = []; busy = false; location.hash = id; } catch (err) { busy = false; fail(err); b.disabled = false; b.textContent = "보낼 링크 만들기"; }
});
const route = () => { const id = location.hash.slice(1); if (!id) return openMake(); PROJECT && /^[\w-]{22}$/.test(id) ? openPlay(id) : gone(); };
addEventListener("hashchange", route); route();
}
