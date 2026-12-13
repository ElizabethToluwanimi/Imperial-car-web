"""Enhance and export the client-supplied photos used on the website.

Pipeline per photo: crop away screenshot frames -> light denoise -> 2x Lanczos upscale
-> gentle local-contrast boost (CLAHE on lightness) -> unsharp mask -> JPEG q90,
plus a 640px version for phones.  Usage:  python3 scripts/process-images.py <uploads_dir>
Note: this improves clarity, but it cannot invent detail. Original camera files look best.
"""
import os, sys
import cv2
import numpy as np

UP = sys.argv[1] if len(sys.argv) > 1 else '/mnt/user-data/uploads'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'img')
MAXW = 2000


def autobox(img, thr=9, inset=8):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(float)
    cols = np.where(g.std(axis=0) > thr)[0]
    rows = np.where(g.std(axis=1) > thr)[0]
    return (cols[0] + inset, rows[0] + inset, cols[-1] - inset, rows[-1] - inset)


def enhance(img, scale=2.0):
    img = cv2.fastNlMeansDenoisingColored(img, None, 3, 3, 7, 21)
    h, w = img.shape[:2]
    s = min(scale, MAXW / w)
    img = cv2.resize(img, (round(w * s), round(h * s)), interpolation=cv2.INTER_LANCZOS4)
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    l = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8)).apply(l)
    img = cv2.cvtColor(cv2.merge((l, a, b)), cv2.COLOR_LAB2BGR)
    blur = cv2.GaussianBlur(img, (0, 0), 1.6)
    return cv2.addWeighted(img, 1.65, blur, -0.65, 0)


def cover(img, W, H, vb=0.5, hb=0.5):
    h, w = img.shape[:2]
    r = max(W / w, H / h)
    img = cv2.resize(img, (round(w * r) + 1, round(h * r) + 1), interpolation=cv2.INTER_LANCZOS4)
    h, w = img.shape[:2]
    x, y = int((w - W) * hb), int((h - H) * vb)
    return img[y:y + H, x:x + W]


def pad_to(img, W, H):
    """Fit the whole image into W x H, extending the top and bottom edge colours."""
    h, w = img.shape[:2]
    r = W / w
    img = cv2.resize(img, (W, round(h * r)), interpolation=cv2.INTER_LANCZOS4)
    h = img.shape[0]
    if h >= H:
        return cover(img, W, H)
    top = (H - h) // 2
    return cv2.copyMakeBorder(img, top, H - h - top, 0, 0, cv2.BORDER_REPLICATE)


def fit_blur(img, W, H):
    """Fit the whole (wide) image into W x H over a soft blurred fill of itself."""
    bg = cv2.GaussianBlur(cover(img, W, H), (0, 0), 28)
    bg = cv2.addWeighted(bg, 0.85, np.zeros_like(bg), 0, 0)
    h, w = img.shape[:2]
    r = min(W / w, H / h)
    fg = cv2.resize(img, (round(w * r), round(h * r)), interpolation=cv2.INTER_LANCZOS4)
    fh, fw = fg.shape[:2]
    y, x = (H - fh) // 2, (W - fw) // 2
    mask = np.zeros((fh, fw), np.float32); f = 40
    mask[:, :] = 1
    for i in range(f):
        a = (i + 1) / f
        mask[i, :] = np.minimum(mask[i, :], a); mask[fh - 1 - i, :] = np.minimum(mask[fh - 1 - i, :], a)
    roi = bg[y:y + fh, x:x + fw].astype(np.float32)
    bg[y:y + fh, x:x + fw] = (fg * mask[..., None] + roi * (1 - mask[..., None])).astype(np.uint8)
    return bg


def save(img, rel):
    path = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    cv2.imwrite(path + '.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 90, cv2.IMWRITE_JPEG_PROGRESSIVE, 1, cv2.IMWRITE_JPEG_OPTIMIZE, 1])
    h, w = img.shape[:2]
    small = cv2.resize(img, (640, round(h * 640 / w)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(path + '-640.jpg', small, [cv2.IMWRITE_JPEG_QUALITY, 86, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    print(f'{rel}: {w}x{h}')


def load(name, box=None, inset=8):
    img = cv2.imread(os.path.join(UP, name), cv2.IMREAD_COLOR)
    if box == 'auto':
        box = autobox(img, inset=inset)
    if box:
        x0, y0, x1, y1 = box
        img = img[y0:y1, x0:x1]
    return img


CARD_W, CARD_H = 1600, 1050   # fleet card ratio (about 16:10.5)

# Fleet / vehicle cards
save(pad_to(enhance(load('abac2780-image.jpg')), CARD_W, CARD_H), 'fleet/economy')            # Honda Civic
save(cover(enhance(load('b307843f-image.jpg')), CARD_W, CARD_H, vb=0.55), 'fleet/suv')        # Mitsubishi
save(cover(enhance(load('b9773f74-image.png', 'auto', 6)), CARD_W, CARD_H, vb=0.6), 'fleet/rav4')            # Toyota RAV4
save(cover(enhance(load('8206d6bc-image.png', 'auto', 6)), CARD_W, CARD_H, vb=0.55), 'fleet/family')         # Sienna (white)
save(fit_blur(enhance(load('897a1ee4-image.png', 'auto', 6)), CARD_W, CARD_H), 'fleet/family-grey')     # Sienna (grey)
save(cover(enhance(load('687b29c8-image.png', 'auto', 6)), CARD_W, CARD_H, vb=0.6), 'fleet/commercial-bus')  # Foton buses

# Service, page-header and gallery photos
save(enhance(load('04d1ae66-image.png', (92, 44, 1180, 646))), 'services/detailing-foam')
save(enhance(load('8e8e3ed4-image.png', (34, 12, 955, 608))), 'services/detailing-team')
save(enhance(load('306178f0-image.png', (8, 16, 730, 630))), 'services/freight-truck')
save(enhance(load('4e9acf18-image.png', (0, 6, 798, 537))), 'services/luxury-bentley')
save(enhance(load('ce547bef-image.png', (6, 4, 634, 519))), 'services/executive-lincoln')
save(enhance(load('443ea2a1-image.png', (24, 4, 740, 584))), 'services/hiring-bmw')
save(enhance(load('55771aac-image.png', 'auto', 10)), 'services/supply-dock')
save(enhance(load('eb246ffb-image.png', 'auto', 10)), 'services/supply-dock-2')
save(enhance(load('c573a451-image.png', 'auto', 10)), 'services/freight-highway')
save(enhance(load('534169cb-image.png', 'auto', 10)), 'services/detailing-interior')
save(enhance(load('9ecff922-image.png', 'auto', 10)), 'services/detailing-exterior')
save(enhance(load('c4a3ebb9-image.png', 'auto', 8)), 'services/detailing-gwagon')
save(enhance(load('908a3f71-image.png', 'auto', 8)), 'services/detailing-carpet')
save(enhance(load('308a927a-image.png', 'auto', 8)), 'services/detailing-seat')

# Brand flyer (homepage 'Who we are'): enhanced, not cropped
save(enhance(load('77da2c5a-image.jpg')), 'services/brand-flyer')
