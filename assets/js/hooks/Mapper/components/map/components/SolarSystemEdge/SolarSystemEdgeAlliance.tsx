// Alliance Map theme — wormhole connection drawn like the earlier EVE Dash Map:
// one separate curved line per connection, each joining the system at its OWN point,
// with a "meniscus" foot at both ends and a thick blue line.
// Based on Wanderer's SolarSystemEdge.tsx (Wanderer, MIT licence, (c) Wanderer Industries).
import { CSSProperties, useCallback, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { EdgeLabelRenderer, EdgeProps, useStore } from 'reactflow';
import clsx from 'clsx';
import { PrimeIcons } from 'primereact/api';
import classes from './SolarSystemEdgeAlliance.module.scss';
import { ConnectionType, MassState, ShipSizeStatus, SolarSystemConnection, TimeStatus } from '@/hooks/Mapper/types';
import { WdTooltipWrapper } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper';
import { TooltipPosition } from '@/hooks/Mapper/components/ui-kit';
import { SHIP_SIZES_DESCRIPTION, SHIP_SIZES_NAMES_SHORT } from '@/hooks/Mapper/components/map/constants.ts';
import { SHIP_SIZES_COLORS } from './SolarSystemEdge';
import { parseEnds } from '@/hooks/Mapper/components/map/components/AllianceEnds/allianceEnds';
import { SCOUT_CLOSED_TIP, scoutOf } from '@/hooks/Mapper/components/map/components/AllianceScout/allianceScout'; // Alliance Map: Thera filled in from EVE Scout
import {
  useWhRouteDir,
  useWhRouteKind,
} from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceRoute';
import { useWhDirection } from '@/hooks/Mapper/components/map/components/AllianceWhArrows/allianceWhArrows';
import {
  flagAgo,
  flagLeft,
  flagTipLines,
  flagWho,
  liveFlags,
  openFlag,
  useFlagClock,
} from '@/hooks/Mapper/components/map/components/AllianceFlags/allianceFlags';

// short text badges shown on the line, like the earlier EVE Dash Map
const TIME_STATUS_LABELS: Partial<Record<TimeStatus, string>> = {
  [TimeStatus._1h]: '1H',
  [TimeStatus._4h]: '4H',
  [TimeStatus._4h30m]: '4.5H',
  [TimeStatus._16h]: '16H',
  [TimeStatus._24h]: '24H',
  [TimeStatus._48h]: '48H',
  [TimeStatus.imminent]: 'IMM',
};
const TIME_STATUS_COLORS: Partial<Record<TimeStatus, string>> = {
  [TimeStatus._1h]: 'bg-purple-400',
  [TimeStatus._4h]: 'bg-purple-300',
  [TimeStatus._4h30m]: 'bg-indigo-300',
  [TimeStatus._16h]: 'bg-orange-300',
  [TimeStatus._24h]: 'bg-orange-300',
  [TimeStatus._48h]: 'bg-orange-300',
  [TimeStatus.imminent]: 'bg-[#ac2083] !text-[#d0d4d8]', // a darker pink than the IMM line; pale grey writing (white glared)
};
const MASS_STATUS_LABELS: Partial<Record<MassState, string>> = {
  [MassState.half]: 'HALF', // like regular Wanderer (4 Nov 2026; was MASSED)
  [MassState.verge]: 'CRIT',
};
const MASS_STATUS_COLORS: Partial<Record<MassState, string>> = {
  [MassState.half]: 'bg-orange-300',
  [MassState.verge]: 'bg-red-400',
};
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import {
  useLifetimeLeft,
  useMaybeImm,
  usePastClose,
} from '@/hooks/Mapper/components/map/components/AllianceLifetime/allianceLifetime';
import lifetimeClasses from '@/hooks/Mapper/components/map/components/AllianceLifetime/AllianceLifetime.module.scss';
import {
  boxOf,
  curveAt,
  connectionCurve,
  Curve,
  curveD,
  footPath,
  makeAllianceEdge,
  portFor,
  reverseCurve,
} from './allianceEdgeGeometry';

// hover box next to the mouse (connection words switched off): 100% on the size slider = 12px, as before (15 Oct 2026)
const hoverSize = (pct: number) => ({ fontSize: `${(12 * pct) / 100}px`, lineHeight: `${(16 * pct) / 100}px` });

// bug 187 (17 Nov 2026): the ">" (or ">>") marks on a wormhole line. Sizes are multiples of the line's thickness;
// len / half = one arrow head, step = from one arrow head of a double mark to the other
const ARROW = { len: 1.3, half: 1.5, step: 1.8 };
// the look, from Map settings → Appearance: size (1 = starting size), stroke (share of the line's thickness),
// place (0 = the middle of the line … 1 = its very ends), clear (map units kept from the middle),
// double (">>" or a single ">")
type ArrowLook = { size: number; stroke: number; place: number; clear: number; double: boolean };

// Where the two marks go: `place` of the way from the middle of the line to each end, but never nearer than
// `clear` to the middle, so on a shorter line they move toward the feet. A line too short for one mark gets none.
const arrowSpots = (c: Curve, w: number, look: ArrowLook) => {
  const N = 48;
  const pts = Array.from({ length: N + 1 }, (_, i) => curveAt(c, i / N));
  const run = [0];
  for (let i = 1; i <= N; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = run[N];
  // length of one mark along the line
  const mark = w * ((ARROW.len + (look.double ? ARROW.step : 0)) * look.size + look.stroke);
  const room = total / 2 - mark / 2;
  if (room < 0) return [];
  const off = Math.min(Math.max((total / 2) * look.place, look.clear), room);
  return [total / 2 - off, total / 2 + off].map(dist => {
    let i = 1;
    while (i < N && run[i] < dist) i++;
    const seg = run[i] - run[i - 1] || 1;
    return curveAt(c, (i - 1 + (dist - run[i - 1]) / seg) / N);
  });
};

// 19 Nov 2026: the route band's direction marks: evenly spaced along the line, kept clear of both feet.
// Sizes are multiples of the line's thickness (the band is ROUTE_BAND thick; the marks stay inside it).
// 21 Nov 2026: the band was 5 thick with marks of size 1.45 - thinner now, nearer to the region map's look
const ROUTE_BAND = 3;
const ROUTE_MARK = { size: 0.87, gap: 9, ends: 5 };
const routeSpots = (c: Curve, w: number) => {
  const N = 48;
  const pts = Array.from({ length: N + 1 }, (_, i) => curveAt(c, i / N));
  const run = [0];
  for (let i = 1; i <= N; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = run[N];
  const room = total - 2 * w * ROUTE_MARK.ends;
  if (room < 0) return [];
  const n = Math.floor(room / (w * ROUTE_MARK.gap)) + 1;
  const first = total / 2 - ((n - 1) * w * ROUTE_MARK.gap) / 2;
  return Array.from({ length: n }, (_, k) => {
    const dist = first + k * w * ROUTE_MARK.gap;
    let i = 1;
    while (i < N && run[i] < dist) i++;
    const seg = run[i] - run[i - 1] || 1;
    return curveAt(c, (i - 1 + (dist - run[i - 1]) / seg) / N);
  });
};

// 23 Nov 2026: the small icons of a connection (flag, lock, jump bridge, ship size) and its words sit ON the line,
// one after the other along it, the group centred on the middle of the line - so with several lines close
// together it stays clear which line they belong to. One fewer = the rest close up toward the middle.
// alongOf gives the point at a distance from the middle of the line (measured along it; the order always reads
// left to right, or top to bottom on an upright line)
const LINE_GAP = 3;
const alongOf = (c: Curve) => {
  const N = 48;
  const pts = Array.from({ length: N + 1 }, (_, i) => curveAt(c, i / N));
  const run = [0];
  for (let i = 1; i <= N; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = run[N];
  const dx = pts[N].x - pts[0].x;
  const flip = dx < -1 || (Math.abs(dx) <= 1 && pts[N].y < pts[0].y);
  return (off: number) => {
    const dist = Math.min(Math.max(total / 2 + (flip ? -off : off), 0), total);
    let i = 1;
    while (i < N && run[i] < dist) i++;
    const seg = run[i] - run[i - 1] || 1;
    const p = curveAt(c, (i - 1 + (dist - run[i - 1]) / seg) / N);
    return { x: p.x, y: p.y };
  };
};
type LinePt = { x: number; y: number };
const lineSpots = (along: (off: number) => LinePt, items: [string, number][]) => {
  const total = items.reduce((a, [, s]) => a + s, 0) + LINE_GAP * Math.max(items.length - 1, 0);
  let d = -total / 2;
  const out: Record<string, LinePt> = {};
  for (const [k, s] of items) {
    out[k] = along(d + s / 2);
    d += s + LINE_GAP;
  }
  return out;
};
const onLine = (p: LinePt) => ({ transform: `translate(-50%, -50%) translate(${p.x}px,${p.y}px)` });
// for a box of no size whose content is centred on the point (the icons that come with a tooltip wrapper)
const atPoint = (p: LinePt) => ({ transform: `translate(${p.x}px,${p.y}px)` });

// a ">>" (or ">") on the line at point p, pointing along the line (dir 1) or back along it (dir -1)
const arrowD = (p: { x: number; y: number; ang: number }, dir: 1 | -1, w: number, size: number, double: boolean) => {
  const a = ((p.ang + (dir === 1 ? 0 : 180)) * Math.PI) / 180;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  const len = w * ARROW.len * size;
  const half = w * ARROW.half * size;
  const step = w * ARROW.step * size;
  const f = (n: number) => n.toFixed(1);
  const one = (cx: number, cy: number) => {
    const tx = cx + (ux * len) / 2;
    const ty = cy + (uy * len) / 2;
    const bx = tx - ux * len;
    const by = ty - uy * len;
    return `M${f(bx - uy * half)},${f(by + ux * half)} L${f(tx)},${f(ty)} L${f(bx + uy * half)},${f(by - ux * half)}`;
  };
  if (!double) return one(p.x, p.y);
  return `${one(p.x - (ux * step) / 2, p.y - (uy * step) / 2)} ${one(p.x + (ux * step) / 2, p.y + (uy * step) / 2)}`;
};

export const SolarSystemEdgeAlliance = ({
  id,
  source,
  target,
  style,
  data,
  selected,
}: EdgeProps<SolarSystemConnection>) => {
  const sourceNode = useStore(useCallback(store => store.nodeInternals.get(source), [source]));
  const targetNode = useStore(useCallback(store => store.nodeInternals.get(target), [target]));
  const nodeInternals = useStore(store => store.nodeInternals);
  const edges = useStore(store => store.edges);
  const [hovered, setHovered] = useState(false);
  // cursor position (screen px) while hovering, for the lifetime / mass words next to the cursor
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  // sizes from Map settings → Appearance (same for every line, shared through allianceAppearance.ts)
  const appearance = useAllianceAppearance();
  const E = useMemo(() => makeAllianceEdge(appearance), [appearance]);

  const isWormhole = data?.type === ConnectionType.wormhole;
  const isGate = data?.type === ConnectionType.gate;
  const isBridge = data?.type === ConnectionType.bridge;
  const isFrigate = isWormhole && data?.ship_size_type === ShipSizeStatus.small;
  // "Lifetime shown as:" in Appearance (28 Nov 2026): Wanderer's word (4H) OR the max time left (5h17), never both.
  // "Show lifetime words" writes it on the line; not ticked = next to the mouse on rollover
  const left = useLifetimeLeft(isWormhole && appearance.showLifeTimer !== 0 ? data : null);
  // bug 87: "maybe IMM" — a 1H hole in the last 15 minutes of its max time left (only a person can set real IMM)
  const maybeImm = useMaybeImm(isWormhole && data?.time_status === TimeStatus._1h ? data : null);
  // a maybe IMM hole an hour past its max time: pink dashes with see-through gaps, the hole cannot be there any more
  const pastGone = usePastClose(maybeImm ? data : null);
  const lifeWord = maybeImm ? 'IMM?' : data ? TIME_STATUS_LABELS[data.time_status] : undefined;
  // the max time takes the word's place; an IMM hole has no max time, and neither has a hole with no start time
  const maxTime = left && !left.imm ? left : null;
  // an IMM hole keeps its word and adds how long ago it was set (it is deleted an hour after that)
  const lifeText = maxTime ? maxTime.text : left?.imm ? `${lifeWord} ${left.text}` : lifeWord;
  // in the rollovers there is room to say what the IMM number counts: "IMM manually set 12m ago"
  // a probably IMM hole shown by its max time left says what it is too: "IMM? 0h10"
  const lifeHoverText = left?.imm
    ? `${lifeWord} manually set ${left.text.replace('+', '')} ago`
    : maybeImm && maxTime
      ? `${lifeWord} ${maxTime.text}`
      : lifeText;
  // a hole EVE Scout no longer lists: grey line + "?closed? (eve scout)" (12 Nov 2026)
  const scoutClosed = isWormhole && !!scoutOf(data?.custom_info)?.closed;
  // bug 171 (16 Nov 2026): a bubble at either end = the whole line red and flashing; beats every lifetime look
  const bubbled = useMemo(() => Object.keys(parseEnds(data?.custom_info).ends.bubbles).length > 0, [data?.custom_info]);
  // flags on the connection ("in use"): an icon in the middle group + their words on hover
  const allFlags = useMemo(() => parseEnds(data?.custom_info).ends.flags, [data?.custom_info]);
  const flagTick = useFlagClock(!!allFlags?.length);
  const flags = useMemo(() => liveFlags(allFlags), [allFlags, flagTick]);
  useFlagClock(!!cursor && flags.length > 0, 1000); // the countdown next to the mouse counts its seconds
  // bug 187 (17 Nov 2026): two small arrow heads along a wormhole line, pointing at its K162 end
  const whDir = useWhDirection(source, target, isWormhole && appearance.showWhArrows !== 0);
  // a connection the planned route goes through gets a wide see-through band behind it (red = shortest,
  // blue = safest) with marks that point the way the route goes (19 Nov 2026; an outline since 17 Nov)
  const routeKind = useWhRouteKind(source, target);
  const routeDir = useWhRouteDir(source, target);
  const { whArrowSize, whArrowThick, whArrowPlace, whArrowClear } = appearance;
  const whArrowDouble = appearance.whArrowDouble !== 0;
  const lifeColour = maybeImm
    ? 'bg-[#ac2083] !text-[#d0d4d8]'
    : data
      ? TIME_STATUS_COLORS[data.time_status]
      : undefined;

  // line thickness at the foot (the foot doesn't grow when the line is picked or hovered)
  const w0 = !isWormhole ? E.gateW : isFrigate ? E.lineW * E.frigateK : E.lineW;

  const geo = useMemo(() => {
    const A = boxOf(sourceNode, E);
    const B = boxOf(targetNode, E);
    if (!A || !B) return null;
    const pa = portFor(source, id, nodeInternals, edges, E);
    const pb = portFor(target, id, nodeInternals, edges, E);
    if (!pa || !pb) return null;
    const c = connectionCurve(A, B, pa, pb, E, nodeInternals, source, target, edges);
    return {
      d: curveD(c),
      mid: curveAt(c, 0.5),
      along: alongOf(c),
      footSource: footPath(reverseCurve(c), A, w0, E),
      footTarget: footPath(c, B, w0, E),
      arrows:
        whDir === 0
          ? []
          : arrowSpots(c, w0, {
              size: whArrowSize / 100,
              stroke: whArrowThick / 100,
              place: whArrowPlace / 100,
              clear: whArrowClear,
              double: whArrowDouble,
            }).map(p => arrowD(p, whDir, w0, whArrowSize / 100, whArrowDouble)),
      routeMarks: routeDir === 0 ? [] : routeSpots(c, w0).map(p => arrowD(p, routeDir, w0, ROUTE_MARK.size, false)),
    };
  }, [
    sourceNode,
    targetNode,
    nodeInternals,
    edges,
    source,
    target,
    id,
    w0,
    E,
    whDir,
    routeDir,
    whArrowSize,
    whArrowThick,
    whArrowPlace,
    whArrowClear,
    whArrowDouble,
  ]);

  if (!geo || !data) {
    return null;
  }

  const kind = {
    [classes.Gate]: isGate,
    [classes.Bridge]: isBridge,
    [classes.Life1h]: isWormhole && data.time_status === TimeStatus._1h && !maybeImm,
    [classes.MaybeImm]: maybeImm,
    [classes.Life4h]: isWormhole && data.time_status === TimeStatus._4h,
    [classes.LifeImminent]: isWormhole && data.time_status === TimeStatus.imminent,
    [classes.ScoutClosed]: scoutClosed,
    [classes.Bubbled]: bubbled,
  };
  const lineStyle = { ...style, '--al-w': `${w0}px` } as CSSProperties;
  // what sits on the line, in order, with the room each takes along it
  const hasWords =
    scoutClosed ||
    (isWormhole && appearance.showLifetimeLabel === 1 && !!TIME_STATUS_LABELS[data.time_status]) ||
    (isWormhole && appearance.showMassLabel === 1 && data.mass_status !== MassState.normal);
  const lineItems: [string, number][] = [];
  if (hasWords) lineItems.push(['words', 30]);
  if (flags.length > 0) lineItems.push(['flag', 16]);
  if (isWormhole && data.locked) lineItems.push(['lock', 17]);
  if (isBridge) lineItems.push(['bridge', 16]);
  // the ship size letter sits under the lifetime word or the mass word when one of them is written on the line
  // ("Show lifetime words", "Show mass words"), else on the line by itself
  const lifeOnLine = isWormhole && appearance.showLifetimeLabel === 1 && !!TIME_STATUS_LABELS[data.time_status];
  const massOnLine = isWormhole && appearance.showMassLabel === 1 && data.mass_status !== MassState.normal;
  const wordsOnLine = lifeOnLine || massOnLine;
  const shipOnLine = isWormhole && data.ship_size_type !== ShipSizeStatus.large && !wordsOnLine;
  const shipUnderWords = isWormhole && data.ship_size_type !== ShipSizeStatus.large && wordsOnLine;
  if (shipOnLine) lineItems.push(['ship', 13]);
  const spot = lineSpots(geo.along, lineItems);
  // IMM: the whole connection (line, feet, mass line) flashes together, even with a mass status (14 Oct 2026)
  // hover words: only the ones that are NOT already written on the line (14 Oct 2026)
  // a probably IMM hole whose line shows only its max time left ("0h11") still says "IMM? 0h11" on rollover
  const hoverLife =
    !!TIME_STATUS_LABELS[data.time_status] && (appearance.showLifetimeLabel !== 1 || (maybeImm && !!maxTime));
  // on a line that runs more level than upright the IMM label is two short lines (the word, the minutes under it),
  // so it takes less room along the line
  const immStack =
    !!left?.imm && Math.abs(geo.along(6).x - geo.along(-6).x) >= Math.abs(geo.along(6).y - geo.along(-6).y);
  const hoverMass =
    data.mass_status !== MassState.normal && !!MASS_STATUS_LABELS[data.mass_status] && appearance.showMassLabel !== 1;
  // the flag icon sits on the middle of the line and has its own rollover: it also says the lifetime and the mass
  // when they are not written on the line (otherwise a flagged connection hid them, 28 Nov 2026)
  const flagTip = [
    ...flagTipLines(flags),
    ...(isWormhole && hoverLife && lifeText ? [`${maxTime ? 'Max time left' : 'Lifetime'}: ${lifeHoverText}`] : []),
    ...(isWormhole && hoverMass ? [`Mass: ${MASS_STATUS_LABELS[data.mass_status]}`] : []),
  ].join('\n');
  const isImminent = isWormhole && data.time_status === TimeStatus.imminent && appearance.flashImm !== 0;
  // 1 hour left: same idea as IMM, but a slower flash, and its own tick box (15 Oct 2026)
  // IMM: solid pale bars, so it does not look like 1H (28 Nov 2026); since 3 Dec 2026 also while it flashes
  const immBars = isWormhole && data.time_status === TimeStatus.imminent;
  // 3 Dec 2026: IMM? (probably IMM) flashes with "Flash on IMM" too, and keeps its bars or dashes
  const isMaybeFlash = maybeImm && appearance.flashImm !== 0;
  const isLife1h = isWormhole && data.time_status === TimeStatus._1h && !maybeImm && appearance.flash1h !== 0;
  const isBubFlash = bubbled && appearance.flashBubble !== 0;
  // 30 Nov 2026: a wormhole line as two thin edges with a dark middle. Lines that say something urgent
  // (bubbled, IMM, probably IMM) stay solid. hollowW = the width of the dark middle
  const showMassLine = appearance.showMassLabel !== 1 || appearance.showMassCol !== 0;
  const hollowW =
    isWormhole &&
    appearance.whOutline !== 0 &&
    !bubbled &&
    !maybeImm &&
    data.time_status !== TimeStatus.imminent &&
    !scoutClosed
      ? Math.max(w0 * (selected ? 2 : 1) - 2 * appearance.whOutlineThick, 0)
      : 0;

  return (
    <>
      {/* the route: a wide see-through band BEHIND the line (the line itself is drawn over it as always), with
          marks that point the way the route goes */}
      {routeKind && (
        <g className={routeKind === 'red' ? classes.RouteBandRed : classes.RouteBandBlue}>
          <path className={classes.RouteBand} d={geo.d} style={{ strokeWidth: `${w0 * ROUTE_BAND}px` }} />
          {geo.routeMarks.map((d, i) => (
            <path key={i} className={classes.RouteMark} d={d} style={{ strokeWidth: `${w0 * 0.55}px` }} />
          ))}
        </g>
      )}
      <g
        className={clsx({
          [classes.BubPulse]: isBubFlash,
          [classes.ImmPulse]: (isImminent || isMaybeFlash) && !bubbled,
          [classes.Life1hPulse]: isLife1h && !bubbled,
        })}
      >
        <path
          className={clsx(classes.Line, kind, {
            [classes.Hovered]: hovered,
            [classes.Picked]: selected,
            [classes.PastGone]: pastGone && !bubbled,
          })}
          d={geo.d}
          style={lineStyle}
        />
        {/* white bars across the pink line (28 Nov 2026): half see-through = maybe IMM, solid = IMM; a bubbled line
            stays plain red */}
        {maybeImm && !pastGone && !bubbled && (
          <path className={clsx(classes.ImmBars, classes.ImmBarsDim)} d={geo.d} style={lineStyle} />
        )}
        {immBars && !bubbled && <path className={classes.ImmBars} d={geo.d} style={lineStyle} />}
        <path className={clsx(classes.Foot, kind)} d={geo.footSource} />
        <path className={clsx(classes.Foot, kind)} d={geo.footTarget} />
        {geo.arrows.map((d, i) => (
          <path
            key={i}
            className={clsx(classes.Line, classes.Arrow, kind, { [classes.Hovered]: hovered })}
            d={d}
            style={
              {
                '--al-w': `${(w0 * appearance.whArrowThick) / 100}px`,
              } as CSSProperties
            }
          />
        ))}
        {hollowW > 0 && <path className={classes.Hollow} d={geo.d} style={{ strokeWidth: `${hollowW}px` }} />}
        {/* the inner mass line; while the mass word is written on the line ("Show mass words") it is drawn only
            with "Show mass colour in connection line too" ticked */}
        {isWormhole && !isFrigate && showMassLine && data.mass_status !== MassState.normal && (
          <path
            className={clsx(classes.Mass, {
              [classes.MassVerge]: data.mass_status === MassState.verge,
              [classes.MassHalf]: data.mass_status === MassState.half,
              [classes.MassOnImm]: isImminent,
              [classes.MassOnBub]: bubbled,
            })}
            d={geo.d}
            style={
              // in an outline the mass colour fills the whole dark middle
              { '--al-w': `${w0}px`, ...(hollowW > 0 ? { strokeWidth: `${hollowW}px` } : {}) } as CSSProperties
            }
          />
        )}
      </g>
      {/* wide invisible strip so the line is easy to click / right-click */}
      <path
        id={id}
        className={classes.ClickPath}
        d={geo.d}
        onMouseEnter={ev => {
          setHovered(true);
          setCursor({ x: ev.clientX, y: ev.clientY });
        }}
        onMouseMove={ev => setCursor({ x: ev.clientX, y: ev.clientY })}
        onMouseLeave={() => {
          setHovered(false);
          setCursor(null);
        }}
      />

      {/* hovering a connection: its lifetime / mass words next to the cursor, if set (13 Oct 2026).
          Only the words switched OFF on the line (Appearance → Connection lines), so nothing shows twice (14 Oct 2026). */}
      {cursor &&
        (bubbled || flags.length > 0 || (isWormhole && (hoverLife || hoverMass))) &&
        createPortal(
          <div
            className="fixed z-[1000] flex flex-col items-start gap-[2px] pointer-events-none"
            style={{ left: cursor.x + 14, top: cursor.y + 14 }}
          >
            {/* a bubbled connection says so first, white on red, above the lifetime words (17 Nov 2026) */}
            {bubbled && (
              <span
                className="rounded px-1 font-bold shadow"
                style={{
                  ...hoverSize((appearance.connLabelSize * appearance.hoverInfoSize) / 100),
                  background: '#d91414',
                  color: '#ffffff',
                }}
              >
                !BUBBLED!
              </span>
            )}
            {flags.map(f => (
              <span
                key={f.id}
                className={classes.FlagHover}
                style={hoverSize((appearance.connLabelSize * appearance.hoverInfoSize) / 100)}
              >
                <span className={classes.FlagHoverText}>Flag{f.text ? `: ${f.text}` : ''}</span>
                <span>
                  Set by: <span className={classes.FlagHoverWho}>{flagWho(f)}</span>
                </span>
                <span>Set: {flagAgo(f.at)}</span>
                <span>
                  Flag expires in: <span className={classes.FlagHoverLeft}>{flagLeft(f.until)}</span>
                </span>
              </span>
            ))}
            {isWormhole && hoverLife && (
              <span
                className={clsx('rounded px-1 font-bold text-neutral-900 shadow tabular-nums', lifeColour, {
                  [lifetimeClasses.PastBadge]: maxTime?.past,
                  [lifetimeClasses.PastFlash]: maxTime?.past && appearance.flash1h !== 0,
                })}
                style={hoverSize((appearance.connLabelSize * appearance.hoverInfoSize) / 100)}
              >
                {lifeHoverText}
              </span>
            )}
            {isWormhole && hoverMass && (
              <span
                className={clsx('rounded px-1 font-bold text-neutral-900 shadow', MASS_STATUS_COLORS[data.mass_status])}
                style={hoverSize((appearance.massLabelSize * appearance.hoverInfoSize) / 100)}
              >
                {MASS_STATUS_LABELS[data.mass_status]}
              </span>
            )}
          </div>,
          document.body,
        )}

      <EdgeLabelRenderer>
        {/* every info item of the connection (lifetime word, mass word, lock, bridge, ship size) in ONE group,
            centred as a whole on the middle of the line (4 Nov 2026; before, the words sat above the line) */}
        <div
          className="absolute flex flex-col items-center gap-[1px] pointer-events-none"
          style={onLine(spot.words ?? geo.mid)}
        >
          {scoutClosed && (
            <div
              className={clsx(
                classes.LinkLabel,
                classes.SmallLabel,
                'pointer-events-auto rounded opacity-100 cursor-auto font-bold bg-neutral-400 text-neutral-900 text-center leading-tight',
              )}
              data-al-tip={SCOUT_CLOSED_TIP}
            >
              {/* two lines, so it takes less room along the line (bug 152, 13 Nov 2026) */}
              ?closed?
              <br />
              (eve scout)
            </div>
          )}
          {isWormhole && appearance.showLifetimeLabel === 1 && TIME_STATUS_LABELS[data.time_status] && (
            <WdTooltipWrapper
              content={maybeImm ? 'Probably IMM' : left ? left.tip : 'Estimated lifetime remaining'}
              className={clsx(
                classes.LinkLabel,
                classes.SmallLabel,
                'pointer-events-auto rounded opacity-100 cursor-auto text-neutral-900 font-bold tabular-nums',
                lifeColour,
                {
                  [lifetimeClasses.PastBadge]: maxTime?.past,
                  [lifetimeClasses.PastFlash]: maxTime?.past && appearance.flash1h !== 0,
                  'text-center leading-tight': immStack,
                },
              )}
            >
              {immStack ? (
                <>
                  {lifeWord}
                  <br />
                  {left?.text}
                </>
              ) : (
                lifeText
              )}
            </WdTooltipWrapper>
          )}
          {isWormhole && appearance.showMassLabel === 1 && data.mass_status !== MassState.normal && (
            <WdTooltipWrapper
              content="Mass status"
              className={clsx(
                classes.LinkLabel,
                classes.SmallLabel,
                classes.MassLabel,
                { [classes.MassCrit]: data.mass_status === MassState.verge },
                'pointer-events-auto rounded opacity-100 cursor-auto text-neutral-900 font-bold',
                MASS_STATUS_COLORS[data.mass_status],
              )}
            >
              {MASS_STATUS_LABELS[data.mass_status]}
            </WdTooltipWrapper>
          )}
          {shipUnderWords && (
            <WdTooltipWrapper
              content={SHIP_SIZES_DESCRIPTION[data.ship_size_type]}
              className={clsx(
                classes.LinkLabel,
                classes.ShipLabel,
                'pointer-events-auto rounded opacity-100 cursor-auto text-neutral-900 font-bold',
                SHIP_SIZES_COLORS[data.ship_size_type],
              )}
            >
              {SHIP_SIZES_NAMES_SHORT[data.ship_size_type]}
            </WdTooltipWrapper>
          )}
        </div>
        <>
          {flags.length > 0 && (
            <span
              className={clsx(classes.FlagIcon, 'absolute nopan')}
              style={onLine(spot.flag)}
              data-al-tip={flagTip}
              onClick={() => openFlag({ source, target })}
              onContextMenu={ev => {
                ev.preventDefault();
                ev.stopPropagation();
                openFlag({ source, target });
              }}
            >
              <svg viewBox="0 0 22 22">
                <path d="M5.5 3.5 V19" />
                <path d="M5.5 5 C8.5 3 11 7 16.5 4.5 L14 8 L17 11.5 C12 13.5 9 9.5 5.5 12 Z" />
              </svg>
              {flags.length > 1 && <span className={classes.FlagCount}>{flags.length}</span>}
            </span>
          )}
          {isWormhole && data.locked && (
            <div
              className="absolute flex items-center justify-center w-0 h-0 pointer-events-none"
              style={atPoint(spot.lock)}
            >
              <WdTooltipWrapper
                content="Save mass"
                className={clsx(
                  classes.LinkLabel,
                  classes.LockLabel,
                  'pointer-events-auto bg-amber-300 rounded opacity-100 cursor-auto text-neutral-900',
                )}
              >
                <span className={clsx(PrimeIcons.LOCK, classes.icon)} />
              </WdTooltipWrapper>
            </div>
          )}

          {isBridge && (
            <div
              className="absolute flex items-center justify-center w-0 h-0 pointer-events-none"
              style={atPoint(spot.bridge)}
            >
              <WdTooltipWrapper
                content="Ansiblex Jump Bridge"
                position={TooltipPosition.top}
                className={clsx(
                  classes.LinkLabel,
                  'pointer-events-auto bg-lime-300 rounded opacity-100 cursor-auto text-neutral-900',
                )}
              >
                B
              </WdTooltipWrapper>
            </div>
          )}

          {shipOnLine && (
            <div
              className="absolute flex items-center justify-center w-0 h-0 pointer-events-none"
              style={atPoint(spot.ship)}
            >
              <WdTooltipWrapper
                content={SHIP_SIZES_DESCRIPTION[data.ship_size_type]}
                className={clsx(
                  classes.LinkLabel,
                  classes.ShipLabel,
                  'pointer-events-none rounded opacity-100 cursor-auto text-neutral-900 font-bold',
                  SHIP_SIZES_COLORS[data.ship_size_type],
                )}
              >
                {SHIP_SIZES_NAMES_SHORT[data.ship_size_type]}
              </WdTooltipWrapper>
            </div>
          )}
        </>
      </EdgeLabelRenderer>
    </>
  );
};
