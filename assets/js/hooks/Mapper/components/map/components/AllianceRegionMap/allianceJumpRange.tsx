// Alliance Map theme - jump range on the region map (9 Dec 2026): the low-sec and null-sec systems a jump drive
// can reach from a picked system, or from one of your characters that sits in a jump capable ship.
// Range = the ship class's base range x (1 + 0.2 x Jump Drive Calibration level), straight line in light years.
// The positions are in /assets/alliance-jump-pos.json (light years), read the first time a range is shown.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { JUMP_SHIP_GROUPS } from '@/hooks/Mapper/components/mapRootContent/components/JumpPlanner/constants.ts';
import { HIDDEN_REGIONS, KspaceData, secKind, secShown } from './allianceKspaceData';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { getTargetMix, PreyRow, subscribeTargetMix, targetScoreOf, useKspaceStats } from './allianceRegionStats';
import { useAllianceAppearance } from '../../allianceAppearance';
import { useCynoBySystem } from './allianceCyno';
import { AllianceFatigueBlock, COVERT_FACTOR, fatigueTip, useAllianceFatigueHost, useFatigue } from './allianceFatigue';
import { FriendRow, FriendsDot } from './AllianceFriendsTip';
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
// one jump picked with "Add as next jump": from the start of the range to a system in range
type JumpHop = { from: string; to: string; ly: number };
type JumpState = {
  from: JumpFrom | null;
  /** the jumps picked one after the other (for the jump fatigue after each); the range is shown from the last */
  chain: JumpHop[];
  cls: string;
  jdc: number;
  jfc: number;
  jf: number;
  jfShip: string;
  /** "Don't cover systems": the window sits at the right edge and the whole-region view keeps clear of it */
  dock: boolean;
};
type JumpSaved = Omit<JumpState, 'from' | 'chain'>;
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
let state: JumpState = { from: null, chain: [], ...readSaved() };
const subs = new Set<() => void>();
const setState = (p: Partial<JumpState>) => {
  // a new start without picked jumps of its own forgets the jumps picked before
  state = { ...state, ...('from' in p && !('chain' in p) ? { chain: [] } : {}), ...p };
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

/**
 * 21 Dec 2026: the server saw one of your characters make a jump drive jump (to a cyno, or through a bridge).
 * A jump range shown from the system that character left moves to the system it is in now. Mounted in the top
 * bar, so it also works while the wormhole map is shown.
 */
export const useJumpRangeFollowsJump = () => {
  const {
    data: { userCharacters },
  } = useMapRootState();
  const mine = useRef(userCharacters);
  mine.current = userCharacters;
  useMapEventListener(ev => {
    if (ev.name !== Commands.allianceRegionPings) return;
    const j = (ev.data as { jump_drive?: { eve_id?: string; from?: string; to?: string } } | null)?.jump_drive;
    if (!j || !j.to || !(mine.current ?? []).includes(String(j.eve_id))) return;
    if (state.from?.kind === 'sys' && state.from.id === String(j.from))
      setState({ from: { kind: 'sys', id: String(j.to) } });
  });
};

// ---- fleet fuel: ship masses and what a fit adds (13 Dec 2026) ----
// /assets/alliance-ship-mass.json, from EVE's static data: mass = ship type -> kg with nothing fitted; blackOps,
// covert (ships that can take a covert bridge), t3 (Strategic Cruisers: only with one of covertSubs fitted);
// plates = armour plate type -> kg added; anchors = Higgs Anchor rig type -> percent added
type ShipMass = {
  blackOps: number[];
  covert: number[];
  t3: number[];
  covertSubs: number[];
  plates: Record<string, number>;
  anchors: Record<string, number>;
  mass: Record<string, number>;
};
// one friend's answer from the server: mods = the mass changing things fitted to the ship it flies
type FleetFit = { eve_id: string; mods?: number[]; state?: string };
// a covert bridge: isotopes = mass x this factor x the Black Ops' isotopes per light year x light years
const BRIDGE_MASS_FACTOR = 0.000000135;
const BRIDGE_BASE = 700;
// a conduit jump: a flat cost per light year, whatever goes along
const CONDUIT_PER_LY = 1000;
let shipMassLoading: Promise<ShipMass> | null = null;
let shipMassLoaded: ShipMass | null = null;
const loadShipMass = (): Promise<ShipMass> => {
  if (!shipMassLoading) {
    shipMassLoading = fetch('/assets/alliance-ship-mass.json')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<ShipMass>;
      })
      .then(d => {
        shipMassLoaded = d;
        return d;
      })
      .catch(e => {
        shipMassLoading = null;
        throw e;
      });
  }
  return shipMassLoading;
};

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
  /** the jumps picked one after the other */
  chain: JumpHop[];
  /** the ship types that count a quarter of a jump's light years for jump fatigue (null: not read yet) */
  quarter: Set<number> | null;
  /** the share of the light years that counts for a character without fatigue in a ship of the range's class */
  freshFactor: number;
  removeLastJump: () => void;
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
// mining ships and ratters killed in the systems in range (15 Dec 2026): the jump range window reads them with
// its numbers and keeps them here for the marks on the region map and the rollovers
let preyNow: Record<string, PreyRow[]> = {};
const preySubs = new Set<() => void>();
const setPrey = (p: Record<string, PreyRow[]>) => {
  preyNow = p;
  preySubs.forEach(f => f());
};
const subscribePrey = (f: () => void) => {
  preySubs.add(f);
  return () => {
    preySubs.delete(f);
  };
};
const getPrey = () => preyNow;
const PREY_FILL = '#fb7185';
const PREY_INK = '#4a0d18';
/** the rollover lines, each starting on a new line: "Miner died: Retriever, 4 mins ago" */
export const preyTip = (rows?: PreyRow[]) =>
  (rows ?? [])
    .map(
      ([at, kind, ship]) => `\n<o>${kind === 'M' ? 'Miner' : 'Ratter'} died:</o> ${ship ?? 'ship'}, {since:${at}} ago`,
    )
    .join('');

export const JumpRangeSign = ({
  w,
  h,
  origin,
  id,
}: {
  w: number;
  h: number;
  origin?: boolean;
  /** the system: a mining ship or ratter killed there in the last hour shows a coral circle with M or R */
  id?: string;
}) => {
  const prey = useSyncExternalStore(subscribePrey, getPrey)[id ?? ''];
  return (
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
      {!origin && prey?.length ? (
        <>
          <circle cx={w - 42} cy={15} r={8} fill={PREY_FILL} />
          <text x={w - 42} y={19.2} textAnchor="middle" fontSize={12} fontWeight={800} fill={PREY_INK}>
            {prey[0][1]}
          </text>
        </>
      ) : null}
    </g>
  );
};

/** the mass (kg) of the friends' ships that can take a covert bridge. fleetKey = "character:ship type,..." */
export const fleetBridge = (fleetKey: string, shipMass: ShipMass | null, fits: Record<string, number[]>) => {
  if (!fleetKey || !shipMass) return null;
  let kg = 0;
  let ships = 0;
  let noFit = 0;
  for (const part of fleetKey.split(',')) {
    const [eveId, type] = part.split(':');
    const typeId = Number(type);
    const hull = shipMass.mass[type];
    const mods = fits[eveId];
    // a Black Ops jumps by itself; a Strategic Cruiser can take the bridge only with a covert subsystem (it is
    // counted while its fit is not known)
    const can =
      !shipMass.blackOps.includes(typeId) &&
      (shipMass.covert.includes(typeId) ||
        (shipMass.t3.includes(typeId) && (!mods || mods.some(m => shipMass.covertSubs.includes(m)))));
    if (!can || hull == null) continue;
    ships++;
    if (!mods) {
      noFit++;
      kg += hull;
      continue;
    }
    let add = 0;
    let pct = 0;
    for (const m of mods) {
      add += shipMass.plates[m] ?? 0;
      pct += shipMass.anchors[m] ?? 0;
    }
    kg += (hull + add) * (1 + pct / 100);
  }
  return { kg, ships, noFit };
};

export const useAllianceJumpRange = (data: KspaceData | null): JumpRangeResult => {
  const st = useSyncExternalStore(subscribe, getState);
  const {
    data: { characters, userCharacters },
    storedSettings: { interfaceSettings },
    outCommand,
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

  // fleet fuel (13 Dec 2026), Black Ops only: what it costs to send the friends in the start system through a
  // covert bridge (each ship by its mass) or to take them along in a conduit jump (a flat cost).
  // fleetKey = "character:ship type" of every online tracked character in the start system
  const isBo = cls === 'Black Ops' && !note && !!originId;
  const fleetKey = useMemo(
    () =>
      isBo
        ? (characters ?? [])
            .filter(c => c.online && String(c.location?.solar_system_id) === originId && c.ship?.ship_type_id != null)
            .map(c => `${c.eve_id}:${c.ship!.ship_type_id}`)
            .sort()
            .join(',')
        : '',
    [characters, originId, isBo],
  );
  const [shipMass, setShipMass] = useState<ShipMass | null>(shipMassLoaded);
  useEffect(() => {
    let alive = true;
    if (active && !shipMass)
      void loadShipMass()
        .then(m => alive && setShipMass(m))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [active, shipMass]);
  // jump fatigue (13 Dec 2026): a Black Ops, and a covert ship taking its bridge, count a quarter of the light years
  const quarter = useMemo(
    () => (shipMass ? new Set([...shipMass.blackOps, ...shipMass.covert, ...shipMass.t3]) : null),
    [shipMass],
  );
  useAllianceFatigueHost(characters, outCommand, active);
  const fatigue = useFatigue(characters, quarter, active);
  const freshFactor = cls === 'Black Ops' ? COVERT_FACTOR : 1;
  const chainLys = useMemo(() => st.chain.map(h => h.ly), [st.chain]);
  // the fits, read by the server from EVE for the friends that gave the assets permission (nobody has to open
  // the Assets window); asked again every 5 minutes, sooner while a read is on its way
  const [fits, setFits] = useState<Record<string, number[]>>({});
  const outRef = useRef(outCommand);
  outRef.current = outCommand;
  useEffect(() => {
    if (!fleetKey) return;
    const ids = fleetKey.split(',').map(x => x.split(':')[0]);
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      // asked again by itself: an ask sent while the page loads gets no answer
      timer = setTimeout(ask, 15000);
      outRef
        .current({ type: OutCommand.getAllianceFleetFits, data: { character_eve_ids: ids } })
        .then(r => {
          if (!alive) return;
          const rows = (r as { fits?: FleetFit[] } | null)?.fits ?? [];
          const m: Record<string, number[]> = {};
          rows.forEach(f => {
            if (Array.isArray(f.mods)) m[f.eve_id] = f.mods;
          });
          setFits(m);
          clearTimeout(timer);
          timer = setTimeout(ask, rows.some(f => f.state === 'pending') ? 5000 : 300000);
        })
        .catch(() => undefined);
    };
    ask();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [fleetKey]);
  const bridge = useMemo(() => fleetBridge(fleetKey, shipMass, fits), [fleetKey, shipMass, fits]);
  const jfcMul = 1 - 0.1 * st.jfc;
  const fleetTip = useCallback(
    (ly: number) => {
      if (!isBo) return '';
      const n = (x: number) => Math.ceil(x).toLocaleString('en-US');
      const bridgeLine = !fleetKey
        ? '\n<y>Bridge:</y> no friends in the start system'
        : !bridge
          ? ''
          : bridge.ships === 0
            ? '\n<y>Bridge:</y> no ships to bridge in the start system'
            : `\n<y>Bridge (${bridge.ships} ${bridge.ships === 1 ? 'ship' : 'ships'}` +
              (bridge.noFit ? `, ${bridge.noFit} without fit` : '') +
              `):</y> ${n(bridge.kg * BRIDGE_MASS_FACTOR * BRIDGE_BASE * jfcMul * ly)} isotopes`;
      return bridgeLine + `\n<y>Conduit:</y> ${n(CONDUIT_PER_LY * ly)} isotopes`;
    },
    [isBo, fleetKey, bridge, jfcMul],
  );

  const cynoBySystem = useCynoBySystem(characters);
  const cynoTip = useCallback(
    (systemId: string) =>
      cynoBySystem.has(systemId) ? `\n<y>Cyno fitted:</y> <b>${cynoBySystem.get(systemId)!.join(', ')}</b>` : '',
    [cynoBySystem],
  );
  const prey = useSyncExternalStore(subscribePrey, getPrey);
  const tip = useCallback(
    (systemId: string) =>
      !active
        ? ''
        : systemId === originId
          ? '\n<hs>Jump range is shown from here</hs>' + cynoTip(systemId)
          : inRange.has(systemId)
            ? `\n<hs>In jump range:</hs> ${lyText(inRange.get(systemId)!)} light years from ${originName}` +
              (fuelMul > 0
                ? `\n<y>Jump fuel:</y> ${fuelOf(inRange.get(systemId)!).toLocaleString('en-US')} isotopes`
                : '') +
              fleetTip(inRange.get(systemId)!) +
              fatigueTip(fatigue, chainLys, inRange.get(systemId)!, freshFactor) +
              cynoTip(systemId) +
              preyTip(prey[systemId])
            : '\n<o>Not in jump range</o>',
    [active, originId, inRange, originName, fuelMul, fuelOf, fleetTip, cynoTip, fatigue, chainLys, freshFactor, prey],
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
        label: 'Add as next jump',
        icon: <JumpIcon className="p-menuitem-icon" />,
        className: menuClass,
        command: () =>
          originId &&
          setState({
            from: { kind: 'sys', id: String(systemId) },
            cls: cls ?? st.cls,
            chain: [...st.chain, { from: originId, to: String(systemId), ly: inRange.get(String(systemId)) ?? 0 }],
          }),
        visible: active && inRange.has(String(systemId)),
      },
      {
        label: 'Clear jump range',
        icon: PrimeIcons.TIMES,
        className: menuClass,
        command: () => setState({ from: null }),
        visible: active,
      },
    ],
    [menuClass, jdc, capable, active, originId, cls, st.cls, st.chain, inRange],
  );
  const removeLastJump = useCallback(() => {
    const last = st.chain[st.chain.length - 1];
    if (last) setState({ from: { kind: 'sys', id: last.from }, chain: st.chain.slice(0, -1) });
  }, [st.chain]);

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
    chain: st.chain,
    quarter,
    freshFactor,
    removeLastJump,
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
const WIN_W = 520;
const clampWin = (x: number, y: number) => ({
  x: Math.round(Math.max(0, Math.min(x, window.innerWidth - WIN_W))),
  y: Math.round(Math.max(0, Math.min(y, window.innerHeight - 60))),
});

export const AllianceJumpRangeWindow = ({
  jr,
  data,
  outCommand,
  onGo,
  onMenu,
  onRefit,
  friends,
}: {
  jr: JumpRangeResult;
  data: KspaceData | null;
  outCommand: OutCommandHandler;
  /** cross: a crosshair on that system (a system was clicked, not a region name) */
  onGo: (systemId: string, cross: boolean) => void;
  /** a right-click on a system of the list: the same menu as that system has on the region map */
  onMenu: (e: ReactMouseEvent, systemId: string, name: string) => void;
  /** the whole region again, clear of the window */
  onRefit: () => void;
  /** the online friends by system: a system of the list that holds some shows the friends mark */
  friends: Record<string, FriendRow[]>;
}) => {
  const [winPos, setWinPos] = useState(readWinPos);
  const dock = useSyncExternalStore(subscribe, getState).dock;
  const {
    data: { characters },
  } = useMapRootState();
  const fatigue = useFatigue(characters, jr.quarter, jr.active);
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
  const active = jr.active;
  useEffect(() => {
    setPrey((active && stats?.prey) || {});
  }, [active, stats]);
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
        {/* 14 Dec 2026, his wish: the tick box sits in the title bar to save a line */}
        <label className={classes.Tick} onPointerDown={e => e.stopPropagation()}>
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
        <span
          className={classes.X}
          onPointerDown={e => e.stopPropagation()}
          onClick={() => setState({ from: null })}
          data-al-tip="Clear jump range"
        >
          ✕
        </span>
      </div>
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
            {/* 14 Dec 2026, his wish: on the same line as the jump range */}
            <span className={classes.Label} style={{ width: 'auto', marginLeft: 28 }}>
              Systems in range:
            </span>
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
          <AllianceFatigueBlock
            fatigue={fatigue}
            hops={jr.chain}
            data={data}
            freshFactor={jr.freshFactor}
            freshLabel="A character with no fatigue"
            onRemoveLast={jr.removeLastJump}
          />
          <div className={classes.List}>
            {/* 14 Dec 2026, his wish: no wasted width - ONE grid for the whole list, so each column is as wide as
                its longest entry and both halves line up (left half of a region, then right half) */}
            <div className={classes.SysGrid}>
              {[1, 5].map(c => (
                <Fragment key={c}>
                  <span className={classes.HeadCell} style={{ gridColumn: c, gridRow: 1 }}>
                    System
                  </span>
                  <span className={classes.HeadNum} style={{ gridColumn: c + 1, gridRow: 1 }}>
                    Target
                    <br />
                    score
                  </span>
                  <span className={classes.HeadNum} style={{ gridColumn: c + 2, gridRow: 1 }}>
                    ly
                  </span>
                </Fragment>
              ))}
              {(() => {
                const cells: JSX.Element[] = [];
                let row = 2;
                for (const g of groups) {
                  cells.push(
                    <div
                      key={`r${g.region}`}
                      className={clsx(classes.Region, classes.RegionLink)}
                      style={{ gridColumn: '1 / -1', gridRow: row }}
                      onClick={() => onGo(g.list[0].id, false)}
                    >
                      {g.region} ({g.list.length} {g.list.length === 1 ? 'system' : 'systems'})
                    </div>,
                  );
                  row++;
                  const half = Math.ceil(g.list.length / 2);
                  g.list.forEach((s, i) => {
                    const right = i >= half;
                    cells.push(
                      <div
                        key={s.id}
                        className={classes.SysRow}
                        style={{
                          gridColumn: right ? '5 / span 3' : '1 / span 3',
                          gridRow: row + (right ? i - half : i),
                        }}
                        onClick={() => onGo(s.id, true)}
                        onContextMenu={e => onMenu(e, s.id, s.name)}
                      >
                        <span className={classes.SysName}>
                          {s.name} <span className={classes[secKind(s.sec)]}>{secShown(s.sec).toFixed(1)}</span>
                          {stats?.prey?.[s.id]?.length ? (
                            <span className={classes.Prey} data-al-tip={preyTip(stats.prey[s.id]).trim()}>
                              {stats.prey[s.id][0][1]}
                            </span>
                          ) : null}
                          {friends[s.id]?.length ? (
                            <FriendsDot
                              rows={friends[s.id]}
                              size={16}
                              style={{ position: 'absolute', left: -8, top: '50%', margin: '-8px 0 0 0' }}
                            />
                          ) : null}
                        </span>
                        <span className={classes.Num}>{s.score}</span>
                        <span className={classes.Num}>{s.ly.toFixed(2)}</span>
                      </div>,
                    );
                  });
                  row += half;
                }
                return cells;
              })()}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
