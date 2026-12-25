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
const blank = { fav: COURTS.filter(c => c.fav).map(c => c.id), custom: [], cond: { on: false, days: [], times: [], areas: [], indoor: false }, loc: { lat: 37.5663, lon: 126.9779, name: "서울시청 근처" }, bookings: [], alerts: {}, full: {}, view: {} };
let prefs = { ...blank }, db = null, loaded = false, live = {}, feed = [], wx = null;
// 공개 주소에서는 따로 저장된 자료를 읽고 휴대폰 알림을 쓴다
const DATA = document.querySelector('meta[name="baro:data"]')?.content;
try { prefs = { ...blank, ...JSON.parse(localStorage.getItem("baro-prefs") || "{}") }; } catch {}
async function save() {
  try { localStorage.setItem("baro-prefs", JSON.stringify(prefs)); } catch {}
  globalThis.ALERTS?.sync();
  if (db && loaded) try { await db.doc("prefs/main").set(JSON.parse(JSON.stringify(prefs))); } catch { toast("저장하지 못했어요. 잠시 뒤 다시 해 주세요."); }
}

// ── 화면 상태 ──
let sel = today(), month = sel.slice(0, 7), calOpen = false, mode = "list", limit = 30, chosen = null, center = null, map = null;
const clean = { kind: "", io: "", fav: false, mine: false, openOnly: false, am: false, pm: false, eve: false, areas: [], sort: "near", priced: false, residents: false };
const f = { ...clean };
// 지난번에 고른 조건을 다음에도 그대로 (실내외, 지역, 정렬, 바로 예약 탭)
const KEEP = ["io", "areas", "sort", "residents"];
const recall = () => { for (const k of KEEP) if (prefs.view?.[k] != null) f[k] = prefs.view[k]; };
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
const here = () => center || prefs.loc;
const km = c => { const p = spot(c); return p ? MAP.km(here(), p) : 999; };
const kmArea = a => AREAS[a] ? MAP.km(here(), { lat: AREAS[a][0], lon: AREAS[a][1] }) : 999;
const kmText = c => { const d = km(c), p = spot(c); return d === 999 ? "" : p.rough === 2 ? `약 ${Math.max(1, Math.round(d))}km` : d < 1 ? Math.round(d * 10) * 100 + "m" : d.toFixed(1) + "km"; };
function pass(c, extra = "", anyKind) {
  const q = $("#q").value.replace(/\s+/g, "").toLowerCase();
  if (q && !(c.name + c.area + (c.note || "") + extra).replace(/\s+/g, "").toLowerCase().includes(q)) return false;
  if (!anyKind && (f.kind ? c.kind !== f.kind : c.kind === "lesson" && !isFav(c.id) && !q)) return false;
  return !(f.fav && !isFav(c.id)) && ioHas(c, f.io) && !(f.areas.length && !f.areas.includes(c.area)) && !(f.priced && c.price == null);
}
const order = (a, b) => (f.sort === "price" ? (priceOf(a) ?? 1e9) - (priceOf(b) ?? 1e9) : 0) || (f.sort === "name" ? 0 : km(a) - km(b)) || a.name.localeCompare(b.name, "ko");

// 직접 가 보니 자리가 없던 시간은 그날 하루 숨긴다
const fullKey = (x, d) => [x.c, x.u || x.n, x.d || d, x.t || ""].join("|");
const hidden = (x, d) => (prefs.full?.[fullKey(x, d)] || 0) > Date.now() - 864e5;
// ── 날짜별 접수 중인 자리 ──
function dayItems(d) {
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
    if (d === t0 && (v?.h[1] ?? 24) <= now.getHours()) continue;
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
const rentText = c => ({ regular: "매주 정기대관", hourly: "시간제 연습 가능", lesson: "레슨만 안내", ask: "대관 여부 미확인" })[c.rent] || "";
const facts = (c, more = "") => [KN[c.kind], c.indoor === "both" ? "실내·실외" : c.indoor === true ? "실내" : c.indoor === false ? "실외" : "실내외 미확인", c.courts && !c.parts ? c.courts : "", c.area].filter(Boolean).map(esc).join(" · ") + more + (rentText(c) ? ` <span class="tag">${rentText(c)}</span>` : "");
const kmPill = c => kmText(c) ? `<span class="km">${esc(kmText(c))}</span>` : "";
// 코트 그림: 3D로 만든 예시이며 그 코트의 사진이 아니다. 바닥은 확인된 재질이나 실내외를 따르고, 한 코트는 늘 같은 그림을 쓴다
const SHOTS = { hard: ["blue", "green"], turf: ["turf"], clay: ["clay"], in: ["blue", "green"], out: ["blue", "green", "turf"] }, OUTDOOR = ["low", "air", "ball", "net", "top"];
const floorOf = c => { const t = (c.courts || "") + (c.note || "") + c.name; return c.indoor === true ? "in" : /클레이/.test(t) ? "clay" : /인조잔디/.test(t) ? "turf" : /하드/.test(t) ? "hard" : "out"; };
function shot(c, night) {
  let k = 7; for (const x of c.id) k = (k * 31 + x.charCodeAt(0)) % 9973;
  const fl = floorOf(c), skin = SHOTS[fl][k % SHOTS[fl].length], set = fl === "in" ? ["in1", "in2", "in3"] : OUTDOOR;
  return `img/${skin}-${night && fl !== "in" && /blue|green/.test(skin) ? "night" : set[(k >> 2) % set.length]}.webp`;
}
const thumb = (c, n = 0, night = false) => `<span class="thumb"><img src="${shot(c, night)}" alt="" width="640" height="500" loading="lazy" decoding="async">${n ? `<em>빈자리 ${n > 999 ? "999+" : n}</em>` : ""}</span>`;
const priceLine = c => partRows(c) ? "" : /\d|무료/.test(c.priceText || "") ? `<span class="price">${esc(c.priceText)}</span>` : "";
// 코트 한 줄: 왼쪽 그림, 오른쪽에 이름과 거리, 그 아래로 시간 버튼
const row = (c, { n = 0, more = "", data = "court", night = false, on = false, table = false } = {}, inner = "") => `<article class="court${on ? " on" : ""}${table ? " tb" : ""}" data-id="${esc(c.id)}"><button class="pic" data-${data}="${esc(c.id)}" tabindex="-1" aria-hidden="true">${thumb(c, n, night)}</button><div class="bd"><div class="ct"><button class="nm" data-${data}="${esc(c.id)}"><b>${esc(c.name)}</b><span>${facts(c, more)}</span>${priceLine(c)}</button><div class="side">${kmPill(c)}${star(c)}</div></div>${inner}</div></article>`;
const go = (u, t = "예약하기", k = "") => safeUrl(u) ? `<a class="go ${k}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : "";
const naver = c => "https://map.naver.com/p/search/" + encodeURIComponent(c.name);
const linkText = c => /map\.naver/.test(c.url) ? "네이버에서 확인" : "예약 페이지";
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
// ── 바로 예약: 날짜를 고르지 않아도 가까운 빈자리를 바로 ──
const rules = () => Object.entries(prefs.alerts || {}).filter(([id]) => courts().has(id));
const QUICK = { mine: "내 알림", soon: "이번 주", tonight: "오늘 저녁", tomorrow: "내일", weekend: "주말", after: "평일 저녁" };
const qk = () => QUICK[prefs.view?.quick] && (prefs.view.quick !== "mine" || rules().length) ? prefs.view.quick : "soon";
function quickItems(k) {
  const now = new Date(), days = nextDays(14), eve = h => h[0] >= 18, start = i => i.x.d + i.x.t, wk = d => [0, 6].includes(parseDay(d).getDay());
  const sat = days.find(wk), use = { mine: days, soon: days.slice(0, 7), tonight: [days[0]], tomorrow: [days[1]], weekend: days.filter(d => wk(d) && parseDay(d) - parseDay(sat) < 2 * 864e5), after: days.slice(0, 7).filter(d => !isOff(d)) }[k];
  const was = {}; for (const x of ["am", "pm", "eve", "mine", "fav"]) { was[x] = f[x]; f[x] = false; }
  const all = use.flatMap(d => dayItems(d)).filter(i => vacant(i) && i.v && !(i.x.d === days[0] && i.v.h[0] <= now.getHours()) && (!["tonight", "after"].includes(k) || eve(i.v.h)) && (k !== "mine" || (prefs.alerts[i.c.id] && ruleMatch(i.x, prefs.alerts[i.c.id]))));
  Object.assign(f, was);
  // 코트마다 카드 하나. 같은 시간은 묶어서 면 수로 센다
  const m = new Map(); for (const i of all) { const k2 = i.c.id, g = m.get(k2) || { c: i.c, n: 0, at: new Map() }, key = start(i); g.n++; g.at.has(key) ? g.at.get(key).n++ : g.at.set(key, { ...i, n: 1 }); m.set(k2, g); }
  return { total: all.length, rows: [...m.values()].map(g => ({ ...g, at: [...g.at.values()].sort((a, b) => start(a).localeCompare(start(b))) })).sort((a, b) => order(a.c, b.c)) };
}
const dayWord = d => `${d === today() ? "오늘 " : d === nextDays(2)[1] ? "내일 " : ""}${+d.slice(5, 7)}/${+d.slice(8)}(${WD[parseDay(d).getDay()]})`;
// ── 첫 화면 맨 위: 고른 날에 칠 수 있을까 ──
const wordOf = d => d === today() ? "오늘" : d === nextDays(2)[1] ? "내일" : dayWord(d);
function drawLawn() {
  // 오늘 남은 시간이 없으면 내일을 보여 준다
  const shut = sel === today() && new Date().getHours() >= 21, d = shut ? nextDays(2)[1] : sel, x = sky() && SKY.day(wx, here(), d, dayFrom(d)), st = streak(plays().map(b => b.d));
  $("#sky").disabled = !sky();
  $("#sky").innerHTML = x ? `<strong>${esc(SKY.title(x, wordOf(d)))}</strong><span>${icon(x.icon)}${x.lo === x.hi ? x.lo : x.lo + "° ~ " + x.hi}° · 비 ${x.r}% · 바람 ${x.w}m/s${x.lv === "bad" && x.why ? " · " + x.why : ""}</span>` : `<strong>${esc(wordOf(sel))}, 어디서 칠까요?</strong><span>${sky() ? "이날은 아직 예보가 없어요. 8일 앞까지 볼 수 있어요." : "코트를 고르면 예약 페이지로 바로 가요."}</span>`;
  $("#streak").innerHTML = st.n ? `<i class="ball"></i>${st.n}주 연속` : `<i class="ball"></i>내 기록`;
}
function skySheet() {
  const p = here(), days = nextDays(8), show = SKY.day(wx, p, sel, dayFrom(sel)) ? sel : days.find(d => SKY.day(wx, p, d, dayFrom(d))), x = show && SKY.day(wx, p, show, dayFrom(show));
  if (!x) return toast("날씨 예보를 아직 받지 못했어요.");
  open("칠 수 있을까", `<p class="sub">${esc(center ? "지도 가운데" : prefs.loc.name)} 기준, 실외 코트에서 치기 좋은 시간이에요.</p><h3>${esc(SKY.title(x, wordOf(show)))}</h3><div class="hours">${x.hs.map(o => `<div class="${o.lv}"><b>${o.h}시</b>${icon(o.icon)}<strong>${o.t}°</strong><span>비 ${o.r}%</span><span>${o.w}m/s</span></div>`).join("")}</div><h3>다른 날</h3><div class="found week">${days.map(d => { const y = SKY.day(wx, p, d, dayFrom(d)); return y ? `<button data-skyday="${d}" aria-pressed="${d === show}"><b>${esc(wordOf(d))}</b>${icon(y.icon)}<em class="${y.lv}">${y.lv === "bad" ? "실내 추천" : y.all ? "종일" : `${y.a}~${y.b}시`}</em><span>${y.lo}° ~ ${y.hi}°</span></button>` : ""; }).join("")}</div><p class="sub">비, 바람 초속 6m, 기온 4도와 30도를 기준으로 나눈 참고용이에요. 며칠 뒤 예보는 바뀔 수 있어요. ${ago(wx.at)} 예보, <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0).</p>`);
}
// 다음 예약과, 끝난 예약에 대한 물음
function drawNext() {
  const w = waiting()[0], n = booked()[0]; let h = w ? askPlayed(w) : "";
  if (n && !w) { const g = [...courts().values()].find(c => c.name === n.name), o = g && n.t ? wxOf(g, { n: "" }, n.d, { exact: true, h: [+n.t.slice(0, 2), n.e ? Math.ceil(+n.e.slice(0, 2) + n.e.slice(3) / 60) : +n.t.slice(0, 2) + 1] }) : null; h += `<a class="next" href="#my"><span>다음 테니스</span><b>${esc(dayWord(n.d))} ${esc(n.t)}</b><span>${esc(n.name)}${wxTag(o)}</span></a>`; }
  // 위치를 정하지 않은 새 사용자에게는 거리가 맞지 않으므로 먼저 묻는다
  if (!h && !center && prefs.loc.name === blank.loc.name && DATA) h = `<div class="played"><p><b>내 위치를 정해 주세요</b><br>코트까지 거리를 정확히 보여 드려요.</p><button class="go" data-setloc>정하기</button></div>`;
  $("#next").innerHTML = h;
}
const askPlayed = b => `<div class="played"><p><b>${esc(dayWord(b.d))} ${esc(b.t)}</b> ${esc(b.name)}<br>치셨나요?</p><button class="go" data-played="${esc(b.id)}">쳤어요</button><button class="go alt" data-missed="${esc(b.id)}">못 쳤어요</button></div>`;
let quickAll = false, soonView = true;
// 처음에는 가까운 날의 빈자리를 모아 보여 주고, 날짜나 조건을 고르면 그날의 코트 목록으로 바뀐다
const isSoon = () => soonView && !$("#q").value && !["private", "lesson"].includes(f.kind) && !chosen && Object.values(live).some(L => L.covers);
// 첫 날짜의 시간 몇 개를 바로 누를 수 있게 하고, 나머지는 코트 화면에서 날짜별로 본다
function quickCard(g) {
  const d = g.at[0].x.d, day = g.at.filter(i => i.x.d === d), show = day.slice(0, 3), left = g.at.length - show.length;
  return row(g.c, { n: g.n, night: show[0].v.h[0] >= 18 }, `<div class="when"><span>${esc(dayWord(d))}</span>${wxTag(wxOf(g.c, show[0].x, d, show[0].v))}</div><div class="times">${show.map(i => `<a href="${esc(safeUrl(i.x.u) || i.c.url)}" target="_blank" rel="noopener"${bk(i.x, d)} aria-label="${esc(g.c.name)} ${esc(dayWord(d))} ${esc(i.v.label)} 예약하기">${esc(i.x.t)}${i.n > 1 ? `<small>${i.n}면</small>` : ""}</a>`).join("")}${left ? `<button data-courtday="${esc(g.c.id)}" data-d="${d}" aria-label="${esc(g.c.name)} 빈 시간 ${left}개 더 보기">+${left}</button>` : ""}</div>`);
}
function drawQuick() {
  const box = $("#quick"); document.body.classList.toggle("soon", isSoon()); if (!isSoon()) { box.innerHTML = ""; return; }
  const k = qk(), { rows, total } = quickItems(k), n = quickAll ? 99 : 5, left = $("#quick .qt")?.scrollLeft || 0;
  const seen = Math.min(...Object.values(live).filter(L => L.ok && L.covers).map(L => +new Date(L.at))), only = [f.io && (f.io === "in" ? "실내" : "실외"), ...f.areas].filter(Boolean).join(", "), fresh = feed.filter(x => Date.now() - new Date(x.at) < 864e5).length;
  box.innerHTML = `<h2>${QUICK[k]} 빈 코트 <em>${rows.length}곳</em></h2><p class="sub live"><i></i>${rows.length ? `${total.toLocaleString("ko")}자리` : "부천, 강서, 구로 고척"}${seen < Infinity ? " · " + ago(seen) + " 확인" : ""}${fresh ? ` · 24시간 동안 새로 ${fresh > 59 ? "60개 넘게" : fresh + "개"}` : ""}</p><div class="qt" role="group" aria-label="언제">${Object.entries(QUICK).filter(([q]) => q !== "mine" || rules().length).map(([q, t]) => `<button data-quick="${q}" aria-pressed="${q === k}">${t}</button>`).join("")}</div>`
    + (rows.length ? rows.slice(0, n).map(quickCard).join("") + (rows.length > n ? `<button class="go alt wide" data-quickall>빈자리 있는 코트 ${rows.length - n}곳 더 보기</button>` : "")
      : k === "mine" ? `<p class="sub">내 알림에 맞는 빈자리가 아직 없어요. 새로 나면 여기에 먼저 보여 드려요.</p>` : `<p class="sub">${QUICK[k]}에는 확인된 ${only ? esc(only) + " " : ""}빈자리가 없어요.${only ? "" : " 다른 때를 눌러 보세요."}</p>`)
    + (only ? `<button class="txt" data-only>${esc(only)}만 보는 중 · 모두 보기</button>` : "");
  box.querySelector(".qt").scrollLeft = left;
}
// 오픈까지 며칠: 달력 날짜로 센다
const dday = at => { const n = Math.round((parseDay(ymd(at)) - parseDay(today())) / 864e5); return n ? "D-" + n : "오늘"; };
const openRow = o => `<article class="court open"><div class="when"><b class="dday">${dday(o.at)}</b><span>${dayText(o.at)} ${hm(o.at)}</span></div><h3>${esc(o.c.name)}</h3><p>${esc([o.label, o.what, kmText(o.c)].filter(Boolean).join(" · "))}</p><div class="acts">${go(o.url || o.c.url, "예약 페이지", "alt")}<a class="go" href="${esc(calLink(o.c.name + " 예약 오픈", new Date(o.at - 3e5), new Date(+o.at + 9e5), "예약: " + o.url, o.repeat))}" target="_blank" rel="noopener">오픈 알림</a></div></article>`;

// ── 화면 ──
const booked = () => prefs.bookings.filter(b => b.done == null && !ended(b)).sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t));
const bookRow = b => `<div class="line"><div><span class="time">${dayText(b.d)} ${esc(b.t)}${b.e ? "~" + esc(b.e) : ""}</span><h3>${esc(b.name)}</h3>${b.memo ? `<p>${esc(b.memo)}</p>` : ""}</div><button class="txt" data-share="${esc(b.id)}">공유</button><button class="txt" data-unbook="${esc(b.id)}">삭제</button></div>`;
const card = (c, items) => { const free = items ? items.filter(vacant) : []; return row(c, { n: free.length, more: items ? "" : statusOf(c), night: free[0]?.v?.h[0] >= 18, on: chosen === c.id }, partRows(c) + (items ? slots(items) : `<div class="acts">${c.parts?.some(p => p.url) ? c.parts.map(p => go(p.url, esc(p.t) + " 예약", "alt")).join("") : go(c.url, linkText(c), "alt")}</div>`)); };
const statusOf = c => { if (cover(c)) return ` · <b>${sel === today() ? "오늘" : "이날"} 빈자리 없음</b>`; if (c.auto) return ` · ${sel === today() ? "오늘" : "이날"} 접수 없음`; const o = openFor(c.open || [], sel); return o ? " · " + (o.open ? "예약 열린 시기" : `${o.at.getMonth() + 1}/${o.at.getDate()} ${hm(o.at)} 오픈`) : ""; };
// 고른 날짜와 조건에 맞는 코트: [접수 중인 묶음, 직접 확인할 코트]
function found() {
  const all = group(dayItems(sel)), gs = [...all.filter(g => vacant(g[0])), ...(f.openOnly ? [] : all.filter(g => !vacant(g[0])))], have = new Set(gs.map(g => g[0].c.id));
  const time = f.am || f.pm || f.eve;
  const rest = f.mine || f.openOnly ? [] : [...courts().values()].filter(c => !have.has(c.id) && pass(c) && !(time && c.auto)).sort(order);
  return { gs, rest };
}
function newsBox() {
  const t0 = today(), news = feed.filter(x => (x.d || x.to || t0) >= t0 && safeUrl(x.u) && courts().get(x.c) && (isFav(x.c) || km(courts().get(x.c)) <= 10) && pass(courts().get(x.c), x.n)).sort((a, b) => order(courts().get(a.c), courts().get(b.c))).slice(0, 6);
  return news.length ? `<h2>가까이 새로 열린 코트</h2><div class="news">${news.map(x => { const c = courts().get(x.c), v = x.d && !x.t ? null : hours(x); return `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc([kmText(c), ago(x.at)].filter(Boolean).join(" · "))}<b>${esc(c.name)} ${esc(courtNo(x.n || ""))}</b>${esc([x.free ? "빈자리" : "접수 시작", x.d ? dayText(x.d) : /평일|주중/.test(x.n) ? "평일" : /주말|휴일/.test(x.n) ? "주말" : "", v?.label].filter(Boolean).join(" "))}</a>`; }).join("")}</div>` : "";
}
function footer() {
  const bad = Object.values(live).filter(L => !L.ok).map(L => L.label), st = Object.values(live).filter(L => L.ok && L.at).map(L => +new Date(L.at));
  return `<p class="sub">${st.length ? "접수 상태 확인: " + ago(Math.max(...st)) + ". " : ""}${bad.length ? "이번에 읽지 못한 곳: " + esc(bad.join(", ")) + ". " : ""}거리는 직선거리이고, 약이 붙은 곳은 동네 중심으로 잰 값이에요. 코트 그림은 예시라서 실제 모습과 달라요. 지도 자료 © OpenStreetMap contributors, Overture Maps.</p>`;
}
const V = {
  find() {
    const all = found(); let h = "";
    if (isSoon()) return newsBox() + askCourt() + footer();
    if (chosen) { const c = courts().get(chosen), g = all.gs.find(g => g[0].c.id === chosen); if (c) h += card(c, g); else chosen = null; }
    const gs = mode === "table" ? all.gs : all.gs.filter(g => g[0].c.id !== chosen), rest = all.rest.filter(c => c.id !== chosen);
    // 찾은 것이 하나도 없으면 빈 목록 대신 코트를 알려 달라고 한다
    if ($("#q").value.trim() && !all.gs.length && !all.rest.length) return h + askCourt() + `<button class="go alt wide" data-reset>검색과 조건 지우기</button>`;
    const by = f.sort === "price" ? "가격 낮은 순" : f.sort === "name" ? "이름 순" : "가까운 순";
    if (f.kind !== "lesson" && f.kind !== "private" || gs.length) {
      const free = gs.filter(g => vacant(g[0])), maybe = gs.filter(g => !vacant(g[0])), n = [all.gs.filter(g => vacant(g[0])).length, all.gs.filter(g => !vacant(g[0])).length];
      const show = xs => (mode === "table" ? axis : "") + xs.slice(0, limit).map(g => mode === "table" ? row(g[0].c, { table: true }, bar(g)) : card(g[0].c, g)).join("");
      const seen = Object.values(live).filter(L => L.ok && L.covers).map(L => +new Date(L.at));
      h += `<div class="head"><h2>빈자리 있는 코트 <em>${n[0]}곳</em></h2><div class="seg"><button data-mode="list" aria-pressed="${mode === "list"}">목록</button><button data-mode="table" aria-pressed="${mode === "table"}">시간표</button></div></div><p class="sub">${dayText(sel)} · ${by}${seen.length ? " · " + ago(Math.min(...seen)) + " 확인" : ""}</p>`;
      if (free.length) h += show(free);
      else if (!Object.keys(live).length) h += `<div class="box"><p><strong>예약 정보를 불러오는 중이에요.</strong></p></div>`;
      else if (!n[0]) h += `<div class="box"><p><strong>이 조건에 빈자리가 확인된 코트가 없어요.</strong></p><p>빈자리는 지금 부천시, 강서구, 구로 고척 테니스장만 확인할 수 있어요.</p>${anyFilter() ? `<button class="go alt wide" data-reset>조건 모두 지우기</button>` : ""}</div>`;
      h += newsBox();
      if (maybe.length) h += `<div class="head"><h2>접수 중, 빈자리는 미확인 <em>${n[1]}곳</em></h2></div><p class="warn"><strong>이미 다 찼을 수 있어요.</strong> 이 코트들은 날짜별 빈자리가 예약 사이트에서만 보여요. 시간을 누르면 바로 열려요.</p>` + show(maybe);
    }
    const lost = f.io ? [...courts().values()].filter(c => { const k = f.io; f.io = ""; const y = c.indoor == null && pass(c); f.io = k; return y; }).length : 0;
    if (lost) h += `<p class="sub note">실내인지 실외인지 확인하지 못한 ${lost}곳은 빼고 보여 드려요.</p>`;
    if (rest.length) h += `<div class="head"><h2>${f.kind === "lesson" ? "레슨장" : f.kind === "private" ? "사설 코트" : "직접 확인할 코트"} <em>${rest.length}곳</em></h2></div><p class="sub">${f.kind === "lesson" ? "코트만 빌리기 어려운 곳이 많아요. 시간제 이용이 확인된 곳은 따로 표시했어요." : "이날 빈자리나 접수가 없거나, 앱이 자동으로 읽지 못하는 곳이에요. " + by}</p>` + [...rest].sort((a, b) => f.kind === "lesson" ? (b.rent === "hourly") - (a.rent === "hourly") : 0).slice(0, limit).map(c => card(c)).join("");
    if (gs.length > limit || rest.length > limit) h += `<button class="go alt wide" data-more>더 보기</button>`;
    const hid = Object.values(prefs.full || {}).filter(at => at > Date.now() - 864e5).length; if (hid) h += `<button class="txt" data-unhide>자리 없어서 숨긴 ${hid}건 다시 보기</button>`;
    return h + askCourt() + footer();
  },
  schedule() { const o = openings(), a = o[0]; return `<header class="lawn night"><h2>${a ? "다음 예약 오픈" : "오픈 일정"}</h2>${a ? `<p class="big">${esc(until(a.at))}</p><p>${dayText(a.at)} ${hm(a.at)}<br>${esc(a.c.name)}</p>` : ""}</header><h2>곧 열리는 예약</h2><p class="sub">알림을 누르면 오픈 5분 전 일정이 구글 캘린더에 준비돼요.</p>` + (o.map(openRow).join("") || `<div class="box"><p>조건에 맞는 오픈 일정이 없어요.</p></div>`); },
  my() {
    const b = booked(), w = waiting(), ps = plays();
    return recordHead(ps) + (globalThis.ACCOUNT?.card() || "") + w.slice(0, 3).map(askPlayed).join("") + `
    <h2>내 예약</h2>${b.map(bookRow).join("") || `<p class="sub">예약을 마친 뒤 적어 두면 첫 화면에 다음 일정과 그때 날씨가 보여요.</p>`}<button class="go alt wide" data-book>예약 적어 두기</button>
    ${ps.length ? `<h2>최근 기록</h2>${ps.slice(0, 3).map(playRow).join("")}${ps.length > 3 ? `<button class="txt" data-plays>기록 ${ps.length}개 모두 보기</button>` : ""}` : ""}${GEAR}
    ${alertBox()}
    <h2>즐겨찾기 ${prefs.fav.filter(i => courts().has(i)).length}곳</h2>${[...courts().values()].filter(c => isFav(c.id)).sort(order).map(c => row(c, { more: " · " + watch(c) })).join("") || `<p class="sub">코트 이름 옆 별을 누르면 여기에 모여요.</p>`}
    <h2>내 조건</h2><div class="box"><p><strong>${prefs.cond.on ? esc(condText()) : "아직 정하지 않았어요."}</strong></p><p>${prefs.cond.on ? (DATA ? "첫 화면의 내 조건을 누르면 맞는 코트만 보여요." : "접수가 새로 열리면 대화방으로 알려 드려요. 1시간마다 확인해요.") : "코트와 상관없이 지역, 요일, 시간대로 한 번에 찾을 때 써요."}</p><button class="go alt wide" data-cond>${prefs.cond.on ? "조건 바꾸기" : "조건 정하기"}</button></div>
    <h2>빨리 잡는 요령</h2><ul class="tips"><li>자주 가는 예약 사이트는 미리 가입하고 로그인해 두세요.</li><li>인기 시간은 오픈 일정의 알림으로, 나머지는 새로 열린 코트로 노리세요.</li><li>비나 추위가 걱정되면 실내를 켜고 가격순으로 비교하세요.</li><li>예약 버튼은 직접 눌러야 해요. 광명도시공사처럼 매크로 예약을 금지하는 곳이 있어 자동 예약은 넣지 않았어요.</li></ul>`;
  }
};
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
const anyFilter = () => f.kind || f.io || f.fav || f.mine || f.openOnly || f.am || f.pm || f.eve || f.areas.length || f.priced || $("#q").value;
const tab = () => V[location.hash.slice(1)] ? location.hash.slice(1) : "find";

const SIGN = { sun: "맑음", part: "구름 조금", cloud: "흐림", rain: "비", snow: "눈", wind: "강풍" };
const sign = d => sky() && SKY.day(wx, here(), d);
function drawDays() {
  const ds = nextDays(28), d0 = parseDay(sel);
  $("#calbtn").textContent = calOpen ? "달력 접기" : `${d0.getMonth() + 1}월`; $("#calbtn").setAttribute("aria-expanded", calOpen);
  $("#days").hidden = calOpen; $("#cal").hidden = !calOpen;
  const count = d => new Set(dayItems(d).filter(vacant).map(i => i.c.id)).size;
  (calOpen ? $("#days") : $("#cal")).innerHTML = "";
  if (!calOpen) {
    const left = $("#days").scrollLeft;
    $("#days").innerHTML = `<button data-soon class="all" aria-pressed="${isSoon()}">가까운<b>날</b></button>` + (ds.includes(sel) ? ds : [sel, ...ds]).map(d => { const n = count(d), p = parseDay(d), w = sign(d); return `<button data-day="${d}" class="${isOff(d) ? "off" : ""}" aria-pressed="${d === sel && !isSoon()}" aria-label="${dayText(d)}${w ? ", " + SIGN[w.sign] + ", 최고 " + w.hi + "도" : ""}, 빈자리 있는 코트 ${n}곳">${d === today() ? "오늘" : WD[p.getDay()]}<b>${p.getDate()}</b>${sky() ? (w ? `<span class="sg ${w.sign}">${icon(w.sign)}</span>` : `<span class="sg"></span>`) : ""}<small>${n ? n + "곳" : "·"}</small></button>`; }).join("");
    $("#days").scrollLeft = left;
  } else {
    const [y, m] = month.split("-").map(Number), t0 = today(), mk = k => ymd(new Date(y, m - 1 + k, 1)).slice(0, 7), max = ymd(new Date(new Date().getFullYear(), new Date().getMonth() + 2, 1)).slice(0, 7);
    let c = "<i></i>".repeat(new Date(y, m - 1, 1).getDay());
    for (let k = 1; k <= new Date(y, m, 0).getDate(); k++) { const d = `${y}-${two(m)}-${two(k)}`, past = d < t0, n = past ? 0 : count(d); c += `<button data-day="${d}"${past ? " disabled" : ""} class="${isOff(d) ? "off" : ""}" aria-pressed="${d === sel}" aria-label="${dayText(d)}, 빈자리 있는 코트 ${n}곳"><b>${k}</b>${!past && sign(d) ? `<span class="sg ${sign(d).sign}">${icon(sign(d).sign)}</span>` : ""}<small>${n ? n + "곳" : "&nbsp;"}</small></button>`; }
    $("#cal").innerHTML = `<div class="calhead"><button data-month="${mk(-1)}" aria-label="이전 달"${month <= t0.slice(0, 7) ? " disabled" : ""}>‹</button>${y}년 ${m}월<button data-month="${mk(1)}" aria-label="다음 달"${month >= max ? " disabled" : ""}>›</button></div><div class="cal">${[...WD].map(w => `<span>${w}</span>`).join("")}${c}</div>`;
  }
}
function draw() {
  courtCache = null;
  if (sel < today()) { sel = today(); month = sel.slice(0, 7); }
  const now = tab(), top = $("#body").scrollTop;
  document.body.classList.toggle("page", now !== "find");
  document.querySelectorAll("#tabs a").forEach(a => a.hash === "#" + now ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (now === "find") {
    drawLawn(); drawNext();
    $("#base").textContent = center ? "지도 가운데 기준" : prefs.loc.name;
    const n = k => [...courts().values()].filter(c => k ? c.kind === k : c.kind !== "lesson").length;
    $("#kinds").innerHTML = [["", "전체"], ["public", "공공"], ["private", "사설"], ["lesson", "레슨장"]].map(([k, t]) => `<button data-kind="${k}" aria-pressed="${f.kind === k}" class="k-${k}">${k ? `<i class="dot"></i>` : ""}${t} ${n(k)}</button>`).join("");
    const nf = f.areas.length + f.priced + f.residents + (f.sort !== "near"), chip = (k, t) => `<button data-f="${k}" aria-pressed="${f[k]}">${t}</button>`, left = $("#chips").scrollLeft;
    $("#chips").innerHTML = `<button data-filter aria-pressed="${!!nf}">필터${nf ? " " + nf : ""}</button>` + chip("openOnly", "빈자리만") + chip("am", "아침") + chip("pm", "낮") + chip("eve", "저녁") + chip("fav", "즐겨찾기") + chip("mine", "내 조건");
    $("#chips").scrollLeft = left;
    const base = f.io; f.io = ""; const pool = [...courts().values()].filter(c => pass(c)); f.io = base;
    $("#io").innerHTML = [["", "모두", ""], ["in", "실내", pool.filter(c => ioHas(c, "in")).length], ["out", "실외", pool.filter(c => ioHas(c, "out")).length]].map(([k, t, n]) => `<button data-iof="${k}" aria-pressed="${f.io === k}">${t}${n === "" ? "" : ` <small>${n}</small>`}</button>`).join("");
    drawDays(); drawQuick();
  }
  $("#view").innerHTML = V[now](); $("#body").scrollTop = top; if (now === "find") size(openH);
  if (now === "find") { map?.invalidateSize(); pins(); }
  globalThis.ALERTS?.drawn();
}

// ── 지도 위 핀 ──
let layer = null, me = null, picking = false;
function pins() {
  if (!map || picking) return;
  const { gs, rest } = found(), z = map.getZoom(), box = map.getBounds().pad(.3), open = new Map(gs.filter(g => vacant(g[0])).map(g => [g[0].c.id, g.length])), all = [...gs.map(g => g[0].c), ...rest];
  if (chosen && !all.some(c => c.id === chosen) && courts().get(chosen)) all.push(courts().get(chosen));
  layer.clearLayers(); const heaps = [];
  for (const c of all) {
    const s = spot(c); if (!s || !box.contains([s.lat, s.lon])) continue;
    const p = map.project([s.lat, s.lon], z), solo = c.id === chosen;
    const h = !solo && heaps.find(h => !h.solo && Math.abs(h.p.x - p.x) < (z > 11 ? 92 : 48) && Math.abs(h.p.y - p.y) < 36);
    h ? h.cs.push(c) : heaps.push({ p, s, cs: [c], solo });
  }
  for (const h of heaps) {
    const c = h.cs[0], many = h.cs.length > 1, n = h.cs.reduce((a, c) => a + (open.has(c.id) ? 1 : 0), 0), short = c.name.replace(/\s*(테니스장|테니스코트|테니스 ?아카데미|실내테니스장?|\(.*\))\s*/g, " ").trim() || c.name;
    const html = many ? `<b>${n ? "<i></i>" : ""}${h.cs.length}</b>` : `<b>${n ? "<i></i>" : ""}${esc(h.solo || z > 11 ? (short.length > 7 && !h.solo ? short.slice(0, 6) + "…" : short) : KN[c.kind])}</b>`;
    L.marker([h.s.lat, h.s.lon], { icon: L.divIcon({ html, className: `pin k-${c.kind} ${many ? "many" : n ? "" : "off"} ${h.solo ? "sel" : ""}`, iconSize: [0, 0] }), title: many ? `${h.cs.length}곳 모임, 빈자리 있는 코트 ${n}곳` : `${c.name}, ${KN[c.kind]}${n ? ", 빈자리 있음" : ""}`, zIndexOffset: h.solo ? 2000 : n ? 500 : 0 })
      .on("click", () => many ? spread(h) : choose(c.id)).addTo(layer);
  }
  if (me) me.setLatLng([prefs.loc.lat, prefs.loc.lon]);
}
// 겹친 핀: 확대로 풀리면 확대하고, 같은 자리면 목록을 연다
function spread(h) {
  const b = L.latLngBounds(h.cs.map(c => { const s = spot(c); return [s.lat, s.lon]; }));
  if (map.getZoom() < 16 && b.getNorthEast().distanceTo(b.getSouthWest()) > 60) return look(b.getCenter(), Math.min(16, map.getZoom() + 2));
  open(`이 자리 ${h.cs.length}곳`, h.cs.sort(order).map(c => row(c, { data: "choose" })).join(""));
}
const near = () => wideScreen.matches ? 13 : 12;
const covered = () => wideScreen.matches ? 0 : $("#panel").offsetHeight;
// 목록에 가리지 않는 부분의 가운데로 지도를 옮긴다
function look(at, z = map.getZoom()) { const top = wideScreen.matches ? 0 : 110, p = map.project(at, z).add([0, (covered() - top) / 2]); quiet = Date.now() + 900; map.setView(map.unproject(p, z), z); }
const middle = () => { const s = map.getSize(), p = map.containerPointToLatLng([s.x / 2, picking || wideScreen.matches ? s.y / 2 : (s.y - covered() + 110) / 2]); return { lat: p.lat, lon: p.lng }; };
let quiet = 0;
function choose(id) {
  const c = courts().get(id), s = c && spot(c); if (!c) return;
  chosen = id; if (openH < .4) size(.55); draw(); $("#body").scrollTop = 0;
  document.querySelector(".court.on")?.scrollIntoView({ block: "center" }); if (s && map) look([s.lat, s.lon], Math.max(14, map.getZoom()));
}

// ── 목록 높이: 끌거나 눌러서 바꾼다 ──
let openH = .9;
const room = () => innerHeight - 64;
function size(h) {
  openH = h; document.body.classList.toggle("full", h > .8); if (h <= .8) document.body.classList.remove("down"); $("#flip").innerHTML = h > .8 ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg>지도 보기` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>목록 보기`;
  document.documentElement.style.setProperty("--open", Math.round(Math.min(room() - (h > .8 && !document.body.classList.contains("seek") ? 0 : $("#top").offsetHeight + 12), Math.max($("#lawn").offsetHeight || 96, room() * (h > .8 ? 1 : h)))) + "px"); }
{ const g = $("#grip"); let y0 = 0, h0 = 0, moved = false;
  g.addEventListener("pointerdown", e => { y0 = e.clientY; h0 = $("#panel").offsetHeight; moved = false; g.setPointerCapture(e.pointerId); $("#panel").classList.add("drag"); });
  g.addEventListener("pointermove", e => { if (!g.hasPointerCapture(e.pointerId)) return; if (Math.abs(e.clientY - y0) > 4) moved = true; if (moved) size((h0 + y0 - e.clientY) / room()); });
  const end = () => { $("#panel").classList.remove("drag"); if (moved) size([.16, .55, .9].reduce((a, b) => Math.abs(b - openH) < Math.abs(a - openH) ? b : a)); };
  g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
  g.addEventListener("click", () => { if (moved) { moved = false; return; } size(openH < .4 ? .55 : openH < .8 ? .9 : .16); });
}
addEventListener("resize", () => size(openH));
// 목록을 내리면 날씨 머리를 접어 코트를 더 많이 보여 준다
$("#body").addEventListener("scroll", () => { const b = $("#body"), on = document.body.classList.contains("down"); if (!on && b.scrollTop > 140 && b.scrollHeight - b.clientHeight > 500) document.body.classList.add("down"); else if (on && b.scrollTop < 10) document.body.classList.remove("down"); }, { passive: true });

// ── 내 위치 ──
const policy = document.permissionsPolicy || document.featurePolicy;
const gpsOk = () => !!navigator.geolocation && isSecureContext && (policy ? policy.allowsFeature("geolocation") : self === top);
function setLoc(p) { prefs.loc = { lat: +p.lat.toFixed(4), lon: +p.lon.toFixed(4), name: p.name }; center = null; $("#here").hidden = true; chosen = null; save(); if (sheet.open) sheet.close(); draw(); $("#body").scrollTop = 0; if (map) look([prefs.loc.lat, prefs.loc.lon], near()); toast(prefs.loc.name + " 기준으로 가까운 순이에요."); }
function locate() {
  if (!gpsOk()) return locSheet();
  toast("현재 위치를 찾고 있어요.");
  navigator.geolocation.getCurrentPosition(async p => { const at = { lat: p.coords.latitude, lon: p.coords.longitude }; await MAP.ready?.catch(() => {}); setLoc({ ...at, name: MAP.nameOf(at) }); }, () => { toast(""); locSheet("현재 위치를 받지 못했어요. 역이나 동네로 정해 주세요."); }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 6e4 });
}
function locSheet(why) {
  open("내 위치", `<p class="sub">${why || (gpsOk() ? "" : "이 화면에서는 휴대폰의 위치 기능을 쓸 수 없어요. ") + "역이나 동네를 한 번 정해 두면 계속 기억해요."}</p><input id="locq" type="search" placeholder="역, 동네, 구 이름 (예: 독산역)" aria-label="역이나 동네 검색" autocomplete="off"><div class="found" id="locr"></div>${gpsOk() ? `<button class="go wide" data-gps>현재 위치 쓰기</button>` : ""}<button class="go alt wide" data-pickmap>지도에서 직접 고르기</button>`);
  $("#locq").addEventListener("input", e => { const r = MAP.find(e.target.value); $("#locr").innerHTML = r.map(p => `<button data-loc="${p.lat},${p.lon}" data-name="${esc(p.n)}"><b>${esc(p.n)}</b><span>${esc(p.sub)}</span></button>`).join("") || (e.target.value.trim() ? `<p class="sub">찾지 못했어요. 역 이름이나 동 이름으로 찾아 보세요.</p>` : ""); });
}
function pickMode(on) { picking = on; document.body.classList.toggle("picking", on); $("#aim").hidden = $("#pickbar").hidden = !on; if (on) { quiet = Date.now() + 900; map.setView([here().lat, here().lon], Math.max(14, map.getZoom())); $("#pickname").textContent = "지도를 움직여 위치를 맞춰 주세요"; } else pins(); }

// ── 아래에서 올라오는 창 ──
const sheet = $("#sheet");
function open(title, html) { $("#sheetin").innerHTML = `<div class="sh"><h2>${esc(title)}</h2><button class="x" data-close aria-label="닫기">✕</button></div>${html}`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const pick = (name, opts, on) => `<div class="pick" data-pick="${name}">${opts.map(([v, t]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${on.includes(v)}">${esc(t)}</button>`).join("")}</div>`;
const picked = n => [...document.querySelectorAll(`[data-pick="${n}"] [aria-pressed=true]`)].map(b => b.dataset.v);
const areaList = () => [...new Set([...courts().values()].map(c => c.area).filter(Boolean))].sort((a, b) => kmArea(a) - kmArea(b) || a.localeCompare(b, "ko")).map(a => [a, a]);
const rentLong = { once: "하루 단위로 예약 가능", regular: "매주 같은 시간을 빌리는 정기대관. 1회 대관은 문의", hourly: "시간제 연습 이용 가능 확인", lesson: "홈페이지에 레슨만 안내됨", ask: "공개된 대관 안내를 찾지 못함. 가기 전에 전화로 확인" };
// 빈자리까지 읽는 코트는 두 주치 날짜를 눌러 가며 볼 수 있다
const dayPills = c => cover(c, today()) ? `<div class="pills" role="group" aria-label="날짜">${nextDays(14).map(d => { const n = dayItems(d).filter(i => i.c.id === c.id && vacant(i)).length; return `<button data-courtday="${esc(c.id)}" data-d="${d}" aria-pressed="${d === sel}"${n ? "" : ' class="none"'}>${esc(dayWord(d).replace(/^(오늘|내일) /, ""))}<small>${n ? n + "자리" : "없음"}</small></button>`; }).join("")}</div>` : "";
function courtSheet(c) {
  const items = dayItems(sel).filter(i => i.c.id === c.id), o = openings(false).filter(o => o.c.id === c.id), rough = spot(c)?.rough;
  open(c.name, `<div class="top1">${thumb(c)}<p>${kmPill(c)} ${facts(c)}</p></div>${dayPills(c)}${items.length ? `<h3>${dayText(sel)} ${vacant(items[0]) ? "빈자리" : "접수 중"}</h3>${vacant(items[0]) ? "" : `<p class="sub">빈자리는 예약 페이지에서 확인해 주세요.</p>`}${axis}${bar(items)}${slots(items)}` : cover(c) ? `<p class="sub">${dayText(sel)}에는 빈자리가 없어요.</p>` : ""}${c.parts?.some(p => p.url) ? `<div class="acts">${c.parts.map(p => go(p.url, esc(p.t) + " 예약")).join("")}</div>` : go(c.url, linkText(c) + " 열기", "wide")}${partRows(c)}<h3>정보</h3><dl>${[["실내외", c.indoor === "both" ? "실내와 실외가 모두 있음" : c.indoor === true ? "실내" : c.indoor === false ? "실외" : "확인하지 못함. 가기 전에 물어보세요"], ["대관", rentLong[c.rent]], ["가격", partRows(c) ? "" : c.priceText || (c.kind === "lesson" ? "전화로 확인" : "예약 페이지에서 확인")], ["코트", c.courts], ["메모", c.note], ["날씨", c.indoor === true || !sky() ? "" : (y => y ? `${SKY.title(y, wordOf(sel))} (${y.lo}° ~ ${y.hi}°, 비 ${y.r}%)` : "")(SKY.day(wx, spot(c) || here(), sel, dayFrom(sel)))]].filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}${c.phone ? `<dt>전화</dt><dd><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></dd>` : ""}<dt>길찾기</dt><dd><a href="${esc(naver(c))}" target="_blank" rel="noopener">네이버 지도에서 보기</a>${rough ? `<br><span class="sub">앱 지도의 핀은 ${rough === 2 ? "동네 중심" : "근처"}이라 실제 위치와 다를 수 있어요.</span>` : ""}</dd>${safeUrl(c.src) ? `<dt>출처</dt><dd><a href="${esc(c.src)}" target="_blank" rel="noopener">정보를 확인한 곳</a></dd>` : ""}</dl>${o.length ? `<h3>다음 오픈</h3>${o.slice(0, 3).map(openRow).join("")}` : ""}${spot(c) ? `<button class="go alt wide" data-choose="${esc(c.id)}">지도에서 위치 보기</button>` : ""}<button class="go alt wide" data-copy="${esc(c.id)}">파트너에게 보낼 글 복사</button><button class="go alt wide" data-book="${esc(c.id)}">예약했어요, 적어 두기</button>${c.custom ? `<button class="txt" data-del="${esc(c.id)}">이 코트 삭제</button>` : ""}`);
}
function filterSheet() {
  open("필터", `<h3>지역 <span class="sub">가까운 순</span></h3>${pick("areas", areaList(), f.areas)}<h3>정렬</h3>${pick("sort", [["near", "가까운 순"], ["price", "가격 낮은 순"], ["name", "이름 순"]], [f.sort])}<p class="sub">가격은 단위가 달라 대략만 비교하세요.</p><label class="ck"><input type="checkbox" id="f-priced"${f.priced ? " checked" : ""}> 가격이 확인된 곳만</label><label class="ck"><input type="checkbox" id="f-res"${f.residents ? " checked" : ""}> 특정 동 주민 전용 코트도 보기</label><button class="go wide" data-applyf>적용</button><button class="go alt wide" data-reset>모두 지우기</button>`);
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
const reset = () => { Object.assign(f, clean, { areas: [] }); $("#q").value = ""; };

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
  else if (b.closest("[data-pick]")) { const g = b.closest("[data-pick]"), on = b.getAttribute("aria-pressed") === "true"; if (g.dataset.pick === "sort") g.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", "false")); b.setAttribute("aria-pressed", !on || g.dataset.pick === "sort"); }
  else if (b.id === "sky") skySheet();
  else if (has("skyday")) { sheet.close(); sel = d.skyday; month = sel.slice(0, 7); limit = 30; draw(); }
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
  else if (has("played")) { const x = prefs.bookings.find(x => x.id === d.played); if (x) x.done = true; save(); draw(); const st = streak(plays().map(b => b.d)); toast(st.n > 1 ? `${st.n}주 연속이에요!` : "기록했어요."); }
  else if (has("missed")) { const x = prefs.bookings.find(x => x.id === d.missed); if (x) x.done = false; save(); draw(); }
  else if (has("log")) bookSheet("", true);
  else if (has("plays")) playsSheet();
  else if (has("topic")) navigator.clipboard.writeText(d.topic).then(() => { markOn(d.c, d.topic); toast("이름을 복사했어요."); }, () => toast("복사하지 못했어요. 이름을 길게 눌러 복사해 주세요."));
  else if (has("star")) { prefs.fav = isFav(d.star) ? prefs.fav.filter(x => x !== d.star) : [...prefs.fav, d.star]; b.setAttribute("aria-pressed", isFav(d.star)); toast(isFav(d.star) ? "즐겨찾기에 넣었어요." : "즐겨찾기에서 뺐어요."); save(); }
  else if (has("soon")) { soonView = true; quickAll = false; f.kind = ""; chosen = null; sel = today(); month = sel.slice(0, 7); $("#q").value = ""; remember(); draw(); $("#body").scrollTop = 0; }
  else if (has("day")) { soonView = false; sel = d.day; month = sel.slice(0, 7); limit = 30; const from = calOpen; calOpen = false; draw(); const el = $(`[data-day="${sel}"]`); el?.focus({ preventScroll: true }); if (from && el) $("#days").scrollLeft = el.offsetLeft - $("#days").clientWidth / 2 + 26; }
  else if (has("month")) { month = d.month; draw(); }
  else if (has("seek")) { const y = document.body.classList.toggle("seek"); if (!y) { $("#q").value = ""; draw(); } size(openH); if (y) $("#q").focus(); }
  else if (has("mapview")) { chosen = null; document.body.classList.remove("seek"); size(.16); }
  else if (b.id === "calbtn") { calOpen = !calOpen; draw(); }
  else if (b.id === "base") locSheet();
  else if (b.id === "gps") locate();
  else if (b.id === "here") { center = middle(); b.hidden = true; chosen = null; draw(); $("#body").scrollTop = 0; }
  else if (has("gps")) { sheet.close(); locate(); }
  else if (has("loc")) { const [lat, lon] = d.loc.split(",").map(Number); setLoc({ lat, lon, name: d.name }); }
  else if (has("pickmap")) { sheet.close(); if (map) pickMode(true); }
  else if (has("pickok")) { const p = middle(); pickMode(false); setLoc({ ...p, name: MAP.nameOf(p) }); }
  else if (has("pickno")) pickMode(false);
  else if (has("choose")) { sheet.close(); if (tab() !== "find") location.hash = "find"; choose(d.choose); }
  else if (has("kind")) { f.kind = d.kind; chosen = null; limit = 30; draw(); $("#body").scrollTop = 0; }
  else if (has("f")) { if (d.f === "mine" && !prefs.cond.on) return condSheet(); f[d.f] = !f[d.f]; limit = 30; draw(); }
  else if (has("filter")) filterSheet();
  else if (has("applyf")) { f.areas = picked("areas"); f.sort = picked("sort")[0] || "near"; f.priced = $("#f-priced").checked; f.residents = $("#f-res").checked; remember(); limit = 30; sheet.close(); draw(); }
  else if (has("reset")) { reset(); remember(); if (sheet.open) sheet.close(); draw(); }
  else if (has("cond")) condSheet();
  else if (has("savecond")) { prefs.cond = { on: true, days: picked("days").map(Number), times: picked("times"), areas: picked("careas"), indoor: $("#c-in").checked }; save(); sheet.close(); f.mine = true; const hit = nextDays(31).find(x => { const n = dayItems(x).length; return n; }); if (hit) { sel = hit; month = sel.slice(0, 7); } calOpen = false; location.hash = "find"; draw(); { const el = $(`[data-day="${sel}"]`); if (el) $("#days").scrollLeft = el.offsetLeft - $("#days").clientWidth / 2 + 26; } toast(hit ? "조건을 저장했어요." : "저장했어요. 지금은 맞는 접수가 없어요."); }
  else if (has("delcond")) { prefs.cond = { ...blank.cond }; f.mine = false; save(); sheet.close(); draw(); }
  else if (has("quick")) { quickAll = false; remember({ quick: d.quick }); draw(); }
  else if (has("only")) { f.io = ""; f.areas = []; remember(); draw(); }
  else if (has("quickall")) { quickAll = true; draw(); }
  else if (has("ask")) {
    const w = went; went = null; askBar(); if (!w || d.ask === "no") return;
    if (d.ask === "full") { prefs.full = Object.fromEntries([...Object.entries(prefs.full || {}).filter(([, at]) => at > Date.now() - 864e5), [w.k, Date.now()]]); toast("하루 동안 목록에서 숨길게요."); }
    else if (w.t) { prefs.bookings = [...prefs.bookings, { id: Date.now().toString(36), name: courts().get(w.c)?.name || "", d: w.d, t: w.t, e: w.e, memo: "" }].slice(-1000); toast("내 예약에 기록했어요."); }
    else { sel = w.d; return bookSheet(w.c); }
    save(); draw();
  }
  else if (has("unhide")) { prefs.full = {}; save(); draw(); }
  else if (has("iof")) { f.io = d.iof; remember(); chosen = null; limit = 30; draw(); }
  else if (has("mode")) { mode = d.mode; draw(); }
  else if (has("more")) { limit += 30; draw(); }
  else if (has("court")) { const c = courts().get(d.court); if (c) courtSheet(c); }
  else if (has("slot")) { const xs = dayItems(sel).filter(i => i.c.id === d.slot && (!d.io || ioOf(i.c, i.x.n || "") === d.io) && (i.v ? i.v.label : "시간 확인") === d.k); if (xs.length) open(xs[0].c.name, `<p class="sub">${dayText(sel)} ${esc(d.k)}</p>` + xs.sort((a, b) => (a.x.n || "").localeCompare(b.x.n || "", "ko", { numeric: true })).map(i => `<div class="line"><div><h3>${esc(courtNo(i.x.n || "") ? courtNo(i.x.n) + " 코트" : i.x.n)}</h3><p>${esc([i.x.n, i.x.priceText].filter(Boolean).join(" · "))}</p></div>${go(i.x.u).replace("<a ", "<a" + bk(i.x, sel) + " ")}</div>`).join("")); }
  else if (has("copy")) { const c = courts().get(d.copy), v = [...new Set(dayItems(sel).filter(i => i.c.id === c.id && i.v).map(i => i.v.label))]; copy(`테니스 어때요?\n${dayText(sel)}${v.length ? " " + v.join(", ") : ""}\n${c.name}${c.priceText ? "\n" + c.priceText : ""}\n예약: ${c.url}`); }
  else if (has("share")) { const x = prefs.bookings.find(x => x.id === d.share); if (x) copy(`테니스 예약했어요!\n${dayText(x.d)} ${x.t}${x.e ? "~" + x.e : ""}\n${x.name}${x.memo ? "\n" + x.memo : ""}`); }
  else if (has("book")) bookSheet(d.book);
  else if (has("unbook")) { prefs.bookings = prefs.bookings.filter(x => x.id !== d.unbook); save(); draw(); if (sheet.open) playsSheet(); }
  else if (has("add")) addSheet();
  else if (has("want")) wantSheet();
  else if (has("setloc")) locSheet();
  else if (b.id === "flip") { chosen = null; size(openH > .8 ? .16 : .9); }
  else if (has("courtday")) { const c = courts().get(d.courtday); sel = d.d; month = sel.slice(0, 7); draw(); if (c) { const left = $(".pills")?.scrollLeft; courtSheet(c); const box = $(".pills"), el = box?.querySelector("[aria-pressed=true]"); if (box) box.scrollLeft = left ?? Math.max(0, el.offsetLeft - 60); } }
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
addEventListener("hashchange", () => { limit = 30; draw(); $("#body").scrollTop = 0; });
// 회원 기능(account.js)이 부르는 것: 다시 그리기, 회원 주소를 내 위치로 쓰기
addEventListener("baro:draw", () => draw());
addEventListener("baro:loc", e => setLoc(e.detail));
addEventListener("claude:export", e => { if (tab() === "find") e.detail.setRows("#view", [...courts().values()].filter(c => pass(c)).sort(order).map(c => ({ 이름: c.name, 지역: c.area, 구분: KN[c.kind], 거리: kmText(c), 실내외: c.indoor === "both" ? "실내·실외" : c.indoor === true ? "실내" : c.indoor === false ? "실외" : "미확인", 대관: rentLong[c.rent], 가격: c.priceText || "", 전화: c.phone || "", 예약: c.url }))); });
// 앱 이름은 index.html의 <title> 한 곳에서만 정한다
$("h1").textContent = document.title; $("#q").placeholder = document.title + "에서 코트, 지역 검색";
// alerts.js처럼 따로 나눈 파일이 쓰는 것
let reload = () => {};
globalThis.APP = { courts, rules, ruleText, dayText, ago, esc, safeUrl, open, toast, draw, live: () => live, feed: () => feed || [], close: () => sheet.close(), reload: () => reload(), ntfy: () => rules().length ? open("ntfy로 받기", `<p class="sub">ntfy는 무료 알림 앱이에요. 코트마다 연결해 주세요.</p>` + rules().map(([id]) => `<div class="line"><div><h3>${esc(courts().get(id).name)}</h3></div><button class="go alt" data-subs="${esc(id)}">연결하기</button></div>`).join("")) : alertsSheet() };
size(.9); draw();
MAP.start($("#map"), prefs.loc).then(m => {
  map = m; layer = L.layerGroup().addTo(m); me = L.marker([prefs.loc.lat, prefs.loc.lon], { icon: L.divIcon({ className: "me", iconSize: [20, 20] }), interactive: false, zIndexOffset: 3000 }).addTo(m);
  look([prefs.loc.lat, prefs.loc.lon], near()); pins();
  MAP.ready.catch(() => toast("지도 배경을 불러오지 못했어요. 핀과 목록은 쓸 수 있어요."));
  m.on("moveend", () => { if (picking) { $("#pickname").textContent = MAP.nameOf(middle()); return; } if (Date.now() > quiet) { const b = $("#here"); b.textContent = "이 주변 코트 보기"; b.hidden = MAP.km(middle(), here()) < 1; } pins(); });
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
    const load = async () => { try { const r = await fetch(DATA || "/api/live", { cache: "no-cache" }); if (r.ok) { const j = await r.json(); live = j.live; feed = j.feed; wx = j.weather || null; globalThis.ALERTS?.data(j); draw(); } } catch {} };
    reload = load; load(); setInterval(load, 6e4);
  }
})();
}
