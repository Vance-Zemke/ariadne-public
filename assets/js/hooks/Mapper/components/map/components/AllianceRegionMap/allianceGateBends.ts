// Bugs 51 + 52 (2 Nov 2026): on the region map a straight gate line could pass right BEHIND another
// system's box (WVMS-X → R-ZESX behind Q-ITV5 in Oasa) or lie on top of another line, so you couldn't tell
// where it went. Measured: 55 of 69 regions, 329 lines behind a box, 210 line-on-line. picked way 3:
// every such line (gate lines AND the half wormhole cards' lines) bends smoothly round what's in the way.
// Lines that are already clear stay perfectly straight. Pure maths, no React — tested with esbuild.

export type BendPt = { x: number; y: number };
// a box or card: centre + half size
export type BendBox = { id: string; x: number; y: number; hw: number; hh: number };
export type BendLine = { key: string; a: BendBox; b: BendBox };
// where a line leaves a box: the point on its edge + which way that side faces (for the grey feet)
export type BendFoot = { x: number; y: number; nx: number; ny: number };
// pts: from a's centre to b's centre; bent = false when it's the plain straight line
export type BendPath = { pts: BendPt[]; bent: boolean; fa: BendFoot | null; fb: BendFoot | null };

const N = 48; // points along each line
const MARGIN = 9; // how far a bent line keeps off a box it isn't joined to
const LINE_GAP = 9; // closer than this to another line (and nearly parallel) = "on top of it"
const CENTRES = [0.5, 0.38, 0.62, 0.28, 0.72];
const STEP = 8;
const MAX_H = 320;

// hump shape: 0 at both ends with no slope (the line leaves the box straight), 1 at t = c, smooth everywhere
const hump = (t: number, c: number) => {
  const s = t < c ? Math.sin((Math.PI / 2) * (t / c)) : Math.sin((Math.PI / 2) * ((1 - t) / (1 - c)));
  return s * s;
};

const inBox = (p: BendPt, b: BendBox, m = 0) => Math.abs(p.x - b.x) < b.hw + m && Math.abs(p.y - b.y) < b.hh + m;

function curve(a: BendPt, b: BendPt, h: number, c: number): BendPt[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L;
  const ny = dx / L;
  const out: BendPt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const k = h ? h * hump(t, c) : 0;
    out.push({ x: a.x + dx * t + nx * k, y: a.y + dy * t + ny * k });
  }
  return out;
}

// sticky points (19 Nov 2026): one smooth curve from a through every pin to b, with no corner at a pin
// (a centripetal Catmull-Rom curve: it passes exactly through each point and never loops back on itself)
export function pinnedCurve(a: BendPt, pins: BendPt[], b: BendPt): BendPt[] {
  const P: BendPt[] = [{ x: a.x, y: a.y }];
  for (const p of [...pins, b]) {
    const last = P[P.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) > 1) P.push({ x: p.x, y: p.y });
  }
  if (P.length < 2) return [P[0], { x: b.x, y: b.y }];
  const n = P.length;
  const at = (i: number): BendPt =>
    i < 0
      ? { x: 2 * P[0].x - P[1].x, y: 2 * P[0].y - P[1].y }
      : i >= n
        ? { x: 2 * P[n - 1].x - P[n - 2].x, y: 2 * P[n - 1].y - P[n - 2].y }
        : P[i];
  const knot = (p: BendPt, q: BendPt) => Math.max(1e-3, Math.sqrt(Math.hypot(q.x - p.x, q.y - p.y)));
  const out: BendPt[] = [P[0]];
  for (let i = 0; i + 1 < n; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const t0 = 0;
    const t1 = t0 + knot(p0, p1);
    const t2 = t1 + knot(p1, p2);
    const t3 = t2 + knot(p2, p3);
    const steps = Math.max(8, Math.min(96, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 6)));
    // 26 Dec 2026: the same mixing sums as mix(), written out, so no small objects are made for the
    // in-between points
    for (let s = 1; s <= steps; s++) {
      if (s === steps) {
        out.push(p2);
        break;
      }
      const t = t1 + ((t2 - t1) * s) / steps;
      const f01 = (t - t0) / (t1 - t0);
      const f12 = (t - t1) / (t2 - t1);
      const f23 = (t - t2) / (t3 - t2);
      const f02 = (t - t0) / (t2 - t0);
      const f13 = (t - t1) / (t3 - t1);
      const a1x = p0.x + (p1.x - p0.x) * f01;
      const a1y = p0.y + (p1.y - p0.y) * f01;
      const a2x = p1.x + (p2.x - p1.x) * f12;
      const a2y = p1.y + (p2.y - p1.y) * f12;
      const a3x = p2.x + (p3.x - p2.x) * f23;
      const a3y = p2.y + (p3.y - p2.y) * f23;
      const b1x = a1x + (a2x - a1x) * f02;
      const b1y = a1y + (a2y - a1y) * f02;
      const b2x = a2x + (a3x - a2x) * f13;
      const b2y = a2y + (a3y - a2y) * f13;
      out.push({ x: b1x + (b2x - b1x) * f12, y: b1y + (b2y - b1y) * f12 });
    }
  }
  return out;
}

// the points of a path that are outside both end boxes (the part you can see)
export const visible = (pts: BendPt[], a: BendBox, b: BendBox) => pts.filter(p => !inBox(p, a, 2) && !inBox(p, b, 2));

// segment p→q passes through box (Liang–Barsky)
// (26 Dec 2026: the four steps written out one after the other instead of a list of pairs — the same sums in the
// same order, so the same answer, without making four small lists for every stretch of every line)
function segHitsBox(p: BendPt, q: BendPt, b: BendBox, m: number) {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  let t0 = 0;
  let t1 = 1;
  let pp = -dx;
  let qq = p.x - (b.x - b.hw - m);
  if (pp === 0) {
    if (qq < 0) return false;
  } else {
    const r = qq / pp;
    if (pp < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  pp = dx;
  qq = b.x + b.hw + m - p.x;
  if (pp === 0) {
    if (qq < 0) return false;
  } else {
    const r = qq / pp;
    if (pp < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  pp = -dy;
  qq = p.y - (b.y - b.hh - m);
  if (pp === 0) {
    if (qq < 0) return false;
  } else {
    const r = qq / pp;
    if (pp < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  pp = dy;
  qq = b.y + b.hh + m - p.y;
  if (pp === 0) {
    if (qq < 0) return false;
  } else {
    const r = qq / pp;
    if (pp < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

// 26 Dec 2026: a long line is looked at in groups of GROUP stretches, each with its own area: a box that lies
// wholly to one side of a group's area would fail the per-stretch test below for every stretch in it, so the
// whole group is skipped at once. Same answer, far fewer tests.
const GROUP = 8;
let groupArea = new Float64Array(256);
function boxHits(pts: BendPt[], boxes: BendBox[], m: number) {
  let n = 0;
  const bb = bboxOf(pts);
  const segs = pts.length - 1;
  const groups = segs > GROUP ? Math.ceil(segs / GROUP) : 0;
  if (groups) {
    if (groupArea.length < groups * 4) groupArea = new Float64Array(groups * 8);
    for (let g = 0; g < groups; g++) {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      const end = Math.min(segs, g * GROUP + GROUP);
      for (let i = g * GROUP; i <= end; i++) {
        const p = pts[i];
        if (p.x < x0) x0 = p.x;
        if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y;
        if (p.y > y1) y1 = p.y;
      }
      groupArea[g * 4] = x0;
      groupArea[g * 4 + 1] = y0;
      groupArea[g * 4 + 2] = x1;
      groupArea[g * 4 + 3] = y1;
    }
  }
  for (const b of boxes) {
    // quick skip: the box is nowhere near the line
    if (b.x + b.hw + m < bb.x0 || b.x - b.hw - m > bb.x1 || b.y + b.hh + m < bb.y0 || b.y - b.hh - m > bb.y1) continue;
    const bx0 = b.x - b.hw - m;
    const bx1 = b.x + b.hw + m;
    const by0 = b.y - b.hh - m;
    const by1 = b.y + b.hh + m;
    let hit = false;
    if (groups) {
      for (let g = 0; g < groups && !hit; g++) {
        if (
          groupArea[g * 4 + 2] < bx0 ||
          groupArea[g * 4] > bx1 ||
          groupArea[g * 4 + 3] < by0 ||
          groupArea[g * 4 + 1] > by1
        )
          continue;
        const end = Math.min(segs, g * GROUP + GROUP);
        for (let i = g * GROUP; i < end; i++) {
          const p = pts[i];
          const q = pts[i + 1];
          if (
            (p.x < bx0 && q.x < bx0) ||
            (p.x > bx1 && q.x > bx1) ||
            (p.y < by0 && q.y < by0) ||
            (p.y > by1 && q.y > by1)
          )
            continue;
          if (segHitsBox(p, q, b, m)) {
            hit = true;
            break;
          }
        }
      }
    } else
      for (let i = 0; i < segs; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        if (
          (p.x < bx0 && q.x < bx0) ||
          (p.x > bx1 && q.x > bx1) ||
          (p.y < by0 && q.y < by0) ||
          (p.y > by1 && q.y > by1)
        )
          continue;
        if (segHitsBox(p, q, b, m)) {
          hit = true;
          break;
        }
      }
    if (hit) n++;
  }
  return n;
}

// a pinned line's whole path: through every sticky point, and between them it still bends round a box that is in
// its way (19 Nov 2026). Each such bend is one extra point the curve is led through, off to one side of that
// stretch — the smallest one that clears — so the line stays one smooth curve and still passes through every pin.
export function pinnedPath(l: BendLine, pins: BendPt[], boxes: BendBox[]): BendPt[] {
  const others = boxes.filter(o => o.id !== l.a.id && o.id !== l.b.id);
  let ctrl = pins.map(p => ({ x: p.x, y: p.y }));
  let pts = pinnedCurve(l.a, ctrl, l.b);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i <= ctrl.length; i++) {
      if (!boxHits(pts, others, 2)) return pts;
      const cur = boxHits(pts, others, MARGIN);
      const p = i === 0 ? l.a : ctrl[i - 1];
      const q = i === ctrl.length ? l.b : ctrl[i];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const L = Math.hypot(dx, dy);
      if (L < 40) continue;
      const nx = -dy / L;
      const ny = dx / L;
      const maxH = Math.min(MAX_H, Math.max(60, L * 0.9));
      let best: { ctrl: BendPt[]; pts: BendPt[]; hits: number; h: number } | null = null;
      for (const c of CENTRES)
        for (const sgn of [1, -1])
          for (let h = STEP; h <= maxH; h += STEP) {
            if (best && best.hits === 0 && h >= best.h) break;
            const cand = { x: p.x + dx * c + nx * sgn * h, y: p.y + dy * c + ny * sgn * h };
            const next = [...ctrl.slice(0, i), cand, ...ctrl.slice(i)];
            const cp = pinnedCurve(l.a, next, l.b);
            const hits = boxHits(cp, others, MARGIN);
            if (hits >= cur) continue;
            if (!best || hits < best.hits || (hits === best.hits && h < best.h))
              best = { ctrl: next, pts: cp, hits, h };
            if (hits === 0) break; // a bigger bend on this side can only be longer
          }
      if (best) {
        ctrl = best.ctrl;
        pts = best.pts;
        i++; // step over the point just added
      }
    }
  }
  return pts;
}

type Placed = { pts: BendPt[]; x0: number; y0: number; x1: number; y1: number; ends: [string, string] };

function bboxOf(pts: BendPt[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}

// how many of these (visible) points lie ON another line: closer than LINE_GAP and running nearly the same way
function onTop(vis: BendPt[], others: Placed[], ends: [string, string]) {
  if (vis.length < 2) return 0;
  const bb = bboxOf(vis);
  let n = 0;
  for (const o of others) {
    if (o.x1 < bb.x0 - LINE_GAP || o.x0 > bb.x1 + LINE_GAP || o.y1 < bb.y0 - LINE_GAP || o.y0 > bb.y1 + LINE_GAP)
      continue;
    // two lines from the same box always meet at it — only count away from a shared box
    const shared = o.ends.some(e => ends.includes(e));
    for (let i = 0; i < vis.length; i++) {
      const p = vis[i];
      const q = vis[Math.min(i + 1, vis.length - 1)];
      const r = vis[Math.max(i - 1, 0)];
      const tx = q.x - r.x;
      const ty = q.y - r.y;
      const tl = Math.hypot(tx, ty) || 1;
      // 26 Dec 2026: further than LINE_GAP from the other line's whole area = not on top of any part of it
      if (p.x < o.x0 - LINE_GAP || p.x > o.x1 + LINE_GAP || p.y < o.y0 - LINE_GAP || p.y > o.y1 + LINE_GAP) continue;
      for (let j = 0; j + 1 < o.pts.length; j++) {
        const s = o.pts[j];
        const e = o.pts[j + 1];
        const ex = e.x - s.x;
        const ey = e.y - s.y;
        const el = ex * ex + ey * ey;
        if (!el) continue;
        const t = Math.max(0, Math.min(1, ((p.x - s.x) * ex + (p.y - s.y) * ey) / el));
        const d = Math.hypot(s.x + ex * t - p.x, s.y + ey * t - p.y);
        if (d >= LINE_GAP) continue;
        const cos = Math.abs(tx * ex + ty * ey) / (tl * Math.sqrt(el));
        if (cos > (shared ? 0.985 : 0.94)) {
          n++;
          break;
        }
      }
    }
  }
  return n;
}

// where the path from inside box b first leaves it (pts run from b's centre outwards)
function footOf(pts: BendPt[], b: BendBox): BendFoot | null {
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    if (inBox(p, b) && !inBox(q, b)) {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const tx = dx ? (dx > 0 ? b.x + b.hw - p.x : b.x - b.hw - p.x) / dx : Infinity;
      const ty = dy ? (dy > 0 ? b.y + b.hh - p.y : b.y - b.hh - p.y) / dy : Infinity;
      const t = Math.max(0, Math.min(tx, ty, 1));
      const side = tx <= ty ? { nx: Math.sign(dx), ny: 0 } : { nx: 0, ny: Math.sign(dy) };
      return { x: p.x + dx * t, y: p.y + dy * t, ...side };
    }
  }
  return null; // boxes touching / overlapping: no foot
}

// bug 53 (2 Nov 2026): how many times these (visible) points cross other lines — a bend that can
// go either way takes the side with fewer crossings
// 2 Nov 2026: "length should be second to crossing reduction" — one crossing outweighs any bend
const CROSS_COST = 1000;
function segCross(p: BendPt, q: BendPt, r: BendPt, s: BendPt) {
  const d1 = (s.x - r.x) * (p.y - r.y) - (s.y - r.y) * (p.x - r.x);
  const d2 = (s.x - r.x) * (q.y - r.y) - (s.y - r.y) * (q.x - r.x);
  const d3 = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d4 = (q.x - p.x) * (s.y - p.y) - (q.y - p.y) * (s.x - p.x);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
type Other = { pts: BendPt[]; x0: number; y0: number; x1: number; y1: number };
function crossings(vis: BendPt[], others: Other[]) {
  if (vis.length < 2) return 0;
  const bb = bboxOf(vis);
  let n = 0;
  for (const o of others) {
    if (o.x1 < bb.x0 || o.x0 > bb.x1 || o.y1 < bb.y0 || o.y0 > bb.y1) continue;
    for (let i = 0; i + 1 < vis.length; i++)
      for (let j = 0; j + 1 < o.pts.length; j++) if (segCross(vis[i], vis[i + 1], o.pts[j], o.pts[j + 1])) n++;
  }
  return n;
}

// the side-choosing for one line: straight if it's clear, else the cheapest hump, else a way through the gaps
type Choice = { pts: BendPt[]; bent: boolean; routed: boolean };
function choose(l: BendLine, boxes: BendBox[], placed: Placed[], others: Other[], allowRoute: boolean): Choice {
  const { a, b } = l;
  const ends: [string, string] = [a.id, b.id];
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  // boxes near enough to matter (the line's area grown by the biggest bend)
  const grow = Math.min(MAX_H, L) + 120;
  const near = boxes.filter(
    o =>
      o.id !== a.id &&
      o.id !== b.id &&
      o.x + o.hw > Math.min(a.x, b.x) - grow &&
      o.x - o.hw < Math.max(a.x, b.x) + grow &&
      o.y + o.hh > Math.min(a.y, b.y) - grow &&
      o.y - o.hh < Math.max(a.y, b.y) + grow,
  );
  const straight = curve(a, b, 0, 0.5);
  const sHits = boxHits(straight, near, 2);
  const sTop = onTop(visible(straight, a, b), placed, ends);
  if (!sHits && sTop < 3) return { pts: straight, bent: false, routed: false };
  // try bends: each hump centre, each side, smallest bend first; keep the cheapest that clears every box
  let best = straight;
  let bent = false;
  let bestCost = Infinity;
  let fallback: { pts: BendPt[]; hits: number; h: number } | null = null;
  const maxH = Math.min(MAX_H, Math.max(60, L * 0.9));
  for (const c of CENTRES)
    for (const sgn of [1, -1])
      for (let h = STEP; h <= maxH && h < bestCost; h += STEP) {
        const pts = curve(a, b, sgn * h, c);
        const hits = boxHits(pts, near, MARGIN);
        if (hits) {
          if (!fallback || hits < fallback.hits || (hits === fallback.hits && h < fallback.h))
            fallback = { pts, hits, h };
          continue;
        }
        const vis = visible(pts, a, b);
        const top = onTop(vis, placed, ends);
        const cost = h + 40 * top + 60 * Math.abs(c - 0.5) + CROSS_COST * crossings(vis, others);
        if (cost < bestCost) {
          bestCost = cost;
          best = pts;
          bent = true;
        }
        break; // a bigger bend on this side/centre can only cost more
      }
  if (bent) return { pts: best, bent, routed: false };
  // no single bend clears every box (a long line across a packed grid): find a way through the gaps
  if (allowRoute && sHits) {
    let routed = route(a, b, near, others);
    // bug 66 (2 Nov 2026): with wormhole half cards packed into the gaps, the normal 9-unit clearance can
    // leave NO way through — the line then stayed straight BEHIND a box and came out from under its edge with no
    // foot (Jita / Perimeter). Squeeze through closer to the boxes instead (measured: 0 lines behind a box)
    for (const m of [5, 2]) if (!routed) routed = route(a, b, near, others, m);
    if (routed) return { pts: routed, bent: true, routed: true };
  }
  // still nothing: take the bend that hits the fewest (only if it's better than straight)
  if (fallback && fallback.hits < sHits) return { pts: fallback.pts, bent: true, routed: false };
  return { pts: straight, bent: false, routed: false };
}

const otherOf = (pts: BendPt[]): Other => ({ pts, ...bboxOf(pts.length ? pts : [{ x: 0, y: 0 }]) });

// bug 54: move the end of a path that runs INTO box x over to another foot on x's edge — the last stretch
// eases across smoothly (nothing moves further than LEAD back from the box)
const LEADS = [160, 110, 70, 40];
function retarget(pts: BendPt[], x: BendBox, foot: BendPt, LEAD: number): BendPt[] {
  const n = pts.length;
  let f = n - 1;
  while (f > 0 && inBox(pts[f - 1], x)) f--; // pts[f] = first point inside x
  if (f <= 0) return pts;
  const old = footOf([...pts].reverse(), x);
  if (!old) return pts;
  const dx = foot.x - old.x;
  const dy = foot.y - old.y;
  let total = 0;
  for (let i = 0; i + 1 < f; i++) total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  const S = Math.min(LEAD, 0.6 * total);
  const out = pts.map(p => ({ ...p }));
  let s = Math.hypot(old.x - pts[f - 1].x, old.y - pts[f - 1].y);
  for (let k = f - 1; k >= 0; k--) {
    if (k < f - 1) s += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y);
    if (s >= S) break;
    const t = 1 - s / S;
    const w = t * t * (3 - 2 * t);
    out[k] = { x: pts[k].x + dx * w, y: pts[k].y + dy * w };
  }
  const m = n - f;
  for (let i = 0; i < m; i++) {
    const t = m > 1 ? i / (m - 1) : 1;
    out[f + i] = { x: foot.x + (x.x - foot.x) * t, y: foot.y + (x.y - foot.y) * t };
  }
  return out;
}

// every line's path; lines are worked out shortest first, so long lines bend round short ones (not the other way)
// pins (19 Nov 2026): lines with sticky points (key -> points from a to b) go exactly through them and are placed
// first, so every other line keeps off them; nothing here moves a pinned line
export function bendLines(lines: BendLine[], boxes: BendBox[], pins?: Map<string, BendPt[]>): Map<string, BendPath> {
  const order = [...lines].sort(
    (p, q) => Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) - Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y),
  );
  const byKey = new Map(lines.map(l => [l.key, l]));
  // every line's visible part: straight until it has been worked out (bug 53, for counting crossings)
  const seen = new Map<string, Other>();
  for (const l of lines)
    seen.set(
      l.key,
      otherOf([
        { x: l.a.x, y: l.a.y },
        { x: l.b.x, y: l.b.y },
      ]),
    );
  const placed = new Map<string, Placed>();
  const res = new Map<string, Choice>();
  const keep = (l: BendLine, ch: Choice) => {
    res.set(l.key, ch);
    const vis = visible(ch.pts, l.a, l.b);
    placed.set(l.key, { pts: vis, ...bboxOf(ch.pts), ends: [l.a.id, l.b.id] });
    seen.set(l.key, otherOf(vis));
  };
  const othersBut = (...keys: string[]) => [...seen.entries()].filter(([k]) => !keys.includes(k)).map(([, o]) => o);
  const fixed = new Set<string>();
  for (const l of lines) {
    const p = pins?.get(l.key);
    if (!p?.length) continue;
    fixed.add(l.key);
    keep(l, { pts: pinnedPath(l, p, boxes), bent: true, routed: false });
  }
  for (const l of order) if (!fixed.has(l.key)) keep(l, choose(l, boxes, [...placed.values()], othersBut(l.key), true));

  // bug 55 (2 Nov 2026): a second round — every bent line chooses its side again, now seeing every
  // other line's final shape (a short line chose before the long lines round it were bent); kept only when
  // it crosses fewer lines
  for (const l of order) {
    const cur = res.get(l.key)!;
    if (!cur.bent || fixed.has(l.key)) continue;
    const others = othersBut(l.key);
    if (!crossings(seen.get(l.key)!.pts, others)) continue; // crosses nothing: can't get better
    const pl = [...placed.entries()].filter(([k]) => k !== l.key).map(([, p]) => p);
    const ch = choose(l, boxes, pl, others, true);
    if (!ch.bent) continue;
    if (crossings(visible(ch.pts, l.a, l.b), others) < crossings(seen.get(l.key)!.pts, others)) keep(l, ch);
  }

  // bug 54 (2 Nov 2026): two lines into the same box that cross on the way in swap feet
  const endsAt = new Map<string, string[]>();
  for (const l of lines) for (const id of [l.a.id, l.b.id]) endsAt.set(id, [...(endsAt.get(id) ?? []), l.key]);
  const boxById = new Map(boxes.map(o => [o.id, o]));
  // the path oriented so it runs INTO box id
  const into = (k: string, id: string) => {
    const l = byKey.get(k)!;
    const p = res.get(k)!.pts;
    return l.b.id === id ? p : [...p].reverse();
  };
  const setInto = (k: string, id: string, p: BendPt[]) => {
    const l = byKey.get(k)!;
    const r = res.get(k)!;
    keep(l, { ...r, pts: l.b.id === id ? p : [...p].reverse(), bent: true });
  };
  const visOf = (k: string, p?: BendPt[]) => {
    const l = byKey.get(k)!;
    return visible(p ?? res.get(k)!.pts, l.a, l.b);
  };
  const clearOf = (k: string, vis: BendPt[]) => {
    const l = byKey.get(k)!;
    return (
      boxHits(
        vis,
        boxes.filter(o => o.id !== l.a.id && o.id !== l.b.id),
        2,
      ) === 0
    );
  };
  for (let round = 0; round < 3; round++) {
    let changed = false;
    for (const [id, keys] of endsAt) {
      const x = boxById.get(id);
      if (!x || keys.length < 2) continue;
      for (let i = 0; i < keys.length; i++)
        for (let j = i + 1; j < keys.length; j++) {
          const ki = keys[i];
          const kj = keys[j];
          if (fixed.has(ki) || fixed.has(kj)) continue;
          const vi = visOf(ki);
          const vj = visOf(kj);
          if (!crossings(vi, [otherOf(vj)])) continue;
          const pi = into(ki, id);
          const pj = into(kj, id);
          const fi = footOf([...pi].reverse(), x);
          const fj = footOf([...pj].reverse(), x);
          if (!fi || !fj) continue;
          // the longest ease-over that keeps clear of every box (a shorter one bends more sharply)
          const fit = (k: string, p: BendPt[], f: BendPt) => {
            for (const lead of LEADS) {
              const n2 = retarget(p, x, f, lead);
              const v2 = visOf(k, byKey.get(k)!.b.id === id ? n2 : [...n2].reverse());
              if (clearOf(k, v2)) return { n2, v2 };
            }
            return null;
          };
          const fiNew = fit(ki, pi, fj);
          const fjNew = fit(kj, pj, fi);
          if (!fiNew || !fjNew) continue;
          const { n2: ni, v2: vi2 } = fiNew;
          const { n2: nj, v2: vj2 } = fjNew;
          const rest = othersBut(ki, kj);
          const before = crossings(vi, rest) + crossings(vj, rest) + crossings(vi, [otherOf(vj)]);
          const after = crossings(vi2, rest) + crossings(vj2, rest) + crossings(vi2, [otherOf(vj2)]);
          if (after >= before) continue;
          setInto(ki, id, ni);
          setInto(kj, id, nj);
          changed = true;
        }
    }
    if (!changed) break;
  }

  const out = new Map<string, BendPath>();
  for (const l of lines) {
    const r = res.get(l.key)!;
    out.set(l.key, { pts: r.pts, bent: r.bent, fa: footOf(r.pts, l.a), fb: footOf([...r.pts].reverse(), l.b) });
  }
  return out;
}

// 26 Dec 2026: the paths worked out for a drawing are kept (the last KEPT drawings), so going back to a region
// whose boxes, lines and sticky points are all where they were does not work them out again. key = everything the
// paths depend on. Nothing changes a kept path afterwards.
const KEPT = 12;
const kept = new Map<string, Map<string, BendPath>>();
export function keptBends(key: string, work: () => Map<string, BendPath>): Map<string, BendPath> {
  const old = kept.get(key);
  if (old) {
    // used again: it becomes the newest
    kept.delete(key);
    kept.set(key, old);
    return old;
  }
  const res = work();
  kept.set(key, res);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value as string);
  return res;
}

// A* on a 10-unit grid through the gaps between boxes (turns and running along other lines cost extra), then
// pulled tight (corner to corner while clear) and the corners rounded, so it reads as one smooth line
const CELL = 10;
const DIRS: [number, number][] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
// BM: how far the way keeps off each box (bug 66: smaller when the normal 9 leaves no way through)
function route(a: BendBox, b: BendBox, near: BendBox[], placed: Other[], BM = MARGIN): BendPt[] | null {
  const pad = 260;
  const gx0 = Math.min(a.x, b.x) - pad;
  const gy0 = Math.min(a.y, b.y) - pad;
  const cols = Math.ceil((Math.abs(a.x - b.x) + 2 * pad) / CELL) + 1;
  const rows = Math.ceil((Math.abs(a.y - b.y) + 2 * pad) / CELL) + 1;
  const n = cols * rows;
  const blocked = new Uint8Array(n);
  const extra = new Float32Array(n);
  for (const o of near) {
    const c0 = Math.max(0, Math.floor((o.x - o.hw - BM - gx0) / CELL));
    const c1 = Math.min(cols - 1, Math.ceil((o.x + o.hw + BM - gx0) / CELL));
    const r0 = Math.max(0, Math.floor((o.y - o.hh - BM - gy0) / CELL));
    const r1 = Math.min(rows - 1, Math.ceil((o.y + o.hh + BM - gy0) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) blocked[r * cols + c] = 1;
  }
  // other lines: every cell one touches costs extra, so a crossing costs about as much as ~40 cells of detour and
  // running along a line far more (bug 55: crossings first, length second)
  // (26 Dec 2026: a line whose whole area is more than two cells outside the grid touches no cell of it — skipped)
  const gx1 = gx0 + (cols + 2) * CELL;
  const gy1 = gy0 + (rows + 2) * CELL;
  for (const pl of placed) {
    if (pl.x1 < gx0 - 2 * CELL || pl.x0 > gx1 || pl.y1 < gy0 - 2 * CELL || pl.y0 > gy1) continue;
    for (let i = 0; i + 1 < pl.pts.length; i++) {
      const p = pl.pts[i];
      const q = pl.pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / (CELL / 2)));
      for (let k = 0; k <= steps; k++) {
        const c = Math.round((p.x + ((q.x - p.x) * k) / steps - gx0) / CELL);
        const r = Math.round((p.y + ((q.y - p.y) * k) / steps - gy0) / CELL);
        if (c < -1 || r < -1 || c > cols || r > rows) continue;
        // bug 57 (2 Nov 2026): the cells beside a line cost extra too, so a second line in the same
        // corridor takes its own lane instead of merging with it
        for (let dr = -1; dr <= 1; dr++)
          for (let dc = -1; dc <= 1; dc++) {
            const cc = c + dc;
            const rr = r + dr;
            if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
            const i = rr * cols + cc;
            extra[i] = Math.max(extra[i], dr || dc ? 6 : 20);
          }
      }
    }
  }
  // bug 56 (2 Nov 2026): keep down the middle of a corridor — a cell closer than CENTRE_D to a box costs
  // a little extra, more the closer it is (a corridor between two rows is 50 high, so its middle is 25 from both)
  const CENTRE_D = 26;
  for (const o of near) {
    const c0 = Math.max(0, Math.floor((o.x - o.hw - CENTRE_D - gx0) / CELL));
    const c1 = Math.min(cols - 1, Math.ceil((o.x + o.hw + CENTRE_D - gx0) / CELL));
    const r0 = Math.max(0, Math.floor((o.y - o.hh - CENTRE_D - gy0) / CELL));
    const r1 = Math.min(rows - 1, Math.ceil((o.y + o.hh + CENTRE_D - gy0) / CELL));
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const x = gx0 + c * CELL;
        const y = gy0 + r * CELL;
        const dx = Math.max(0, Math.abs(x - o.x) - o.hw);
        const dy = Math.max(0, Math.abs(y - o.y) - o.hh);
        const d = Math.hypot(dx, dy);
        if (d < CENTRE_D) {
          const k = 1 - d / CENTRE_D;
          const i = r * cols + c;
          extra[i] += 3 * k * k;
        }
      }
  }
  // the two end boxes are always open
  for (const e of [a, b]) {
    const c0 = Math.max(0, Math.floor((e.x - e.hw - gx0) / CELL));
    const c1 = Math.min(cols - 1, Math.ceil((e.x + e.hw - gx0) / CELL));
    const r0 = Math.max(0, Math.floor((e.y - e.hh - gy0) / CELL));
    const r1 = Math.min(rows - 1, Math.ceil((e.y + e.hh - gy0) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) blocked[r * cols + c] = 0;
  }
  const sc = Math.round((a.x - gx0) / CELL);
  const sr = Math.round((a.y - gy0) / CELL);
  const tc = Math.round((b.x - gx0) / CELL);
  const tr = Math.round((b.y - gy0) / CELL);
  // state = cell (the direction it was reached in is kept beside it for the turn cost — 8× fewer states than
  // a state per direction, measured: same crossings, about 3× faster)
  const S = n;
  const dirOf = new Int8Array(n).fill(-1);
  const g = new Float32Array(S).fill(Infinity);
  const from = new Int32Array(S).fill(-1);
  const heap: number[] = [];
  const hf: number[] = [];
  const push = (st: number, f: number) => {
    heap.push(st);
    hf.push(f);
    let i = heap.length - 1;
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (hf[pi] <= hf[i]) break;
      const hs = heap[pi];
      heap[pi] = heap[i];
      heap[i] = hs;
      const fs = hf[pi];
      hf[pi] = hf[i];
      hf[i] = fs;
      i = pi;
    }
  };
  const pop = () => {
    const top = heap[0];
    const lastS = heap.pop()!;
    const lastF = hf.pop()!;
    if (heap.length) {
      heap[0] = lastS;
      hf[0] = lastF;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && hf[l] < hf[m]) m = l;
        if (r < heap.length && hf[r] < hf[m]) m = r;
        if (m === i) break;
        const hs = heap[m];
        heap[m] = heap[i];
        heap[i] = hs;
        const fs = hf[m];
        hf[m] = hf[i];
        hf[i] = fs;
        i = m;
      }
    }
    return top;
  };
  const hcost = (c: number, r: number) => Math.hypot(c - tc, r - tr);
  {
    const st = sr * cols + sc;
    g[st] = 0;
    push(st, hcost(sc, sr));
  }
  let goal = -1;
  let guard = 0;
  const done = new Uint8Array(S); // a state already expanded (the heap can hold older, dearer copies of it)
  while (heap.length && guard++ < 400000) {
    const st = pop();
    if (done[st]) continue;
    done[st] = 1;
    const cell = st;
    const d0 = dirOf[cell];
    const c = cell % cols;
    const r = (cell - c) / cols;
    if (c === tc && r === tr) {
      goal = st;
      break;
    }
    const gs = g[st];
    for (let d = 0; d < 8; d++) {
      const nc = c + DIRS[d][0];
      const nr = r + DIRS[d][1];
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ncell = nr * cols + nc;
      if (blocked[ncell]) continue;
      let turn = d0 < 0 ? 0 : Math.abs(d - d0);
      if (turn > 4) turn = 8 - turn;
      const cost = gs + (d & 1 ? 1.414 : 1) + turn * 0.6 + extra[ncell];
      const ns = ncell;
      if (cost < g[ns]) {
        g[ns] = cost;
        dirOf[ns] = d;
        from[ns] = st;
        push(ns, cost + hcost(nc, nr));
      }
    }
  }
  if (goal < 0) return null;
  const cells: BendPt[] = [];
  for (let st = goal; st >= 0; st = from[st]) {
    const cell = st;
    const c = cell % cols;
    cells.push({ x: gx0 + c * CELL, y: gy0 + ((cell - c) / cols) * CELL });
  }
  cells.reverse();
  cells[0] = { x: a.x, y: a.y };
  cells[cells.length - 1] = { x: b.x, y: b.y };
  // pull tight: from each corner, jump to the farthest point still clear of every box
  // a straight stretch must stay CORRIDOR off every box (bug 56: else pulling tight drags it to the box corners)
  const CORRIDOR = 14; // two lanes fit in a 50-high corridor (bug 57)
  // where there's no such room (a tight spot), the old 9-unit clearance, so it never turns into a staircase
  // bug 57: nor may it run alongside another line (closer than ALONG, nearly the same way), away from the end boxes
  const ALONG = 10;
  const alongside = (p: BendPt, q: BendPt) => {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (!len) return false;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const steps = Math.ceil(len / 6);
    // only lines whose area meets this stretch's area
    const sx0 = Math.min(p.x, q.x) - ALONG;
    const sx1 = Math.max(p.x, q.x) + ALONG;
    const sy0 = Math.min(p.y, q.y) - ALONG;
    const sy1 = Math.max(p.y, q.y) + ALONG;
    const cand = placed.filter(o => !(o.x1 < sx0 || o.x0 > sx1 || o.y1 < sy0 || o.y0 > sy1));
    if (!cand.length) return false;
    let run = 0;
    for (let k = 0; k <= steps; k++) {
      const x = p.x + ((q.x - p.x) * k) / steps;
      const y = p.y + ((q.y - p.y) * k) / steps;
      if (inBox({ x, y }, a, 30) || inBox({ x, y }, b, 30)) continue;
      let near2 = false;
      for (const o of cand) {
        for (let j = 0; j + 1 < o.pts.length && !near2; j++) {
          const s0 = o.pts[j];
          const e0 = o.pts[j + 1];
          if (Math.max(s0.x, e0.x) < x - ALONG || Math.min(s0.x, e0.x) > x + ALONG) continue;
          if (Math.max(s0.y, e0.y) < y - ALONG || Math.min(s0.y, e0.y) > y + ALONG) continue;
          const ex = e0.x - s0.x;
          const ey = e0.y - s0.y;
          const el = Math.hypot(ex, ey);
          if (!el) continue;
          const t = Math.max(0, Math.min(1, ((x - s0.x) * ex + (y - s0.y) * ey) / (el * el)));
          if (Math.hypot(s0.x + ex * t - x, s0.y + ey * t - y) < ALONG && Math.abs(ux * ex + uy * ey) / el > 0.94)
            near2 = true;
        }
        if (near2) break;
      }
      run = near2 ? run + 1 : 0;
      if (run >= 3) return true;
    }
    return false;
  };
  const clear = (p: BendPt, q: BendPt, m: number) => boxHits([p, q], near, m) === 0 && !alongside(p, q);
  const tight: BendPt[] = [cells[0]];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !clear(cells[i], cells[j], CORRIDOR)) j--;
    if (j <= i + 2) {
      j = cells.length - 1;
      while (j > i + 1 && !clear(cells[i], cells[j], MARGIN - 1)) j--;
    }
    tight.push(cells[j]);
    i = j;
  }
  // round each corner (a curve from part-way along the line in to part-way along the line out)
  const out: BendPt[] = [tight[0]];
  for (let k = 1; k < tight.length - 1; k++) {
    const p = tight[k - 1];
    const q = tight[k];
    const r = tight[k + 1];
    const l1 = Math.hypot(q.x - p.x, q.y - p.y);
    const l2 = Math.hypot(r.x - q.x, r.y - q.y);
    const cut = Math.min(40, l1 / 2, l2 / 2);
    const s = { x: q.x + ((p.x - q.x) * cut) / l1, y: q.y + ((p.y - q.y) * cut) / l1 };
    const e = { x: q.x + ((r.x - q.x) * cut) / l2, y: q.y + ((r.y - q.y) * cut) / l2 };
    const prev = out[out.length - 1];
    const seg = Math.max(1, Math.ceil(Math.hypot(s.x - prev.x, s.y - prev.y) / 12));
    for (let m = 1; m <= seg; m++)
      out.push({ x: prev.x + ((s.x - prev.x) * m) / seg, y: prev.y + ((s.y - prev.y) * m) / seg });
    for (let m = 1; m <= 8; m++) {
      const t = m / 8;
      out.push({
        x: (1 - t) * (1 - t) * s.x + 2 * (1 - t) * t * q.x + t * t * e.x,
        y: (1 - t) * (1 - t) * s.y + 2 * (1 - t) * t * q.y + t * t * e.y,
      });
    }
  }
  const prev = out[out.length - 1];
  const last = tight[tight.length - 1];
  const seg = Math.max(1, Math.ceil(Math.hypot(last.x - prev.x, last.y - prev.y) / 12));
  for (let m = 1; m <= seg; m++)
    out.push({ x: prev.x + ((last.x - prev.x) * m) / seg, y: prev.y + ((last.y - prev.y) * m) / seg });
  return out;
}

// the point and direction halfway along a path (for the route arrows)
export function pathMiddle(pts: BendPt[]): { x: number; y: number; angle: number } {
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  let run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const s = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    if (run + s >= total / 2 && s > 0) {
      const t = (total / 2 - run) / s;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
        angle: (Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x) * 180) / Math.PI,
      };
    }
    run += s;
  }
  const p = pts[0] ?? { x: 0, y: 0 };
  return { x: p.x, y: p.y, angle: 0 };
}

// an SVG path through the points (start/end replaced by the feet when given)
export function pathD(pts: BendPt[], from?: BendPt, to?: BendPt): string {
  const p = [...pts];
  if (from) p[0] = from;
  if (to) p[p.length - 1] = to;
  return 'M' + p.map(q => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L');
}
