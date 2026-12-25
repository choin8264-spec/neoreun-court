# 제목 글꼴 만들기: Hahmlet(OFL)에서 화면에 실제로 나오는 글자만 남긴다. 문구를 고친 뒤 npm test가 빠진 글자를 알리면 다시 실행한다.
# pip install fonttools brotli && npm pack @fontsource/hahmlet && tar xzf fontsource-hahmlet-*.tgz && python3 tools/make-font.py package/files
import re, subprocess, sys
src = sys.argv[1]
text = "".join(open("public/" + f, encoding="utf8").read() for f in ("app.js", "sky.js", "index.html"))
ko = "".join(sorted(set(re.findall("[가-힣]", text))))
open("tools/font-chars.txt", "w", encoding="utf8").write(ko)
def cut(name, out, chars):
    subprocess.run([sys.executable, "-m", "fontTools.subset", f"{src}/hahmlet-{name}-600-normal.woff2", f"--output-file=public/{out}", "--flavor=woff2", "--layout-features=*", "--text=" + chars], check=True)
cut("korean", "display-ko.woff2", ko)
cut("latin", "display-latin.woff2", "".join(map(chr, range(32, 127))) + "·°×")
print(len(ko), "자")
