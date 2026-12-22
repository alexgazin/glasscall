# The camera pictures for scripts/fxthumbs.mjs: the drawn portrait in a lit room (so that blur, colour, frames and mirrors have something to show).
#   python3 scripts/art/fxframe.py portrait.png out-dir          (needs Pillow, numpy, ffmpeg)
# room.y4m 16:9 | full.y4m 4:3, for effects that draw along the edges | side.y4m 4:3, she stands to one side (other.y4m: to the other), for mirrors | sway.y4m 16:9, she moves, for effects that answer to a movement
import math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out = Image.open(sys.argv[1]).convert('RGB'), sys.argv[2]; os.makedirs(out, exist_ok=True); S, H = 640, 720; bg = src.getpixel((8, 8)); p = src.resize((S, S), Image.LANCZOS)
# the person: what differs from the flat ground, with its holes (dark hair) filled
a = np.abs(np.asarray(src.filter(ImageFilter.GaussianBlur(1.2))).astype(int) - np.array(bg)).max(axis=2); m = Image.fromarray(((a > 20) * 255).astype('uint8'))
m = m.resize((S, S), Image.LANCZOS).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(7)).point(lambda v: 255 if v > 127 else 0)
ImageDraw.Draw(m).ellipse([214, 46, 470, 420], fill=255)   # (the parting is as dark as the ground)
for xy in ((0, 0), (S - 1, 0)): ImageDraw.floodfill(m, xy, 128)
m = m.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(1.3))
def room(W, windows):
    r = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(r)
    for y in range(H): d.line([(0, y), (W, y)], fill=tuple(int(c + k * (1 - y / H)) for c, k in zip(bg, (96, 66, 38))))
    for x0 in windows:
        for i in range(2):
            for j in range(3): d.rectangle([x0 + i * 72, 90 + j * 120, x0 + i * 72 + 62, 90 + j * 120 + 108], fill=(236, 176, 92))
    return r.filter(ImageFilter.GaussianBlur(1.5))
def person(r, x, dy=0, rot=0):
    r = r.copy(); q, k = (p, m) if not rot else (p.rotate(rot, Image.BICUBIC, center=(320, 500)), m.rotate(rot, Image.BICUBIC, center=(320, 500))); r.paste(q, (x, H - S + dy), k); return r
def video(name, frames, fps):
    w, h = frames[0].size; e = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', str(fps), '-i', '-', '-pix_fmt', 'yuv420p', f'{out}/{name}.y4m'], stdin=subprocess.PIPE)
    for f in frames: e.stdin.write(f.tobytes())
    e.stdin.close(); e.wait()
R = room(1280, (236, 906)); video('room', [person(R, 320)] * 15, 15)
video('full', [person(room(960, (50, 772)), 160)] * 15, 15); video('side', [person(room(960, (770,)), -10)] * 15, 15); video('other', [person(room(960, (50,)), 330)] * 15, 15)
video('sway', [person(R, 320 + round(80 * math.sin(i / 24 * 2 * math.pi)), 0, 7 * math.sin(i / 24 * 2 * math.pi + 0.9)) for i in range(24)], 24)
