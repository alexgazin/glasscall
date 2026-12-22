#!/usr/bin/env python3
"""The figures of every running clock and count ("Glass Figures"): cut from Onest 500 (OFL, renamed as the licence asks), all ten of one width, a foot under the 1 so that it fills its place, a smaller colon raised to the middle of the figures.
   python3 scripts/figures.py  (needs fonttools and brotli) writes the font into the @font-face of public/styles.css as data: about 1 KB, so a clock never changes its letters while it runs."""
import base64, io, os, re
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
F = instantiateVariableFont(TTFont(R + '/fonts/onest-latin-wght.woff2'), {'wght': 500}); gs = F.getGlyphSet(); cm = F.getBestCmap(); upm = F['head'].unitsPerEm; k = upm / 1000
def box(g): p = BoundsPen(gs); gs[g].draw(p); return p.bounds
D = [cm[ord(c)] for c in '0123456789']; H = box(D[1])[3]; wide = max(box(g)[2] - box(g)[0] for g in D); W = round(wide + 62 * k)
out, adv = {'.notdef': TTGlyphPen(None).glyph()}, {'.notdef': (W, 0)}
def rect(p, x0, y0, x1, y1): p.moveTo((round(x0), round(y0))); p.lineTo((round(x0), round(y1))); p.lineTo((round(x1), round(y1))); p.lineTo((round(x1), round(y0))); p.closePath()
for i, g in enumerate(D):
    x0, y0, x1, y1 = box(g); p = TTGlyphPen(None); dx = (W - (x1 - x0)) / 2 - x0; t = 74 * k
    if i == 1:   # the stem stands in the middle of its foot
        stem = 88 * k; dx = W / 2 + stem / 2 + 14 * k - x1; rect(p, W / 2 - 178 * k, 0, W / 2 + 192 * k, t)
    gs[g].draw(TransformPen(p, (1, 0, 0, 1, round(dx), 0))); out['d%d' % i] = p.glyph(); adv['d%d' % i] = (W, 0)
p = TTGlyphPen(None); cw = round(250 * k); r = 56 * k   # the colon: two small gems
for y in (H * .5 - 142 * k, H * .5 + 142 * k): p.moveTo((round(cw / 2), round(y + r * 1.25))); p.lineTo((round(cw / 2 + r * 1.25), round(y))); p.lineTo((round(cw / 2), round(y - r * 1.25))); p.lineTo((round(cw / 2 - r * 1.25), round(y))); p.closePath()
out['colon'] = p.glyph(); adv['colon'] = (cw, 0)
B = FontBuilder(upm, isTTF=True); B.setupGlyphOrder(list(out)); B.setupCharacterMap({**{48 + i: 'd%d' % i for i in range(10)}, 58: 'colon'}); B.setupGlyf(out)
g = B.font['glyf']; B.setupHorizontalMetrics({n: (adv[n][0], getattr(g[n], 'xMin', 0) if g[n].numberOfContours else 0) for n in out})
h = F['hhea']; B.setupHorizontalHeader(ascent=h.ascent, descent=h.descent, lineGap=h.lineGap); B.setupNameTable({'familyName': 'Glass Figures', 'styleName': 'Regular'}); o = F['OS/2']; B.setupOS2(sTypoAscender=o.sTypoAscender, sTypoDescender=o.sTypoDescender, sTypoLineGap=o.sTypoLineGap, usWinAscent=o.usWinAscent, usWinDescent=o.usWinDescent, fsSelection=o.fsSelection); B.setupPost(keepGlyphNames=False)
b = io.BytesIO(); B.font.flavor = 'woff2'; B.font.save(b); d = base64.b64encode(b.getvalue()).decode()
css = open(R + '/styles.css').read(); line = '@font-face{font-family:"Glass Figures";src:url("data:font/woff2;base64,%s") format("woff2");font-weight:100 900;font-style:normal;unicode-range:U+0030-003A}   /* scripts/figures.py */' % d
css, n = re.subn(r'@font-face\{font-family:"Glass Figures".*', line, css)
if not n: a = '/* metric-matched fallbacks'; assert a in css; css = css.replace(a, line + '\n' + a, 1)
open(R + '/styles.css', 'w').write(css); print(len(b.getvalue()), 'bytes, width', W, 'colon', cw, 'height', H)
