// 내 컴퓨터나 서버에서 띄우기: node server.mjs  →  http://localhost:8080
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { collect } from "./src/collect.mjs";
import { weather } from "./src/weather.mjs";
import { opened, feedOf } from "./src/diff.mjs";

const PORT = +process.env.PORT || 8080, EVERY = Math.max(5, +process.env.REFRESH_MIN || 10) * 6e4;
const FILES = { "/": ["index.html", "text/html"], "/style.css": ["style.css", "text/css"], "/app.js": ["app.js", "text/javascript"], "/alerts.js": ["alerts.js", "text/javascript"], "/alerts.css": ["alerts.css", "text/css"], "/odds.js": ["odds.js", "text/javascript"], "/odds.css": ["odds.css", "text/css"], "/sw.js": ["sw.js", "text/javascript"], "/manifest.webmanifest": ["manifest.webmanifest", "application/manifest+json"], "/icon-180.png": ["icon-180.png", "image/png"], "/icon-192.png": ["icon-192.png", "image/png"], "/icon-512.png": ["icon-512.png", "image/png"], "/badge.png": ["badge.png", "image/png"], "/play.html": ["play.html", "text/html"], "/play.js": ["play.js", "text/javascript"], "/play-core.js": ["play-core.js", "text/javascript"], "/play.css": ["play.css", "text/css"], "/play-card.jpg": ["play-card.jpg", "image/jpeg"], "/pick.js": ["pick.js", "text/javascript"], "/today.css": ["today.css", "text/css"], "/sky.js": ["sky.js", "text/javascript"], "/sans-500.woff2": ["sans-500.woff2", "font/woff2"], "/sans-700.woff2": ["sans-700.woff2", "font/woff2"], "/sans-800.woff2": ["sans-800.woff2", "font/woff2"], "/when.js": ["when.js", "text/javascript"], "/courts.js": ["courts.js", "text/javascript"], "/seats.js": ["seats.js", "text/javascript"], "/facts.js": ["facts.js", "text/javascript"], "/facts-map.js": ["facts-map.js", "text/javascript"], "/photos.js": ["photos.js", "text/javascript"], "/geo.js": ["geo.js", "text/javascript"], "/courts-kr.js": ["courts-kr.js", "text/javascript"], "/map.js": ["map.js", "text/javascript"], "/map.json": ["map.json", "application/json"], "/leaflet.js": ["leaflet.js", "text/javascript"], "/leaflet.css": ["leaflet.css", "text/css"] };
let live = {}, feed = { items: [] }, sky = null, busy = false;
async function refresh() { if (busy) return; busy = true; try { const next = await collect(), news = [];
  for (const k in next) { if (live[k]) news.push(...opened(live[k], next[k])); if (!next[k].ok && live[k]?.items.length) next[k] = { ...live[k], ok: false }; }
  feed = feedOf(feed, news, new Date().toISOString()); live = next;
  if (!sky || Date.now() - new Date(sky.at) > 55 * 6e4) sky = await weather(new Date()).catch(() => sky); } catch (e) { console.error(e.message); } finally { busy = false; } }

createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname, send = (code, type, body) => { res.writeHead(code, { "content-type": type + "; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" }); res.end(body); };
  if (path === "/api/live") return send(200, "application/json", JSON.stringify({ live, weather: sky, feed: feed.items }));
  const f = FILES[path] || (/^\/img\/[a-z0-9-]+\.webp$/.test(path) && [path.slice(1), "image/webp"]) || (/^\/map\/\d+-\d+\.json$/.test(path) && [path.slice(1), "application/json"]); if (!f) return send(404, "text/plain", "없는 페이지입니다");
  const body = await readFile(new URL("public/" + f[0], import.meta.url)).catch(() => null); body ? send(200, f[1], body) : send(404, "text/plain", "없는 페이지입니다");
}).listen(PORT, () => console.log(`너른코트: http://localhost:${PORT} (${EVERY / 6e4}분마다 갱신)`));
refresh(); setInterval(refresh, EVERY);
