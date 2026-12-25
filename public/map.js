// 지도: 바깥 지도 서버 없이 직접 그립니다. Leaflet은 움직임만 맡습니다.
// map.json은 전국의 바탕(바다, 큰 도로, 시군구, 동네와 역 이름)이고, 가까이 보면 map/ 안의 자세한 조각을 그 자리만 받아 옵니다.
{
const W = (lat, lon) => { const s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360 * 256, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256]; };
const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
let D = null, C = {};
const colors = () => { const el = document.createElement("i"); document.body.append(el); C = {}; for (const k of ["land", "water", "park", "road", "main", "motor", "edge", "rail", "ink", "halo", "gu"]) { el.style.color = `var(--m-${k})`; C[k] = getComputedStyle(el).color; } el.remove(); };
// 좌표는 앞 점과의 차이로 저장돼 있어 풀면서 화면 좌표로 바꾼다
function path(a) {
  const p = new Float64Array(a.length); let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; const [u, v] = W(36 + y / 1e5, 126 + x / 1e5); p[i] = u; p[i + 1] = v; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
  return { p, b: [x0, y0, x1, y1] };
}
function prepare(j) {
  const o = {}; for (const k of ["r1", "r2", "r3", "r4", "rail"]) o[k] = (j[k] || []).map(path);
  for (const k of ["water", "park"]) o[k] = (j[k] || []).map(g => { const r = g.map(path); return { r, b: r[0].b }; });
  if (!j.gu) return o;
  o.gu = j.gu.flatMap(g => g.map(path));
  const pt = (rows, min, size, bold) => rows.map(([t, x, y]) => ({ t, at: W(36 + y / 1e5, 126 + x / 1e5), min, size, bold }));
  o.labels = [...SIDO.map(([t, lat, lon]) => ({ t, at: W(lat, lon), min: 7, max: 9, size: 15, bold: 1 })), ...pt(j.guN, 9, 14, 1).map(l => ({ ...l, min: /구$/.test(l.t) ? 10 : 9, max: 13 })), ...pt(j.st, 13, 12).map(l => ({ ...l, st: 1 })), ...pt(j.dong, 14, 12)];
  o.places = [...j.st.map(([n, x, y]) => ({ n, lat: 36 + y / 1e5, lon: 126 + x / 1e5, st: 1 })), ...j.dong.map(([n, x, y]) => ({ n, lat: 36 + y / 1e5, lon: 126 + x / 1e5 }))];
  o.cells = new Set(j.cells); o.guN = j.guN.map(([n, x, y, sd]) => ({ n, sd, lat: 36 + y / 1e5, lon: 126 + x / 1e5 }));
  return o;
}
// 멀리서 볼 때의 이름
const SIDO = [["서울", 37.56, 126.98], ["부산", 35.16, 129.06], ["대구", 35.86, 128.58], ["인천", 37.46, 126.66], ["광주", 35.16, 126.86], ["대전", 36.35, 127.39], ["울산", 35.54, 129.3], ["세종", 36.52, 127.27], ["제주", 33.38, 126.55], ["경기", 37.28, 127.25], ["강원", 37.75, 128.3], ["충북", 36.75, 127.75], ["충남", 36.5, 126.8], ["전북", 35.72, 127.12], ["전남", 34.9, 126.95], ["경북", 36.35, 128.75], ["경남", 35.32, 128.25]];
// 자세한 조각: 확대 10단계 타일 하나가 파일 하나. 받는 동안에는 바탕을 그리고, 오면 그 자리만 다시 그린다
const CELL = 12, cells = new Map();
function cellOf(co, cv) {
  if (co.z < CELL || !D) return null;
  const s = co.z - 10, id = (co.x >> s) + "-" + (co.y >> s); if (!D.cells.has(id)) return null;
  let c = cells.get(id);
  if (!c) {
    cells.set(id, c = { wait: new Map(), data: null });
    fetch(`map/${id}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { c.data = prepare(j); for (const [v, at] of c.wait) if (v.isConnected) paint(v, at); c.wait.clear(); }).catch(() => cells.delete(id));
  }
  if (!c.data) c.wait.set(cv, co);
  return c.data;
}
// 글자가 겹치지 않게 확대 단계마다 한 번만 자리를 정한다
const placed = {};
function labels(z) {
  if (placed[z]) return placed[z];
  const k = 2 ** z, out = [], grid = new Map();
  for (const l of D.labels) {
    if (z < l.min || z > (l.max || 99)) continue;
    const w = l.t.length * l.size + 8, h = l.size + 8, x = l.at[0] * k, y = l.at[1] * k, b = [x - w / 2, y - h / 2, x + w / 2, y + h / 2 + (l.st ? 8 : 0)];
    const cells = []; for (let i = Math.floor(b[0] / 128); i <= Math.floor(b[2] / 128); i++) for (let j = Math.floor(b[1] / 128); j <= Math.floor(b[3] / 128); j++) cells.push(i + "," + j);
    if (cells.some(c => grid.get(c)?.some(q => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]))) continue;
    for (const c of cells) grid.has(c) ? grid.get(c).push(b) : grid.set(c, [b]);
    out.push({ ...l, x, y, b });
  }
  return placed[z] = out;
}
function paint(cv, co) {
  const z = co.z, k = 2 ** z, r = Math.min(3, devicePixelRatio || 1), g = cv.getContext("2d"), ox = co.x * 256, oy = co.y * 256, M = cellOf(co, cv) || D;
  g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = C.land; g.fillRect(0, 0, 256, 256); if (!D) return;
  const pad = 12 / k, B = [ox / k - pad, oy / k - pad, (ox + 256) / k + pad, (oy + 256) / k + pad], hit = f => f.b[0] < B[2] && f.b[2] > B[0] && f.b[1] < B[3] && f.b[3] > B[1];
  const trace = p => { g.moveTo(p[0] * k - ox, p[1] * k - oy); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * k - ox, p[i + 1] * k - oy); };
  const fill = (fs, c) => { g.fillStyle = c; for (const f of fs) if (hit(f)) { g.beginPath(); for (const q of f.r) { trace(q.p); g.closePath(); } g.fill("evenodd"); } };
  const line = (fs, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.lineJoin = g.lineCap = dash ? "butt" : "round"; if (dash) g.lineJoin = "round"; g.beginPath(); for (const f of fs) if (hit(f)) trace(f.p); g.stroke(); g.setLineDash([]); };
  fill(M.park, C.park); fill(M.water, C.water); line(D.gu, C.gu, z < 9 ? .6 : z < 12 ? 1 : 1.5, z < 9 ? null : [6, 4]);
  const w = Math.max(0, z - 10);
  if (z >= 13) line(M.r4, C.road, 1 + w * .7);
  if (z >= 12) line(M.r3, C.road, 1 + w * .9);
  if (z >= 11) line(M.rail, C.rail, z > 13 ? 2 : 1.2, [8, 4]);
  if (z >= 10) { if (z > 12) line(M.r2, C.edge, 3.5 + w * 1.4); line(M.r2, C.main, 1.2 + w * 1.4); }
  if (z > 11) line(M.r1, C.edge, 4 + w * 1.4); line(M.r1, C.motor, z < 9 ? .8 : 1.4 + w * 1.4);
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  for (const l of labels(z)) if (l.b[0] < ox + 256 && l.b[2] > ox && l.b[1] < oy + 256 && l.b[3] > oy) {
    const x = l.x - ox, y = l.y - oy; g.font = `${l.bold ? 700 : 500} ${l.size}px "Neoreun Sans", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    g.strokeStyle = C.halo; g.lineWidth = 3; g.fillStyle = C.ink;
    if (l.st) { g.beginPath(); g.arc(x, y - 5, 3, 0, 7); g.stroke(); g.fill(); }
    g.strokeText(l.t, x, y + (l.st ? 7 : 0)); g.fillText(l.t, x, y + (l.st ? 7 : 0));
  }
}
const Base = L.GridLayer.extend({ createTile(co) { const cv = L.DomUtil.create("canvas", ""), r = Math.min(3, devicePixelRatio || 1); cv.width = cv.height = 256 * r; paint(cv, co); return cv; } });
const km = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371; };

globalThis.MAP = {
  km,
  async start(el, at) {
    colors();
    const map = L.map(el, { zoomControl: false, attributionControl: false, minZoom: 7, maxZoom: 16, maxBounds: [[32.6, 124], [39, 131.4]], maxBoundsViscosity: .8, zoomSnap: 1 }).setView([at.lat, at.lon], 13);
    const base = new Base({ keepBuffer: 3, updateWhenZooming: false }).addTo(map);
    const again = () => { colors(); base.redraw(); };
    matchMedia("(prefers-color-scheme:dark)").addEventListener("change", again); new MutationObserver(again).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.ready = fetch("map.json").then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { D = prepare(j); this.places = D.places; this.gus = D.guN; base.redraw(); document.fonts?.load('500 12px "Neoreun Sans"', '역').then(() => base.redraw()).catch(() => {}); });
    this.ready.catch(() => { this.failed = true; });
    return map;
  },
  places: [], gus: [],
  // 좌표를 "독산역 근처"처럼 읽을 수 있는 이름으로
  nameOf(p) { let best = null, bd = 9; for (const q of this.places) { const d = km(p, q) * (q.st ? 1 : 1.4); if (d < bd) { bd = d; best = q; } } return best ? best.n + " 근처" : "고른 위치"; },
  find(q) {
    q = q.replace(/\s+/g, ""); if (!q) return [];
    const gu = p => this.gus.reduce((a, g) => { const d = km(p, g); return d < a[1] ? [/구$/.test(g.n) || /^(고성|광주)/.test(g.n) ? `${g.sd} ${g.n}` : g.n, d] : a; }, ["", 99])[0];
    const all = [...this.gus.map(g => ({ ...g, gu: 1 })), ...this.places].filter(p => p.n.includes(q));
    return all.sort((a, b) => b.n.startsWith(q) - a.n.startsWith(q) || (b.st || 0) - (a.st || 0) || a.n.length - b.n.length).slice(0, 12).map(p => ({ ...p, sub: p.gu ? p.sd : gu(p) + " 부근" }));
  }
};
}
