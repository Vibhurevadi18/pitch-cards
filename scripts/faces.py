# Finds the face in every cutout so cards can line heads up. Run again after adding or changing cutouts.
# usage: python scripts/faces.py <yunet.onnx>   (needs opencv-python-headless and pillow; the model is OpenCV Zoo's face_detection_yunet)
# Writes src/data/faces.json: {"<file>": [face centre x, face centre y, face height, image width / height, image height in px, left cut x, y, right cut x, y]}, all but the 4th and 5th as fractions of the image.
# A cut is where the photo's own edge slices the body in a straight upright line: its x and the y it starts at (y 2 = no cut on that side).
import glob, json, os, sys
import cv2, numpy as np
from PIL import Image
def cut(o, chin, side):
    """Longest straight upright run of the left outline: [x, top y], or [0, 2] when the outline is natural.
    Away from the photo's own edge it only counts below the chin and beside the face: necks and hair can be straight too."""
    H, W = o.shape; xs = np.where(o.any(1), o.argmax(1), -9); best = (0, 0, 0); i = 0
    while i < H:
        j = i
        while j < H and xs[i] >= 0 and abs(xs[j] - xs[i]) <= 1: j += 1
        if (n := j - i) > best[0] and (xs[i] <= 2 and n > H * 0.04 or n > H * 0.12 and i >= chin and xs[i] < side): best = (n, i, int(xs[i]))
        i += max(1, n // 2)
    n, y, x = best
    return [round(x / W, 3), round(y / H, 3)] if n else [0, 2]
out, miss = {}, []
for f in sorted(glob.glob("public/cutouts/*.webp")):
    im = Image.open(f).convert("RGBA"); W, H = im.size; pad = 40
    bg = Image.new("RGB", (W + 2 * pad, H + 2 * pad), (110, 120, 110)); bg.paste(im, (pad, pad), im)
    o = np.array(im)[..., 3] > 128
    best = None
    for s in (1, 2, 0.5):
        a = cv2.cvtColor(np.array(bg.resize((int(bg.width * s), int(bg.height * s)))), cv2.COLOR_RGB2BGR)
        r = cv2.FaceDetectorYN.create(sys.argv[1], "", (a.shape[1], a.shape[0]), 0.6).detect(a)[1]
        for x in (r if r is not None else []):
            if best is None or x[14] > best[0] + 0.1: best = (float(x[14]), *(float(v) / s for v in x[:4]))
    k = os.path.basename(f)[:-5]
    if best:
        _, x, y, w, h = best; x -= pad; y -= pad
        l, r = cut(o, y + h * 0.9, x), cut(o[:, ::-1], y + h * 0.9, W - x - w)
        out[k] = [round((x + w / 2) / W, 3), round((y + h / 2) / H, 3), round(h / H, 3), round(W / H, 3), H, *l, round(1 - r[0], 3), r[1]]
    else: miss.append(k)
json.dump(out, open("src/data/faces.json", "w"), separators=(",", ":"))
print(len(out), "faces; none found in:", miss)
