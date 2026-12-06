// Alliance Map theme — connection geometry.
// Ported from the earlier EVE Dash Map (index.html: mpOutline, mpFacesBetween, mpCurveBetween,
// mpPerimeterPoint, mpBuildPorts, mpWhFlarePath).
// Every connection joins a system at its OWN point on the box edge (so bubbles / watchers can be
// added per connection later), arrives straight out of the edge, and gets a "meniscus" foot.
import type { Edge, Node } from 'reactflow';
import { type AllianceAppearance, homeRadiusPx } from '@/hooks/Mapper/components/map/allianceAppearance';
import { isAllianceHome } from '@/hooks/Mapper/components/map/allianceHome';

// ── Look settings (EVE Dash Map defaults), all multiplied by the overall box size ──
// They come from Map settings → Appearance (allianceAppearance.ts). The overall size `S` is the same
// number used for `zoom` on .AllianceNode (--al-box-zoom), so boxes and lines always stay in step.
const SOLID_LINE_W = 7; // line thickness (px) while "Hollow connections" is not ticked

export function makeAllianceEdge(a: AllianceAppearance) {
  const S = a.boxSize / 100;
  return {
    lineW: (a.whOutline !== 0 ? a.whLine : SOLID_LINE_W) * S, // wormhole line thickness (px)
    frigateK: 0.57, // frigate-only holes are this much thinner
    gateW: a.gateLine * S, // stargate / bridge line thickness
    footW: a.footW * S, // how wide the meniscus foot is along the system's edge
    footUp: ((a.footW * 7) / 19) * S, // how far up the line the foot starts curving out
    spotW: a.footW * S, // click circle at each connection end (bubbles / eyes) = foot size (13 Oct 2026)
    portGap: Math.max(22, a.footW - 1) * S, // min distance between two joining points on the same side (about a foot)
    minBend: 26 * S, // never too tight a turn right at the edge
    inset: 6 * S, // how far inside the box the hidden end of the foot goes
    sideGap: 20 * S, // side-to-side gap (px) from which connections use left/right edges instead of top/bottom
    // (Wanderer gives every node a fixed size of 130 x 34 in convertSystem2Node.ts, which is not the
    // size of our boxes, so we use the Alliance box sizes from the Appearance settings.)
    boxW: a.boxW * S, // = .AllianceNode width
    boxH: a.boxH * S, // = .AllianceNode height
    homeScale: a.homeSize / 100, // = --al-home-scale (Appearance → Home system → Size)
    boxRadius: 7 * S, // must match .AllianceNode border-radius
    homeRadius: homeRadiusPx(a) * S, // = --al-home-radius (Appearance → Home system → Rounded ends)
    // bug 170: lines that start round a corner sweep round (Appearance → Connection lines)
    sweepStep: a.sweepStep * S,
    sweepRound: a.sweepRound / 100,
    sweepMid: a.sweepMid / 100,
    glideOn: a.glideOn !== 0,
    sweepClear: 16 * S, // a line sweeps only when its plain curve would come closer than this to another system
  };
}
export type AllianceEdge = ReturnType<typeof makeAllianceEdge>;

export type Face = 'L' | 'R' | 'T' | 'B';
export type Box = { cx: number; cy: number; hw: number; hh: number; rc: number };
export type Port = { x: number; y: number; nx: number; ny: number };
type Pt = [number, number];
// pts (bug 36): when set, the line is drawn through these points instead of the plain curve P0…P3
export type Curve = { P0: Pt; P1: Pt; P2: Pt; P3: Pt; ta: Pt; tb: Pt; pts?: Pt[] };

// a system's box: centre, half size, corner rounding (outside of its border)
export function boxOf(node: Node | undefined, E: AllianceEdge): Box | null {
  if (!node || !node.positionAbsolute) return null;
  const isHome = isAllianceHome(node.data?.labels, node.data?.status);
  const scale = isHome ? E.homeScale : 1;
  const hw = (E.boxW * scale) / 2;
  const hh = (E.boxH * scale) / 2;
  const rc = Math.min(isHome ? E.homeRadius : E.boxRadius, hw, hh);
  // home grows evenly round the centre of a normal box, so every system's centre is in the same place
  const cx = node.positionAbsolute.x + E.boxW / 2;
  const cy = node.positionAbsolute.y + E.boxH / 2;
  return { cx, cy, hw, hh, rc };
}

// the box outline, relative to its centre: inside test + nearest outline point with outward direction
function outline(b: Box) {
  const ix = b.hw - b.rc;
  const iy = b.hh - b.rc;
  return {
    inside: (x: number, y: number) => {
      const cx = Math.max(-ix, Math.min(ix, x));
      const cy = Math.max(-iy, Math.min(iy, y));
      return Math.hypot(x - cx, y - cy) <= b.rc;
    },
    snap: (x: number, y: number): Port => {
      const cx = Math.max(-ix, Math.min(ix, x));
      const cy = Math.max(-iy, Math.min(iy, y));
      if (cx !== x || cy !== y) {
        const L = Math.hypot(x - cx, y - cy) || 1;
        const nx = (x - cx) / L;
        const ny = (y - cy) / L;
        return { x: cx + nx * b.rc, y: cy + ny * b.rc, nx, ny };
      }
      const dx = b.hw - Math.abs(x);
      const dy = b.hh - Math.abs(y);
      return dx < dy
        ? { x: Math.sign(x || 1) * b.hw, y, nx: Math.sign(x || 1), ny: 0 }
        : { x, y: Math.sign(y || 1) * b.hh, nx: 0, ny: Math.sign(y || 1) };
    },
  };
}

// which side of each system a connection uses: any clear side-to-side gap → left/right,
// only truly stacked boxes (overlapping side to side) → top/bottom.
// (The EVE Dash Map uses a fixed 60 px gap here, which works with its wide auto-layout columns;
// with hand-placed 60% boxes the columns are closer, so a 60 px rule sent lines out of the bottom.)
export function facesBetween(A: Box, B: Box, E: AllianceEdge): [Face, Face] {
  const gapX = Math.abs(B.cx - A.cx) - A.hw - B.hw;
  const gapY = Math.abs(B.cy - A.cy) - A.hh - B.hh;
  if (gapX >= E.sideGap || gapX >= gapY) return B.cx >= A.cx ? ['R', 'L'] : ['L', 'R'];
  return B.cy >= A.cy ? ['B', 'T'] : ['T', 'B'];
}

// a point on the box edge, s px from the middle of a side (+ = down for L/R, right for T/B);
// past the end of the side it carries on round the corner
function perimeterPoint(b: Box, face: Face, s: number): Port {
  const { hw, hh } = b;
  let x: number;
  let y: number;
  if (face === 'R' || face === 'L') {
    const sx = face === 'R' ? 1 : -1;
    const rem = Math.abs(s) - hh;
    if (rem <= 0) {
      x = sx * hw;
      y = s;
    } else {
      x = sx * Math.max(-hw, hw - rem);
      y = Math.sign(s) * hh;
    }
  } else {
    const sy = face === 'B' ? 1 : -1;
    const rem = Math.abs(s) - hw;
    if (rem <= 0) {
      x = s;
      y = sy * hh;
    } else {
      x = Math.sign(s) * hw;
      y = sy * Math.max(-hh, hh - rem);
    }
  }
  const q = outline(b).snap(x, y);
  return { x: b.cx + q.x, y: b.cy + q.y, nx: q.nx, ny: q.ny };
}

// This connection's own joining point on system `nodeId`.
// Fixed "slots" on each side, one foot apart (E.portGap):
//  - the connection to the system most squarely alongside (left/right sides) or straight above/below
//    (top/bottom sides) takes the MIDDLE slot, so it can run as a straight line;
//  - the others fill outwards from the middle, on the side their other system is on
//    (ordered by where their other end is, so lines never cross).
// Adding a connection never moves the middle one.
// Bug 162 (13 Nov 2026): an EVEN number of lines on the TOP or BOTTOM side leaves the middle point empty - the
// lines sit evenly spaced and symmetrical either side of it (two systems side by side below one look balanced).
// The left and right sides keep the middle point as before.
export function portFor(
  nodeId: string,
  edgeId: string,
  nodes: Map<string, Node>,
  edges: Edge[],
  E: AllianceEdge,
): Port | null {
  const me = boxOf(nodes.get(nodeId), E);
  if (!me) return null;
  const list: { edgeId: string; face: Face; o: Box }[] = [];
  for (const e of edges) {
    if (e.hidden) continue;
    const other = e.source === nodeId ? e.target : e.target === nodeId ? e.source : null;
    if (other == null || other === nodeId) continue;
    const o = boxOf(nodes.get(other), E);
    if (!o) continue;
    list.push({ edgeId: e.id, face: facesBetween(me, o, E)[0], o });
  }
  const mine = list.find(it => it.edgeId === edgeId);
  if (!mine) return null;
  const face = mine.face;
  const vert = face === 'L' || face === 'R';
  // position along this side (down for L/R, right for T/B) and distance out from it
  const along = (b: Box) => (vert ? b.cy - me.cy : b.cx - me.cx);
  const across = (b: Box) => (vert ? Math.abs(b.cx - me.cx) : Math.abs(b.cy - me.cy));
  const same = list
    .filter(it => it.face === face)
    .sort((p, q) => along(p.o) - along(q.o) || across(p.o) - across(q.o) || p.edgeId.localeCompare(q.edgeId));
  // the middle slot: smallest sideways offset, then the nearest, then a fixed tie-break
  let k = 0;
  for (let j = 1; j < same.length; j++) {
    const a = same[j].o;
    const b = same[k].o;
    const d = Math.abs(along(a)) - Math.abs(along(b));
    // a tie: the nearest; then (two systems the same distance either side of the middle) the one below / to the
    // right, so the left and right sides of a system always choose the same way; then a fixed tie-break
    const tie =
      across(a) !== across(b)
        ? across(a) < across(b)
        : Math.abs(along(a) - along(b)) > 0.5
          ? along(a) > along(b)
          : same[j].edgeId < same[k].edgeId;
    if (d < -0.5 || (Math.abs(d) <= 0.5 && tie)) k = j;
  }
  const i = same.findIndex(it => it.edgeId === edgeId);
  const even = !vert && same.length % 2 === 0;
  const slot = (n: number) => (even ? n - (same.length - 1) / 2 : n - k) * E.portGap;
  // Bug 170 (14 Nov 2026): lines that run round a corner must not crowd the next side's own lines (or the lines
  // coming round from the opposite side). When the row reaches too far round one corner and there is room at the
  // other end, the whole row slides that way - the points stay one foot apart.
  const halfSide = vert ? me.hh : me.hw;
  const halfNext = vert ? me.hw : me.hh;
  const room = (next: Face) => {
    const n = list.filter(it => it.face === next).length;
    return halfSide + halfNext - (n ? ((n - 1) / 2 + 2) * E.portGap : E.portGap / 2);
  };
  const overStart = -slot(0) - room(vert ? 'T' : 'L'); // too far round the top (left) corner
  const overEnd = slot(same.length - 1) - room(vert ? 'B' : 'R'); // too far round the bottom (right) corner
  let slide = 0;
  if (overStart > 0 && overEnd > 0) slide = (overStart - overEnd) / 2;
  else if (overStart > 0) slide = Math.min(overStart, -overEnd);
  else if (overEnd > 0) slide = -Math.min(overEnd, -overStart);
  return perimeterPoint(me, face, slot(i) + slide);
}

const OPPOSITE: Record<Face, Face> = { L: 'R', R: 'L', T: 'B', B: 'T' };
const FACE_DIR: Record<Face, Pt> = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
// has this joining point run round the corner? (its edge does not face the side the line should leave by)
const ranRound = (p: Port, face: Face) => p.nx * FACE_DIR[face][0] + p.ny * FACE_DIR[face][1] <= 0.7;

// Bug 170 (14 Nov 2026): the sweep of a line whose joining point S on `box` has run round the corner (e.g. onto the
// bottom while its other system is to the left). It leaves straight out of the edge, curves gently sideways (first
// curve), runs across the gap and then turns towards its other end Z (second curve, the same S shape as a normal
// line). Everything grows with how far round the corner the point is, so the lines of one corner sit inside each
// other, evenly spaced: a point further round goes deeper before it turns sideways and turns towards Z earlier.
// Returned as points from S to Z; null = no room, use the plain curve.
// `sw` (from sweepWanted): the step from one line to the next, fitted to the real gap, and how many lines sweep
// follow: a line that leaves from the side itself, next to sweeping lines, turns where they do (r = its place,
// counted back from the corner)
type Sweep = {
  unit: number;
  rankMax: number;
  follow?: { end: 'a' | 'b'; r: number };
  glide?: { w: Pt; r: number; open: number; solo?: boolean } | 'plain';
};
function sweepPts(S: Pt, p: Port, face: Face, box: Box, Z: Pt, dz: Pt, E: AllianceEdge, sw: Sweep): Pt[] | null {
  const f = FACE_DIR[face];
  const n: Pt = [p.nx, p.ny];
  const dot = (u: Pt, v: Pt) => u[0] * v[0] + u[1] * v[1];
  // g: the way the point has run round (at right angles to f)
  const gs = Math.sign(-n[0] * f[1] + n[1] * f[0]) || 1;
  const g: Pt = [-f[1] * gs, f[0] * gs];
  const ng = dot(n, g);
  if (ng < 0.3) return null;
  const rel: Pt = [S[0] - box.cx, S[1] - box.cy];
  const halfF = f[0] !== 0 ? box.hw : box.hh;
  const halfG = f[0] !== 0 ? box.hh : box.hw;
  const rank = Math.max(0, halfF - dot(rel, f)) / E.portGap; // how many joining points round the corner
  const depth = sw.unit * (rank + 1);
  const t = Math.max(0, (halfG + depth - dot(rel, g)) / ng);
  const C: Pt = [S[0] + n[0] * t, S[1] + n[1] * t]; // corner of the first curve
  // every line of the corner turns sideways at the same place just past the system's side, so the first curves
  // sit inside each other like rings
  const a = rank * E.portGap + Math.max(sw.unit, 1) * E.sweepRound * 0.5;
  const Q: Pt = [C[0] + f[0] * a, C[1] + f[1] * a]; // here the line runs sideways
  const run = dot([Z[0] - Q[0], Z[1] - Q[1]], f);
  if (run < 4) return null;
  const gap = dot([Z[0] - box.cx, Z[1] - box.cy], f) - halfF; // from the system's side to Z
  const fromSide = dot([Q[0] - box.cx, Q[1] - box.cy], f) - halfF;
  const m = Math.min(
    run * 0.95,
    Math.max(
      run * 0.1,
      gap * E.sweepMid - Math.min(sw.unit, (gap * E.sweepMid) / (sw.rankMax + 2)) * (rank + 1) - fromSide,
    ),
  );
  const P1: Pt = [Q[0] + f[0] * m, Q[1] + f[1] * m];
  const kz = Math.min(run * 0.5, run - m); // never a tighter turn down than a normal line makes
  const P2: Pt = [Z[0] + dz[0] * kz, Z[1] + dz[1] * kz];
  const out: Pt[] = [];
  for (let i = 0; i < 12; i++) {
    const v = i / 12;
    const u = 1 - v;
    out.push([u * u * S[0] + 2 * u * v * C[0] + v * v * Q[0], u * u * S[1] + 2 * u * v * C[1] + v * v * Q[1]]);
  }
  for (let i = 0; i <= 48; i++) {
    const v = i / 48;
    const u = 1 - v;
    out.push([
      u * u * u * Q[0] + 3 * u * u * v * P1[0] + 3 * u * v * v * P2[0] + v * v * v * Z[0],
      u * u * u * Q[1] + 3 * u * u * v * P1[1] + 3 * u * v * v * P2[1] + v * v * v * Z[1],
    ]);
  }
  return out;
}

// Bug 170, smooth version (15 Nov 2026, trial tick box "Smooth corner lines"): a line pushed just outside the corner of the system in its way. It passes through W (its own
// place beside that corner) in one smooth run: out of the edge at S, leaning towards W, through W in the direction
// half-way between "from S" and "on to Z", then a round turn towards Z in the open, then on to Z like a normal line.
// null = no room, use the sweep above.
// (the angle in degrees, the lengths as a share of the distance)
const GLIDE = { maxAngle: 80, tightAngle: 30, spread: 1, kIn: 0.4, kOut: 0.45, kOn: 0.4, reach: 0.5, soloClear: 0.65 };
function glidePts(
  S: Pt,
  n: Pt,
  W: Pt,
  r: number,
  open: number,
  solo: boolean,
  Z: Pt,
  dz: Pt,
  f: Pt,
  g: Pt,
  E: AllianceEdge,
): Pt[] | null {
  const dot = (u: Pt, v: Pt) => u[0] * v[0] + u[1] * v[1];
  const SW: Pt = [W[0] - S[0], W[1] - S[1]];
  const WZ: Pt = [Z[0] - W[0], Z[1] - W[1]];
  const dG = dot(SW, g);
  const zF = dot(WZ, f);
  const d1 = Math.hypot(SW[0], SW[1]);
  const d2 = Math.hypot(WZ[0], WZ[1]);
  if (dG < 3 || dot(SW, f) < 1 || zF < 4 || d1 < 4 || d2 < 4) return null;
  // a line on its own at its corner: first try one plain curve that only leaves S on a shorter run, so it turns
  // towards its system sooner and passes the corner of the system in its way with at least GLIDE.soloClear of the usual room (no dogleg)
  if (solo) {
    const N: Pt = [(f[0] - g[0]) * Math.SQRT1_2, (f[1] - g[1]) * Math.SQRT1_2];
    const K: Pt = [W[0] - N[0] * r, W[1] - N[1] * r];
    const SZ: Pt = [Z[0] - S[0], Z[1] - S[1]];
    const kz = Math.max(E.minBend, Math.abs(dot(SZ, f)) * 0.5);
    const P2: Pt = [Z[0] + dz[0] * kz, Z[1] + dz[1] * kz];
    for (let t = 0.9; t > 0.14; t -= 0.05) {
      const P1: Pt = [S[0] + n[0] * kz * t, S[1] + n[1] * kz * t];
      const pts: Pt[] = [];
      let sc = Infinity;
      for (let i = 0; i <= 60; i++) {
        const v = i / 60;
        const u = 1 - v;
        pts.push([
          u * u * u * S[0] + 3 * u * u * v * P1[0] + 3 * u * v * v * P2[0] + v * v * v * Z[0],
          u * u * u * S[1] + 3 * u * u * v * P1[1] + 3 * u * v * v * P2[1] + v * v * v * Z[1],
        ]);
        if (i) {
          const a: Pt = [pts[i - 1][0] - K[0], pts[i - 1][1] - K[1]];
          const b: Pt = [pts[i][0] - K[0], pts[i][1] - K[1]];
          const ca = N[0] * a[1] - N[1] * a[0];
          const cb = N[0] * b[1] - N[1] * b[0];
          if (ca === 0 || ca * cb < 0) {
            const w = ca / (ca - cb);
            sc = Math.min(sc, dot([a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w], N));
          }
        }
      }
      if (sc !== Infinity && sc >= r * GLIDE.soloClear) return pts;
    }
  }
  const bx = SW[0] / d1 + WZ[0] / d2;
  const by = SW[1] / d1 + WZ[1] / d2;
  const thRaw = Math.atan2(bx * g[0] + by * g[1], bx * f[0] + by * f[1]);
  // the first part: straight out of the edge down to the line's own depth (the lines of one corner sit inside
  // each other, r apart from the corner of the system in the way), then round that corner through W.
  // With little room (W nearly level with S) the run in to W stays at that depth; with room it leans in to W.
  const d = dG - r * (1 - Math.SQRT1_2);
  if (d < 1.5) return null;
  const k1 = Math.max(1.5, Math.min(GLIDE.kOut * d1, d));
  const lean = Math.max(0, Math.min(1, (dG / d1 - 0.35) / 0.35));
  // with little room the line passes the corner at a shallow angle and turns after it, in the open, so the turn is
  // not squeezed against that corner
  const DEG = Math.PI / 180;
  // (a line on its own at its corner never passes shallower than the way it comes in from S: when it is already
  // heading steeply on to its system it would flatten out at the corner and turn back, a dogleg)
  const capOpen = (GLIDE.tightAngle + (GLIDE.maxAngle - GLIDE.tightAngle) * open) * DEG;
  const cap = solo ? Math.max(capOpen, Math.atan2(dG, dot(SW, f))) : capOpen;
  const th = Math.max(0, Math.min(cap, thRaw));
  const dir = (a: number): Pt => [f[0] * Math.cos(a) + g[0] * Math.sin(a), f[1] * Math.cos(a) + g[1] * Math.sin(a)];
  const T = dir(th);
  const dMin = d * (1 - lean) + 0.5 * dG * lean;
  const k2 = Math.min(GLIDE.kIn * d1, (dG - dMin) / Math.max(Math.sin(th), 0.05));
  const k4 = Math.max(Math.min(E.minBend, zF * 0.9), zF * 0.5);
  const A1: Pt = [S[0] + n[0] * k1, S[1] + n[1] * k1];
  const A2: Pt = [W[0] - T[0] * k2, W[1] - T[1] * k2];
  const B2: Pt = [Z[0] + dz[0] * k4, Z[1] + dz[1] * k4];
  // after W: a round turn (part of a circle) until the line points at the far end's run-in, then straight on to it.
  // A line further out from the corner turns on a bigger circle, so the lines stay inside each other.
  const WB: Pt = [B2[0] - W[0], B2[1] - W[1]];
  // the circle: bigger for a line further out; the turn stops early when the far end is too near for all of it
  const wide = E.portGap + GLIDE.spread * r;
  const fRoom = 0.9 * dot(WB, f);
  const psi = Math.max(
    th,
    Math.min(88 * DEG, Math.atan2(dot(WB, g), dot(WB, f)), Math.asin(Math.min(1, Math.sin(th) + fRoom / wide))),
  );
  const turn = psi - th;
  let V = W;
  let C1 = W;
  let C2 = W;
  if (turn > 0.05) {
    const R = Math.max(1, Math.min(wide, (0.5 * dot(WB, g)) / Math.max(Math.cos(th) - Math.cos(psi), 0.01)));
    const side = (a: number): Pt => [
      -f[0] * Math.sin(a) + g[0] * Math.cos(a),
      -f[1] * Math.sin(a) + g[1] * Math.cos(a),
    ];
    const m0 = side(th);
    const m1 = side(psi);
    const h = (4 / 3) * Math.tan(turn / 4) * R;
    const tv = dir(psi);
    V = [W[0] + R * (m0[0] - m1[0]), W[1] + R * (m0[1] - m1[1])];
    C1 = [W[0] + T[0] * h, W[1] + T[1] * h];
    C2 = [V[0] - tv[0] * h, V[1] - tv[1] * h];
  }
  const TV = dir(psi);
  const VZ: Pt = [Z[0] - V[0], Z[1] - V[1]];
  const k3 = Math.min(GLIDE.kOn * Math.hypot(VZ[0], VZ[1]), (GLIDE.reach * dot(VZ, f)) / Math.max(Math.cos(psi), 0.15));
  const B1: Pt = [V[0] + TV[0] * k3, V[1] + TV[1] * k3];
  const out: Pt[] = [];
  const cub = (a: Pt, b: Pt, c: Pt, d: Pt, v: number): Pt => {
    const u = 1 - v;
    return [
      u * u * u * a[0] + 3 * u * u * v * b[0] + 3 * u * v * v * c[0] + v * v * v * d[0],
      u * u * u * a[1] + 3 * u * u * v * b[1] + 3 * u * v * v * c[1] + v * v * v * d[1],
    ];
  };
  const n1 = 20;
  const n2 = 36;
  for (let i = 0; i < n1; i++) out.push(cub(S, A1, A2, W, i / n1));
  if (V !== W) for (let i = 0; i < 10; i++) out.push(cub(W, C1, C2, V, i / 10));
  for (let i = 0; i <= n2; i++) out.push(cub(V, B1, B2, Z, i / n2));
  return out;
}

// the curve: leaves A straight out of its edge at pa, arrives straight into B at pb
export function curveBetween(A: Box, B: Box, pa: Port, pb: Port, E: AllianceEdge, sweep?: Sweep | null): Curve {
  const [fa] = facesBetween(A, B, E);
  const fb = OPPOSITE[fa];
  const P0: Pt = [pa.x, pa.y];
  const P3: Pt = [pb.x, pb.y];
  const along = fa === 'R' || fa === 'L' ? Math.abs(P3[0] - P0[0]) : Math.abs(P3[1] - P0[1]);
  const k = Math.max(E.minBend, along * 0.5);
  const c: Curve = {
    P0,
    P1: [P0[0] + pa.nx * k, P0[1] + pa.ny * k],
    P2: [P3[0] + pb.nx * k, P3[1] + pb.ny * k],
    P3,
    ta: [pa.nx, pa.ny],
    tb: [pb.nx, pb.ny],
  };
  if (!sweep) return c;
  // bug 170: a line that starts round a corner at exactly one end sweeps round
  const ra = ranRound(pa, fa);
  const rb = ranRound(pb, fb);
  if (!ra && !rb && sweep.follow) {
    const atA = sweep.follow.end === 'a';
    const S = atA ? P0 : P3;
    const Z = atA ? P3 : P0;
    const f = FACE_DIR[atA ? fa : fb];
    const dz: Pt = atA ? [pb.nx, pb.ny] : [pa.nx, pa.ny];
    const run = (Z[0] - S[0]) * f[0] + (Z[1] - S[1]) * f[1];
    if (run < 4) return c;
    const hs = Math.min(sweep.unit, (run * E.sweepMid) / (sweep.rankMax + 2));
    const m = Math.min(run * 0.95, Math.max(run * 0.1, run * E.sweepMid - hs * (sweep.follow.r + 1)));
    const kz = Math.min(run * 0.5, run - m);
    const nearS: Pt = [S[0] + f[0] * m, S[1] + f[1] * m];
    const nearZ: Pt = [Z[0] + dz[0] * kz, Z[1] + dz[1] * kz];
    return atA ? { ...c, P1: nearS, P2: nearZ } : { ...c, P1: nearZ, P2: nearS };
  }
  if (ra !== rb && sweep.glide === 'plain') return c;
  if (ra !== rb && sweep.glide && sweep.glide !== 'plain') {
    const S = ra ? P0 : P3;
    const p = ra ? pa : pb;
    const q = ra ? pb : pa;
    const f = FACE_DIR[ra ? fa : fb];
    const gs = Math.sign(-p.nx * f[1] + p.ny * f[0]) || 1;
    const g: Pt = [-f[1] * gs, f[0] * gs];
    const pts = glidePts(
      S,
      [p.nx, p.ny],
      sweep.glide.w,
      sweep.glide.r,
      sweep.glide.open,
      !!sweep.glide.solo,
      ra ? P3 : P0,
      [q.nx, q.ny],
      f,
      g,
      E,
    );
    if (pts) return { ...c, pts: ra ? pts : pts.reverse() };
  }
  if (ra !== rb) {
    const pts = ra
      ? sweepPts(P0, pa, fa, A, P3, [pb.nx, pb.ny], E, sweep)
      : sweepPts(P3, pb, fb, B, P0, [pa.nx, pa.ny], E, sweep)?.reverse();
    if (pts) return { ...c, pts };
  }
  return c;
}

export const reverseCurve = (c: Curve): Curve => ({
  P0: c.P3,
  P1: c.P2,
  P2: c.P1,
  P3: c.P0,
  ta: c.tb,
  tb: c.ta,
  pts: c.pts ? [...c.pts].reverse() : undefined,
});

const f1 = (v: number) => v.toFixed(1);
export const curveD = (c: Curve) => (c.pts ? pointsD(c.pts) : plainD(c));
const plainD = (c: Curve) =>
  `M${f1(c.P0[0])},${f1(c.P0[1])} C${f1(c.P1[0])},${f1(c.P1[1])} ${f1(c.P2[0])},${f1(c.P2[1])} ${f1(c.P3[0])},${f1(c.P3[1])}`;

// point and direction (degrees) at t (0…1)
export function curveAt(c: Curve, t: number) {
  if (c.pts) return pointsAt(c.pts, t);
  const u = 1 - t;
  const p = (i: 0 | 1) => u * u * u * c.P0[i] + 3 * u * u * t * c.P1[i] + 3 * u * t * t * c.P2[i] + t * t * t * c.P3[i];
  const dv = (i: 0 | 1) =>
    3 * u * u * (c.P1[i] - c.P0[i]) + 6 * u * t * (c.P2[i] - c.P1[i]) + 3 * t * t * (c.P3[i] - c.P2[i]);
  return { x: p(0), y: p(1), ang: (Math.atan2(dv(1), dv(0)) * 180) / Math.PI };
}

// The meniscus foot where curve `c` arrives at box `b` (at c.P3): the line's two sides curve
// smoothly out along the edge, footW wide in all, starting footUp px back up the line.
// The inner part of the shape is hidden under the box.
export function footPath(c: Curve, b: Box, w0: number, E: AllianceEdge): string {
  const { footW, footUp } = E;
  const end = { x: c.P3[0], y: c.P3[1] };
  const nx = c.tb[0];
  const ny = c.tb[1];
  const ex = -ny;
  const ey = nx; // out of the edge / along the edge
  const O = outline(b);
  const h0 = w0 / 2;
  const onEdge = (x: number, y: number): Pt => {
    const q = O.snap(x - b.cx, y - b.cy);
    return [b.cx + q.x - q.nx, b.cy + q.y - q.ny]; // just under the border
  };
  let t = 1;
  let at = curveAt(c, 1);
  for (let i = 0; i < 60; i++) {
    t -= 0.005;
    at = curveAt(c, t);
    if (Math.hypot(at.x - end.x, at.y - end.y) >= footUp) break;
  }
  const r = (at.ang * Math.PI) / 180;
  const dx = Math.cos(r);
  const dy = Math.sin(r); // pointing towards the system
  let cnx = -dy;
  let cny = dx;
  if (cnx * ex + cny * ey < 0) {
    cnx = -cnx;
    cny = -cny;
  }
  const side = (sg: number) => {
    const S: Pt = [at.x + cnx * h0 * sg, at.y + cny * h0 * sg];
    const Q: Pt = [end.x + ex * h0 * sg, end.y + ey * h0 * sg];
    const P = onEdge(end.x + ex * (footW / 2) * sg, end.y + ey * (footW / 2) * sg);
    const k = 0.55;
    const L = Math.hypot(Q[0] - S[0], Q[1] - S[1]) * k;
    return {
      S,
      P,
      c1: [S[0] + dx * L, S[1] + dy * L] as Pt,
      c2: [P[0] + (Q[0] - P[0]) * k, P[1] + (Q[1] - P[1]) * k] as Pt,
    };
  };
  const a = side(1);
  const z = side(-1);
  const inside: Pt = [end.x - nx * E.inset, end.y - ny * E.inset];
  const pt = (p: Pt) => `${f1(p[0])},${f1(p[1])}`;
  return `M${pt(a.S)} C${pt(a.c1)} ${pt(a.c2)} ${pt(a.P)} L${pt(inside)} L${pt(z.P)} C${pt(z.c2)} ${pt(z.c1)} ${pt(z.S)} Z`;
}

// ── used by the bubbles / watching eyes layer (components/AllianceEnds) ──

// the whole curve of one connection, with both joining points (same numbers the line itself uses)
export function edgeCurveOf(edge: Edge, nodes: Map<string, Node>, edges: Edge[], E: AllianceEdge) {
  const A = boxOf(nodes.get(edge.source), E);
  const B = boxOf(nodes.get(edge.target), E);
  if (!A || !B) return null;
  const pa = portFor(edge.source, edge.id, nodes, edges, E);
  const pb = portFor(edge.target, edge.id, nodes, edges, E);
  if (!pa || !pb) return null;
  return { A, B, pa, pb, c: connectionCurve(A, B, pa, pb, E, nodes, edge.source, edge.target, edges) };
}

// distance from a point to the outside of a box's outline (negative = inside it)
export function distToBox(b: Box, x: number, y: number) {
  const px = x - b.cx;
  const py = y - b.cy;
  const qx = Math.abs(px) - (b.hw - b.rc);
  const qy = Math.abs(py) - (b.hh - b.rc);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - b.rc;
}

// Bug 170: does this line sweep? Only a line that starts round a corner (at exactly one end), and only when its plain
// curve - or the plain curve of a line further round the same corner - would run over or very close to a system it
// is not connected to. With nothing in the way the plain curve is kept.
function cornerRank(p: Port, face: Face, box: Box, E: AllianceEdge) {
  const f = FACE_DIR[face];
  const gs = Math.sign(-p.nx * f[1] + p.ny * f[0]) || 1;
  const halfF = f[0] !== 0 ? box.hw : box.hh;
  return { gs, rank: Math.max(0, halfF - ((p.x - box.cx) * f[0] + (p.y - box.cy) * f[1])) / E.portGap };
}
function runsOverSystem(c: Curve, E: AllianceEdge, nodes: Map<string, Node>, aId: string, bId: string) {
  const pts: Pt[] = [];
  for (let i = 0; i <= 40; i++) {
    const p = curveAt(c, i / 40);
    pts.push([p.x, p.y]);
  }
  let hit = false;
  nodes.forEach((n, id) => {
    if (hit || id === aId || id === bId || n.hidden) return;
    const b = boxOf(n, E);
    if (b && pts.some(([x, y]) => distToBox(b, x, y) < E.sweepClear)) hit = true;
  });
  return hit;
}
// the lines of one corner of system `id` (side `face`, round the corner on the `gs` side): is one of them, at
// `minRank` or further round, blocked? how far round do they go?
function cornerGroup(
  id: string,
  me: Box,
  face: Face,
  gs: number,
  minRank: number,
  skip: string | null,
  E: AllianceEdge,
  nodes: Map<string, Node>,
  edges: Edge[],
) {
  let wanted = false;
  let rankMax = -1;
  for (const e of edges) {
    if (e.hidden) continue;
    const other = e.source === id ? e.target : e.target === id ? e.source : null;
    if (other == null || other === id || other === skip) continue;
    const o = boxOf(nodes.get(other), E);
    if (!o || facesBetween(me, o, E)[0] !== face) continue;
    const q = portFor(id, e.id, nodes, edges, E);
    if (!q || !ranRound(q, face)) continue;
    const theirs = cornerRank(q, face, me, E);
    if (theirs.gs !== gs) continue;
    rankMax = Math.max(rankMax, theirs.rank);
    if (wanted || theirs.rank < minRank) continue;
    const qo = portFor(other, e.id, nodes, edges, E);
    if (qo && runsOverSystem(curveBetween(me, o, q, qo, E), E, nodes, id, other)) wanted = true;
  }
  return { wanted, rankMax };
}
// the step from one sweeping line to the next: the lines share the real gap (measured from where the systems are
// now) between this system and the nearest one they pass in front of, up to E.sweepStep each
function sweepUnit(
  id: string,
  me: Box,
  face: Face,
  gs: number,
  rankMax: number,
  E: AllianceEdge,
  nodes: Map<string, Node>,
) {
  const f = FACE_DIR[face];
  const gv: Pt = [-f[1] * gs, f[0] * gs];
  const horiz = f[0] !== 0;
  const halfF = horiz ? me.hw : me.hh;
  const halfG = horiz ? me.hh : me.hw;
  const from = halfF - (rankMax + 1) * E.portGap; // the strip the lines cross, along f from this system's middle
  let gap = Infinity;
  nodes.forEach((n, nid) => {
    if (nid === id || n.hidden) return;
    const b = boxOf(n, E);
    if (!b) return;
    const df = (b.cx - me.cx) * f[0] + (b.cy - me.cy) * f[1];
    const bf = horiz ? b.hw : b.hh;
    if (df + bf < from || df - bf > halfF + E.portGap) return;
    const dg = (b.cx - me.cx) * gv[0] + (b.cy - me.cy) * gv[1] - (horiz ? b.hh : b.hw) - halfG;
    if (dg > 0) gap = Math.min(gap, dg);
  });
  return Math.min(E.sweepStep, gap / (rankMax + 2.5));
}
// Bug 170, smooth version: where each line of one corner passes the corner of the system in its way. The line furthest round passes
// E.sweepClear from that corner; each next line passes at least a foot (E.portGap) further out - but a line whose plain curve
// already passes further out than that is left alone (so with room the lines stay spread out).
// Returns for every line (by the other system's id) its point W, or 'plain'; null = cannot be worked out here.
function glidePlan(
  id: string,
  me: Box,
  face: Face,
  gs: number,
  E: AllianceEdge,
  nodes: Map<string, Node>,
  edges: Edge[],
): Map<string, { w: Pt; r: number; open: number; solo?: boolean } | 'plain'> | null {
  const f = FACE_DIR[face];
  const g: Pt = [-f[1] * gs, f[0] * gs];
  const horiz = f[0] !== 0;
  const halfF = horiz ? me.hw : me.hh;
  const halfG = horiz ? me.hh : me.hw;
  const lines: { other: string; rank: number; c: Curve; S: Pt }[] = [];
  for (const e of edges) {
    if (e.hidden) continue;
    const other = e.source === id ? e.target : e.target === id ? e.source : null;
    if (other == null || other === id) continue;
    const o = boxOf(nodes.get(other), E);
    if (!o || facesBetween(me, o, E)[0] !== face) continue;
    const q = portFor(id, e.id, nodes, edges, E);
    if (!q || !ranRound(q, face)) continue;
    const r = cornerRank(q, face, me, E);
    if (r.gs !== gs) continue;
    const qo = portFor(other, e.id, nodes, edges, E);
    if (!qo || ranRound(qo, OPPOSITE[face])) return null;
    lines.push({ other, rank: r.rank, c: curveBetween(me, o, q, qo, E), S: [q.x, q.y] });
  }
  if (!lines.length) return null;
  lines.sort((a, b) => b.rank - a.rank);
  const rankMax = lines[0].rank;
  // the system in the way: the nearest one the lines pass in front of (the same choice as sweepUnit)
  const from = halfF - (rankMax + 1) * E.portGap;
  let gap = Infinity;
  let ob: Box | null = null;
  nodes.forEach((n, nid) => {
    if (nid === id || n.hidden) return;
    const b = boxOf(n, E);
    if (!b) return;
    const df = (b.cx - me.cx) * f[0] + (b.cy - me.cy) * f[1];
    const bf = horiz ? b.hw : b.hh;
    if (df + bf < from || df - bf > halfF + E.portGap) return;
    const dg = (b.cx - me.cx) * g[0] + (b.cy - me.cy) * g[1] - (horiz ? b.hh : b.hw) - halfG;
    if (dg > 0 && dg < gap) {
      gap = dg;
      ob = b;
    }
  });
  const out = new Map<string, { w: Pt; r: number; open: number; solo?: boolean } | 'plain'>();
  if (!ob) return null;
  const B: Box = ob;
  // its corner nearest the lines, and the way the lines step out from it (diagonally away from it)
  const K: Pt = [
    B.cx + f[0] * (horiz ? B.hw : B.hh) - g[0] * (horiz ? B.hh : B.hw),
    B.cy + f[1] * (horiz ? B.hw : B.hh) - g[1] * (horiz ? B.hh : B.hw),
  ];
  const N: Pt = [(f[0] - g[0]) * Math.SQRT1_2, (f[1] - g[1]) * Math.SQRT1_2];
  // room for the steps: the furthest line out still drops one step before it turns (gap), and every line stays
  // clear of the systems the lines go to
  const n = lines.length;
  const clear = Math.min(E.sweepClear, gap / (n + 1));
  let roomF = Infinity;
  for (const l of lines) {
    const o = boxOf(nodes.get(l.other), E);
    if (!o) continue;
    const d = (o.cx - K[0]) * f[0] + (o.cy - K[1]) * f[1] - (horiz ? o.hw : o.hh);
    roomF = Math.min(roomF, d - 2 * clear);
  }
  const step = Math.max(0.5, Math.min(E.portGap, (gap - clear) / n, roomF / Math.max(1, n - 1)));
  // how open the gap is: 0 = hardly more than the lines need, 1 = plenty (the same for every line of the corner)
  const open = Math.max(0, Math.min(1, (gap - 2 * E.portGap) / (2 * E.portGap)));
  let need = clear;
  for (const l of lines) {
    // where the plain curve crosses the line of steps (s = how far out from the corner)
    let sc = Infinity;
    let prev: Pt | null = null;
    let hit = false;
    for (let i = 0; i <= 80; i++) {
      const p = curveAt(l.c, i / 80);
      const cur: Pt = [p.x - K[0], p.y - K[1]];
      if (distToBox(B, p.x, p.y) < clear * 0.5) hit = true;
      if (prev) {
        const a = N[0] * prev[1] - N[1] * prev[0];
        const b = N[0] * cur[1] - N[1] * cur[0];
        if (a === 0 || a * b < 0) {
          const t = a / (a - b);
          sc = Math.min(sc, (prev[0] + (cur[0] - prev[0]) * t) * N[0] + (prev[1] + (cur[1] - prev[1]) * t) * N[1]);
        }
      }
      prev = cur;
    }
    if (sc === Infinity && hit) return null;
    if (sc >= need - 0.01) {
      out.set(l.other, 'plain');
      if (sc !== Infinity) need = sc + step;
    } else {
      out.set(l.other, { w: [K[0] + N[0] * need, K[1] + N[1] * need], r: need, open, solo: n === 1 });
      need += step;
    }
  }
  return out;
}
// true = a side line next to smooth corner lines turns in step with them again (the way it was before)
const FOLLOW_SMOOTH = false;
function sweepWanted(
  A: Box,
  B: Box,
  pa: Port,
  pb: Port,
  E: AllianceEdge,
  nodes: Map<string, Node>,
  edges: Edge[],
  aId: string,
  bId: string,
): Sweep | null {
  const [fa] = facesBetween(A, B, E);
  const fb = OPPOSITE[fa];
  const ra = ranRound(pa, fa);
  const rb = ranRound(pb, fb);
  if (ra && rb) return null;
  if (ra !== rb) {
    const id = ra ? aId : bId;
    const me = ra ? A : B;
    const face = ra ? fa : fb;
    const mine = cornerRank(ra ? pa : pb, face, me, E);
    if (E.glideOn) {
      const plan = glidePlan(id, me, face, mine.gs, E, nodes, edges);
      const w = plan?.get(ra ? bId : aId);
      if (w) return { unit: 0, rankMax: mine.rank, glide: w };
    }
    const grp = cornerGroup(id, me, face, mine.gs, mine.rank, ra ? bId : aId, E, nodes, edges);
    if (!grp.wanted && !runsOverSystem(curveBetween(A, B, pa, pb, E), E, nodes, aId, bId)) return null;
    const rankMax = Math.max(mine.rank, grp.rankMax);
    return { unit: sweepUnit(id, me, face, mine.gs, rankMax, E, nodes), rankMax };
  }
  // a line that leaves from the side itself: follows the sweeping lines of the corner it heads towards
  for (const end of ['a', 'b'] as const) {
    const me = end === 'a' ? A : B;
    const o = end === 'a' ? B : A;
    const id = end === 'a' ? aId : bId;
    const face = end === 'a' ? fa : fb;
    const p = end === 'a' ? pa : pb;
    const f = FACE_DIR[face];
    const along = -(o.cx - me.cx) * f[1] + (o.cy - me.cy) * f[0];
    if (Math.abs(along) < 1) continue;
    const gs = Math.sign(along);
    const grp = cornerGroup(id, me, face, gs, -Infinity, null, E, nodes, edges);
    if (!grp.wanted) continue;
    // with the smooth corner lines the corner line hardly moves, so its neighbour on the side stays where it is
    if (!FOLLOW_SMOOTH && E.glideOn && glidePlan(id, me, face, gs, E, nodes, edges)) continue;
    const halfG = f[0] !== 0 ? me.hh : me.hw;
    const r = -(halfG - (-(p.x - me.cx) * f[1] + (p.y - me.cy) * f[0]) * gs) / E.portGap;
    return { unit: sweepUnit(id, me, face, gs, grp.rankMax, E, nodes), rankMax: grp.rankMax, follow: { end, r } };
  }
  return null;
}

export function connectionCurve(
  A: Box,
  B: Box,
  pa: Port,
  pb: Port,
  E: AllianceEdge,
  nodes: Map<string, Node>,
  aId: string,
  bId: string,
  edges?: Edge[],
): Curve {
  return curveBetween(A, B, pa, pb, E, edges ? sweepWanted(A, B, pa, pb, E, nodes, edges, aId, bId) : null);
}

// smooth path through the points (Catmull-Rom turned into curves)
function pointsD(p: Pt[]): string {
  let d = `M${f1(p[0][0])},${f1(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)];
    const b = p[i];
    const q = p[i + 1];
    const z = p[Math.min(p.length - 1, i + 2)];
    d += ` C${f1(b[0] + (q[0] - a[0]) / 6)},${f1(b[1] + (q[1] - a[1]) / 6)} ${f1(q[0] - (z[0] - b[0]) / 6)},${f1(q[1] - (z[1] - b[1]) / 6)} ${f1(q[0])},${f1(q[1])}`;
  }
  return d;
}

// point and direction at t (0…1) along the points
function pointsAt(p: Pt[], t: number) {
  const n = p.length - 1;
  const f = Math.max(0, Math.min(n, t * n));
  const i = Math.min(n - 1, Math.floor(f));
  const r = f - i;
  const x = p[i][0] + (p[i + 1][0] - p[i][0]) * r;
  const y = p[i][1] + (p[i + 1][1] - p[i][1]) * r;
  const a = p[Math.max(0, i - 1)];
  const z = p[Math.min(n, i + 2)];
  const dx = r < 0.5 ? p[i + 1][0] - a[0] : z[0] - p[i][0];
  const dy = r < 0.5 ? p[i + 1][1] - a[1] : z[1] - p[i][1];
  return { x, y, ang: (Math.atan2(dy, dx) * 180) / Math.PI };
}
