"""Draws every test file once. The results are checked in, so nobody needs to run this again.
   python3 lab/collector/make/files.py      needs Pillow, numpy, pillow-heif and ffmpeg"""
import io, math, os, struct, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), '..', 'files')
os.makedirs(os.path.join(OUT, 'thumb'), exist_ok=True)
path = lambda *p: os.path.join(OUT, *p)


def ridge(x, seed, rough):
    r, y = np.random.default_rng(seed), np.zeros_like(x)
    for i in range(1, 9):
        y += np.sin(x * 2 ** i * 0.9 + r.uniform(0, 7)) * rough ** i
    return y


def landscape(w, h, seed, sky=((34, 24, 84), (255, 150, 96)), layers=7, sun=True):
    """Sky, sun and layered hills with leaves of grass: smooth areas and fine detail in one picture."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x /= w; y /= h
    t = np.clip(y / 0.75, 0, 1)[..., None]
    img = np.array(sky[0], np.float32) * (1 - t) + np.array(sky[1], np.float32) * t
    if sun:
        sx, sy = r.uniform(0.25, 0.75), r.uniform(0.3, 0.45)
        d = np.hypot((x - sx) * w / h, y - sy)
        img += (np.exp(-d * 5) * 90)[..., None] * np.array((1, 0.8, 0.5), np.float32)
        img = np.where((d < 0.085)[..., None], np.array((255, 236, 190), np.float32), img)
    base = np.array(sky[1], np.float32)
    dark = np.array([c * 0.16 for c in sky[0]], np.float32) + np.array((4, 14, 18), np.float32)
    for i in range(layers):
        f = (i + 1) / layers
        line = 0.45 + 0.5 * f ** 1.2 + ridge(x[0], seed * 50 + i, 0.52) * (0.05 + 0.03 * f)
        grass = np.repeat(r.normal(0, 0.004 * f, w // max(1, int(w / 1300)) + 1), max(1, int(w / 1300)))[:w]
        inside = y > (line + grass)[None, :]
        color = base * (1 - f) * 0.75 + dark * f + r.uniform(-6, 6, 3)
        shade = 1 + 0.35 * (y - line[None, :])
        img = np.where(inside[..., None], color * shade[..., None], img)
    return np.clip(img, 0, 255)


def big():
    a = landscape(4000, 3000, 11)
    a += np.random.default_rng(1).normal(0, 6.5, a.shape[:2])[..., None]  # film grain: as heavy to decode as a real photo
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(5)
    for _ in range(900):
        x, y, s = r.uniform(0, 4000), r.uniform(0, 1100), r.uniform(0.8, 3.2)
        d.ellipse((x - s, y - s, x + s, y + s), fill=(255, 244, 226))
    im.save(path('big.jpg'), quality=86, subsampling=0, optimize=True)


def thumbs():
    import colorsys
    for n in range(100):
        h = n / 100
        c = lambda dh, s, v: tuple(int(255 * k) for k in colorsys.hsv_to_rgb((h + dh) % 1, s, v))
        im = Image.fromarray(landscape(300, 300, 100 + n, (c(0, 0.7, 0.4), c(0.12, 0.55, 1)), 5).astype(np.uint8))
        d = ImageDraw.Draw(im)
        d.text((14, 8), str(n), font=ImageFont.load_default(56), fill=(255, 255, 255))
        im.save(path('thumb', f'{n}.jpg'), quality=80)


def rings():
    n = 1600
    y, x = np.mgrid[0:n, 0:n] - n / 2 + 0.5
    v = 0.5 + 0.5 * np.cos(np.pi * (x * x + y * y) / n)  # one ring per 2 pixels at the edge
    Image.fromarray((np.round(v * 31) * 255 / 31).astype(np.uint8)).quantize(32).save(path('rings.png'), optimize=True)


def ramp():
    w, h = 1200, 300
    a, b = np.array((0x0B, 0x10, 0x26)), np.array((0x5B, 0x3D, 0xF5))
    t = (np.arange(w) / (w - 1))[None, :, None]
    noise = np.random.default_rng(3).uniform(-0.5, 0.5, (h, w, 3))
    Image.fromarray(np.clip(np.round(a + (b - a) * t + noise), 0, 255).astype(np.uint8)).save(path('ramp.png'), optimize=True)


# ── Display P3 ──
def curve(v): return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
def uncurve(v): return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - 0.055)


def to_xyz(primaries, white=(0.3127, 0.3290)):
    p = np.array([[x / y, 1, (1 - x - y) / y] for x, y in primaries]).T
    w = np.array([white[0] / white[1], 1, (1 - white[0] - white[1]) / white[1]])
    return p * np.linalg.solve(p, w), w


P3, WHITE = to_xyz([(0.680, 0.320), (0.265, 0.690), (0.150, 0.060)])
SRGB, _ = to_xyz([(0.64, 0.33), (0.30, 0.60), (0.15, 0.06)])


def p3_profile():
    """A minimal ICC v4 display profile: P3 primaries, D65 white moved to D50 (Bradford), sRGB curve."""
    brad = np.array([[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]])
    d50 = np.array([0.9642, 1, 0.8249])
    adapt = np.linalg.inv(brad) @ np.diag((brad @ d50) / (brad @ WHITE)) @ brad
    s15 = lambda *v: b''.join(struct.pack('>i', round(float(k) * 65536)) for k in v)
    xyz = lambda v: b'XYZ \0\0\0\0' + s15(*v)
    text = lambda s: b'mluc' + struct.pack('>IIIHHII', 0, 1, 12, 0x656E, 0x5553, len(s) * 2, 28) + s.encode('utf-16-be')
    para = b'para\0\0\0\0' + struct.pack('>HH', 3, 0) + s15(2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045)
    m = adapt @ P3
    tags = [(b'desc', text('Display P3')), (b'cprt', text('Public domain')), (b'wtpt', xyz(d50)), (b'rXYZ', xyz(m[:, 0])),
            (b'gXYZ', xyz(m[:, 1])), (b'bXYZ', xyz(m[:, 2])), (b'rTRC', para), (b'gTRC', para), (b'bTRC', para),
            (b'chad', b'sf32\0\0\0\0' + s15(*adapt.flatten()))]
    body, table, at = b'', struct.pack('>I', len(tags)), 128 + 4 + 12 * len(tags)
    for name, data in tags:
        data += b'\0' * (-len(data) % 4)
        table += name + struct.pack('>II', at + len(body), len(data)); body += data
    size = 128 + len(table) + len(body)
    head = struct.pack('>I4sI4s4s4s6H4s4sI4s4sQI', size, b'\0\0\0\0', 0x04000000, b'mntr', b'RGB ', b'XYZ ',
                       2026, 12, 26, 0, 0, 0, b'acsp', b'\0\0\0\0', 0, b'\0\0\0\0', b'\0\0\0\0', 0, 0) + s15(*d50)
    return (head + b'\0' * (128 - len(head))) + table + body


def p3():
    # The ground is sRGB's red written in P3 numbers, the logo is P3's own red. Cut down to sRGB both are the same.
    ground = uncurve(np.linalg.solve(P3, SRGB @ np.array([1, 0, 0])))
    a = np.empty((400, 800, 3)); a[:] = ground
    y, x = np.mgrid[0:400, 0:800]
    d = np.hypot(x - 400, y - 200)
    logo = (d < 150) & (d > 112) | (d < 62) | (np.abs(np.abs(x - 400) - 262) < 24) & (np.abs(y - 200) < 150)
    a[logo] = (1, 0, 0)
    prof = p3_profile()
    Image.fromarray(np.round(a * 255).astype(np.uint8)).save(path('p3.png'), icc_profile=prof, optimize=True)
    from PIL import ImageCms
    back = ImageCms.profileToProfile(Image.open(path('p3.png')), ImageCms.ImageCmsProfile(io.BytesIO(prof)), ImageCms.createProfile('sRGB'), renderingIntent=1)
    b = np.asarray(back).astype(int)
    assert np.abs(b - (255, 0, 0)).max() <= 2, ('the logo shows in sRGB', b.reshape(-1, 3).min(0), b.reshape(-1, 3).max(0))


# ── The same badge in every format, with the format's name on it ──
def badge(name, back):
    im = Image.new('RGBA', (600, 400), back)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 40, 560, 360), 60, fill=(91, 61, 245, 255))
    d.ellipse((380, 90, 500, 210), fill=(255, 176, 32, 255))
    d.polygon([(90, 320), (230, 150), (370, 320)], fill=(24, 200, 150, 255))
    d.text((80, 60), name, font=ImageFont.load_default(72), fill=(255, 255, 255, 255))
    return im


def formats():
    ground = (240, 240, 246, 255)
    badge('JPEG', ground).convert('RGB').save(path('sample.jpg'), quality=88)
    a = badge('PNG', (0, 0, 0, 0)); d = ImageDraw.Draw(a)
    d.rectangle((420, 240, 520, 320), fill=(0, 0, 0, 0)); a.save(path('sample.png'), optimize=True)
    badge('WebP', (0, 0, 0, 0)).save(path('sample.webp'), quality=88)
    badge('AVIF', ground).convert('RGB').save(path('sample.avif'), quality=75)
    import pillow_heif
    pillow_heif.register_heif_opener()
    badge('HEIC', ground).convert('RGB').save(path('sample.heic'), quality=80)
    frames = []
    for i in range(12):
        f = badge('GIF', ground).convert('RGB'); d = ImageDraw.Draw(f)
        t = i / 12 * math.tau; x, y = 430 + 60 * math.cos(t), 270 + 40 * math.sin(t)
        d.ellipse((x - 26, y - 26, x + 26, y + 26), fill=(255, 90, 42)); frames.append(f.quantize(32))
    frames[0].save(path('sample.gif'), save_all=True, append_images=frames[1:], duration=80, loop=0, optimize=True)
    with open(path('sample.svg'), 'w') as f:
        f.write('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect x="40" y="40" width="520" height="320" rx="60" fill="#5b3df5"/><circle cx="440" cy="150" r="60" fill="#ffb020"/><path d="M90 320 230 150l140 170z" fill="#18c896"/><path d="M130 72q-34 0-34 22t30 24 30 24-34 22q-22 0-34-14M176 74l28 88 28-88M322 88q-14-16-34-16-40 0-40 46t40 46q22 0 34-14v-28h-30" fill="none" stroke="#fff" stroke-width="11"/></svg>\n')


def clip():
    w, h, fps, secs = 640, 360, 30, 4
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', str(fps), '-i', '-',
                           '-c:v', 'libx264', '-profile:v', 'main', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path('clip.mp4')], stdin=subprocess.PIPE)
    ground = Image.fromarray(landscape(w, h, 23).astype(np.uint8))
    font = ImageFont.load_default(40)
    for i in range(fps * secs):
        f = ground.copy(); d = ImageDraw.Draw(f); t = i / (fps * secs) * math.tau
        x, y = w / 2 + 200 * math.cos(t), h / 2 + 90 * math.sin(2 * t)
        d.ellipse((x - 34, y - 34, x + 34, y + 34), fill=(91, 61, 245))
        d.text((20, 14), f'{i / fps:.2f} s', font=font, fill=(255, 255, 255))
        ff.stdin.write(f.tobytes())
    ff.stdin.close()
    if ff.wait(): sys.exit('ffmpeg failed')


for make in [globals()[n] for n in sys.argv[1:]] or [big, thumbs, rings, ramp, p3, formats, clip]:
    make(); print(make.__name__)
