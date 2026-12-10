// Alliance Map theme — bubbles and 'eyes' on the region map's line ends.
// 1. The two ends of the short wormhole line between a k-space system and its half system: the SAME saved marks as
//    on the wormhole map (the connection's custom_info, see AllianceEnds/allianceEnds.ts).
// 2. The two ends of every gate line (bug 189): kept in the server's memory (allianceGateMarks.ts); a bubble there
//    goes by itself after 3 hours.
// Both are shown here, and reported / removed from here. The eye is the wormhole map's own eye (placeEye /
// eyeShape), with the names under it.
import { CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import clsx from 'clsx';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import classes from './AllianceRegionMap.module.scss';
import eye from '../AllianceEnds/AllianceConnectionEnds.module.scss';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { SolarSystemConnection } from '@/hooks/Mapper/types';
import { eyeColour, useAllianceAppearance } from '../../allianceAppearance';
import { EYE_IRIS_R, EYE_PUPIL_R, Rect, Seg, eyeShape, placeEye } from '../AllianceEnds/AllianceConnectionEnds';
import {
  EndsInfo,
  Watcher,
  bubbleOk,
  bubblerName,
  dropWatcherFrom,
  markTip,
  parseEnds,
  serializeEnds,
  watcherGone,
} from '../AllianceEnds/allianceEnds';
import { addGateEyes, dropGateEyes, gateIso, gateMarkKey, setGateBubble, useGateMarks } from './allianceGateMarks';

type Pt = { x: number; y: number };
type HalfBox = Pt & { hw: number; hh: number };
type Char = {
  eve_id: string;
  name: string;
  online: boolean;
  location: { solar_system_id: number | null } | null;
};
export type RegionEndCard = {
  key: string;
  kId: string; // the k-space system on the region map
  otherId: string; // the system at the far end (the half system)
  kName: string;
  otherName: string;
  pts: Pt[]; // the drawn line, from the k-space box's centre to the half system's centre
  kBox: HalfBox;
  cardBox: HalfBox;
};

// one end of a gate line: at = where the line meets the system's edge (nx, ny = the way that side faces),
// far = the same point at the gate's other end
export type RegionGateEnd = {
  a: string;
  b: string;
  sys: string;
  name: string;
  other: string;
  at: Pt & { nx: number; ny: number };
  far: Pt;
  own: HalfBox;
  bubbleOk: boolean; // bubbles can be used in this system (null-sec)
};
// one end to draw, wherever its marks are saved
type EndSpec = {
  key: string;
  sys: string;
  name: string;
  title: string;
  at: Pt & { nx: number; ny: number };
  far: Pt;
  own: HalfBox;
  half: boolean; // a gate end: the right-click area is only the half outside the system
  bubAt?: string;
  bubBy?: string;
  watching: Watcher[];
  canBubble: boolean;
  tipExtra?: string[];
  toggleBubble: () => void;
  toggleWatch: (ch: Char) => void;
};

const S = 1.5; // a region-map system is 1.5 times a wormhole-map one (166 x 60 against 110 x 40)
const OUT = 2; // the marks sit this far out along the line from the joining point, like on the wormhole map
const NEAR = 900; // an eye never goes further than this from its end
const BOX_PAD = 20; // an eye keeps this far from every system (its coloured band and the small label above it too)
const GATE_HIT = 18; // the right-click area on a gate end (smaller than the ring, so neighbouring gates stay apart)

const inBox = (p: Pt, b: HalfBox) => Math.abs(p.x - b.x) < b.hw && Math.abs(p.y - b.y) < b.hh;
// the joining point: where the line (its points run from this box's centre outwards) crosses the box's edge,
// and which way the line runs there
const joinOf = (pts: Pt[], b: HalfBox) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    if (!inBox(p, b) || inBox(q, b)) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const tx = dx ? (dx > 0 ? b.x + b.hw - p.x : b.x - b.hw - p.x) / dx : Infinity;
    const ty = dy ? (dy > 0 ? b.y + b.hh - p.y : b.y - b.hh - p.y) / dy : Infinity;
    const t = Math.max(0, Math.min(tx, ty, 1));
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x + dx * t, y: p.y + dy * t, nx: dx / len, ny: dy / len };
  }
  return null; // the two boxes touch: no room for marks
};

type Props = {
  cards: RegionEndCard[];
  gates: RegionGateEnd[];
  boxes: HalfBox[]; // every system and half system on the region map: an eye keeps off them
  lines: Seg[]; // every gate line and wormhole line, as straight pieces: an eye keeps off them too
  conns: SolarSystemConnection[] | undefined;
  characters: Char[] | undefined;
  userCharacters: string[] | undefined;
  mainCharacterEveId: string | null | undefined;
  classOf: (id: string) => number | undefined;
  outCommand: OutCommandHandler;
  openMenu: (e: ReactMouseEvent, items: MenuItem[]) => void;
};

export const AllianceRegionEnds = ({
  cards,
  gates,
  boxes,
  lines,
  conns,
  characters,
  userCharacters,
  mainCharacterEveId,
  classOf,
  outCommand,
  openMenu,
}: Props) => {
  const appearance = useAllianceAppearance();
  const flash = appearance.flashBubble !== 0;
  const R = Math.max(15, appearance.bubbleSize * 1.2); // "Bubble size" 20 = 24 here: two fit on the short line (68 long)
  const k = (appearance.eyeSize / 100) * S;
  const iconOnly = appearance.eyeIconOnly === 1;
  const eyeVars = {
    '--al-eye-iris': eyeColour(appearance.eyeCol).c,
    '--al-eye-bg': 1 - appearance.eyeSeeThru / 100,
    '--al-eye-name-dark': `hsl(210, 12%, ${50 + (50 * appearance.eyeNameBright) / 100}%)`,
    '--al-eye-name-light': `hsl(210, 15%, ${50 - (50 * appearance.eyeNameBright) / 100}%)`,
  } as CSSProperties;
  const mine = (characters ?? [])
    .filter(c => (userCharacters ?? []).includes(c.eve_id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const mainName = (characters ?? []).find(c => c.eve_id === mainCharacterEveId)?.name ?? '';
  const eyeBoxes = boxes.map(b => ({ cx: b.x, cy: b.y, hw: b.hw, hh: b.hh, rc: 5 }));
  const placed: Rect[] = [];
  const leads: Seg[] = [];

  const gateMarks = useGateMarks(outCommand);
  const spots: JSX.Element[] = [];
  const bubbles: JSX.Element[] = [];
  const eyes: JSX.Element[] = [];
  const specs: EndSpec[] = [];

  for (const card of cards) {
    const conn = (conns ?? []).find(
      c => (c.source === card.kId && c.target === card.otherId) || (c.target === card.kId && c.source === card.otherId),
    );
    if (!conn) continue;
    const kAt = joinOf(card.pts, card.kBox);
    const cAt = joinOf([...card.pts].reverse(), card.cardBox);
    if (!kAt || !cAt) continue;
    const info = parseEnds(conn.custom_info);
    const save = (ends: EndsInfo) =>
      outCommand({
        type: OutCommand.updateConnectionCustomInfo,
        data: { source: conn.source, target: conn.target, value: serializeEnds({ rest: info.rest, ends }) },
      });
    const ends = [
      { sys: card.kId, name: card.kName, other: card.otherName, at: kAt, far: cAt, own: card.kBox },
      { sys: card.otherId, name: card.otherName, other: card.kName, at: cAt, far: kAt, own: card.cardBox },
    ];
    for (const { sys, name, other, at, far, own } of ends) {
      const key = `${card.key}|${sys}`;
      const bubAt = info.ends.bubbles[sys];
      const watching = info.ends.watch[sys] ?? [];
      const title = `${name} end (wormhole to ${other})`;

      const toggleBubble = () => {
        const bub = { ...info.ends.bubbles };
        const bubbledBy = { ...(info.ends.bubbledBy ?? {}) };
        if (bub[sys]) {
          delete bub[sys];
          delete bubbledBy[sys];
        } else {
          bub[sys] = new Date().toISOString();
          bubbledBy[sys] = bubblerName(mine, sys, mainCharacterEveId, mainName);
        }
        save({ ...info.ends, bubbles: bub, bubbledBy });
      };
      // the same rule as on the wormhole map: a character watches one end at a time (and then no structures)
      const toggleWatch = (ch: Char) => {
        const already = watching.some(w => w.id === ch.eve_id);
        if (!already && watcherGone(sys, ch)) return;
        const watch: EndsInfo['watch'] = {};
        for (const [s, l] of Object.entries(info.ends.watch)) {
          const left = l.filter(w => w.id !== ch.eve_id);
          if (left.length) watch[s] = left;
        }
        if (!already) {
          dropWatcherFrom('ends', ch.eve_id);
          dropWatcherFrom('structs', ch.eve_id);
          dropWatcherFrom('gates', ch.eve_id);
          watch[sys] = [...(watch[sys] ?? []), { id: ch.eve_id, name: ch.name, at: new Date().toISOString() }];
        }
        save({ ...info.ends, watch });
      };
      specs.push({
        key,
        sys,
        name,
        title,
        at,
        far,
        own,
        half: true, // 9 Dec 2026: like a gate end, so a right-click on the system itself opens the system's menu
        bubAt,
        bubBy: info.ends.bubbledBy?.[sys],
        watching,
        canBubble: bubbleOk(classOf(sys)),
        toggleBubble,
        toggleWatch,
      });
    }
  }

  // the gate ends: saved in the server's memory. A character watches one end at a time here too (the server takes
  // it off every other gate end; the wormhole ends and structures are told here).
  for (const g of gates) {
    const mark = gateMarks.get(gateMarkKey(g.a, g.b, g.sys));
    const watching: Watcher[] = (mark?.w ?? []).map(w => ({ id: w.id, name: w.name, at: gateIso(w.at) }));
    const end = { a: g.a, b: g.b, sys: g.sys };
    specs.push({
      key: `gate${g.a}|${g.b}|${g.sys}`,
      sys: g.sys,
      name: g.name,
      title: `${g.name} end (gate to ${g.other})`,
      at: g.at,
      far: g.far,
      own: g.own,
      half: true,
      bubAt: mark?.bub ? gateIso(mark.bub.at) : undefined,
      bubBy: mark?.bub?.by || undefined,
      watching,
      canBubble: g.bubbleOk,
      tipExtra: mark?.bub ? ['<g>Goes away by itself 3 hours after it was reported</g>'] : undefined,
      toggleBubble: () =>
        setGateBubble(outCommand, end, !mark?.bub, bubblerName(mine, g.sys, mainCharacterEveId, mainName)),
      toggleWatch: ch => {
        if (watching.some(w => w.id === ch.eve_id)) {
          dropGateEyes(outCommand, [ch.eve_id]);
          return;
        }
        if (watcherGone(g.sys, ch)) return;
        dropWatcherFrom('ends', ch.eve_id);
        dropWatcherFrom('structs', ch.eve_id);
        addGateEyes(outCommand, end, ch.eve_id);
      },
    });
  }

  for (const spec of specs) {
    const { key, sys, name, title, at, far, own, bubAt, watching, toggleBubble, toggleWatch } = spec;
    const cx = at.x + at.nx * OUT;
    const cy = at.y + at.ny * OUT;
    const menu = (e: ReactMouseEvent) => {
      const items: MenuItem[] = [{ label: title, disabled: true }];
      if (bubAt || spec.canBubble)
        items.push({
          label: bubAt ? 'Remove Bubble' : 'Report Bubble',
          icon: PrimeIcons.CIRCLE,
          command: toggleBubble,
        });
      items.push({ separator: true });
      const can = mine.filter(ch => watching.some(w => w.id === ch.eve_id) || !watcherGone(sys, ch));
      for (const ch of can) {
        const on = watching.some(w => w.id === ch.eve_id);
        items.push({
          label: on ? `Remove 'eyes': ${ch.name}` : `Add 'eyes': ${ch.name}`,
          icon: PrimeIcons.EYE,
          command: () => toggleWatch(ch),
        });
      }
      if (!can.length) items.push({ label: `Add 'eyes': none of your characters are in ${name}`, disabled: true });
      openMenu(e, items);
    };

    spots.push(
      <g
        key={`s${key}`}
        className={classes.EndSpot}
        data-al-tip={markTip(title, bubAt, spec.bubBy, watching, spec.tipExtra, !bubAt && !spec.canBubble)}
        onContextMenu={menu}
        onMouseDown={e => e.button === 2 && e.stopPropagation()}
      >
        {spec.half ? (
          <path
            className={classes.EndHit}
            d={`M ${at.x - at.ny * GATE_HIT} ${at.y + at.nx * GATE_HIT} A ${GATE_HIT} ${GATE_HIT} 0 0 0 ${
              at.x + at.ny * GATE_HIT
            } ${at.y - at.nx * GATE_HIT} Z`}
          />
        ) : (
          <circle className={classes.EndHit} cx={cx} cy={cy} r={R} />
        )}
      </g>,
    );
    if (bubAt)
      bubbles.push(
        <g key={`b${key}`} className={clsx(classes.EndMark, flash && classes.EndBubPulse)}>
          <circle className={classes.EndBubble} cx={cx} cy={cy} r={R} />
          <circle className={classes.EndBubbleDot} cx={cx} cy={cy} r={5} />
        </g>,
      );
    if (watching.length) {
      const q = { x: at.x + at.nx * 1000, y: at.y + at.ny * 1000 }; // the eye goes off the way the line leaves
      // only what is near this end is looked at (a whole region is a lot of lines)
      const near = (x: number, y: number) => Math.abs(x - at.x) < NEAR && Math.abs(y - at.y) < NEAR;
      const e = placeEye(watching, at, q, far, placed, leads, {
        boxes: eyeBoxes.filter(b => near(b.cx, b.cy)),
        own: { cx: own.x, cy: own.y, hw: own.hw, hh: own.hh, rc: 5 },
        segs: lines.filter(l => near(l[0], l[1]) || near(l[2], l[3]) || near((l[0] + l[2]) / 2, (l[1] + l[3]) / 2)),
        k,
        S,
        fs: appearance.eyeNameSize,
        iconOnly,
        wide: true,
        boxPad: BOX_PAD,
      });
      const clipId = `al-reye-${key.replace(/[^A-Za-z0-9_-]/g, '_')}`;
      const eyePath = eyeShape(e.ex, e.ey);
      eyes.push(
        <g key={`w${key}`} className={eye.Watch} style={eyeVars}>
          <line className={eye.LeadUnder} x1={at.x} y1={at.y} x2={e.lx} y2={e.ly} strokeWidth={2.6 * S} />
          <line
            className={eye.Lead}
            x1={at.x}
            y1={at.y}
            x2={e.lx}
            y2={e.ly}
            strokeWidth={2.6 * S}
            strokeDasharray={`${6 * S} ${5 * S}`}
          />
          <circle className={eye.Dot} cx={at.x} cy={at.y} r={3 * S} />
          <g
            className={clsx(iconOnly && eye.EyeHover)}
            transform={`translate(${e.ex} ${e.ey}) scale(${k}) translate(${-e.ex} ${-e.ey})`}
          >
            <clipPath id={clipId}>
              <path d={eyePath} />
            </clipPath>
            <path className={eye.EyeWhite} d={eyePath} />
            <g clipPath={`url(#${clipId})`}>
              <circle className={eye.EyeIris} cx={e.ix} cy={e.iy} r={EYE_IRIS_R} />
              <circle className={eye.EyePupil} cx={e.ix} cy={e.iy} r={EYE_PUPIL_R} />
            </g>
            <path className={eye.EyeRim} d={eyePath} />
            <g className={eye.EyeNames}>
              <rect
                className={clsx(eye.EyeBack, classes.EndEyeBack)}
                x={e.ex - e.tw / 2 - 4}
                y={e.ty0}
                width={e.tw + 8}
                height={e.TH}
                rx={4}
              />
              {e.lines.map((l, i) => (
                <text
                  key={`${i}|${l.t}`}
                  className={clsx(eye.EyeName, l.main && eye.EyeMain)}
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

  return (
    <>
      {spots}
      {bubbles}
      {eyes}
    </>
  );
};
