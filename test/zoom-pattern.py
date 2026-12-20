# Makes the pattern the zoom test feeds the fake camera: luma grows left to right, chroma top to bottom, a bright square in the middle.
# usage: python3 test/zoom-pattern.py /tmp/claude-0/s/107279260170/scratchpad/zoom/grid.y4m
import sys, numpy as np
W, H = 1280, 720
x = np.linspace(0, 1, W)[None, :].repeat(H, 0)
Y = (40 + 170 * x).astype(np.uint8); Y[H // 2 - 8:H // 2 + 8, W // 2 - 8:W // 2 + 8] = 235
U = (64 + 128 * np.linspace(0, 1, H // 2)[:, None].repeat(W // 2, 1)).astype(np.uint8); V = np.full((H // 2, W // 2), 128, np.uint8)
fr = b'FRAME\n' + Y.tobytes() + U.tobytes() + V.tobytes()
with open(sys.argv[1], 'wb') as f:
    f.write(f'YUV4MPEG2 W{W} H{H} F30:1 Ip A1:1 C420jpeg\n'.encode())
    for _ in range(30): f.write(fr)
