// Alliance Map theme — bubbles and "watching" eyes on each END of a connection.
// Ported from the earlier EVE Dash Map (index.html: mpDrawBubbles, mpWatchBadge, mpRenderEndMenu, mpEndWatch,
// mpToggleBubble). Drawn as ONE layer over the map, so the eyes can keep out of each other's way.
//
// Right-click (or click) the spot where a connection meets a system → a small menu:
//   - which of your characters are watching this end (click to add / take off)
//   - Add bubble / Remove bubble (only in wormhole space and null-sec)
// Saved in the connection's custom_info on the server (see allianceEnds.ts), so everyone sees it.
// A character watches one end at a time, and is taken off automatically when it logs off or is seen in any
// other system (checked by every browser that has the map open — see watcherGone() in allianceEnds.ts).
import {
  MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Edge, Node, useStore } from 'reactflow';
import clsx from 'clsx';
import classes from './AllianceConnectionEnds.module.scss';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import {
  flagTipLines,
  liveFlags,
  openFlag,
  useFlagClock,
} from '@/hooks/Mapper/components/map/components/AllianceFlags/allianceFlags';
import { ConnectionType, SolarSystemConnection, SolarSystemRawType } from '@/hooks/Mapper/types';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { FollowMapG, useTransformWhile } from '@/hooks/Mapper/components/map/allianceWhLightMove';
import {
  Box,
  boxOf,
  curveAt,
  distToBox,
  edgeCurveOf,
  makeAllianceEdge,
  Port,
} from '../SolarSystemEdge/allianceEdgeGeometry';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import {
  EndsInfo,
  Watcher,
  bubbleOk,
  dropWatcherFrom,
  parseEnds,
  registerWatchDropper,
  serializeEnds,
  watchLabel,
  markTip,
  watcherGone,
  bubblerName,
  eyeLines,
  goneEyesTip,
} from './allianceEnds';
import { MarkItem, eyeAnim, useMarkAnim } from './allianceMarkAnim';
import { syncComms } from '../AllianceComms/allianceComms';

export type Pt = { x: number; y: number };
export type Seg = [number, number, number, number];
export type Rect = { x0: number; x1: number; y0: number; y1: number };
type ConnEdge = Edge<SolarSystemConnection>;
type End = { edge: ConnEdge; sys: string; other: string; p: Port; far: Port };
type MenuState = { edgeId: string; sys: string; x: number; y: number };

// does the straight piece (x1,y1)-(x2,y2) pass through the box?
function segHitsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bx0: number,
  by0: number,
  bx1: number,
  by1: number,
) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  for (const [pp, qq] of [
    [-dx, x1 - bx0],
    [dx, bx1 - x1],
    [-dy, y1 - by0],
    [dy, by1 - y1],
  ]) {
    if (pp === 0) {
      if (qq < 0) return false;
      continue;
    }
    const r = qq / pp;
    if (pp < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
  }
  return t0 <= t1;
}

// iconOnly: "Just show eyes icon" — the names only show on hover, so they take no room when placing the eye
// true for 2 s after `key` changes (not on first show) — used to show things on the map while a slider moves
export function useFlashOnChange(key: string | number, ms = 2000) {
  const [on, setOn] = useState(false);
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    setOn(true);
    const t = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(t);
  }, [key, ms]);
  return on;
}

export type EyeCtx = {
  boxes: Box[];
  own: Box | undefined;
  segs: Seg[];
  k: number;
  S: number;
  fs: number;
  iconOnly?: boolean;
  // the region map (plenty of room there): look much further away for a free spot, keep this far from every system,
  // and never sit on a line while any spot off the lines is left
  wide?: boolean;
  boxPad?: number;
};

// Where the eye for one watched END goes (mpWatchBadge in the EVE Dash Map): just off the system, a dotted
// line from the eye to the joining point, the names next to the eye. Lots of spots are tried and SCORED:
//   must not: overlap a system or another eye · avoid: its dotted line crossing a system, lines behind it
//   prefer:   close to its end, above the line
// `placed` / `leads` collect what earlier eyes used, so two eyes never sit on each other.
export function placeEye(list: Watcher[], p: Pt, q: Pt, far: Pt, placed: Rect[], leads: Seg[], c: EyeCtx) {
  const { k, S } = c;
  // the words: each watcher's name on its own line, then their main in brackets — watchers with the same
  // main share one "(Main)" line
  const lines = eyeLines(list);
  const longest = lines.reduce((a, l) => Math.max(a, l.t.length), 0);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let nx = -uy;
  let ny = ux;
  if (ny > 0 || (ny === 0 && nx > 0)) {
    nx = -nx;
    ny = -ny; // the side of the line that's higher on screen
  }
  const fk = c.fs / 14;
  const LH = 16 * fk;
  const tw = longest * 8.2 * fk;
  const W = (c.iconOnly ? 36 : Math.max(36, tw + 8)) * k; // width of eye + words
  const TH = 2 + lines.length * LH; // height of the words block
  const TP = c.iconOnly ? 0 : TH; // words height that takes room on the map
  const extent = (wordsUp: boolean) =>
    wordsUp ? { up: (12 + TP) * k, down: 10 * k } : { up: 10 * k, down: (12 + TP) * k };
  const boxAt = (ex: number, ey: number, wordsUp: boolean): Rect => {
    const e = extent(wordsUp);
    return { x0: ex - W / 2, x1: ex + W / 2, y0: ey - e.up, y1: ey + e.down };
  };
  const nearSys = (x: number, y: number, lim: number) => c.boxes.some(b => distToBox(b, x, y) < lim);
  const clear = (bx: Rect) => {
    for (let i = 0; i <= 3; i++)
      for (let j = 0; j <= 3; j++) {
        if (nearSys(bx.x0 + ((bx.x1 - bx.x0) * i) / 3, bx.y0 + ((bx.y1 - bx.y0) * j) / 3, c.boxPad ?? 6 * S))
          return false;
      }
    return !placed.some(
      o => bx.x0 < o.x1 + 6 * S && bx.x1 > o.x0 - 6 * S && bx.y0 < o.y1 + 4 * S && bx.y1 > o.y0 - 4 * S,
    );
  };
  // the dotted line must not run over a system box (it starts right on the box edge, so skip the first bit)
  const leadClear = (ex: number, ey: number) => {
    const L = Math.hypot(ex - p.x, ey - p.y) || 1;
    for (let d = 6 * S; d < L - 10 * S; d += 4 * S) {
      if (nearSys(p.x + ((ex - p.x) * d) / L, p.y + ((ey - p.y) * d) / L, 2 * S)) return false;
    }
    return true;
  };
  const spot = (side: number, out: number, gap0: number): [number, number] => {
    const gap = gap0 + (c.iconOnly ? 14 * S : 0); // "Just show eyes icon": dotted line 14 px longer (13 Oct 2026)
    const sx = nx * side;
    const sy = ny * side;
    const e = extent(sy < -0.3);
    const reach = sy < 0 ? e.down : e.up; // the part of the box that faces the line
    const off = Math.abs(sy) * (reach + gap) + Math.abs(sx) * (W / 2 + gap);
    return [p.x + ux * out + sx * off, p.y + uy * out + sy * off];
  };
  // stay close to this end: never past 45% of the way along the line
  const lineLen = Math.hypot(far.x - p.x, far.y - p.y);
  const outs = (c.wide ? [0, 10, 22, 36, 52, 70, 95, 125, 160] : [0, 10, 22, 36, 52, 70, 95])
    .map(o => o * S + (W / 2) * Math.abs(ux))
    .filter(o => c.wide || o <= Math.max(lineLen * 0.45, 12 * S));
  if (!outs.length) outs.push(lineLen * 0.3, lineLen * 0.45, lineLen * 0.15, 0);
  const linesBehind = (bx: Rect) =>
    c.segs.filter(sg => segHitsBox(sg[0], sg[1], sg[2], sg[3], bx.x0 - 3, bx.y0 - 3, bx.x1 + 3, bx.y1 + 3)).length;
  const leadOverEyes = (ex: number, ey: number) =>
    placed.filter(o => segHitsBox(p.x, p.y, ex, ey, o.x0 - 2, o.y0 - 2, o.x1 + 2, o.y1 + 2)).length;
  const boxOverLeads = (bx: Rect) =>
    leads.filter(l => segHitsBox(l[0], l[1], l[2], l[3], bx.x0 - 2, bx.y0 - 2, bx.x1 + 2, bx.y1 + 2)).length;
  // a dotted line straight up/down or across runs along a box edge and is hard to see: swing it 10° off
  const TILT = (10 * Math.PI) / 180;
  const sT = Math.sin(TILT);
  const cT = Math.cos(TILT);
  const untilt = (ex: number, ey: number): [number, number][] => {
    const vx = ex - p.x;
    const vy = ey - p.y;
    const L = Math.hypot(vx, vy);
    if (L < 1) return [[ex, ey]];
    const sx = vx < 0 ? -1 : 1;
    const sy = vy < 0 ? -1 : 1;
    if (Math.abs(vx) / L < sT)
      return [
        [p.x + sT * L, p.y + sy * cT * L],
        [p.x - sT * L, p.y + sy * cT * L],
      ];
    if (Math.abs(vy) / L < sT)
      return [
        [p.x + sx * cT * L, p.y + sT * L],
        [p.x + sx * cT * L, p.y - sT * L],
      ];
    return [[ex, ey]];
  };
  let best = { ex: p.x, ey: p.y - 30 * S, bx: boxAt(p.x, p.y - 30 * S, true), wordsUp: true };
  let bestScore = Infinity;
  for (const side of [1, -1])
    for (const gap0 of c.wide
      ? [6, 14, 24, 36, 50, 66, 84, 104, 126, 150, 180, 215, 255, 300]
      : [6, 14, 24, 36, 50, 66, 84, 104, 126])
      for (const out of outs) {
        const [ex0, ey0] = spot(side, out, gap0 * S);
        for (const [ex, ey] of untilt(ex0, ey0)) {
          const wordsUp = ey < p.y; // eye above its end → names on top of it; below → names underneath
          const bx = boxAt(ex, ey, wordsUp);
          let score = 0;
          if (!clear(bx)) score += 1e6;
          if (!leadClear(ex, ey)) score += c.wide ? 2e5 : 3e4;
          score += leadOverEyes(ex, ey) * 3e4;
          score += boxOverLeads(bx) * 3e4;
          score += linesBehind(bx) * (c.wide ? 5e4 : 700);
          score += Math.hypot(ex - p.x, ey - p.y) * 1.5;
          if (side === -1) score += 60 * S;
          // when a spot was tilted, prefer the way that leans AWAY from the system's own box
          if ((ex !== ex0 || ey !== ey0) && c.own) {
            if (Math.hypot(ex - c.own.cx, ey - c.own.cy) < Math.hypot(ex0 - c.own.cx, ey0 - c.own.cy)) score += 25 * S;
          }
          if (score < bestScore) {
            bestScore = score;
            best = { ex, ey, bx, wordsUp };
          }
        }
      }
  const { ex, ey, bx, wordsUp } = best;
  placed.push(bx);
  // the dotted line runs to the eye and stops at its outline
  const ldx = ex - p.x;
  const ldy = ey - p.y;
  const ll = Math.hypot(ldx, ldy) || 1;
  const er = 1 / Math.hypot(ldx / ll / (17 * k), ldy / ll / (9 * k));
  const lx = ex - (ldx / ll) * er;
  const ly = ey - (ldy / ll) * er;
  leads.push([p.x, p.y, lx, ly]);
  return {
    ex,
    ey,
    lx,
    ly,
    // iris + pupil slide toward the connection end, so the eye looks at it
    ix: ex + (-ldx / ll) * 6.5,
    iy: ey + (-ldy / ll) * 1.5,
    ty0: wordsUp ? ey - 12 - TH : ey + 12, // top of the words (inside the group scaled round the eye)
    tw,
    TH,
    fk,
    LH,
    lines,
  };
}

// the eye outline (rounder shape, 15 Oct 2026) — shared by connection-end eyes and structure eyes
export const eyeShape = (x: number, y: number) =>
  `M${x - 16} ${y} C${x - 11} ${y - 14} ${x + 11} ${y - 14} ${x + 16} ${y} C${x + 11} ${y + 14} ${x - 11} ${y + 14} ${x - 16} ${y} Z`;
// iris / pupil size (made bigger 15 Oct 2026, was 6 / 2.4)
export const EYE_IRIS_R = 8;
export const EYE_PUPIL_R = 3.4;

export const sysNameOf = (n: Node<SolarSystemRawType> | undefined, id: string) =>
  n?.data?.temporary_name || getSystemStaticInfo(id)?.solar_system_name || `#${id}`;

export const fmtTime = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

// how long ago, in plain words: "25 mins", "3 hrs 12 mins", "2 days 3 hrs 12 mins" (14 Oct 2026)
export const fmtSince = (iso?: string) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (isNaN(t)) return '';
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  const p = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (m < 60) return p(mm, 'min');
  if (m < 1440) return `${p(h, 'hr')} ${p(mm, 'min')}`;
  return `${p(d, 'day')} ${p(h, 'hr')} ${p(mm, 'min')}`;
};

export const AllianceConnectionEnds = () => {
  useFlagClock(true); // a flag that runs out leaves the hover by itself
  const nodeInternals = useStore(s => s.nodeInternals);
  const edges = useStore(s => s.edges) as ConnEdge[];
  useTransformWhile(false); // the layer follows the map through FollowMapG
  const appearance = useAllianceAppearance();
  const E = useMemo(() => makeAllianceEdge(appearance), [appearance]);
  const S = appearance.boxSize / 100;
  const {
    data: { characters, userCharacters, mainCharacterEveId },
    outCommand,
  } = useMapState();

  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  // while the "Foot size" slider moves, show every click spot for a moment (13 Oct 2026)
  const showSpots = useFlashOnChange(appearance.footW);
  // while the eye-name sliders move (size / brightness / see-through), show the names even with "Just show eyes icon"
  const showNames = useFlashOnChange(`${appearance.eyeNameSize}|${appearance.eyeNameBright}|${appearance.eyeSeeThru}`);
  const [watchOpen, setWatchOpen] = useState(false); // "Watching hole ▸" opened in the menu

  // ── what's saved on each connection, and where every end is ──
  const parsed = useMemo(() => new Map(edges.map(e => [e.id, parseEnds(e.data?.custom_info)])), [edges]);

  // ── blink when bubbles / 'eyes' appear, blink then fade when they go (allianceMarkAnim.ts, 17 Oct 2026) ──
  const animIn = useMemo(() => {
    const items = new Map<string, MarkItem>();
    const parents = new Set<string>();
    for (const e of edges) {
      parents.add(e.id);
      const info = parsed.get(e.id)?.ends;
      if (!info) continue;
      for (const [s, at] of Object.entries(info.bubbles))
        items.set(`${e.id}#b|${s}`, { kind: 'b', at, by: info.bubbledBy?.[s] });
      for (const [s, l] of Object.entries(info.watch))
        for (const w of l) items.set(`${e.id}#w|${s}|${w.id}`, { kind: 'w', w });
    }
    return { items, parents };
  }, [edges, parsed]);
  const anim = useMarkAnim(animIn.items, animIn.parents);

  const geo = useMemo(() => {
    const boxes = new Map<string, Box>();
    nodeInternals.forEach((n, id) => {
      const b = boxOf(n, E);
      if (b) boxes.set(id, b);
    });
    const ends: End[] = [];
    const segs: Seg[] = [];
    for (const e of edges) {
      if (e.hidden) continue;
      const g = edgeCurveOf(e, nodeInternals, edges, E);
      if (!g) continue;
      let prev = curveAt(g.c, 0);
      for (let i = 1; i <= 10; i++) {
        const pt = curveAt(g.c, i / 10);
        segs.push([prev.x, prev.y, pt.x, pt.y]);
        prev = pt;
      }
      ends.push({ edge: e, sys: e.source, other: e.target, p: g.pa, far: g.pb });
      ends.push({ edge: e, sys: e.target, other: e.source, p: g.pb, far: g.pa });
    }
    return { boxes, ends, segs };
  }, [nodeInternals, edges, E]);

  // ── drawing: bubbles, eyes, and the spots you right-click ──
  const drawn = useMemo(() => {
    const k = (appearance.eyeSize / 100) * S;
    const ctxBase = {
      boxes: [...geo.boxes.values()],
      segs: geo.segs,
      k,
      S,
      fs: appearance.eyeNameSize,
      iconOnly: appearance.eyeIconOnly === 1,
    };
    const placed: Rect[] = [];
    const leads: Seg[] = [];
    const bubbles: JSX.Element[] = [];
    const eyes: JSX.Element[] = [];
    const R = appearance.bubbleSize * S;
    for (const { edge, sys, p, far } of geo.ends) {
      const info = parsed.get(edge.id)?.ends;
      if (!info) continue;
      const key = `${edge.id}-${sys}`;
      const bGhost = anim.ghosts.get(`${edge.id}#b|${sys}`);
      const bFresh = anim.fresh.get(`${edge.id}#b|${sys}`);
      if (info.bubbles[sys] || bGhost) {
        const bCls = info.bubbles[sys] ? (bFresh ? classes.MarkNew : undefined) : classes.MarkGone;
        bubbles.push(
          <g key={`b-${key}-${bCls ? (bFresh ?? bGhost?.at) : ''}`} className={bCls}>
            {/* centre 2 px out along the line, away from the system box (13 Oct 2026) */}
            <circle
              className={classes.Bubble}
              cx={p.x + p.nx * 2}
              cy={p.y + p.ny * 2}
              r={R}
              strokeWidth={appearance.bubbleLine * S}
              strokeOpacity={1 - appearance.bubbleSeeThru / 100}
            />
            <circle className={classes.BubbleDot} cx={p.x + p.nx * 2} cy={p.y + p.ny * 2} r={2.5 * S} strokeWidth={S} />
          </g>,
        );
      }
      const ea = eyeAnim(anim, `${edge.id}#w|${sys}|`, info.watch[sys] ?? []);
      const list = ea.list;
      if (list.length) {
        const q = { x: p.x + p.nx * 1000, y: p.y + p.ny * 1000 }; // the eye goes off the way the line leaves
        const e = placeEye(list, p, q, far, placed, leads, { ...ctxBase, own: geo.boxes.get(sys) });
        const clipId = `al-eye-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`;
        const eyePath = eyeShape(e.ex, e.ey);
        eyes.push(
          <g
            key={`w-${key}-${ea.mode === 'gone' || ea.mode === 'new' ? ea.stamp : ''}`}
            className={clsx(classes.Watch, {
              [classes.MarkGone]: ea.mode === 'gone',
              [classes.MarkNew]: ea.mode === 'new',
            })}
          >
            <line className={classes.LeadUnder} x1={p.x} y1={p.y} x2={e.lx} y2={e.ly} strokeWidth={2.6 * S} />
            <line
              className={classes.Lead}
              x1={p.x}
              y1={p.y}
              x2={e.lx}
              y2={e.ly}
              strokeWidth={2.6 * S}
              strokeDasharray={`${6 * S} ${5 * S}`}
            />
            <circle className={classes.Dot} cx={p.x} cy={p.y} r={3 * S} />
            <g
              className={clsx(
                appearance.eyeIconOnly === 1 && classes.EyeHover,
                ea.mode === 'gone' && classes.MarkGoneHover,
              )}
              data-al-tip={ea.mode === 'gone' ? goneEyesTip(ea.gone) : undefined}
              transform={`translate(${e.ex} ${e.ey}) scale(${k}) translate(${-e.ex} ${-e.ey})`}
            >
              <clipPath id={clipId}>
                <path d={eyePath} />
              </clipPath>
              {/* someone came or went but others stay: only the eye itself blinks */}
              <g key={ea.mode === 'mixed' ? ea.stamp : 0} className={clsx(ea.mode === 'mixed' && classes.MarkBlink)}>
                <path className={classes.EyeWhite} d={eyePath} />
                <g clipPath={`url(#${clipId})`}>
                  <circle className={classes.EyeIris} cx={e.ix} cy={e.iy} r={EYE_IRIS_R} />
                  <circle className={classes.EyePupil} cx={e.ix} cy={e.iy} r={EYE_PUPIL_R} />
                </g>
                <path className={classes.EyeRim} d={eyePath} />
              </g>
              <g className={classes.EyeNames}>
                <rect
                  className={classes.EyeBack}
                  x={e.ex - e.tw / 2 - 4}
                  y={e.ty0}
                  width={e.tw + 8}
                  height={e.TH}
                  rx={4}
                />
                {e.lines.map((l, i) => (
                  <text
                    key={`${i}|${l.t}|${l.anim ?? ''}`}
                    className={clsx(classes.EyeName, {
                      [classes.EyeMain]: l.main,
                      [classes.MarkGone]: l.anim === 'gone',
                      [classes.MarkNew]: l.anim === 'new',
                    })}
                    style={{ fontSize: `${appearance.eyeNameSize}px` }}
                    x={e.ex}
                    y={e.ty0 + 14 * e.fk + i * e.LH}
                    textAnchor="middle"
                  >
                    {l.t}
                  </text>
                ))}
              </g>
            </g>
          </g>,
        );
      }
    }
    return { bubbles, eyes };
  }, [geo, parsed, appearance, S, anim]);

  // ── saving ──
  const send = useCallback(
    (edge: ConnEdge, info: ReturnType<typeof parseEnds>) =>
      outCommand({
        type: OutCommand.updateConnectionCustomInfo,
        data: { source: edge.source, target: edge.target, value: serializeEnds(info) },
      }),
    [outCommand],
  );

  const myChars = useMemo(
    () =>
      (characters ?? [])
        .filter(ch => (userCharacters ?? []).includes(ch.eve_id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [characters, userCharacters],
  );
  syncComms(characters); // bug 71: comms names for the 'eyes'
  const mainName = useMemo(
    () => (characters ?? []).find(ch => ch.eve_id === mainCharacterEveId)?.name ?? '',
    [characters, mainCharacterEveId],
  );

  // take one character off every end it's watching, on every connection except `skipEdgeId`
  const dropEverywhere = useCallback(
    (charId: string, skipEdgeId?: string) => {
      for (const e of edges) {
        if (e.id === skipEdgeId) continue;
        const info = parsed.get(e.id);
        if (!info) continue;
        let changed = false;
        const watch: EndsInfo['watch'] = {};
        for (const [s, l] of Object.entries(info.ends.watch)) {
          const left = l.filter(w => w.id !== charId);
          if (left.length !== l.length) changed = true;
          if (left.length) watch[s] = left;
        }
        if (changed) send(e, { rest: info.rest, ends: { ...info.ends, watch } });
      }
    },
    [edges, parsed, send],
  );

  // add a character to (or, if they're already there, take them off) one end
  const toggleWatch = useCallback(
    (edgeId: string, sys: string, charId: string) => {
      const edge = edges.find(e => e.id === edgeId);
      const info = parsed.get(edgeId);
      const ch = myChars.find(c => c.eve_id === charId);
      if (!edge || !info || !ch) return;
      const already = (info.ends.watch[sys] ?? []).some(w => w.id === charId);
      if (!already && watcherGone(sys, ch)) return; // logged off, or in another system: can't watch this end
      // a character watches one end at a time: off every other end first (this connection's other end too)
      const watch: EndsInfo['watch'] = {};
      for (const [s, l] of Object.entries(info.ends.watch)) {
        const left = l.filter(w => w.id !== charId);
        if (left.length) watch[s] = left;
      }
      if (!already) {
        watch[sys] = [...(watch[sys] ?? []), { id: ch.eve_id, name: ch.name, at: new Date().toISOString() }];
        dropEverywhere(charId, edgeId);
        dropWatcherFrom('structs', charId); // watching a hole = not watching any structure
        dropWatcherFrom('gates', charId); // and not watching a gate on the region map
      }
      send(edge, { rest: info.rest, ends: { ...info.ends, watch } });
    },
    [edges, parsed, myChars, mainCharacterEveId, mainName, dropEverywhere, send],
  );

  useEffect(() => {
    registerWatchDropper('ends', charId => dropEverywhere(charId));
    return () => registerWatchDropper('ends', null);
  }, [dropEverywhere]);

  const toggleBubble = useCallback(
    (edgeId: string, sys: string) => {
      const edge = edges.find(e => e.id === edgeId);
      const info = parsed.get(edgeId);
      if (!edge || !info) return;
      const bubbles = { ...info.ends.bubbles };
      const bubbledBy = { ...(info.ends.bubbledBy ?? {}) };
      if (bubbles[sys]) {
        delete bubbles[sys];
        delete bubbledBy[sys];
      } else {
        bubbles[sys] = new Date().toISOString();
        bubbledBy[sys] = bubblerName(myChars, sys, mainCharacterEveId, mainName); // who marked it
      }
      send(edge, { rest: info.rest, ends: { ...info.ends, bubbles, bubbledBy } });
    },
    [edges, parsed, send, myChars, mainCharacterEveId, mainName],
  );

  // ── a watcher that is logged off, or is seen in any other system, stops watching ──
  // Checked in EVERY browser that has the map open, for every character the map knows about (not just your
  // own), so it works even when the watcher's owner is offline. Uses the shared rule watcherGone() in
  // allianceEnds.ts, so structures can use the same rule later. A character the map has no location for
  // (not tracked) is left alone.
  const sentRef = useRef(new Set<string>()); // removals already sent, so we don't send them twice
  useEffect(() => {
    const byId = new Map((characters ?? []).map(ch => [ch.eve_id, ch]));
    for (const e of edges) {
      const info = parsed.get(e.id);
      if (!info) continue;
      let changed = false;
      const watch: EndsInfo['watch'] = {};
      for (const [s, l] of Object.entries(info.ends.watch)) {
        const left = l.filter(w => !watcherGone(s, byId.get(w.id)));
        if (left.length !== l.length) changed = true;
        if (left.length) watch[s] = left;
      }
      if (!changed) continue;
      const key = `${e.id}|${e.data?.custom_info ?? ''}`; // once per saved state of this connection
      if (sentRef.current.has(key)) continue;
      sentRef.current.add(key);
      send(e, { rest: info.rest, ends: { ...info.ends, watch } });
    }
  }, [characters, edges, parsed, send]);

  // ── the menu ──
  const openMenu = useCallback((ev: ReactMouseEvent, edgeId: string, sys: string) => {
    ev.preventDefault();
    ev.stopPropagation();
    const r = rootRef.current?.getBoundingClientRect();
    if (!r) return;
    setMenu({ edgeId, sys, x: ev.clientX - r.left, y: ev.clientY - r.top });
    setWatchOpen(false);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const down = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as globalThis.Node)) setMenu(null);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(null);
    document.addEventListener('mousedown', down, true);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, [menu]);

  // keep the menu inside the map
  useLayoutEffect(() => {
    const m = menuRef.current;
    const root = rootRef.current;
    if (!m || !root || !menu) return;
    m.style.left = `${Math.max(4, Math.min(menu.x, root.clientWidth - m.offsetWidth - 6))}px`;
    m.style.top = `${Math.max(4, Math.min(menu.y, root.clientHeight - m.offsetHeight - 6))}px`;
  });

  const menuEdge = menu ? edges.find(e => e.id === menu.edgeId) : undefined;
  useEffect(() => {
    if (menu && !menuEdge) setMenu(null); // the connection was removed
  }, [menu, menuEdge]);

  const renderMenu = () => {
    if (!menu || !menuEdge) return null;
    const { sys } = menu;
    const info = parsed.get(menuEdge.id)?.ends ?? { bubbles: {}, watch: {} };
    const other = menuEdge.source === sys ? menuEdge.target : menuEdge.source;
    const sysNode = nodeInternals.get(sys) as Node<SolarSystemRawType> | undefined;
    const watching = info.watch[sys] ?? [];
    const bubOn = !!info.bubbles[sys];
    const canBubble = bubOn || bubbleOk(getSystemStaticInfo(sys)?.system_class);
    const kind =
      menuEdge.data?.type === ConnectionType.gate
        ? 'gate'
        : menuEdge.data?.type === ConnectionType.bridge
          ? 'jump bridge'
          : 'hole';
    const name = sysNameOf(sysNode, sys);
    return (
      <div
        ref={menuRef}
        className={classes.Menu}
        style={{ left: menu.x, top: menu.y }}
        onContextMenu={e => e.preventDefault()}
      >
        <div className={classes.MenuTitle}>
          {name} end{' '}
          <span className={classes.MenuQuiet}>
            ({kind} to {sysNameOf(nodeInternals.get(other) as Node<SolarSystemRawType> | undefined, other)})
          </span>
        </div>
        {/* Bubbled first: most important (14 Oct 2026) */}
        {canBubble && (
          <>
            <button
              type="button"
              className={classes.MenuItem}
              title={bubOn ? `Bubbled since ${fmtTime(info.bubbles[sys])}` : undefined}
              onClick={() => {
                setMenu(null);
                toggleBubble(menuEdge.id, sys);
              }}
            >
              {bubOn ? 'Remove Bubble' : 'Report Bubble'}
            </button>
            <div className={classes.MenuSep} />
          </>
        )}
        <button
          type="button"
          className={clsx(classes.MenuItem, classes.MenuRow)}
          title="Pick which of your characters is watching this end. A character watches one hole at a time (and then no structures), and is taken off automatically when it logs off or is seen in another system."
          onClick={() => setWatchOpen(o => !o)}
        >
          <span>{"Add 'eyes'"}</span>
          <span className={classes.MenuQuiet}>
            {watching.length ? watching.map(watchLabel).join(', ') : ''} {watchOpen ? '▾' : '▸'}
          </span>
        </button>
        {watchOpen &&
          (myChars.length ? (
            <div className={classes.WatchList}>
              {myChars.map(ch => {
                const on = watching.some(w => w.id === ch.eve_id);
                const away = !on && watcherGone(sys, ch); // logged off, or in another system
                return (
                  <button
                    key={ch.eve_id}
                    type="button"
                    disabled={away}
                    className={clsx(classes.WatchBtn, { [classes.WatchBtnOn]: on, [classes.WatchBtnAway]: away })}
                    title={
                      on
                        ? `Take ${ch.name} off this end`
                        : away
                          ? `${ch.name} can't watch this end: ${ch.online ? `not in ${name}` : 'logged off'}`
                          : `${ch.name} is watching the ${name} end`
                    }
                    onClick={() => toggleWatch(menuEdge.id, sys, ch.eve_id)}
                  >
                    {on ? '👁︎ ' : ''}
                    {ch.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={classes.MenuHint}>No characters of yours on this map.</div>
          ))}
        <div className={classes.MenuSep} />
        <button
          type="button"
          className={classes.MenuItem}
          onClick={() => {
            setMenu(null);
            openFlag({ source: menuEdge.source, target: menuEdge.target });
          }}
        >
          Flag connection
        </button>
      </div>
    );
  };

  const hitR = useStore(s => Math.max(E.spotW / 2, 7 / s.transform[2])); // = foot size (Appearance → Foot size), never smaller than 7 px on screen
  // the click ring: full size, centred on the joining point, but cut off where it reaches more than 2 px
  // into the system box, so it never covers the structure icons (13 Oct 2026)
  const spotClip = (p: Port) => {
    const IN = 2; // how far it may reach into the box
    const R = hitR + 1;
    return {
      x: p.nx > 0 ? p.x - IN : p.x - R,
      y: p.ny > 0 ? p.y - IN : p.y - R,
      width: p.nx !== 0 ? R + IN : 2 * R,
      height: p.ny !== 0 ? R + IN : 2 * R,
    };
  };

  return (
    <div
      ref={rootRef}
      className={clsx(classes.Root, showSpots && classes.ShowSpots, showNames && classes.ShowNames)}
      style={menu ? { zIndex: 6 } : undefined}
    >
      <svg className={classes.Svg}>
        <FollowMapG>
          {drawn.bubbles}
          {drawn.eyes}
          {geo.ends.map(({ edge, sys, p }) => {
            const info = parsed.get(edge.id)?.ends;
            const nm = sysNameOf(nodeInternals.get(sys) as Node<SolarSystemRawType> | undefined, sys);
            // hover text (14 Oct 2026): how long it's been bubbled, who's watching, what right-click does
            const bubAt = info?.bubbles[sys];
            // while something fades out, say what just went (17 Oct 2026)
            const justGone: string[] = [];
            const bG = anim.ghosts.get(`${edge.id}#b|${sys}`);
            if (bG && !bubAt) justGone.push(`<r>Bubble just removed</r>`);
            const eG = eyeAnim(anim, `${edge.id}#w|${sys}|`, info?.watch[sys] ?? []).gone;
            if (eG.length)
              justGone.push(`<r>'eyes' just gone:</r> ${eG.map(x => `<b>${watchLabel(x)}</b>`).join(', ')}`);
            const tip = markTip(
              bubAt ? '' : `${nm} end`,
              bubAt,
              info?.bubbledBy?.[sys],
              info?.watch[sys],
              justGone,
              undefined,
              flagTipLines(liveFlags(info?.flags)),
            );
            return (
              <g
                key={`s-${edge.id}-${sys}`}
                className={classes.Spot}
                onContextMenu={ev => openMenu(ev, edge.id, sys)}
                onClick={ev => openMenu(ev, edge.id, sys)}
                onMouseDown={ev => ev.stopPropagation()}
                data-al-tip={tip}
              >
                <clipPath id={`al-spot-${edge.id}-${sys}`.replace(/[^A-Za-z0-9_-]/g, '_')}>
                  <rect {...spotClip(p)} />
                </clipPath>
                {(() => {
                  // the straight (cut) side of the ring, dotted like the round part
                  const IN = 2;
                  const h = Math.sqrt(Math.max(hitR * hitR - IN * IN, 0));
                  const ex = p.x - p.nx * IN;
                  const ey = p.y - p.ny * IN;
                  return (
                    <line
                      className={classes.SpotEdge}
                      x1={ex - Math.abs(p.ny) * h}
                      y1={ey - Math.abs(p.nx) * h}
                      x2={ex + Math.abs(p.ny) * h}
                      y2={ey + Math.abs(p.nx) * h}
                    />
                  );
                })()}
                <circle
                  className={classes.SpotHit}
                  cx={p.x}
                  cy={p.y}
                  r={hitR}
                  clipPath={`url(#${`al-spot-${edge.id}-${sys}`.replace(/[^A-Za-z0-9_-]/g, '_')})`}
                />
              </g>
            );
          })}
        </FollowMapG>
      </svg>
      {renderMenu()}
    </div>
  );
};
