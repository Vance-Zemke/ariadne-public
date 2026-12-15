// bug 108 (8 Nov 2026): "Show whole region" — fit the region as big as possible into the screen area, with no
// system box under any of the controls on the map (their real outlines, not whole strips)

export type FitRect = { l: number; t: number; r: number; b: number };
export type FitView = { k: number; x: number; y: number };

// how far from the middle the region may be moved sideways to stay bigger: this part of the area's width
const SIDE_MAX = 0.06;

const overlaps = (a: FitRect, b: FitRect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

// pts: box middles in map units; bw / bh: box size in map units (incl. a margin round each box)
// area: where the region may go (screen pixels, inside the map element); avoid: control outlines (same units)
export const fitAvoiding = (
  pts: { x: number; y: number }[],
  bw: number,
  bh: number,
  area: FitRect,
  avoid: FitRect[],
  minK: number,
  maxK = 1, // 10 Dec 2026: the largest zoom (Appearance "Show whole region: largest zoom")
  midY?: number, // 10 Dec 2026: the height the region's middle goes to (between Additional Info and the screen bottom)
): FitView | null => {
  if (!pts.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x - bw / 2);
    y0 = Math.min(y0, p.y - bh / 2);
    x1 = Math.max(x1, p.x + bw / 2);
    y1 = Math.max(y1, p.y + bh / 2);
  }
  const aw = area.r - area.l;
  const ah = area.b - area.t;
  if (aw <= 0 || ah <= 0) return null;
  const kTop = Math.max(minK, Math.min(aw / (x1 - x0), ah / (y1 - y0), Math.max(minK, maxK)));
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const ax = (area.l + area.r) / 2;
  const ay = midY ?? (area.t + area.b) / 2;
  // only the controls inside the area matter
  const blocks = avoid.filter(a => a.r > area.l && a.l < area.r && a.b > area.t && a.t < area.b);

  // the best spot at zoom k (nearest the middle of the area), or null when every spot puts a box under a control
  const spotAt = (k: number, near: boolean): FitView | null => {
    const sxLo = area.l - x0 * k;
    const sxHi = area.r - x1 * k;
    const syLo = area.t - y0 * k;
    const syHi = area.b - y1 * k;
    if (sxHi < sxLo - 0.5 || syHi < syLo - 0.5) return null;
    const ideal = { x: ax - mx * k, y: ay - my * k };
    const clampX = Math.min(Math.max(ideal.x, sxLo), Math.max(sxLo, sxHi));
    const clampY = Math.min(Math.max(ideal.y, syLo), Math.max(syLo, syHi));
    if (!blocks.length) return { k, x: clampX, y: clampY };
    // boxes that could ever reach a control: only those are checked
    const step = Math.max(4, Math.sqrt(((sxHi - sxLo + 1) * (syHi - syLo + 1)) / 3000));
    const xs: number[] = [];
    for (let x = sxLo; x <= sxHi + 0.01; x += step) xs.push(x);
    if (sxHi > sxLo) xs.push(sxHi);
    xs.push(clampX);
    const ys: number[] = [];
    for (let y = syLo; y <= syHi + 0.01; y += step) ys.push(y);
    if (syHi > syLo) ys.push(syHi);
    ys.push(clampY);
    const cands: { x: number; y: number; d: number }[] = [];
    for (const x of xs) for (const y of ys) cands.push({ x, y, d: Math.hypot(x - ideal.x, y - ideal.y) });
    cands.sort((a, b) => a.d - b.d);
    // 13 Dec 2026: a spot far to one side is not taken while a slightly smaller zoom leaves the region in the middle
    const maxSide = near ? aw * SIDE_MAX : Infinity;
    const hb = (bw / 2) * k;
    const vb = (bh / 2) * k;
    for (const c of cands) {
      if (Math.abs(c.x - clampX) > maxSide) continue;
      let ok = true;
      for (const p of pts) {
        const sx = c.x + p.x * k;
        const sy = c.y + p.y * k;
        const r = { l: sx - hb, r: sx + hb, t: sy - vb, b: sy + vb };
        for (const a of blocks)
          if (overlaps(r, a)) {
            ok = false;
            break;
          }
        if (!ok) break;
      }
      if (ok) return { k, x: c.x, y: c.y };
    }
    return null;
  };

  const search = (near: boolean): FitView | null => {
    const top = spotAt(kTop, near);
    if (top) return top;
    // halve the gap between a zoom that fits and one that doesn't, a few times
    let lo = minK;
    let hi = kTop;
    let best = spotAt(lo, near);
    if (!best) return null;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      const s = spotAt(mid, near);
      if (s) {
        lo = mid;
        best = s;
      } else hi = mid;
    }
    return best;
  };
  // first with the region kept near the middle; only when no zoom allows that, anywhere it fits
  return search(true) ?? search(false);
};
