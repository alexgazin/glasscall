# Draws our 27 reactions as a small colour font (sbix), so that an emoji typed in a field or inside a sentence looks like ours and not like the system's.
# python3 scripts/signs-font.py public/art.js scripts/art/reactions public/fonts/glass-signs-1.woff2 96   (needs fonttools, brotli, pillow; fonts are cached for a year: a new drawing needs a new file name)
import re,io,sys
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import newTable
from fontTools.ttLib.tables.sbixStrike import Strike
from fontTools.ttLib.tables.sbixGlyph import Glyph
from fontTools.pens.ttGlyphPen import TTGlyphPen
art,src,out=sys.argv[1:4]; PPEM=int(sys.argv[4]) if len(sys.argv)>4 else 96
pairs=[(m[1],m[2]) for m in re.finditer(r'(?:^|`)([a-z]+)\|([^|\n]+)\|',open(art).read(),re.M)]
import os; pairs=[(n,e) for n,e in pairs if os.path.exists(f'{src}/{n}.webp')]
pairs=list(dict(pairs).items()); U=1000; names=[n for n,_ in pairs]; order=['.notdef','vs16']+names
cmap={0xFE0F:'vs16'}; [cmap.__setitem__(ord(e[0]),n) for n,e in pairs]
fb=FontBuilder(U,isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
def box():
    p=TTGlyphPen(None); p.moveTo((60,-140)); p.lineTo((60,860)); p.lineTo((1060,860)); p.lineTo((1060,-140)); p.closePath(); return p.glyph()
fb.setupGlyf({g:(box() if g in names else TTGlyphPen(None).glyph()) for g in order})
fb.setupHorizontalMetrics({g:((1120,60) if g in names else (0,0)) for g in order})
fb.setupHorizontalHeader(ascent=900,descent=-200); fb.setupNameTable({'familyName':'Glass Signs','styleName':'Regular'})
fb.setupOS2(sTypoAscender=900,sTypoDescender=-200,usWinAscent=900,usWinDescent=200); fb.setupPost()
s=newTable('sbix'); s.version=1; s.flags=1; st=Strike(ppem=PPEM,resolution=72)
for g in order:
    if g in names:
        im=Image.open(f'{src}/{g}.webp').convert('RGBA'); im.thumbnail((PPEM,PPEM),Image.LANCZOS); c=Image.new('RGBA',(PPEM,PPEM)); c.paste(im,((PPEM-im.width)//2,(PPEM-im.height)//2))
        c=c.quantize(96,method=Image.Quantize.FASTOCTREE); b=io.BytesIO(); c.save(b,'PNG',optimize=True)
        st.glyphs[g]=Glyph(glyphName=g,graphicType='png ',imageData=b.getvalue(),originOffsetX=0,originOffsetY=0)
    else: st.glyphs[g]=Glyph(glyphName=g)
s.strikes={PPEM:st}; fb.font['sbix']=s; fb.font.flavor='woff2'; fb.save(out)
print(len(names),'signs',os.path.getsize(out),'bytes'); print(','.join('U+%X'%k for k in sorted(cmap)))
