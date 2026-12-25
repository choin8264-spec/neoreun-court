// 날짜와 시간대 판단. 예약 제목("평일 B코트 야간(19시~21시)")과 오픈 규칙만으로 계산합니다.
{
const two = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
const parseDay = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
// 공휴일. 해마다 추가하세요.
const HOLIDAYS = new Set(["2026-12-25", "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-03-01", "2027-05-05", "2027-05-13", "2027-06-06", "2027-08-15", "2027-08-16", "2027-09-14", "2027-09-15", "2027-09-16", "2027-10-03", "2027-10-04", "2027-10-09", "2027-10-11", "2027-12-25", "2027-12-27"]);
const isOff = d => HOLIDAYS.has(d) || [0, 6].includes(parseDay(d).getDay());

// 제목에 적힌 요일에 이 날짜가 들어가는가. known=false면 제목에 요일이 없음
function dayFits(title, d) {
  const wk = /평일|주중/.test(title), day = parseDay(d).getDay(), hol = HOLIDAYS.has(d);
  const sat = /주말|토요|휴일|\(토\)/.test(title), sun = /주말|일요|휴일|\(일\)/.test(title);
  if (!wk && !sat && !sun) return { ok: true, known: false };
  return { ok: (wk && !isOff(d)) || (sat && (day === 6 || hol)) || (sun && (day === 0 || (hol && sat))), known: true };
}
// 시간대: { h:[시작,끝], exact, label }. 제목에 없으면 null
function hours(it, d) {
  if (it.t) { const a = +it.t.slice(0, 2), b = it.e ? +it.e.slice(0, 2) : a + 1; return { h: [a, b], exact: true, label: it.t + (it.e ? "~" + it.e : "") }; }
  const n = it.n || "", m = n.match(/(\d{1,2})(?::00|시)?\s*[~∼-]\s*(\d{1,2})(?::00)?\s*시/) || n.match(/(\d{1,2}):00\s*[~∼-]\s*(\d{1,2}):00/);
  if (m && +m[1] < +m[2] && +m[2] <= 24) return { h: [+m[1], +m[2]], exact: true, label: `${two(m[1])}~${two(m[2])}시` };
  // "평일 야간 및 주말": 주말에는 야간만이 아니라 종일로 봄
  if (d && isOff(d) && /야간 및 (주말|일요일)/.test(n)) return null;
  const dawn = /새벽|조기|아침/.test(n), day = /주간/.test(n), eve = /야간|저녁|라이트|조명/.test(n) && !/조명쪽(?!.*\)\s*조명)/.test(n);
  if (!dawn && !day && !eve) return null;
  return { h: [dawn ? 6 : day ? 8 : 18, eve ? 22 : day ? 18 : 8], exact: false, label: [dawn && "새벽", day && "주간", eve && "야간"].filter(Boolean).join("·") };
}
function onDate(it, d) {
  if (it.d) return it.d === d;
  return (!it.from || it.from <= d) && (!it.to || it.to >= d) && dayFits(it.n || "", d).ok;
}
// 오픈 규칙만 있는 코트에서 이 날짜 예약이 열려 있는가
function openFor(rules, d, now = new Date()) {
  const r = rules.find(x => x.type === "monthly") || rules.find(x => x.type === "rolling" && !/구민/.test(x.label)); if (!r) return null;
  const [h, m] = r.time.split(":").map(Number), t = parseDay(d);
  const at = r.type === "rolling" ? new Date(t.getFullYear(), t.getMonth(), t.getDate() - r.days, h, m) : new Date(t.getFullYear(), t.getMonth() - 1, r.day, h, m);
  return { at, open: at <= now };
}
const TIMES = { am: h => h[0] < 12, pm: h => h[0] < 18 && h[1] > 12, eve: h => h[1] > 18 };
// 내 조건: { days:[0..6], times:["am","pm","eve"], areas:["금천"], indoor:false }. 빈 배열은 상관없음
function condOnDate(it, d, cond) {
  if (cond.areas?.length && !cond.areas.includes(it.area)) return false;
  if (cond.indoor && !/실내/.test(it.n || "")) return false;
  if (cond.days?.length && !cond.days.includes(parseDay(d).getDay())) return false;
  if (!onDate(it, d)) return false;
  if (!cond.times?.length) return true;
  const x = it.d && !it.t ? null : hours(it, d); return !!x && cond.times.some(k => TIMES[k](x.h));
}
const nextDays = (n, now = new Date()) => Array.from({ length: n }, (_, i) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)));
const condMatch = (it, cond, now) => nextDays(31, now).some(d => condOnDate(it, d, cond));
const courtNo = n => { const m = n.match(/([A-Z])\s*(?:코트|면)/) || n.match(/테니스장\s*([A-Z])\s*$/); if (m) return m[1]; const k = n.match(/(\d+)\s*번?\s*(?:코트|면)/) || n.match(/테니스장\s*(\d+)\s*번?/); return k ? k[1] + "번" : ""; };

// ── 맞춤 알림: 코트마다 { days:[0..6], times:["am","pm","eve"] }. 빈 배열은 상관없음 ──
// 자리 하나가 들어가는 묶음과 규칙이 고른 묶음이 하나라도 겹치면 맞는 자리다.
// 휴대폰 알림의 주제 이름도 같은 묶음으로 만들어 앱과 src/tick.mjs가 어긋나지 않는다. 공휴일은 주말 묶음(we)에 들어간다
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], BANDS = ["am", "pm", "eve"];
const bandOf = t => !t ? "day" : +t.slice(0, 2) < 12 ? "am" : +t.slice(0, 2) < 18 ? "pm" : "eve";
const slotKeys = it => it.d ? ["all", ...[isOff(it.d) ? "we" : "wd", DAYS[parseDay(it.d).getDay()]].map(k => k + "-" + bandOf(it.t))] : ["all"];
function ruleKeys(r, timed = true) {
  const every = !r.days?.length || r.days.length === 7, allDay = !timed || !r.times?.length || r.times.length === 3;
  if (every && allDay) return ["all"];
  const has = (...ds) => every || ds.every(d => r.days.includes(d)), wd = has(1, 2, 3, 4, 5), we = has(6, 0);
  const ds = [...(wd ? ["wd"] : []), ...(we ? ["we"] : []), ...[1, 2, 3, 4, 5, 6, 0].filter(d => !every && r.days.includes(d) && !(d % 6 ? wd : we)).map(d => DAYS[d])];
  return ds.flatMap(d => (!timed ? ["day"] : allDay ? BANDS : BANDS.filter(b => r.times.includes(b))).map(b => d + "-" + b));
}
// 날짜가 정해지지 않은 접수(서울시)는 제목과 이용기간으로 본다
const ruleMatch = (it, r, now) => it.d ? ruleKeys(r, !!it.t).some(k => slotKeys(it).includes(k)) : condMatch(it, { days: r.days || [], times: r.times || [] }, now);
// 주제 이름에는 영문, 숫자, -, _만 64자까지 쓸 수 있다
const topicOf = (c, key = "all") => /^[-\w]{1,40}$/.test(c) ? "neoreun-court-" + c + (key === "all" ? "" : "-" + key) : "";

// ── 테니스 기록: 한 주는 월요일부터. 이번 주에 아직 안 쳤어도 지난주까지의 연속은 이어진다 ──
const weekOf = d => { const p = parseDay(d); return ymd(new Date(p.getFullYear(), p.getMonth(), p.getDate() - (p.getDay() + 6) % 7)); };
const lastWeeks = (n, now = new Date()) => { const p = parseDay(weekOf(ymd(now))); return Array.from({ length: n }, (_, i) => ymd(new Date(p.getFullYear(), p.getMonth(), p.getDate() - 7 * (n - 1 - i)))); };
function streak(dates, now = new Date()) {
  const had = new Set(dates.map(weekOf)), ws = lastWeeks(600, now).reverse(), thisWeek = had.has(ws[0]); let n = 0;
  for (let i = thisWeek ? 0 : 1; had.has(ws[i]); i++) n++;
  return { n, thisWeek };
}
globalThis.WHEN = { bandOf, slotKeys, ruleKeys, ruleMatch, topicOf, weekOf, lastWeeks, streak, TIMES, condOnDate, condMatch, nextDays, courtNo, ymd, parseDay, isOff, dayFits, hours, onDate, openFor };
}
