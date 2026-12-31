{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const safeUrl = u => /^https:\/\//.test(u || "") ? u : "";
const { ymd, parseDay, isOff, hours, onDate, openFor, condOnDate, nextDays, courtNo, ruleKeys, ruleMatch, topicOf, weekOf, lastWeeks, streak, TIMES } = WHEN;
const WD = "일월화수목금토", TN = { am: "아침", pm: "낮", eve: "저녁" }, KN = { public: "공공", private: "사설", lesson: "레슨장" };
const two = n => String(n).padStart(2, "0"), today = () => ymd(new Date());
const dayText = d => { if (typeof d === "string") d = parseDay(d); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
const hm = d => two(d.getHours()) + ":" + two(d.getMinutes());
const wideScreen = matchMedia("(min-width:900px)");

// ── 저장되는 것: 즐겨찾기, 직접 추가한 코트, 맞춤 알림, 내 조건, 내 위치, 내 예약과 기록 ──
const blank = { fav: COURTS.filter(c => c.fav).map(c => c.id), custom: [], cond: { on: false, days: [], times: [], areas: [], indoor: false }, loc: { lat: 37.5663, lon: 126.9779, name: "서울시청 근처" }, bookings: [], alerts: {}, full: {}, view: {}, when: [] };
let prefs = { ...blank }, db = null, loaded = false, live = {}, feed = [], wx = null, rated = {};
// 공개 주소에서는 따로 저장된 자료를 읽고 휴대폰 알림을 쓴다
const DATA = document.querySelector('meta[name="baro:data"]')?.content;
try { prefs = { ...blank, ...JSON.parse(localStorage.getItem("baro-prefs") || "{}") }; } catch {}
async function save() {
  try { localStorage.setItem("baro-prefs", JSON.stringify(prefs)); } catch {}
  globalThis.ALERTS?.sync();
  if (db && loaded) try { await db.doc("prefs/main").set(JSON.parse(JSON.stringify(prefs))); } catch { toast("저장하지 못했어요. 잠시 뒤 다시 해 주세요."); }
}

// ── 화면 상태 ──
let sel = today(), month = sel.slice(0, 7), calOpen = false, mode = "list", limit = 30, chosen = null, map = null, soonView = true;
const clean = { kind: "", io: "", regions: [], week: "", fav: false, mine: false, alert: false, openOnly: true, am: false, pm: false, eve: false, areas: [], sort: "near", priced: false, residents: false };
const f = { ...clean }; let mapOpen = false;
// 지난번에 고른 조건을 다음에도 그대로 (실내외, 지역, 정렬)
const KEEP = ["io", "regions", "areas", "sort", "residents"];
// 지역을 하나만 고르던 때 저장한 값(region)도 이어받는다
const recall = () => { for (const k of KEEP) if (prefs.view?.[k] != null) f[k] = prefs.view[k]; if (!prefs.view?.regions && prefs.view?.region) f.regions = [prefs.view.region]; };
const remember = more => { prefs.view = { ...prefs.view, ...Object.fromEntries(KEEP.map(k => [k, f[k]])), ...more }; save(); };
recall();

// ── 코트 목록과 거리 ──
let courtCache = null;
function courts() {
  if (courtCache) return courtCache;
  const m = new Map([...prefs.custom.map(c => ({ kind: "private", rent: "once", custom: true, ...c })), ...COURTS].map(c => [c.id, c]));
  for (const L of Object.values(live)) for (const x of L.items || []) if (x.c && !m.has(x.c)) m.set(x.c, { id: x.c, name: x.place || x.n, area: x.area || "", kind: "public", rent: "once", auto: true, url: safeUrl(x.u), price: null, note: "" });
  return courtCache = m;
}
// 실내·실외: 코트가 가진 것과, 접수 한 건이 어느 쪽인지
const ioHas = (c, k) => !k || c.indoor === "both" || c.indoor === (k === "in");
const ioOf = (c, n) => /실내/.test(n) ? "in" : /실외|야외/.test(n) ? "out" : c.indoor === true ? "in" : c.indoor === false ? "out" : "";
const partsOf = c => (c.parts || []).filter(p => !f.io || p.in === (f.io === "in"));
const priceOf = c => { const ps = c.indoor === "both" ? partsOf(c).map(p => p.price).filter(p => p != null) : []; return ps.length ? Math.min(...ps) : c.price ?? null; };
const isFav = id => prefs.fav.includes(id);
// 위치를 모르는 코트는 지역 중심으로 봄 (정확도 2)
function spot(c) { const g = GEO[c.id] || (AREAS[c.area] && [...AREAS[c.area], 2]); return g ? { lat: g[0], lon: g[1], rough: g[2] } : null; }
const here = () => prefs.loc;
// 전국 목록을 거리로 늘어놓을 때 같은 계산을 되풀이하지 않는다
let kmMemo = new Map(), kmAt = "";
const km = c => { const at = here().lat + "," + here().lon; if (at !== kmAt) { kmAt = at; kmMemo = new Map(); } if (!kmMemo.has(c.id)) { const p = spot(c); kmMemo.set(c.id, p ? MAP.km(here(), p) : 999); } return kmMemo.get(c.id); };
const kmArea = a => AREAS[a] ? MAP.km(here(), { lat: AREAS[a][0], lon: AREAS[a][1] }) : 999;
const kmText = c => { const d = km(c), p = spot(c); return d === 999 ? "" : p.rough > 1 ? `약 ${Math.max(1, Math.round(d))}km` : d < 1 ? Math.round(d * 10) * 100 + "m" : d.toFixed(1) + "km"; };
// 지역 버튼: 구와 시를 생활권으로 묶는다. 표에 없는 지역은 좌표가 가장 가까운 묶음에 넣는다
const REGIONS = {
  sw: ["서울 서남", "강서,양천,구로,금천,영등포,동작,관악"],
  se: ["서울 동남", "서초,강남,송파,강동"],
  nw: ["서울 도심·서북", "종로,중구,용산,마포,서대문,은평"],
  ne: ["서울 동북", "성동,광진,동대문,중랑,성북,강북,도봉,노원"],
  gw: ["경기 서부", "부천,광명,시흥,안산,김포"],
  gs: ["경기 남부", "안양,과천,군포,의왕,수원,화성,용인,평택,오산,안성"],
  ge: ["경기 동부", "성남,하남,경기 광주,이천,여주,양평,구리,남양주,가평"],
  gn: ["경기 북부", "고양,파주,양주,의정부,동두천,포천,연천"],
  ic: ["인천", "인천 강화,인천 계양,인천 부평,인천 서해,인천 검단,인천 제물포,인천 영종,인천 미추홀,인천 남동,인천 연수,인천 옹진"],
  gwon: ["강원", "춘천,철원,화천,양구,인제,홍천,횡성,원주,평창,정선,영월,태백,삼척,동해,강릉,양양,속초,강원 고성"],
  cn: ["대전·세종·충남", "대전 유성,대전 서구,대전 중구,대전 동구,대전 대덕,세종,천안,아산,당진,서산,태안,홍성,예산,공주,청양,보령,서천,부여,논산,계룡,금산"],
  cb: ["충북", "청주,충주,제천,단양,음성,진천,증평,괴산,보은,옥천,영동"],
  dg: ["대구·경북", "대구 중구,대구 동구,대구 서구,대구 남구,대구 북구,대구 수성,대구 달서,대구 달성,대구 군위,포항,경주,영천,경산,청도,구미,김천,칠곡,성주,고령,상주,문경,예천,안동,영주,봉화,의성,청송,영양,영덕,울진,울릉"],
  bs: ["부산·울산", "부산 해운대,부산 수영,부산 남구,부산 연제,부산 동래,부산 금정,부산 기장,부산 부산진,부산 북구,부산 사상,부산 강서,부산 사하,부산 서구,부산 중구,부산 동구,부산 영도,울산 중구,울산 남구,울산 동구,울산 북구,울산 울주"],
  gm: ["경남", "창원,김해,양산,밀양,창녕,함안,의령,진주,사천,산청,함양,거창,합천,하동,남해,경남 고성,통영,거제"],
  jb: ["전북", "전주,완주,익산,군산,김제,정읍,부안,고창,순창,임실,남원,장수,무주,진안"],
  jn: ["광주·전남", "광주 동구,광주 서구,광주 남구,광주 북구,광주 광산,목포,여수,순천,광양,나주,담양,곡성,구례,고흥,보성,화순,장흥,강진,해남,영암,무안,함평,영광,장성,완도,진도,신안"],
  jj: ["제주", "제주,서귀포"]
};
const regionCache = new Map(Object.entries(REGIONS).flatMap(([k, [, as]]) => as.split(",").map(a => [a, k])));
function regionOf(a) {
  if (regionCache.has(a)) return regionCache.get(a);
  const p = AREAS[a]; let best = "", bd = 30; if (p) for (const [b, k] of Object.entries(REGIONS).flatMap(([k, [, as]]) => as.split(",").map(b => [b, k]))) { const q = AREAS[b], d = q ? MAP.km({ lat: p[0], lon: p[1] }, { lat: q[0], lon: q[1] }) : 99; if (d < bd) { bd = d; best = k; } }
  regionCache.set(a, best); return best;
}
// 고른 지역: 지역 묶음과 구·시를 함께 고를 수 있고, 그 가운데 어디든 맞으면 된다
const zoned = () => f.regions.length + f.areas.length > 0;
const inZone = a => f.regions.includes(regionOf(a)) || f.areas.includes(a);
const inRegion = k => f.areas.filter(a => regionOf(a) === k);
const zoneNames = () => [...f.regions.map(k => REGIONS[k]?.[0]), ...f.areas].filter(Boolean);
const query = () => $("#q").value.replace(/\s+/g, "").toLowerCase();
// 띄어 쓴 낱말이 모두 들어 있으면 찾은 것으로 본다. "부산 실내", "강원도"처럼 지역 묶음 이름으로도 찾는다
const flat = t => t.replace(/\s+/g, "").toLowerCase(), texts = new WeakMap();
function hits(c, extra) {
  if (!texts.has(c)) texts.set(c, flat(c.name + c.area + (c.kr ? "" : c.note || "") + (REGIONS[regionOf(c.area)]?.[0] || "") + (c.indoor === true || c.indoor === "both" ? "실내" : "")));
  const t = texts.get(c) + flat(extra);
  return t.includes(query()) || $("#q").value.toLowerCase().trim().split(/\s+/).every(w => t.includes(w) || (w.length > 2 && t.includes(w.replace(/(특별자치|특별|광역)?[도시군구]$/, ""))));
}
function pass(c, extra = "") {
  const q = query();
  if (q && !hits(c, extra)) return false;
  if (f.kind ? c.kind !== f.kind : c.kind === "lesson" && !isFav(c.id) && !q) return false;
  return !(f.fav && !isFav(c.id)) && ioHas(c, f.io) && !(zoned() && !inZone(c.area)) && !(f.priced && c.price == null);
}
const order = (a, b) => (f.sort === "price" ? (priceOf(a) ?? 1e9) - (priceOf(b) ?? 1e9) : 0) || (f.sort === "name" ? 0 : km(a) - km(b)) || a.name.localeCompare(b.name, "ko");

// 직접 가 보니 자리가 없던 시간은 그날 하루 숨긴다
const fullKey = (x, d) => [x.c, x.u || x.n, x.d || d, x.t || ""].join("|");
const hidden = (x, d) => (prefs.full?.[fullKey(x, d)] || 0) > Date.now() - 864e5;
// ── 날짜별 접수 중인 자리 ──
let dayCache = new Map();
const dayItems = d => { if (!dayCache.has(d)) dayCache.set(d, readDay(d)); return dayCache.get(d); };
function readDay(d) {
  const now = new Date(), t0 = today(), want = ["am", "pm", "eve"].filter(k => f[k]), out = [];
  for (const L of Object.values(live)) for (const x of L.items || []) {
    if (x.s !== "open" || !onDate(x, d)) continue;
    if (f.io && ioOf(courts().get(x.c) || {}, x.n || "") !== f.io) continue;
    if (hidden(x, d)) continue;
    if (!f.residents && /전용코트|주민 전용|주민 대상/.test(x.n || "")) continue;
    const c = courts().get(x.c); if (!c || !pass(c, x.n)) continue;
    const v = x.d && !x.t ? null : hours(x, d);
    if (want.length && !(v && want.some(k => TIMES[k](v.h)))) continue;
    if (f.mine && !condOnDate(x, d, prefs.cond)) continue;
    if (f.alert && !(prefs.alerts[x.c] && ruleMatch(x, prefs.alerts[x.c]))) continue;
    if (d === t0 && (v?.h[1] ?? 24) <= now.getHours()) continue;
    out.push({ x, c, v });
  }
  return out;
}
// 코트 한 곳의 자리: 첫 화면에서 고른 조건과 상관없이 모두 본다
function courtItems(id, d) {
  const now = new Date(), out = [], c = courts().get(id);
  for (const L of Object.values(live)) for (const x of L.items || []) {
    if (x.c !== id || x.s !== "open" || !onDate(x, d) || hidden(x, d)) continue;
    const v = x.d && !x.t ? null : hours(x, d); if (d === today() && (v?.h[1] ?? 24) <= now.getHours()) continue;
    out.push({ x, c, v });
  }
  return out;
}
// 빈자리까지 읽는 곳(covers)과 그 자료의 날짜 범위
const vacant = i => !!i.x.free;
const cover = (c, d = sel) => Object.values(live).find(L => L.ok && L.covers?.includes(c.id) && d <= (L.until || "")); 
const group = list => { const m = new Map(); for (const i of list) m.has(i.c.id) ? m.get(i.c.id).push(i) : m.set(i.c.id, [i]); return [...m.values()].sort((a, b) => order(a[0].c, b[0].c)); };

// ── 날씨: 빈자리 옆에는 짧게, 첫 화면 제목에는 하루 전체를 ──
const ICON = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>',
  part: '<path d="M8 6.500a4 4 0 0 1 7 1.500M10 2.500v1M4.500 5l.8.8M3 10.500h1M15.500 5.800l.8-.8"/><path d="M8 19h9a3.500 3.500 0 0 0 .3-7A5 5 0 0 0 8 11.500 3.800 3.800 0 0 0 8 19z"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 10.500 3.800 3.800 0 0 0 7 18z"/>',
  rain: '<path d="M7 14.500h10a3.800 3.800 0 0 0 .4-7.500A6 6 0 0 0 6 7.500a3.500 3.500 0 0 0 1 7zM8.500 18l-1 2.500M12.500 18l-1 2.500M16.500 18l-1 2.500"/>',
  snow: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2"/>',
  moon: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'
};
const icon = k => `<svg class="wi" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const sky = () => SKY.fresh(wx) ? wx : null;
// 실외 자리에만. 실내외를 모르는 코트에는 붙이지 않는다
function wxOf(c, x, d, v) {
  if (!v?.exact || !sky() || ioOf(c, x.n || "") !== "out") return null;
  return SKY.span(wx, spot(c), d, v.h[0], v.h[1]);
}
const wxTag = o => o ? `<span class="wx ${o.lv}">${icon(o.icon)}${o.t}°${o.why ? " " + o.why : ""}</span>` : "";
const dayFrom = d => d === today() ? new Date().getHours() : 6;

// ── 내 테니스 기록 ──
const ended = b => new Date(`${b.d}T${b.e || b.t || "23:59"}:00`) < new Date();
const plays = () => prefs.bookings.filter(b => b.done).sort((a, b) => (b.d + b.t).localeCompare(a.d + a.t));
const waiting = () => prefs.bookings.filter(b => b.done == null && ended(b)).sort((a, b) => (b.d + b.t).localeCompare(a.d + a.t));
const playHours = b => { const m = t => +t.slice(0, 2) + +t.slice(3, 5) / 60; return b.t && b.e ? Math.max(0, m(b.e) - m(b.t)) : 0; };

// ── 조각들 ──
const star = c => `<button class="star" data-star="${esc(c.id)}" aria-pressed="${isFav(c.id)}" aria-label="${esc(c.name)} 즐겨찾기"><svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.500l6.3-.8z"/></svg></button>`;
const ioTag = (k, t) => `<span class="io ${k}">${t || (k === "in" ? "실내" : k === "out" ? "실외" : "실내외 미확인")}</span>`;
const ioTags = c => c.indoor === "both" ? ioTag("in") + ioTag("out") : ioTag(c.indoor === true ? "in" : c.indoor === false ? "out" : "un");
const kindTag = c => `<span class="kind k-${esc(c.kind)}"><i class="dot"></i>${KN[c.kind]}</span>${ioTags(c)}`;
// 실내와 실외가 함께 있는 곳: 면수와 가격을 나눠 보여 준다
const partRows = c => { const ps = partsOf(c).filter(p => p.courts || p.priceText); return ps.length ? `<dl class="parts">${ps.map(p => `<dt>${ioTag(p.in ? "in" : "out", esc(p.t))}</dt><dd>${esc(p.courts)}${p.priceText ? `<br>${esc(p.priceText)}` : ""}</dd>`).join("")}</dl>` : ""; };
const rentText = c => ({ regular: "매주 정기대관", hourly: "시간제 연습 가능", lesson: "레슨만 안내", ask: "대관 여부 미확인", new: "대관 여부 미확인", pub: "이용 방법 미확인" })[c.rent] || "";
// 회원 후기의 별점(src/stars.mjs가 모은 것)
const rateTag = c => { const r = rated[c.id]; return r ? `<span class="rt">★ ${r[0].toFixed(1)}</span> 후기 ${r[1]} · ` : ""; };
const facts = (c, more = "") => rateTag(c) + [KN[c.kind], c.indoor === "both" ? "실내·실외" : c.indoor === true ? "실내" : c.indoor === false ? "실외" : "실내외 미확인", c.courts && !c.parts ? c.courts : "", c.area].filter(Boolean).map(esc).join(" · ") + more + (rentText(c) ? ` <span class="tag">${rentText(c)}</span>` : "");
const kmPill = c => kmText(c) ? `<span class="km">${esc(kmText(c))}</span>` : "";
// 실제 사진(photos.js)이 없는 코트에 쓰는 그림: 3D로 만든 예시이며 그 코트의 사진이 아니다. 바닥은 확인된 재질이나 실내외를 따르고, 한 코트는 늘 같은 그림을 쓴다
const SHOTS = { hard: ["blue", "green"], turf: ["turf"], clay: ["clay"], in: ["blue", "green"], out: ["blue", "green", "turf"] }, OUTDOOR = ["low", "air", "ball", "net", "top"];
const floorOf = c => { const t = (c.courts || "") + (c.note || "") + c.name; return c.indoor === true || (c.indoor === "both" && f.io === "in") ? "in" : /클레이/.test(t) ? "clay" : /인조잔디/.test(t) ? "turf" : /하드/.test(t) ? "hard" : "out"; };
function shot(c, night) {
  let k = 7; for (const x of c.id) k = (k * 31 + x.charCodeAt(0)) % 9973;
  const fl = floorOf(c), skin = SHOTS[fl][k % SHOTS[fl].length], set = fl === "in" ? ["in1", "in2", "in3"] : OUTDOOR;
  return `img/${skin}-${night && fl !== "in" && /blue|green/.test(skin) ? "night" : set[(k >> 2) % set.length]}.webp`;
}
// 이용자가 올린 사진, 이용이 허락된 실제 사진, 예시 그림 순서로 쓴다
const real = c => Object.hasOwn(globalThis.PHOTOS || {}, c.id) ? PHOTOS[c.id] : null, posted = c => globalThis.REVIEWS?.photo?.(c.id) || "";
const credit = p => `<a href="${esc(p.src)}" target="_blank" rel="noopener">${esc(p.title)}</a>, ${esc(p.by)}, <a href="${esc(p.terms)}" target="_blank" rel="noopener">${esc(p.license)}</a> (${esc(p.edit)})`;
const thumb = (c, n = 0, night = false) => `<span class="thumb"><img src="${esc(posted(c) || (real(c) ? "img/" + real(c).file : shot(c, night)))}" alt="" width="640" height="500" loading="lazy" decoding="async">${n ? `<em>빈자리 ${n > 999 ? "999+" : n}</em>` : ""}</span>`;
const priceLine = c => partRows(c) ? "" : /\d|무료/.test(c.priceText || "") ? `<span class="price">${esc(c.priceText)}</span>` : "";
// 코트 한 줄: 왼쪽 그림, 오른쪽에 이름과 거리, 그 아래로 시간 버튼
const row = (c, { n = 0, more = "", data = "court", night = false, on = false, table = false } = {}, inner = "") => `<article class="court${on ? " on" : ""}${table ? " tb" : ""}" data-id="${esc(c.id)}"><button class="pic" data-${data}="${esc(c.id)}" tabindex="-1" aria-hidden="true">${thumb(c, n, night)}</button><div class="bd"><div class="ct"><button class="nm" data-${data}="${esc(c.id)}"><b>${esc(c.name)}</b><span>${facts(c, more)}</span>${priceLine(c)}</button><div class="side">${kmPill(c)}${star(c)}</div></div>${inner}</div></article>`;
const go = (u, t = "예약하기", k = "") => safeUrl(u) ? `<a class="go ${k}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : "";
const naver = c => "https://map.naver.com/p/search/" + encodeURIComponent((c.kr && !c.name.startsWith(c.area) ? c.area + " " : "") + c.name);
const linkText = c => /map\.naver/.test(c.url) ? "네이버에서 확인" : c.site ? "지역 예약 사이트" : "예약 페이지";
// 예약 페이지로 나간 자리를 기억해 두는 표시
const bk = (x, d) => ` data-bk="${esc(JSON.stringify({ c: x.c, d: x.d || d, t: x.t || "", e: x.e || "", k: fullKey(x, d) }))}"`;
// 같은 시간대는 버튼 하나로 묶고, 코트가 여럿이면 눌러서 고른다
function slots(items) {
  if (items[0].c.indoor === "both") { const g = { in: [], out: [], "": [] }; for (const i of items) g[ioOf(i.c, i.x.n || "")].push(i); if (g.in.length || g.out.length) return ["in", "out", ""].filter(k => g[k].length).map(k => `<div class="ioslot">${ioTag(k || "un")}${slotRow(g[k], k)}</div>`).join(""); }
  return slotRow(items);
}
function slotRow(items, io = "") {
  const m = new Map();
  for (const i of items) { const k = i.v ? i.v.label : "시간 확인"; m.has(k) ? m.get(k).push(i) : m.set(k, [i]); }
  return `<div class="slots">${[...m].sort((a, b) => (a[1][0].v?.h[0] ?? 99) - (b[1][0].v?.h[0] ?? 99)).map(([k, xs]) => {
    const nos = [...new Set(xs.map(i => courtNo(i.x.n || "")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true })), cls = vacant(xs[0]) ? "" : "soft", t = nos.length > 3 ? `코트 ${nos.length}개` : nos.length ? (/번/.test(nos[0]) ? nos.map(n => n.replace("번", "")).join("·") + "번" : nos.join("·")) + " 코트" : xs.length > 1 ? xs.length + "건" : vacant(xs[0]) ? (xs[0].x.p ? xs[0].x.p.toLocaleString("ko") + "원" : "빈자리") : "빈자리 확인", h = `<b>${esc(k)}</b><small>${esc(t)}${vacant(xs[0]) ? wxTag(wxOf(xs[0].c, xs[0].x, sel, xs[0].v)) : ""}</small>`;
    return xs.length === 1 ? `<a class="${cls}" href="${esc(safeUrl(xs[0].x.u) || xs[0].c.url)}" target="_blank" rel="noopener"${bk(xs[0].x, sel)}>${h}</a>` : `<button class="${cls}" data-slot="${esc(xs[0].c.id)}" data-io="${io}" data-k="${esc(k)}">${h}</button>`;
  }).join("")}</div>`;
}
const pct = h => (Math.min(22, Math.max(6, h)) - 6) / 16 * 100;
const axis = `<div class="axis" aria-hidden="true">${[6, 9, 12, 15, 18, 22].map(k => `<span style="left:${pct(k)}%">${k}시</span>`).join("")}</div>`;
function bar(items) {
  const m = new Map(); for (const { v } of items) if (v) m.set(v.h.join("-"), v);
  if (!m.size) return `<div class="bar"><i class="soft" style="left:0;width:100%">시간은 예약 페이지에서</i></div>`;
  return `<div class="bar">${[...m.values()].sort((a, b) => a.exact - b.exact || a.h[0] - b.h[0]).map(v => `<i class="${v.exact ? "" : "soft"}" style="left:${pct(v.h[0])}%;width:${pct(v.h[1]) - pct(v.h[0])}%">${v.exact ? v.h.join("~") : esc(v.label)}</i>`).join("")}</div>`;
}
const ago = at => { const m = Math.round((Date.now() - new Date(at)) / 6e4); return m < 1 ? "방금" : m < 60 ? m + "분 전" : m < 1440 ? Math.floor(m / 60) + "시간 전" : Math.floor(m / 1440) + "일 전"; };
const condText = () => { const c = prefs.cond; return [c.areas.length ? c.areas.join("·") : "모든 지역", c.days.length ? [...c.days].sort((a, b) => (a || 7) - (b || 7)).map(d => WD[d]).join("") : "모든 요일", c.times.length ? c.times.map(k => TN[k]).join("·") : "모든 시간", c.indoor ? "실내" : ""].filter(Boolean).join(", "); };

// ── 오픈 일정 ──
function nextOpen(rule, now = new Date()) {
  const [h, m] = rule.time.split(":").map(Number);
  if (rule.type === "rolling") { const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m); if (at <= now) at.setDate(at.getDate() + 1); return { at, what: dayText(new Date(at.getFullYear(), at.getMonth(), at.getDate() + rule.days)) + " 이용분" }; }
  let at = new Date(now.getFullYear(), now.getMonth(), rule.day, h, m); if (at <= now) at = new Date(now.getFullYear(), now.getMonth() + 1, rule.day, h, m); return { at, what: "" };
}
function openings(filter = true) {
  const now = new Date(), out = [], soon = new Map();
  for (const c of courts().values()) if (!filter || pass(c, "", 1)) for (const r of c.open || []) out.push({ c, label: r.label, repeat: r.type, url: c.url, ...nextOpen(r, now) });
  for (const L of Object.values(live)) for (const x of L.items || []) if (x.s === "soon" && x.at) {
    const c = courts().get(x.c), at = x.at.length > 10 ? new Date(x.at) : parseDay(x.at); if (!c || at < now || (filter && !pass(c, x.n, 1))) continue;
    const k = x.c + x.at + x.from, g = soon.get(k); g ? g.n++ : soon.set(k, { c, at, n: 1, url: safeUrl(x.u), from: x.from, to: x.to });
  }
  for (const g of soon.values()) out.push({ ...g, label: `${+g.from.slice(5, 7)}/${+g.from.slice(8)}~${+g.to.slice(5, 7)}/${+g.to.slice(8)} 이용분 ${g.n}건`, what: "" });
  return out.sort((a, b) => a.at - b.at || order(a.c, b.c));
}
const until = at => { const m = Math.max(0, Math.round((at - Date.now()) / 6e4)); return m < 60 ? m + "분 뒤" : m < 1440 ? Math.floor(m / 60) + "시간 뒤" : Math.floor(m / 1440) + "일 뒤"; };
function calLink(title, from, to, details, repeat) {
  const s = d => ymd(d).replace(/-/g, "") + "T" + hm(d).replace(":", "") + "00", p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: s(from) + "/" + s(to), ctz: "Asia/Seoul", details });
  if (repeat) p.set("recur", "RRULE:FREQ=" + (repeat === "monthly" ? "MONTHLY" : "DAILY"));
  return "https://calendar.google.com/calendar/render?" + p;
}
const rules = () => Object.entries(prefs.alerts || {}).filter(([id]) => courts().has(id));
const dayWord = d => `${d === today() ? "오늘 " : d === nextDays(2)[1] ? "내일 " : ""}${+d.slice(5, 7)}/${+d.slice(8)}(${WD[parseDay(d).getDay()]})`;
const wordOf = d => d === today() ? "오늘" : d === nextDays(2)[1] ? "내일" : dayWord(d);
// ── 테니스 지수: 고른 날 가장 치기 좋은 시간의 점수와 시간별 막대 ──
const BAR0 = 6, BAR1 = 22;
function hourBars(d, x, at = here()) {
  const from = dayFrom(d), hs = Array.from({ length: BAR1 - BAR0 }, (_, i) => SKY.hour(wx, at, d, BAR0 + i));
  return `<span class="hb" aria-hidden="true">${hs.map((o, i) => `<i class="${o ? o.lv : ""}${BAR0 + i < from ? " gone" : x.a != null && BAR0 + i >= x.a && BAR0 + i < x.b ? " in" : ""}" style="height:${o ? Math.max(12, o.score) : 4}%"></i>`).join("")}</span><span class="hx" aria-hidden="true">${[6, 10, 14, 18].map(h => `<i>${h}시</i>`).join("")}</span>`;
}
const nearWord = d => nextDays(7).includes(d) && !["오늘", "내일"].includes(wordOf(d)) ? WD[parseDay(d).getDay()] + "요일" : wordOf(d);
// 오늘 남은 시간이 없으면 내일을 보여 준다
const skyDay = () => { const d = soonView ? today() : sel; return d === today() && new Date().getHours() >= 21 ? nextDays(2)[1] : d; };
function drawSky() {
  const d = skyDay(), x = sky() && SKY.day(wx, here(), d, dayFrom(d)), el = $("#sky");
  el.disabled = !sky(); el.className = x ? x.lv : "none";
  el.innerHTML = x ? `<span class="pt"><b>${x.score}</b><small>테니스 지수</small></span><span class="sx"><strong>${esc(SKY.title(x, nearWord(d)))}</strong><span>${icon(x.icon)}${x.lo}° / ${x.hi}°${x.r >= 20 ? ` · 비 ${x.r}%` : ""} · 바람 ${x.w}m/s · 일몰 ${SKY.sunset(d, here())}</span></span>${hourBars(d, x)}`
    : `<span class="sx"><strong>${esc(wordOf(d))}, 어디서 칠까요?</strong><span>${sky() ? "이날은 아직 예보가 없어요. 8일 앞까지 볼 수 있어요." : "날씨를 불러오면 치기 좋은 시간을 알려 드려요."}</span></span>`;
}
// 레슨장을 뺀 실내 코트 수
const indoors = () => [...courts().values()].filter(c => c.kind !== "lesson" && ioHas(c, "in") && nearZone(c)).length;
// 치기 좋지 않은 날에는 실내를 권한다. 위의 테니스 지수와 같은 날을 본다
const WARM = { "추위": "추운 날엔 실내 어때요?", "한파": "추운 날엔 실내 어때요?", "더위": "더운 날엔 실내 어때요?", "폭염": "더운 날엔 실내 어때요?", "비": "비 오는 날엔 실내 어때요?", "비 조금": "비가 올 수 있어요. 실내 어때요?", "눈": "눈 오는 날엔 실내 어때요?", "바람": "바람 부는 날엔 실내 어때요?", "강풍": "바람 부는 날엔 실내 어때요?", "젖은 코트": "코트가 젖었어요. 실내 어때요?" };
function drawWarm() {
  const d = skyDay(), x = sky() && SKY.day(wx, here(), d, dayFrom(d)), n = x && x.lv !== "good" && f.io !== "in" ? indoors() : 0;
  $("#warm").innerHTML = n ? `<button data-inout="in"><span><b>${WARM[x.why] || "실내 코트는 어때요?"}</b>${zoned() ? "고른 지역에" : "50km 안에"} 실내 코트 ${n}곳</span><i>보기</i></button>` : "";
}
function drawHead() {
  const st = streak(plays().map(b => b.d));
  $("#base").textContent = prefs.loc.name;
  $("#streak").innerHTML = `<i class="ball"></i>${st.n ? st.n + "주 연속" : "내 기록"}`;
}
function skySheet() {
  const p = here(), days = nextDays(8), show = SKY.day(wx, p, sel, dayFrom(sel)) ? sel : days.find(d => SKY.day(wx, p, d, dayFrom(d))), x = show && SKY.day(wx, p, show, dayFrom(show));
  if (!x) return toast("날씨 예보를 아직 받지 못했어요.");
  open("칠 수 있을까", `<p class="sub">${esc(prefs.loc.name)} 기준, 실외 코트에서 치기 좋은 시간이에요.</p><h3>${esc(SKY.title(x, wordOf(show)))}</h3><p class="sub">테니스 지수 ${x.score}점 · 일몰 ${SKY.sunset(show, p)}</p><div class="hours">${x.hs.map(o => `<div class="${o.lv}"><b>${o.h}시</b>${icon(o.icon)}<strong>${o.t}°</strong><em>${o.score}점</em><span>비 ${o.r}%</span><span>${o.w}m/s</span></div>`).join("")}</div><h3>다른 날</h3><div class="found week">${days.map(d => { const y = SKY.day(wx, p, d, dayFrom(d)); return y ? `<button data-skyday="${d}" aria-pressed="${d === show}"><b>${esc(wordOf(d))}</b>${icon(y.icon)}<em class="${y.lv}">${y.lv === "bad" ? "실내 추천" : y.all ? "종일" : `${y.a}~${y.b}시`}</em><span>${y.score}점</span></button>` : ""; }).join("")}</div><p class="sub">비, 바람 초속 6m, 기온 4도와 30도를 기준으로 앱이 매긴 참고용 점수예요. 며칠 뒤 예보는 바뀔 수 있어요. ${ago(wx.at)} 예보, <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0).</p>`);
}
// 다음 예약과, 끝난 예약에 대한 물음
function drawNext() {
  const w = waiting()[0], n = booked()[0]; let h = w ? askPlayed(w) : "";
  if (n && !w) { const g = [...courts().values()].find(c => c.name === n.name), o = g && n.t ? wxOf(g, { n: "" }, n.d, { exact: true, h: [+n.t.slice(0, 2), n.e ? Math.ceil(+n.e.slice(0, 2) + n.e.slice(3) / 60) : +n.t.slice(0, 2) + 1] }) : null; h += `<a class="next" href="#my"><span>다음 테니스</span><b>${esc(dayWord(n.d))} ${esc(n.t)}</b><span>${esc(n.name)}${wxTag(o)}</span></a>`; }
  // 위치를 정하지 않은 새 사용자에게는 거리가 맞지 않으므로 먼저 묻는다
  if (!h && prefs.loc.name === blank.loc.name && DATA) h = `<div class="played"><p><b>내 위치를 정해 주세요</b><br>코트까지 거리를 정확히 보여 드려요.</p><button class="go" data-setloc>정하기</button></div>`;
  $("#next").innerHTML = h;
}
const askPlayed = b => `<div class="played"><p><b>${esc(dayWord(b.d))} ${esc(b.t)}</b> ${esc(b.name)}<br>치셨나요?</p><button class="go" data-played="${esc(b.id)}">쳤어요</button><button class="go alt" data-missed="${esc(b.id)}">못 쳤어요</button></div>`;
// ── 빈자리 카드: 가장 가까운 날의 시간을 바로 누르고, 나머지는 코트 화면에서 날짜별로 본다 ──
const start = i => i.d + (i.x.t || "");
function soonCard(g, on) {
  const at = new Map(); for (const i of g) { const k = start(i); at.has(k) ? at.get(k).n++ : at.set(k, { ...i, n: 1 }); }
  const list = [...at.values()].sort((a, b) => start(a).localeCompare(start(b))), d = list[0].d, show = list.filter(i => i.d === d).slice(0, 3), left = list.length - show.length, c = g[0].c;
  return row(c, { n: g.length, night: show[0].v?.h[0] >= 18, on }, `<div class="when"><b>${esc(dayWord(d))}</b>${wxTag(wxOf(c, show[0].x, d, show[0].v))}</div><div class="times">${show.map(i => `<a href="${esc(safeUrl(i.x.u) || c.url)}" target="_blank" rel="noopener"${bk(i.x, d)} aria-label="${esc(c.name)} ${esc(dayWord(d))} ${esc(i.v?.label || "")} 예약하기">${esc(i.x.t || "빈자리")}${i.n > 1 ? `<small>${i.n}면</small>` : ""}</a>`).join("")}${left ? `<button data-courtday="${esc(c.id)}" data-d="${d}" aria-label="${esc(c.name)} 빈 시간 ${left}개 더 보기">+${left}</button>` : ""}</div>`);
}
// 접수 중이지만 남은 자리를 모르는 코트: 날짜나 시간대만 보여 준다
function maybeCard(g, on) {
  const c = g[0].c, m = new Map(); for (const i of g) { const k = i.x.d && !i.x.t ? `${+i.d.slice(5, 7)}/${+i.d.slice(8)}(${WD[parseDay(i.d).getDay()]})` : i.v ? i.v.label : "시간 확인"; if (!m.has(k)) m.set(k, i); }
  return row(c, { on }, `<div class="when"><b>접수 중</b>남은 자리는 예약 페이지에서</div><div class="times soft">${[...m].slice(0, 3).map(([k, i]) => `<a href="${esc(safeUrl(i.x.u) || c.url)}" target="_blank" rel="noopener"${bk(i.x, i.d)}>${esc(k)}</a>`).join("")}${m.size > 3 ? `<button data-court="${esc(c.id)}">+${m.size - 3}</button>` : ""}</div>`);
}
// 오픈까지 며칠: 달력 날짜로 센다
let omonth = "", oday = "", ofav = false;
const dday = at => { const n = Math.round((parseDay(ymd(at)) - parseDay(today())) / 864e5); return n ? "D-" + n : "오늘"; };
const openRow = o => `<article class="court open"><div class="when"><b class="dday${o.at < new Date() ? " past" : ""}">${o.at < new Date() ? "지남" : dday(o.at)}</b><span>${dayText(o.at)} ${hm(o.at)}</span></div><h3>${esc(o.c.name)}</h3><p>${esc([o.label, o.what, kmText(o.c)].filter(Boolean).join(" · "))}</p><div class="acts">${go(o.url || o.c.url, "예약 페이지", "alt")}<a class="go alt" href="${esc(calLink(o.c.name + " 예약 오픈", new Date(o.at - 3e5), new Date(+o.at + 9e5), "예약: " + o.url, o.repeat))}" target="_blank" rel="noopener">오픈 알림</a></div></article>`;

// ── 화면 ──
const booked = () => prefs.bookings.filter(b => b.done == null && !ended(b)).sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t));
const bookRow = b => `<div class="line"><div><span class="time">${dayText(b.d)} ${esc(b.t)}${b.e ? "~" + esc(b.e) : ""}</span><h3>${esc(b.name)}</h3>${b.memo ? `<p>${esc(b.memo)}</p>` : ""}</div><button class="txt" data-share="${esc(b.id)}">공유</button><button class="txt" data-unbook="${esc(b.id)}">삭제</button></div>`;
const card = (c, items) => { if (items && soonView) return vacant(items[0]) ? soonCard(items, chosen === c.id) : maybeCard(items, chosen === c.id); const free = items ? items.filter(vacant) : []; return row(c, { n: free.length, more: items ? "" : statusOf(c), night: free[0]?.v?.h[0] >= 18, on: chosen === c.id }, partRows(c) + (items ? slots(items) : `<div class="acts">${c.parts?.some(p => p.url) ? c.parts.map(p => go(p.url, esc(p.t) + " 예약", "alt")).join("") : go(c.url, linkText(c), "alt")}</div>`)); };
// 자동으로 읽는 곳이라도 이번에 자료를 받았을 때만 "접수 없음"이라고 말한다
const readNow = c => !!live[c.id === "gm-city" ? "gmuc" : "seoul"]?.ok;
const statusOf = c => { if (soonView) return cover(c, today()) ? " · <b>2주 안에 빈자리 없음</b>" : c.auto ? (readNow(c) ? " · 2주 안에 접수 없음" : " · 접수 여부 미확인") : ""; if (cover(c)) return ` · <b>${sel === today() ? "오늘" : "이날"} 빈자리 없음</b>`; if (c.auto) return readNow(c) ? ` · ${sel === today() ? "오늘" : "이날"} 접수 없음` : " · 접수 여부 미확인"; const o = openFor(c.open || [], sel); return o ? " · " + (o.open ? "예약 열린 시기" : `${o.at.getMonth() + 1}/${o.at.getDate()} ${hm(o.at)} 오픈`) : ""; };
// 보는 날: 날짜를 고르지 않았으면 앞으로 2주
const span = () => soonView ? nextDays(14).filter(d => !f.week || (f.week === "we") === isOff(d)) : [sel];
// 빈자리를 읽지 못하는 종류나 이름으로 찾을 때는 "빈자리만"을 적용하지 않는다
const canOnly = () => !query() && !f.fav && !["private", "lesson"].includes(f.kind);
const onlyOpen = () => canOnly() && (tab() === "map-view" ? mapOpen : f.openOnly);
// 조건에 맞는 코트: 빈자리가 있는 묶음(gs), 접수 중이지만 남은 자리를 모르는 묶음(maybe), 직접 확인할 코트(rest)
function found() {
  const seen = new Set(), all = [];
  for (const d of span()) for (const i of dayItems(d)) { if (!i.x.d) { if (seen.has(i.x)) continue; seen.add(i.x); } if (soonView && !vacant(i) && i.x.d && !i.x.t && d > nextDays(7)[6]) continue; all.push({ ...i, d }); }
  const gm = group(all), first = g => g.map(start).sort()[0], gs = gm.map(g => g.filter(vacant)).filter(g => g.length), have = new Set(gs.map(g => g[0].c.id)), maybe = gm.filter(g => !have.has(g[0].c.id));
  if (f.sort === "soon") gs.sort((a, b) => first(a).localeCompare(first(b)) || order(a[0].c, b[0].c));
  for (const g of maybe) have.add(g[0].c.id);
  const time = f.am || f.pm || f.eve || (soonView && f.week);
  const rest = f.mine || f.alert ? [] : [...courts().values()].filter(c => !have.has(c.id) && pass(c) && !(time && ((c.auto && readNow(c)) || cover(c, today())))).sort(order);
  return { gs, maybe, rest };
}
// 24시간 안에 새로 난 자리. 실제로 읽은 자료(feed)만 센다
const newItems = () => feed.filter(x => Date.now() - new Date(x.at) < 864e5 && (x.d || x.to || today()) >= today() && safeUrl(x.u) && courts().get(x.c)).sort((a, b) => b.at.localeCompare(a.at));
const newsSheet = () => open("새로 난 자리", `<p class="sub">지난 24시간 동안 새로 나온 자리예요. 이미 예약됐을 수 있어요.</p>${newItems().map(x => { const c = courts().get(x.c), v = x.d && !x.t ? null : hours(x); return `<div class="line"><div><h3>${esc(c.name)} ${esc(courtNo(x.n || ""))}</h3><p>${esc([x.d ? dayWord(x.d) : "", v?.label, kmText(c), ago(x.at)].filter(Boolean).join(" · "))}</p></div>${go(x.u, "예약")}</div>`; }).join("") || `<p class="sub">아직 없어요.</p>`}`);
const creditSheet = () => open("코트 사진 출처", Object.entries(PHOTOS).map(([id, p]) => `<h3>${esc(courts().get(id)?.name || p.title)}</h3><p class="sub">${credit(p)}</p>`).join(""));
function footer() {
  const bad = Object.values(live).filter(L => !L.ok).map(L => L.label), st = Object.values(live).filter(L => L.ok && L.at).map(L => +new Date(L.at));
  return `<p class="sub">${st.length ? "접수 상태 확인: " + ago(Math.max(...st)) + ". " : ""}${bad.length ? "이번에 읽지 못한 곳: " + esc(bad.join(", ")) + ". " : ""}거리는 직선거리이고, 약이 붙은 곳은 동네 중심으로 잰 값이에요. 사진이 없는 코트의 그림은 예시라서 실제 모습과 달라요. 지도 자료 © OpenStreetMap contributors, Overture Maps. 전국 코트 목록은 문화체육관광부와 지방자치단체의 공공시설 자료, 소상공인시장진흥공단의 상가 자료로 만들었어요.</p>${Object.keys(globalThis.PHOTOS || {}).length ? `<button class="txt" data-credits>코트 사진 출처</button>` : ""}`;
}
const SORTS = [["near", "거리순"], ["soon", "시간순"], ["price", "가격순"]];
const cards = xs => `<div class="cards">${xs.join("")}</div>`;
const toMap = `<a class="tomap" href="#map-view"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 6 6-2.500 6 2.500 6-2.500v14.500L15 20.500 9 18l-6 2.500z"/><path d="M9 3.500V18M15 6v14.500"/></svg>지도 보기</a>`;
// 고른 지역, 고르지 않았으면 내 위치에서 50km 안
const nearZone = c => zoned() ? inZone(c.area) : km(c) <= 50;
const indoorList = () => f.io === "in" && !query() && !f.fav && !f.mine && !f.alert && !["private", "lesson"].includes(f.kind);
const V = {
  find() {
    if (indoorList()) return V.indoor();
    let { gs, maybe, rest } = found(); const q = query();
    // 고른 지역이나 내 위치 50km 안에 빈자리를 읽는 코트가 없으면 먼 곳의 빈자리 대신 그 지역의 코트를 보여 준다
    const zone = nearZone, read = new Set(Object.values(live).flatMap(L => L.covers || []));
    const reads = c => c.auto || read.has(c.id);
    const blind = !!Object.keys(live).length && !q && !f.fav && !f.mine && !f.alert && !["private", "lesson"].includes(f.kind) && ![...courts().values()].some(c => reads(c) && zone(c)), around = blind ? rest.filter(zone) : rest;
    if (blind) { gs = []; maybe = []; rest = around; }
    // 여러 지역을 골랐을 때, 그 가운데 빈자리를 읽지 못하는 곳은 따로 알려 준다
    const seenIn = new Set([...courts().values()].filter(reads).flatMap(c => [c.area, regionOf(c.area)])), unread = blind || !Object.keys(live).length ? [] : [...f.regions.filter(k => !seenIn.has(k)).map(k => REGIONS[k]?.[0]), ...f.areas.filter(a => !seenIn.has(a))].filter(Boolean);
    const only = onlyOpen() && !blind, seen = Object.values(live).filter(L => L.ok && L.covers).map(L => +new Date(L.at)), nw = newItems().length; let h = "";
    // 찾은 것이 하나도 없으면 빈 목록 대신 코트를 알려 달라고 한다
    if (q && !gs.length && !maybe.length && !rest.length) return `<div class="box"><p><strong>찾는 코트가 목록에 없어요.</strong></p><button class="go alt wide" data-reset>검색과 조건 지우기</button></div>` + askCourt() + footer();
    if (zoned()) h += `<p class="zone">${esc(zoneNames().join(", "))}에서 찾고 있어요</p>`;
    if (blind) h += `<div class="box"><p><strong>이 지역은 아직 빈자리를 읽지 못해요.</strong></p><p>코트마다 예약 페이지나 지도에서 확인해 주세요. 빈자리는 지금 서울과 경기 일부에서 보여 드려요.</p>${rest.length ? "" : "<p>이 조건에 맞는 공공·사설 코트는 목록에 없어요. 레슨장도 눌러 보세요.</p>"}</div>`;
    else if (gs.length || !(q || ["private", "lesson"].includes(f.kind))) {
      h += `<div class="head"><h2>${soonView ? "빈자리 코트" : (sel === today() ? "오늘" : +sel.slice(8) + "일") + " 빈자리"} <em>${gs.length}곳</em></h2>${soonView ? "" : `<button class="txt" data-mode="${mode === "table" ? "list" : "table"}">${mode === "table" ? "목록" : "시간표"}</button>`}${toMap}</div>
        <div class="under"><button class="live" data-news${nw ? "" : " disabled"}><i></i>${seen.length ? ago(Math.min(...seen)) : "확인 중"}${nw ? ` · 새 자리 <b>${nw > 59 ? "60+" : nw}</b>` : ""}</button><div class="seg" role="group" aria-label="정렬">${SORTS.map(([k, t]) => `<button data-sort="${k}" aria-pressed="${f.sort === k}">${t}</button>`).join("")}</div></div>`;
      if (gs.length) h += (mode === "table" && !soonView ? axis : "") + cards(gs.slice(0, limit).map(g => mode === "table" && !soonView ? row(g[0].c, { table: true }, bar(g)) : card(g[0].c, g)));
      else if (!Object.keys(live).length) h += `<div class="box"><p><strong>예약 정보를 불러오는 중이에요.</strong></p></div>`;
      else h += `<div class="box"><p><strong>${f.alert ? "내 알림에 맞는 빈자리가 아직 없어요." : "이 조건에 맞는 빈자리가 없어요."}</strong></p><p>${soonView ? "앞으로 2주를 모두 찾아봤어요." : "다른 날짜를 누르거나 조건을 줄여 보세요."}</p>${anyFilter() ? `<button class="go alt wide" data-reset>조건 모두 지우기</button>` : ""}</div>`;
    }
    if (only) { const n = maybe.length + rest.length; if (n) h += `<button class="rest" data-f="openOnly"><b>직접 확인할 코트 ${n}곳 더 보기</b><span>${unread.length ? esc(unread.join(", ")) + ": 아직 앱이 빈자리를 읽지 못하는 지역이에요" : "앱이 빈자리를 읽지 못하거나 지금 자리가 없는 곳이에요"}</span></button>`; }
    else {
      if (maybe.length) h += `<div class="head"><h2>접수 중, 빈자리는 미확인 <em>${maybe.length}곳</em></h2></div><p class="sub">이미 다 찼을 수 있어요. 누르면 예약 사이트가 열려요.</p>` + cards(maybe.slice(0, limit).map(g => card(g[0].c, g)));
      const lost = f.io ? [...courts().values()].filter(c => { const k = f.io; f.io = ""; const y = c.indoor == null && pass(c); f.io = k; return y; }).length : 0;
      if (rest.length) h += `<div class="head"><h2>${f.kind === "lesson" ? "레슨장" : f.kind === "private" ? "사설 코트" : "직접 확인할 코트"} <em>${rest.length}곳</em></h2></div><p class="sub">${f.kind === "lesson" ? "코트만 빌리기 어려운 곳이 많아요. 시간제 이용이 확인된 곳을 먼저 보여 드려요." : "예약 페이지에서 빈자리를 확인해 주세요."}${lost ? ` 실내인지 실외인지 모르는 ${lost}곳은 뺐어요.` : ""}</p>` + cards([...rest].sort((a, b) => f.kind === "lesson" ? (b.rent === "hourly") - (a.rent === "hourly") : 0).slice(0, limit).map(c => card(c)));
    }
    if (gs.length > limit || (!only && (maybe.length > limit || rest.length > limit))) h += `<button class="go alt wide" data-more>더 보기</button>`;
    const hid = Object.values(prefs.full || {}).filter(at => at > Date.now() - 864e5).length; if (hid) h += `<button class="txt" data-unhide>자리 없어서 숨긴 ${hid}건 다시 보기</button>`;
    return h + askCourt() + footer();
  },
  // 실내만 볼 때: 빈자리를 읽는 실내 코트가 거의 없으므로 "0곳"이라고 하지 않고, 빌릴 수 있는 곳을 바로 보여 준다
  indoor() {
    const { gs, maybe, rest } = found(), open = new Map(maybe.map(g => [g[0].c.id, g])), all = [...maybe.map(g => g[0].c), ...rest].filter(nearZone).sort(order), can = c => ["once", "site"].includes(c.rent), sure = all.filter(can), ask = all.filter(c => !can(c));
    const lost = [...courts().values()].filter(c => c.indoor == null && c.kind !== "lesson" && nearZone(c)).length, lessons = [...courts().values()].filter(c => c.kind === "lesson" && ioHas(c, "in") && (!zoned() || inZone(c.area))).length, part = xs => cards(xs.slice(0, limit).map(c => card(c, open.get(c.id))));
    return `${zoned() ? `<p class="zone">${esc(zoneNames().join(", "))}에서 찾고 있어요</p>` : ""}${gs.length ? `<div class="head"><h2>실내 빈자리 <em>${gs.length}곳</em></h2></div>` + cards(gs.slice(0, limit).map(g => card(g[0].c, g))) : ""}
      <div class="head"><h2>빌릴 수 있는 실내 코트 <em>${sure.length}곳</em></h2>${toMap}</div><div class="under"><span class="sub">${zoned() ? "고른 지역" : "내 위치에서 50km 안"}</span><div class="seg" role="group" aria-label="정렬">${SORTS.filter(([k]) => k !== "soon").map(([k, t]) => `<button data-sort="${k}" aria-pressed="${f.sort === k || (k === "near" && f.sort === "soon")}">${t}</button>`).join("")}</div></div>
      <p class="sub">비, 바람, 추위와 상관없이 칠 수 있어요. 빈 시간은 예약 페이지에서 확인해 주세요.</p>${sure.length ? part(sure) : `<div class="box"><p><strong>${zoned() ? "고른 지역" : "가까운 곳"}에서는 아직 찾지 못했어요.</strong></p><p>다른 지역을 함께 골라 보세요.</p></div>`}
      ${ask.length ? `<div class="head"><h2>대관 여부를 물어볼 곳 <em>${ask.length}곳</em></h2></div><p class="sub">실내인 것은 알지만 코트를 빌려 주는지는 아직 확인하지 못했어요.</p>${part(ask)}` : ""}
      ${Math.max(sure.length, ask.length, gs.length) > limit ? `<button class="go alt wide" data-more>더 보기</button>` : ""}
      ${lessons ? `<button class="rest" data-set="kind:lesson"><b>실내 레슨장 ${lessons}곳 보기</b><span>코트만 빌리기는 어려운 곳이 많아요</span></button>` : ""}${lost ? `<p class="sub note">실내인지 실외인지 모르는 ${lost}곳은 뺐어요.</p>` : ""}` + askCourt() + footer();
  },
  // 지도 아래 목록: 지금 지도에 보이는 코트만
  "map-view"() {
    const { gs, maybe, rest } = found(), only = onlyOpen(), box = map?.getBounds(), see = c => { const s = spot(c); return s && s.rough !== 3 && (!box || box.contains([s.lat, s.lon])); };
    const all = [...gs.map(g => [g[0].c, g]), ...(only ? [] : [...maybe.map(g => [g[0].c, g]), ...rest.map(c => [c])])], on = all.filter(([c]) => see(c)), me = chosen && courts().get(chosen), slots = on.reduce((n, [, g]) => n + (g && vacant(g[0]) ? g.length : 0), 0);
    $("#sum").innerHTML = `<b>이 지도에 ${f.io === "in" && !slots ? `실내 코트 <em>${on.length}곳` : `빈자리 <em>${slots.toLocaleString("ko")}`}</em></b><span>${soonView ? "앞으로 2주" : esc(wordOf(sel))} · 코트 ${on.length}곳</span>`;
    return (me ? card(me, all.find(([c]) => c.id === chosen)?.[1]) : "") + cards(on.filter(([c]) => c.id !== chosen).slice(0, limit).map(([c, g]) => card(c, g))) + (on.length > limit ? `<button class="go alt wide" data-more>더 보기</button>` : "") + (on.length ? "" : `<p class="sub">이 근처에는 조건에 맞는 코트가 없어요. 지도를 옮기거나 줄여 보세요.</p>`);
  },
  // 오픈 일정: 매달 열리는 날과 이미 공지된 접수는 달력에, 매일 열리는 곳은 따로
  schedule() {
    const now = new Date(), t0 = today(), [y, m] = (omonth ||= t0.slice(0, 7)).split("-").map(Number), all = openings(false).filter(o => !ofav || isFav(o.c.id)), daily = all.filter(o => o.repeat === "rolling"), dated = all.filter(o => o.repeat !== "rolling"), by = new Map();
    const put = o => { const k = ymd(o.at); by.has(k) ? by.get(k).push(o) : by.set(k, [o]); }, last = new Date(y, m, 0).getDate();
    for (const o of dated) if (o.repeat === "monthly") { const [h, mi] = [o.at.getHours(), o.at.getMinutes()]; if (o.at.getDate() <= last) put({ ...o, at: new Date(y, m - 1, o.at.getDate(), h, mi) }); } else put(o);
    const mk = k => ymd(new Date(y, m - 1 + k, 1)).slice(0, 7), max = ymd(new Date(now.getFullYear(), now.getMonth() + 2, 1)).slice(0, 7), next = all[0];
    let c = "<i></i>".repeat(new Date(y, m - 1, 1).getDay());
    for (let k = 1; k <= last; k++) { const d = `${y}-${two(m)}-${two(k)}`, n = by.get(d)?.length || 0; c += `<button data-oday="${d}"${n ? "" : " disabled"} class="${isOff(d) ? "off " : ""}${n ? "has " : ""}${d < t0 ? "past " : ""}${d === t0 ? "now" : ""}" aria-pressed="${d === oday}" aria-label="${dayText(d)}, 오픈 ${n}건"><b>${k}</b><small>${n ? n + "건" : "&nbsp;"}</small></button>`; }
    const list = oday ? (by.get(oday) || []).sort((a, b) => a.at - b.at) : dated;
    return `<div class="title"><h1>오픈 일정</h1><button data-ofav aria-pressed="${ofav}">즐겨찾기만</button></div>${next ? `<div class="nextopen"><span>다음 오픈</span><b>${esc(until(next.at))}</b><p>${esc(next.c.name)}<br>${dayText(next.at)} ${hm(next.at)}</p></div>` : ""}
      <div class="panelbox"><div class="calhead"><button data-omonth="${mk(-1)}" aria-label="이전 달"${omonth <= t0.slice(0, 7) ? " disabled" : ""}>‹</button>${y}년 ${m}월<button data-omonth="${mk(1)}" aria-label="다음 달"${omonth >= max ? " disabled" : ""}>›</button></div><div class="cal">${[...WD].map(w => `<span>${w}</span>`).join("")}${c}</div></div>
      <div class="head"><h2>${oday ? dayText(oday) + " 오픈" : "곧 열리는 예약"} <em>${list.length}건</em></h2>${oday ? `<button class="txt" data-oday="">모두 보기</button>` : ""}</div>${cards(list.map(openRow)) || ""}${list.length ? "" : `<div class="box"><p>${ofav ? "즐겨찾기한 코트 가운데 날짜가 정해진 오픈이 없어요." : "날짜가 정해진 오픈이 없어요."}</p></div>`}
      ${!oday && daily.length ? `<div class="head"><h2>매일 열리는 예약 <em>${daily.length}건</em></h2></div><p class="sub">며칠 뒤 이용분이 날마다 한 번씩 열려요.</p>${cards(daily.map(openRow))}` : ""}
      <p class="sub">예약 규칙이 확인된 코트만 나와요. 알림을 누르면 오픈 5분 전 일정이 구글 캘린더에 준비돼요. 바뀔 수 있으니 예약 페이지에서 한 번 더 확인해 주세요.</p>`;
  },
  my() {
    const b = booked(), w = waiting(), ps = plays();
    return recordHead(ps) + (globalThis.ACCOUNT?.card() || "") + (globalThis.REVIEWS?.card() || "") + w.slice(0, 3).map(askPlayed).join("") + `
    ${playOn() ? `<h2>같이 치기</h2><p class="sub">빈자리를 골라 보내면 친구들이 되는 시간을 눌러요.</p><a class="go alt wide" href="play.html">친구와 시간 맞추기</a>` : ""}
    <h2>내 예약</h2>${b.map(bookRow).join("") || `<p class="sub">예약을 마친 뒤 적어 두면 첫 화면에 다음 일정과 그때 날씨가 보여요.</p>`}<button class="go alt wide" data-book>예약 적어 두기</button>
    ${ps.length ? `<h2>최근 기록</h2>${ps.slice(0, 3).map(playRow).join("")}${ps.length > 3 ? `<button class="txt" data-plays>기록 ${ps.length}개 모두 보기</button>` : ""}` : ""}${GEAR}
    ${alertBox()}
    <h2>즐겨찾기 ${prefs.fav.filter(i => courts().has(i)).length}곳</h2>${[...courts().values()].filter(c => isFav(c.id)).sort(order).map(c => row(c, { more: " · " + watch(c) })).join("") || `<p class="sub">코트 이름 옆 별을 누르면 여기에 모여요.</p>`}
    <h2>내 조건</h2><div class="box"><p><strong>${prefs.cond.on ? esc(condText()) : "아직 정하지 않았어요."}</strong></p><p>${prefs.cond.on ? (DATA ? "첫 화면의 내 조건을 누르면 맞는 코트만 보여요." : "접수가 새로 열리면 대화방으로 알려 드려요. 1시간마다 확인해요.") : "코트와 상관없이 지역, 요일, 시간대로 한 번에 찾을 때 써요."}</p><button class="go alt wide" data-cond>${prefs.cond.on ? "조건 바꾸기" : "조건 정하기"}</button></div>
    <h2>빨리 잡는 요령</h2><ul class="tips"><li>자주 가는 예약 사이트는 미리 가입하고 로그인해 두세요.</li><li>인기 시간은 오픈 일정의 알림으로, 나머지는 새로 열린 코트로 노리세요.</li><li>비나 추위가 걱정되면 실내를 켜고 가격순으로 비교하세요.</li><li>예약 버튼은 직접 눌러야 해요. 광명도시공사처럼 매크로 예약을 금지하는 곳이 있어 자동 예약은 넣지 않았어요.</li></ul>`;
  }
};

// ── 추천 화면: 확인된 빈자리에서 고르고(pick.js), 날씨와 즐겨찾기로 이유를 붙인다 ──
let pday = "", pauto = true;
const CELL = { "wd-am": "평일 아침", "wd-pm": "평일 낮", "wd-eve": "평일 저녁", "we-am": "주말 아침", "we-pm": "주말 낮", "we-eve": "주말 저녁" };
const myTaste = () => PICK.taste(prefs.when, plays());
const short = c => c.name.replace(/\s*\(.*\)/, "").replace(/\s*테니스장$/, "");
const clock = t => { const h = +t.slice(0, 2), m = t.slice(3, 5); return `${h < 6 ? "새벽" : h < 12 ? "오전" : h < 18 ? "오후" : "저녁"} ${h % 12 || 12}시${m === "00" ? "" : " " + +m + "분"}`; };
const WXSAY = { "추위": "춥지만 칠 만해요", "더위": "덥지만 칠 만해요", "바람": "바람이 조금 있어요", "비 조금": "비가 올 수도 있어요", "젖은 코트": "코트가 젖었을 수 있어요" };
function picks() {
  const ds = nextDays(7), cs = courts(), favs = prefs.fav.map(id => cs.get(id)).filter(c => c && spot(c)), taste = myTaste(), by = new Map(ds.map(d => [d, []])), info = new Map(), now = new Date();
  const known = c => {
    if (info.has(c.id)) return info.get(c.id);
    const p = spot(c), near = isFav(c.id) || !p ? null : favs.map(f => ({ name: short(f), km: MAP.km(p, spot(f)), rough: spot(f).rough > 1 || p.rough > 1 })).filter(b => !b.rough).sort((a, b) => a.km - b.km)[0] || null;
    const o = { c: c.id, court: c, km: km(c), rough: p?.rough > 1, fav: isFav(c.id), buddy: near, played: plays().filter(b => b.name === c.name).length }; info.set(c.id, o); return o;
  };
  for (const L of Object.values(live)) for (const x of L.items || []) {
    if (!x.free || x.s !== "open" || !x.t || !by.has(x.d) || hidden(x, x.d) || (!f.residents && /전용코트|주민 전용|주민 대상/.test(x.n || ""))) continue;
    const c = cs.get(x.c); if (!c) continue;
    const v = hours(x, x.d); by.get(x.d).push({ ...known(c), d: x.d, t: x.t, x, v, out: ioOf(c, x.n || "") !== "in", wx: wxOf(c, x, x.d, v) });
  }
  return ds.map(d => ({ d, n: by.get(d).length, ...PICK.day(by.get(d), taste, now) }));
}
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>';
function reason(w) {
  const k1 = w.km?.toFixed(1);
  return { time: () => `${w.from === "log" ? "자주 치는" : "내가 고른"} ${CELL[w.cell]}`, fav: () => "즐겨찾는 코트", buddy: () => `즐겨찾는 ${w.name}에서 ${k1}km`, played: () => `${w.n}번 친 곳`, km: () => prefs.loc.name === blank.loc.name ? `서울시청에서 ${k1}km` : `내 위치에서 ${w.rough ? "약 " + Math.round(w.km) : k1}km`,
    wx: () => `${w.t}°, 바람 ${w.w}m/s, ${w.lv === "good" ? "치기 좋아요" : WXSAY[w.why] || "칠 만해요"}`, nowx: () => "날씨 예보는 아직 몰라요", roof: () => "실내라 날씨 걱정이 없어요" }[w.k]();
}
const cost = p => p.x.p ? p.x.p.toLocaleString("ko") + "원" : "";
const book = (p, cls, html) => `<a class="${cls}" href="${esc(safeUrl(p.x.u) || p.court.url)}" target="_blank" rel="noopener"${bk(p.x, p.d)} aria-label="${esc(p.court.name)} ${esc(dayWord(p.d))} ${esc(p.v.label)} 예약하기">${html}</a>`;
const dayName = d => d === today() ? "오늘" : d === nextDays(2)[1] ? "내일" : WD[parseDay(d).getDay()] + "요일";
// 고른 날이 오늘이 아닐 때 오늘은 왜 아닌지 한 줄로 알려 준다
const notToday = t => t.lv === "fit" ? "" : t.lv === "ok" ? "오늘은 딱 맞는 자리가 없어요." : t.lv === "bad" ? "오늘 남은 자리는 날씨가 나빠서 뺐어요." : "오늘은 지금 갈 수 있는 빈자리가 없어요.";
function heroCard(p) {
  return `<article class="ace"><p class="when1">${p.lv === "fit" ? `<i class="ball"></i>${esc(dayName(p.d))}, 여기가 딱이다` : `${esc(dayName(p.d))}, 이 자리는 어때요?`}</p>
    <button class="acename" data-courtday="${esc(p.c)}" data-d="${p.d}" data-t="${esc(p.t)}"><b>${esc(clock(p.t))}</b><b>${esc(p.court.name)}</b></button>
    <ul>${p.why.map(w => `<li>${TICK}${esc(reason(w))}</li>`).join("")}</ul>
    <div class="acts">${book(p, "main", `${esc(p.v.label)}<small>${cost(p) ? cost(p) + " · " : ""}예약하기</small>`)}${p.more.slice(0, 2).map(m => book(m, "", esc(m.t))).join("")}</div>${playOn() && /^[a-z0-9-]{1,40}$/.test(p.c) ? `<a class="friend" href="play.html?s=${encodeURIComponent([p.c, p.d, p.t, p.x.e || ""].join("|"))}">친구에게 되는지 물어보기</a>` : ""}</article>`;
}
// 둘째 자리부터는 큰 카드와 겹치는 말을 줄이고 다른 점만 적는다
const brief = p => [kmText(p.court), p.wx ? `${p.wx.t}°${p.wx.why ? " " + p.wx.why : ""}` : p.out ? "" : "실내", ...p.why.filter(w => ["fav", "buddy", "played"].includes(w.k)).map(reason), p.lv === "fit" || !myTaste().cells.length || p.why[0].k === "time" ? "" : CELL[p.cell], cost(p)].filter(Boolean).join(" · ");
const nextCard = p => `<article class="also">${book(p, "tm", `<b>${esc(p.t)}</b><small>예약</small>`)}<button data-courtday="${esc(p.c)}" data-d="${p.d}" data-t="${esc(p.t)}"><b>${p.lv === "fit" ? '<i class="ball"></i>' : ""}${esc(p.court.name)}</b><span>${esc(brief(p))}</span></button></article>`;
// 즐겨찾는 코트의 그날: 빈자리를 읽는 곳은 시간을, 읽지 못하는 곳은 날씨만 말하고 예약 페이지로 보낸다
function favLine(c, day) {
  const d = day.d, p = day.list.find(x => x.c === c.id), indoor = c.indoor === true, sheltered = indoor || c.indoor === "both", w = !indoor && sky() && spot(c) ? SKY.day(wx, spot(c), d, dayFrom(d)) : null, o = openFor(c.open || [], d), dateOnly = (live.gmuc?.items || []).some(x => x.c === c.id && x.d === d && x.s === "open");
  let lv = "", say, act = go(c.url, "빈자리 확인", "alt");
  if (p) { lv = p.lv; say = [p, ...p.more].map(x => x.t).sort().slice(0, 4).join(", ") + " 비었어요"; act = book(p, "go", esc(p.t)); }
  else if (cover(c, d)) { say = freeCount(c.id, d) ? "빈자리는 있지만 날씨나 시간이 맞지 않아요" : "빈자리가 없어요"; act = `<button class="go alt" data-court="${esc(c.id)}">다른 날</button>`; }
  else if (o && !o.open) { say = `예약이 ${o.at.getMonth() + 1}/${o.at.getDate()} ${hm(o.at)}에 열려요`; act = `<button class="go alt" data-court="${esc(c.id)}">보기</button>`; }
  else say = (dateOnly ? "접수 중" : "빈자리는 직접 확인") + (indoor ? " · 실내라 날씨 걱정이 없어요" : w ? " · " + (w.lv === "bad" ? sheltered ? "실내 코트를 추천해요" : "실외는 날씨가 나빠요" : `${w.a}~${w.b}시가 칠 만해요`) : "");
  return { rank: p ? p.lv === "fit" ? 0 : 1 : cover(c, d) ? 4 : (day.lv === "bad" || w?.lv === "bad") && !sheltered ? 3 : 2, html: `<div class="line"><button class="fv" data-court="${esc(c.id)}"><b>${lv === "fit" ? '<i class="ball"></i>' : ""}${esc(short(c))}</b><span>${esc(say)}</span></button>${act}</div>` };
}
const freeCount = (id, d) => courtItems(id, d).filter(vacant).length;
const whenText = t => ["wd", "we"].map(a => { const bs = ["am", "pm", "eve"].filter(b => t.cells.includes(a + "-" + b)); return bs.length ? (a === "wd" ? "평일 " : "주말 ") + bs.map(b => TN[b]).join("·") : ""; }).filter(Boolean).join(", ");
const whenGrid = on => `<div class="grid6" data-pick="when"><span></span><span>아침</span><span>낮</span><span>저녁</span>${["wd", "we"].map(a => `<span>${a === "wd" ? "평일" : "주말"}</span>` + ["am", "pm", "eve"].map(b => `<button type="button" data-v="${a}-${b}" aria-pressed="${on.includes(a + "-" + b)}" aria-label="${CELL[a + "-" + b]}"><i class="ball"></i></button>`).join("")).join("")}</div>`;
const whenSheet = () => open("주로 언제 치세요?", `<p class="sub">칠 수 있는 때를 모두 눌러 주세요. 이 시간의 자리를 먼저 추천해요. 공휴일은 주말로 봐요.</p>${whenGrid(myTaste().cells)}<button class="go wide" data-savewhen>저장</button>`);
function todayView() {
  const days = picks(), t = myTaste(), ready = Object.keys(live).length > 0;
  if (pauto || !days.some(x => x.d === pday)) pday = PICK.first(days);
  const day = days.find(x => x.d === pday), [top, ...rest] = day.list, favs = prefs.fav.map(id => courts().get(id)).filter(Boolean);
  const strip = `<div class="week1" role="group" aria-label="날짜 고르기">${days.map(x => { const w = sign(x.d); return `<button data-pday="${x.d}" class="${isOff(x.d) ? "off" : ""}" aria-pressed="${x.d === pday}" aria-label="${dayText(x.d)}, ${x.lv === "fit" ? "딱 맞는 자리 있음" : x.lv === "ok" ? "빈자리 있음" : "추천할 자리 없음"}">${x.d === today() ? "오늘" : WD[parseDay(x.d).getDay()]}<b>${+x.d.slice(8)}</b>${w ? icon(w.sign) : ""}<em>${x.lv === "fit" ? '<i class="ball"></i>' : ""}</em></button>`; }).join("")}</div>`;
  // 가까이에 빈자리를 읽는 코트가 하나도 없으면 날짜마다 "없다"고 하지 않고 직접 확인할 코트를 보여 준다
  const read = new Set(Object.values(live).flatMap(L => L.covers || [])), blind = ready && !days.some(x => x.list.length) && ![...read].some(id => { const c = courts().get(id); return c && (km(c) <= PICK.FAR || isFav(id)); });
  const lead = !blind && top && pauto && pday !== today() ? `<p class="lead">${notToday(days[0])} <b>${esc(dayName(pday))}${day.lv === "fit" ? "에 딱 맞는 자리가 있어요." : " 자리를 보여 드려요."}</b></p>` : "";
  const close = ok => [...courts().values()].filter(c => c.kind !== "lesson" && ok(c) && km(c) <= PICK.FAR).sort((a, b) => isFav(b.id) - isFav(a.id) || km(a) - km(b)).slice(0, 3), inside = c => ["once", "site"].includes(c.rent) && (c.indoor === true || c.indoor === "both");
  const goSee = (title, xs) => xs.length ? `<h2>${title}</h2><p class="sub">빈자리는 앱이 알 수 없어요. 예약 페이지에서 확인해 주세요.</p><div class="lines">${xs.map(c => `<div class="line"><button class="fv" data-court="${esc(c.id)}"><b>${esc(c.name)}</b><span>${esc([kmText(c), c.area].filter(Boolean).join(" · "))}</span></button>${go(c.url, "확인", "alt")}</div>`).join("")}</div>` : "";
  const none = !ready ? `<div class="ace calm"><p class="when1">잠시만요</p><h2>빈자리를 불러오고 있어요</h2></div>` : blind ? `<div class="ace calm"><p class="when1">${esc(prefs.loc.name)}</p><h2>이 근처는 아직 빈자리를 읽지 못해요</h2><p>빈자리는 지금 서울과 경기 일부에서만 알 수 있어요.</p></div>${goSee("가까운 코트", close(() => true))}` : day.lv === "bad" ? `<div class="ace calm"><p class="when1">${esc(dayName(pday))}</p><h2>실내가 좋은 날이에요</h2><p>날씨가 나빠서 실외 빈자리 ${day.bad}개는 추천에서 뺐어요.</p></div>${goSee("가까운 실내 코트", close(inside))}`
    : `<div class="ace calm"><p class="when1">${esc(dayName(pday))}</p><h2>${day.n ? "지금 갈 만한 빈자리가 없어요" : "확인된 빈자리가 없어요"}</h2><p>${days.some(x => x.lv === "fit") ? "공 표시가 있는 날을 눌러 보세요." : "다른 날을 눌러 보세요."}</p></div>`;
  const favRows = favs.map(c => ({ ...favLine(c, day), k: km(c) })).sort((a, b) => a.rank - b.rank || a.k - b.k);
  return `${strip}${lead}<div class="duo"><div>${top ? heroCard(top) : none}</div><div>
    ${t.cells.length ? `<button class="mine" data-when><span>${t.from === "log" ? "기록을 보니" : "내가 치는 때"}</span><b>${esc(whenText(t))}</b><em>바꾸기</em></button>` : `<div class="askwhen"><h2>주로 언제 치세요?</h2><p class="sub">눌러 두면 그 시간의 자리를 먼저 골라 드려요.</p>${whenGrid([])}<button class="go wide" data-savewhen>이대로 추천받기</button></div>`}
    ${rest.length ? `<h2>${esc(dayName(pday))} 다른 자리</h2>${rest.slice(0, 3).map(nextCard).join("")}` : ""}</div></div>
    <h2>${esc(dayName(pday))} 즐겨찾는 코트</h2>${favRows.length ? `<div class="lines">${favRows.map(r => r.html).join("")}</div>` : `<div class="box"><p><strong>자주 가는 코트의 별을 눌러 주세요.</strong></p><p>그 코트와 가까운 자리를 먼저 추천하고, 날마다 칠 만한지 여기에 모아 드려요.</p><button class="go alt wide" data-favs>코트 고르러 가기</button></div>`}
    <a class="rest" href="#find"><b>빈자리 모두 보기</b><span>코트, 날짜, 지역을 직접 고를 수 있어요</span></a>
    <p class="sub note">빈자리는 앱이 확인할 수 있는 코트 ${new Set(Object.values(live).flatMap(L => L.ok && L.covers || [])).size}곳에서만 추천해요. 그사이 예약됐을 수 있어요. 거리는 직선거리예요.</p>`;
}
V.today = todayView;
// 즐겨찾기한 코트마다 어디까지 알 수 있는지. 취소 자리는 날짜별 현황을 공개하는 곳만 알 수 있다
const watch = c => cover(c, today()) ? "취소 자리까지 확인" : live.gmuc && c.id === "gm-city" ? "빈 날짜까지 확인" : (live.seoul?.items || []).some(x => x.c === c.id) ? "접수가 열리는 것만 확인" : "자동 확인 안 됨";
// 라켓여우 버튼 자리. Claude에서 여는 화면에만 넣고 공개 주소에서는 비워 둔다
const GEAR = "";
// ── 기록 머리: 이번 달과 연속 주, 지난 12주는 공 하나가 한 주 ──
function recordHead(ps) {
  const m = today().slice(0, 7), mine = ps.filter(b => b.d.startsWith(m)), hrs = Math.round(mine.reduce((a, b) => a + playHours(b), 0) * 10) / 10, st = streak(ps.map(b => b.d)), ws = lastWeeks(12), cnt = {};
  for (const b of ps) { const k = weekOf(b.d); cnt[k] = (cnt[k] || 0) + 1; }
  const say = !ps.length ? "일주일에 한 번이면 충분해요. 첫 기록을 남겨 보세요." : st.thisWeek ? (st.n > 1 ? `${st.n}주째 이어 가고 있어요.` : "이번 주도 쳤어요. 다음 주에 또 만나요.") : st.n ? `이번 주에 치면 ${st.n + 1}주 연속이에요.` : "이번 주에 치면 새 연속이 시작돼요.";
  return `<header class="lawn"><h2>내 테니스 기록</h2><dl class="score"><div><dt>이번 달</dt><dd>${mine.length}<small>회</small></dd></div><div><dt>연속</dt><dd>${st.n}<small>주</small></dd></div><div><dt>이번 달 시간</dt><dd>${hrs}<small>시간</small></dd></div></dl><div class="weeks" role="img" aria-label="지난 12주 가운데 ${ws.filter(w => cnt[w]).length}주에 쳤어요">${ws.map((w, i) => `<i class="${cnt[w] ? "ball" : ""}${i === 11 ? " now" : ""}">${cnt[w] > 1 ? cnt[w] : ""}</i>`).join("")}</div><p class="ends"><span>12주 전</span><span>이번 주</span></p><p>${say}</p><button class="go chalk" data-log>친 기록 더하기</button></header>`;
}
const playRow = b => `<div class="line"><div><span class="time">${dayText(b.d)} ${esc(b.t)}${b.e ? "~" + esc(b.e) : ""}</span><h3>${esc(b.name)}</h3>${b.memo ? `<p>${esc(b.memo)}</p>` : ""}</div><button class="txt" data-unbook="${esc(b.id)}">삭제</button></div>`;
const playsSheet = () => open("친 기록", plays().map(playRow).join("") || `<p class="sub">아직 기록이 없어요.</p>`);

// ── 맞춤 알림: 코트마다 요일과 시간대를 정한다 ──
// 공개 주소에서는 규칙에 맞는 ntfy 주제를 각자 구독한다(이름은 WHEN.topicOf). Claude 화면에서는 저장한 규칙으로 대화방에 알린다
const canAlert = c => (globalThis.ALERTS?.can() || !!topicOf(c.id)) && watch(c) !== "자동 확인 안 됨";
const dated = c => watch(c) !== "접수가 열리는 것만 확인", timed = c => !!cover(c, today());
const DAYNAME = { sun: "일요일", mon: "월요일", tue: "화요일", wed: "수요일", thu: "목요일", fri: "금요일", sat: "토요일", wd: "평일", we: "주말·공휴일" }, BANDNAME = { am: "아침", pm: "낮", eve: "저녁", day: "" };
const keyName = k => k === "all" ? "모든 자리" : k.split("-").map((x, i) => (i ? BANDNAME : DAYNAME)[x]).filter(Boolean).join(" ");
const ruleText = r => { const ds = r.days || [], ts = r.times || [], has = xs => xs.length === ds.length && xs.every(d => ds.includes(d)); return [!ds.length || ds.length === 7 ? "모든 요일" : has([1, 2, 3, 4, 5]) ? "평일" : has([0, 6]) ? "주말" : [...ds].sort((a, b) => (a || 7) - (b || 7)).map(d => WD[d]).join("·"), !ts.length || ts.length === 3 ? "모든 시간" : ["am", "pm", "eve"].filter(t => ts.includes(t)).map(t => TN[t]).join("·")].join(", "); };
const keysFor = c => dated(c) ? ruleKeys(prefs.alerts[c.id], timed(c)) : ["all"];
function alertBox() {
  const rs = rules();
  return `<h2>맞춤 알림</h2>${globalThis.ALERTS?.card() || ""}${rs.map(([id, r]) => `<div class="line"><div><h3>${esc(courts().get(id).name)}</h3><p>${esc(ruleText(r))}</p></div><button class="txt" data-alert="${esc(id)}">바꾸기</button></div>`).join("") || `<p class="sub">토요일 아침 고척처럼 코트, 요일, 시간대를 정하면 맞는 자리만 알려 드려요.</p>`}<button class="go wide" data-alerts>${rs.length ? "다른 코트 더하기" : "알림 받을 코트 고르기"}</button>`;
}
function alertsSheet() {
  const row = c => `<div class="line"><div><h3>${esc(c.name)}</h3><p>${esc([kmText(c), isFav(c.id) ? "즐겨찾기" : "", prefs.alerts[c.id] ? ruleText(prefs.alerts[c.id]) : watch(c)].filter(Boolean).join(" · "))}</p></div><button class="go alt" data-alert="${esc(c.id)}" aria-label="${esc(c.name)} 알림 정하기">${prefs.alerts[c.id] ? "바꾸기" : "고르기"}</button></div>`;
  const list = [...courts().values()].filter(canAlert).sort((a, b) => isFav(b.id) - isFav(a.id) || order(a, b));
  open("알림 받을 코트", `<p class="sub">앱이 빈자리를 자동으로 확인할 수 있는 코트만 나와요.</p>${list.map(row).join("") || `<p class="sub">아직 확인한 자료가 없어요. 잠시 뒤에 다시 열어 주세요.</p>`}${DATA && !globalThis.ALERTS?.can() ? `<div class="line"><div><h3>시험 알림</h3><p>휴대폰 연결을 확인할 때만 써요</p></div><button class="go alt" data-subs="test">연결하기</button></div>` : ""}`);
}
function alertSheet(id) {
  const c = courts().get(id), r = prefs.alerts[id] || { days: [], times: [] }; if (!c) return;
  open(c.name, `<p class="sub">언제 치고 싶으세요? 고르지 않으면 모두 알려 드려요.</p><h3>요일</h3><div class="pick">${[["1,2,3,4,5", "평일"], ["6,0", "주말"], ["", "모든 요일"]].map(([v, t]) => `<button type="button" data-days="${v}">${t}</button>`).join("")}</div><div class="week7">${pick("adays", [1, 2, 3, 4, 5, 6, 0].map(d => [String(d), WD[d]]), (r.days || []).map(String))}</div>${dated(c) && !timed(c) ? `<p class="sub">이 코트는 빈 날짜까지만 알 수 있어서 시간대는 고를 수 없어요.</p>` : `<h3>시간대</h3>${pick("atimes", [["am", "아침 (~12시)"], ["pm", "낮 (12~18시)"], ["eve", "저녁 (18시~)"]], r.times || [])}`}${DATA && !dated(c) ? `<p class="warn">이 코트는 접수가 열리는 것만 알 수 있어요. 휴대폰 알림은 요일과 시간에 상관없이 접수가 열릴 때마다 와요.</p>` : ""}<button class="go wide" data-savealert="${esc(id)}">${DATA && !globalThis.ALERTS?.can() ? "저장하고 휴대폰 연결" : "저장"}</button>${prefs.alerts[id] ? `<button class="go alt wide" data-delalert="${esc(id)}">이 알림 지우기</button>` : ""}`);
}
// 휴대폰 연결: 규칙 하나가 주제 몇 개로 나뉜다. 누른 주제를 기억해 두었다가 규칙을 바꾸면 지울 이름을 알려 준다
const dropList = off => off?.length ? `<h3>ntfy에서 지울 이름</h3><p class="sub">예전에 켠 알림이에요. ntfy 앱에서 지워야 멈춰요.</p>${off.map(t => `<div class="line"><div><h3 class="topic">${esc(t)}</h3></div></div>`).join("")}` : "";
function subsSheet(id) {
  const c = courts().get(id), r = prefs.alerts[id], name = c?.name || "시험 알림", android = /Android/i.test(navigator.userAgent), keys = c ? keysFor(c) : ["all"], on = r?.on || [];
  open(name + " 알림", `<p class="sub">무료 앱 ntfy로 알림이 와요. 회원가입은 필요 없어요. 10분마다 확인하고, 밤 11시부터 아침 7시까지는 보내지 않아요.</p><h3>1. ntfy 앱 설치</h3><div class="acts">${android ? go("https://play.google.com/store/apps/details?id=io.heckel.ntfy", "Play 스토어", "alt") : go("https://apps.apple.com/us/app/ntfy/id1625396347", "App Store", "alt")}</div><h3>2. ${keys.length > 1 ? `아래 ${keys.length}개 모두 켜기` : "알림 켜기"}</h3><p class="sub">${android ? "버튼을 누르면 ntfy가 열려요. 열리지 않으면 이름을 복사해 ntfy의 + 버튼에서 넣어 주세요." : "이름을 복사한 뒤 ntfy 앱에서 +를 누르고 붙여 넣어 구독하세요."}</p>${keys.map(k => { const t = topicOf(id, k); return `<div class="line sub1"><div><h3>${esc(c ? keyName(k) : name)}${on.includes(t) ? ` <span class="tag">눌렀어요</span>` : ""}</h3><p class="topic">${esc(t)}</p></div>${android ? `<a class="go" data-on="${esc(t)}" data-c="${esc(id)}" href="ntfy://ntfy.sh/${esc(t)}?display=${encodeURIComponent(name.replace(/ ?테니스장/, "") + (c ? " " + keyName(k) : ""))}">켜기</a>` : ""}<button class="${android ? "txt" : "go alt"}" data-topic="${esc(t)}" data-c="${esc(id)}">복사</button></div>`; }).join("")}${keys.length > 6 ? `<p class="sub">켤 것이 많으면 요일을 평일이나 주말로 묶어 보세요.</p><button class="txt" data-alert="${esc(id)}">요일과 시간 바꾸기</button>` : ""}${dropList(r?.off)}<p class="sub">누구나 보낼 수 있는 공개 알림이라, 돈이나 개인정보를 요구하는 알림은 무시하세요.</p><button class="go alt wide" data-close>다 했어요</button>`);
}
// 켠 것으로 기억한다. 실제로 구독했는지는 ntfy 안의 일이라 앱이 알 수 없다
function markOn(id, t) { const r = prefs.alerts[id]; if (r && !r.on?.includes(t)) { r.on = [...(r.on || []), t]; save(); } }
const anyFilter = () => f.kind || f.io || zoned() || f.week || f.fav || f.mine || f.alert || f.am || f.pm || f.eve || f.priced || $("#q").value;
// 넓은 화면은 첫 화면 옆에 지도가 늘 있으므로 지도 탭이 따로 없다
const tab = () => { const h = location.hash.slice(1); return h === "map-view" && wideScreen.matches ? "find" : Object.hasOwn(V, h) && h !== "indoor" ? h : "today"; };

const SIGN = { sun: "맑음", part: "구름 조금", cloud: "흐림", rain: "비", snow: "눈", wind: "강풍" };
const sign = d => sky() && SKY.day(wx, here(), d);
function drawDays() {
  const ds = nextDays(28);
  $("#calbtn").textContent = calOpen ? "달력 접기" : "달력"; $("#calbtn").setAttribute("aria-expanded", calOpen);
  $("#days").hidden = calOpen; $("#cal").hidden = !calOpen;
  const count = d => new Set(dayItems(d).filter(vacant).map(i => i.c.id)).size;
  (calOpen ? $("#days") : $("#cal")).innerHTML = "";
  if (!calOpen) {
    const left = $("#days").scrollLeft, total = nextDays(14).reduce((n, d) => n + dayItems(d).filter(vacant).length, 0);
    $("#days").innerHTML = `<button data-soon class="all" aria-pressed="${soonView}">전체<b>2주</b><small>${total ? total.toLocaleString("ko") + "건" : "·"}</small></button>` + (ds.includes(sel) ? ds : [sel, ...ds]).map(d => { const n = count(d), p = parseDay(d), w = sign(d); return `<button data-day="${d}" class="${isOff(d) ? "off" : ""}" aria-pressed="${d === sel && !soonView}" aria-label="${dayText(d)}${w ? ", " + SIGN[w.sign] + ", 최고 " + w.hi + "도" : ""}, 빈자리 있는 코트 ${n}곳">${d === today() ? "오늘" : WD[p.getDay()]}<b>${p.getDate()}</b>${sky() ? (w ? `<span class="sg ${w.sign}">${icon(w.sign)}</span>` : `<span class="sg"></span>`) : ""}<small>${n ? n + "곳" : "·"}</small></button>`; }).join("");
    $("#days").scrollLeft = left;
  } else {
    const [y, m] = month.split("-").map(Number), t0 = today(), mk = k => ymd(new Date(y, m - 1 + k, 1)).slice(0, 7), max = ymd(new Date(new Date().getFullYear(), new Date().getMonth() + 2, 1)).slice(0, 7);
    let c = "<i></i>".repeat(new Date(y, m - 1, 1).getDay());
    for (let k = 1; k <= new Date(y, m, 0).getDate(); k++) { const d = `${y}-${two(m)}-${two(k)}`, past = d < t0, n = past ? 0 : count(d); c += `<button data-day="${d}"${past ? " disabled" : ""} class="${isOff(d) ? "off" : ""}" aria-pressed="${d === sel}" aria-label="${dayText(d)}, 빈자리 있는 코트 ${n}곳"><b>${k}</b>${!past && sign(d) ? `<span class="sg ${sign(d).sign}">${icon(sign(d).sign)}</span>` : ""}<small>${n ? n + "곳" : "&nbsp;"}</small></button>`; }
    $("#cal").innerHTML = `<div class="calhead"><button data-month="${mk(-1)}" aria-label="이전 달"${month <= t0.slice(0, 7) ? " disabled" : ""}>‹</button>${y}년 ${m}월<button data-month="${mk(1)}" aria-label="다음 달"${month >= max ? " disabled" : ""}>›</button></div><div class="cal">${[...WD].map(w => `<span>${w}</span>`).join("")}${c}</div>`;
  }
}
const DRAWN = () => { courtCache = null; kmMemo = new Map(); dayCache = new Map(); };
function drawFinder() {
  const onMap = tab() === "map-view", keep = ["#regions", "#conds"].map(s => [s, $(s).scrollLeft]);
  $("#clear").hidden = !$("#q").value; const nf = f.regions.length + f.areas.length + f.priced + f.residents + (f.sort === "name");
  $("#filter").setAttribute("aria-pressed", !!nf); $("#filter span").textContent = nf ? "필터 " + nf : "필터";
  $("#regions").innerHTML = [["", "전체"], ...byDist().map(k => [k, REGIONS[k][0]])].map(([k, t]) => `<button data-region="${k}" aria-pressed="${k ? f.regions.includes(k) || inRegion(k).length > 0 : !zoned()}">${t}${k && inRegion(k).length ? ` ${inRegion(k).length}` : ""}</button>`).join("");
  const n = indoors();
  $("#io").innerHTML = [["", "전체"], ["in", "실내"], ["out", "실외"]].map(([k, t]) => `<button data-inout="${k}" aria-pressed="${f.io === k}">${t}${k === "in" && n ? ` <small>${n}곳</small>` : ""}</button>`).join("");
  const flag = (k, t, on = f[k]) => `<button data-f="${k}" aria-pressed="${!!on}">${t}</button>`, set = (k, v, t) => `<button data-set="${k}:${v}" aria-pressed="${f[k] === v}">${t}</button>`;
  $("#conds").innerHTML = (canOnly() && (onMap || !indoorList()) ? flag("openOnly", "빈자리만", onlyOpen()) : "") + (rules().length ? flag("alert", "내 알림") : "") + (soonView ? set("week", "we", "주말") + set("week", "wd", "평일") : "") + flag("am", "아침") + flag("pm", "낮") + flag("eve", "저녁") + set("kind", "public", "공공") + set("kind", "private", "사설") + set("kind", "lesson", "레슨장") + flag("fav", "즐겨찾기") + flag("mine", "내 조건");
  for (const [s, x] of keep) $(s).scrollLeft = x;
  const host = onMap ? $("#top") : $("#slot"); if ($("#finder").parentElement !== host) host.append($("#finder"));
}
function draw() {
  DRAWN();
  if (sel < today()) { sel = today(); month = sel.slice(0, 7); }
  const now = tab(), top = $("#body").scrollTop, was = document.body.dataset.tab;
  document.body.dataset.tab = now;
  document.querySelectorAll("#tabs a").forEach(a => a.hash === "#" + now ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (now === "today") { drawHead(); drawNext(); }
  if (now === "find" || now === "map-view") { drawHead(); drawFinder(); drawDays(); if (now === "find") { drawSky(); drawWarm(); drawNext(); } }
  if (was === "map-view" && now !== was) chosen = null;
  if (was !== now && now === "map-view") openH = chosen ? .5 : .1;
  $("#view").innerHTML = V[now](); $("#body").scrollTop = was === now ? top : 0; size(openH);
  if (now === "find" || now === "map-view") { map?.invalidateSize(); pins(); }
  globalThis.ALERTS?.drawn();
}

// ── 지도 위 핀 ──
let layer = null, me = null, picking = false;
function pins() {
  if (!map || picking) return;
  const { gs, maybe, rest } = found(), only = tab() === "map-view" && onlyOpen(), z = map.getZoom(), box = map.getBounds().pad(.3), free = new Map(gs.map(g => [g[0].c.id, g.length])), all = [...gs.map(g => g[0].c), ...(only ? [] : [...maybe.map(g => g[0].c), ...rest])];
  if (chosen && !all.some(c => c.id === chosen) && courts().get(chosen)) all.push(courts().get(chosen));
  layer.clearLayers(); const heaps = [], near = z > 12 ? [104, 44] : z < 10 ? [88, 88] : [62, 62];
  for (const c of all) {
    const s = spot(c); if (!s || s.rough === 3 || !box.contains([s.lat, s.lon])) continue;
    const p = map.project([s.lat, s.lon], z), solo = c.id === chosen, h = !solo && heaps.find(h => !h.solo && Math.abs(h.p.x - p.x) < near[0] && Math.abs(h.p.y - p.y) < near[1]);
    h ? h.cs.push(c) : heaps.push({ p, s, cs: [c], solo });
  }
  for (const h of heaps) {
    const c = h.cs[0], many = h.cs.length > 1, n = h.cs.reduce((a, c) => a + (free.get(c.id) || 0), 0), num = n > 999 ? "999+" : n, short = c.name.replace(/\s*(테니스장|테니스코트|테니스 ?아카데미|실내테니스장?|\(.*\))\s*/g, " ").trim() || c.name;
    const name = h.solo || short.length < 9 ? short : short.slice(0, 7) + "…";
    // 여럿이면 둥근 묶음에 빈자리 수와 코트 수, 하나면 이름표에 빈자리 수
    const html = many ? `<b>${n ? `${num}<small>${h.cs.length}곳</small>` : h.cs.length + "곳"}</b>` : z > 12 || h.solo ? `<b>${esc(name)}${n ? `<small>${num}</small>` : ""}</b>` : `<b>${n ? num : ""}</b>`;
    L.marker([h.s.lat, h.s.lon], { icon: L.divIcon({ html, className: `pin ${many ? "many" : z > 12 || h.solo ? "one" : "tiny"} ${n ? "free" : ""} ${n > 99 ? "big" : ""} ${h.solo ? "sel" : ""}`, iconSize: [0, 0] }), title: many ? `코트 ${h.cs.length}곳, 빈자리 ${n}개` : `${c.name}, ${n ? `빈자리 ${n}개` : "빈자리 미확인"}`, zIndexOffset: h.solo ? 2000 : n ? 500 : 0 })
      .on("click", () => many ? spread(h) : choose(c.id)).addTo(layer);
  }
  if (me) me.setLatLng([prefs.loc.lat, prefs.loc.lon]);
}
// 겹친 핀: 확대로 풀리면 확대하고, 같은 자리면 목록을 연다
function spread(h) {
  const b = L.latLngBounds(h.cs.map(c => { const s = spot(c); return [s.lat, s.lon]; }));
  if (map.getZoom() < 16 && b.getNorthEast().distanceTo(b.getSouthWest()) > 60) return look(b.getCenter(), Math.min(16, map.getZoom() + 2));
  open(`이 자리 ${h.cs.length}곳`, cards(h.cs.sort(order).map(c => row(c, { data: "choose" }))));
}
// 넓은 화면에서는 고른 지역이 모두 보이게 지도를 맞춘다
function fitZone() {
  if (!map || tab() !== "find" || !wideScreen.matches) return;
  const at = [...f.regions.flatMap(k => REGIONS[k]?.[1].split(",") || []), ...f.areas].map(a => AREAS[a]).filter(Boolean); if (at.length) map.fitBounds(at, { padding: [60, 60], maxZoom: 12 });
}
const near = () => wideScreen.matches ? 12 : 11;
const covered = () => tab() === "map-view" ? $("#panel").offsetHeight : 0;
// 목록에 가리지 않는 부분의 가운데로 지도를 옮긴다
const above = () => wideScreen.matches ? 0 : $("#top").offsetHeight;
function look(at, z = map.getZoom()) { const p = map.project(at, z).add([0, (covered() - above()) / 2]); map.setView(map.unproject(p, z), z); }
const middle = () => { const s = map.getSize(), p = map.containerPointToLatLng([s.x / 2, picking || wideScreen.matches ? s.y / 2 : (s.y - covered() + above()) / 2]); return { lat: p.lat, lon: p.lng }; };
function choose(id) {
  const c = courts().get(id), s = c && spot(c); if (!c) return;
  chosen = id; if (!wideScreen.matches && tab() !== "map-view") { location.hash = "map-view"; draw(); }
  if (wideScreen.matches) { if (tab() !== "find") location.hash = "find"; pins(); courtSheet(c); } else { openH = .5; draw(); $("#body").scrollTop = 0; }
  if (s && map) look([s.lat, s.lon], Math.max(14, map.getZoom()));
}

// ── 지도 위 목록 높이: 끌거나 눌러서 바꾼다. 첫 화면에서는 목록이 화면 전체다 ──
let openH = .1;
const room = () => innerHeight - $("#tabs").offsetHeight;
function size(h) {
  openH = h; if (tab() !== "map-view") return;
  document.documentElement.style.setProperty("--open", Math.round(Math.min(room() - above() - 12, Math.max($("#grip").offsetHeight + $("#sum").offsetHeight, room() * h))) + "px"); }
{ const g = $("#grip"); let y0 = 0, h0 = 0, moved = false;
  g.addEventListener("pointerdown", e => { y0 = e.clientY; h0 = $("#panel").offsetHeight; moved = false; g.setPointerCapture(e.pointerId); $("#panel").classList.add("drag"); });
  g.addEventListener("pointermove", e => { if (!g.hasPointerCapture(e.pointerId)) return; if (Math.abs(e.clientY - y0) > 4) moved = true; if (moved) size((h0 + y0 - e.clientY) / room()); });
  const end = () => { $("#panel").classList.remove("drag"); if (moved) size([.1, .5, .9].reduce((a, b) => Math.abs(b - openH) < Math.abs(a - openH) ? b : a)); };
  g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
  g.addEventListener("click", () => { if (moved) { moved = false; return; } size(openH < .4 ? .5 : openH < .8 ? .9 : .1); });
}
addEventListener("resize", () => size(openH));
// ── 내 위치 ──
const policy = document.permissionsPolicy || document.featurePolicy;
const gpsOk = () => !!navigator.geolocation && isSecureContext && (policy ? policy.allowsFeature("geolocation") : self === top);
function setLoc(p) { prefs.loc = { lat: +p.lat.toFixed(4), lon: +p.lon.toFixed(4), name: p.name }; chosen = null; save(); if (sheet.open) sheet.close(); draw(); $("#body").scrollTop = 0; if (map) look([prefs.loc.lat, prefs.loc.lon], near()); toast(prefs.loc.name + " 기준으로 거리를 보여 드려요."); }
function locate() {
  if (!gpsOk()) return locSheet();
  toast("현재 위치를 찾고 있어요.");
  navigator.geolocation.getCurrentPosition(async p => { const at = { lat: p.coords.latitude, lon: p.coords.longitude }; await MAP.ready?.catch(() => {}); setLoc({ ...at, name: MAP.nameOf(at) }); }, () => { toast(""); locSheet("현재 위치를 받지 못했어요. 역이나 동네로 정해 주세요."); }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 6e4 });
}
function locSheet(why) {
  open("내 위치", `<p class="sub">${why || (gpsOk() ? "" : "이 화면에서는 휴대폰의 위치 기능을 쓸 수 없어요. ") + "역이나 동네를 한 번 정해 두면 계속 기억해요."}</p><input id="locq" type="search" placeholder="역, 동네, 구 이름 (예: 독산역)" aria-label="역이나 동네 검색" autocomplete="off"><div class="found" id="locr"></div>${gpsOk() ? `<button class="go wide" data-gps>현재 위치 쓰기</button>` : ""}<button class="go alt wide" data-pickmap>지도에서 직접 고르기</button>`);
  $("#locq").addEventListener("input", e => { const r = MAP.find(e.target.value); $("#locr").innerHTML = r.map(p => `<button data-loc="${p.lat},${p.lon}" data-name="${esc(p.n)}"><b>${esc(p.n)}</b><span>${esc(p.sub)}</span></button>`).join("") || (e.target.value.trim() ? `<p class="sub">찾지 못했어요. 역 이름이나 동 이름으로 찾아 보세요.</p>` : ""); });
}
function pickMode(on) { picking = on; document.body.classList.toggle("picking", on); $("#aim").hidden = $("#pickbar").hidden = !on; if (on) { map.setView([here().lat, here().lon], Math.max(14, map.getZoom())); $("#pickname").textContent = "지도를 움직여 위치를 맞춰 주세요"; } else draw(); }

// ── 아래에서 올라오는 창 ──
const sheet = $("#sheet");
function open(title, html, side = "") { sheet.className = side ? "full" : ""; $("#sheetin").innerHTML = `<div class="sh"><h2 tabindex="-1" autofocus>${esc(title)}</h2>${side}<button class="x" data-close aria-label="닫기">✕</button></div>${html}`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const pick = (name, opts, on) => `<div class="pick" data-pick="${name}">${opts.map(([v, t]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${on.includes(v)}">${esc(t)}</button>`).join("")}</div>`;
const picked = n => [...document.querySelectorAll(`[data-pick="${n}"] [aria-pressed=true]`)].map(b => b.dataset.v);
// 전국의 시군구를 다 늘어놓지 않고, 고른 지역 안이나 가까운 곳만 보여 준다. 이미 고른 곳은 늘 남긴다
const areaNear = (ks, on) => areaList().filter(([a], i) => on.includes(a) || (ks.length ? ks.includes(regionOf(a)) : i < 30));
const areaList = () => [...new Set([...courts().values()].map(c => c.area).filter(Boolean))].sort((a, b) => kmArea(a) - kmArea(b) || a.localeCompare(b, "ko")).map(a => [a, a]);
const rentLong = { once: "하루 단위로 예약 가능", regular: "매주 같은 시간을 빌리는 정기대관. 1회 대관은 문의", hourly: "시간제 연습 이용 가능 확인", lesson: "홈페이지에 레슨만 안내됨", ask: "공개된 대관 안내를 찾지 못함. 가기 전에 전화로 확인", new: "코트를 빌려 주는지 아직 확인하지 못함. 가기 전에 물어보세요", pub: "예약 방법과 다른 지역 주민의 이용 여부를 아직 확인하지 못함. 가기 전에 운영 기관에 물어보세요", site: "예약 페이지의 안내를 따라 주세요" };
// 같이 치기(play.html)로 가는 링크. 공개 사이트에서 문을 연 날부터 보여 준다
const playOn = () => { const m = k => document.querySelector(`meta[name="baro:${k}"]`)?.content; return !!m("play") && today() >= (m("play-from") || ""); };
// ── 코트 화면 ──
// 앞으로 2주를 날짜 × 시각 표 하나로 보여 주고, 위에는 고른 자리 하나를 크게 보여 준다. 처음에는 날씨와 내 시간에 맞는 자리를 앱이 고른다
let seat = null;
const goDay = d => { if (sel === d) return; sel = d; month = d.slice(0, 7); if (!soonView) draw(); };
const isNew = x => (feed || []).some(y => y.c === x.c && y.d === x.d && (y.t || "") === (x.t || "") && Date.now() - new Date(y.at) < 864e5);
// 내 시간: 이 코트 알림으로 정한 때, 내 조건, 추천 화면에서 고른 때, 친 기록 순서로 쓴다
function myTime(c) {
  const r = prefs.alerts[c.id], q = prefs.cond;
  if (r && (r.days?.length || r.times?.length)) return { why: "알림으로 정한 시간이에요", hit: o => ruleMatch(o.xs[0].x, r) };
  if (q.on && (q.days.length || q.times.length)) return { why: "내 조건에 맞는 시간이에요", hit: o => condOnDate(o.xs[0].x, o.d, { days: q.days, times: q.times }) };
  if (prefs.when?.length) return { why: "내가 고른 시간이에요", hit: o => !!o.t && prefs.when.includes(SEATS.spotOf(o.d, o.t)) };
  const h = SEATS.habit(plays()); return { why: "자주 치는 시간이에요", hit: o => !!o.t && h.includes(SEATS.spotOf(o.d, o.t)) };
}
function seatsOf(c) {
  const t = SEATS.table(nextDays(14).flatMap(d => courtItems(c.id, d).filter(i => i.x.d).map(i => ({ ...i, d }))));
  for (const o of t.cells.values()) { const i = o.xs[0]; o.out = ioOf(c, i.x.n || "") === "out"; o.wx = wxOf(c, i.x, o.d, i.v); o.rate = o.wx || (o.out && !o.t && sky() && SKY.day(wx, spot(c), o.d, dayFrom(o.d))) || null; o.fresh = o.xs.some(i => isNew(i.x)); o.free = vacant(i); }
  return t;
}
const grid = (c, t) => {
  const ds = nextDays(14), p = spot(c), wxDay = d => c.indoor === true || !sky() || !p ? null : SKY.day(wx, p, d, dayFrom(d)), all = [...t.cells.values()], known = all.some(o => o.wx), many = all.some(o => o.xs.length > 1);
  return `<div class="gridbox" tabindex="-1"><div class="grid" role="group" aria-label="2주 빈자리 표"><i class="gh"></i>${ds.map(d => { const w = wxDay(d); return `<span class="gd${isOff(d) ? " off" : ""}"><small>${d === today() ? "오늘" : WD[parseDay(d).getDay()]}</small><b>${+d.slice(8)}</b>${w ? icon(w.sign) : ""}</span>`; }).join("")}${t.rows.map(r => `<span class="gh">${r ? +r.slice(0, 2) + (r.endsWith("00") ? "시" : r.slice(2)) : "날짜"}</span>${ds.map(d => {
    const o = t.cells.get(d + "|" + r); if (!o) return `<i class="no"></i>`;
    const n = o.xs.length, w = o.wx, lv = !o.free ? "maybe" : w?.lv === "good" ? "good" : w?.lv === "bad" ? "bad" : "";
    return `<button data-seat="${esc(o.k)}" class="${lv}${o.fresh ? " new" : ""}" aria-label="${esc([dayText(d), o.xs[0].v?.label || "시간 미확인", n > 1 ? n + "면" : "", w ? `${w.t}도 ${w.why}` : "", o.fresh ? "새로 난 자리" : ""].filter(Boolean).join(", "))}">${!o.free ? "확인" : many ? n + "면" : w ? w.t + "°" : "있음"}</button>`; }).join("")}`).join("")}</div></div>
  <p class="key">${known ? `<span><i class="good"></i>치기 좋아요</span><span><i></i>${all.some(o => o.out && !o.wx) ? "보통, 예보 전" : "보통"}</span><span><i class="bad"></i>날씨 나쁨</span>` : ""}${all.some(o => o.fresh) ? `<span><i class="dot"></i>하루 안에 새로 난 자리</span>` : ""}</p>`;
};
// 고른 자리 하나: 언제, 왜, 얼마, 어디로
function seatBox(c, t) {
  const o = seat.k && t.cells.get(seat.k); if (!o) return "";
  const i = o.xs[0], w = o.wx, dusk = o.out && o.t && spot(c) ? SKY.sunset(o.d, spot(c)) : "", me = myTime(c), end = o.e || o.t, ps = o.xs.map(i => i.x.p).filter(Boolean), won = n => n.toLocaleString("ko") + "원";
  const why = [me.hit(o) && me.why, w && `${w.t}°, 비 ${w.r}%, 바람 ${w.w}m/s${w.lv === "good" ? ". 치기 좋아요" : w.why ? `. ${{ "추위": "춥지만 칠 만해요", "더위": "덥지만 칠 만해요", "바람": "바람이 조금 있어요", "비 조금": "비가 올 수도 있어요", "젖은 코트": "코트가 젖었을 수 있어요", "비": "비 예보가 있어요", "눈": "눈 예보가 있어요", "강풍": "바람이 세요", "한파": "많이 추워요", "폭염": "많이 더워요" }[w.why]}` : ""}`,
    !w && o.out && o.t && "아직 날씨 예보가 없는 날이에요", o.out === false && ioOf(c, i.x.n || "") === "in" && "실내라 날씨와 상관없어요", o.out && !(w && (w.lv === "bad" || w.c >= 3)) && FACTS.glare(c, o.d, spot(c), o.t, o.e) && `${FACTS.glare(c, o.d, spot(c), o.t, o.e)}을 보면 눈부실 수 있어요. 선글라스를 챙기세요`, dusk && end > dusk && (o.t >= dusk ? "해가 진 뒤라 조명이 필요해요" : `${dusk}에 해가 져요`),
    ps.length && `${won(Math.min(...ps))}${ps.some(p => p !== ps[0]) ? "부터" : ""}, 넷이면 한 사람 ${won(Math.ceil(Math.min(...ps) / 4))}`, o.fresh && "하루 안에 새로 난 자리예요", !o.free && "남은 자리와 시간은 예약 페이지에서 확인해 주세요"].filter(Boolean);
  // 여러 면이 비었으면 면마다 예약 버튼을 둔다
  const book = o.xs.length > 1 ? o.xs.map(i => [courtNo(i.x.n || ""), i]).sort((a, b) => a[0].localeCompare(b[0], "ko", { numeric: true })) : [["", i]];
  const ask = playOn() && o.free && o.t && /^[a-z0-9-]{1,40}$/.test(c.id) ? `<a class="go ask" href="play.html?s=${encodeURIComponent([c.id, o.d, o.t, o.e].join("|"))}">친구에게 되는지 물어보기</a>` : "";
  return `<section class="choice"><span class="lb">${seat.own ? "고른 자리" : w?.lv === "bad" ? "날씨가 좋은 자리는 아직 없어요" : "이 코트에서 고른다면"}</span><h3>${esc(dayWord(o.d))}${o.t ? `<br>${esc(o.t + (o.e ? "~" + o.e : ""))}` : ""}</h3><ul>${why.map(x => `<li>${esc(x)}</li>`).join("")}</ul><div class="bks">${book.map(([n, i]) => go(safeUrl(i.x.u) || c.url, n ? esc(n) + " 코트 예약" : o.free ? "예약하기" : "예약 페이지").replace("<a ", "<a" + bk(i.x, o.d) + " ")).join("")}</div>${ask}</section>`;
}
// 가까운 다른 코트: 고른 자리와 같은 날 겹치는 시간이 먼저이고, 고른 자리가 없으면 2주 안의 첫 빈자리
function nearBy(c, o) {
  const p = spot(c), m = new Map(); if (!p) return "";
  for (const d of o ? [o.d] : nextDays(14)) for (const L of Object.values(live)) for (const x of L.items || []) {
    if (!x.free || x.s !== "open" || x.d !== d || !x.t || x.c === c.id || hidden(x, d) || (o?.t && !(x.t < (o.e || "24:00") && (x.e || x.t) > o.t))) continue;
    const g = courts().get(x.c), q = g && spot(g); if (!g || !SEATS.reach({ d, t: x.t }, km(g), new Date())) continue;
    const k = MAP.km(p, q || p); if (!q || k > 15) continue;
    const was = m.get(g.id), s = d + x.t; if (!was || s < was.s) m.set(g.id, { g, k, s, d, x, n: 1, rough: p.rough > 1 || q.rough > 1 }); else if (s === was.s) was.n++;
  }
  const list = [...m.values()].sort((a, b) => a.k - b.k).slice(0, 3); if (!list.length) return "";
  return `<h3>${o?.t ? "같은 시간, 가까운 다른 코트" : "가까운 곳의 빈자리"}</h3><div class="near">${list.map(({ g, k, d, x, n, rough }) => `<button data-courtday="${esc(g.id)}" data-d="${d}" data-t="${esc(x.t)}"><b>${esc(g.name)}</b><span>여기서 ${rough ? "약 " : ""}${k < 1 ? Math.max(1, Math.round(k * 10)) * 100 + "m" : k.toFixed(1) + "km"} · ${g.indoor === true ? "실내" : g.indoor === false ? "실외" : "실내외 미확인"}</span><em>${esc(o?.t ? "" : dayWord(d).replace(/^(오늘|내일) /, "") + " ")}${esc(x.t)}${n > 1 ? ` · ${n}면` : ""}</em></button>`).join("")}</div>`;
}
function dayWx(c, o) {
  const p = spot(c), x = p && c.indoor !== true && sky() && SKY.day(wx, p, sel, dayFrom(sel)); if (!x) return "";
  return `<h3>${esc(dayWord(sel))} 이 코트 날씨</h3><div class="cwx ${x.lv}"><b>${x.score}<small>점</small></b><p>${esc(SKY.title(x, nearWord(sel)))}<br><span>${x.lo}° ~ ${x.hi}° · 비 ${x.r}% · 일몰 ${SKY.sunset(sel, p)}</span></p>${hourBars(sel, o?.t ? { a: +o.t.slice(0, 2), b: +(o.e || o.t).slice(0, 2) || 24 } : x, p)}</div>`;
}
// 자리를 바꿔 누를 때는 표를 그대로 두고 달라지는 곳만 다시 그린다
function drawSeat(c, t = seatsOf(c)) {
  const o = seat.k && t.cells.get(seat.k); $("#seatbox").innerHTML = seatBox(c, t); $("#nearby").innerHTML = nearBy(c, o); $("#daywx").innerHTML = dayWx(c, o); about(c);
  document.querySelectorAll("[data-seat]").forEach(b => b.setAttribute("aria-pressed", b.dataset.seat === seat.k));
}
// 코트 환경(facts.js). 회원의 답이 도착하면 reviews.js가 다시 부른다
const about = c => { const el = $("#about"); if (el) el.innerHTML = FACTS.html(c, { d: sel, p: spot(c), add: c.custom ? "" : globalThis.REVIEWS?.add?.() || "" }); };
const mapLinks = c => [["네이버 지도", naver(c)], ["카카오맵", "https://map.kakao.com/link/search/" + encodeURIComponent((c.kr && !c.name.startsWith(c.area) ? c.area + " " : "") + c.name)]].map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`).join(" · ");
function courtSheet(c, d = "", at = "") {
  const t = seatsOf(c), cells = [...t.cells.values()], free = cells.filter(o => o.free), pool = free.length ? free : cells, me = myTime(c), opt = { hit: me.hit, km: km(c) };
  const pickd = (at && t.cells.get(d + "|" + at)) || SEATS.best(d ? pool.filter(o => o.d === d) : pool, opt); seat = { c: c.id, k: pickd?.k || "", own: !!at && pickd?.t === at };
  // 고른 날에 자리가 없으면 날짜를 마음대로 옮기지 않는다. 날짜 없이 접수만 알려진 곳은 접수 중인 첫날부터
  goDay(pickd?.d || d || nextDays(14).find(x => courtItems(c.id, x).length) || today());
  // 날짜 없이 접수만 알려진 곳(서울시)은 예전처럼 시간대별로 보여 준다
  const wide = courtItems(c.id, sel).filter(i => !i.x.d), o = openings(false).filter(o => o.c.id === c.id), rough = spot(c)?.rough, L = cover(c, today()), n = free.reduce((a, o) => a + o.xs.length, 0), fees = [...new Set(free.flatMap(o => o.xs.map(i => i.x.p)).filter(Boolean))].sort((a, b) => a - b), mine = plays().filter(b => b.name === c.name), r = prefs.alerts[c.id];
  const page = c.parts?.some(p => p.url) ? `<div class="acts">${c.parts.map(p => go(p.url, esc(p.t) + " 예약", pickd ? "alt" : "")).join("")}</div>` : go(c.url, linkText(c) + " 열기", (pickd ? "alt " : "") + "wide");
  const state = L ? `<b>2주 안에 빈자리 ${n}개</b> · ${ago(L.at)} 확인${n && !pickd ? `<br>${esc(dayWord(sel))}에는 칠 수 있는 자리가 없어요. 다른 날을 눌러 보세요.` : ""}` : cells.length ? "빈 날짜까지만 알 수 있어요" : c.auto && readNow(c) && !wide.length ? "2주 안에 열린 접수가 없어요" : wide.length ? "" : "이 코트는 앱이 빈자리를 읽지 못해요";
  open(c.name, `<div class="top1">${thumb(c)}<p>${kmPill(c)} ${facts(c)}${mine.length ? `<br><span class="mine"><i class="ball"></i>여기서 ${mine.length}번 쳤어요. 마지막은 ${esc(dayWord(mine[0].d))}</span>` : ""}</p></div>${posted(c) ? "" : `<p class="sub">${real(c) ? "사진: " + credit(real(c)) : "예시 그림이에요. 실제 코트 사진이 아니에요."}</p>`}
  <div class="quick">${canAlert(c) ? `<button data-alert="${esc(c.id)}"${r ? ' class="on"' : ""}>${r ? "알림 " + esc(ruleText(r)) : "빈자리 나면 알림"}</button>` : ""}<a href="${esc(naver(c))}" target="_blank" rel="noopener">길찾기</a><button data-copy="${esc(c.id)}">공유할 글 복사</button></div>
  <div id="seatbox"></div>${state ? `<p class="state">${state}</p>` : ""}${cells.length ? grid(c, t) : ""}${wide.length ? `<h3>${dayText(sel)} 접수 중</h3><p class="sub">빈자리는 예약 페이지에서 확인해 주세요.</p>${axis}${bar(wide)}${slots(wide)}` : ""}${page}${globalThis.ODDS?.line(c.id) || ""}<section id="about"></section>
  <div class="cols"><div><div id="nearby"></div><div id="daywx"></div>${o.length ? `<h3>다음 오픈</h3>${o.slice(0, 3).map(openRow).join("")}` : ""}</div><div>
  <h3>정보</h3>${partRows(c)}<dl>${[["실내외", c.indoor === "both" ? "실내와 실외가 모두 있음" : c.indoor === true ? "실내" : c.indoor === false ? "실외" : "확인하지 못함. 가기 전에 물어보세요"], ["대관", rentLong[c.rent]], ["가격", partRows(c) ? "" : c.priceText || (fees.length ? `지금 빈자리는 한 번에 ${[...new Set([fees[0], fees.at(-1)])].map(n => n.toLocaleString("ko")).join("~")}원` : "") || (c.kr ? "확인하지 못함" : c.kind === "lesson" ? "전화로 확인" : "예약 페이지에서 확인")], ["코트", c.courts], ["메모", c.note]].filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}${c.phone ? `<dt>전화</dt><dd><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></dd>` : ""}<dt>지도</dt><dd>${mapLinks(c)}${rough === 3 ? `<br><span class="sub">정확한 위치를 아직 몰라서 거리를 시·군·구 중심으로 쟀어요. 앱 지도에는 핀이 없어요.</span>` : rough ? `<br><span class="sub">앱 지도의 핀은 ${rough === 2 ? "동네 중심" : "근처"}이라 실제 위치와 다를 수 있어요.</span>` : ""}</dd>${safeUrl(c.src) ? `<dt>출처</dt><dd><a href="${esc(c.src)}" target="_blank" rel="noopener">정보를 확인한 곳</a></dd>` : ""}</dl></div></div>
  ${spot(c) && rough !== 3 ? `<button class="go alt wide" data-choose="${esc(c.id)}">지도에서 위치 보기</button>` : ""}<button class="go alt wide" data-book="${esc(c.id)}">예약했어요, 적어 두기</button>${c.custom ? `<button class="txt" data-del="${esc(c.id)}">이 코트 삭제</button>` : globalThis.REVIEWS ? `<section id="rv" data-c="${esc(c.id)}"></section>` : ""}`, star(c));
  drawSeat(c, t);
  const box = $(".gridbox"), on = box?.querySelector("[aria-pressed=true]"); if (on) box.scrollLeft = Math.max(0, on.offsetLeft - box.clientWidth / 2);
  globalThis.REVIEWS?.show(c.id);
}
const byDist = () => { const d = k => Math.min(...REGIONS[k][1].split(",").map(kmArea)); return Object.keys(REGIONS).sort((a, b) => d(a) - d(b)); };
const areaPick = (ks, on) => `<p class="sub">${ks.length ? "고르지 않으면 그 지역 전체를 보여 드려요." : "가까운 곳부터 나와요. 먼 곳은 위에서 지역을 먼저 골라 주세요."}</p>${pick("areas", areaNear(ks, on), on)}`;
function filterSheet() {
  const ks = byDist().filter(k => f.regions.includes(k) || inRegion(k).length);
  open("필터", `<h3>지역</h3><p class="sub">여러 곳을 함께 고를 수 있어요.</p>${pick("regions", byDist().map(k => [k, REGIONS[k][0]]), ks)}<h3>구와 시</h3><div id="areabox">${areaPick(ks, f.areas)}</div><h3>정렬</h3>${pick("sort", [...SORTS, ["name", "이름 순"]], [f.sort])}<p class="sub">가격은 단위가 달라 대략만 비교하세요.</p><label class="ck"><input type="checkbox" id="f-priced"${f.priced ? " checked" : ""}> 가격이 확인된 곳만</label><label class="ck"><input type="checkbox" id="f-res"${f.residents ? " checked" : ""}> 특정 동 주민 전용 코트도 보기</label><button class="go wide" data-applyf>적용</button><button class="go alt wide" data-reset>모두 지우기</button>`);
}
function condSheet() {
  const c = prefs.cond;
  open("내 조건", `<p class="sub">고르지 않은 항목은 상관없음으로 봐요.</p><h3>요일</h3>${pick("days", [1, 2, 3, 4, 5, 6, 0].map(d => [String(d), WD[d]]), c.days.map(String))}<h3>시간대</h3>${pick("times", [["am", "아침 (~12시)"], ["pm", "낮 (12~18시)"], ["eve", "저녁 (18시~)"]], c.times)}<h3>지역</h3>${pick("careas", areaList().filter(([a]) => [...courts().values()].some(x => x.auto && x.area === a)), c.areas)}<p class="sub">빈자리를 자동으로 읽는 지역만 나와요.</p><label class="ck"><input type="checkbox" id="c-in"${c.indoor ? " checked" : ""}> 실내만</label><button class="go wide" data-savecond>저장하고 찾기</button>${c.on ? `<button class="go alt wide" data-delcond>조건 지우기</button>` : ""}`);
}
function bookSheet(id, log) {
  const c = courts().get(id), last = log && plays()[0];
  open(log ? "친 기록 더하기" : "예약 적어 두기", `<form id="bookform"${log ? " data-done" : ""}><label>코트<input id="b-name" required maxlength="60" value="${esc(c?.name || last?.name || "")}"></label><label>날짜<input id="b-d" type="date" required value="${log ? today() : sel}"${log ? ` max="${today()}"` : ""}></label><div class="two"><label>시작<input id="b-t" type="time" required value="19:00"></label><label>끝<input id="b-e" type="time" value="21:00"></label></div><label>메모<input id="b-m" maxlength="80" placeholder="코트 번호, 같이 치는 사람"></label><button class="go">저장</button></form>`);
}
const askCourt = () => `<div class="want"><h2>찾으시는 코트가 없나요?</h2><p>이름만 알려 주세요. 확인해서 다음 업데이트에 넣을게요.</p><button class="go chalk" data-want>코트 알려 주기</button></div>`;
const wantSheet = () => open("코트 알려 주기", `<form id="wantform"><label>코트 이름<input id="w-name" required maxlength="60" value="${esc($("#q").value.trim())}" placeholder="예: 안양 새물공원 테니스장"></label><label>지역<input id="w-area" maxlength="30" placeholder="예: 안양 만안구"></label><label>예약 주소<input id="w-url" type="url" maxlength="300" placeholder="알고 있으면 적어 주세요"></label><label>하고 싶은 말<input id="w-memo" maxlength="120" placeholder="예: 빈자리 알림도 받고 싶어요"></label><p class="sub">${DATA ? "보낸 내용은 누구나 볼 수 있어요. 이름이나 연락처는 적지 마세요." : "보낸 내용은 이 앱에 저장돼요."}</p><button class="go">보내기</button></form><button class="txt" data-add>내 목록에만 직접 추가하기</button>`);
const addSheet = () => open("코트 추가", `<form id="addform"><label>이름<input id="a-name" required maxlength="60"></label><label>지역<input id="a-area" required maxlength="20" placeholder="예: 안양"></label><label>예약 주소<input id="a-url" type="url" required placeholder="https://"></label><label>가격<input id="a-price" maxlength="80" placeholder="예: 시간당 30,000원"></label><label class="ck"><input id="a-in" type="checkbox"> 실내 코트</label><button class="go">추가</button></form>`);
let tt; function toast(s) { $("#toast").textContent = s; clearTimeout(tt); tt = setTimeout(() => $("#toast").textContent = "", 2600); }
async function copy(s) { try { await navigator.clipboard.writeText(s); toast("복사했어요. 카톡에 붙여 넣으세요."); } catch { open("복사할 글", `<textarea readonly rows="7" style="width:100%;font:inherit;color:inherit;background:var(--soft);border:0;border-radius:12px;padding:12px">${esc(s)}</textarea>`); } }
const reset = () => { Object.assign(f, clean, { regions: [], areas: [] }); $("#q").value = ""; };

// ── 예약하고 돌아왔을 때 ──
let went = null;
function askBar() {
  const el = $("#ask"); el.hidden = !went; if (!went) return;
  el.innerHTML = `<p><strong>${esc(courts().get(went.c)?.name || "")}</strong> ${dayWord(went.d)} ${esc(went.t)}</p><button class="go" data-ask="yes">예약했어요</button><button class="go alt" data-ask="full">자리 없었어요</button><button class="x" data-ask="no" aria-label="닫기">✕</button>`;
}
document.addEventListener("click", e => { const a = e.target.closest("a[data-bk]"); if (a) { went = JSON.parse(a.dataset.bk); if (sheet.open) sheet.close(); setTimeout(askBar, 800); } const n = e.target.closest("a[data-on]"); if (n) markOn(n.dataset.c, n.dataset.on); });
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (e.target === sheet) return sheet.close(); if (!b) return;
  const d = b.dataset, has = k => k in d;
  if (has("close")) sheet.close();
  else if (b.closest("[data-pick]")) { const g = b.closest("[data-pick]"), on = b.getAttribute("aria-pressed") === "true"; if (g.dataset.pick === "sort") g.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", !on || g.dataset.pick === "sort");
    if (g.dataset.pick === "regions") $("#areabox").innerHTML = areaPick(picked("regions"), picked("areas").filter(a => !(on && regionOf(a) === d.v))); }
  else if (has("pday")) { pday = d.pday; pauto = false; draw(); }
  else if (has("when")) whenSheet();
  else if (has("savewhen")) { const on = [...b.parentElement.querySelectorAll('[data-pick="when"] [aria-pressed=true]')].map(x => x.dataset.v); if (!on.length && !sheet.open) return toast("칠 수 있는 때를 하나 이상 눌러 주세요."); prefs.when = on; pauto = true; save(); if (sheet.open) sheet.close(); draw(); }
  else if (has("favs")) { location.hash = "find"; f.openOnly = false; draw(); $("#q").focus(); }
  else if (b.id === "sky") skySheet();
  else if (has("skyday")) { sheet.close(); soonView = false; sel = d.skyday; month = sel.slice(0, 7); limit = 30; draw(); }
  else if (has("alerts")) alertsSheet();
  else if (has("alert")) alertSheet(d.alert);
  else if (has("subs")) subsSheet(d.subs);
  else if (has("days")) { const on = d.days.split(","); document.querySelectorAll('[data-pick="adays"] button').forEach(x => x.setAttribute("aria-pressed", on.includes(x.dataset.v))); }
  else if (has("savealert")) {
    const id = d.savealert, c = courts().get(id), was = prefs.alerts[id] || {}, ds = picked("adays").map(Number), ts = picked("atimes");
    prefs.alerts = { ...prefs.alerts, [id]: { days: ds.length === 7 ? [] : ds, times: ts.length === 3 ? [] : ts } };
    const need = keysFor(c).map(k => topicOf(id, k)), old = [...new Set([...(was.on || []), ...(was.off || [])])];
    Object.assign(prefs.alerts[id], { on: old.filter(t => need.includes(t)), off: old.filter(t => !need.includes(t)) });
    remember({ quick: "mine" }); draw(); if (globalThis.ALERTS?.saved()) return; if (DATA) subsSheet(id); else { sheet.close(); toast("저장했어요. 1시간마다 확인해 대화방으로 알려 드려요."); }
  }
  else if (has("delalert")) { const { [d.delalert]: r, ...rest } = prefs.alerts, off = [...(r.on || []), ...(r.off || [])]; prefs.alerts = rest; save(); draw(); if (off.length) open("알림을 지웠어요", dropList(off) + `<button class="go wide" data-close>확인</button>`); else { sheet.close(); toast("알림을 지웠어요."); } }
  else if (has("played")) { const x = prefs.bookings.find(x => x.id === d.played); if (x) x.done = true; save(); draw(); const st = streak(plays().map(b => b.d)); toast(st.n > 1 ? `${st.n}주 연속이에요!` : "기록했어요."); const c = x && [...courts().values()].find(c => c.name === x.name); if (c && !c.custom) globalThis.REVIEWS?.ask?.(c.id); }
  else if (has("missed")) { const x = prefs.bookings.find(x => x.id === d.missed); if (x) x.done = false; save(); draw(); }
  else if (has("log")) bookSheet("", true);
  else if (has("plays")) playsSheet();
  else if (has("topic")) navigator.clipboard.writeText(d.topic).then(() => { markOn(d.c, d.topic); toast("이름을 복사했어요."); }, () => toast("복사하지 못했어요. 이름을 길게 눌러 복사해 주세요."));
  else if (has("star")) { prefs.fav = isFav(d.star) ? prefs.fav.filter(x => x !== d.star) : [...prefs.fav, d.star]; b.setAttribute("aria-pressed", isFav(d.star)); toast(isFav(d.star) ? "즐겨찾기에 넣었어요." : "즐겨찾기에서 뺐어요."); save(); }
  else if (has("soon")) { soonView = true; limit = 30; sel = today(); month = sel.slice(0, 7); draw(); }
  else if (has("day")) { soonView = false; f.week = ""; sel = d.day; month = sel.slice(0, 7); limit = 30; const from = calOpen; calOpen = false; draw(); const el = $(`[data-day="${sel}"]`); el?.focus({ preventScroll: true }); if (from && el) $("#days").scrollLeft = el.offsetLeft - $("#days").clientWidth / 2 + 26; }
  else if (has("month")) { month = d.month; draw(); }
  else if (b.id === "calbtn") { calOpen = !calOpen; draw(); }
  else if (b.id === "base") locSheet();
  else if (b.id === "gps") locate();
  else if (has("gps")) { sheet.close(); locate(); }
  else if (has("loc")) { const [lat, lon] = d.loc.split(",").map(Number); setLoc({ lat, lon, name: d.name }); }
  else if (has("pickmap")) { sheet.close(); if (map) { if (!wideScreen.matches) location.hash = "map-view"; setTimeout(() => pickMode(true), 60); } }
  else if (has("pickok")) { const p = middle(); pickMode(false); setLoc({ ...p, name: MAP.nameOf(p) }); }
  else if (has("pickno")) pickMode(false);
  else if (has("choose")) { sheet.close(); choose(d.choose); }
  else if (has("region")) {
    // 누를 때마다 더하고 빼고, "전체"는 모두 지운다
    const k = d.region, on = f.regions.includes(k) || inRegion(k).length;
    f.areas = k ? f.areas.filter(a => regionOf(a) !== k) : []; f.regions = !k ? [] : on ? f.regions.filter(x => x !== k) : [...f.regions, k];
    remember(); limit = 30; draw(); fitZone();
  }
  else if (has("set")) { const [k, v] = d.set.split(":"); f[k] = f[k] === v ? "" : v; remember(); limit = 30; draw(); }
  else if (has("inout")) { f.io = d.inout; if (b.closest("#warm")) f.kind = ""; remember(); limit = 30; draw(); }
  else if (has("sort")) { f.sort = d.sort; remember(); draw(); }
  else if (has("news")) newsSheet();
  else if (has("credits")) creditSheet();
  else if (has("omonth")) { omonth = d.omonth; oday = ""; draw(); }
  else if (has("oday")) { oday = oday === d.oday ? "" : d.oday; draw(); }
  else if (has("ofav")) { ofav = !ofav; oday = ""; draw(); }
  else if (has("zoom")) map?.setZoom(map.getZoom() + +d.zoom);
  else if (b.id === "clear") { $("#q").value = ""; draw(); $("#q").focus(); }
  else if (has("f")) { if (d.f === "mine" && !prefs.cond.on) return condSheet(); if (d.f === "openOnly" && tab() === "map-view") mapOpen = !mapOpen; else f[d.f] = !f[d.f]; limit = 30; draw(); }
  else if (has("filter")) filterSheet();
  else if (has("applyf")) { f.areas = picked("areas"); f.regions = picked("regions").filter(k => !inRegion(k).length); f.sort = picked("sort")[0] || "near"; f.priced = $("#f-priced").checked; f.residents = $("#f-res").checked; remember(); limit = 30; sheet.close(); draw(); fitZone(); }
  else if (has("reset")) { reset(); remember(); if (sheet.open) sheet.close(); draw(); }
  else if (has("cond")) condSheet();
  else if (has("savecond")) { prefs.cond = { on: true, days: picked("days").map(Number), times: picked("times"), areas: picked("careas"), indoor: $("#c-in").checked }; save(); sheet.close(); f.mine = true; soonView = true; calOpen = false; location.hash = "find"; draw(); toast("조건을 저장했어요."); }
  else if (has("delcond")) { prefs.cond = { ...blank.cond }; f.mine = false; save(); sheet.close(); draw(); }
  else if (has("ask")) {
    const w = went; went = null; askBar(); if (!w || d.ask === "no") return;
    if (d.ask === "full") { prefs.full = Object.fromEntries([...Object.entries(prefs.full || {}).filter(([, at]) => at > Date.now() - 864e5), [w.k, Date.now()]]); toast("하루 동안 목록에서 숨길게요."); }
    else if (w.t) { prefs.bookings = [...prefs.bookings, { id: Date.now().toString(36), name: courts().get(w.c)?.name || "", d: w.d, t: w.t, e: w.e, memo: "" }].slice(-1000); toast("내 예약에 기록했어요."); }
    else { sel = w.d; return bookSheet(w.c); }
    save(); draw();
  }
  else if (has("unhide")) { prefs.full = {}; save(); draw(); }
  else if (has("mode")) { mode = d.mode; draw(); }
  else if (has("more")) { limit += 30; draw(); }
  else if (has("court")) {
    const c = courts().get(d.court); if (!c) return;
    // 날짜를 골랐으면 그날에서, 아니면 2주 전체에서 칠 만한 자리를 먼저 보여 준다
    courtSheet(c, soonView ? "" : sel);
  }
  else if (has("slot")) { const xs = courtItems(d.slot, sel).filter(i => (!d.io || ioOf(i.c, i.x.n || "") === d.io) && (i.v ? i.v.label : "시간 확인") === d.k); if (xs.length) open(xs[0].c.name, `<p class="sub">${dayText(sel)} ${esc(d.k)}</p>` + xs.sort((a, b) => (a.x.n || "").localeCompare(b.x.n || "", "ko", { numeric: true })).map(i => `<div class="line"><div><h3>${esc(courtNo(i.x.n || "") ? courtNo(i.x.n) + " 코트" : i.x.n)}</h3><p>${esc([i.x.n, i.x.priceText].filter(Boolean).join(" · "))}</p></div>${go(i.x.u).replace("<a ", "<a" + bk(i.x, sel) + " ")}</div>`).join("")); }
  else if (has("copy")) { const c = courts().get(d.copy), one = seat?.c === c.id && seat.k?.split("|")[1], v = [...new Set(courtItems(c.id, sel).filter(i => i.v && (!one || i.x.t === one)).map(i => i.v.label))]; copy(`테니스 어때요?\n${dayText(sel)}${v.length ? " " + v.join(", ") : ""}\n${c.name}${c.priceText ? "\n" + c.priceText : ""}\n예약: ${c.url}`); }
  else if (has("share")) { const x = prefs.bookings.find(x => x.id === d.share); if (x) copy(`테니스 예약했어요!\n${dayText(x.d)} ${x.t}${x.e ? "~" + x.e : ""}\n${x.name}${x.memo ? "\n" + x.memo : ""}`); }
  else if (has("book")) bookSheet(d.book);
  else if (has("unbook")) { prefs.bookings = prefs.bookings.filter(x => x.id !== d.unbook); save(); draw(); if (sheet.open) playsSheet(); }
  else if (has("add")) addSheet();
  else if (has("want")) wantSheet();
  else if (has("setloc")) locSheet();
  else if (has("courtday")) { const c = courts().get(d.courtday); if (c) courtSheet(c, d.d, d.t); }
  else if (has("seat")) { const c = courts().get(seat?.c); if (c) { seat = { ...seat, k: d.seat, own: true }; goDay(d.seat.slice(0, 10)); drawSeat(c); const el = $("#seatbox"); if (el.getBoundingClientRect().top < sheet.getBoundingClientRect().top + 60) el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); } }
  else if (has("del")) { prefs.custom = prefs.custom.filter(c => c.id !== d.del); prefs.fav = prefs.fav.filter(x => x !== d.del); save(); sheet.close(); draw(); }
});
document.addEventListener("submit", e => {
  if (e.target.id === "wantform") {
    e.preventDefault(); const x = id => $("#" + id).value.trim(), b = e.target.querySelector(".go"); if (b.disabled) return; b.disabled = true;
    return sendRequest({ name: x("w-name"), area: x("w-area"), url: safeUrl(x("w-url")), memo: x("w-memo") }).then(() => { sheet.close(); toast("고마워요! 코트 요청을 보냈어요."); }, () => { b.disabled = false; toast("보내지 못했어요. 잠시 뒤 다시 눌러 주세요."); });
  }
  e.preventDefault(); const v = id => $("#" + id).value.trim(), id = Date.now().toString(36);
  if (e.target.id === "bookform") { if (v("b-e") && v("b-e") <= v("b-t")) return toast("끝나는 시각이 시작보다 늦어야 해요."); prefs.bookings = [...prefs.bookings, { id, name: v("b-name"), d: v("b-d"), t: v("b-t"), e: v("b-e"), memo: v("b-m"), ...("done" in e.target.dataset ? { done: true } : {}) }].slice(-1000); toast("done" in e.target.dataset ? "기록했어요." : "예약을 적어 두었어요."); }
  else if (e.target.id === "addform") { const url = v("a-url"); if (!safeUrl(url)) return toast("예약 주소는 https://로 시작해야 해요."); const p = v("a-price"), n = p.replace(/,/g, "").match(/\d{3,}/); prefs.custom = [{ id: "my-" + id, name: v("a-name"), area: v("a-area"), url, priceText: p, price: n ? +n[0] : null, indoor: $("#a-in").checked, note: "" }, ...prefs.custom]; prefs.fav = [...prefs.fav, "my-" + id]; toast("코트를 추가했어요."); }
  save(); sheet.close(); draw();
});
$("#q").addEventListener("input", () => { limit = 30; draw(); });
addEventListener("hashchange", () => { limit = 30; draw(); });
wideScreen.addEventListener("change", () => draw());
// 회원 기능(account.js)이 부르는 것: 다시 그리기, 회원 주소를 내 위치로 쓰기
addEventListener("baro:draw", () => draw());
addEventListener("baro:loc", e => setLoc(e.detail));
addEventListener("claude:export", e => { if (tab() === "find") e.detail.setRows("#view", [...courts().values()].filter(c => pass(c)).sort(order).map(c => ({ 이름: c.name, 지역: c.area, 구분: KN[c.kind], 거리: kmText(c), 실내외: c.indoor === "both" ? "실내·실외" : c.indoor === true ? "실내" : c.indoor === false ? "실외" : "미확인", 대관: rentLong[c.rent], 가격: c.priceText || "", 전화: c.phone || "", 예약: c.url }))); });
// 앱 이름은 index.html의 <title> 한 곳에서만 정한다
// alerts.js처럼 따로 나눈 파일이 쓰는 것
let reload = () => {};
globalThis.APP = { court: id => courtSheet(courts().get(id)), about: id => { if (seat?.c === id) about(courts().get(id)); }, courts, rules, ruleText, dayText, ago, esc, safeUrl, open, toast, draw, live: () => live, feed: () => feed || [], close: () => sheet.close(), reload: () => reload(), ntfy: () => rules().length ? open("ntfy로 받기", `<p class="sub">ntfy는 무료 알림 앱이에요. 코트마다 연결해 주세요.</p>` + rules().map(([id]) => `<div class="line"><div><h3>${esc(courts().get(id).name)}</h3></div><button class="go alt" data-subs="${esc(id)}">연결하기</button></div>`).join("")) : alertsSheet() };
$("h1.sr").textContent = $("#name").textContent = document.title;
draw();
MAP.start($("#map"), prefs.loc).then(m => {
  map = m; layer = L.layerGroup().addTo(m); me = L.marker([prefs.loc.lat, prefs.loc.lon], { icon: L.divIcon({ className: "me", iconSize: [20, 20] }), interactive: false, zIndexOffset: 3000 }).addTo(m);
  look([prefs.loc.lat, prefs.loc.lon], near()); pins();
  MAP.ready.catch(() => toast("지도 배경을 불러오지 못했어요. 핀과 목록은 쓸 수 있어요."));
  m.on("moveend", () => { if (picking) { $("#pickname").textContent = MAP.nameOf(middle()); return; } pins(); if (tab() === "map-view") $("#view").innerHTML = V["map-view"](); });
  m.on("click", () => { if (chosen && !picking) { chosen = null; draw(); } });
}).catch(() => toast("지도를 열지 못했어요. 목록으로 찾아 주세요."));
setInterval(() => { if (!sheet.open) draw(); }, 6e4);
document.fonts?.ready.then(() => size(openH));

// ── 찾으시는 코트가 없나요: 만든 사람에게 보내는 요청 ──
// 공개 주소에서는 ntfy의 요청 주제로 보내고 src/requests.mjs가 저장소 이슈로 옮긴다. Claude 화면에서는 db에 남긴다
const REQUESTS = "neoreun-court-requests";
async function sendRequest(o) {
  if (db) return db.doc("requests/" + Date.now().toString(36)).set({ ...o, at: new Date().toISOString() });
  const r = await fetch("https://ntfy.sh/", { method: "POST", body: JSON.stringify({ topic: REQUESTS, title: "코트 요청: " + o.name, message: [o.area, o.url, o.memo].filter(Boolean).join("\n") || "추가 정보 없음", tags: ["tennis"] }) });
  if (!r.ok) throw new Error("HTTP " + r.status);
}

// ── 데이터 연결: Claude 화면에서는 db, 직접 띄운 서버에서는 /api/live ──
(async () => {
  if (globalThis.claude?.use) {
    db = await claude.use("db"); if (!db) return;
    db.collection("live").onSnapshot(s => { live = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); draw(); }, () => {});
    db.doc("weather/main").onSnapshot(s => { wx = s.exists ? s.data() : null; draw(); }, () => {});
    db.doc("feed/main").onSnapshot(s => { feed = s.exists ? s.data().items || [] : []; draw(); }, () => {});
    try { const p = await db.doc("prefs/main").get(); if (p.exists) prefs = { ...blank, ...JSON.parse(JSON.stringify(p.data())) }; if (p.exists) recall(); loaded = !p.metadata?.fromCache; draw(); if (p.exists && map) look([prefs.loc.lat, prefs.loc.lon], near()); } catch {}
  } else {
    const load = async () => { try { const r = await fetch(DATA || "/api/live", { cache: "no-cache" }); if (r.ok) { const j = await r.json(); live = j.live; feed = j.feed; wx = j.weather || null; rated = j.stars?.m || {}; globalThis.ALERTS?.data(j); globalThis.ODDS?.data(j); draw(); } } catch {} };
    reload = load; load(); setInterval(load, 6e4);
  }
})();
}
