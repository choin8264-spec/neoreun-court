// 코트 환경: 햇빛, 쉴 곳, 조명처럼 가 본 사람이 아는 것. 이미 확인된 것(KNOWN, facts-map.js, 코트 목록)과 회원의 답을 모아 보여 준다
// 확인하지 못한 것은 짐작하지 않고 "아직 몰라요"로 남긴다. 답의 종류를 바꾸면 firebase/firestore.rules의 infos도 함께 고친다
{
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
// [열쇠, 이름, 물음, 실외 코트에만, [[값, 버튼, 보여 줄 말]]]
const ASK = [
  ["sun", "햇빛", "칠 때 햇빛에 눈이 부셨나요?", true, [["none", "괜찮아요", "눈부시지 않아요"], ["one", "한쪽만 눈부셔요", "한쪽만 눈부셔요. 선글라스를 챙기세요"], ["both", "양쪽 다 눈부셔요", "양쪽 다 눈부셔요. 선글라스를 챙기세요"]]],
  ["room", "쉴 곳", "앉아서 쉴 곳이 있나요?", false, [["room", "실내 쉼터", "안에 들어가 쉴 수 있어요"], ["shade", "지붕 있는 벤치", "지붕 있는 벤치가 있어요"], ["bench", "벤치만", "벤치가 있어요. 지붕은 없어요"], ["none", "없어요", "앉을 곳이 없어요"]]],
  ["floor", "바닥", "바닥은 무엇인가요?", false, [["hard", "하드", "하드"], ["clay", "클레이", "클레이"], ["turf", "인조잔디", "인조잔디"], ["etc", "그 밖", "하드, 클레이, 인조잔디가 아니에요"]]],
  ["light", "조명", "밤에 조명은 어떤가요?", false, [["bright", "밝아요", "밝아요"], ["dim", "어두워요", "어두운 편이에요"], ["none", "없어요", "조명이 없어요"]]],
  ["dry", "비 온 뒤", "비가 그치면 금방 마르나요?", true, [["fast", "금방 말라요", "금방 말라요"], ["slow", "오래 젖어 있어요", "오래 젖어 있어요"]]],
  ["wind", "바람", "바람을 많이 타나요?", true, [["calm", "잘 막아 줘요", "바람을 잘 막아 줘요"], ["windy", "많이 타요", "바람을 많이 타요"]]],
  ["park", "주차", "차를 대기 쉬운가요?", false, [["easy", "넉넉해요", "자리가 넉넉해요"], ["tight", "자리가 적어요", "자리가 적어요"], ["none", "주차장 없음", "주차장이 없어요"]]],
  ["wash", "씻을 곳", "화장실과 샤워실이 있나요?", false, [["shower", "샤워실까지", "화장실과 샤워실이 있어요"], ["toilet", "화장실만", "화장실이 있어요. 샤워실은 없어요"], ["none", "둘 다 없음", "화장실과 샤워실이 없어요"]]],
  ["water", "정수기", "정수기나 음수대가 있나요?", false, [["yes", "있어요", "있어요"], ["no", "없어요", "없어요. 물을 챙기세요"]]],
  ["wall", "벽치기", "혼자 칠 수 있는 벽이 있나요?", false, [["yes", "있어요", "있어요"], ["no", "없어요", "없어요"]]]
].map(([k, name, q, out, o]) => ({ k, name, q, out, o }));
const asks = c => ASK.filter(a => !(a.out && c.indoor === true) && !(a.k === "floor" && floorOf(c)));

// 하나씩 확인한 것: [보여 줄 말, 확인한 곳]. 2026년 12월 28일 확인
const page = "시설 안내", NW = ["조명탑이 있어요", page];
const KNOWN = {
  saemul: { room: ["컨테이너 쉼터 안에서 쉴 수 있어요", "직접 가 본 분"], floor: ["하드 (아크릴)", page], light: ["조명탑이 있어요. 안내된 밝기는 510럭스예요", page] },
  "gangseo-gu": { room: ["휴게실이 있어요", page], light: ["조명 8기가 있어요", page], park: ["20여 대를 댈 수 있어요", page], wash: ["화장실이 있어요", page] },
  ujangsan: { park: ["유료 주차장이 있어요", page] },
  madeul: { floor: ["인조잔디", page], light: NW, wash: ["샤워장과 탈의실이 있어요", page] },
  choansan: { floor: ["인조잔디", page], light: NW }, buramsan: { floor: ["인조잔디", page], light: NW }, suraksan: { floor: ["인조잔디", page], light: NW }
};
const KIND = /인조잔디|하드|클레이|케미칼|아크릴|우레탄|토사|마사토|앙투카/g;
const floorOf = c => KNOWN[c.id]?.floor?.[0] || [...new Set([c.name, c.courts, ...(c.parts || []).map(p => p.courts)].join(" ").match(KIND) || [])].join("·");
const far = m => m <= 10 ? "코트 바로 옆" : `코트에서 약 ${m}m`;
function known(c) {
  const k = { ...KNOWN[c.id] }, m = globalThis.FACTMAP?.[c.id] || {}, map = "지도 자료", put = (key, say, src) => { k[key] ||= [say, src]; };
  if (floorOf(c)) put("floor", floorOf(c), "코트 목록");
  if (m.l) put("light", "조명이 있어요", map);
  if (c.indoor !== true && /야간 ?[\d(]|야간 요금|조명/.test([c.priceText, ...(c.parts || []).map(p => p.priceText)].join(" "))) put("light", "야간 요금이 있어 조명을 켜고 칠 수 있어요", "요금 안내");
  if (m.b) put("room", "가까이에 벤치가 있어요", map);
  if (m.p) put("park", `${far(m.p)}에 주차장이 있어요`, map);
  if (m.t) put("wash", `${far(m.t)}에 화장실이 있어요`, map);
  if (m.w) put("water", `${far(m.w)}에 음수대가 있어요`, map);
  return k;
}

// ── 햇빛: 코트가 놓인 방향과 해의 위치로 계산한다. 건물과 나무 그늘은 알 수 없다 ──
const R = Math.PI / 180, DIR = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"], dirOf = a => DIR[Math.round(a / 45) % 8] + "쪽", mod = a => (a % 360 + 360) % 360;
// 해의 방위(북쪽에서 시계 방향)와 높이. t는 한국 시각의 분
function sunAt(d, t, p) {
  const [y, m, k] = d.split("-").map(Number), n = (Date.UTC(y, m - 1, k) - Date.UTC(y, 0, 0)) / 864e5, b = 2 * Math.PI * (n - 81) / 364, eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b), dec = 23.45 * R * Math.sin(2 * Math.PI * (284 + n) / 365);
  const h = (t - (720 + 4 * (135 - p.lon) - eq)) / 4 * R, la = p.lat * R, alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h));
  return { alt: alt / R, az: mod(Math.atan2(-Math.sin(h) * Math.cos(dec), Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(h)) / R) };
}
// 상대를 볼 때 해가 앞쪽 30도 안, 높이 5~45도이면 눈부신 것으로 본다
function facing(axis, d, t, p) { const s = sunAt(d, t, p); if (s.alt < 5 || s.alt > 45) return null; return [axis, axis + 180].map(mod).find(a => { const g = Math.abs(a - s.az); return Math.min(g, 360 - g) <= 30; }) ?? null; }
const axisOf = c => c.indoor === true ? null : globalThis.FACTMAP?.[c.id]?.a ?? null;
function sun(axis, d, p) {
  const out = []; let cur = null;
  for (let t = 360; t <= 1200; t += 30) { const a = facing(axis, d, t, p); if (a == null) { cur = null; continue; } if (cur?.a === a) cur.e = t + 30; else out.push(cur = { a, s: t, e: t + 30 }); }
  return out.map(o => ({ dir: dirOf(o.a), s: o.s, e: o.e }));
}
const min = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
// 고른 자리의 시간에 눈부신 쪽. 없거나 모르면 빈 글자
function glare(c, d, p, t, e) { const a = axisOf(c); if (a == null || !p || !t) return ""; const s = min(t), z = Math.max(e && e > t ? min(e) : 0, s + 30); return [...new Set(sun(a, d, p).filter(o => o.s < z && o.e > s).map(o => o.dir))].join("과 "); }
const clock = t => Math.floor(t / 60) + "시" + (t % 60 ? " 30분" : ""), lay = a => ["남북", "북동·남서", "동서", "남동·북서"][Math.round(a / 45) % 4];
function sunSay(c, d, p) {
  const a = axisOf(c); if (a == null || !p || !d) return ""; const xs = sun(a, d, p), day = `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;
  return `${lay(a)} 방향으로 놓인 코트예요. ${day}에는 ${xs.length ? xs.map(o => `${clock(o.s)}~${clock(o.e)}에 ${o.dir}`).join(", ") + "을 보면 해가 앞에 있어요. 선글라스를 챙기세요" : "해가 정면에 오는 시간이 거의 없어요"}`;
}

// ── 회원의 답 모으기: 가장 많은 답, 같으면 최근 답 ──
const votes = new Map(), DAY = /^20\d\d-\d\d-\d\d$/;
function tally(list) {
  const out = {};
  for (const a of ASK) {
    const by = new Map(); let of = 0, last = null;
    for (const x of list) { const o = a.o.find(o => o[0] === x.v?.[a.k]), at = x.t?.[a.k]; if (!o || !DAY.test(at || "")) continue; of++; const g = by.get(o[0]) || { v: o[0], say: o[2], n: 0, at: "", nick: "" }; g.n++; if (at >= g.at) { g.at = at; g.nick = x.nick; } by.set(o[0], g); last = 1; }
    if (last) out[a.k] = { ...[...by.values()].sort((x, y) => y.n - x.n || y.at.localeCompare(x.at))[0], of };
  }
  return out;
}
function since(at, now = new Date()) { const [y, m, d] = at.split("-").map(Number), n = Math.max(0, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 864e5)); return n < 1 ? "오늘" : n < 7 ? n + "일 전" : n < 30 ? Math.floor(n / 7) + "주 전" : n < 365 ? Math.floor(n / 30) + "달 전" : Math.floor(n / 365) + "년 전"; }
const who = r => r.of === 1 ? `${r.nick}님이 알려 줬어요 · ${since(r.at)}` : `${r.n === r.of ? `${r.of}명이 모두 같은 답이에요` : `${r.of}명 중 ${r.n}명의 답`} · ${since(r.at)}`;
// 코트 화면의 "코트 환경". 확인된 것과 한 사람의 답이 다르면 둘 다 보여 준다
function html(c, { d, p, add = "" } = {}) {
  const k = known(c), t = tally(votes.get(c.id) || []), rows = [], none = [];
  for (const a of ASK) {
    if (a.out && c.indoor === true) continue;
    const r = t[a.k], says = []; if (a.k === "sun") { const s = sunSay(c, d, p); if (s) says.push([s, "코트 방향으로 계산. 건물과 나무 그늘은 빠져 있어요"]); if (r) says.unshift([r.say, who(r)]); }
    else { if (k[a.k]) says.push(k[a.k]); if (r) r.of > 1 ? says.unshift([r.say, who(r)]) : says.push([r.say, who(r)]); }
    says.length ? rows.push(`<dt>${a.name}</dt><dd>${says.map(([s, src]) => `<span>${esc(s)}</span><small>${esc(src)}</small>`).join("")}</dd>`) : none.push(a.name);
  }
  return `<h3>코트 환경</h3>${rows.length ? `<dl class="fx">${rows.join("")}</dl>` : ""}${none.length ? `<p class="sub">아직 몰라요: ${none.join(", ")}</p>` : ""}${add}`;
}
globalThis.FACTS = { ASK, KNOWN, asks, known, floorOf, sunAt, sun, glare, tally, since, votes, html };
}
