// 공개 주소에 올릴 화면 만들기: node src/pages.mjs  → dist/
// account/site.config.json에 운영자, 연락처, 시행일이 있으면 처리방침과 휴대폰 알림을 켠다.
// firebase 값까지 있으면 로그인, 후기와 사진(account/)도 묶어서 켠다. 그때만 npm ci가 필요하다.
import { cp, readFile, rm, writeFile } from "node:fs/promises";
const repo = process.env.GITHUB_REPOSITORY; if (!repo) throw new Error("GITHUB_REPOSITORY가 없습니다");
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("바꿀 곳을 찾지 못했습니다: " + a); return s.replace(a, () => b); };
const cfg = JSON.parse(await readFile(process.env.SITE_CONFIG || "account/site.config.json", "utf8")), policy = !!(cfg.operator && cfg.contact && cfg.effective);
const members = policy && ["apiKey", "projectId", "appId"].every(k => cfg.firebase?.[k]);
await rm("dist", { recursive: true, force: true }); await cp("public", "dist", { recursive: true });
let html = await readFile("public/index.html", "utf8");
const name = html.match(/<title>([^<]+)<\/title>/)[1].trim(), data = process.env.DATA_URL || `https://raw.githubusercontent.com/${repo}/data/live.json`;
html = swap(html, "</head>", `<meta name="robots" content="noindex">\n<meta name="baro:data" content="${data}">\n${policy ? `<meta name="baro:policy" content="privacy.html">\n` : ""}</head>`);

if (policy) {
  // {{이름}}은 값으로, {{#칸}}…{{/칸}}은 그 기능을 켰을 때만 남긴다. {{name:는}}은 받침에 맞는 조사를 붙인다
  const esc = s => String(s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), JOSA = { 는: ["은", "는"], 를: ["을", "를"], 로: ["으로", "로"] }, end = (name.charCodeAt(name.length - 1) - 0xac00) % 28 || 0;
  const on = { account: members, reviews: members, only: !members }, need = cfg.nameRequired;
  const words = {
    name: esc(name), operator: esc(cfg.operator), contact: esc(cfg.contact), effective: esc(cfg.effective), policyVersion: esc(cfg.policyVersion),
    required: need ? "이메일, 비밀번호, 닉네임, 이름" : "이메일, 비밀번호, 닉네임",
    nameRow: need ? "" : "<tr><th>선택</th><td>이름</td><td>아이디 찾기</td><td>회원의 동의 (제15조 제1항 제1호)</td><td>회원이 지우거나 탈퇴할 때까지</td></tr>",
    optional: need ? "주소만" : "이름이나 주소만", optionalEmpty: need ? "주소를" : "해당 칸을"
  };
  for (const file of members ? ["privacy.html", "terms.html"] : ["privacy.html"]) {
    let doc = await readFile("account/" + file, "utf8");
    for (const k of ["reviews", "account", "only"]) doc = doc.replace(new RegExp(`\\{\\{#${k}\\}\\}([^]*?)\\{\\{/${k}\\}\\}`, "g"), (_, t) => on[k] ? t : "");
    doc = doc.replace(/\{\{name:(.)\}\}/g, (_, j) => words.name + JOSA[j][end > 0 && !(j === "로" && end === 8) ? 0 : 1]).replace(/\{\{([^}]*)\}\}/g, (_, k) => { if (!(k in words)) throw new Error(file + "에 채우지 못한 칸: " + k); return words[k]; });
    await writeFile("dist/" + file, doc);
  }
}
if (members) {
  const { build } = await import("esbuild");
  await build({ entryPoints: ["account/reviews.js"], outfile: "dist/account.js", bundle: true, minify: !cfg.emulator, format: "esm", target: "es2022", legalComments: "eof" });
  for (const f of ["account.css", "reviews.css"]) await cp("account/" + f, "dist/" + f);
  await writeFile("dist/site.js", `globalThis.BARO_SITE=${JSON.stringify({ name, operator: cfg.operator, contact: cfg.contact, policyVersion: cfg.policyVersion, nameRequired: !!cfg.nameRequired, emulator: cfg.emulator, firebase: cfg.firebase }).replace(/</g, "\\u003c")};\n`);
  html = swap(html, "</head>", `<link rel="stylesheet" href="account.css">\n<link rel="stylesheet" href="reviews.css">\n</head>`);
  html = swap(html, "</body>", `<script src="site.js"></script>\n<script type="module" src="account.js"></script>\n</body>`);
}
await writeFile("dist/index.html", html);
