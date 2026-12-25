// 공개 주소에 올릴 화면 만들기: node src/pages.mjs  → dist/
import { cp, readFile, rm, writeFile } from "node:fs/promises";
const repo = process.env.GITHUB_REPOSITORY; if (!repo) throw new Error("GITHUB_REPOSITORY가 없습니다");
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error("바꿀 곳을 찾지 못했습니다: " + a); return s.replace(a, () => b); };
await rm("dist", { recursive: true, force: true }); await cp("public", "dist", { recursive: true });
await writeFile("dist/index.html", swap(await readFile("public/index.html", "utf8"), "</head>", `<meta name="robots" content="noindex">\n<meta name="baro:data" content="https://raw.githubusercontent.com/${repo}/data/live.json">\n</head>`));
await writeFile("dist/app.js", swap(await readFile("public/app.js", "utf8"), "접수가 새로 열리면 대화방으로 알려 드려요. 1시간마다 확인해요.", "첫 화면의 내 조건을 누르면 맞는 코트만 보여요. 휴대폰 알림은 아래에서 코트별로 받아요."));
