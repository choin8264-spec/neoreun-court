// 취소 자리 예보: 코트 창에 "언제 자리가 자주 나는지"를 한 줄로 보여 준다. 기준과 계산은 src/record.mjs에 있다.
// 기록을 켜지 않은 코트에는 아무것도 보이지 않는다. 확률이 아니라 실제로 지켜본 날수만 적는다.
{
const LEAD = ["당일", "전날", "이틀 전", "사흘 전"], BAND = { am: "아침", pm: "낮", eve: "저녁" }, NEED = 28;
let all = {};
const n = v => Number.isInteger(v) && v >= 0 ? v : 0;
function words(o) {
  if (!o) return null;
  if (LEAD[o.lead] && BAND[o.band]) return { t: `${LEAD[o.lead]} ${BAND[o.band]}에 자리가 자주 나요`, p: `지켜본 ${n(o.of)}일 중 ${n(o.hit)}일은 이때 새 자리가 났어요. 앞으로도 그럴지는 알 수 없어요.` };
  if ("wait" in o) return { t: "모으는 중이에요", p: `자리가 자주 나는 때를 알아보고 있어요. ${NEED}일을 지켜본 뒤에 알려 드려요.${n(o.wait) ? ` 지금까지 ${n(o.wait)}일 지켜봤어요.` : ""}` };
  return { t: "자주 나는 때가 뚜렷하지 않아요", p: `${n(o.of)}일을 지켜봤지만 특별히 자주 나는 때는 없었어요.` };
}
const line = id => { const w = words(Object.hasOwn(all, id) ? all[id] : null); return w ? `<section class="odds"><h3>취소 자리 예보</h3><b>${w.t}</b><p>${w.p}</p></section>` : ""; };
globalThis.ODDS = { data: j => { all = j?.odds || {}; }, line, words };
}
