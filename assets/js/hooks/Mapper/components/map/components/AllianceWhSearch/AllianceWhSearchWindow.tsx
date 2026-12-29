// Alliance Map theme: WH prediction. The button in the wormhole map's top row and the window it opens: say
// what you are looking for, and it says which static of the Home to roll, with the chance of every kind of
// static, effect and shattered system at each wormhole from Home. Systems already on the map replace the
// guesses. The maths is in allianceWhSearchMaths.ts, the shared searches in allianceWhSearch.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { commsOrName } from '../AllianceComms/allianceComms';
import {
  endSharedSeek,
  setWhPredict,
  setWhSearchOpen,
  shareSeek,
  useWhPredict,
  useWhSearchOpen,
} from './allianceWhSearch';
import { useWhFacts, useWhHomes } from './allianceWhSearchFacts';
import { AllianceWhPredictMap } from './AllianceWhPredictMap';
import {
  ADVICE_DEPTH,
  adviceScore,
  chainsOf,
  ChainNode,
  classWord,
  cleanSeek,
  foundIn,
  goesDeeper,
  guessChance,
  hasGoal,
  K_SPACE,
  MAX_DEPTH,
  nodeChance,
  Seek,
  SEEK_START,
  seekWords,
  STATIC_DESTS,
  unscannedOf,
  WH_CLASSES,
  WH_EFFECTS,
} from './allianceWhSearchMaths';
import classes from './AllianceWhSearch.module.scss';

const BTN = 'flex items-center gap-1.5 h-7 px-2.5 border border-stone-600 bg-stone-900/80 text-stone-200 text-[13px] ';
const SEEK_KEY = 'alWhSearchSeek3'; // 3: the start values changed twice on 22 Dec 2026, before anyone else had it
const POS_KEY = 'alWhSearchPos';
const HOME_KEY = 'alWhSearchHome'; // the Home last picked in the window (kept per browser)
const NERDS_KEY = 'alWhNerds'; // "Stats for nerds": closed until the person opens it (kept per browser)
const readNerds = () => {
  try {
    return localStorage.getItem(NERDS_KEY) === '1';
  } catch {
    return false;
  }
};
const TIERS = Array.from({ length: MAX_DEPTH }, (_, i) => i + 1);

const readSeek = (): Seek => {
  try {
    return cleanSeek(JSON.parse(localStorage.getItem(SEEK_KEY) ?? 'null')) ?? SEEK_START;
  } catch {
    return SEEK_START;
  }
};
const readHome = (): string => {
  try {
    const v = JSON.parse(localStorage.getItem(HOME_KEY) ?? 'null');
    return typeof v === 'string' ? v : '';
  } catch {
    return '';
  }
};
const readPos = (): { x: number; y: number } | null => {
  try {
    const p = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null');
    return p && typeof p.x === 'number' && typeof p.y === 'number' ? p : null;
  } catch {
    return null;
  }
};
const keep = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // nothing kept
  }
};

const sameSeek = (a: Seek, b: Seek) => a.c === b.c && a.e === b.e && a.s === b.s && a.sh === b.sh;

const pct = (v: number) => (v <= 0 ? '0%' : v < 0.0995 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`);
const rollsWord = (perRoll: number) => {
  const n = 1 / perRoll;
  return n < 9.95 ? n.toFixed(1) : `${Math.round(n)}`;
};

// the map's own colour for a class of system, read from the theme (the window sits outside the theme box):
// known space = the colours of the H / L / N letters on the systems, wormhole classes = Wanderer's
const CLASS_VAR: Record<string, string> = { hs: '--al-h', ls: '--al-l', ns: '--al-n' };
const colours = new Map<string, string>();
const classColour = (cls: string) => {
  const root = document.querySelector('.alliance-dark-theme, .alliance-theme') ?? document.documentElement;
  const key = `${root.className}|${cls}`;
  let c = colours.get(key);
  if (c === undefined) {
    c = getComputedStyle(root)
      .getPropertyValue(CLASS_VAR[cls] ?? `--eve-wh-type-color-${cls}`)
      .trim();
    colours.set(key, c);
  }
  return c;
};

// one row of the lists: a thing someone could be looking for
// what = how a rollover ends: "... leads to a WH that <what>"
type Thing = { key: string; label: string; cls?: string; seek: Seek; what: string };
const lower = (cls: string) => (K_SPACE.includes(cls) ? classWord(cls).toLowerCase() : classWord(cls));
const ANY: Seek = { c: 0, e: '', s: '', sh: 0, d: MAX_DEPTH };
const STATIC_THINGS: Thing[] = STATIC_DESTS.map(d => ({
  key: `s${d}`,
  label: classWord(d),
  cls: d,
  seek: { ...ANY, s: d },
  what: `has a static to ${lower(d)}`,
}));
// in the narrow lists an effect goes by its first word ("Wolf-Rayet", "Cataclysmic")
const effectShort = (e: string) => e.replace(/ (Star|Variable)$/, '');
const EFFECT_THINGS: Thing[] = WH_EFFECTS.map(e => ({
  key: `e${e}`,
  label: effectShort(e),
  seek: { ...ANY, e },
  what: `has the ${e} effect`,
}));
const SHAT_THINGS: Thing[] = [
  { key: 'x0', label: 'Any class', seek: { ...ANY, sh: 1 }, what: 'is shattered' },
  ...WH_CLASSES.map(c => ({
    key: `x${c}`,
    label: classWord(c),
    cls: c,
    seek: { ...ANY, sh: 1 as const, c: Number(c[1]) },
    what: `is a shattered ${classWord(c)}`,
  })),
];

// ── the chain of one static, drawn as a small tree ──
// the picture's columns are the lists' columns: Home first, then one column per tier (sizes as in the scss)
const HOME_COL = 120;
const COL_W = 134;
const COL = COL_W + 6;
const BOX_W = 118;
const HOME_W = 104;
const BOX_H = 20;
const ROW = 24;
const HEAD_H = 18;
// the mirrored side has no Home box of its own: its line runs on to the Home box of the side beside it
const STUB = 16;
const tierX = (depth: number, homeCol: number) => homeCol + (depth - 1) * COL + (COL_W - BOX_W) / 2;
type Placed = { node: ChainNode; x: number; y: number; kids: Placed[] };

function place(node: ChainNode, depth: number, nextRow: { n: number }, homeCol: number): Placed {
  const kids =
    node.kind === 'real' && depth < MAX_DEPTH ? node.kids.map(k => place(k, depth + 1, nextRow, homeCol)) : [];
  const y = kids.length ? (kids[0].y + kids[kids.length - 1].y) / 2 : HEAD_H + nextRow.n++ * ROW;
  return { node, x: tierX(depth, homeCol), y, kids };
}

// how many rows the picture of a chain needs
const rowsOf = (node: ChainNode, depth = 1): number =>
  node.kind === 'real' && depth < MAX_DEPTH && node.kids.length
    ? node.kids.reduce((n, k) => n + rowsOf(k, depth + 1), 0)
    : 1;

const short = (s: string) => (s.length > 14 ? `${s.slice(0, 13)}…` : s);

// mirror = Home on the right and the tiers running to the left, like the left half of the wormhole map
const Tree = ({
  roots,
  seek,
  homeName,
  mirror,
  minRows,
}: {
  roots: ChainNode[]; // one chain for a static; every other connection of the Home in one picture
  seek: Seek;
  homeName: string;
  mirror: boolean;
  minRows: number; // the tallest picture's rows, so every side is as tall and the Homes are level
}) => {
  const rows = { n: 0 };
  const homeCol = mirror ? STUB : HOME_COL;
  const tops = roots.map(r => place(r, 1, rows, homeCol));
  const top = { x: tops[0].x, y: (tops[0].y + tops[tops.length - 1].y) / 2 };
  const most = Math.max(rows.n, minRows, 1);
  const height = HEAD_H + (most + 1) * ROW; // one row to spare, for levelling the Homes
  const all: Placed[] = [];
  const lines: { a: Placed; b: Placed }[] = [];
  const walk = (p: Placed) => {
    all.push(p);
    p.kids.forEach(k => {
      lines.push({ a: p, b: k });
      walk(k);
    });
  };
  tops.forEach(walk);
  const width = homeCol + MAX_DEPTH * COL - 6;
  const mid = (p: { y: number }) => p.y + BOX_H / 2;
  const px = (x: number) => (mirror ? width - x : x); // a point
  const bx = (x: number, w: number) => (mirror ? width - x - w : x); // a box's left edge
  const home = { x: 0, y: top.y };
  // moved down or up so the Home is at the same height on every side, as far as the picture's room allows
  const ys = all.map(p => p.y);
  const want = HEAD_H + (most * ROW) / 2 - top.y;
  const down = Math.min(Math.max(want, HEAD_H - Math.min(...ys)), height - BOX_H - Math.max(...ys));
  return (
    <svg className={classes.Tree} width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {TIERS.map(n => (
        <text key={n} className={classes.TreeTier} x={bx(homeCol + (n - 1) * COL, COL_W) + 8} y={13}>
          Tier {n}
        </text>
      ))}
      <g transform={`translate(0 ${down})`}>
        {tops.map((t, i) => {
          const from = mirror ? 0 : home.x + HOME_W;
          return (
            <path
              key={`home${i}`}
              className={classes.TreeLine}
              d={`M${px(from)} ${mid(home)}H${px((from + t.x) / 2)}V${mid(t)}H${px(t.x)}`}
            />
          );
        })}
        {lines.map(({ a, b }, i) => {
          const x = a.x + BOX_W + (COL - BOX_W) / 2;
          return (
            <path
              key={i}
              className={classes.TreeLine}
              d={`M${px(a.x + BOX_W)} ${mid(a)}H${px(x)}V${mid(b)}H${px(b.x)}`}
            />
          );
        })}
        {!mirror && (
          <g>
            <rect className={classes.TreeHome} x={bx(home.x, HOME_W)} y={home.y} width={HOME_W} height={BOX_H} rx={3} />
            <text className={classes.TreeText} x={px(home.x + HOME_W / 2)} y={mid(home) + 4} textAnchor="middle">
              {short(homeName)}
            </text>
          </g>
        )}
        {all.map((p, i) => {
          const n = p.node;
          const hit = hasGoal(seek) && n.kind === 'real' && foundIn(seek, { ...n, kids: [] }, 1).length > 0;
          const label =
            n.kind === 'real'
              ? `${classWord(n.sys.cls)} ${n.name}`
              : n.kind === 'guess'
                ? `${classWord(n.cls)} ?`
                : (n.name ?? `${classWord(n.cls)} ?`);
          const cls = n.kind === 'real' ? n.sys.cls : n.cls;
          return (
            <g key={i}>
              <rect
                className={clsx(
                  classes.TreeBox,
                  n.kind !== 'real' && !('name' in n && n.name) && classes.TreeGuess,
                  hit && classes.TreeHit,
                )}
                x={bx(p.x, BOX_W)}
                y={p.y}
                width={BOX_W}
                height={BOX_H}
                rx={3}
              />
              <text
                className={classes.TreeText}
                x={px(p.x + BOX_W / 2)}
                y={mid(p) + 4}
                textAnchor="middle"
                style={{ fill: classColour(cls) || undefined }}
              >
                {short(label)}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
};

// ── one column of chances ──
const Rows = ({
  things,
  values,
  hot,
  tip,
}: {
  things: Thing[];
  values: number[];
  hot?: boolean;
  tip: (t: Thing, v: number) => string;
}) => (
  <>
    {things.map((t, i) => {
      const v = values[i];
      return (
        <div
          key={t.key}
          className={clsx(classes.Row, hot && classes.RowHot, v <= 0 && classes.RowNone)}
          style={t.cls ? { color: classColour(t.cls) || undefined } : undefined}
          data-al-tip={tip(t, v)}
        >
          <span className={classes.Bar} style={{ width: `${Math.min(100, v * 100)}%` }} />
          <span className={classes.RowName}>{t.label}</span>
          <span className={classes.RowPct}>{pct(v)}</span>
        </div>
      );
    })}
  </>
);

// the Home's connections that are no static of the Home are one group, after the statics
const OTHER = 'other';
type Side = {
  dest: string;
  other: boolean;
  roots: ChainNode[];
  found: { id: string; name: string; wh: number }[];
  // every static on this side nobody has scanned that leads on, the best first: the same % as on the map
  toScan: { name: string; cls: string; score: number }[];
  perRoll: number;
};

const Window = () => {
  const {
    data: { characters, userCharacters, mainCharacterEveId },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;

  const [seek, setSeekState] = useState<Seek>(readSeek);
  const setSeek = (s: Seek) => {
    setSeekState(s);
    keep(SEEK_KEY, s);
  };
  const [pos, setPos] = useState(readPos);
  const [nerds, setNerds] = useState(readNerds);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const homes = useWhHomes();
  const [homePick, setHomePickState] = useState(readHome);
  const setHomePick = (id: string) => {
    setHomePickState(id);
    keep(HOME_KEY, id);
  };
  const home = homes.find(h => h.id === homePick) ?? homes[0];
  // the searches people share, on every Home. Opening the window never changes a person's own search.
  const sharedRows = homes.flatMap(h => h.shared.map(s => ({ h, s })));

  const facts = useWhFacts();

  const sides = useMemo((): Side[] => {
    if (!home) return [];
    const all = chainsOf(home.id, facts);
    const others = all.filter(c => c.other);
    const groups = [
      ...all.filter(c => !c.other).map(c => ({ dest: c.dest, chains: [c] })),
      ...(others.length ? [{ dest: OTHER, chains: others }] : []),
    ];
    return groups.map(({ dest, chains }) => {
      return {
        dest,
        other: dest === OTHER,
        roots: chains.map(c => c.root),
        found: chains.flatMap(c => foundIn(seek, c.root, 99)), // a match counts wherever it is in the chain
        toScan: unscannedOf(home.id, chains)
          .filter(u => !u.end)
          .map(u => ({
            name: u.parentId === home.id ? home.name : (facts.sys(u.parentId)?.name ?? u.parentId),
            cls: u.cls,
            score: adviceScore(seek, u.cls),
          }))
          .sort((a, b) => b.score - a.score),
        // rolling a connection that is no static brings no new one: never in the rolling advice
        perRoll: dest === OTHER ? 0 : guessChance(seek, dest, MAX_DEPTH),
      };
    });
  }, [home, facts, seek]);

  // the drawing on the map follows the window's Home and search, and goes when the window closes
  const homeId = home?.id ?? '';
  useEffect(() => {
    setWhPredict(homeId ? { homeId, seek } : null);
  }, [homeId, seek]);
  useEffect(() => () => setWhPredict(null), []);
  // folded = only the title bar, so the map can be seen; the drawing stays
  const [folded, setFolded] = useState(false);

  const [me, myNames] = useMemo((): [string, string[]] => {
    const own = (characters ?? []).filter(c => (userCharacters ?? []).includes(c.eve_id));
    return [(own.find(c => c.eve_id === mainCharacterEveId) ?? own[0])?.name ?? '', own.map(c => c.name)];
  }, [characters, userCharacters, mainCharacterEveId]);

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!box) return;
    drag.current = { dx: e.clientX - box.left, dy: e.clientY - box.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(0, e.clientY - drag.current.dy) });
  };
  const onUp = () => {
    if (drag.current && pos) keep(POS_KEY, pos);
    drag.current = null;
  };

  const goal = hasGoal(seek); // false: every choice is "Don't care"
  const sideName = (dest: string) => `${classWord(dest)} static`;
  const statics = sides.filter(s => !s.other);
  const otherSide = sides.find(s => s.other);
  const sideWords = (dest: string) =>
    dest === OTHER ? `other connection from ${home?.name ?? 'Home'}` : `${sideName(dest)} side`;
  const best = statics.reduce((m, s) => Math.max(m, s.perRoll), 0);
  // which static is best to roll depends on how far each new chain gets scanned: one line per answer
  const rollBest: { names: string; tiers: number[] }[] = [];
  TIERS.forEach(n => {
    const v = statics.map(s => guessChance(seek, s.dest, n));
    const most = Math.max(0, ...v);
    if (most <= 0) return;
    const names = [...new Set(statics.filter((_, i) => v[i] === most).map(s => sideName(s.dest)))].join(' or ');
    const last = rollBest[rollBest.length - 1];
    if (last?.names === names) last.tiers.push(n);
    else rollBest.push({ names, tiers: [n] });
  });
  const tiersWord = (t: number[]) =>
    t.length < 2 ? `Tier ${t[0]}` : `Tier ${t.slice(0, -1).join(', ')} or ${t[t.length - 1]}`;
  const found = sides.flatMap(s => s.found.map(f => ({ ...f, side: s.dest })));
  const first = sides.flatMap(s => s.toScan).sort((a, b) => b.score - a.score)[0];
  const whole = { ...seek, d: MAX_DEPTH };
  const tallest = statics.reduce((m, s) => Math.max(m, rowsOf(s.roots[0])), 1);

  const select = (
    label: string,
    value: string,
    set: (v: string) => void,
    options: { v: string; t: string; cls?: string }[],
  ) => (
    <label className={classes.Field}>
      <span className={classes.Label}>{label}</span>
      <select
        className={classes.Select}
        value={value}
        onChange={e => set(e.target.value)}
        style={{ color: classColour(options.find(o => o.v === value)?.cls ?? '') || undefined }}
      >
        {options.map(o => (
          <option key={o.v} value={o.v} style={o.cls ? { color: classColour(o.cls) || undefined } : undefined}>
            {o.t}
          </option>
        ))}
      </select>
    </label>
  );

  const top = pos?.y ?? Math.round(window.innerHeight / 8);
  return createPortal(
    <div
      className={clsx(classes.Box, dark ? classes.Dark : classes.Light, folded && classes.Folded)}
      style={{
        maxHeight: `calc(100vh - ${top + 12}px)`,
        top,
        ...(folded ? { width: 'auto' } : {}),
        ...(pos ? { left: pos.x, transform: 'none' } : {}),
      }}
    >
      <div className={classes.Head} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <span>
          Looking for.{' '}
          <span className={classes.Ask}>
            {folded && home && goal ? `${home.name}: ${seekWords(seek)}` : 'What type of system are you looking for?'}
          </span>
        </span>
        <span className={classes.HeadBtns}>
          <button
            className={classes.Close}
            data-al-tip={folded ? 'Open the window again' : 'Fold the window. The map keeps the drawing.'}
            onPointerDown={e => e.stopPropagation()}
            onClick={() => setFolded(!folded)}
          >
            <i className={clsx('pi', folded ? 'pi-chevron-down' : 'pi-chevron-up')} />
          </button>
          <button
            className={classes.Close}
            onPointerDown={e => e.stopPropagation()}
            onClick={() => setWhSearchOpen(false)}
          >
            ✕
          </button>
        </span>
      </div>
      <div className={classes.Body} style={{ display: folded ? 'none' : undefined }}>
        {!home && <div className={classes.Stop}>This map has no Home system.</div>}
        {home && (
          <>
            <div className={classes.Fields}>
              {homes.length > 1 &&
                select(
                  'Home:',
                  home.id,
                  setHomePick,
                  homes.map(h => ({ v: h.id, t: h.name })),
                )}
              {select('Class:', String(seek.c), v => setSeek({ ...seek, c: Number(v) }), [
                { v: '0', t: "Don't care" },
                ...WH_CLASSES.map(c => ({ v: c[1], t: classWord(c), cls: c })),
              ])}
              {select('With a static to:', seek.s, v => setSeek({ ...seek, s: v }), [
                { v: '', t: "Don't care" },
                ...STATIC_DESTS.map(d => ({ v: d, t: classWord(d), cls: d })),
              ])}
              {select('Effect:', seek.e, v => setSeek({ ...seek, e: v }), [
                { v: '', t: "Don't care" },
                ...WH_EFFECTS.map(e => ({ v: e, t: e })),
              ])}
              {select('Shattered:', String(seek.sh), v => setSeek({ ...seek, sh: Number(v) as 0 | 1 | 2 }), [
                { v: '0', t: "Don't care" },
                { v: '1', t: 'Only shattered' },
                { v: '2', t: 'Not shattered' },
              ])}
              <button className={classes.Btn} disabled={!goal} onClick={() => setSeek({ ...SEEK_START, d: seek.d })}>
                Reset
              </button>
              <button
                className={classes.Btn}
                disabled={!goal || home.shared.some(x => myNames.includes(x.by) && sameSeek(x.seek, seek))}
                onClick={() =>
                  shareSeek(outCommand, home.id, home.labels, { seek, by: me, at: new Date().toISOString() }, myNames)
                }
              >
                Share this search
              </button>
            </div>

            {/* under the drop-downs, so those never move when someone shares or ends a search */}
            {sharedRows.length > 0 && (
              <div className={classes.SharedList}>
                {sharedRows.map(({ h, s }, i) => {
                  const on = h.id === home.id && sameSeek(s.seek, seek);
                  return (
                    <div key={`${h.id}|${s.by}|${s.at}`} className={clsx(classes.SharedRow, on && classes.SharedOn)}>
                      <span className={classes.SharedHead}>{i ? '' : 'Shared searches:'}</span>
                      <span>{h.name}</span>
                      <b>{seekWords(s.seek)}</b>
                      <span>{s.by ? `Started by ${commsOrName(s.by)}` : ''}</span>
                      <button
                        className={classes.Btn}
                        disabled={on}
                        onClick={() => {
                          setHomePick(h.id);
                          setSeek(s.seek);
                        }}
                      >
                        Show
                      </button>
                      <button className={classes.Btn} onClick={() => endSharedSeek(outCommand, h.id, h.labels, s)}>
                        End
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {goal && (
              <div className={classes.Answer}>
                {found.length > 0 && (
                  <div className={classes.Found}>
                    Found:{' '}
                    {found
                      .slice(0, 3)
                      .map(f => `${f.name} (Tier ${f.wh}, ${sideWords(f.side)})`)
                      .join(', ')}
                  </div>
                )}
                <div className={classes.Advice}>
                  {first && first.score > 0 && (
                    <div>
                      Best to scan first{found.length > 0 ? ' for another one' : ''}: {first.name}&apos;s{' '}
                      {sideName(first.cls)}
                    </div>
                  )}
                  {best <= 0 && (
                    <div>
                      No static of {home.name} leads to this within Tier {MAX_DEPTH}.
                    </div>
                  )}
                  {rollBest.map(r => (
                    <div key={r.names + r.tiers[0]}>
                      Best to roll{found.length > 0 ? ' for another one' : ''}
                      {rollBest.length > 1 ? `, if you scan each new chain up to ${tiersWord(r.tiers)}` : ''}:{' '}
                      {home.name}
                      &apos;s {r.names}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={classes.Sides}>
              {statics.map((s, at) => {
                // a Home with two or more statics: the first one runs to the left of the Home, like on the wormhole map
                const mirror = statics.length > 1 && at === 0;
                const side = `${sideName(s.dest)}`;
                // the best chance on this side is highlighted, in the rolling lines and in the not scanned lines
                const roll = adviceScore(seek, s.dest);
                const top = Math.max(roll, s.toScan[0]?.score ?? 0);
                const factOf = (v: number) => clsx(classes.Fact, v > 0 && v === top && classes.FactBest);
                return (
                  <div key={s.dest} className={classes.Side}>
                    {goal && (
                      <div className={clsx(classes.Facts, !mirror && classes.FactsRight)}>
                        <div className={classes.RollTab}>
                          <span className={classes.TabHead}>If you roll the {side}, scan up to:</span>
                          <span className={classes.TabHead}>Chance to find one, each roll</span>
                          <span className={classes.TabHead}>Average rolls needed</span>
                          {(goesDeeper(s.dest) ? TIERS : [1]).map(n => {
                            const v = guessChance(seek, s.dest, n);
                            return (
                              <div key={n} className={factOf(n === (goesDeeper(s.dest) ? ADVICE_DEPTH : 1) ? roll : 0)}>
                                <span>
                                  Tier {n}
                                  {goesDeeper(s.dest) ? '' : ' (chain ends)'}
                                </span>
                                <b>{pct(v)}</b>
                                <b>{v > 0 ? rollsWord(v) : 'never'}</b>
                              </div>
                            );
                          })}
                        </div>
                        <div className={classes.ScanTab}>
                          <span className={classes.TabHead}>Not scanned yet:</span>
                          <span className={classes.TabHead}>Chance to find one within {ADVICE_DEPTH} systems</span>
                          {s.toScan.map((u, i) => (
                            <div key={i} className={factOf(u.score)}>
                              <span>
                                {u.name}&apos;s {sideName(u.cls)}
                              </span>
                              <b>{pct(guessChance(seek, u.cls, ADVICE_DEPTH))}</b>
                            </div>
                          ))}
                          {!s.toScan.length && <span>Nothing left to scan</span>}
                        </div>
                      </div>
                    )}
                    {/* straight above its Tier 1 */}
                    <div
                      className={classes.SideHead}
                      style={{
                        color: classColour(s.dest) || undefined,
                        paddingLeft: 8 + (mirror ? (MAX_DEPTH - 1) * COL : HOME_COL),
                      }}
                    >
                      {side} side
                    </div>
                    <div className={classes.TreeWrap}>
                      <Tree roots={s.roots} seek={seek} homeName={home.name} mirror={mirror} minRows={tallest} />
                    </div>
                  </div>
                );
              })}
            </div>
            {/* the Home's connections that are no static of the Home, and what hangs off them */}
            {otherSide && (
              <div className={classes.Sides}>
                <div className={classes.Side}>
                  {goal && (
                    <div className={clsx(classes.Facts, classes.FactsRight)}>
                      <div className={classes.ScanTab}>
                        <span className={classes.TabHead}>Not scanned yet:</span>
                        <span className={classes.TabHead}>Chance to find one within {ADVICE_DEPTH} systems</span>
                        {otherSide.toScan.map((u, i) => (
                          <div
                            key={i}
                            className={clsx(
                              classes.Fact,
                              u.score > 0 && u.score === otherSide.toScan[0].score && classes.FactBest,
                            )}
                          >
                            <span>
                              {u.name}&apos;s {sideName(u.cls)}
                            </span>
                            <b>{pct(guessChance(seek, u.cls, ADVICE_DEPTH))}</b>
                          </div>
                        ))}
                        {!otherSide.toScan.length && <span>Nothing left to scan</span>}
                      </div>
                    </div>
                  )}
                  <div className={classes.SideHead} style={{ paddingLeft: 8 + HOME_COL }}>
                    Other connections from {home.name}
                  </div>
                  <div className={classes.TreeWrap}>
                    <Tree roots={otherSide.roots} seek={seek} homeName={home.name} mirror={false} minRows={1} />
                  </div>
                </div>
              </div>
            )}
            {/* the big lists sit straight under the pictures' tiers, closed until someone opens them */}
            <button
              className={classes.Nerds}
              onClick={() => {
                keep(NERDS_KEY, nerds ? 0 : 1);
                setNerds(!nerds);
              }}
            >
              <i className={clsx('pi', nerds ? 'pi-caret-down' : 'pi-caret-right')} /> Stats for nerds
            </button>
            {nerds && (
              <>
                <div className={classes.Note}>
                  Each % below = the chance to find at least one in the systems not scanned yet, from Tier 1 up to that
                  tier. Systems already scanned are not counted.
                </div>
                <div className={classes.Sides}>
                  {sides.map((s, at) => {
                    const mirror = !s.other && statics.length > 1 && at === 0;
                    const value = (k: Seek, n: number) =>
                      1 - s.roots.reduce((miss, r) => miss * (1 - nodeChance(k, r, n)), 1);
                    const mine: Thing = {
                      key: 'mine',
                      label: 'Your search',
                      seek: whole,
                      what: `is what you are looking for (${seekWords(seek)})`,
                    };
                    const where = s.other
                      ? `behind the other connections from ${home.name}`
                      : `on the ${sideName(s.dest)} side`;
                    const tipOf = (n: number) => (t: Thing, v: number) =>
                      `${pct(v)} chance that ${n === 1 && !s.other ? `the Tier 1 WH ${where}` : `at least one WH not scanned yet ${where}, from Tier 1 to Tier ${n},`} ${t.what}.\n<g>Tier ${n} = ${n} ${n === 1 ? 'wormhole' : 'wormholes'} from ${home.name}. Systems already scanned are not counted.</g>`;
                    const cols = (
                      <div key={s.dest} className={clsx(classes.Cols, mirror && classes.ColsMirror)}>
                        {TIERS.map(n => (
                          <div key={n} className={classes.Col}>
                            <div className={classes.ColHead}>Tier {n}</div>
                            {goal && <Rows things={[mine]} values={[value(whole, n)]} hot tip={tipOf(n)} />}
                            <div className={classes.Group}>Has a static to:</div>
                            <Rows
                              things={STATIC_THINGS}
                              values={STATIC_THINGS.map(t => value(t.seek, n))}
                              tip={tipOf(n)}
                            />
                            <div className={classes.Group}>Has the effect:</div>
                            <Rows
                              things={EFFECT_THINGS}
                              values={EFFECT_THINGS.map(t => value(t.seek, n))}
                              tip={tipOf(n)}
                            />
                            <div className={classes.Group}>Is shattered:</div>
                            <Rows things={SHAT_THINGS} values={SHAT_THINGS.map(t => value(t.seek, n))} tip={tipOf(n)} />
                          </div>
                        ))}
                      </div>
                    );
                    return s.other ? (
                      <div key={s.dest} className={classes.Side}>
                        <div className={classes.SideHead} style={{ paddingLeft: 8 + HOME_COL }}>
                          Other connections from {home.name}
                        </div>
                        {cols}
                      </div>
                    ) : (
                      cols
                    );
                  })}
                </div>
                <div className={classes.Note}>
                  Counts statics only: wandering wormholes and other people&apos;s wormholes make the real chances a
                  little higher. A chain is not followed through {K_SPACE.map(classWord).join(', ').toLowerCase()}.
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};

// the button in the wormhole map's top row (Alliance themes only); the window hangs off it
export const AllianceWhSearchButton = () => {
  const {
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const open = useWhSearchOpen();
  const homes = useWhHomes();
  const predict = useWhPredict();
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  const shared = homes.flatMap(h => h.shared.map(x => ({ h, x })));
  if (!isAlliance) return null;
  const tip = shared.length
    ? shared
        .map(({ h, x }) => `${h.name}: ${seekWords(x.seek)}${x.by ? `\nStarted by <b>${commsOrName(x.by)}</b>` : ''}`)
        .join('\n')
    : 'Looking for a type of system: which static to roll, and where to scan first';
  return (
    <>
      <button
        type="button"
        data-al-tip={tip}
        onClick={() => setWhSearchOpen(!open)}
        style={{ borderColor: shared.length ? '#4ade80' : undefined }}
        className={BTN + 'rounded whitespace-nowrap hover:bg-stone-800 cursor-pointer'}
      >
        <i className="pi pi-share-alt text-[12px]" />
        <span>Looking for</span>
      </button>
      {open && <Window />}
      {predict && <AllianceWhPredictMap predict={predict} />}
    </>
  );
};
