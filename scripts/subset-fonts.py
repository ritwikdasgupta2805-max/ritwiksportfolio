"""Rebuild public/fonts/*.woff2 from the Google Fonts originals (github.com/google/fonts, OFL).
Usage: python3 scripts/subset-fonts.py <folder with the original .ttf files>
Needs: pip install fonttools brotli. Run it again whenever new kanji or kana appear in the game's text."""
import os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
S = sys.argv[1].rstrip("/") + "/"
O = "public/fonts/"
used = set()
for root in ["src", "public"]:
    for dp, _, fn in os.walk(root):
        for f in fn:
            if f.endswith((".ts", ".tsx", ".css", ".json", ".mjs", ".js", ".txt", ".html", ".md")):
                try:
                    used |= set(open(os.path.join(dp, f), encoding="utf-8").read())
                except Exception:
                    pass
base = list(range(0x20, 0x100)) + list(range(0x2000, 0x2070)) + list(range(0x3000, 0x3100)) + list(range(0xFF00, 0xFFF0))
jp = sorted(set(base) | {ord(c) for c in used if ord(c) >= 0x20})
latin = list(range(0x20, 0x250)) + list(range(0x2000, 0x2070)) + [0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x21BA, 0x2212, 0x221E, 0x2248, 0x2264, 0x2265, 0x2500, 0x2550, 0x25B6, 0x2713]
def make(src, dst, unis):
    f = TTFont(S + src)
    o = subset.Options(); o.flavor = "woff2"; o.layout_features = ["*"]; o.name_IDs = ["*"]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=unis); s.subset(f)
    f.flavor = "woff2"; f.save(O + dst); print(dst, os.path.getsize(O + dst))
for n in ["TitanOne-Regular", "BarlowSemiCondensed-Medium", "BarlowSemiCondensed-SemiBold", "BarlowSemiCondensed-Bold", "BarlowSemiCondensed-ExtraBold"]:
    make(n + ".ttf", n + ".woff2", latin)
for n in ["ShipporiMincho-Medium", "ShipporiMincho-Bold", "ShipporiMincho-ExtraBold", "YujiSyuku-Regular"]:
    make(n + ".ttf", n + "-kage.woff2", jp)
