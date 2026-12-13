"""Model photos for the class cards (Mini SUV and Space Bus slideshows).
Studio cut-outs on white: trimmed, enhanced, placed on a 1600x1050 white canvas with a soft
ground shadow. Photos with real backgrounds: enhanced and cropped to the card shape.
Usage: python3 scripts/process-models.py <uploads_dir>"""
import os, sys, cv2, numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import importlib.util
spec = importlib.util.spec_from_file_location('pi', os.path.join(os.path.dirname(__file__), 'process-images.py'))
sys.argv = sys.argv[:2]
pi = importlib.util.module_from_spec(spec); spec.loader.exec_module(pi)
W, H = 1600, 1050

def studio(name, rel, left_trim=0):
    img = cv2.imread(os.path.join(pi.UP, name), cv2.IMREAD_COLOR)[:, left_trim:]
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ys, xs = np.where(g < 240)
    img = img[max(ys.min() - 6, 0):ys.max() + 6, max(xs.min() - 6, 0):xs.max() + 6]
    img = pi.enhance(img)
    h, w = img.shape[:2]
    r = min(1360 / w, 860 / h)
    car = cv2.resize(img, (round(w * r), round(h * r)), interpolation=cv2.INTER_AREA)
    ch, cw = car.shape[:2]
    canvas = np.full((H, W, 3), 255, np.uint8)
    # soft ground shadow
    sh = np.zeros((H, W), np.float32)
    cx, base = W // 2, int(H * 0.86)
    cv2.ellipse(sh, (cx, base), (int(cw * 0.46), 26), 0, 0, 360, 1.0, -1)
    sh = cv2.GaussianBlur(sh, (0, 0), 22) * 0.28
    canvas = (canvas * (1 - sh[..., None])).astype(np.uint8)
    x, y = (W - cw) // 2, base - ch + 14
    roi = canvas[y:y + ch, x:x + cw]
    # keep shadow where the photo is pure white
    m = (cv2.cvtColor(car, cv2.COLOR_BGR2GRAY) > 248)[..., None]
    canvas[y:y + ch, x:x + cw] = np.where(m, np.minimum(roi, car), car)
    pi.save(canvas, rel)

def photo(name, rel, vb=0.55, whole=False):
    img = pi.enhance(cv2.imread(os.path.join(pi.UP, name), cv2.IMREAD_COLOR))
    pi.save(pi.fit_blur(img, W, H) if whole else pi.cover(img, W, H, vb=vb), rel)

studio('a2222a9c-image.png', 'models/toyota-venza')
studio('e2836a20-image.png', 'models/toyota-rav4', left_trim=6)
studio('eb252a47-image.png', 'models/honda-crv')
photo('afe0e610-image.png', 'models/hyundai-santa-fe')
studio('20c9a4a7-image.png', 'models/toyota-sienna')
studio('3373f965-image.png', 'models/honda-odyssey')
photo('fd9c21b3-image.png', 'models/kia-carnival')
photo('1c9d41b1-image.png', 'models/toyota-camry', whole=True)
studio('8f426289-image.png', 'models/honda-accord')
photo('90854f7a-image.png', 'models/hyundai-elantra', whole=True)
studio('ebf9cc07-image.png', 'models/honda-civic')
studio('a808f937-image.png', 'models/toyota-avalon')
photo('20598948-image.png', 'models/hyundai-sonata', whole=True)
