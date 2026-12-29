// Alliance Map theme: WH prediction, "Show on map" (prediction mode). Drawn into the wormhole map itself, only in
// the browser of the person who switched it on: a dashed box for every static nobody has scanned (its class and
// the chance that the search is behind it), a green ring on a system that is what is looked for, and a "?" on a
// wormhole when nothing says which of its two systems it is a static of (right-click it to say). Nothing here is
// a real system: nothing is saved but the answer to a "?".
import { CSSProperties, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic.ts';
import { WhPredict } from './allianceWhSearch';
import { saveStaticOwner, useWhFacts, useWhHomes } from './allianceWhSearchFacts';
import {
  adviceScore,
  chainsOf,
  classWord,
  fitsSys,
  goesDeeper,
  guessChance,
  hasGoal,
  K_SPACE,
  MAX_DEPTH,
  realOf,
  staticShares,
  unscannedOf,
  WH_CLASSES,
} from './allianceWhSearchMaths';
import classes from './AllianceWhSearch.module.scss';

type Rect = { x: number; y: number; w: number; h: number };
const GHOST_W = 122;
const GHOST_H = 40;
const GAP = 8;
// the list beside a dashed system (its text is 70% of the dashed systems' own)
const FAN_W = 170;
const FAN_H = 27;
const FAN_STEP = 30;
const FAN_OUT = 35;
// nothing looked for: a row of the list has one line, and every list is open
const FAN_W1 = 120;
const FAN_H1 = 16;
const FAN_STEP1 = 19;
const FAN_SHIFT = [0, 30, -30, 60, -60, 90, -90, 130, -130, 170, -170];
const NOTE_W = 130;

const pct = (v: number) => (v <= 0 ? '0%' : v < 0.0995 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`);

// where every system's box is on the map, in the map's own coordinates (read from React Flow's own elements)
function readRects(): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  document.querySelectorAll<HTMLElement>('.react-flow__node').forEach(el => {
    const id = el.dataset.id;
    const m = /translate\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(el.style.transform);
    if (!id || !m) return;
    out[id] = { x: Number(m[1]), y: Number(m[2]), w: el.offsetWidth, h: el.offsetHeight };
  });
  return out;
}

const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const hits = (a: Rect, b: Rect) =>
  a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;
// where a line from (x, y) towards the box's centre meets the box's edge
const edgePoint = (x: number, y: number, b: Rect) => {
  const c = centre(b);
  const dx = x - c.x;
  const dy = y - c.y;
  if (!dx && !dy) return c;
  const s = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
  return { x: c.x + dx * s, y: c.y + dy * s };
};

const TURNS = [0, 12, -12, 25, -25, 50, -50, 75, -75, 100, -100, 130, -130, 160, -160, 180];
const REACH = [170, 230, 300, 380, 460];
// every place tried, the nearest and straightest first
const TRIES = REACH.flatMap(reach => TURNS.map(turn => ({ reach, turn }))).sort(
  (p, q) => Math.abs(p.turn) + (p.reach - REACH[0]) / 4 - (Math.abs(q.turn) + (q.reach - REACH[0]) / 4),
);
// does the straight line between two points pass through a box?
const crosses = (a: { x: number; y: number }, b: { x: number; y: number }, r: Rect) => {
  const pad = 4;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number) => {
    if (!p) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return (
    clip(-dx, a.x - (r.x - pad)) &&
    clip(dx, r.x + r.w + pad - a.x) &&
    clip(-dy, a.y - (r.y - pad)) &&
    clip(dy, r.y + r.h + pad - a.y) &&
    t0 < t1
  );
};
// a free place for a dashed box beside its system: straight on from Home first, then round, then further out.
// It must be on nothing, and its line to its system must not run through another system or dashed box.
function freePlace(parent: Rect, dir: { x: number; y: number }, taken: Rect[]): Rect {
  const c = centre(parent);
  const base = Math.atan2(dir.y, dir.x);
  const others = taken.filter(t => t !== parent);
  let first: Rect | null = null;
  let noHit: Rect | null = null;
  for (const { reach, turn } of TRIES) {
    const a = base + (turn * Math.PI) / 180;
    // a wide map box needs more room sideways than up and down
    const r: Rect = {
      x: c.x + Math.cos(a) * (reach + parent.w / 2 - 55) - GHOST_W / 2,
      y: c.y + Math.sin(a) * reach * 0.62 - GHOST_H / 2,
      w: GHOST_W,
      h: GHOST_H,
    };
    if (!first) first = r;
    if (taken.some(t => hits(r, t))) continue;
    if (!noHit) noHit = r;
    const rc = centre(r);
    if (!others.some(t => crosses(c, rc, t))) return r;
  }
  return (noHit ?? first) as Rect;
}

// ── where the server would put a system added by a jump ("Straight-line chains" layout). The same rules and
// numbers as lib/wanderer_app/map/map_position_calculator.ex (chain_spots): keep the two the same. A dashed
// system then sits where the real system will land. ──
const SYS_W = 130;
const SYS_H = 40;
const STEP_X = 150;
const STEP_Y = 60;
const PAD_X = 10;
const PAD_Y = 8;
const FACE_GAP = 20;
const STACK_MAX = 6;
const NEAR_MAX = 8;
type Pt = { x: number; y: number };
type Dir = 'e' | 'w' | 'n' | 's';
const UNIT: Record<Dir, Pt> = { e: { x: 1, y: 0 }, w: { x: -1, y: 0 }, n: { x: 0, y: -1 }, s: { x: 0, y: 1 } };
const OPPOSITE: Record<Dir, Dir> = { e: 'w', w: 'e', n: 's', s: 'n' };
const faceTowards = (a: Pt, b: Pt): Dir => {
  const gapX = Math.abs(b.x - a.x) - SYS_W;
  const gapY = Math.abs(b.y - a.y) - SYS_H;
  if (gapX >= FACE_GAP || gapX >= gapY) return b.x >= a.x ? 'e' : 'w';
  return b.y >= a.y ? 's' : 'n';
};
const nearSpot = (p: Pt, o: Pt) => Math.abs(o.x - p.x) < SYS_W + PAD_X && Math.abs(o.y - p.y) < SYS_H + PAD_Y;
const far = (a: Pt, b: Pt) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
// straight on, then the same column (above, below, further out) or row; branches = the systems joined to the
// system jumped from (a stack carries on from where they are), others = every other system (a stack stops there)
function straightSpots(from: Pt, dir: Dir, branches: Pt[], others: Pt[]): Pt[] {
  const branchAt = (p: Pt) => branches.filter(b => nearSpot(p, b)).sort((a, b) => far(a, p) - far(b, p))[0];
  const walk = (at: Pt, step: Pt, n: number): Pt[] => {
    if (n <= 0) return [];
    const spot = { x: at.x + step.x, y: at.y + step.y };
    if (others.some(o => nearSpot(spot, o))) return [];
    const b = branchAt(spot);
    return b ? walk(b, step, n - 1) : [spot, ...walk(spot, step, n - 1)];
  };
  const u = UNIT[dir];
  const sideways = dir === 'e' || dir === 'w';
  const spot = sideways ? { x: from.x + u.x * STEP_X, y: from.y } : { x: from.x, y: from.y + u.y * STEP_Y };
  const start = branchAt(spot) ?? spot;
  const ways = sideways
    ? [
        { x: 0, y: -STEP_Y },
        { x: 0, y: STEP_Y },
      ]
    : [
        { x: STEP_X, y: 0 },
        { x: -STEP_X, y: 0 },
      ];
  const stack = ways
    .flatMap((w, way) => walk(start, w, STACK_MAX).map(p => ({ p, way })))
    .sort((a, b) => far(a.p, start) - far(b.p, start) || a.way - b.way)
    .map(v => v.p);
  return [start, ...stack];
}
// every grid spot round the system, nearest first; about the same distance: the one more straight on
function nearestSpots(from: Pt, dir: Dir): Pt[] {
  const u = UNIT[dir];
  const out: { k: number[]; p: Pt }[] = [];
  for (let i = -NEAR_MAX; i <= NEAR_MAX; i++) {
    for (let j = -NEAR_MAX; j <= NEAR_MAX; j++) {
      if (!i && !j) continue;
      const dist = Math.hypot(i * STEP_X, j * STEP_Y);
      out.push({
        k: [Math.round(dist / STEP_Y), -(i * u.x + j * u.y), Math.abs(j)],
        p: { x: from.x + i * STEP_X, y: from.y + j * STEP_Y },
      });
    }
  }
  return out.sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2]).map(v => v.p);
}
const clearOf = (p: Pt, taken: Rect[]) =>
  !taken.some(
    t => p.x - PAD_X < t.x + t.w && t.x < p.x + SYS_W + PAD_X && p.y - PAD_Y < t.y + t.h && t.y < p.y + SYS_H + PAD_Y,
  );

// the map's own colour for a class of system (the layer sits inside the theme box)
const CLASS_VAR: Record<string, string> = { hs: '--al-h', ls: '--al-l', ns: '--al-n' };
const classColourVar = (cls: string) => `var(${CLASS_VAR[cls] ?? `--eve-wh-type-color-${cls}`})`;

// the same colours for the layer over the window, which sits outside the theme box
const themeColours = () => {
  const root = document.querySelector('.alliance-dark-theme, .alliance-theme') ?? document.documentElement;
  const css = getComputedStyle(root);
  const names = [...Object.values(CLASS_VAR), ...WH_CLASSES.map(c => `--eve-wh-type-color-${c}`)];
  return Object.fromEntries(names.map(n => [n, css.getPropertyValue(n)])) as CSSProperties;
};

// how many systems deep the chances behind a static are listed: one number when its chain always ends there
const depthsOf = (cls: string) => Array.from({ length: goesDeeper(cls) ? MAX_DEPTH : 1 }, (_, i) => i + 1);

type Menu = { x: number; y: number; parentId: string; kidId: string; byPerson: boolean };

export const AllianceWhPredictMap = ({ predict }: { predict: WhPredict }) => {
  const {
    data: { connections },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  const facts = useWhFacts();
  const homes = useWhHomes();
  const home = homes.find(h => h.id === predict.homeId);
  const { seek } = predict;
  const goal = hasGoal(seek);
  const seekCls = seek.s || (seek.c ? `c${seek.c}` : ''); // whose colour the chances take

  const [rects, setRects] = useState<Record<string, Rect>>(readRects);
  const [layer, setLayer] = useState<Element | null>(() => document.querySelector('.react-flow__viewport'));
  const [menu, setMenu] = useState<Menu | null>(null);
  const [fanOf, setFanOf] = useState(-1); // the dashed box the mouse is on
  useEffect(() => {
    let lastKey = '';
    const look = () => {
      setLayer(document.querySelector('.react-flow__viewport'));
      const next = readRects();
      const key = JSON.stringify(next);
      if (key === lastKey) return;
      lastKey = key;
      setRects(next);
    };
    look();
    const t = setInterval(look, 400);
    return () => clearInterval(t);
  }, []);
  // where the map's own coordinates are on the screen now (only followed while the mouse is on a dashed system)
  const svgRef = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState('');
  useEffect(() => {
    if (fanOf < 0) return;
    let raf = 0;
    const look = () => {
      const m = svgRef.current?.getScreenCTM();
      if (m) setAt(`matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`);
      raf = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(raf);
  }, [fanOf]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.('[data-al-wh-menu]')) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    // on the way down (capture): the map stops a press on it from reaching the window afterwards
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const drawn = useMemo(() => {
    if (!home) return null;
    const sides = chainsOf(home.id, facts);
    const homeRect = rects[home.id];
    if (!homeRect) return null;
    const hc = centre(homeRect);
    const nameOf = (id: string) => (id === home.id ? home.name : (getSystemStaticInfo(id)?.solar_system_name ?? id));

    const reals = realOf(sides);
    // a match on the map is shown at any tier: the tier someone is willing to scan to never hides information
    const found = hasGoal(seek) ? reals.filter(r => fitsSys(seek, r.node.sys) && rects[r.node.id]) : [];
    const asked = reals.filter(r => (r.node.unsure || r.node.byPerson) && rects[r.node.id] && rects[r.node.parentId]);

    const taken: Rect[] = Object.values(rects);
    const backOf: Record<string, string> = {};
    reals.forEach(r => (backOf[r.node.id] = r.node.parentId));
    const mine: Record<string, Pt[]> = {}; // the dashed systems already placed beside each system
    // With nothing looked for every list is open at once: a list is then placed straight after its dashed
    // system and everything placed later keeps off it.
    const allOpen = !hasGoal(seek);
    const fanW = allOpen ? FAN_W1 : FAN_W;
    const rowH = allOpen ? FAN_H1 : FAN_H;
    const step = allOpen ? FAN_STEP1 : FAN_STEP;
    // where a list goes: beside its dashed system on the side away from the system it hangs off, moved up or
    // down, or to the other side, until it is on nothing
    const placeFan = (box: Rect, parent: Rect, cls: string) => {
      const rows = staticShares(cls);
      const gc = centre(box);
      const side0 = gc.x >= centre(parent).x ? 1 : -1;
      const h = rows.length * step - (step - rowH);
      let first: (Rect & { side: number }) | null = null;
      let pick: (Rect & { side: number }) | null = null;
      for (const side of [side0, -side0]) {
        for (const dy of FAN_SHIFT) {
          const r = {
            x: side > 0 ? box.x + box.w + FAN_OUT : box.x - FAN_OUT - fanW,
            y: gc.y - h / 2 + dy,
            w: fanW,
            h,
            side,
          };
          if (!first) first = r;
          if (!pick && !taken.some(t => hits(r, t))) pick = r;
        }
      }
      const at = (pick ?? first) as Rect & { side: number };
      if (allOpen) taken.push(at);
      return { ...at, rows, rowH, step };
    };
    // The order of placing, the most useful and most crowded first: the systems with a static that leads on
    // before the others, then the ones with the most systems round them. All the statics of one system are
    // placed together: the one that leads on (and its list), then its statics to known space; the rest fit
    // round those.
    const waiting = unscannedOf(home.id, sides).filter(u => rects[u.parentId]);
    const everyRect = Object.values(rects);
    const useful = (id: string) => (waiting.some(u => u.parentId === id && !u.end) ? 1 : 0);
    const crowd = (id: string) =>
      everyRect.filter(r => Math.abs(r.x - rects[id].x) <= STEP_X * 1.5 && Math.abs(r.y - rects[id].y) <= STEP_Y * 2.5)
        .length;
    const ghosts = waiting
      .sort(
        (p, q) =>
          useful(q.parentId) - useful(p.parentId) ||
          crowd(q.parentId) - crowd(p.parentId) ||
          p.parentId.localeCompare(q.parentId) ||
          Number(p.end) - Number(q.end),
      )
      .map(u => {
        const parent = rects[u.parentId];
        const pc = centre(parent);
        // where the server would put a system reached by a jump from this one
        const joined = new Set(facts.next(u.parentId));
        const placed = mine[u.parentId] ?? (mine[u.parentId] = []);
        const branches: Pt[] = [
          ...Object.keys(rects)
            .filter(id => joined.has(id))
            .map(id => rects[id]),
          ...placed,
        ];
        const others: Pt[] = taken.filter(t => t !== parent && !branches.some(b => b.x === t.x && b.y === t.y));
        let spots: Pt[];
        if (u.parentId === home.id) {
          const all = Object.values(rects);
          const left = all.filter(r => r.x < parent.x).length;
          const right = all.filter(r => r.x > parent.x).length;
          const first: Dir = left < right ? 'w' : 'e';
          const [b1, ...s1] = straightSpots(parent, first, branches, others);
          const [b2, ...s2] = straightSpots(parent, OPPOSITE[first], branches, others);
          spots = [b1, b2, ...s1, ...s2, { x: parent.x, y: parent.y - STEP_Y }, ...nearestSpots(parent, first)];
        } else {
          const back = rects[backOf[u.parentId]] ?? homeRect;
          const dir = OPPOSITE[faceTowards(parent, back)];
          spots = [...straightSpots(parent, dir, branches, others), ...nearestSpots(parent, dir)];
        }
        // on nothing, and its line must not run through another system or dashed system
        const lineClear = (p: Pt) => {
          const to = { x: p.x + parent.w / 2, y: p.y + parent.h / 2 };
          return !taken.some(t => t !== parent && crosses(pc, to, t));
        };
        const free = spots.filter(p => clearOf(p, taken));
        const spot = free.find(lineClear) ?? free[0];
        let dir = { x: pc.x - hc.x, y: pc.y - hc.y };
        if (!dir.x && !dir.y) dir = { x: 1, y: 0 };
        // a dashed system is the size of the real system beside it
        const box: Rect = spot
          ? { x: spot.x, y: spot.y, w: parent.w, h: parent.h }
          : { ...freePlace(parent, dir, taken), w: parent.w, h: parent.h };
        placed.push(box);
        taken.push(box);
        // counted from this wormhole on, the same number of systems deep wherever it is in the chain
        const chance = u.end ? 0 : adviceScore(seek, u.cls);
        const fan = u.end ? null : placeFan(box, parent, u.cls);
        return { ...u, box, parent, chance, fan, parentName: nameOf(u.parentId) };
      });
    const fans = ghosts.map(g => g.fan);
    // "scan first" = the best one
    const best = ghosts.reduce((m, g) => Math.max(m, g.chance), 0);

    // nothing left worth scanning: which static to roll (also when one is found: it may be no good)
    let roll = '';
    if (hasGoal(seek) && best <= 0) {
      const top = sides
        .filter(s => !s.other)
        .map(s => ({ dest: s.dest, v: adviceScore(seek, s.dest) }))
        .sort((a, b) => b.v - a.v)[0];
      if (top && top.v > 0) roll = `Roll the ${classWord(top.dest)} static`;
    }
    return { ghosts, fans, best, found, asked, roll, homeRect, nameOf };
  }, [home, facts, rects, seek]);

  if (!layer || !drawn || !home) return null;
  const { ghosts, fans, best, found, asked, roll, homeRect, nameOf } = drawn;

  const say = (parentId: string, kidId: string, ownerId: string) => {
    const c = (connections ?? []).find(
      x => (x.source === parentId && x.target === kidId) || (x.source === kidId && x.target === parentId),
    );
    if (c) saveStaticOwner(outCommand, c, ownerId);
    setMenu(null);
  };

  const fanAt = (i: number) => {
    const g = ghosts[i];
    // the list beside a dashed system: every static a system of its class can have. Nothing looked for:
    // every list is open. Something looked for: only the list of the dashed system under the mouse.
    const fan = fans[i];
    if (!g || !fan) return null;
    const from = { x: fan.side > 0 ? g.box.x + g.box.w : g.box.x, y: centre(g.box).y };
    return (
      <g key={i} className={classes.Fan}>
        {fan.rows.map((r, n) => {
          const y = fan.y + n * fan.step;
          const known = K_SPACE.includes(r.dest);
          const then =
            seek.s === r.dest
              ? 'is what you are looking for'
              : known
                ? 'end of chain'
                : `then ${pct(guessChance(seek, r.dest, MAX_DEPTH - 1))} to find one`;
          return (
            <g key={r.dest}>
              <path
                className={classes.FanLine}
                style={{ strokeWidth: 0.7 + r.share * 4 }}
                d={`M${from.x} ${from.y}L${fan.side > 0 ? fan.x : fan.x + fan.w} ${y + fan.rowH / 2}`}
              />
              <rect className={classes.FanBox} x={fan.x} y={y} width={fan.w} height={fan.rowH} rx={3} />
              <text className={classes.FanText} x={fan.x + 6} y={y + 11} style={{ fill: classColourVar(r.dest) }}>
                {classWord(r.dest)} static: {pct(r.share)}
              </text>
              {goal && (
                <text className={classes.FanText} x={fan.x + 6} y={y + 22}>
                  {then}
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  };
  const noteAt = () => {
    // the note under the dashed system the mouse is on
    const g = ghosts[fanOf];
    const fan = fans[fanOf];
    if (!g || !fan) return null;
    const noteX = fan.side > 0 ? g.box.x + g.box.w - NOTE_W : g.box.x;
    const kind = classWord(g.cls);
    return (
      <g className={classes.Fan}>
        <foreignObject x={noteX} y={g.box.y + g.box.h + 6} width={NOTE_W} height={300}>
          <div className={classes.Note2}>
            <b>Not scanned yet</b>
            <p>
              This {kind} is {g.parentName}&apos;s static.
            </p>
            <p>Its own statics are not known yet.</p>
            {goal && (
              <>
                <p>Chance to find what you are looking for (the numbers on it, left to right):</p>
                <div className={classes.NoteList}>
                  {depthsOf(g.cls).map(n => (
                    <Fragment key={n}>
                      <span>{n > 1 ? `${n} systems deep:` : `This ${kind} itself:`}</span>
                      <b>{pct(guessChance(seek, g.cls, n))}</b>
                    </Fragment>
                  ))}
                </div>
              </>
            )}
            <p className={classes.Note2Dim}>
              {goal
                ? 'The list beside it shows how likely each type of static is. Bottom line: the chance to find what you are looking for behind that static.'
                : 'The list beside it shows how likely each type of static is.'}
            </p>
          </div>
        </foreignObject>
      </g>
    );
  };

  return (
    <>
      {createPortal(
        <svg ref={svgRef} className={clsx(classes.MapLayer, dark ? classes.Dark : classes.Light)}>
          {ghosts.map((g, i) => {
            const gc = centre(g.box);
            const pc = centre(g.parent);
            const a = edgePoint(gc.x, gc.y, g.parent);
            const b = edgePoint(pc.x, pc.y, g.box);
            const top = goal && g.chance > 0 && g.chance === best;
            const where = K_SPACE.includes(g.cls) ? classWord(g.cls).toLowerCase() : classWord(g.cls);
            // a static that leads on gets its own narrow note under it while the mouse is on it (it must not
            // cover the list that opens beside it); a static to known space has a plain rollover
            const tip = g.end
              ? `${g.parentName}'s static to ${where}. Not scanned yet.\n<g>The chain ends there</g>`
              : undefined;
            return (
              <g key={i}>
                <path className={classes.GhostLine} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />
                <rect
                  className={clsx(classes.Ghost, top && classes.GhostTop)}
                  x={g.box.x}
                  y={g.box.y}
                  width={g.box.w}
                  height={g.box.h}
                  rx={4}
                  data-al-tip={tip}
                  onMouseEnter={() => setFanOf(i)}
                  onMouseLeave={() => setFanOf(v => (v === i ? -1 : v))}
                />
                <text
                  className={classes.GhostText}
                  x={gc.x}
                  y={g.box.y + g.box.h * 0.4}
                  textAnchor="middle"
                  style={{ fill: classColourVar(g.cls) }}
                >
                  {classWord(g.cls)} ?{top && <tspan className={classes.GhostBest}> scan first</tspan>}
                </text>
                {g.end || !goal ? (
                  <text className={classes.GhostText} x={gc.x} y={g.box.y + g.box.h * 0.8} textAnchor="middle">
                    {g.end ? 'end of chain' : 'not scanned yet'}
                  </text>
                ) : (
                  // the chance 1, 2, 3 and 4 systems deep, left to right, in the colour of what is looked for
                  depthsOf(g.cls).map((n, _, all) => (
                    <text
                      key={n}
                      className={classes.GhostNum}
                      x={g.box.x + 4 + ((g.box.w - 8) * (n - 0.5)) / all.length}
                      y={g.box.y + g.box.h * 0.8}
                      textAnchor="middle"
                      style={seekCls ? { fill: classColourVar(seekCls) } : undefined}
                    >
                      {pct(guessChance(seek, g.cls, n))}
                    </text>
                  ))
                )}
              </g>
            );
          })}

          {found.map(f => {
            const r = rects[f.node.id];
            return (
              <g key={f.node.id}>
                <rect className={classes.FoundRing} x={r.x - 5} y={r.y - 5} width={r.w + 10} height={r.h + 10} rx={7} />
                <text className={classes.FoundWord} x={r.x + r.w + 5} y={r.y + r.h + 17} textAnchor="end">
                  FOUND
                </text>
              </g>
            );
          })}
          {asked.map(q => {
            const kc = centre(rects[q.node.id]);
            const pc = centre(rects[q.node.parentId]);
            const a = edgePoint(kc.x, kc.y, rects[q.node.parentId]);
            const b = edgePoint(pc.x, pc.y, rects[q.node.id]);
            const x = (a.x + b.x) / 2;
            const y = (a.y + b.y) / 2;
            const tip = q.node.byPerson
              ? `A person said which system this connection is a static from.\n<g>Right-click to change it</g>`
              : q.node.rival
                ? `${nameOf(q.node.parentId)} has more than one ${classWord(q.node.sys.cls)} connection. Not sure which one is its ${classWord(q.node.sys.cls)} static.\n${q.node.rival === 'static' ? 'This one is counted as the static.' : 'This one is NOT counted as the static.'}\n<g>Right-click to say which</g>`
                : `Not sure if this connection is a static from ${nameOf(q.node.parentId)} or ${q.node.name}.\nCounted as a static from ${nameOf(q.node.parentId)}.\n<g>Right-click to say which</g>`;
            return (
              <g
                key={q.node.id}
                className={clsx('nopan', classes.Ask2, q.node.byPerson && classes.AskSaid)}
                data-al-tip={tip}
                onMouseDown={e => e.stopPropagation()}
                onContextMenu={e => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMenu({
                    x: e.clientX,
                    y: e.clientY,
                    parentId: q.node.parentId,
                    kidId: q.node.id,
                    byPerson: !!q.node.byPerson,
                  });
                }}
              >
                <circle cx={x} cy={y} r={11} />
                <text x={x} y={y + 5} textAnchor="middle">
                  ?
                </text>
              </g>
            );
          })}
          {roll && (
            <text
              className={classes.RollWord}
              x={homeRect.x + homeRect.w / 2}
              y={homeRect.y + homeRect.h + 20}
              textAnchor="middle"
            >
              {roll}
            </text>
          )}
          {!goal && ghosts.map((_, i) => (i === fanOf ? null : fanAt(i)))}
        </svg>,
        layer,
      )}
      {/* the list and note of the dashed system under the mouse lie over everything, the window too */}
      {fanOf >= 0 &&
        fans[fanOf] &&
        at &&
        createPortal(
          <svg className={clsx(classes.TopLayer, dark ? classes.Dark : classes.Light)} style={themeColours()}>
            <g transform={at}>
              {fanAt(fanOf)}
              {noteAt()}
            </g>
          </svg>,
          document.body,
        )}
      {menu &&
        createPortal(
          <div
            className={clsx(classes.Menu, dark ? classes.Dark : classes.Light)}
            style={{ left: menu.x, top: menu.y }}
            data-al-wh-menu
            onContextMenu={e => e.preventDefault()}
          >
            <div className={classes.MenuHead}>This connection is a static from:</div>
            {[menu.parentId, menu.kidId].map(id => (
              <button key={id} className={classes.MenuRow} onClick={() => say(menu.parentId, menu.kidId, id)}>
                {nameOf(id)}
              </button>
            ))}
            {menu.byPerson && (
              <button className={classes.MenuRow} onClick={() => say(menu.parentId, menu.kidId, '')}>
                Not sure
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
};
