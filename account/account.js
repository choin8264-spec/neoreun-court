// 회원 기능: 가입, 로그인, 아이디·비밀번호 찾기, 내 정보, 탈퇴
// 앱은 로그인하지 않아도 모두 볼 수 있다. 후기를 쓰거나 신고할 때처럼 필요할 때만 need()로 로그인 화면을 연다
import * as fb from "./sdk.js";
const CFG = globalThis.BARO_SITE;
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");

const app = fb.initializeApp(CFG.firebase);
const auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence, fb.browserSessionPersistence] });
export const db = fb.getFirestore(app);
auth.languageCode = "ko";
if (CFG.emulator) { fb.connectAuthEmulator(auth, `http://${CFG.emulator}:9099`, { disableWarnings: true }); fb.connectFirestoreEmulator(db, CFG.emulator, 8085); }

// ── 규칙 ──
const NICK = /^[가-힣A-Za-z0-9_]{2,12}$/;
const tidy = s => s.normalize("NFC").trim().replace(/\s+/g, " ");
const nickId = n => n.toLowerCase();
const hintId = async (name, nick) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(name + "|" + nickId(nick))))].map(b => b.toString(16).padStart(2, "0")).join("");
const mask = email => { const [a, d] = email.split("@"); return a.slice(0, a.length > 3 ? 2 : 1) + "***@" + d; };
export class Say extends Error {}
const checkPw = (pw, again) => {
  if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new Say("비밀번호는 영문과 숫자를 섞어 8자 이상으로 정해 주세요.");
  if (pw !== again) throw new Say("비밀번호 두 개가 서로 달라요.");
};
const checkNick = n => { if (!NICK.test(n)) throw new Say("닉네임은 한글, 영문, 숫자, 밑줄(_)로 2~12자까지 쓸 수 있어요."); };
const checkName = n => { if ((!n && CFG.nameRequired) || n.includes("|")) throw new Say("이름을 다시 확인해 주세요."); };
const WHY = {
  "auth/email-already-in-use": "이미 가입된 이메일이에요. 로그인하거나 비밀번호 찾기를 눌러 주세요.",
  "auth/invalid-email": "이메일 주소를 다시 확인해 주세요.",
  "auth/invalid-credential": "이메일이나 비밀번호가 맞지 않아요.", "auth/wrong-password": "이메일이나 비밀번호가 맞지 않아요.", "auth/user-not-found": "이메일이나 비밀번호가 맞지 않아요.", "auth/invalid-login-credentials": "이메일이나 비밀번호가 맞지 않아요.",
  "auth/user-disabled": "이용이 정지된 계정이에요. 운영자에게 문의해 주세요.",
  "auth/too-many-requests": "시도가 너무 많았어요. 잠시 뒤 다시 해 주세요.",
  "auth/weak-password": "비밀번호가 너무 쉬워요. 더 길게 정해 주세요.", "auth/password-does-not-meet-requirements": "비밀번호가 조건에 맞지 않아요. 더 길게 정해 주세요.",
  "auth/network-request-failed": "인터넷 연결을 확인해 주세요.", "unavailable": "인터넷 연결을 확인해 주세요.",
  "auth/user-token-expired": "다시 로그인해 주세요.", "auth/requires-recent-login": "다시 로그인한 뒤 해 주세요."
};
export const why = e => e instanceof Say ? e.message : WHY[e?.code] || "처리하지 못했어요. 잠시 뒤 다시 해 주세요.";

// ── 회원 정보 읽고 쓰기 ──
export const ref = (...p) => fb.doc(db, ...p);
const nickTaken = async (nick, uid) => { const d = await fb.getDoc(ref("nicknames", nickId(nick))); return d.exists() && d.data().uid !== uid; };
async function writeProfile(user, next, old) {
  checkNick(next.nickname); checkName(next.name);
  if (await nickTaken(next.nickname, user.uid)) throw new Say("이미 쓰고 있는 닉네임이에요. 다른 이름으로 정해 주세요.");
  const b = fb.writeBatch(db), id = next.name && await hintId(next.name, next.nickname), now = fb.serverTimestamp();
  const data = { nickname: next.nickname };
  // 선택 항목은 동의한 시각을 함께 남기고, 비우면 둘 다 지운다
  for (const k of ["name", "address"]) {
    if (next[k]) { data[k] = next[k]; if (next[k] !== old?.[k] && !(k === "name" && CFG.nameRequired)) data[k + "ConsentAt"] = now; }
    else if (old) { data[k] = fb.deleteField(); data[k + "ConsentAt"] = fb.deleteField(); }
  }
  if (old) b.update(ref("users", user.uid), data); else b.set(ref("users", user.uid), { ...data, createdAt: now, termsAt: now, policy: CFG.policyVersion, over14: true });
  b.set(ref("nicknames", nickId(next.nickname)), { uid: user.uid });
  if (id) b.set(ref("idhints", id), { uid: user.uid, hint: mask(user.email) });
  if (old) {
    if (nickId(old.nickname) !== nickId(next.nickname)) b.delete(ref("nicknames", nickId(old.nickname)));
    const was = old.name && await hintId(old.name, old.nickname); if (was && was !== id) b.delete(ref("idhints", was));
  }
  try { await b.commit(); } catch (e) { if (e.code === "permission-denied" && await nickTaken(next.nickname, user.uid)) throw new Say("방금 다른 분이 이 닉네임을 정했어요. 다른 이름으로 정해 주세요."); throw e; }
}
async function eraseProfile(user, p) {
  if (!p) return;
  for (const f of leaving) await f(user.uid);
  const b = fb.writeBatch(db);
  b.delete(ref("nicknames", nickId(p.nickname))); if (p.name) b.delete(ref("idhints", await hintId(p.name, p.nickname))); b.delete(ref("users", user.uid));
  await b.commit();
}
const prove = pw => fb.reauthenticateWithCredential(auth.currentUser, fb.EmailAuthProvider.credential(auth.currentUser.email, pw));

// ── 상태 ──
let phase = "loading", view = "login", me = null, hold = false, sentAt = 0, want = null, wanted = false;
export const leaving = [], renamed = []; // 탈퇴하거나 닉네임을 바꿀 때 함께 할 일 (reviews.js)
export const who = () => phase === "in" ? { uid: auth.currentUser.uid, nick: me.nickname } : null;
// 로그인이 필요한 일. 이미 로그인했으면 바로, 아니면 로그인을 마친 뒤에 이어서 한다
export function need(job, why = "") { if (phase === "in") return job(); wanted = true; want = job; reason = why; view = "login"; document.querySelectorAll("dialog[open]").forEach(d => d.close()); draw(); $("input", gate)?.focus(); }
const drop = () => { wanted = false; want = null; reason = ""; view = "login"; };
let reason = "";
const gate = document.createElement("div"); gate.id = "acc";
const sheet = document.createElement("dialog"); sheet.id = "accsheet";
document.body.append(gate, sheet);
async function sync() {
  if (hold) return;
  const u = auth.currentUser; me = null;
  if (!u) phase = "out";
  else {
    phase = "loading"; draw();
    try {
      const d = await fb.getDoc(ref("users", u.uid)); if (auth.currentUser !== u || hold) return;
      if (!d.exists()) phase = "blank";
      else { me = d.data(); phase = u.emailVerified ? "in" : "mail"; if (phase === "in") fixHint(u); }
    } catch { phase = "error"; }
  }
  draw();
}
// 이메일을 바꾼 뒤 아이디 찾기에 옛 이메일이 나오지 않게 맞춘다
async function fixHint(u) { if (!me.name) return; try { const r = ref("idhints", await hintId(me.name, me.nickname)), d = await fb.getDoc(r); if (d.data()?.hint !== mask(u.email)) { const b = fb.writeBatch(db); b.set(r, { uid: u.uid, hint: mask(u.email) }); await b.commit(); } } catch {} }

// ── 화면 조각 ──
const fld = (id, label, attrs = "", tip = "") => `<label for="ac-${id}"><span>${label}</span><input id="ac-${id}" name="${id}" ${attrs}>${tip ? `<small>${tip}</small>` : ""}</label>`;
const pwNew = `type="password" autocomplete="new-password" required minlength="8" maxlength="100"`;
const ck = (id, html, req) => `<label class="ck"><input type="checkbox" name="${id}"${req ? " required" : ""}><span>${html}</span></label>`;
const err = `<p class="err" role="alert"></p>`;
const policy = `<a href="privacy.html" target="_blank" rel="noopener">개인정보 처리방침</a>`;
const btn = (act, t, cls = "txt") => `<button type="button" class="${cls}" data-acc="${act}">${t}</button>`;
const NAME = !CFG.nameRequired;
const profileFields = (p = {}) => fld("nickname", "닉네임", `required minlength="2" maxlength="12" autocomplete="nickname" value="${esc(p.nickname)}"`, "한글, 영문, 숫자, 밑줄로 2~12자") + fld("name", "이름" + (NAME ? " <em>선택</em>" : ""), `${NAME ? "" : "required "}maxlength="30" autocomplete="name" value="${esc(p.name)}"`, NAME ? "적어 두면 나중에 아이디(이메일)를 찾을 수 있어요." : "아이디를 찾을 때 써요.") + (NAME ? okBox("name", "이름", "아이디 찾기에 쓰고") : "") + fld("address", "주소 <em>선택</em>", `maxlength="100" autocomplete="street-address" placeholder="예: 금천구 시흥동" value="${esc(p.address)}"`, "가까운 코트를 찾는 데만 써요. 동네까지만 적어도 돼요.") + okBox("address", "주소", "가까운 코트를 찾는 데 쓰고");
const okBox = (k, t, use) => `<div class="addrok" data-ok="${k}" hidden>${ck(k + "ok", `<b>[선택]</b> ${t} 수집·이용에 동의해요. ${use} 탈퇴하거나 지울 때까지 보관해요. 동의하지 않아도 가입하고 모든 코트를 볼 수 있어요.`)}</div>`;
const consent = `<fieldset><legend>가입 확인</legend>${ck("over14", "<b>[필수]</b> 만 14세 이상이에요.", 1)}${ck("agree", `<b>[필수]</b> <a href="terms.html" target="_blank" rel="noopener">이용약관</a>에 동의해요.`, 1)}
<div class="use"><p><b>가입에 쓰는 정보 안내</b></p><p>${CFG.nameRequired ? "이메일, 비밀번호, 닉네임, 이름" : "이메일, 비밀번호, 닉네임"}은 로그인과 계정 찾기 등 회원 서비스에 꼭 필요해서 따로 동의를 받지 않고 써요. 탈퇴하면 지워요. 주민등록번호는 받지 않아요. 자세한 내용은 ${policy}에 있어요.</p></div></fieldset>`;
const page = (title, body, sub = "") => `<div class="accin"><div class="acctop"><p class="brand"><i></i>${esc(CFG.name)}</p><button type="button" class="x" data-acc="shut" aria-label="닫기">✕</button></div><h1>${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ""}${body}<footer>${policy}<a href="terms.html" target="_blank" rel="noopener">이용약관</a><span>운영: ${esc(CFG.operator)}</span></footer></div>`;
const G = {
  login: () => page("로그인", `<form data-form="login">${fld("email", "이메일", `type="email" required autocomplete="username" inputmode="email"`)}${fld("pw", "비밀번호", `type="password" required autocomplete="current-password"`)}${ck("keep", "로그인 유지")}${err}<button class="go">로그인</button></form><div class="links">${btn("go:findid", "아이디 찾기")}${btn("go:findpw", "비밀번호 찾기")}</div><div class="join"><p>아직 회원이 아니세요?</p>${btn("go:join", "회원가입", "go alt")}</div>`, reason || "후기와 사진을 남길 때만 로그인해요."),
  join: () => page("회원가입", `<form data-form="join">${fld("email", "이메일", `type="email" required maxlength="100" autocomplete="username" inputmode="email"`, "로그인할 때 아이디로 써요. 인증 메일을 보내 드려요.")}${fld("pw", "비밀번호", pwNew, "영문과 숫자를 섞어 8자 이상")}${fld("pw2", "비밀번호 확인", pwNew)}${profileFields()}${consent}${err}<button class="go">가입하기</button></form><div class="links">${btn("go:login", "이미 회원이에요")}</div>`),
  findid: () => page("아이디 찾기", `<form data-form="findid">${fld("name", "이름", `required maxlength="30" autocomplete="name"`)}${fld("nickname", "닉네임", `required maxlength="12" autocomplete="nickname"`)}${err}<button class="go">찾기</button></form><div id="found" role="status"></div><div class="links">${btn("go:findpw", "비밀번호 찾기")}${btn("go:login", "로그인으로")}</div>`, `아이디는 가입할 때 쓴 이메일이에요. 이름과 닉네임이 맞으면 일부를 가려서 보여 드려요.${NAME ? " 가입할 때 이름을 적지 않았다면 찾을 수 없어요." : ""}`),
  findpw: () => page("비밀번호 찾기", `<form data-form="findpw">${fld("email", "가입한 이메일", `type="email" required autocomplete="username" inputmode="email"`)}${err}<button class="go">재설정 메일 받기</button></form><div id="found" role="status"></div><div class="links">${btn("go:findid", "아이디 찾기")}${btn("go:login", "로그인으로")}</div>`, "새 비밀번호를 정할 수 있는 링크를 메일로 보내 드려요."),
  mail: () => page("메일함을 확인해 주세요", `<div class="box"><p><strong>${esc(auth.currentUser.email)}</strong></p><p>메일 안의 링크를 누르면 가입이 끝나요. 안 보이면 스팸함도 확인해 주세요.</p></div>${err}${btn("checked", "인증했어요", "go wide")}${btn("resend", "메일 다시 보내기", "go alt wide")}<div class="links">${btn("logout", "로그아웃")}${btn("leave", "가입 취소")}</div>`),
  blank: () => page("회원 정보를 마저 적어 주세요", `<form data-form="blank">${profileFields()}${consent}${err}<button class="go">저장</button></form><div class="links">${btn("logout", "로그아웃")}${btn("leave", "가입 취소")}</div>`),
  error: () => page("회원 정보를 불러오지 못했어요", `<p class="lead">인터넷 연결을 확인하고 다시 해 주세요.</p>${btn("retry", "다시 불러오기", "go wide")}<div class="links">${btn("logout", "로그아웃")}</div>`),
  loading: () => `<p class="wait" role="status">불러오는 중이에요.</p>`
};
function draw() {
  const inside = phase === "in" || !wanted; document.documentElement.classList.toggle("locked", !inside);
  gate.hidden = inside; gate.innerHTML = inside ? "" : G[phase === "out" ? view : phase](); gate.scrollTop = 0;
  if (!inside && sheet.open) sheet.close();
  if (phase === "in" && wanted) { const job = want; drop(); Promise.resolve(job?.()).catch(e => { console.error(e?.code || e); show("안내", `<p class="lead">${esc(why(e))}</p>`); }); }
  dispatchEvent(new Event("baro:draw"));
}
export const show = (title, html) => { sheet.innerHTML = `<div class="accin"><div class="sh"><h2>${title}</h2><button type="button" class="x" data-acc="close" aria-label="닫기">✕</button></div>${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
const S = {
  info: () => show("내 정보", `<dl><dt>이메일</dt><dd>${esc(auth.currentUser.email)}</dd><dt>이름</dt><dd>${esc(me.name || "적지 않음")}</dd><dt>닉네임</dt><dd>${esc(me.nickname)}</dd><dt>주소</dt><dd>${esc(me.address || "적지 않음")}</dd><dt>가입일</dt><dd>${me.createdAt?.toDate ? me.createdAt.toDate().toLocaleDateString("ko-KR") : ""}</dd></dl>${btn("s:edit", "정보 고치기", "go wide")}${btn("s:pw", "비밀번호 바꾸기", "go alt wide")}${btn("s:email", "이메일 바꾸기", "go alt wide")}<div class="links">${btn("logout", "로그아웃")}${btn("leave", "회원 탈퇴")}</div><p class="see">${policy}</p>`),
  edit: () => show("정보 고치기", `<form data-form="edit">${profileFields(me)}${err}<button class="go">저장</button></form>`),
  pw: () => show("비밀번호 바꾸기", `<form data-form="pw">${fld("old", "지금 비밀번호", `type="password" required autocomplete="current-password"`)}${fld("pw", "새 비밀번호", pwNew, "영문과 숫자를 섞어 8자 이상")}${fld("pw2", "새 비밀번호 확인", pwNew)}${err}<button class="go">바꾸기</button></form>`),
  email: () => show("이메일 바꾸기", `<p class="lead">새 이메일로 확인 메일을 보내요. 링크를 누르면 바뀌고, 새 이메일로 다시 로그인하면 돼요.</p><form data-form="email">${fld("email", "새 이메일", `type="email" required maxlength="100" autocomplete="email" inputmode="email"`)}${fld("old", "지금 비밀번호", `type="password" required autocomplete="current-password"`)}${err}<button class="go">확인 메일 받기</button></form>`),
  leave: () => show(me ? "회원 탈퇴" : "가입 취소", `<p class="lead">이메일, 이름, 닉네임, 주소와 올린 후기, 사진, 코트 정보를 바로 지우고 되돌릴 수 없어요. 이 기기에 저장된 즐겨찾기, 내 조건, 예약 기록도 지워요. 예약 사이트에서 한 예약은 그대로예요.</p><form data-form="leave">${fld("old", "비밀번호", `type="password" required autocomplete="current-password"`)}${ck("sure", "모두 지워지는 것을 확인했어요.", 1)}${err}<button class="go bad">${me ? "탈퇴하기" : "가입 취소하기"}</button></form>`),
  done: t => show("완료", `<p class="lead">${t}</p>${btn("close", "확인", "go wide")}`)
};

// 적어 둔 주소를 지도 위 한 점으로. 지도에는 시흥1동처럼 나뉜 이름만 있어서 "시흥동"은 그 가운데로 본다
function placeOf(address) {
  const words = address.split(/[\s,()]+/).filter(Boolean), gu = MAP.gus.find(g => words.includes(g.n));
  for (const w of words.filter(w => /[동읍면역]$/.test(w))) {
    let hit = MAP.places.filter(p => p.n === w || (w.endsWith("동") && p.n.startsWith(w.slice(0, -1)) && /^\d+동$/.test(p.n.slice(w.length - 1))));
    if (gu) hit = hit.filter(p => MAP.km(p, gu) < 12);
    if (hit.length) { hit = hit.filter(p => MAP.km(p, hit[0]) < 4); const mid = k => hit.reduce((a, p) => a + p[k], 0) / hit.length; return { lat: mid("lat"), lon: mid("lon"), name: w }; }
  }
  return gu ? { lat: gu.lat, lon: gu.lon, name: gu.n } : null;
}

// ── 동작 ──
const info = v => ({ name: tidy(v.name), nickname: v.nickname.normalize("NFC").trim(), address: tidy(v.address || "") });
const askOk = (v, old = {}) => { for (const [k, t] of [["name", "이름"], ["address", "주소"]]) { if (k === "name" && !NAME) continue; if (v[k].trim() && tidy(v[k]) !== old[k] && !v[k + "ok"]) throw new Say(`${t} 수집 동의를 눌러 주세요. 원하지 않으면 ${t} 칸을 비워 주세요.`); } };
const sendMail = async () => { const left = 60 - Math.floor((Date.now() - sentAt) / 1e3); if (left > 0) throw new Say(`${left}초 뒤에 다시 보낼 수 있어요.`); await fb.sendEmailVerification(auth.currentUser); sentAt = Date.now(); };
const F = {
  async login(v) { await fb.setPersistence(auth, v.keep ? fb.indexedDBLocalPersistence : fb.browserSessionPersistence); await fb.signInWithEmailAndPassword(auth, v.email.trim(), v.pw); },
  async join(v) {
    checkPw(v.pw, v.pw2); const p = info(v); checkNick(p.nickname); checkName(p.name); askOk(v);
    if (await nickTaken(p.nickname)) throw new Say("이미 쓰고 있는 닉네임이에요. 다른 이름으로 정해 주세요.");
    hold = true;
    try {
      await fb.setPersistence(auth, fb.browserSessionPersistence);
      const { user } = await fb.createUserWithEmailAndPassword(auth, v.email.trim(), v.pw);
      // 저장이 실패해도 계정은 남으므로, 다음 화면에서 회원 정보를 마저 적게 한다
      try { await writeProfile(user, p); } catch {}
      try { await sendMail(); } catch {}
    } finally { hold = false; }
    view = "login"; await sync();
  },
  async blank(v) { askOk(v); await writeProfile(auth.currentUser, info(v)); if (!auth.currentUser.emailVerified) try { await sendMail(); } catch {} await sync(); },
  async findid(v, form) { const d = await fb.getDoc(ref("idhints", await hintId(tidy(v.name), v.nickname.normalize("NFC").trim()))); $("#found", form.parentNode).innerHTML = d.exists() ? `<div class="box"><p>가입한 이메일</p><p><strong>${esc(d.data().hint)}</strong></p></div>` : `<div class="box"><p>맞는 회원을 찾지 못했어요. 이름과 닉네임을 다시 확인해 주세요.</p></div>`; },
  async findpw(v, form) { try { await fb.sendPasswordResetEmail(auth, v.email.trim()); } catch (e) { if (e.code !== "auth/user-not-found") throw e; } $("#found", form.parentNode).innerHTML = `<div class="box"><p>가입된 이메일이면 곧 메일이 도착해요. 안 보이면 스팸함도 확인해 주세요.</p></div>`; },
  async edit(v) { askOk(v, me); const was = me.nickname; await writeProfile(auth.currentUser, info(v), me); if (was !== info(v).nickname) for (const f of renamed) await f(auth.currentUser.uid, info(v).nickname); me = (await fb.getDoc(ref("users", auth.currentUser.uid))).data(); dispatchEvent(new Event("baro:draw")); S.info(); },
  async pw(v) { checkPw(v.pw, v.pw2); await prove(v.old); await fb.updatePassword(auth.currentUser, v.pw); S.done("비밀번호를 바꿨어요."); },
  async email(v) { await prove(v.old); await fb.verifyBeforeUpdateEmail(auth.currentUser, v.email.trim()); S.done("새 이메일로 확인 메일을 보냈어요. 링크를 누른 뒤 새 이메일로 로그인해 주세요."); },
  async leave(v) {
    await prove(v.old); hold = true;
    try { await eraseProfile(auth.currentUser, me); await fb.deleteUser(auth.currentUser); } catch (e) { hold = false; await sync(); throw e; }
    try { localStorage.removeItem("baro-prefs"); } catch {}
    location.replace(location.pathname);
  }
};
const A = {
  shut() { drop(); draw(); }, login: () => need(null), close: () => sheet.close(), info: () => S.info(), leave: () => S.leave(), retry: () => sync(),
  logout: () => { drop(); if (sheet.open) sheet.close(); return fb.signOut(auth); },
  async checked() { await auth.currentUser.reload(); if (!auth.currentUser.emailVerified) throw new Say("아직 인증되지 않았어요. 메일 안의 링크를 눌러 주세요."); await auth.currentUser.getIdToken(true); await sync(); },
  async resend() { await sendMail(); $(".err", gate).textContent = "메일을 다시 보냈어요."; },
  near() { const p = placeOf(me.address); if (!p) throw new Say("지도에서 이 주소를 찾지 못했어요. 주소에 구나 동 이름을 넣어 주세요."); location.hash = "find"; dispatchEvent(new CustomEvent("baro:loc", { detail: p })); }
};
async function run(box, el, job) {
  const e = $(".err", box); if (e) e.textContent = ""; if (el) el.disabled = true;
  try { await job(); } catch (x) { if (!(x instanceof Say) && !WHY[x?.code]) console.error(x?.code || x); const out = $(".err", box); out?.isConnected ? out.textContent = why(x) : show("안내", `<p class="lead">${esc(why(x))}</p>`); } finally { if (el) el.disabled = false; }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-acc]"); if (e.target === sheet) return sheet.close(); if (!b) return;
  const a = b.dataset.acc, box = b.closest(".accin") || document.createElement("div");
  if (a.startsWith("go:")) { view = a.slice(3); draw(); $("input", gate)?.focus(); } else if (a.startsWith("s:")) S[a.slice(2)](); else run(box, b, A[a]);
});
for (const el of [gate, sheet]) {
  // 앱의 공통 submit 처리(창 닫기, 저장)로 넘어가지 않게 여기서 끝낸다
  el.addEventListener("submit", e => { e.preventDefault(); e.stopPropagation(); const f = e.target, v = Object.fromEntries(new FormData(f)); run(f, $("button.go", f), () => F[f.dataset.form](v, f)); });
  el.addEventListener("input", e => { const k = e.target.name, box = e.target.form && $(`[data-ok="${k}"]`, e.target.form); if (!box) return; const v = tidy(e.target.value); box.hidden = !v || v === (e.target.form.dataset.form === "edit" ? me?.[k] : ""); });
}
globalThis.ACCOUNT = { card: () => phase !== "in" ? `<div class="line accline"><div><h3>${phase === "mail" ? "이메일 인증이 남았어요" : phase === "blank" ? "가입을 마저 해 주세요" : "로그인"}</h3><p>코트 후기와 사진, 정보를 남길 수 있어요.</p></div><button type="button" class="go alt" data-acc="login">${phase === "out" ? "로그인" : "이어서 하기"}</button></div>` : `<div class="box acccard"><p><strong>${esc(me.nickname)}</strong>님</p><p>${esc(auth.currentUser?.email)}</p><button type="button" class="go wide" data-acc="info">내 정보</button>${me.address ? `<button type="button" class="go alt wide" data-acc="near">내 주소 근처 코트 보기</button>` : ""}</div>` };
draw();
fb.onAuthStateChanged(auth, sync);
addEventListener("focus", async () => { if (phase !== "mail") return; try { await auth.currentUser.reload(); if (auth.currentUser.emailVerified) await sync(); } catch {} });
