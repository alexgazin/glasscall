# The canonical face of MediaPipe (468 points, 898 triangles; Apache 2.0) taken out of the model we already serve and packed into public/fxlib/facemesh.js for the moulded faces (public/fxlib/mold.js).
#   python3 scripts/facemesh.py
import base64, struct, zipfile
task = zipfile.ZipFile('public/models/face_landmarker.task'); d = task.read(next(n for n in task.namelist() if 'geometry' in n))
def vint(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 127) << s; s += 7
        if c < 128: return r, i
def walk(b):   # the wire format of a protobuf message: (field, value)
    i, out = 0, []
    while i < len(b):
        k, i = vint(b, i); w = k & 7
        if w == 0: v, i = vint(b, i)
        elif w == 5: v = struct.unpack('<f', b[i:i + 4])[0]; i += 4
        elif w == 2: n, i = vint(b, i); v = b[i:i + n]; i += n
        else: raise SystemExit('wire type %d' % w)
        out.append((k >> 3, v))
    return out
mesh = walk(next(v for f, v in walk(d) if f == 1)); fl = [v for f, v in mesh if f == 3]; ix = [v for f, v in mesh if f == 4]; assert len(fl) == 468 * 5 and len(ix) == 898 * 3
pts = b''.join(struct.pack('<5h', *(round(c * k) for c, k in zip(fl[i * 5:i * 5 + 5], (2000, 2000, 2000, 30000, 30000)))) for i in range(468)); tri = struct.pack('<%dH' % len(ix), *ix)
js = f"""// Made by scripts/facemesh.py: the canonical face of MediaPipe (Apache 2.0). x to the right, y up, z towards the camera, about a centimetre each; u, v is its unfolded skin.
const PTS = '{base64.b64encode(pts).decode()}';
const TRI = '{base64.b64encode(tri).decode()}';
const raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
export const points = () => new Int16Array(raw(PTS)), triangles = () => new Uint16Array(raw(TRI)); // [x*2000, y*2000, z*2000, u*30000, v*30000] a point
"""
open('public/fxlib/facemesh.js', 'w').write(js); print(len(js), 'bytes')
