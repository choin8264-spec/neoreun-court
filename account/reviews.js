// 코트 후기와 사진, 신고, 운영자 확인. 화면을 그리는 app.js는 REVIEWS의 함수만 부른다
import * as fb from "./sdk.js";
import { db, leaving, need, ref, renamed, Say, who, why } from "./account.js";
const $ = (s, el = document) => el.querySelector(s), esc = v => APP.esc(v);
const col = (name, ...cs) => fb.getDocs(fb.query(fb.collection(db, name), ...cs.map(([k, v]) => fb.where(k, "==", v)), fb.limit(200))).then(s => s.docs.map(d => ({ id: d.id, ...d.data() })));
const WHY = [["face", "얼굴이나 차 번호가 보여요"], ["mine", "내 사진이거나 내가 나와요"], ["abuse", "욕설이나 비방이에요"], ["false", "사실과 달라요"], ["ad", "광고예요"], ["etc", "다른 이유예요"]], MAX = 3;
const stars = n => `<span class="stars" role="img" aria-label="별 다섯 개 가운데 ${n}개">${"★".repeat(n)}<i>${"★".repeat(5 - n)}</i></span>`;
const when = t => t?.toDate ? t.toDate().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }) : "";
const blobs = new Map(), src = p => { if (!blobs.has(p.id)) blobs.set(p.id, URL.createObjectURL(new Blob([p.data.toUint8Array()], { type: "image/jpeg" }))); return blobs.get(p.id); };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
// 처리방침에 적은 날부터 코트 환경과 나눠 받는 별점을 받는다
const infoFrom = globalThis.BARO_SITE.infoFrom || "", infoOn = () => !!infoFrom && today() >= infoFrom;
const PART = [["floor", "바닥"], ["care", "관리"], ["rest", "쉴 곳"]];
const cache = new Map(); let court = "", boss = null, form = null;

async function load(c, fresh) {
  if (!fresh && cache.has(c)) return cache.get(c);
  const me = who()?.uid, seen = ["c", c], open = ["hidden", false];
  const [vs, rs, ps, mine, myPics] = await Promise.all([col("infos", seen).catch(() => []), col("reviews", seen, open), col("photos", seen, open), me ? fb.getDoc(ref("reviews", c + "_" + me)) : null, me ? col("photos", seen, ["uid", me]) : []]);
  const all = new Map(rs.map(r => [r.id, r])); if (mine?.exists()) all.set(mine.id, { id: mine.id, ...mine.data() });
  const pics = new Map([...ps, ...myPics].map(p => [p.id, p])), out = { me, rs: [...all.values()].sort((a, b) => (b.uid === me) - (a.uid === me) || (b.at?.toMillis?.() || 0) - (a.at?.toMillis?.() || 0)), ps: [...pics.values()].sort((a, b) => a.id.localeCompare(b.id)) };
  out.vs = vs; FACTS.votes.set(c, vs); APP.about(c); cache.set(c, out); return out;
}
const forget = c => { cache.delete(c); if (court === c) return show(c); };

// ── 코트 창 아래의 후기 ──
const pic = p => `<button type="button" class="pic" data-rv="see" data-id="${esc(p.id)}"><img src="${src(p)}" alt="코트 사진" loading="lazy">${p.wait ? "<em>확인 중</em>" : p.hidden ? "<em>가려짐</em>" : ""}</button>`;
const one = (r, d) => { const own = r.uid === d.me, ps = d.ps.filter(p => p.uid === r.uid); return `<article class="rv"><p class="rvh"><b>${esc(r.nick)}</b>${stars(r.stars)}<span>${when(r.at)}</span></p>${PART.some(([k]) => r[k]) ? `<p class="rvp">${PART.filter(([k]) => r[k]).map(([k, t]) => `${t} ${r[k]}점`).join(" · ")}</p>` : ""}${r.hidden ? `<p class="warn">신고가 들어와 가려졌어요. 운영자가 확인하고 있어요.</p>` : ""}${r.text ? `<p class="rvt">${esc(r.text)}</p>` : ""}${ps.length ? `<div class="pics">${ps.map(pic).join("")}</div>` : ""}<p class="rva">${own ? `<button class="txt" data-rv="write">고치기</button><button class="txt" data-rv="drop" data-id="${esc(r.id)}">지우기</button>` : `<button class="txt" data-rv="flag" data-kind="reviews" data-id="${esc(r.id)}">신고</button>${boss?.yes ? `<button class="txt" data-rv="hide" data-kind="reviews" data-id="${esc(r.id)}">가리기 (운영자)</button>` : ""}`}</p></article>`; };
async function show(c) {
  court = c; const el = $("#rv"); if (!el || el.dataset.c !== c) return;
  if (!cache.has(c)) el.innerHTML = `<h3>후기와 사진</h3><p class="sub">불러오는 중이에요.</p>`;
  let d; try { d = await load(c); } catch { if ($("#rv")?.dataset.c === c) $("#rv").innerHTML = `<h3>후기와 사진</h3><p class="sub">후기를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>`; return; }
  const box = $("#rv"); if (box?.dataset.c !== c) return;
  const pub = d.rs.filter(r => !r.hidden), mean = (k, xs = pub.filter(r => r[k])) => xs.length ? (xs.reduce((a, r) => a + r[k], 0) / xs.length).toFixed(1) : "", parts = PART.map(([k, t]) => [t, mean(k)]).filter(([, v]) => v), loose = d.ps.filter(p => !d.rs.some(r => r.uid === p.uid)), mine = d.rs.some(r => r.uid === d.me);
  box.innerHTML = `<div class="rvtop"><h3>후기와 사진</h3>${mine ? "" : `<button class="go alt" data-rv="write">후기 쓰기</button>`}</div>${pub.length ? `<div class="sum"><b>${mean("stars")}</b><p>${stars(Math.round(mean("stars")))} 후기 ${pub.length}개${parts.length ? `<br>${parts.map(([t, v]) => `${t} <strong>${v}</strong>`).join(" · ")}` : ""}</p></div>` : ""}${loose.length ? `<div class="pics">${loose.map(pic).join("")}</div>` : ""}${d.rs.map(r => one(r, d)).join("") || `<p class="sub">아직 후기가 없어요. 바닥 상태, 조명, 주차처럼 가 본 사람만 아는 것을 알려 주세요.</p>`}`;
}

// ── 쓰기 ──
// 다시 그려서 저장하므로 사진 속 촬영 위치, 시각, 기기 이름이 함께 지워진다
async function shrink(file) {
  let img; try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Say("이 사진은 열 수 없어요. JPG나 PNG 사진으로 골라 주세요."); }
  const make = async (w, h, q, sx = 0, sy = 0, sw = img.width, sh = img.height) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(img, sx, sy, sw, sh, 0, 0, w, h); return new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/jpeg", q))).arrayBuffer()); };
  if (Math.min(img.width, img.height) < 300) throw new Say("사진이 너무 작아요. 더 큰 사진으로 골라 주세요.");
  let out, w, h;
  for (const [side, q] of [[1280, .78], [1280, .62], [1080, .6], [900, .5], [720, .45]]) { const k = Math.min(1, side / Math.max(img.width, img.height)); w = Math.round(img.width * k); h = Math.round(img.height * k); out = await make(w, h, q); if (out.length <= 280000) break; }
  // 목록 카드와 같은 가로 5 : 세로 4로 가운데를 자른다
  const r = Math.min(img.width / 5, img.height / 4), sw = r * 5, sh = r * 4; let small; for (const q of [.7, .5, .3]) { small = await make(320, 256, q, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh); if (small.length <= 38000) break; }
  img.close(); if (out.length > 300000 || small.length > 40000) throw new Say("사진을 줄이지 못했어요. 다른 사진으로 골라 주세요."); return { data: out, small, w, h, url: URL.createObjectURL(new Blob([out], { type: "image/jpeg" })) };
}
const slots = () => `<div class="pics">${form.keep.map(p => `<span class="pic"><img src="${src(p)}" alt="올린 사진"><button type="button" data-rv="unpic" data-id="${esc(p.id)}" aria-label="사진 빼기">✕</button></span>`).join("")}${form.add.map((p, i) => `<span class="pic"><img src="${p.url}" alt="고른 사진"><button type="button" data-rv="unadd" data-id="${i}" aria-label="사진 빼기">✕</button></span>`).join("")}${form.keep.length + form.add.length < MAX ? `<label class="pic plus">사진 넣기<input type="file" accept="image/*" multiple data-rvfile></label>` : ""}</div>`;
const PICNOTE = `<p class="sub">사진은 ${MAX}장까지, 운영자가 확인한 뒤에 보여요. 촬영 위치 정보는 지우고 올려요. 다른 사람의 얼굴이나 차 번호가 보이는 사진, 직접 찍지 않은 사진은 올리지 마세요.</p>`;
async function write(c) {
  const d = await load(c, true), old = d.rs.find(r => r.uid === d.me); form = { c, old, keep: d.ps.filter(p => p.uid === d.me), drop: [], add: [] };
  APP.open(old ? "후기 고치기" : "후기 쓰기", `<form data-rvform><p class="sub">${esc(APP.courts().get(c)?.name)}</p><fieldset class="rate"><legend>얼마나 좋았나요?</legend>${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="stars" id="st${n}" value="${n}" required${old?.stars === n ? " checked" : ""}><label for="st${n}" aria-label="${n}점">★</label>`).join("")}</fieldset>${infoOn() ? PART.map(([k, t]) => `<fieldset class="rate sm"><legend>${t} <em>선택</em></legend>${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="${k}" id="${k}${n}" value="${n}"${old?.[k] === n ? " checked" : ""}><label for="${k}${n}" aria-label="${t} ${n}점">★</label>`).join("")}</fieldset>`).join("") : ""}<label>후기<textarea name="text" rows="4" maxlength="500" placeholder="바닥 상태, 조명, 주차, 샤워실은 어땠나요?">${esc(old?.text)}</textarea></label><div id="rvpics">${slots()}</div>${PICNOTE}<p class="sub">후기와 닉네임은 누구나 볼 수 있고 언제든 지울 수 있어요. <a href="terms.html" target="_blank" rel="noopener">이용약관</a></p><p class="err" role="alert"></p><button class="go wide">올리기</button></form>`);
}
async function save(el) {
  const v = new FormData(el), c = form.c, me = who(), id = c + "_" + me.uid, now = fb.serverTimestamp(), b = fb.writeBatch(db), text = v.get("text").trim();
  const data = { stars: +v.get("stars"), text, at: now, nick: me.nick }; for (const [k] of PART) if (v.get(k)) data[k] = +v.get(k);
  if (form.old) b.update(ref("reviews", id), data); else b.set(ref("reviews", id), { c, uid: me.uid, ...data, flags: 0, hidden: false, checked: false });
  for (const p of form.drop) { b.delete(ref("photos", p.id)); b.delete(ref("thumbs", p.id)); }
  await b.commit(); const fresh = !form.old, n = form.add.length;
  await sendPics(id, () => { form.old = { ...data }; return "후기는 올렸는데 사진은 올리지 못했어요. 다시 눌러 주세요."; });
  form = null; cache.delete(c); if (!fresh && !n) { back(c); return APP.toast("후기를 고쳤어요."); } await thanks(c, "review", { n });
}
async function sendPics(id, failed) {
  const c = form.c, me = who(), now = fb.serverTimestamp();
  // 자리가 빈 번호에 넣는다. 방금 지운 번호도 다시 쓰므로 지우기를 먼저 끝낸다
  if (form.add.length) {
    const free = ["0", "1", "2"].filter(n => !form.keep.some(p => p.id === id + "_" + n)), a = fb.writeBatch(db);
    form.add.forEach((p, i) => { const pid = id + "_" + free[i]; a.set(ref("photos", pid), { c, uid: me.uid, data: fb.Bytes.fromUint8Array(p.data), w: p.w, h: p.h, at: now, wait: true, flags: 0, hidden: true, checked: false }); a.set(ref("thumbs", pid), { c, uid: me.uid, data: fb.Bytes.fromUint8Array(p.small), at: now, hidden: true }); blobs.delete(pid); });
    try { await a.commit(); } catch (e) { console.error(e); form.drop = []; throw new Say(failed()); }
  }
}
// 사진만 올리기: 후기를 쓰지 않아도 된다
async function photos(c) {
  const d = await load(c, true); form = { c, keep: d.ps.filter(p => p.uid === d.me), drop: [], add: [] };
  APP.open("내가 사진 추가하기", `<form data-rvpics><p class="sub">${esc(APP.courts().get(c)?.name)}</p><p>바닥, 쉴 곳, 코트 전체가 보이는 사진이 가장 도움이 돼요.</p><div id="rvpics">${slots()}</div>${PICNOTE}<p class="err" role="alert"></p><button class="go wide">올리기</button></form>`);
}
async function savePics() {
  const c = form.c, n = form.add.length, cut = form.drop.length; if (!n && !cut) throw new Say("사진을 골라 주세요.");
  if (cut) { const b = fb.writeBatch(db); for (const p of form.drop) { b.delete(ref("photos", p.id)); b.delete(ref("thumbs", p.id)); } await b.commit(); form.drop = []; }
  await sendPics(c + "_" + who().uid, () => "사진을 올리지 못했어요. 잠시 뒤 다시 눌러 주세요.");
  form = null; cache.delete(c); if (n) await thanks(c, "photo", { n }); else { back(c); APP.toast("사진을 뺐어요."); }
}

// ── 코트 환경 알려 주기 ──
let facts = null;
const factPick = (a, v) => `<fieldset class="fq"><legend>${a.q}</legend><div>${a.o.map(([k, t]) => `<button type="button" data-rv="fact" data-k="${a.k}" data-v="${k}" aria-pressed="${v === k}">${t}</button>`).join("")}</div></fieldset>`;
async function info(c) {
  const court = APP.courts().get(c), d = await load(c, true), old = d.vs.find(x => x.uid === d.me); facts = { c, was: { ...old?.v }, v: { ...old?.v }, t: { ...old?.t } };
  APP.open("내가 정보 업데이트하기", `<form data-rvfacts><p class="sub">${esc(court?.name)}</p><p>직접 본 것만 골라 주세요. 하나만 골라도 돼요.</p>${FACTS.asks(court || {}).map(a => factPick(a, facts.v[a.k])).join("")}<p class="sub">고른 답과 닉네임은 누구나 볼 수 있어요. 한 번 더 누르면 답을 지워요.</p><p class="err" role="alert"></p><button class="go wide">알려 주기</button></form>`);
}
async function saveInfo(c, v, t) {
  const me = who(), id = ref("infos", c + "_" + me.uid);
  if (Object.keys(v).length) await fb.setDoc(id, { c, uid: me.uid, nick: me.nick, v, t, at: fb.serverTimestamp() }); else await fb.deleteDoc(id);
  cache.delete(c);
}
async function saveFacts() {
  const { c, was, v, t, touched = new Set() } = facts, now = today(); if (!touched.size) throw new Say("하나만 골라 주세요.");
  const at = Object.fromEntries(Object.keys(v).map(k => [k, touched.has(k) || !t[k] ? now : t[k]]));
  await saveInfo(c, v, at); facts = null; const more = [...touched].filter(k => v[k]); if (more.length) await thanks(c, "info", { v: Object.fromEntries(more.map(k => [k, v[k]])) }); else { back(c); APP.toast("답을 지웠어요."); }
}
// 친 다음에 아직 모르는 것 하나만 묻는다
async function ask(c) {
  if (!infoOn()) return; const court = APP.courts().get(c), d = await load(c).catch(() => null); if (!court || !d) return;
  const t = FACTS.tally(d.vs), known = FACTS.known(court), mine = d.vs.find(x => x.uid === d.me)?.v || {}, a = FACTS.asks(court).find(a => !mine[a.k] && !t[a.k] && !known[a.k]); if (!a || $("#sheet").open) return;
  APP.open("하나만 알려 주세요", `<p class="sub">${esc(court.name)}</p><fieldset class="fq big1"><legend>${a.q}</legend><div>${a.o.map(([k, s]) => `<button type="button" data-rv="quick" data-c="${esc(c)}" data-k="${a.k}" data-v="${k}">${s}</button>`).join("")}</div></fieldset><p class="sub">고른 답과 닉네임은 누구나 볼 수 있어요.</p><button class="txt" data-close>다음에 할게요</button>`);
}
async function quick(c, k, v) { const d = await load(c, true), old = d.vs.find(x => x.uid === d.me); await saveInfo(c, { ...old?.v, [k]: v }, { ...old?.t, [k]: today() }); await thanks(c, "info", { v: { [k]: v } }); }

// ── 감사 인사: 실제로 센 것만 말한다 ──
let helped = null; // 내가 후기, 사진, 정보를 하나라도 남긴 코트
async function count() { const me = who()?.uid; if (!me) return helped = null; const all = await Promise.all(["reviews", "photos", "infos"].map(n => col(n, ["uid", me]).catch(() => []))); return helped = { me, cs: new Set(all.flat().map(x => x.c)) }; }
const WARM = ["덕분에 너른코트가 더 좋은 앱이 되고 있어요.", "다음에 오는 분들이 훨씬 편하게 칠 수 있겠어요.", "직접 가 본 분의 이야기만큼 든든한 정보가 없어요."];
const GAIN = [["sun", ["one", "both"], "이제 이 코트에 오는 분들이 선글라스를 챙길 수 있어요."], ["room", ["room", "shade", "bench"], "기다리거나 쉴 곳을 찾는 분들이 헤매지 않겠어요."], ["room", ["none"], "이제 앉을 곳이 없다는 걸 미리 알고 올 수 있어요."], ["light", ["dim", "none"], "저녁에 오려던 분들이 미리 알 수 있어요."], ["dry", ["fast", "slow"], "비 온 다음 날 갈지 말지 정하기 쉬워졌어요."], ["water", ["no"], "이제 다들 물을 챙겨 올 수 있어요."]];
async function thanks(c, what, { n = 0, v = {} } = {}) {
  const me = who(), [d] = await Promise.all([load(c, true).catch(() => null), count().catch(() => {})]), k = helped?.cs.size || 1, name = APP.courts().get(c)?.name || "이 코트";
  const first = d && (what === "info" ? d.vs.length === 1 : what === "review" && d.rs.length === 1), good = GAIN.find(([q, xs]) => xs.includes(v[q]))?.[2];
  const say = [WARM[k % WARM.length], good, first && `${name}의 ${what === "info" ? "환경을" : "후기를"} 처음 남겨 주셨어요.`, n && `사진 ${n}장은 운영자가 확인하면 모두에게 보여요.`, k > 1 && `지금까지 코트 ${k}곳을 도와주셨어요.`].filter(Boolean);
  const mine = { photo: d?.ps.some(p => p.uid === me.uid), info: !infoOn() || d?.vs.some(x => x.uid === me.uid), write: d?.rs.some(r => r.uid === me.uid) }, next = [["info", "정보도 알려 주기"], ["photo", "사진도 추가하기"], ["write", "후기도 쓰기"]].find(([a]) => !mine[a]);
  court = c; APP.open("고맙습니다", `<div class="thx"><i class="ball"></i><h3>${esc(me.nick)}님, 감사합니다!</h3>${say.map(s => `<p>${esc(s)}</p>`).join("")}</div>${next ? `<button class="go wide" data-rv="${next[0]}">${next[1]}</button>` : ""}<button class="go alt wide" data-rv="back" data-id="${esc(c)}">코트로 돌아가기</button>`); APP.draw();
}
const back = c => APP.courts().get(c) ? APP.court(c) : APP.close();
async function wipe(id, ps) { const b = fb.writeBatch(db); b.delete(ref("reviews", id)); for (const p of ps) { b.delete(ref("photos", p)); b.delete(ref("thumbs", p)); } await b.commit(); }

// ── 신고 ──
const flagSheet = (kind, id) => APP.open("신고하기", `<form data-rvflag data-kind="${esc(kind)}" data-id="${esc(id)}"><p>어떤 문제가 있나요?</p><div class="reasons">${WHY.map(([k, t]) => `<label class="ck"><input type="radio" name="why" value="${k}" required><span>${t}</span></label>`).join("")}</div><p class="sub">운영자가 확인하고 지우거나 그대로 둬요. 세 명이 신고하면 확인할 때까지 가려요. 급하면 ${esc(globalThis.BARO_SITE.contact)}로 알려 주세요.</p><p class="err" role="alert"></p><button class="go wide">신고하기</button></form>`);
async function flag(el) {
  const { kind, id } = el.dataset, me = who().uid, slip = ref("reports", `${kind}_${id}_${me}`); if ((await fb.getDoc(slip).catch(() => null))?.exists()) throw new Say("이미 신고했어요. 운영자가 확인하고 있어요.");
  const now = await fb.getDoc(ref(kind, id)).catch(() => null); if (!now?.exists()) throw new Say("이미 지워졌거나 가려졌어요.");
  const d = now.data(); if (d.uid === me) throw new Say("내가 올린 것은 신고할 수 없어요. 지우기를 눌러 주세요.");
  const flags = d.flags + 1, hidden = d.hidden || (flags >= 3 && !d.checked), b = fb.writeBatch(db);
  b.set(slip, { kind, target: id, uid: me, why: new FormData(el).get("why"), at: fb.serverTimestamp() }); b.update(ref(kind, id), { flags, hidden }); if (kind === "photos" && hidden && !d.hidden) b.update(ref("thumbs", id), { hidden });
  await b.commit(); cache.delete(d.c); back(d.c); APP.toast("신고했어요. 확인할게요.");
}

// ── 운영자: 사진 확인과 신고 처리 ──
async function isBoss() { const me = who()?.uid; if (!me) return false; if (boss?.uid !== me) boss = { uid: me, yes: (await fb.getDoc(ref("admins", me)).catch(() => null))?.exists() || false }; return boss.yes; }
let work = null;
const onDesk = () => $("#sheet")?.open && $("#sheetin h2")?.textContent === "운영자 확인";
async function desk(again) {
  const flagged = async name => (await fb.getDocs(fb.query(fb.collection(db, name), fb.where("flags", ">", 0), fb.limit(100)))).docs.map(d => ({ id: d.id, kind: name, ...d.data() }));
  const [wait, rs, ps, slips] = await Promise.all([col("photos", ["wait", true]), flagged("reviews"), flagged("photos"), fb.getDocs(fb.query(fb.collection(db, "reports"), fb.limit(300))).then(s => s.docs.map(d => d.data()))]);
  work = { n: wait.length + rs.length + ps.length }; if (again === true && !onDesk()) return; // 그사이 다른 창을 열었으면 덮지 않는다
  const place = c => esc(APP.courts().get(c)?.name || c), whys = x => WHY.map(([k, t]) => [t, slips.filter(s => s.kind === x.kind && s.target === x.id && s.why === k).length]).filter(([, n]) => n).map(([t, n]) => `${t} ${n}`).join(", "), b = (act, t, x, cls = "go alt") => `<button class="${cls}" data-rv="${act}" data-kind="${x.kind || "photos"}" data-id="${esc(x.id)}" data-uid="${esc(x.uid)}">${t}</button>`;
  APP.open("운영자 확인", `<h3>확인할 사진 ${wait.length}장</h3><p class="sub">얼굴, 차 번호, 광고, 코트와 상관없는 사진이면 지워 주세요.</p>${wait.map(p => `<article class="rv"><p class="rvh"><b>${place(p.c)}</b><span>${when(p.at)}</span></p><img class="big" src="${src(p)}" alt="확인할 사진"><div class="acts">${b("ok", "보이게 하기", p, "go")}${b("no", "지우기", p)}</div></article>`).join("") || `<p class="sub">없어요.</p>`}<h3>신고 ${rs.length + ps.length}건</h3>${[...rs, ...ps].map(x => `<article class="rv"><p class="rvh"><b>${place(x.c)}</b><span>${x.hidden ? "가려짐" : "보이는 중"}</span></p>${x.kind === "photos" ? `<img class="big" src="${src(x)}" alt="신고된 사진">` : `<p class="rvt">${esc(x.nick)}: ${esc(x.text) || "글 없이 별점만"}</p>`}<p class="sub">${whys(x)}</p><div class="acts">${b("ok", "문제없음", x)}${b("no", "지우기", x, "go")}</div>${b("ban", "이 회원의 글쓰기 막기", x, "txt")}</article>`).join("") || `<p class="sub">없어요.</p>`}`);
}
// 삭제 요청을 받은 글을 바로 가린다. 신고 수를 1 이상으로 두어 운영자 확인 목록에 남게 한다
async function hide(kind, id) { const d = (await fb.getDoc(ref(kind, id))).data(), b = fb.writeBatch(db); b.update(ref(kind, id), { hidden: true, flags: d.flags || 1 }); if (kind === "photos") b.update(ref("thumbs", id), { hidden: true }); await b.commit(); cache.clear(); APP.toast("가렸어요. 운영자 확인에서 되돌리거나 지울 수 있어요."); back(d.c); pull(true); }
async function judge(act, kind, id, uid) {
  const b = fb.writeBatch(db), photo = kind === "photos";
  if (act === "no") for (const r of await col("reports", ["target", id])) b.delete(ref("reports", r.id));
  if (act === "ok") { const d = (await fb.getDoc(ref(kind, id))).data(); b.update(ref(kind, id), { flags: 0, hidden: false, ...(photo ? { wait: false } : {}), checked: d.flags > 0 || d.checked }); if (photo) b.update(ref("thumbs", id), { hidden: false }); }
  else if (act === "no" && photo) { b.delete(ref("photos", id)); b.delete(ref("thumbs", id)); }
  else if (act === "no") { b.delete(ref("reviews", id)); for (const n of [0, 1, 2]) { b.delete(ref("photos", `${id}_${n}`)); b.delete(ref("thumbs", `${id}_${n}`)); } }
  else b.set(ref("banned", uid), { at: fb.serverTimestamp() });
  await b.commit(); cache.clear(); if (act === "ban") APP.toast("이 회원은 이제 후기를 쓸 수 없어요."); await desk(true); pull(true);
}

// ── 목록 카드에 쓰는 실제 사진 ──
const TH = "baro-thumbs"; let thumbs = {};
try { thumbs = JSON.parse(localStorage.getItem(TH) || "{}").m || {}; } catch {}
async function pull(now) {
  try {
    const old = JSON.parse(localStorage.getItem(TH) || "{}"); if (!now && Date.now() - old.at < 3 * 36e5) return;
    const m = {}; for (const t of (await fb.getDocs(fb.query(fb.collection(db, "thumbs"), fb.where("hidden", "==", false), fb.limit(80)))).docs.map(d => d.data())) m[t.c] ||= "data:image/jpeg;base64," + t.data.toBase64();
    thumbs = m; try { localStorage.setItem(TH, JSON.stringify({ at: Date.now(), m })); } catch {} APP.draw();
  } catch (e) { console.error(e?.code || e); }
}

// ── 누르기 ──
async function run(el, job) { const e = $(".err", el.closest("form") || document.createElement("p")); if (e) e.textContent = ""; el.disabled = true; try { await job(); } catch (x) { if (!(x instanceof Say)) console.error(x?.code || x); const t = x?.code === "permission-denied" ? "지금은 할 수 없어요. 로그인을 다시 하거나 잠시 뒤 해 주세요." : why(x); e?.isConnected ? e.textContent = t : APP.toast(t); } finally { el.disabled = false; } }
const DO = {
  write: () => { const c = court; need(() => write(c), "후기와 사진을 남기려면 로그인해 주세요."); },
  flag: d => need(() => flagSheet(d.kind, d.id), "신고하려면 로그인해 주세요. 장난 신고를 막기 위해서예요."),
  photo: () => { const c = court; need(() => photos(c), "사진을 추가하려면 로그인해 주세요."); },
  info: () => { const c = court; need(() => info(c), "코트 정보를 알려 주려면 로그인해 주세요."); },
  fact: d => { const on = facts.v[d.k] === d.v; (facts.touched ||= new Set()).add(d.k); if (on) { delete facts.v[d.k]; if (!facts.was[d.k]) facts.touched.delete(d.k); } else facts.v[d.k] = d.v; document.querySelectorAll(`[data-rv=fact][data-k="${d.k}"]`).forEach(b => b.setAttribute("aria-pressed", b.dataset.v === facts.v[d.k])); },
  quick: d => { const { c, k, v } = d; court = c; need(() => quick(c, k, v), "알려 준 답을 저장하려면 로그인해 주세요."); },
  see: async d => { const p = (await load(court)).ps.find(p => p.id === d.id), c = court; if (!p) return; APP.open("코트 사진", `<img class="big" src="${src(p)}" alt="코트 사진"><p class="sub">${when(p.at)}${p.wait ? ". 운영자가 확인하면 다른 사람에게도 보여요." : ""}</p><div class="acts"><button class="go alt" data-rv="back" data-id="${esc(c)}">돌아가기</button>${p.uid === who()?.uid ? "" : `<button class="go alt" data-rv="flag" data-kind="photos" data-id="${esc(p.id)}">신고</button>`}${boss?.yes && !p.hidden ? `<button class="go alt" data-rv="hide" data-kind="photos" data-id="${esc(p.id)}">가리기 (운영자)</button>` : ""}</div>`); },
  back: d => back(d.id),
  drop: d => { const c = court; APP.open("후기 지우기", `<p>후기와 사진을 지울까요? 되돌릴 수 없어요.</p><div class="acts"><button class="go alt" data-rv="back" data-id="${esc(c)}">그대로 두기</button><button class="go" data-rv="dropok" data-id="${esc(d.id)}">지우기</button></div>`); },
  dropok: async d => { const c = court; await wipe(d.id, (await load(c)).ps.filter(p => p.uid === who().uid).map(p => p.id)); cache.delete(c); back(c); APP.toast("지웠어요."); },
  unpic: d => { const p = form.keep.find(p => p.id === d.id); form.keep = form.keep.filter(x => x !== p); form.drop.push(p); $("#rvpics").innerHTML = slots(); },
  unadd: d => { form.add.splice(+d.id, 1); $("#rvpics").innerHTML = slots(); },
  desk: () => desk(), hide: d => hide(d.kind, d.id), ok: d => judge("ok", d.kind, d.id), no: d => judge("no", d.kind, d.id), ban: d => judge("ban", d.kind, d.id, d.uid)
};
document.addEventListener("click", e => { const b = e.target.closest("[data-rv]"); if (b) run(b, async () => DO[b.dataset.rv](b.dataset)); });
document.addEventListener("change", e => { if (!e.target.matches("[data-rvfile]")) return; const el = e.target, room = MAX - form.keep.length - form.add.length, fs = [...el.files].slice(0, room); run(el, async () => { for (const f of fs) form.add.push(await shrink(f)); $("#rvpics").innerHTML = slots(); }); });
// 앱의 공통 submit 처리로 넘어가지 않게 먼저 받는다
document.addEventListener("submit", e => { const f = e.target; if (!f.matches("[data-rvform],[data-rvflag],[data-rvpics],[data-rvfacts]")) return; e.preventDefault(); e.stopImmediatePropagation(); run($("button.go", f), () => f.matches("[data-rvform]") ? save(f) : f.matches("[data-rvpics]") ? savePics() : f.matches("[data-rvfacts]") ? saveFacts() : flag(f)); }, true);

leaving.push(async uid => {
  const [rs, ps, ts, rp, vs] = await Promise.all(["reviews", "photos", "thumbs", "reports", "infos"].map(n => col(n, ["uid", uid]))), all = [...rs.map(x => ref("reviews", x.id)), ...ps.map(x => ref("photos", x.id)), ...ts.map(x => ref("thumbs", x.id)), ...rp.map(x => ref("reports", x.id)), ...vs.map(x => ref("infos", x.id))];
  for (let i = 0; i < all.length; i += 200) { const b = fb.writeBatch(db); all.slice(i, i + 200).forEach(r => b.delete(r)); await b.commit(); }
});
renamed.push(async (uid, nick) => { for (const k of ["reviews", "infos"]) for (const r of await col(k, ["uid", uid])) { const b = fb.writeBatch(db); b.update(ref(k, r.id), { nick }); await b.commit(); } cache.clear(); });

let last = "";
globalThis.REVIEWS = {
  photo: c => thumbs[c] || "", show,
  ask: c => ask(c).catch(e => console.error(e?.code || e)),
  // 코트 환경 아래의 두 버튼
  add: () => `<div class="acts">${infoOn() ? `<button class="go alt" data-rv="info">내가 정보 업데이트하기</button>` : ""}<button class="go alt" data-rv="photo">내가 사진 추가하기</button></div>${infoFrom && !infoOn() ? `<p class="sub">${+infoFrom.slice(5, 7)}월 ${+infoFrom.slice(8)}일부터 햇빛, 쉴 곳 같은 정보도 직접 알려 주실 수 있어요.</p>` : ""}`,
  // 내 테니스 화면: 내가 도운 코트와, 운영자에게만 보이는 줄
  card: () => (who() && helped?.me === who().uid ? `<div class="box helped"><p><strong>${helped.cs.size ? `${esc(who().nick)}님이 도와주신 코트 ${helped.cs.size}곳` : "다녀온 코트를 알려 주세요"}</strong></p><p>${helped.cs.size ? "감사합니다. 덕분에 너른코트가 더 좋은 앱이 되고 있어요." : "햇빛, 쉴 곳, 사진 한 장이 다음 분께 큰 도움이 돼요."}</p></div>` : "") + (boss?.yes && who() ? `<div class="line"><div><h3>운영자 확인</h3><p>${work ? `기다리는 사진과 신고 ${work.n}건` : "올라온 사진과 신고를 봐요."}</p></div><button class="go alt" data-rv="desk">열기</button></div>` : "")
};
// 로그인 상태가 바뀌면 내 글과 운영자 줄이 달라진다
addEventListener("baro:draw", async () => { const now = who()?.uid || ""; if (now === last) return; last = now; cache.clear(); if (now) { await Promise.all([isBoss(), count().catch(() => {})]); APP.draw(); } });
if ($("#rv")) show($("#rv").dataset.c);
pull(); if (Object.keys(thumbs).length) APP.draw();
