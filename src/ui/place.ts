/** scripts/faces.py: face centre x, y, face height, width / height, height in px, left cut x, y, right cut x, y (y 2 = no cut). */
type FaceData = number[];
/** Of the card: face centre (x may move between x0 and x1), face height and its limit, foot = where the name slab hides
    the cut, slab = its top edge at the left and right, frame = inner edge of the white line round the card. */
const AT = {
  x: 0.63,
  x0: 0.5,
  x1: 0.7,
  y: 0.335,
  size: 0.29,
  max: 0.36,
  foot: 0.86,
  slab: [0.77, 0.73],
  frame: 0.012,
};
const RATIO = 1.4; // card height / width

/** Lines every head up: face centre, then size, at about the same spot on each card, whatever the photo's crop.
    Where the photo's own edge slices a shoulder, the picture grows and moves until that edge is behind the card's white line
    or the name slab. `clip`: end the picture at the frame on that side. `fade`: no room to hide the cut, so fade it. */
export function place([cx, cy, fh, ar, px, lx, ly, rx, ry]: FaceData, topCut = false) {
  // few face pixels: draw the face smaller instead of a soft, blown-up one; the floor keeps cards from looking empty
  const crisp = (fh * px) / 428,
    size = Math.max(AT.size * 0.45, Math.min(AT.size, crisp * 1.5)),
    most = Math.max(size, Math.min(AT.max, crisp * 2));
  const at = (s: number) => {
    const h = Math.max(s / fh, Math.min((AT.foot - AT.y) / (1 - cy), (size * 1.4) / fh)),
      w = h * ar * RATIO,
      // a photo that ends in the player's hair hangs from the top edge of the card, so that cut never shows
      y = topCut ? Math.min(AT.y, cy * h) : AT.y;
    const seen = (cutY: number, side: number) => y + (cutY - cy) * h < AT.slab[side];
    const hi = seen(ly, 0) ? AT.frame + (cx - lx) * w : 9, // furthest right the face can sit with the left cut still hidden
      lo = seen(ry, 1) ? 1 - AT.frame - (rx - cx) * w : -9;
    return { y, h, w, hi, lo };
  };
  let p = at(size);
  for (let s = size; Math.max(p.lo, AT.x0) > Math.min(p.hi, AT.x1) && s < most; )
    p = at((s = Math.min(most, s * 1.03)));
  // when both cuts cannot be hidden, hide one; when neither can, stay on the usual spot
  const want = p.lo <= p.hi ? Math.max(p.lo, Math.min(p.hi, AT.x)) : p.hi >= AT.x0 ? p.hi : p.lo,
    x = want >= AT.x0 && want <= AT.x1 ? want : AT.x;
  const left = x > p.hi + 0.005,
    right = x < p.lo - 0.005;
  return {
    x,
    y: p.y,
    h: p.h,
    w: p.w,
    fade: { left, right, foot: p.y + (1 - cy) * p.h < AT.slab[0] },
    // only when the cut lies between the frame and the card's edge: everyone else may burst out of the panel
    clip: {
      left: p.hi < 9 && !left && x - (cx - lx) * p.w > 0,
      right: p.lo > -9 && !right && x + (rx - cx) * p.w < 1,
    },
  };
}

/** Position, clip and fades as CSS. `artH` = height of the picture's box as a share of the card. */
export function placeStyle(f: FaceData, topCut: boolean, artH: number) {
  const { x, y, h, w, fade, clip } = place(f, topCut),
    [cx, cy, fh, ar, , lx, , rx] = f;
  // a fade stops before the face
  const side = (deg: number, cut: number, face: number) =>
    `linear-gradient(${deg}deg, transparent ${pc(cut)}, #000 ${pc(cut + Math.max(0.02, Math.min(0.16, face - (0.45 * fh) / ar - cut)))})`;
  const mask =
    [
      // a tight head shot stays head-sized and fades out instead of being blown up to reach the name
      fade.foot && "linear-gradient(180deg, #000 72%, transparent)",
      fade.left && side(90, lx, cx),
      fade.right && side(270, 1 - rx, 1 - cx),
    ]
      .filter(Boolean)
      .join(", ") || undefined;
  return {
    height: pc(h / artH),
    aspectRatio: ar,
    left: pc(x),
    top: pc(y / artH),
    translate: `${pc(-cx)} ${pc(-cy)}`,
    clipPath:
      clip.left || clip.right
        ? `inset(-20% ${clip.right ? pc(1 - cx - (1 - AT.frame - x) / w) : "-20%"} -20% ${clip.left ? pc(cx - (x - AT.frame) / w) : "-20%"})`
        : undefined,
    maskImage: mask,
    WebkitMaskImage: mask,
    maskComposite: "intersect",
    WebkitMaskComposite: "source-in",
  };
}
const pc = (n: number) => `${+(n * 100).toFixed(2)}%`;
