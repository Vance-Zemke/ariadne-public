// Alliance Map theme — route / destination lines on the region map (18 Oct 2026).
// EVE does NOT let apps read the route set in the game, so the map only knows a destination set THROUGH
// the region map (right-click → Waypoint → Set Destination). It works the routes out itself from the
// gates in alliance-kspace.json: "shortest" (fewest jumps) and "safest" (a jump into low-sec / null-sec
// costs 50, like the EVE Dash Map's route finder). Only your own route, kept in this browser.
import { useSyncExternalStore } from 'react';
import { KspaceData, secKind } from './allianceKspaceData';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import type { EndStation } from '@/hooks/Mapper/components/map/allianceDockDest.ts';

/** charEveId null = "All" pilots → the route starts from your main pilot (or the first one online) */
export type RouteDest = {
  dest: string;
  charEveId: string | null;
  setAt: number;
  /** set by "Create route": which route was set in EVE + the waypoints sent (list down the left side) */
  made?: { which: 'red' | 'blue'; wps: string[] };
  /** "All characters" (9 Nov 2026): the destination was set in EVE for these characters too, so clearing the
   * route clears it for every one of them */
  all?: string[];
  /** bug 147 (12 Nov 2026): the character has arrived; the route stays shown until Clear route is clicked */
  arrived?: boolean;
  /** 8 Dec 2026, "Add waypoint": where the route goes on to after `dest`, in order; the last one is the final
   * destination, and `dest` is then the first stop */
  later?: string[];
  /** when this route was first shown or set; going on to the next stop or adding a stop keeps it */
  rid?: number;
};

const KEY = 'alRegionMapRoute';
const read = (): RouteDest | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v.dest === 'string' ? (v as RouteDest) : null;
  } catch {
    return null;
  }
};
let current: RouteDest | null = read();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());

// the same route carries on (the same destination set again, or `carry` = its stops after dest): it keeps its stops
// and its start time; any other route starts fresh
const sameRoute = (dest: string, carry?: string[]) => {
  const keep = carry ?? (current && !current.arrived && current.dest === dest ? (current.later ?? []) : null);
  if (!keep) return { rid: Date.now() };
  return { rid: current?.rid ?? current?.setAt ?? Date.now(), ...(keep.length ? { later: keep } : {}) };
};
export const setRouteDest = (dest: string, charEveId: string | null, carry?: string[]) => {
  current = { dest, charEveId, setAt: Date.now(), ...sameRoute(dest, carry) };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // browser storage not available: the route is kept until the page is reloaded
  }
  emit();
};
/** "All characters": the route shown is one character's, the destination is set in EVE for all of these */
export const setRouteDestAll = (dest: string, charEveId: string, all: string[], carry?: string[]) => {
  current = { dest, charEveId, setAt: Date.now(), all, ...sameRoute(dest, carry) };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // browser storage not available: the route is kept until the page is reloaded
  }
  emit();
};
/** "Create route" worked: remember which route is now set in EVE and its waypoints */
export const setRouteMade = (which: 'red' | 'blue', wps: string[]) => {
  if (!current) return;
  current = { ...current, made: { which, wps } };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // browser storage not available: kept until the page is reloaded
  }
  emit();
};
/** bug 147: the character reached the destination: keep the route (parts FINISHED) instead of removing it */
export const setRouteArrived = () => {
  if (!current || current.arrived) return;
  current = { ...current, arrived: true };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // browser storage not available: kept until the page is reloaded
  }
  emit();
};
const storeLater = (later: string[]) => {
  if (!current) return;
  const rest = { ...current };
  delete rest.later;
  current = { ...rest, rid: current.rid ?? current.setAt, ...(later.length ? { later } : {}) };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // browser storage not available: kept until the page is reloaded
  }
  emit();
};
/** "Add waypoint, At end": the system becomes the new final destination; the route being flown stays as it is */
export const addStopAtEnd = (sys: string) => {
  if (!current || current.arrived) return;
  const later = current.later ?? [];
  if ((later.length ? later[later.length - 1] : current.dest) === sys) return;
  storeLater([...later, sys]);
};
/** puts a system into `later` at place k (the route being flown stays as it is) */
export const insertLater = (k: number, sys: string) => {
  if (!current || current.arrived) return;
  const later = [...(current.later ?? [])];
  later.splice(k, 0, sys);
  storeLater(later);
};
/** takes one system out of `later` (k = its place there) */
export const removeLater = (k: number) => {
  if (!current || current.arrived || !current.later?.length) return;
  storeLater(current.later.filter((_, i) => i !== k));
};
export const clearRouteDest = () => {
  if (!current) return;
  current = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to remove
  }
  emit();
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
export const useRouteDest = () => useSyncExternalStore(subscribe, () => current);
/** the route as it is right now (for code that runs after a wait) */
export const routeDestNow = () => current;
/** a waypoint was just reached: its message, for about 10 s, so the messages that follow can keep it on top */
let reachNote: { text: string; at: number } | null = null;
export const setReachNote = (text: string) => {
  reachNote = { text, at: Date.now() };
};
export const reachNoteNow = () => (reachNote && Date.now() - reachNote.at < 10000 ? reachNote.text : null);

// gate neighbours, built once per data file
const adjCache = new WeakMap<KspaceData, Map<string, string[]>>();
const adjOf = (data: KspaceData) => {
  let adj = adjCache.get(data);
  if (!adj) {
    adj = new Map();
    for (const [a, b] of data.gates) {
      const sa = String(a);
      const sb = String(b);
      if (!adj.has(sa)) adj.set(sa, []);
      if (!adj.has(sb)) adj.set(sb, []);
      adj.get(sa)!.push(sb);
      adj.get(sb)!.push(sa);
    }
    adjCache.set(data, adj);
  }
  return adj;
};

export const unsafeText = (u: { ls: number; ns: number }) =>
  [u.ls ? `${u.ls} low-sec` : '', u.ns ? `${u.ns} null-sec` : ''].filter(Boolean).join(', ');

/** true when a and b are joined by a gate in our data file (both are k-space systems we know) */
export const isGate = (data: KspaceData, a: string, b: string) => (adjOf(data).get(a) ?? []).includes(b);

/** from one system: the number of gate jumps to every other system, and which of them can be reached in that
 * number of jumps by more than one way (a tie) */
const reachOf = (data: KspaceData, from: string) => {
  const adj = adjOf(data);
  const dist = new Map<string, number>([[from, 0]]);
  const ways = new Map<string, number>([[from, 1]]);
  const queue = [from];
  for (let q = 0; q < queue.length; q += 1) {
    const u = queue[q];
    const du = dist.get(u)!;
    for (const v of adj.get(u) ?? []) {
      if (!data.systems[v]) continue;
      const dv = dist.get(v);
      if (dv == null) {
        dist.set(v, du + 1);
        ways.set(v, ways.get(u)!);
        queue.push(v);
      } else if (dv === du + 1) ways.set(v, Math.min(2, ways.get(v)! + ways.get(u)!));
    }
  }
  return { dist, ways };
};

/** Route strip (19 Oct 2026): the waypoints to send to EVE for a route that may go through wormholes.
 * EVE's autopilot only knows gates, so only the gate stretches are sent. Wormhole jumps are left to the pilot.
 * The start system itself is never sent.
 * (24 Nov 2026) EVE must fly exactly this route, also when several routes have the same number of jumps: from
 * the start (and then from each waypoint) the next waypoint is the furthest system of the route that EVE can
 * only reach this one way: the only route with the fewest jumps, with one kind of space in between (all
 * high-sec, all low-sec or all null-sec, so "Prefer Safer" in EVE has no cheaper way round). */
export const stripWaypoints = (data: KspaceData, path: string[]) => {
  const out: string[] = [];
  const add = (id: string) => {
    if (id !== path[0] && !out.includes(id)) out.push(id);
  };
  let i = 0;
  while (i < path.length) {
    if (!data.systems[path[i]]) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < path.length && data.systems[path[j + 1]] && isGate(data, path[j], path[j + 1])) j += 1;
    const stretch = path.slice(i, j + 1);
    if (stretch.length > 1) {
      const end = stretch.length - 1;
      let a = 0;
      while (a < end) {
        const { dist, ways } = reachOf(data, stretch[a]);
        let b = a + 1;
        while (
          b < end &&
          secKind(data.systems[stretch[b]][1]) === secKind(data.systems[stretch[a + 1]][1]) &&
          dist.get(stretch[b + 1]) === b + 1 - a &&
          ways.get(stretch[b + 1]) === 1
        )
          b += 1;
        add(stretch[b]);
        a = b;
      }
    } else if (i > 0) {
      add(stretch[0]);
    }
    i = j + 1;
  }
  return out;
};

/** one gate part of a route: wormhole jumps cut a route into parts, and EVE's autopilot can only be given one
 * part at a time (it plans by gates only, from where the character is now) (10 Nov 2026) */
export type StripPart = { from: string; to: string; path: string[]; wps: string[] };
export const stripParts = (data: KspaceData, path: string[]): StripPart[] => {
  const out: StripPart[] = [];
  let i = 0;
  while (i < path.length) {
    if (!data.systems[path[i]]) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < path.length && data.systems[path[j + 1]] && isGate(data, path[j], path[j + 1])) j += 1;
    if (j > i) {
      const stretch = path.slice(i, j + 1);
      out.push({
        from: stretch[0],
        to: stretch[stretch.length - 1],
        path: stretch,
        wps: stripWaypoints(data, stretch),
      });
    }
    i = j + 1;
  }
  return out;
};

/** change 18 (12 Nov 2026): the parts as the route strip SHOWS them: the gate parts (gi = their index in `parts`) and, between
 * them, the wormhole parts (gi = -1, jumped manually, nothing sent to EVE); several wormholes in a row = one part. s / e =
 * where the part starts / ends on `path` */
export type Danger = 'hs' | 'ls' | 'red';
export type ShowPart = { gi: number; from: string; to: string; path: string[]; s: number; e: number; danger: Danger };
/** the systems after the first (the start doesn't count) that are low-sec, null-sec or wormhole space */
export const badOf = (data: KspaceData, path: string[]) =>
  path.slice(1).filter(id => !data.systems[id] || secKind(data.systems[id][1]) !== 'hs');
/** how dangerous a system is, for the route warning: 5 = Pochven and Zarzakh, 4 = wormhole space, 3 = null-sec,
 * 2 = low-sec, 1 = high-sec */
const POCHVEN_REGION = 10000070;
const ZARZAKH = '30100000';
export const levelOf = (data: KspaceData, id: string): number => {
  const s = data.systems[id];
  if (id === ZARZAKH || (s && Number(s[2]) === POCHVEN_REGION)) return 5;
  if (!s) return 4;
  const k = secKind(s[1]);
  return k === 'ns' ? 3 : k === 'ls' ? 2 : 1;
};
/** the systems of ids that are more dangerous than the start system: only these make the route warning appear */
export const riskier = (data: KspaceData, start: string | null | undefined, ids: string[]) => {
  const lv = start != null ? levelOf(data, start) : 1;
  return ids.filter(id => levelOf(data, id) > lv);
};
/** green = only high-sec, orange = low-sec, red = null-sec or wormhole space (the start system doesn't count) */
export const dangerOf = (data: KspaceData, path: string[], wh = false): Danger => {
  if (wh) return 'red';
  const bad = badOf(data, path);
  if (bad.some(id => !data.systems[id] || secKind(data.systems[id][1]) === 'ns')) return 'red';
  return bad.length ? 'ls' : 'hs';
};
export const showParts = (data: KspaceData, path: string[], parts: StripPart[]): ShowPart[] => {
  const out: ShowPart[] = [];
  const wh = (s: number, e: number) => {
    const p = path.slice(s, e + 1);
    out.push({ gi: -1, from: p[0], to: p[p.length - 1], path: p, s, e, danger: 'red' });
  };
  let pos = 0;
  parts.forEach((p, gi) => {
    let s = path.indexOf(p.from, pos);
    if (s < 0) s = pos;
    if (s > pos) wh(pos, s);
    let e = path.indexOf(p.to, s);
    if (e < 0) e = s + p.path.length - 1;
    out.push({ gi, from: p.from, to: p.to, path: p.path, s, e, danger: dangerOf(data, p.path) });
    pos = e;
  });
  if (pos < path.length - 1) wh(pos, path.length - 1);
  return out;
};
/** the number a gate part has on screen (wormhole parts count too), 0 if not found */
export const partNo = (shown: ShowPart[], gi: number) => shown.findIndex(x => x.gi === gi) + 1;

/** after a part is sent, the character is watched; when it reaches the start of the next part, the
 * route strip offers that part. Kept outside the region map (it is rebuilt on every region change) and in this
 * browser, so it also survives a reload (10 Nov 2026) */
export type PartWatch = {
  charId: string;
  dest: string;
  parts: StripPart[];
  sent: number;
  /** who the last part was sent to (11 Nov 2026: "Sent to <name>" / "Sent to all characters") */
  to?: string[];
  /** change 8: the whole route (wormhole systems too) when the first part was sent */
  path?: string[];
  /** change 8: where on `path` the character was last seen (index) */
  at?: number;
  /** a route that starts with a wormhole part is remembered from the start (sent = -1): true = its gate parts are
   * only offered when the character arrives on them, never sent by themselves */
  hold?: boolean;
  /** set when the route was asked for again because the character left it: its parts count from 0 again, and
   * the part sent by itself on arrival must not be taken for one already sent */
  n?: number;
};

/** change 8: the whole route of a watch; older watches had no path, so their parts are joined */
export const watchPath = (w: PartWatch) => (w.path?.length ? w.path : w.parts.flatMap(p => p.path));

/** change 8: the part whose systems include loc (its last system doesn't count: nothing is left to fly), or -1 */
export const partOfLoc = (parts: StripPart[], loc: string | null | undefined) =>
  loc == null
    ? -1
    : parts.findIndex(p => {
        const k = p.path.indexOf(loc);
        return k >= 0 && k < p.path.length - 1;
      });

/** change 8: only the rest of a part, from loc to its end (the whole part when loc is its start or not on it) */
export const restOfPart = (data: KspaceData, part: StripPart, loc: string | null | undefined): StripPart => {
  const k = loc == null ? -1 : part.path.indexOf(loc);
  if (k <= 0 || k >= part.path.length - 1) return part;
  const path = part.path.slice(k);
  return { from: path[0], to: part.to, path, wps: stripWaypoints(data, path) };
};

/** change 10: a ready-to-send box closed with its cross (kept for this visit, also across region changes); keyed with
 * where the character is, so the box comes back after its next jump */
let closedBoxes: string[] = [];
const cbListeners = new Set<() => void>();
export const partBoxKey = (charId: string, dest: string, idx: number, loc: string | null) =>
  `${charId}|${dest}|${idx}|${loc ?? ''}`;
export const closePartBox = (key: string) => {
  if (closedBoxes.includes(key)) return;
  closedBoxes = [...closedBoxes, key];
  cbListeners.forEach(l => l());
};
const cbSubscribe = (f: () => void) => {
  cbListeners.add(f);
  return () => {
    cbListeners.delete(f);
  };
};
export const useClosedPartBoxes = () => useSyncExternalStore(cbSubscribe, () => closedBoxes);
const PW_KEY = 'alRegionMapPartWatch';
const readPw = (): PartWatch[] => {
  try {
    const v = JSON.parse(localStorage.getItem(PW_KEY) ?? '[]');
    return Array.isArray(v) ? (v as PartWatch[]) : [];
  } catch {
    return [];
  }
};
let pw: PartWatch[] = readPw();
const pwListeners = new Set<() => void>();
export const setPartWatches = (f: (ws: PartWatch[]) => PartWatch[]) => {
  const next = f(pw);
  if (next === pw) return;
  pw = next;
  try {
    localStorage.setItem(PW_KEY, JSON.stringify(pw));
  } catch {
    // browser storage not available: kept until the page is reloaded
  }
  pwListeners.forEach(l => l());
};
const pwSubscribe = (f: () => void) => {
  pwListeners.add(f);
  return () => {
    pwListeners.delete(f);
  };
};
export const usePartWatches = () => useSyncExternalStore(pwSubscribe, () => pw);

/** change 12 (12 Nov 2026): a later part was sent to EVE by itself (usePartArrival): the region map shows it in the
 * middle of the screen once it is open (within 60 s) */
export type AutoFlash = { text: string; at: number; ms?: number; good?: boolean };
let autoFlash: AutoFlash | null = null;
const afListeners = new Set<() => void>();
export const setAutoFlash = (text: string | null, ms?: number, good?: boolean) => {
  autoFlash = text ? { text, at: Date.now(), ms, good } : null;
  afListeners.forEach(l => l());
};
const afSubscribe = (f: () => void) => {
  afListeners.add(f);
  return () => {
    afListeners.delete(f);
  };
};
export const useAutoFlash = () => useSyncExternalStore(afSubscribe, () => autoFlash);

/** 17 Nov 2026: the route list's two actions ("Show route here" / "Set route now"), so a menu outside the route
 * list (the wormhole map's system menu) can start them; set by whichever route list is on screen */
export type RouteActions = {
  // 7 Dec 2026: station = the route ends at that station or structure (right-click it in the assets windows)
  planRoute: (dest: string, charId: string, station?: EndStation | null) => void;
  setRouteNow: (
    dest: string,
    who: CharacterTypeRaw[],
    followed?: string | null,
    station?: EndStation | null,
    carry?: string[],
  ) => void;
  // 8 Dec 2026, "Add waypoint": the character reached a stop / a new first stop / stop number i is taken off
  nextStop: () => void;
  stopFront: (sys: string) => void;
  stopBest: (sys: string) => void;
  stopEnd: (sys: string) => void;
  dropStop: (i: number) => void;
  // the destination is taken off the journey: the last waypoint becomes the destination
  dropEnd: () => void;
  // 7 Dec 2026: "Avoid system" changed the avoid list: a route that is SET is set again from where the character is
  redoRoute: () => void;
  // 28 Dec 2026: "Clear route" in the right-click menus does what the route list's own button does
  clearRoute: () => void;
};
let routeActions: RouteActions | null = null;
export const setRouteActions = (a: RouteActions | null) => {
  routeActions = a;
};
export const getRouteActions = () => routeActions;

/** 17 Nov 2026: the route as the wormhole map shows it: every step "a>b" of the route list's route and its colour
 * (red = shortest, blue = safest, as on the region map); a connection on the route gets a wide band behind it */
type WhRoute = { steps: Set<string>; kind: 'red' | 'blue' };
let whRoute: WhRoute | null = null;
const whListeners = new Set<() => void>();
export const setWhRoute = (path: string[] | null, kind: 'red' | 'blue') => {
  const steps = new Set<string>();
  for (let i = 0; path && i + 1 < path.length; i++) steps.add(`${path[i]}>${path[i + 1]}`);
  whRoute = steps.size ? { steps, kind } : null;
  whListeners.forEach(f => f());
};
const whSubscribe = (f: () => void) => {
  whListeners.add(f);
  return () => {
    whListeners.delete(f);
  };
};
/** is the connection between these two systems a step of the route (either way round)? its colour, or null */
export const useWhRouteKind = (a: string, b: string) =>
  useSyncExternalStore(whSubscribe, () =>
    whRoute && (whRoute.steps.has(`${a}>${b}`) || whRoute.steps.has(`${b}>${a}`)) ? whRoute.kind : null,
  );
/** which way the route goes along this connection: 1 = from a to b, -1 = from b to a, 0 = not on the route */
export const useWhRouteDir = (a: string, b: string): 1 | -1 | 0 =>
  useSyncExternalStore(whSubscribe, () =>
    !whRoute ? 0 : whRoute.steps.has(`${a}>${b}`) ? 1 : whRoute.steps.has(`${b}>${a}`) ? -1 : 0,
  );
