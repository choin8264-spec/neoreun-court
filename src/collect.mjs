// 공개된 예약 현황만 읽는 수집기. 로그인하거나 예약을 대신하지 않습니다.
import { readFile, writeFile } from "node:fs/promises";

const UA = "baro-court/1.0 (personal court availability viewer)";
const YEYAK = "https://yeyak.seoul.go.kr/web";
const GMUC = "https://reserve.gmuc.co.kr/user/tennis/tennisReservation.do?menu=d&menuFlag=T";
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function get(url, tries = 3, body = null) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...(body ? { method: "POST", body } : {}), headers: { "user-agent": UA, "accept-language": "ko-KR,ko;q=0.9", ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } catch (e) { if (i >= tries) throw e; await wait(4000 * i); }
  }
}
async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); await wait(150); } }));
  return out;
}
const decode = s => s.replace(/&(amp;)+/g, "&").replace(/&middot;/g, "·").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;|&#034;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ");
const text = s => decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const iso = s => s.replace(/\./g, "-");

// 제목만으로 알 수 없는 이용기간을 전에 확인해 둔 것(예약 번호: [시작, 끝])
const RANGE = JSON.parse(await readFile(new URL("use-range.json", import.meta.url), "utf8"));
const COURT = [["doksan", /독산/], ["sindorim", /신도림/], ["darakwon", /다락원/]];
const areaOf = place => { const a = place.match(/\(([가-힣]+[구시군])\)\s*$/)?.[1] || ""; return a.length > 2 ? a.slice(0, -1) : a; };
const placeOf = x => { const p = x.place.replace(/\s*\([가-힣]+[구시군]\)\s*$/, ""); return p && p !== "테니스장" ? p : x.n.match(/\S+센터 테니스장/)?.[0] || p || x.n; };
export function toItem(x, s) {
  return { c: COURT.find(([, re]) => re.test(x.n + x.place))?.[0] || "yk-" + placeOf(x), n: x.n, place: placeOf(x), area: areaOf(x.place), s, from: x.from, to: x.to, u: `${YEYAK}/reservation/selectReservView.do?rsv_svc_id=${x.id}`, priceText: [x.fee, x.how].filter(Boolean).join(" · "), price: x.fee === "무료" ? 0 : null };
}
// 이용 시작일: 공식 자료에는 게시 시작일만 있어, 제목의 "12월16일", "1월", "27년"으로 좁힌다
export function useFrom(n, posted, end) {
  const y = +end.slice(0, 4), md = n.match(/(\d{1,2})(?:월\s*|\/)(\d{1,2})일?\s*[~∼-]/), mo = n.match(/(?:^|[^\d])(\d{1,2})월/), yr = n.match(/(?:20)?(\d\d)년/);
  const at = md ? `${y}-${md[1].padStart(2, "0")}-${md[2].padStart(2, "0")}` : mo ? `${y}-${mo[1].padStart(2, "0")}-01` : yr ? `20${yr[1]}-01-01` : "";
  return at > posted && at <= end ? at : posted;
}
// 서울 열린데이터광장 OA-2266 "체육시설 공공서비스예약 정보"의 한 줄을 앱 항목으로. 예약 사이트 화면은 자동으로 읽지 않는다
export function seoulRow(r, now) {
  if (r.MINCLASSNM !== "테니스장" || /테스트/.test(r.SVCNM)) return null;
  const d = k => (r[k] || "").slice(0, 16).replace(" ", "T"), end = d("SVCOPNENDDT").slice(0, 10), rf = d("RCPTBGNDT"), rt = d("RCPTENDDT");
  if ((end && end < now.slice(0, 10)) || (rt && rt < now) || !["접수중", "안내중"].includes(r.SVCSTATNM)) return null;
  const s = r.SVCSTATNM === "접수중" || rf <= now ? "open" : "soon", parts = r.PLACENM.split(">"), last = decode(parts.at(-1)).trim();
  const place = last === "테니스장" && parts[1] ? parts[0] + " 테니스장" : /^테니스장/.test(last) ? (r.SVCNM.match(/^\S+ 테니스장/)?.[0] || last) : last;
  const n = decode(r.SVCNM.replace(/&?(?:amp;)*middot;/g, "·")).replace(/\s+/g, " ").trim(), known = RANGE[r.SVCID];
  const x = toItem({ id: r.SVCID, n, place: `${place.replace(/\s*테스트$/, "")}(${r.AREANM})`, from: known?.[0] || useFrom(n, d("SVCOPNBGNDT").slice(0, 10), end), to: known?.[1] || end, fee: r.PAYATNM.slice(0, 2), how: "" }, s);
  if (/^https:/.test(r.SVCURL || "")) x.u = decode(r.SVCURL);
  return s === "soon" ? { ...x, at: rf } : x;
}
async function seoul() {
  const now = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 16), file = process.env.SEOUL_FILE, key = process.env.SEOUL_API_KEY; let rows = [];
  if (file) rows = JSON.parse(await readFile(file, "utf8"));
  else if (key) for (let a = 1, total = 1; a <= total; a += 1000) {
    let j; try { j = JSON.parse(await get(`http://openapi.seoul.go.kr:8088/${encodeURIComponent(key)}/json/ListPublicReservationSport/${a}/${a + 999}/`)); } catch { throw new Error("서울 열린데이터광장에서 자료를 받지 못했습니다"); }
    const p = j.ListPublicReservationSport; if (!p) throw new Error("서울 열린데이터광장 오류: " + (j.RESULT?.CODE || "알 수 없음")); total = p.list_total_count; rows.push(...p.row);
  } else throw new Error("SEOUL_API_KEY가 없습니다. 서울 열린데이터광장에서 무료 인증키를 받아 넣어 주세요");
  if (!rows.some(r => r.MINCLASSNM === "테니스장")) throw new Error("서울시 자료에 테니스장이 없습니다");
  return rows.map(r => seoulRow(r, now)).filter(Boolean);
}

// ── 광명시립 테니스장: 날짜별 예약가능 표시 ──
export function parseGmuc(html) {
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  // 접수 기간이 아니면 달력 대신 안내만 나온다. 고장이 아니라 빈 날짜가 없는 것으로 본다
  if (!/예약가능|예약불가/.test(html) && html.includes("예약기간이 아닙니다")) return [];
  if (!/예약가능|예약불가/.test(html)) throw new Error("광명 예약 달력의 모양이 바뀌었습니다");
  return [...html.matchAll(/doReserv\('(\d{4})(\d\d)(\d\d)'\)[^>]*>\s*<span>\s*\d+\s*<\/span>\s*<br\s*\/?>\s*예약가능/g)].map(m => ({ c: "gm-city", n: "광명시립 테니스장", s: "open", d: `${m[1]}-${m[2]}-${m[3]}`, t: "", u: GMUC }));
}

const kst = (add = 0) => new Date(Date.now() + 9 * 36e5 + add * 864e5).toISOString().slice(0, 10);
const monthEnd = () => { const [y, m] = kst().split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
// 아래 두 곳은 로그인하지 않아도 날짜와 시간별 빈자리가 보이는 곳입니다(free: 1). 예약자 이름은 읽지도 저장하지도 않습니다.
// ── 부천시 공공서비스예약: 시설마다 달력 한 장 ──
const BC = "https://reserv.bucheon.go.kr/site/main/lending/lendingDetail?inst_cate=01&lending_info_seq=";
const BUCHEON = { 205: "해그늘체육공원 테니스장 (인조잔디)", 194: "해그늘체육공원 테니스장", 116: "성주산체육공원 테니스장", 193: "남부수자원 테니스장", 192: "부천체육관 테니스장 (하드)", 115: "부천종합운동장 테니스장", 114: "소사배수지 테니스장", 112: "원미 테니스장", 111: "복사골 테니스장" };
export function parseBucheon(html, seq) {
  if (!html.includes("calendarTable") && !html.includes("예약현황")) throw new Error("부천 예약 달력의 모양이 바뀌었습니다");
  return [...html.matchAll(/fncSubmit\('(\d+)','(\d{4}-\d\d-\d\d)','(\d\d:\d\d)~(\d\d:\d\d)'[^>]*>[^<]*<\/(?:a|button)>\s*<\/li>\s*<li class="grn">\s*예약가능/g)]
    .filter(m => m[1] === String(seq)).map(m => ({ c: "bc-" + seq, n: BUCHEON[seq] || "", area: "부천", s: "open", free: 1, d: m[2], t: m[3], e: m[4], u: BC + seq }));
}
async function bucheon() {
  const [y, m] = kst().split("-").map(Number), months = [[y, m], m === 12 ? [y + 1, 1] : [y, m + 1]], today = kst();
  const jobs = Object.keys(BUCHEON).flatMap(q => months.map(([a, b]) => [q, a, b]));
  const got = await pool(jobs, 1, async ([q, a, b]) => parseBucheon(await get(`${BC}${q}&sch_year=${a}&sch_month=${b}`), q));
  return { items: [...new Map(got.flat().filter(x => x.d >= today).map(x => [x.c + x.d + x.t, x])).values()], covers: Object.keys(BUCHEON).map(q => "bc-" + q), until: new Date(Date.UTC(months[1][0], months[1][1], 0)).toISOString().slice(0, 10) };
}
// ── 강서구, 구로스포츠클럽: 같은 예약 프로그램을 쓰는 곳 ──
const FMCS = {
  gangseo: ["https://sports.gangseo.seoul.kr", "강서", [["ujangsan", "우장산 테니스장", "GANGSEO02", "03"], ["gangseo-gu", "강서구립 테니스장", "GANGSEO03", "02"], ["hwanggeum", "황금내 테니스장", "GANGSEO05", "02"]], "GET"],
  guro: ["https://www.guro-gurosportsclub.or.kr", "구로", [["gocheok", "고척근린공원 테니스장", "GUROSP03", "03"]], "POST"]
};
// use_yn이 N이면 아직 아무도 쓰지 않는 시간. 예약자 이름이 든 detail은 버린다
export const freeTimes = rows => rows.filter(x => x.use_yn === "N" && /^\d\d:\d\d/.test(x.start_time)).map(x => ({ t: x.start_time.slice(0, 5), e: x.end_time.slice(0, 5), ...(x.rent_amt > 0 ? { p: x.rent_amt } : {}) }));
async function fmcs(key) {
  const [host, area, courts, method] = FMCS[key], today = kst(), until = kst(30), items = [];
  const call = async (path, q) => { const b = new URLSearchParams(q).toString(); const j = JSON.parse(await get(`${host}/rest/${path}${method === "GET" ? "?" + b : ""}`, 3, method === "POST" ? b : null)); if (!Array.isArray(j)) throw new Error("예약 현황의 모양이 바뀌었습니다"); await wait(200); return j; };
  for (const [c, n, company_code, part_code] of courts) {
    const places = await call("common/place", { company_code, group_cd: "", part_code }); if (!places.length) throw new Error(n + " 코트 목록이 비었습니다");
    for (const pl of places) {
      const q = { company_code, part_code, place_code: pl.place_cd, rent_type: "1001", mem_no: "" }, days = new Set();
      for (const base of new Set([today, until.slice(0, 8) + "01"])) for (const x of await call("facilities/place_month_state_list", { ...q, base_date: base.replace(/-/g, "") })) if (x.state_cd === "10" && x.date >= today && x.date <= until) days.add(x.date);
      const no = pl.place_nm.replace(/\(.*?\)/, "").replace("테니스코트 ", "") + (/코트/.test(pl.place_nm.replace("테니스코트", "")) ? "" : "코트");
      for (const d of [...days].sort()) for (const f of freeTimes(await call("facilities/place_time_state_list", { ...q, base_date: d.replace(/-/g, "") }))) items.push({ c, n: `${n} ${no}`, area, s: "open", free: 1, d, ...f, u: `${host}/fmcs/${key === "guro" ? 3 : 28}?facilities_type=T&base_date=${d.replace(/-/g, "")}&rent_type=1001&center=${company_code}&part=${part_code}&place=${pl.place_cd}` });
    }
  }
  return { items, covers: courts.map(x => x[0]), until };
}

const SOURCES = { seoul: ["서울시 공공서비스예약", seoul], gmuc: ["광명시립 테니스장", async () => ({ items: parseGmuc(await get(GMUC)), until: monthEnd() })], bucheon: ["부천시 테니스장", bucheon], gangseo: ["강서구 테니스장", () => fmcs("gangseo")], guro: ["고척근린공원 테니스장", () => fmcs("guro")] };

// 한 곳이 실패해도 나머지는 계속합니다. 실패한 곳은 이전 자료를 빈 코트로 보여 주지 않습니다.
export async function collect() {
  const out = {};
  await Promise.all(Object.entries(SOURCES).map(async ([k, [label, fn]]) => {
    const at = new Date().toISOString();
    try { const r = await fn(); out[k] = { label, ok: true, at, ...(Array.isArray(r) ? { items: r } : r) }; } catch (e) { out[k] = { label, ok: false, at, err: String(e.message || e), items: [] }; }
  }));
  return out;
}

if (process.argv[1]?.endsWith("collect.mjs")) {
  const live = await collect(), dir = process.argv[2];
  for (const [k, v] of Object.entries(live)) { console.error(k, v.ok ? v.items.length + "건" : "실패: " + v.err); if (dir) await writeFile(`${dir}/${k}.json`, JSON.stringify(v)); }
  if (!dir) console.log(JSON.stringify(live));
}
