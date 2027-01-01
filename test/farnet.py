# A piece of internet between two houses and a server: packets of three tun devices, late by what the way costs, through a queue, and with a network that cuts ways.  (farnet.mjs starts it)
#   python3 -I farnet.py <cut> ...   cut: none | flow (every UDP way of house B is dead from its 5th to its 15th second; those that begin after the first cut hold) | udp (once, all UDP of house B for 8 s, 6 s after its first big packets) | direct (the same, only between the houses)
import os, sys, time, struct, fcntl, select, heapq, subprocess as sp
CUT = sys.argv[1]; P = 'gf'; NET = {'a': ('10.71.1.2', 0.040), 'b': ('10.71.2.2', 0.115), 'i': ('10.71.9.1', 0.0)}; MBIT = float(os.environ.get('MBIT', '40')) * 1e6; QUEUE = 0.3
def sh(c): sp.run(c, shell=True, check=True)
fds = {}
for k, (ip, _) in NET.items():
    fd = os.open('/dev/net/tun', os.O_RDWR | os.O_NONBLOCK); fcntl.ioctl(fd, 0x400454CA, struct.pack('16sH', (P + k).encode(), 0x1001)); fds[k] = fd; n = f'ip netns exec {P}{k} ' if k != 'i' else ''
    if k != 'i': sh(f'ip netns add {P}{k}; ip link set {P}{k} netns {P}{k}; {n}ip link set lo up')
    sh(f'{n}ip addr add {ip}/16 dev {P}{k}; {n}ip link set {P}{k} mtu 1400 up' + (f'; {n}ip route add default dev {P}{k}' if k != 'i' else ''))
print('ready', flush=True); who = {bytes(map(int, ip.split('.'))): k for k, (ip, _) in NET.items()}; fly = []; n = 0; free = {}; born = {}; first = None; cutAt = None; said = {}
def dead(k, d, src, dst, m, now):
    global first, cutAt
    if CUT == 'none' or m[9] != 17 or 'b' not in (k, d): return False
    if CUT in ('udp', 'direct'):
        if len(m) > 900 and first is None: first = now; print(f'{time.time():.2f} the first big packets', flush=True)
        if first is None or not 6 < now - first < 14 or (CUT == 'direct' and 'i' in (k, d)): return False
        if cutAt is None: cutAt = now; print(f'{time.time():.2f} cut', flush=True)
        return True
    h = (m[0] & 15) * 4; sp_, dp = struct.unpack('!HH', m[h:h + 4]); w = tuple(sorted([(src, sp_), (dst, dp)])); t = born.setdefault(w, now)
    if not 5 < now - t < 15 or (cutAt is not None and t > cutAt): return False
    if cutAt is None: cutAt = now
    if w not in said and len(m) > 200: said[w] = 1; print(f'{time.time():.2f} cut: {k}>{d}', flush=True)
    return True
while True:
    now = time.monotonic(); wait = max(0, min(0.05, fly[0][0] - now)) if fly else 0.05
    for fd in select.select(list(fds.values()), [], [], wait)[0]:
        for _ in range(64):
            try: m = os.read(fd, 2000)
            except BlockingIOError: break
            if m[0] >> 4 != 4: continue
            k = next(x for x, y in fds.items() if y == fd); src, dst = m[12:16], m[16:20]; d = who.get(dst); now = time.monotonic()
            if d is None or dead(k, d, src, dst, m, now): continue
            t = now
            for q in ((k, 0), (d, 1)): # up its own line, down the other's
                if q[0] == 'i': continue
                f = max(free.get(q, 0), t)
                if f - t > QUEUE: t = None; break
                free[q] = f + len(m) * 8 / MBIT; t = free[q]
            if t is not None: n += 1; heapq.heappush(fly, (t + NET[k][1] + NET[d][1], n, d, m))
    now = time.monotonic()
    while fly and fly[0][0] <= now:
        _, _, d, m = heapq.heappop(fly)
        try: os.write(fds[d], m)
        except OSError: pass
