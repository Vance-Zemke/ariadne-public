// Alliance Map theme — after a half wormhole card on the region map is clicked (18 Oct 2026):
// the wormhole map stays where it is, unless that system is off-screen — then it moves just enough to
// bring it on screen — and the orange box-shaped crosshair (AlliancePingBox, the same as on the region map,
// since 19 Oct 2026 job P) shrinks onto the system box.
// Nothing is selected. Lives inside the wormhole map's drawing (React Flow).
import { useEffect, useState } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { Node, useReactFlow, useStore } from 'reactflow';
import classes from './AllianceRegionMap.module.scss';
import nodeClasses from '../SolarSystemNode/SolarSystemNodeAlliance.module.scss';
import { PingBoxShape } from './AlliancePingBox';
import { FOLLOW_COLOURS, useAllianceAppearance } from '../../allianceAppearance';
import { useTransformWhile } from '../../allianceWhLightMove';
import { useFollowState, useOutlineOn, useWhPingRequest } from './allianceRegionStore';

const PING_MS = 2100;
const EDGE = 80; // keep the system at least this far inside the screen edge (px)

type Box = { dx: number; dy: number; w: number; h: number };
// the system box's centre (from the node's corner) and size, in map units — measured on the page, so a bigger
// Home box and the Appearance box size are right; falls back to React Flow's node size
export const measureBox = (id: string, k: number, n: Node): Box => {
  const fallback = { dx: (n.width ?? 0) / 2, dy: (n.height ?? 0) / 2, w: n.width ?? 0, h: n.height ?? 0 };
  const el = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
  const box = el && nodeClasses.AllianceNode ? el.querySelector(`.${CSS.escape(nodeClasses.AllianceNode)}`) : null;
  if (!el || !box || !k) return fallback;
  const a = el.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  if (!b.width || !b.height) return fallback;
  return {
    dx: (b.left - a.left + b.width / 2) / k,
    dy: (b.top - a.top + b.height / 2) / k,
    w: b.width / k,
    h: b.height / k,
  };
};

const WhPing = () => {
  const req = useWhPingRequest();
  const rf = useReactFlow();
  const width = useStore(s => s.width);
  const height = useStore(s => s.height);
  const [ping, setPing] = useState<{ id: string; seq: number; box: Box } | null>(null);
  const [x, y, zoom] = useTransformWhile(!!ping);

  useEffect(() => {
    // a fresh click only (not an old one left over when the map is opened again)
    if (!req || Date.now() - req.seq > 5000) return;
    const node = rf.getNode(req.id);
    if (!node) return;
    // wait a moment so the wormhole map is showing again (and measured) before moving it
    const t = setTimeout(() => {
      const n = rf.getNode(req.id);
      if (!n) return;
      const { x: tx, y: ty, zoom: k } = rf.getViewport();
      const pos = n.positionAbsolute ?? n.position;
      const cx = (pos.x + (n.width ?? 0) / 2) * k + tx;
      const cy = (pos.y + (n.height ?? 0) / 2) * k + ty;
      const w = rf.viewportInitialized ? width : 0;
      let dx = 0;
      let dy = 0;
      if (w && !req.noMove) {
        if (cx < EDGE) dx = EDGE - cx;
        else if (cx > width - EDGE) dx = width - EDGE - cx;
        if (cy < EDGE) dy = EDGE - cy;
        else if (cy > height - EDGE) dy = height - EDGE - cy;
      }
      if (dx || dy) rf.setViewport({ x: tx + dx, y: ty + dy, zoom: k }, { duration: 400 });
      setPing({ id: req.id, seq: req.seq, box: measureBox(req.id, k, n) });
    }, 60);
    return () => clearTimeout(t);
    // only when a new card click arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req]);

  useEffect(() => {
    if (!ping) return;
    const t = setTimeout(() => setPing(null), PING_MS);
    return () => clearTimeout(t);
  }, [ping]);

  if (!ping) return null;
  const n = rf.getNode(ping.id);
  if (!n) return null;
  const pos = n.positionAbsolute ?? n.position;
  const { dx, dy, w, h } = ping.box;
  const cx = (pos.x + dx) * zoom + x;
  const cy = (pos.y + dy) * zoom + y;
  // gap and arms in proportion to the box, like on the region map (whose boxes are 50 high)
  return (
    <svg className={classes.WhPingLayer}>
      <g key={ping.seq} className={classes.Ping} transform={`translate(${cx},${cy})`}>
        <PingBoxShape w={w * zoom} h={h * zoom} u={(h * zoom) / 50} len={h * zoom * 0.5} />
      </g>
    </svg>
  );
};

// 18 Nov 2026: "Follow character" + "with crosshair" ticked: a mark stays round the followed character's
// system on the wormhole map and moves with the character (a gold edge on 18 Nov, a thin purple crosshair since
// 20 Nov, the same as the region map's).
// Nothing is drawn while the character is in a system that is not on this map.
const WhFollowMark = () => {
  const {
    data: { characters, userCharacters, mainCharacterEveId },
  } = useMapRootState();
  const { on, who } = useFollowState();
  const outline = useOutlineOn();
  const ap = useAllianceAppearance();
  const rf = useReactFlow();
  const [x, y, zoom] = useStore(s => s.transform);
  useStore(s => s.nodeInternals); // redraw when a system is moved
  // the same character as the top bar's drop-down shows (AllianceFollowMe): the picked one, else the main one,
  // else the first online one by name
  const mine = (characters ?? [])
    .filter(c => (userCharacters ?? []).includes(c.eve_id) && c.online)
    .sort((a, b) =>
      a.eve_id === mainCharacterEveId ? -1 : b.eve_id === mainCharacterEveId ? 1 : a.name.localeCompare(b.name),
    );
  const pick = who ? mine.find(c => c.eve_id === who) : (mine.find(c => c.eve_id === mainCharacterEveId) ?? mine[0]);
  const sys = on && outline && pick?.location?.solar_system_id != null ? String(pick.location.solar_system_id) : null;
  const node = sys ? rf.getNode(sys) : undefined;
  const size = node ? `${node.width}x${node.height}` : '';
  const [box, setBox] = useState<{ id: string; box: Box } | null>(null);
  useEffect(() => {
    if (!sys || !size) return;
    // a moment later, so the system box is on the page and measured
    const t = setTimeout(() => {
      const n = rf.getNode(sys);
      if (n) setBox({ id: sys, box: measureBox(sys, rf.getViewport().zoom, n) });
    }, 80);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sys, size]);
  if (!sys || !node || !box || box.id !== sys) return null;
  const pos = node.positionAbsolute ?? node.position;
  // 20 Nov 2026: a purple crosshair again (to match the region map), thin and see-through so it covers less;
  // its thickness, see-through, gap and leg length come from four trial sliders in Appearance
  const u = (box.box.h * zoom) / 50; // in proportion to the box, like the region map (whose boxes are 50 high)
  const gap = ap.followGap * u;
  const a = (box.box.w * zoom) / 2 + gap; // half the purple box
  const b = (box.box.h * zoom) / 2 + gap;
  const r = Math.min(a, b, (3 + ap.followGap) * u); // its rounded corner
  const len = ap.followLegs * u;
  const cx = (pos.x + box.box.dx) * zoom + x;
  const cy = (pos.y + box.box.dy) * zoom + y;
  // where the line from the middle to a corner meets the rounded corner (larger root)
  const qa = a * a + b * b;
  const qb = a * (a - r) + b * (b - r);
  const qc = (a - r) * (a - r) + (b - r) * (b - r) - r * r;
  const t = (qb + Math.sqrt(Math.max(0, qb * qb - qa * qc))) / qa;
  const L = Math.sqrt(qa);
  // the first colour keeps the region map's purple (lighter on the dark theme, from the CSS)
  const col = Math.round(ap.followCol) > 0 ? FOLLOW_COLOURS[Math.round(ap.followCol)]?.c : undefined;
  const line = col ? { strokeWidth: ap.followThick, stroke: col } : { strokeWidth: ap.followThick };
  return (
    <svg className={classes.WhPingLayer}>
      <g className={classes.FocusMark} transform={`translate(${cx},${cy})`} opacity={1 - ap.followSeeThru / 100}>
        <rect x={-a} y={-b} width={2 * a} height={2 * b} rx={r} style={line} />
        {len > 0 &&
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sy]) => {
            const x1 = sx * a * t;
            const y1 = sy * b * t;
            return (
              <line
                key={`${sx}${sy}`}
                x1={x1}
                y1={y1}
                x2={x1 + ((sx * a) / L) * len}
                y2={y1 + ((sy * b) / L) * len}
                style={line}
              />
            );
          })}
      </g>
    </svg>
  );
};

export const AllianceWhPing = () => (
  <>
    <WhPing />
    <WhFollowMark />
  </>
);
