// Alliance Map theme - jump range on the region map (9 Dec 2026): the low-sec and null-sec systems a jump drive
// can reach from a picked system, or from one of your characters that sits in a jump capable ship.
// Range = the ship class's base range x (1 + 0.2 x Jump Drive Calibration level), straight line in light years.
// The positions are in /assets/alliance-jump-pos.json (light years), read the first time a range is shown.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { JUMP_SHIP_GROUPS } from '@/hooks/Mapper/components/mapRootContent/components/JumpPlanner/constants.ts';
import { HIDDEN_REGIONS, KspaceData, secKind, secShown } from './allianceKspaceData';
import { OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { getTargetMix, subscribeTargetMix, targetScoreOf, useKspaceStats } from './allianceRegionStats';
import { useAllianceAppearance } from '../../allianceAppearance';
import classes from './AllianceJumpRange.module.scss';

/** ship class -> range in light years with Jump Drive Calibration at level 0, and the isotopes used per light
 *  year with Jump Fuel Conservation at level 0 (a Jump Freighter's fuel depends on the ship, see JF_FUEL) */
export const JUMP_CLASSES: { label: string; base: number; fuel: number }[] = [
  { label: 'Black Ops', base: 4, fuel: 700 },
  { label: 'Jump Freighter', base: 5, fuel: 0 },
  { label: 'Capital Industrial Ship', base: 5, fuel: 4000 },
  { label: 'Dreadnought', base: 3.5, fuel: 3000 },
  { label: 'Carrier', base: 3.5, fuel: 3000 },
  { label: 'Force Auxiliary', base: 3.5, fuel: 3000 },
  { label: 'Command Carrier', base: 3.75, fuel: 3000 },
  { label: 'Lancer Dreadnought', base: 4, fuel: 3000 },
  { label: 'Supercarrier', base: 3, fuel: 3000 },
  { label: 'Titan', base: 3, fuel: 3000 },
];
const JF = 'Jump Freighter';
export const JF_FUEL: Record<string, number> = { Anshar: 9400, Ark: 8800, Nomad: 8200, Rhea: 10000 };
const FUEL = new Map(JUMP_CLASSES.map(c => [c.label, c.fuel]));
const LEVELS = [0, 1, 2, 3, 4, 5];
const BASE = new Map(JUMP_CLASSES.map(c => [c.label, c.base]));
// ship name -> its class, from the ship list of the Jump Planner
const CLASS_OF_SHIP = new Map<string, string>();
JUMP_SHIP_GROUPS.forEach(g => {
  if (BASE.has(g.label)) g.items.forEach(i => CLASS_OF_SHIP.set(i.value, g.label));
});
export const jumpClassOfShip = (shipName?: string | null) => (shipName ? CLASS_OF_SHIP.get(shipName) : undefined);
export const jumpRangeOf = (cls: string, jdc: number) => Math.round((BASE.get(cls) ?? 0) * (1 + 0.2 * jdc) * 100) / 100;
const lyText = (n: number) => String(Math.round(n * 100) / 100);

const POCHVEN = 10000070;
const ZARZAKH = '30100000';

// ---- the picked start, ship class and skill level (kept for the visit; class and level kept in this browser) ----
type JumpFrom = { kind: 'sys'; id: string } | { kind: 'char'; eveId: string };
type JumpState = {
  from: JumpFrom | null;
  cls: string;
  jdc: number;
  jfc: number;
  jf: number;
  jfShip: string;
  /** "Don't cover systems": the window sits at the right edge and the whole-region view keeps clear of it */
  dock: boolean;
};
type JumpSaved = Omit<JumpState, 'from'>;
const LS_KEY = 'alJumpRange';
const LS_POS = 'alJumpRangeWinPos';
const readSaved = (): JumpSaved => {
  const lvl = (x: unknown) => (LEVELS.includes(x as number) ? (x as number) : 5);
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_KEY) ?? 'null') ?? {};
    return {
      cls: BASE.has(v.cls) ? v.cls : 'Black Ops',
      jdc: lvl(v.jdc),
      jfc: lvl(v.jfc),
      jf: lvl(v.jf),
      jfShip: JF_FUEL[v.jfShip] ? v.jfShip : 'Anshar',
      dock: v.dock === true,
    };
  } catch {
    return { cls: 'Black Ops', jdc: 5, jfc: 5, jf: 5, jfShip: 'Anshar', dock: false };
  }
};
let state: JumpState = { from: null, ...readSaved() };
const subs = new Set<() => void>();
const setState = (p: Partial<JumpState>) => {
  state = { ...state, ...p };
  try {
    window.localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        cls: state.cls,
        jdc: state.jdc,
        jfc: state.jfc,
        jf: state.jf,
        jfShip: state.jfShip,
        dock: state.dock,
      }),
    );
  } catch {
    // not saved, still works for this visit
  }
  subs.forEach(f => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const getState = () => state;

// ---- the positions ----
type JumpPos = Record<string, [number, number, number]>;
let posLoading: Promise<JumpPos> | null = null;
let posLoaded: JumpPos | null = null;
const loadJumpPos = (): Promise<JumpPos> => {
  if (!posLoading) {
    posLoading = fetch('/assets/alliance-jump-pos.json')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<{ pos: JumpPos }>;
      })
      .then(d => {
        posLoaded = d.pos;
        return d.pos;
      })
      .catch(e => {
        posLoading = null;
        throw e;
      });
  }
  return posLoading;
};

/** every system a jump can END in that is within `range` light years of `origin`: system id -> light years */
export const systemsInJumpRange = (data: KspaceData, pos: JumpPos, origin: string, range: number) => {
  const out = new Map<string, number>();
  const o = pos[origin];
  if (!o || range <= 0) return out;
  const r2 = range * range;
  for (const id in data.systems) {
    if (id === origin || id === ZARZAKH) continue;
    const s = data.systems[id];
    if (s[2] === POCHVEN || HIDDEN_REGIONS.has(String(s[2])) || secKind(s[1]) === 'hs') continue;
    const p = pos[id];
    if (!p) continue;
    const dx = p[0] - o[0];
    const dy = p[1] - o[1];
    const dz = p[2] - o[2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 <= r2) out.set(id, Math.sqrt(d2));
  }
  return out;
};

export type JumpRangeResult = {
  active: boolean;
  /** the system the range is measured from (null: not known, e.g. the character is in wormhole space) */
  originId: string | null;
  originName: string;
  /** the character the range follows, when it follows one */
  charName: string | null;
  shipName: string | null;
  cls: string | null;
  jdc: number;
  jfc: number;
  jf: number;
  /** the Jump Freighter the fuel is worked out for */
  jfShip: string;
  /** isotopes for a jump of that many light years */
  fuelOf: (ly: number) => number;
  range: number;
  inRange: Map<string, number>;
  /** why nothing is marked, when the range can't be worked out */
  note: string | null;
  tip: (systemId: string) => string;
  rows: (systemId: string) => MenuItem[];
};

export const JumpIcon = ({ size = 15, className }: { size?: number; className?: string }) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 20 20"
    style={{ flex: 'none', verticalAlign: 'middle', overflow: 'visible' }}
    aria-hidden
  >
    <circle cx={10} cy={10} r={8} fill="none" stroke="currentColor" strokeWidth={1.6} strokeDasharray="3 2.2" />
    <circle cx={10} cy={10} r={2.4} fill="currentColor" />
  </svg>
);

// the mark on a system of the region map: a violet line just inside the box edge (dashes = in range, solid = the start)
// 9 Dec 2026: a 3 px line, a little lighter than the first violet, with a violet wash over the system; the start
// has a solid line and a glow that fades away from the system
const VIOLET = '#cf9dff';
const VIOLET_FILL = '#e3c9ff';
// the start of the jump range: violet cross-hatching over the system (lines both ways), under its solid violet line
const JumpHatch = ({ w, h }: { w: number; h: number }) => (
  <>
    <defs>
      <pattern id="alJumpHatch" width={9} height={9} patternUnits="userSpaceOnUse">
        <path d="M 0 0 L 9 9 M 9 0 L 0 9" stroke={VIOLET} strokeWidth={1.9} fill="none" />
      </pattern>
    </defs>
    <rect x={3.5} y={3.5} width={w - 7} height={h - 7} rx={3.5} fill="url(#alJumpHatch)" opacity={0.75} />
  </>
);
export const JumpRangeSign = ({ w, h, origin }: { w: number; h: number; origin?: boolean }) => (
  <g style={{ pointerEvents: 'none' }}>
    <rect
      x={3.5}
      y={3.5}
      width={w - 7}
      height={h - 7}
      rx={3.5}
      fill={VIOLET_FILL}
      fillOpacity={origin ? 0.36 : 0.26}
      stroke={VIOLET}
      strokeWidth={origin ? 3.5 : 3}
      strokeDasharray={origin ? undefined : '8 5'}
    />
    {origin && <JumpHatch w={w} h={h} />}
  </g>
);

export const useAllianceJumpRange = (data: KspaceData | null): JumpRangeResult => {
  const st = useSyncExternalStore(subscribe, getState);
  const {
    data: { characters, userCharacters },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const [pos, setPos] = useState<JumpPos | null>(posLoaded);
  const active = !!st.from;
  useEffect(() => {
    let alive = true;
    if (active && !pos)
      void loadJumpPos()
        .then(p => alive && setPos(p))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [active, pos]);

  // your own online characters that sit in a jump capable ship
  const capable = useMemo(
    () =>
      (characters ?? []).filter(
        c => (userCharacters ?? []).includes(c.eve_id) && c.online && !!jumpClassOfShip(c.ship?.ship_type_info?.name),
      ),
    [characters, userCharacters],
  );
  const char =
    st.from?.kind === 'char' ? (characters ?? []).find(c => c.eve_id === (st.from as { eveId: string }).eveId) : null;
  const charSys = char?.location?.solar_system_id != null ? String(char.location.solar_system_id) : null;
  const charShip = char?.ship?.ship_type_info?.name ?? null;
  const charCls = jumpClassOfShip(charShip) ?? null;

  let originId: string | null = null;
  let cls: string | null = st.cls;
  let note: string | null = null;
  if (st.from?.kind === 'sys') originId = st.from.id;
  else if (st.from?.kind === 'char') {
    cls = charCls;
    if (!char || !char.online) note = `${char?.name ?? 'This character'} is not online`;
    else if (!charCls) note = `${char.name} is not in a jump capable ship`;
    else if (!charSys || !data?.systems[charSys]) note = `${char.name} is not in k-space`;
    else originId = charSys;
  }
  const range = cls ? jumpRangeOf(cls, st.jdc) : 0;
  const inRange = useMemo(
    () =>
      data && pos && originId && !note ? systemsInJumpRange(data, pos, originId, range) : new Map<string, number>(),
    [data, pos, originId, range, note],
  );
  const originName = (originId && data?.systems[originId]?.[0]) || '';
  // isotopes for a jump: light years x the ship's fuel per light year, less 10% per level of Jump Fuel Conservation
  // (and of Jump Freighters, for a Jump Freighter); Jump Drive Economizer modules are not counted
  const isJf = cls === JF;
  const jfShip = isJf && st.from?.kind === 'char' ? (charShip ?? '') : st.jfShip;
  const perLy = !cls ? 0 : isJf ? (JF_FUEL[jfShip] ?? 0) : (FUEL.get(cls) ?? 0);
  const fuelMul = perLy * (1 - 0.1 * st.jfc) * (isJf ? 1 - 0.1 * st.jf : 1);
  const fuelOf = useCallback((ly: number) => Math.ceil(ly * fuelMul), [fuelMul]);

  const tip = useCallback(
    (systemId: string) =>
      !active
        ? ''
        : systemId === originId
          ? '\n<o>Jump range is shown from here</o>'
          : inRange.has(systemId)
            ? `\n<o>In jump range: ${lyText(inRange.get(systemId)!)} light years from ${originName}</o>` +
              (fuelMul > 0
                ? `\n<o>Jump fuel: ${fuelOf(inRange.get(systemId)!).toLocaleString('en-US')} isotopes</o>`
                : '')
            : '',
    [active, originId, inRange, originName, fuelMul, fuelOf],
  );

  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  const menuClass = dark ? classes.MenuJumpDark : classes.MenuJumpLight;
  const jdc = st.jdc;
  const rows = useCallback(
    (systemId: string): MenuItem[] => [
      {
        label: 'Show jump range from here',
        icon: <JumpIcon className="p-menuitem-icon" />,
        className: menuClass,
        items: JUMP_CLASSES.map(c => ({
          label: `${c.label} (${lyText(jumpRangeOf(c.label, jdc))} light years)`,
          command: () => setState({ from: { kind: 'sys', id: String(systemId) }, cls: c.label }),
        })),
      },
      capable.length
        ? {
            label: 'Show jump range from character',
            icon: <JumpIcon className="p-menuitem-icon" />,
            className: menuClass,
            items: capable.map(c => {
              const ship = c.ship?.ship_type_info?.name ?? '';
              return {
                label: `${c.name} (${ship}, ${jumpClassOfShip(ship)})`,
                command: () => setState({ from: { kind: 'char', eveId: c.eve_id } }),
              };
            }),
          }
        : {
            label: 'Jump range from character: none are in a jump capable ship',
            icon: <JumpIcon className="p-menuitem-icon" />,
            disabled: true,
          },
      {
        label: 'Clear jump range',
        icon: PrimeIcons.TIMES,
        className: menuClass,
        command: () => setState({ from: null }),
        visible: active,
      },
    ],
    [menuClass, jdc, capable, active],
  );

  return {
    active,
    originId,
    originName,
    charName: st.from?.kind === 'char' ? (char?.name ?? null) : null,
    shipName: st.from?.kind === 'char' ? charShip : null,
    cls,
    jdc,
    jfc: st.jfc,
    jf: st.jf,
    jfShip,
    fuelOf,
    range,
    inRange,
    note,
    tip,
    rows,
  };
};

// ---- the small window: what the range is from, the ship class, the skill level, every system in range by region ----
const readWinPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_POS) ?? 'null');
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? v : null;
  } catch {
    return null;
  }
};
const WIN_W = 540;
const clampWin = (x: number, y: number) => ({
  x: Math.round(Math.max(0, Math.min(x, window.innerWidth - WIN_W))),
  y: Math.round(Math.max(0, Math.min(y, window.innerHeight - 60))),
});

export const AllianceJumpRangeWindow = ({
  jr,
  data,
  outCommand,
  onGo,
  onRefit,
}: {
  jr: JumpRangeResult;
  data: KspaceData | null;
  outCommand: OutCommandHandler;
  /** cross: a crosshair on that system (a system was clicked, not a region name) */
  onGo: (systemId: string, cross: boolean) => void;
  /** the whole region again, clear of the window */
  onRefit: () => void;
}) => {
  const [winPos, setWinPos] = useState(readWinPos);
  const dock = useSyncExternalStore(subscribe, getState).dock;
  const refitRef = useRef(onRefit);
  refitRef.current = onRefit;
  const wasActive = useRef(jr.active);
  useEffect(() => {
    const opened = jr.active && !wasActive.current;
    // 10 Dec 2026, his wish: clearing the jump range (the menu row or the cross) goes back to the whole region
    const closed = !jr.active && wasActive.current;
    wasActive.current = jr.active;
    if (!closed && (!opened || !dock)) return;
    const t = setTimeout(() => refitRef.current(), 80);
    return () => clearTimeout(t);
  }, [jr.active, dock]);
  const ref = useRef<HTMLDivElement>(null);
  const startDrag = (e: ReactPointerEvent) => {
    if (e.button !== 0 || dock) return;
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let last: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      last = clampWin(ev.clientX - dx, ev.clientY - dy);
      setWinPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        if (last) window.localStorage.setItem(LS_POS, JSON.stringify(last));
      } catch {
        // the place is kept for this visit only
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // the last hour's rats, kills and jumps of every system in range, for the target score
  const rangeIds = useMemo(() => [...jr.inRange.keys()].sort(), [jr.inRange]);
  const stats = useKspaceStats(outCommand, rangeIds);
  const scoreSet = useAllianceAppearance(); // the target score's numbers: the list follows them
  const scoreMix = useSyncExternalStore(subscribeTargetMix, getTargetMix); // and the mixer's marker
  // every system in range, grouped by region, the best target score first (then the nearest); the region with
  // the best system first
  const groups = useMemo(() => {
    if (!data) return [];
    const by = new Map<number, { id: string; name: string; sec: number; ly: number; score: number }[]>();
    jr.inRange.forEach((ly, id) => {
      const s = data.systems[id];
      if (!s) return;
      if (!by.has(s[2])) by.set(s[2], []);
      by.get(s[2])!.push({ id, name: s[0], sec: s[1], ly, score: targetScoreOf(stats, id) });
    });
    return [...by.entries()]
      .map(([region, list]) => ({
        region: data.regions[String(region)] ?? String(region),
        list: list.sort((a, b) => b.score - a.score || a.ly - b.ly),
      }))
      .sort((a, b) => b.list[0].score - a.list[0].score || a.list[0].ly - b.list[0].ly);
  }, [data, jr.inRange, stats, scoreSet, scoreMix]);
  if (!jr.active) return null;
  const fromInfo = jr.originId ? data?.systems[jr.originId] : undefined;
  const fromRegion = fromInfo ? (data?.regions[String(fromInfo[2])] ?? '') : '';
  const pos = winPos ? clampWin(winPos.x, winPos.y) : null;
  const from = jr.charName ?? jr.originName;
  return (
    <div
      ref={ref}
      className={clsx(classes.Win, dock && classes.Docked, 'fixed z-[50]')}
      style={
        dock
          ? { right: 8, top: 56 }
          : pos
            ? { left: pos.x, top: pos.y }
            : { left: `calc(50% - ${WIN_W / 2}px)`, top: '25vh' }
      }
      data-al-fit-dock={dock ? true : undefined}
      onPointerDown={e => e.stopPropagation()}
      onContextMenu={e => e.stopPropagation()}
    >
      <div className={classes.Head} onPointerDown={startDrag}>
        {/* 10 Dec 2026, his wish: the name in the title goes back to the start system too */}
        <span>
          Jump range from{' '}
          <span
            className={classes.RegionLink}
            onPointerDown={e => e.stopPropagation()}
            onClick={() => jr.originId && onGo(jr.originId, true)}
          >
            {from}
          </span>
        </span>
        <span
          className={classes.X}
          onPointerDown={e => e.stopPropagation()}
          onClick={() => setState({ from: null })}
          data-al-tip="Clear jump range"
        >
          ✕
        </span>
      </div>
      <label className={classes.Tick}>
        <input
          type="checkbox"
          checked={dock}
          onChange={e => {
            setState({ dock: e.target.checked });
            setTimeout(onRefit, 80);
          }}
        />
        Don&apos;t cover systems
      </label>
      <div className={classes.Row}>
        <span className={classes.Label}>Ship class:</span>
        {jr.charName ? (
          <span>{jr.cls ? `${jr.shipName} (${jr.cls})` : (jr.shipName ?? 'not known')}</span>
        ) : (
          <select className={classes.Select} value={jr.cls ?? ''} onChange={e => setState({ cls: e.target.value })}>
            {JUMP_CLASSES.map(c => (
              <option key={c.label} value={c.label}>
                {c.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {jr.charName && jr.originName && (
        <div className={classes.Row}>
          <span className={classes.Label}>Character is in:</span>
          <span>{jr.originName}</span>
        </div>
      )}
      {jr.cls === JF && !jr.charName && (
        <div className={classes.Row}>
          <span className={classes.Label}>Jump Freighter:</span>
          <select className={classes.Select} value={jr.jfShip} onChange={e => setState({ jfShip: e.target.value })}>
            {Object.keys(JF_FUEL).map(s => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}
      {(
        [
          ['Jump Drive Calibration level:', 'jdc', true],
          ['Jump Fuel Conservation level:', 'jfc', true],
          ['Jump Freighters level:', 'jf', jr.cls === JF],
        ] as const
      ).map(
        ([label, key, show]) =>
          show && (
            <div key={key} className={classes.Row}>
              <span className={classes.Label}>{label}</span>
              <select
                className={classes.Select}
                value={jr[key]}
                onChange={e => setState({ [key]: Number(e.target.value) })}
              >
                {LEVELS.map(l => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          ),
      )}
      {jr.note ? (
        <div className={classes.Note}>{jr.note}</div>
      ) : (
        <>
          <div className={classes.Row}>
            <span className={classes.Label}>Jump range:</span>
            <span>{lyText(jr.range)} light years</span>
          </div>
          <div className={classes.Row}>
            <span className={classes.Label}>Systems in range:</span>
            <span>{jr.inRange.size}</span>
          </div>
          {(groups.length > 0 || fromRegion) && (
            <div className={classes.Regions}>
              {/* 10 Dec 2026, his wording: "Regions in range from (SYSTEM) in (REGION) are:" on the line above the
                  region names; the system goes to its region and marks it, the region name goes to the region */}
              <span className={classes.Label}>
                {jr.originId && fromRegion ? (
                  <>
                    Regions in range from{' '}
                    <span className={classes.RegionLink} onClick={() => onGo(jr.originId!, true)}>
                      {jr.originName}
                    </span>{' '}
                    in{' '}
                    <span className={classes.RegionLink} onClick={() => onGo(jr.originId!, false)}>
                      {fromRegion}
                    </span>{' '}
                    are:
                  </>
                ) : (
                  'Regions in range:'
                )}
              </span>
              {groups.length === 0 && <span>none</span>}
              {groups.map(g => (
                <span key={g.region} className={classes.RegionLink} onClick={() => onGo(g.list[0].id, false)}>
                  {g.region}
                </span>
              ))}
            </div>
          )}
          <div className={classes.List}>
            <div className={classes.ListHead}>
              <span>System</span>
              <span className={classes.Nums}>
                <span>Target score</span>
                <span>Light years</span>
              </span>
              <span>System</span>
              <span className={classes.Nums}>
                <span>Target score</span>
                <span>Light years</span>
              </span>
            </div>
            {groups.map(g => (
              <div key={g.region}>
                <div className={clsx(classes.Region, classes.RegionLink)} onClick={() => onGo(g.list[0].id, false)}>
                  {g.region} ({g.list.length} {g.list.length === 1 ? 'system' : 'systems'})
                </div>
                <div className={classes.SysCols}>
                  {g.list.map(s => (
                    <div key={s.id} className={classes.Sys} onClick={() => onGo(s.id, true)}>
                      <span>
                        {s.name} <span className={classes[secKind(s.sec)]}>{secShown(s.sec).toFixed(1)}</span>
                      </span>
                      <span className={classes.Nums}>
                        <span>{s.score}</span>
                        <span>{s.ly.toFixed(2)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
