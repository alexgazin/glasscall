"""python3 scripts/appicon.py  — the sign of the site: one light seen from two places at once, low over my window and high over yours. Needs Pillow.
Writes public/icon*.png, apple-touch-icon.png, badge-96.png, icon.svg, emblem.svg and the start pictures of the Home Screen app, public/splash/*.png (the names in public/index.html stay as they are; only iOS reads them).
The start picture is the plain night with the sign in the middle, exactly as large as body::before in styles.css draws it in the first frame of the page."""
import glob, os
from PIL import Image, ImageDraw
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public'))
NIGHT, DAY, LAMP, EMBER = '#00304f', '#97d6ff', '#ffd79d', '#ff7a1f'
R, STEP = .27, .085   # the radius of the light and how far each half stands from the middle, in parts of the side


def halves(d, cx, cy, s, left, right):
    r, q = R * s, STEP * s
    d.pieslice([cx - r, cy + q - r, cx + r, cy + q + r], 90, 270, fill=left)
    d.pieslice([cx - r, cy - q - r, cx + r, cy - q + r], 270, 90, fill=right)


def icon(n, scale=1.0):
    k = 8 if n < 200 else 4; N = n * k; im = Image.new('RGB', (N, N), NIGHT); d = ImageDraw.Draw(im)
    d.rectangle([N // 2, 0, N, N], fill=DAY); halves(d, N / 2 - .5, N / 2 - .5, N * scale, LAMP, EMBER); return im.resize((n, n), Image.LANCZOS)


for name, n, k in [('icon-512', 512, 1.12), ('icon-192', 192, 1.12), ('icon-32', 32, 1.3), ('apple-touch-icon', 180, 1.12), ('icon-maskable-512', 512, .95), ('icon-maskable-192', 192, .95)]:
    icon(n, k).save(name + '.png', optimize=True)
b = Image.new('L', (768, 768), 0); halves(ImageDraw.Draw(b), 383.5, 383.5, 768 * 1.35, 255, 255); b = b.resize((96, 96), Image.LANCZOS)
Image.merge('RGBA', [Image.new('L', (96, 96), 255)] * 3 + [b]).save('badge-96.png', optimize=True)


def svg(s, extra, k):
    r, q, c = R * k * s, STEP * k * s, s / 2
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s} {s}">{extra}<path fill="{LAMP}" d="M{c:g} {c + q - r:.1f}a{r:.1f} {r:.1f} 0 0 0 0 {2 * r:.1f}z"/><path fill="{EMBER}" d="M{c:g} {c - q - r:.1f}a{r:.1f} {r:.1f} 0 0 1 0 {2 * r:.1f}z"/></svg>\n'


open('icon.svg', 'w').write(svg(512, f'<path fill="{NIGHT}" d="M0 0h256v512H0z"/><path fill="{DAY}" d="M256 0h256v512H256z"/>', 1.12))
open('emblem.svg', 'w').write(svg(320, '', 1))
for f in glob.glob('splash/*.png'):
    w, h = map(int, os.path.basename(f)[:-4].split('x')); short = min(w, h); dpr = 3 if short in (1320, 1260, 1206, 1290, 1179, 1284, 1170, 1125, 1242) else 2
    s = min(.62 * short, 320 * dpr); im = Image.new('RGB', (w, h), NIGHT); m = int(s) + 4; t = Image.new('RGB', (m * 4, m * 4), NIGHT)
    halves(ImageDraw.Draw(t), m * 2 - .5, m * 2 - .5, s * 4, LAMP, EMBER); t = t.resize((m, m), Image.LANCZOS); im.paste(t, ((w - m) // 2, (h - m) // 2)); im.quantize(32, dither=Image.Dither.NONE).save(f, optimize=True)
