# Cinematic clips from still photos: eased camera move, zoom/speed blur at the edges,
# light sweep, optional rising bubbles, grain and vignette. 1280x720, 30 fps, 6 s.
import cv2, numpy as np, subprocess, os, sys
W, H, FPS, DUR = 1280, 720, 30, 6.0
N = int(FPS * DUR)
SRC = '/home/claude/lnk/public/assets/img'
OUT = '/home/claude/lnk/public/assets/video/scenes'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
grains = [cv2.GaussianBlur(rng.normal(0, 7, (H, W)).astype(np.float32), (0, 0), .6) for _ in range(6)]
grains = [np.clip(g + 128, 0, 255).astype(np.uint8) for g in grains]
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
vig = np.clip(1.08 - 0.42 * r ** 2, 0.55, 1.0)
vig3 = cv2.merge([vig] * 3)
edge = np.clip((r - 0.35) / 0.75, 0, 1); edge3 = cv2.merge([edge] * 3).astype(np.float32)
ease = lambda t: t * t * (3 - 2 * t)

def frame_at(img, t, cam):
    h, w = img.shape[:2]
    e = ease(t)
    z0, z1, x0, x1, y0, y1, r0, r1 = cam
    z = z0 + (z1 - z0) * e; cx = w * (0.5 + x0 + (x1 - x0) * e); cy = h * (0.5 + y0 + (y1 - y0) * e)
    rot = r0 + (r1 - r0) * e
    s = max(W / w, H / h) * z
    M = cv2.getRotationMatrix2D((cx, cy), rot, s)
    M[0, 2] += W / 2 - cx; M[1, 2] += H / 2 - cy
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

def render(name, src, cam, speed=0.0, sweep=None, bubbles=0, warm=0.0):
    img = cv2.imread(f'{SRC}/{src}.jpg')
    tmp = f'{OUT}/{name}.tmp.mp4'
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27', '-maxrate', '1500k', '-bufsize', '3000k', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp], stdin=subprocess.PIPE)
    bub = [(rng.uniform(0, W), rng.uniform(H * .2, H * 1.3), rng.uniform(4, 16), rng.uniform(40, 120), rng.uniform(0, 6.28)) for _ in range(bubbles)]
    for i in range(N):
        t = i / (N - 1)
        f = frame_at(img, t, cam)
        if speed:  # zoom blur toward the edges: feels like moving forward
            small = cv2.resize(f, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
            acc = small.astype(np.float32)
            for k in (1, 2, 3):
                sc = 1 + speed * k
                M = cv2.getRotationMatrix2D((W / 4, H / 4), 0, sc)
                acc += cv2.warpAffine(small, M, (W // 2, H // 2), borderMode=cv2.BORDER_REFLECT)
            blur = cv2.resize((acc / 4).astype(np.uint8), (W, H), interpolation=cv2.INTER_LINEAR)
            f = (f * (1 - edge3) + blur * edge3).astype(np.uint8)
        if sweep:  # soft light band sweeping across
            ang, strength, color = sweep
            pos = -0.4 + 1.8 * t
            d = (xx / W * np.cos(ang) + yy / H * np.sin(ang)) - pos
            band = np.exp(-(d / 0.16) ** 2) * (strength / 255.0)
            light = np.clip(cv2.merge([band * color[0], band * color[1], band * color[2]]), 0, 255).astype(np.uint8)
            f = cv2.add(f, light)
        if bubbles:
            ov = f.copy()
            for (bx, by, br, bv, ph) in bub:
                y = int((by - bv * t * DUR) % (H * 1.3)) - int(H * .15); x = int(bx + 10 * np.sin(ph + t * 6))
                cv2.circle(ov, (x, y), int(br), (255, 255, 255), 1, cv2.LINE_AA)
                cv2.circle(ov, (x - int(br * .35), y - int(br * .35)), max(1, int(br * .22)), (255, 255, 255), -1, cv2.LINE_AA)
            f = cv2.addWeighted(ov, 0.55, f, 0.45, 0)
        if warm:
            f = cv2.addWeighted(f, 1 - warm, np.full_like(f, (40, 120, 210)), warm, 0)
        f = (f * vig3).astype(np.uint8)
        g = grains[i % len(grains)]
        pass
        p.stdin.write(f.tobytes())
    p.stdin.close(); p.wait()
    if p.returncode == 0: os.replace(tmp, f'{OUT}/{name}.mp4')
    cv2.imwrite(f'{OUT}/{name}-poster.jpg', cv2.resize(frame_at(img, 0, cam), (960, 540), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 78])

JOBS = {
  # name: (photo, (zoom0, zoom1, x0, x1, y0, y1, rot0, rot1), speed, sweep(angle, strength, BGR), bubbles, warm)
  'freight':   ('services/freight-highway', (1.0, 1.15, -0.06, 0.01, 0.02, 0.03, -0.3, 0.3), 0.018, (0.4, 55, (120, 200, 255)), 0, 0.03),
  'luxury':    ('services/luxury-bentley',  (1.30, 1.06, -0.05, 0.03, 0.03, 0.02, 0.5, -0.2), 0.0, (0.2, 70, (140, 210, 255)), 0, 0.04),
  'detailing': ('services/detailing-foam',  (1.04, 1.18, 0.03, -0.03, 0.0, -0.02, 0, 0), 0.0, (1.1, 45, (255, 245, 235)), 38, 0.0),
  'spacebus':  ('fleet/family',             (1.18, 1.18, 0.07, -0.06, 0.03, 0.03, 0, 0), 0.010, (0.3, 60, (110, 190, 255)), 0, 0.03),
  'supply':    ('services/supply-dock',     (1.02, 1.2, -0.02, 0.03, 0.0, 0.03, 0.3, -0.3), 0.012, (0.6, 40, (210, 220, 255)), 0, 0.0),
}
only = sys.argv[1:]
for k, (src, cam, sp, sw, bu, wa) in JOBS.items():
    if only and k not in only: continue
    render(k, src, cam, sp, sw, bu, wa); print('done', k)
