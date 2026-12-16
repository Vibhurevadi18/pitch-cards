# Finds the face in every cutout so cards can line heads up. Run again after adding or changing cutouts.
# usage: python scripts/faces.py <yunet.onnx>   (needs opencv-python-headless and pillow; the model is OpenCV Zoo's face_detection_yunet)
# Writes src/data/faces.json: {"<file>": [face centre x, face centre y, face height, image width / height, image height in px]}, the first three as fractions of the image.
import glob, json, os, sys
import cv2, numpy as np
from PIL import Image
out, miss = {}, []
for f in sorted(glob.glob("public/cutouts/*.webp")):
    im = Image.open(f).convert("RGBA"); W, H = im.size; pad = 40
    bg = Image.new("RGB", (W + 2 * pad, H + 2 * pad), (110, 120, 110)); bg.paste(im, (pad, pad), im)
    best = None
    for s in (1, 2, 0.5):
        a = cv2.cvtColor(np.array(bg.resize((int(bg.width * s), int(bg.height * s)))), cv2.COLOR_RGB2BGR)
        r = cv2.FaceDetectorYN.create(sys.argv[1], "", (a.shape[1], a.shape[0]), 0.6).detect(a)[1]
        for x in (r if r is not None else []):
            if best is None or x[14] > best[0] + 0.1: best = (float(x[14]), *(float(v) / s for v in x[:4]))
    k = os.path.basename(f)[:-5]
    if best: _, x, y, w, h = best; out[k] = [round((x + w / 2 - pad) / W, 3), round((y + h / 2 - pad) / H, 3), round(h / H, 3), round(W / H, 3), H]
    else: miss.append(k)
json.dump(out, open("src/data/faces.json", "w"), separators=(",", ":"))
print(len(out), "faces; none found in:", miss)
