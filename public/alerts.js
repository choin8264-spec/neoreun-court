// 앱에서 바로 켜는 알림과 받은 알림. 화면을 그리는 app.js는 ALERTS의 함수만 부르고, 여기서는 app.js가 내준 APP만 쓴다.
// 고른 코트에 새로 난 자리(feed)는 휴대폰 알림을 켜지 않아도 받은 알림에 모인다.
{
const KEY = "baro-push", SEEN = "baro-seen", $ = s => document.querySelector(s);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const policy = document.querySelector('meta[name="baro:policy"]')?.content; // 처리방침이 있는 공개 사이트에서만 켤 수 있다
let server = null, busy = false, timer, chain = Promise.resolve();
const inTurn = job => chain = chain.then(job, job); // 저장과 지우기가 엇갈리지 않게 차례로 한다

// ── 이 휴대폰에서 켤 수 있는가 ──
const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), alone = matchMedia("(display-mode:standalone)").matches || navigator.standalone === true;
const talk = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\//i.test(ua);
const can = () => !!(server && policy);
const state = () => !can() ? "none" : talk ? "talk" : ios && !alone ? "ios" : !("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) ? "old" : Notification.permission === "denied" ? "denied" : read(KEY)?.on && Notification.permission === "granted" ? "on" : "off";

// ── 서버에 구독 저장: Firestore REST. 문서 이름은 이 휴대폰만 아는 무작위 글자다 ──
const root = () => `projects/${server.project}/databases/(default)/documents`, api = () => (server.host || "https://firestore.googleapis.com") + "/v1/" + root();
async function commit(write) {
  const r = await fetch(api() + ":commit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ writes: [write] }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
}
const myRules = () => Object.fromEntries(APP.rules().slice(0, 30).map(([id, r]) => [id, { days: r.days || [], times: r.times || [] }]));
async function put(sub, hi) {
  const me = read(KEY) || {}, id = me.id || b64(crypto.getRandomValues(new Uint8Array(32))), rules = myRules(), j = sub.toJSON(), s = v => ({ stringValue: v });
  const sig = JSON.stringify([j.endpoint, rules]); if (!hi && me.sig === sig && Date.now() - me.at < 30 * 864e5) return;
  // 이름을 먼저 적어 둔다. 저장 뒤 앱이 꺼져도 지울 수 있게
  keep(KEY, { ...me, id });
  const fields = { endpoint: s(j.endpoint), p256dh: s(j.keys.p256dh.replace(/=+$/, "")), auth: s(j.keys.auth.replace(/=+$/, "")), courts: { arrayValue: { values: Object.keys(rules).map(s) } }, rules: s(JSON.stringify(rules)), hi: { booleanValue: !!hi } }, send = mask => commit({ update: { name: `${root()}/push/${id}`, fields }, ...(mask && { updateMask: { fieldPaths: mask } }), updateTransforms: [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }] });
  // 고칠 때는 hi를 건드리지 않는다. 연결 알림을 기다리는 중일 수 있다. 서버에서 이미 지워졌으면 새로 만든다
  if (hi) await send(); else try { await send(Object.keys(fields).filter(k => k !== "hi")); } catch { await send(); }
  keep(KEY, { id, sig, at: Date.now(), on: true });
}
async function subscribe() {
  await navigator.serviceWorker.register("sw.js"); const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && b64(sub.options.applicationServerKey || new ArrayBuffer(0)) !== server.key) { await sub.unsubscribe(); sub = null; }
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(server.key) });
}
// 규칙이나 구독 주소가 바뀌면 서버의 것도 맞춘다
function sync() { clearTimeout(timer); if (state() === "on") timer = setTimeout(() => inTurn(async () => { if (state() !== "on") return; try { await put(await subscribe()); } catch { /* 다음에 앱을 열 때 다시 한다 */ } }), 1200); }
async function turnOn(btn) {
  if (busy) return; busy = true; btn.disabled = true; btn.textContent = "켜는 중이에요";
  try {
    if (await Notification.requestPermission() !== "granted") return sheet();
    await inTurn(async () => put(await subscribe(), true));
    (await navigator.serviceWorker.ready).showNotification("알림을 켰어요", { body: "고른 코트에 자리가 나면 이렇게 알려 드려요.", icon: "icon-192.png", badge: "badge.png", tag: "hello" }).catch(() => {});
    APP.draw(); done();
  } catch (e) { console.error(e); sheet("켜지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."); } finally { busy = false; }
}
async function turnOff() {
  if (busy) return; busy = true; clearTimeout(timer);
  try { await inTurn(async () => {
    const me = read(KEY); if (!me) return;
    if (me.id) await commit({ delete: `${root()}/push/${me.id}` });
    keep(KEY, null); const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); await sub?.unsubscribe();
  });
    APP.close(); APP.draw(); APP.toast("휴대폰 알림을 껐어요.");
  } catch { APP.toast("끄지 못했어요. 인터넷 연결을 확인해 주세요."); } finally { busy = false; }
}

// ── 창 ──
const ways = {
  ios: () => `<p>아이폰은 앱을 홈 화면에 넣어야 알림을 받을 수 있어요.</p><ol class="steps"><li>Safari 아래쪽의 공유 버튼을 눌러 주세요.</li><li><b>홈 화면에 추가</b>를 눌러 주세요.</li><li>홈 화면의 ${APP.esc(document.title)} 아이콘으로 열고 다시 알림을 켜 주세요.</li></ol><p class="sub">iOS 16.4보다 낮으면 받을 수 없어요. 홈 화면의 앱에서는 코트를 다시 골라야 해요.</p>`,
  talk: () => `<p>지금은 다른 앱 안에서 열려 있어서 알림을 켤 수 없어요.</p><p class="sub">오른쪽 위 메뉴에서 <b>다른 브라우저로 열기</b>를 눌러 Chrome, 삼성 인터넷, Safari로 열어 주세요.</p>`,
  old: () => `<p>이 브라우저는 알림을 받을 수 없어요.</p><p class="sub">Chrome이나 삼성 인터넷의 일반 창에서 열어 주세요. 시크릿 창에서는 되지 않아요.</p>`,
  denied: () => `<p>이 사이트의 알림이 막혀 있어요.</p><ol class="steps"><li>주소창 왼쪽의 아이콘을 눌러 주세요.</li><li><b>권한</b>이나 <b>알림</b>에서 허용으로 바꿔 주세요.</li><li>이 화면으로 돌아와 새로고침해 주세요.</li></ol><p class="sub">그래도 안 되면 휴대폰 설정의 앱 알림에서 브라우저 알림이 켜져 있는지 봐 주세요.</p>`,
  off: () => `<p>고른 코트에 자리가 나면 이 휴대폰으로 바로 알려 드려요. 다른 앱을 깔거나 가입하지 않아도 돼요.</p><button class="go wide" data-push="on">이 휴대폰으로 알림 받기</button><p class="sub">10분마다 확인하고, 밤 11시부터 아침 7시까지는 보내지 않아요.</p><p class="sub">알림을 보내려고 이 휴대폰의 알림 주소와 고른 코트, 요일, 시간대를 저장해요. 이름이나 연락처는 받지 않고, 알림을 끄면 바로 지워요. <a href="${APP.esc(policy)}" target="_blank" rel="noopener">개인정보 처리방침</a></p>`,
  on: () => `<p>이 휴대폰으로 알림을 받고 있어요.</p><p class="sub">10분마다 확인하고, 밤 11시부터 아침 7시까지는 보내지 않아요. 그사이 난 자리는 받은 알림에 모아 둬요.</p><button class="go alt wide" data-push="off">이 휴대폰 알림 끄기</button>`
};
const sheet = warn => APP.open("휴대폰 알림", (warn ? `<p class="warn">${warn}</p>` : "") + (ways[state()] || ways.old)() + (state() === "on" ? "" : `<button class="txt" data-push="ntfy">다른 방법으로 받기 (ntfy 앱)</button>`));
const done = () => APP.open("알림을 켰어요", `<p>10분 안에 <b>휴대폰 알림이 연결됐어요</b>라는 알림이 한 번 더 와요. 그게 보이면 다 된 거예요. 밤 11시부터 아침 7시 사이에 켰다면 아침에 와요.</p>${APP.rules().some(([, r]) => r.on?.length) ? `<p class="warn">전에 ntfy로 켠 알림이 있으면 같은 알림이 두 번 와요. ntfy 앱에서 지워 주세요.</p>` : ""}${APP.rules().length ? "" : `<p class="sub">아직 고른 코트가 없어요. 코트를 골라야 알림이 와요.</p><button class="go wide" data-alerts>알림 받을 코트 고르기</button>`}<button class="go alt wide" data-close>확인</button>`);

// ── 받은 알림 ──
let cache = null;
const slot = x => x.u + "|" + (x.d || "") + "|" + (x.t || "");
function letters() {
  if (cache) return cache;
  const rules = Object.fromEntries(APP.rules()), open = new Set(Object.values(APP.live()).flatMap(L => (L.items || []).filter(x => x.s === "open").map(slot))), by = new Map(), now = new Date(), today = WHEN.ymd(now);
  for (const x of APP.feed()) {
    if (!rules[x.c] || !WHEN.ruleMatch(x, rules[x.c], new Date(x.at))) continue;
    const k = x.at + x.c, past = x.d && (x.d < today || (x.d === today && x.t && +x.t.slice(0, 2) <= now.getHours()));
    if (!by.has(k)) by.set(k, { at: x.at, c: x.c, list: [] }); by.get(k).list.push({ ...x, left: !past && open.has(slot(x)) });
  }
  return cache = [...by.values()].sort((a, b) => b.at.localeCompare(a.at));
}
const unread = () => { const s = read(SEEN, ""); return s ? letters().filter(l => l.at > s).length : 0; };
function badge() { const n = unread(), a = $('#tabs a[href="#my"]'); if (a) n ? a.dataset.n = n > 9 ? "9+" : n : delete a.dataset.n; if (alone) (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {}); }
const letter = l => {
  const s = read(SEEN, ""), left = l.list.filter(x => x.left), show = [...l.list].sort((a, b) => b.left - a.left || ((a.d || "") + (a.t || "")).localeCompare((b.d || "") + (b.t || "")));
  return `<article class="letter${left.length ? "" : " gone"}"><p class="lt">${l.at > s ? `<b class="new">새 알림</b>` : ""}${APP.esc(APP.ago(l.at))}</p><h3>${APP.esc(APP.courts().get(l.c)?.name || l.list[0].place || l.list[0].n)}</h3>${show.slice(0, 4).map(x => { const t = APP.esc([x.d ? APP.dayText(x.d) : "", x.t ? x.t + (x.e ? "~" + x.e : "") : ""].filter(Boolean).join(" ") || x.n), u = APP.safeUrl(x.u); return x.left && u ? `<a class="seat" href="${APP.esc(u)}" target="_blank" rel="noopener"><span>${t}</span><b>예약하기</b></a>` : `<p class="seat"><span>${t}</span><small>${x.left ? "" : "지금은 없어요"}</small></p>`; }).join("")}${show.length > 4 ? `<p class="sub">외 ${show.length - 4}개</p>` : ""}</article>`;
};
function inbox() {
  const all = letters(); APP.open("받은 알림", `<p class="sub">고른 코트에 새로 난 자리를 7일 동안 모아 둬요.</p>${all.slice(0, 40).map(letter).join("") || `<div class="box"><p><strong>${APP.rules().length ? "아직 새로 난 자리가 없어요." : "아직 고른 코트가 없어요."}</strong></p><p>${APP.rules().length ? "자리가 나면 여기에 모여요." : "코트와 요일, 시간대를 고르면 맞는 자리가 여기에 모여요."}</p></div>${APP.rules().length ? "" : `<button class="go wide" data-alerts>알림 받을 코트 고르기</button>`}`}`);
  keep(SEEN, new Date().toISOString()); badge(); APP.draw();
}

globalThis.ALERTS = {
  can, sync, sheet,
  // 새 자료가 왔을 때와 화면을 다시 그릴 때
  data(j) { server = j?.push?.project && j.push.key ? j.push : null; cache = null; if (!read(SEEN)) keep(SEEN, new Date().toISOString()); sync(); },
  drawn() { cache = null; badge(); },
  // 규칙을 저장한 뒤: 이미 켠 휴대폰이면 끝, 아니면 켜는 창. 앱 알림을 못 쓰는 곳이면 false를 돌려주고 app.js가 ntfy를 안내한다
  saved() { if (!can()) return false; if (state() === "on") { APP.close(); APP.toast("저장했어요. 맞는 자리가 나면 알려 드려요."); } else sheet(); return true; },
  // 내 테니스 화면의 알림 칸
  card() {
    const st = state(), all = letters(), n = unread(), last = all[0];
    return (can() ? `<div class="line pushline"><div><h3>휴대폰 알림 ${st === "on" ? "켜짐" : "꺼짐"}</h3><p>${st === "on" ? "자리가 나면 바로 알려 드려요." : "켜면 앱을 닫아 두어도 알려 드려요."}</p></div><button class="${st === "on" ? "txt" : "go"}" data-push="sheet">${st === "on" ? "설정" : "켜기"}</button></div>` : "") +
      `<button class="line inboxline" data-push="inbox"><span><b>받은 알림${n ? ` <i class="new">${n}</i>` : ""}</b><small>${last ? APP.esc(`${APP.courts().get(last.c)?.name || last.list[0].n} ${last.list.length}자리, ${APP.ago(last.at)}`) : "고른 코트에 새로 난 자리가 여기에 모여요."}</small></span><span aria-hidden="true">›</span></button>`;
  }
};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-push]"); if (!b) return; const k = b.dataset.push;
  if (k === "on") turnOn(b); else if (k === "off") turnOff(); else if (k === "sheet") sheet(); else if (k === "inbox") inbox(); else if (k === "ntfy") APP.ntfy();
});
navigator.serviceWorker?.addEventListener("message", e => { if (e.data === "inbox") inbox(); if (e.data === "push") APP.reload(); });
}
