// Alliance Map theme — the orange box-shaped crosshair (19 Oct 2026, job J; used everywhere since job P):
// a rounded box just outside a system box with four short arms, that shrinks from 3x onto the system and then
// fades (CSS .PingBox, 2 s). Used for every crosshair on the region map and on the wormhole map.
// w, h = the system box's size; u = size of the gap and the arms (1 = region map units, boxes 50 high).
import classes from './AllianceRegionMap.module.scss';

// gap / len (9 Nov 2026, region map only): a bigger gap so it goes round the widest Additional Info band, and
// shorter arms; the wormhole map keeps the old sizes
export const PingBoxShape = ({
  w,
  h,
  u = 1,
  gap,
  len: armLen,
}: {
  w: number;
  h: number;
  u?: number;
  gap?: number;
  len?: number;
}) => {
  const p = gap ?? 8 * u; // gap between the system box and the orange box
  const r = gap != null ? 5 + gap : 9 * u; // the rounded corner (with a gap: like the purple focus mark)
  return (
    <g className={classes.PingBox}>
      <rect x={-w / 2 - p} y={-h / 2 - p} width={w + 2 * p} height={h + 2 * p} rx={r} />
      {/* 9 Nov 2026: the four arms turned the same way as the purple focus mark (bug 100): each lies on the line
          from the middle of the box through a corner, starts at the rounded corner and points at the middle,
          so they don't cover connection lines leaving the box sideways, up or down */}
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sy]) => {
        const a = w / 2 + p;
        const b = h / 2 + p;
        // where the line from the middle to the corner meets the rounded corner (larger root)
        const qa = a * a + b * b;
        const qb = a * (a - r) + b * (b - r);
        const qc = (a - r) * (a - r) + (b - r) * (b - r) - r * r;
        const t = (qb + Math.sqrt(qb * qb - qa * qc)) / qa;
        const L = Math.sqrt(qa);
        const x1 = sx * a * t;
        const y1 = sy * b * t;
        const len = armLen ?? 70 * u; // the same length as the old straight arms
        return (
          <line key={`${sx}${sy}`} x1={x1} y1={y1} x2={x1 + ((sx * a) / L) * len} y2={y1 + ((sy * b) / L) * len} />
        );
      })}
    </g>
  );
};
