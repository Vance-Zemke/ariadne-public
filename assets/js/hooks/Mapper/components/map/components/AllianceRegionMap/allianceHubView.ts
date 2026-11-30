// Alliance Map theme — bug 19 (1 Nov 2026): the "Go to Thera" / "Go to Turnur" view on the region map.
// Thera (or Turnur) as one box in the middle; every system it has a public hole to (EVE Scout) placed round it
// on one or more oval rings, in order clockwise from the top: high-sec, low-sec, null-sec, then wormhole
// systems; inside each group by region A–Z, then name A–Z (wormhole systems by class, then name).
import { THERA_ID, TURNUR_ID } from './allianceRegionPublic';

// the region map's "start id" for a hub view (so the wormhole map's "Region map" list can open one)
export const HUB_PREFIX = 'hub:';
export const hubStartId = (hub: string) => HUB_PREFIX + hub;
export const hubOfStartId = (id: string) => {
  if (!id.startsWith(HUB_PREFIX)) return null;
  const h = id.slice(HUB_PREFIX.length);
  return h === THERA_ID || h === TURNUR_ID ? h : null;
};

export type HubItem = {
  id: string;
  name: string;
  sec: number; // k-space security (wormhole systems: -1)
  region: number; // k-space region id (wormhole systems: 0)
  regionName: string;
  wh?: string; // wormhole system: its class ("C3"); undefined = k-space
};

// 0 high-sec, 1 low-sec, 2 null-sec, 3 wormhole (EVE rounding: 0 < sec < 0.05 shows 0.1 = low-sec)
const groupOf = (it: HubItem) => (it.wh ? 3 : it.sec >= 0.45 ? 0 : it.sec > 0 ? 1 : 2);
const classNum = (c?: string) => {
  const m = /^C(\d+)$/.exec(c ?? '');
  return m ? Number(m[1]) : 99;
};
export const sortHubItems = (items: HubItem[]) =>
  [...items].sort(
    (a, b) =>
      groupOf(a) - groupOf(b) ||
      (a.wh ? classNum(a.wh) - classNum(b.wh) : a.regionName.localeCompare(b.regionName)) ||
      a.name.localeCompare(b.name),
  );

// ── the rings ──
// box size on the region map (W × H); every ring is an oval (wider than tall, like the boxes)
const RX0 = 396; // round 2 (2 Nov 2026 evening): everything spread 20% further (was 330)
const RY0 = 210; // round 2 (2 Nov 2026 evening): everything spread 20% further (was 175)
const DRX = 288; // round 2 (2 Nov 2026 evening): everything spread 20% further (was 240)
const DRY = 192; // round 2 (2 Nov 2026 evening): everything spread 20% further (was 160)
const STEP = 312; // round 2 (2 Nov 2026 evening): everything spread 20% further (was 260)
// bug 82 follow-up (4 Nov 2026): ONLY the inner ring moves out (room for the signatures on its short
// lines); the outer rings stay where they were
const INNER = 1.25;
const ringRx = (i: number) => (i === 0 ? RX0 * INNER : RX0 + i * DRX);
const ringRy = (i: number) => (i === 0 ? RY0 * INNER : RY0 + i * DRY);

// an oval's points, `count` of them, evenly spaced ALONG the oval, starting at angle a0 (0 = top, clockwise)
const ovalPoints = (rx: number, ry: number, count: number, a0: number) => {
  const N = 720;
  const pts: [number, number][] = [];
  const len: number[] = [0];
  for (let i = 0; i <= N; i++) {
    const t = a0 + (i / N) * Math.PI * 2;
    pts.push([rx * Math.sin(t), -ry * Math.cos(t)]);
    if (i) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = len[N];
  const out: [number, number][] = [];
  let j = 0;
  for (let c = 0; c < count; c++) {
    const want = (c / count) * total;
    while (j < N && len[j + 1] < want) j++;
    const f = (want - len[j]) / Math.max(1e-9, len[j + 1] - len[j]);
    out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f]);
  }
  return out;
};
// Ramanujan's oval length
const ovalLength = (rx: number, ry: number) => Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));

// `count` spots round the middle (0, 0), sorted clockwise from the top (inner ring first on the same angle)
export const hubSlots = (count: number): { x: number; y: number }[] => {
  if (count <= 0) return [];
  const caps: number[] = [];
  let room = 0;
  while (room < count) {
    const i = caps.length;
    const cap = Math.max(1, Math.floor(ovalLength(ringRx(i), ringRy(i)) / STEP));
    caps.push(cap);
    room += cap;
  }
  // share the boxes between the rings in proportion to their room, so every ring is evenly spaced
  const per = caps.map(c => Math.floor((c * count) / room));
  let left = count - per.reduce((a, b) => a + b, 0);
  for (let i = caps.length - 1; left > 0; i = (i - 1 + caps.length) % caps.length)
    if (per[i] < caps[i]) {
      per[i]++;
      left--;
    }
  const spots: { x: number; y: number; a: number; r: number }[] = [];
  per.forEach((n, i) => {
    if (!n) return;
    // every other ring turned by half a step, so lines to the outer boxes pass between the inner ones
    const a0 = i % 2 ? Math.PI / n : 0;
    for (const [x, y] of ovalPoints(ringRx(i), ringRy(i), n, a0)) {
      let a = Math.atan2(x, -y);
      if (a < -1e-6) a += Math.PI * 2;
      spots.push({ x, y, a, r: i });
    }
  });
  spots.sort((p, q) => p.a - q.a || p.r - q.r);
  return spots.map(({ x, y }) => ({ x, y }));
};
