/* Cuts the player out of their photo (in the browser, with MediaPipe's selfie segmenter) so the
   walkout shows a real person shape instead of a rectangle. Results are cached per URL. */
import { useEffect, useState } from "react";
import type { ImageSegmenter } from "@mediapipe/tasks-vision";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
let seg: Promise<ImageSegmenter | null> | null = null;
const done = new Map<string, Promise<string | null>>();

function segmenter() {
  seg ??= (async () => {
    try {
      const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM);
      const make = (delegate: "GPU" | "CPU") =>
        ImageSegmenter.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      return await make("GPU").catch(() => make("CPU"));
    } catch {
      return null;
    }
  })();
  return seg;
}

function load(url: string) {
  return new Promise<HTMLImageElement>((ok, bad) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.onload = () => ok(i);
    i.onerror = bad;
    i.src = url;
  });
}

/** Transparent PNG (data URL) of the person in the photo, or null if it can't be made. */
export function cutout(url: string): Promise<string | null> {
  if (!done.has(url))
    done.set(
      url,
      (async () => {
        try {
          const small = url.replace(/\/960px-/, "/500px-");
          const [s, img] = await Promise.all([segmenter(), load(url).catch(() => load(small))]);
          if (!s) return null;
          const res = s.segment(img);
          const mask = res.confidenceMasks?.[0];
          if (!mask) return null;
          const m = mask.getAsFloat32Array();
          const mw = mask.width,
            mh = mask.height;
          res.close();
          const c = document.createElement("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          const g = c.getContext("2d")!;
          g.drawImage(img, 0, 0);
          const px = g.getImageData(0, 0, c.width, c.height);
          const d = px.data;
          let kept = 0;
          for (let y = 0; y < c.height; y++)
            for (let x = 0; x < c.width; x++) {
              const v = m[Math.floor((y * mh) / c.height) * mw + Math.floor((x * mw) / c.width)];
              const a = Math.max(0, Math.min(1, (v - 0.35) / 0.3)); // soft edge
              d[(y * c.width + x) * 4 + 3] = a * 255;
              kept += a;
            }
          if (kept < c.width * c.height * 0.06) return null; // found no one: keep the photo
          g.putImageData(px, 0, 0);
          return c.toDataURL("image/png");
        } catch {
          return null;
        }
      })(),
    );
  return done.get(url)!;
}

export function useCutout(url: string | null | undefined) {
  const [out, setOut] = useState<string | null>(null);
  useEffect(() => {
    setOut(null);
    if (!url || import.meta.env.MODE === "test") return;
    let live = true;
    cutout(url).then((u) => live && setOut(u));
    return () => {
      live = false;
    };
  }, [url]);
  return out;
}
