# 글꼴 만들기: SUIT(OFL)에서 KS X 1001 한글 2,350자와 라틴, 화면에 나오는 글자만 남긴다. npm test가 빠진 글자를 알리면 다시 실행한다.
# pip install fonttools brotli && npm pack @sun-typeface/suit@2.0.5 && tar xzf sun-typeface-suit-*.tgz && python3 tools/make-font.py package/fonts/static/woff2
import re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
src = sys.argv[1]
ks = {bytes([a, b]).decode("euc-kr") for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)}
text = "".join(open("public/" + f, encoding="utf8").read() for f in ("app.js", "alerts.js", "odds.js", "sky.js", "index.html", "courts.js", "facts.js", "photos.js"))
ko = "".join(sorted(ks | set(re.findall("[가-힣]", text))))
open("tools/font-chars.txt", "w", encoding="utf8").write(ko)
for name, weight in (("Medium", 500), ("Bold", 700), ("ExtraBold", 800)):
    f = TTFont(f"{src}/SUIT-{name}.woff2")
    o = subset.Options(); o.layout_features = ["*"]; o.hinting = False; o.flavor = "woff2"; o.name_IDs = [0, 13, 14]
    s = subset.Subsetter(o); s.populate(text=ko + "".join(map(chr, range(32, 127))) + "·°×~…→←“”‘’–—₩©"); s.subset(f)
    subset.save_font(f, f"public/sans-{weight}.woff2", o)
print(len(ko), "자")
