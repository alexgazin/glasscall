#!/usr/bin/env python3
"""A cut of the display serif for small sizes ("Glass Serif Text"), as printers had one for every size: the same letters and widths as Noto Serif Display 400 (OFL), but the hairlines are three times as strong while the stems hardly grow. On an ordinary (1x) screen the thin strokes of the display cut vanish under 24 px, at any of its weights.
   python3 scripts/serif-text.py   (needs fonttools and brotli) writes public/fonts/glass-serif-text-{cyrillic,latin}-1.woff2; fonts are cached for a year: a new drawing needs a new number."""
import math, os
from fontTools.ttLib import TTFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'fonts') + os.sep
DY, DX = 13, 5   # how far an outline moves outwards, across lying strokes and across upright ones (of 1000)
def side(p, q): l = math.hypot(q[0] - p[0], q[1] - p[1]) or 1; return -(q[1] - p[1]) / l, (q[0] - p[0]) / l
for s in ('cyrillic', 'latin'):
    F = TTFont(R + f'noto-serif-display-{s}-400.woff2'); g = F['glyf']
    for n in F.getGlyphOrder():
        G = g[n]
        if G.numberOfContours <= 0: continue
        c = G.coordinates; new = list(c); st = 0
        for e in G.endPtsOfContours:
            P = [c[i] for i in range(st, e + 1)]; N = len(P)
            for i in range(N):
                j = k = 1
                while j < N and P[i - j] == P[i]: j += 1
                while k < N and P[(i + k) % N] == P[i]: k += 1
                a, b = side(P[i - j], P[i]), side(P[i], P[(i + k) % N]); q = max(1 + a[0] * b[0] + a[1] * b[1], .35)
                new[st + i] = (round(P[i][0] + (a[0] + b[0]) / q * DX), round(P[i][1] + (a[1] + b[1]) / q * DY))
            st = e + 1
        for i, p in enumerate(new): c[i] = p
        G.recalcBounds(g); F['hmtx'][n] = (F['hmtx'][n][0], G.xMin)
    for r in F['name'].names:
        if r.nameID in (1, 3, 4, 16): r.string = 'Glass Serif Text'
        elif r.nameID == 6: r.string = 'GlassSerifText-Regular'
    F.flavor = 'woff2'; f = R + f'glass-serif-text-{s}-1.woff2'; F.save(f); print(f, os.path.getsize(f))
