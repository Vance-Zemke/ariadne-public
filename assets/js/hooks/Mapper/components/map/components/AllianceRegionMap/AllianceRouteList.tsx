import {
  dockDest,
  dockLastWp,
  endStationFor,
  getEndStation,
  setEndStation,
} from '@/hooks/Mapper/components/map/allianceDockDest.ts';
import type { EndStation } from '@/hooks/Mapper/components/map/allianceDockDest.ts';
// Alliance Map theme - the route list (16 Nov 2026): the planned route down the left side, its parts, the
// low-sec / null-sec warning box and the sending to EVE. Lifted out of the region map (AllianceRegionMap.tsx) so
// the wormhole map can show the same list; every text and look is as it was there.
// The map that shows it hands over: the k-space data, its centre message (flashMe), its right-click menu
// (showMenu) and which character is followed (followedId).
// AllianceRouteListHost.tsx shows the list on the wormhole map, while the region map is closed.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode, RefObject } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import clsx from 'clsx';
import { WORMHOLE_CLASS_STYLES } from '@/hooks/Mapper/components/map/constants';
import { stormPills, stormTip, useStorms } from '../AllianceStorms/allianceStorms';
import { AllianceStormIcon } from '../AllianceStorms/AllianceStormIcon';
import { WdButton } from '@/hooks/Mapper/components/ui-kit';
import { getBackgroundClass, getShapeClass } from '@/hooks/Mapper/components/map/helpers';
import { isKnownSpace } from '@/hooks/Mapper/components/map/helpers/isKnownSpace';
import { isPochvenSpace } from '@/hooks/Mapper/components/map/helpers/isPochvenSpace';
import { SystemStaticInfoShort } from '@/hooks/Mapper/types/routes';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import { readShortest, useStripRoute, writeShortest } from './allianceRouteStrip';
import { KspaceData, secKind, secShown } from './allianceKspaceData';
import { useKspaceStats, zkillUrl } from './allianceRegionStats';
import { killsListAttrs } from '../AllianceKills/AllianceRouteKillsHover';
import classes from './AllianceRegionMap.module.scss';
import { useAllianceWhRouteMenu } from './allianceWhRouteMenu';
import { parseEnds } from '../AllianceEnds/allianceEnds';
import { fmtSince } from '../AllianceEnds/AllianceConnectionEnds';
import { gateIso, gateMarkKey, useGateMarks } from './allianceGateMarks';
import { usePublicHoles } from './allianceRegionPublic';
import { useWhSigCodes } from '../AllianceWhArrows/allianceWhArrows';
import {
  RouteDest,
  clearRouteDest,
  badOf,
  levelOf,
  riskier,
  closePartBox,
  Danger,
  dangerOf,
  isGate,
  partNo,
  showParts,
  partBoxKey,
  partOfLoc,
  restOfPart,
  setAutoFlash,
  setRouteActions,
  getRouteActions,
  addStopAtEnd,
  routeDestNow,
  reachNoteNow,
  setRouteDest,
  setRouteDestAll,
  setRouteMade,
  removeLater,
  insertLater,
  setWhRoute,
  setPartWatches,
  StripPart,
  stripParts,
  stripWaypoints,
  unsafeText,
  useAutoFlash,
  useClosedPartBoxes,
  usePartWatches,
  useRouteDest,
  watchPath,
} from './allianceRoute';
import { AllianceAvoidList, useAvoidOnlyThisRoute } from './allianceAvoid';
import { useLaterLegs } from './allianceStops';
import { playBubblePing } from '../../alliancePing';

const readLS = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeLS = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    // browser storage not available: the choice just isn't remembered
  }
};

// which characters have had something sent to EVE for the route to `dest` (kept in this browser, like the part
// watches): a character in wormhole space that never got anything needs no "clear it in the game" line
const SENT_KEY = 'alRegionMapRouteSent';
const readSent = (): { dest: string; ids: string[] } | null => {
  try {
    const v = JSON.parse(readLS(SENT_KEY) ?? 'null');
    return v && typeof v.dest === 'string' && Array.isArray(v.ids) ? v : null;
  } catch {
    return null;
  }
};
// the route list draws itself again when this record changes (only one route list is ever on screen)
let sentListener: (() => void) | null = null;
const markSent = (dest: string | null | undefined, ids: string[]) => {
  if (!dest) return;
  const cur = readSent();
  const old = cur && cur.dest === dest ? cur.ids : [];
  writeLS(SENT_KEY, JSON.stringify({ dest, ids: [...new Set([...old, ...ids])] }));
  sentListener?.();
};
const forgetSent = () => {
  writeLS(SENT_KEY, 'null');
  sentListener?.();
};
export const LAST_PILOT_KEY = 'alRegionMapLastPilot'; // the pilot last picked for a route (19 Oct 2026)
const SKIP_WARN_KEY = 'alRegionMapSkipWarn'; // "Skip low-sec / null-sec warning" tick box ('1' = ticked)
export const STRIP_W = 270; // route strip down the left side (19 Oct 2026; 30 px wider for the eyes, 16 Nov 2026)
const CONFIRM_LIST = 12; // low/null-sec systems listed in the route warning, then "and N more"
// 9 Nov 2026: the hover of the clear button after "All characters"
const ALL_CLEAR_TIP =
  "Removes this route and clears it in EVE for every character\n<g>Each one's EVE destination becomes the system it is in</g>\n<g>Characters in a wormhole: clear it in the game</g>";
type RouteInfo = {
  destName: string;
  pilotName: string;
  pilotId?: string;
  msg?: string;
};

// route strip: what a row's shape + colour mean (Wanderer's route shapes and colours; 19 Oct 2026)
const shapeTip = (s: SystemStaticInfoShort) => {
  const shape = getShapeClass(s.system_class, s.triglavian_invasion_status);
  if (isPochvenSpace(s.system_class)) return 'Triangle = Pochven';
  if (shape === 'wd-route-system-shape-triangle')
    return `Triangle = k-space under Triglavian or EDENCOM invasion\nColour = security ${s.security}`;
  if (shape === 'wd-route-system-shape-circle')
    return `Circle = wormhole system\nColour = wormhole class ${s.class_title}`;
  if (isKnownSpace(s.system_class)) return `Square = k-space system\nColour = security ${s.security}`;
  return `Square = ${s.class_title}`;
};

// k-space system ids are below 31000000 (wormhole systems start at 31000000)
export const inKspace = (id: number | string | null | undefined) => id != null && Number(id) < 31000000;

// route lines (18 Oct 2026): which of your pilots the route starts from — the one it was set
// for, or (set for "All") your main pilot / the first of your pilots online
export const routePilotOf = (
  route: RouteDest,
  characters: CharacterTypeRaw[] | undefined,
  userCharacters: string[] | undefined,
  main: string | null | undefined,
) => {
  const mine = (characters ?? []).filter(c => (userCharacters ?? []).includes(c.eve_id));
  if (route.charEveId) return mine.find(c => c.eve_id === route.charEveId) ?? null;
  const online = mine.filter(c => c.online && c.location?.solar_system_id != null);
  // pilots in k-space first: one sitting in a wormhole can't start a gate route (18 Oct 2026)
  const kspace = online.filter(c => inKspace(c.location?.solar_system_id));
  const pick = (list: CharacterTypeRaw[]) => list.find(c => c.eve_id === main) ?? list[0];
  return pick(kspace) ?? pick(online) ?? null;
};

// change 14 + 16 + 18 (12 Nov 2026): one warning for the whole trip: a line for every part from the one being sent (its
// rest, for one character) to the end, wormhole parts too; the start system of a part doesn't count
const partLinesOf = (data: KspaceData, path: string[], parts: StripPart[], idx: number, eff: StripPart) => {
  const shown = showParts(data, path, parts);
  const k0 = Math.max(
    0,
    shown.findIndex(x => x.gi === idx),
  );
  const lines = shown.slice(k0).map((x, k) => {
    const p = k === 0 && x.gi >= 0 ? eff.path : x.path;
    return {
      n: k0 + k + 1,
      gi: x.gi,
      path: p,
      bad: badOf(data, p),
      danger: k === 0 && x.gi >= 0 ? dangerOf(data, p) : x.danger,
    };
  });
  return { lines, total: shown.length };
};
type ConfirmSys = { id: string; text: string; kind: ReturnType<typeof secKind> };
type ConfirmLine = { n: number | null; gi: number; path: string[]; bad: string[]; more: number; danger: Danger };

// a bubble reported on a step of the route: on the connection (or gate) from a to b, at its end in sys
type RouteBubble = { key: string; a: string; b: string; sys: string; at: string; by?: string };
// the bubbles already warned about in the middle of the screen (kept across the two maps' copies of the list)
let bubWarned: { dest: string | null; keys: Set<string> } = { dest: null, keys: new Set() };
// when a route was last set: the blue NEXT box flashes and glints 3 times when it next appears (within 10 s)
let nextGlintAt = 0;
// when a jump last moved the NEXT box on to its next step (a shorter flash), and the step it showed before
let nextStepAt = 0;
let lastNextKey: string | null = null;
// the first step of the route as the box showed it (labelled "First", every later one "Next")
let firstNextKey: string | null = null;
let lastNextDest: string | null = null;
// the destination last started with "Set route now": only a route that is SET animates the box; a route that is
// only shown ("Show route here") shows the box without any animation
let routeSetDest: string | null = null;

const PART_COUNT_WORDS: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six' };

type RouteListOpts = {
  data: KspaceData | null;
  /** a short message in the middle of the screen (good = the bigger green one, 'bad' = the red warning) */
  flashMe: (text: string, ms?: number, good?: boolean | 'bad') => void;
  /** opens the map's right-click menu with these rows */
  showMenu: (e: ReactMouseEvent, items: MenuItem[]) => void;
  /** the character "Follow character" follows, or null when it is unticked */
  followedId: () => string | null;
  /** shows this k-space system on the region map, marked like a search pick */
  showSystem: (id: string) => void;
  /** shows this system on the wormhole map */
  showWhSystem: (id: string) => void;
};
type StripProps = {
  stripRef: RefObject<HTMLDivElement>;
  stats: ReturnType<typeof useKspaceStats>;
  rsOpen: boolean;
  showRs: (on: boolean) => void;
};

export const useAllianceRouteList = ({
  data,
  flashMe: flashRaw,
  showMenu,
  followedId,
  showSystem,
  showWhSystem,
}: RouteListOpts) => {
  // a waypoint was just reached: its message stays as the first lines of the messages that follow it
  // quietSend: the rest of the journey is being sent again because a waypoint was reached: that send says nothing
  const quietSend = useRef(0);
  const flashMe: RouteListOpts['flashMe'] = (text, ms, good) => {
    if (Date.now() < quietSend.current) {
      if (text === 'Finding the route…') return;
      if (text.startsWith('Follow the instructions in the blue box.')) {
        quietSend.current = 0;
        return;
      }
    }
    const r = reachNoteNow();
    if (r && !text.startsWith(r)) flashRaw(`${r}\n${text}`, ms, good ?? true);
    else flashRaw(text, ms, good);
  };
  const {
    data: { characters, userCharacters, mainCharacterEveId, connections, systems: mapSystems },
    storedSettings: { settingsRoutes, settingsRoutesUpdate, interfaceSettings: menuIfs },
    outCommand,
  } = useMapRootState();
  // the menu is drawn outside the map's theme box, so the colours come from the theme setting
  const followingClass =
    menuIfs.theme === AvailableThemes.allianceDark ? classes.MenuFollowingDark : classes.MenuFollowingLight;
  const menuSendClass = menuIfs.theme === AvailableThemes.allianceDark ? classes.MenuSendDark : classes.MenuSendLight;
  // the planned route: destination + which pilot (the route strip asks Wanderer's route service for the route itself)
  const routeDest = useRouteDest();
  // 8 Dec 2026: "Avoid system" is for this route only
  useAvoidOnlyThisRoute();
  // a route to ANOTHER destination starts with nothing avoided: emptied here, before the new route is asked for
  const avoidOnlyFor = (dest: string) => {
    if (routeDest && !routeDest.arrived && routeDest.dest === dest) return;
    settingsRoutesUpdate(p => (p.avoid?.length ? { ...p, avoid: [] } : p));
  };
  const route = useMemo((): RouteInfo | null => {
    if (!routeDest || !data) return null;
    const pilot = routePilotOf(routeDest, characters, userCharacters, mainCharacterEveId);
    const base = {
      destName: data.systems[routeDest.dest]?.[0] ?? '',
      pilotName: pilot?.name ?? '',
      pilotId: pilot?.eve_id,
    };
    if (!pilot) return { ...base, msg: 'none of your characters are online' };
    const from = pilot.online ? pilot.location?.solar_system_id : null;
    if (from == null) return { ...base, msg: `${pilot.name} is offline` };
    return base;
  }, [routeDest, data, characters, userCharacters, mainCharacterEveId]);

  // route strip (19 Oct 2026): ONE route from Wanderer's route service — also from a wormhole, through the
  // map's wormholes, with the pilot's Wanderer Routes window settings; "Show shortest" ticked = shortest, else safest
  const [shortest, setShortestState] = useState(readShortest);
  const setShortest = (on: boolean) => {
    setShortestState(on);
    writeShortest(on);
  };
  const stripFrom = useMemo(() => {
    if (!routeDest) return null;
    const p = routePilotOf(routeDest, characters, userCharacters, mainCharacterEveId);
    const sys = p?.online ? p.location?.solar_system_id : null;
    return sys != null ? String(sys) : null;
  }, [routeDest, characters, userCharacters, mainCharacterEveId]);
  // the map's wormholes: a new / closed hole or a changed lifetime, mass or size asks for the route again
  const connKey = useMemo(
    () =>
      (connections ?? [])
        .map(c => `${c.id}:${c.time_status}:${c.mass_status}:${c.ship_size_type}`)
        .sort()
        .join(','),
    [connections],
  );
  // bug 147: an arrived route asks for no route any more (no lines on the map); the parts stay listed, all FINISHED
  const strip = useStripRoute(
    outCommand,
    stripFrom,
    routeDest && !routeDest.arrived ? routeDest.dest : null,
    settingsRoutes,
    shortest,
    connKey,
  );
  const stripPath = strip.route?.path;
  // 8 Dec 2026, "Add waypoint": the rest of the journey after the stop the route is going to now. The route list,
  // the lines on both maps and the kills show the whole journey; everything sent to EVE is still only stripPath
  const laterLegs = useLaterLegs(shortest, connKey);
  const laterIds = useMemo(() => {
    const out: string[] = [];
    for (const leg of laterLegs.legs) {
      if (!leg.path) break;
      out.push(...leg.path.slice(1));
    }
    return out;
  }, [laterLegs.legs]);
  // the waypoints EVE gets for each later part ("+" in the list): only while everything up to there is gates
  const laterWps = useMemo(() => {
    const out: Set<string>[] = [];
    let ok = !!stripPath && !!data && stripPath.every((s, i) => i === 0 || isGate(data, stripPath[i - 1], s));
    for (const leg of laterLegs.legs) {
      const p = leg.path;
      ok = ok && !!data && !!p && p.every((s, i) => !!data.systems[s] && (i === 0 || isGate(data, p[i - 1], s)));
      out.push(new Set(ok && data && p ? stripWaypoints(data, p) : []));
    }
    return out;
  }, [laterLegs.legs, data, stripPath]);
  const wholePath = useMemo(
    () => (stripPath && laterIds.length ? [...stripPath, ...laterIds] : stripPath),
    [stripPath, laterIds],
  );
  // what "Set route in EVE" sends: the gate parts only (EVE's autopilot can't fly through wormholes)
  const stripWps = useMemo(() => (stripPath && data ? stripWaypoints(data, stripPath) : []), [stripPath, data]);
  // 10 Nov 2026: wormhole jumps cut the route into gate parts; with 2 or more, the route is sent to EVE one part
  // at a time (EVE's autopilot plans by gates only, from where the character is now)
  const stripPartsNow = useMemo(() => (stripPath && data ? stripParts(data, stripPath) : []), [stripPath, data]);
  // 11 Nov 2026: does the strip's route cross a wormhole anywhere (Thera, a chain)? Then it is shown in parts even
  // when only one gate part is left (e.g. from the system just before the wormhole)
  const stripCrossesWh = useMemo(
    () => !!stripPath && !!data && stripPath.some((s, i) => i > 0 && !isGate(data, stripPath[i - 1], s)),
    [stripPath, data],
  );
  // after a part is sent, the map watches that character; when it reaches the start of the next part a box
  // offers that part (nothing is sent until it is clicked)
  const partWatch = usePartWatches();
  const [, bumpSent] = useState(0);
  useEffect(() => {
    sentListener = () => bumpSent(x => x + 1);
    return () => {
      sentListener = null;
    };
  }, []);
  const setPartWatch = setPartWatches;
  // 11 Nov 2026: after a part is sent, the strip keeps the parts as they were then (same numbers, sent ones
  // marked) until the next part is sent, so jumping along the route doesn't renumber or hide them
  const stripWatch = useMemo(
    () => partWatch.find(w => w.charId === route?.pilotId && w.dest === routeDest?.dest),
    [partWatch, route?.pilotId, routeDest?.dest],
  );
  const stripPartList = stripWatch ? stripWatch.parts : stripPartsNow;
  // 11 Nov 2026: every part of this route has been sent
  const stripAllSent = !!stripWatch && !stripWatch.parts[stripWatch.sent + 1];
  // 17 Nov 2026: also a route of wormhole jumps only (to a wormhole system next door): one red part, nothing for EVE
  const stripMulti = !!stripWatch || stripPartsNow.length >= 2 || stripCrossesWh;
  // path = the whole route (wormhole systems too); eff = the part (or its rest) actually sent; away = the characters
  // not on the part (change 7)
  const [partAsk, setPartAsk] = useState<{
    chars: string[];
    parts: StripPart[];
    idx: number;
    path: string[];
    eff?: StripPart;
    away?: string[];
    /** the warning came straight from "Set route now": its Cancel also takes the route off the map again */
    now?: boolean;
  } | null>(null);
  const charName = (id: string) => (characters ?? []).find(c => c.eve_id === id)?.name ?? id;
  // bug 140: part 1 was sent by "Set route now": say so in the middle of the screen once it is sent (60 s)
  const nowFlashFor = useRef<{ charId: string; at: number } | null>(null);
  // change 8: the system a character is in now (online only), as text
  const locOf = (id: string) => {
    const c = (characters ?? []).find(x => x.eve_id === id);
    const l = c?.online ? c.location?.solar_system_id : null;
    return l != null ? String(l) : null;
  };
  // change 8 + 10: the route-in-parts state of the strip's own character
  const closedBoxes = useClosedPartBoxes();
  const stripWPath = useMemo(() => (stripWatch ? watchPath(stripWatch) : (stripPath ?? [])), [stripWatch, stripPath]);
  // a route that starts with a wormhole part sends nothing at the start, so nothing kept its parts: they were worked
  // out again after every jump and the wormhole part dropped off the list once it was flown. Now such a route is
  // remembered from its first answer (sent = -1, hold = its gate parts are only offered); while the character is
  // still at the start and nothing is sent, it follows the route asked for (e.g. shorter / safer changed)
  const stripDestId = routeDest && !routeDest.arrived ? routeDest.dest : null;
  const stripRouteFrom = strip.route?.from;
  const stripRouteTo = strip.route?.to;
  useEffect(() => {
    const charId = route?.pilotId;
    if (!stripDestId || !charId || !stripPath || stripFrom == null || strip.loading) return;
    if (stripRouteFrom !== stripFrom || stripRouteTo !== stripDestId || stripPath[0] !== stripFrom) return;
    const old = stripWatch ? watchPath(stripWatch) : null;
    // the character left the remembered route (a wrong wormhole or a wrong gate): the remembered route is replaced
    // by the one asked for from where the character is now; nothing of the new one counts as sent, so its first
    // gate part is offered again, or sent again by itself, as the old route was set
    const off = !!old && !old.includes(stripFrom);
    if (stripWatch && old && !off && (stripWatch.sent >= 0 || old[0] !== stripFrom || old.join() === stripPath.join()))
      return;
    const whFirst = stripCrossesWh && stripPartsNow.length > 0 && partOfLoc(stripPartsNow, stripFrom) !== 0;
    if (!whFirst && !(off && stripPartsNow.length > 0)) {
      if (stripWatch) setPartWatches(ws => ws.filter(w => !(w.charId === charId && w.dest === stripDestId)));
      return;
    }
    const hold = !stripWatch || !!stripWatch.hold;
    const to = stripWatch?.to ?? [charId];
    setPartWatches(ws => [
      ...ws.filter(w => w.charId !== charId),
      {
        charId,
        dest: stripDestId,
        parts: stripPartsNow,
        sent: -1,
        to,
        path: stripPath,
        at: 0,
        ...(hold ? { hold } : {}),
        ...(off ? { n: Date.now() } : stripWatch?.n ? { n: stripWatch.n } : {}),
      },
    ]);
  }, [
    stripDestId,
    route?.pilotId,
    stripPath,
    stripFrom,
    strip.loading,
    stripRouteFrom,
    stripRouteTo,
    stripWatch,
    stripCrossesWh,
    stripPartsNow,
  ]);
  const hasDest = !!routeDest;
  const stripOnIdx = partOfLoc(stripPartList, stripFrom);
  // the part the character is on and that can be sent now (not yet sent, its box not closed with the cross)
  const stripReadyIdx =
    stripOnIdx >= 0 &&
    (!stripWatch || stripOnIdx > stripWatch.sent) &&
    route?.pilotId &&
    routeDest &&
    !closedBoxes.includes(partBoxKey(route.pilotId, routeDest.dest, stripOnIdx, stripFrom))
      ? stripOnIdx
      : -1;
  const stripLiveAt = stripFrom != null ? stripWPath.indexOf(stripFrom) : -1;
  // 17 Nov 2026: the wormhole map marks the connections this route goes through
  // 10 Dec 2026: only from where the character is now. A route in parts keeps its whole path (`watchPath`), so
  // the band stayed on the connections already flown ("the red route remains behind")
  useEffect(() => {
    const ahead = stripLiveAt > 0 ? stripWPath.slice(stripLiveAt) : stripWPath;
    setWhRoute(hasDest ? [...ahead, ...laterIds] : null, shortest ? 'red' : 'blue');
  }, [hasDest, stripWPath, stripLiveAt, laterIds, shortest]);
  // where on the route the character is (or was last seen), only once a part has been sent
  const stripAt = stripWatch ? (stripLiveAt >= 0 ? stripLiveAt : (stripWatch.at ?? -1)) : -1;
  const stripSpans = stripPartList.map(p => ({ s: stripWPath.indexOf(p.from), e: stripWPath.indexOf(p.to) }));
  // the orange "In progress" line: the next system on the route. On a part = at the bottom of that part's box;
  // at a hole or in wormhole space (top) = 12 Nov 2026: BETWEEN the boxes, above the NEXT part (picked B)
  const stripProg = (() => {
    if (!stripWatch || stripLiveAt < 0 || stripLiveAt >= stripWPath.length - 1 || !data) return null;
    const here = stripWPath[stripLiveAt];
    const next = stripWPath[stripLiveAt + 1];
    const gate = !!data.systems[here] && !!data.systems[next] && isGate(data, here, next);
    let idx = stripSpans.findIndex(sp => sp.s >= 0 && sp.s <= stripLiveAt && stripLiveAt < sp.e);
    const top = idx < 0;
    if (top) idx = stripSpans.findIndex(sp => sp.s > stripLiveAt);
    if (idx < 0 && !top) return null;
    return { next, gate, idx, top };
  })();
  // change 18 (12 Nov 2026): the parts as shown: gate parts + wormhole parts, each with its danger colour
  const stripShow = useMemo(
    () => (data ? showParts(data, stripWPath, stripPartList) : []),
    [data, stripWPath, stripPartList],
  );
  // low-sec / null-sec systems on the strip's route (after the start)
  const stripBad = useMemo(
    () =>
      stripPath && data
        ? riskier(
            data,
            stripPath[0],
            stripPath.slice(1).filter(id => data.systems[id] && secKind(data.systems[id][1]) !== 'hs'),
          )
        : [],
    [stripPath, data],
  );
  const [stripNote, setStripNote] = useState<ReactNode>(null);
  const [aboutRoutes, setAboutRoutes] = useState(false); // "About routes in EVE" box (9 Nov 2026)
  const stripNoteTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(stripNoteTimer.current), []);
  // a wormhole system's name: from the route strip's own route, then Wanderer's static info, Thera by its id
  const sysName = (id: string) =>
    data?.systems[id]?.[0] ??
    strip.route?.statics[id]?.solar_system_name ??
    getSystemStaticInfo(id)?.solar_system_name ??
    (id === '31000005' ? 'Thera' : id);
  // change 11 (11 Nov 2026): a k-space system name with its security number after it, in the route list's colour
  // (route-in-parts texts only); wormhole systems get no number; plain = the number in the text's own colour
  const secName = (id: string | null | undefined, plain = false) => {
    if (!id) return '?';
    const s = data?.systems[id];
    // a wormhole system: its name from the route strip's own route (Wanderer's static info only knows systems
    // loaded before; 11 Nov 2026 "jump into 31000005"), Thera by its id as a last resort
    if (!s)
      return (
        strip.route?.statics[id]?.solar_system_name ??
        getSystemStaticInfo(id)?.solar_system_name ??
        (id === '31000005' ? 'Thera' : id)
      );
    const kind = secKind(s[1]);
    return (
      <>
        {s[0]}
        {'\u00a0'}
        <span
          className={
            plain ? undefined : kind === 'hs' ? classes.TextHs : kind === 'ls' ? classes.TextLs : classes.TextNs
          }
        >
          {secShown(s[1]).toFixed(1)}
        </span>
      </>
    );
  };
  // 18 Nov 2026: a name in the list is a link: a k-space system opens on the region map, a wormhole system is
  // shown on the wormhole map
  const goSys = (id: string) => {
    if (data?.systems[id]) showSystem(id);
    else if ((mapSystems ?? []).some(s => String(s.id) === id)) showWhSystem(id);
    else flashMe(`${sysName(id)} is not on the wormhole map`, 2500);
  };
  const goTip = (id: string) =>
    `<g>Shows ${sysName(id)} on the ${data?.systems[id] ? 'region map' : 'wormhole map'}</g>`;
  // 8 Dec 2026: storms on the systems of the route (the same data and "Show storms" tick box as the maps)
  const storms = useStorms(outCommand);
  // 8 Dec 2026: a wormhole system's class in the map's own class colour ("C3"); nothing for a k-space system
  const whClassOf = (id: string) => {
    const st = strip.route?.statics[id];
    if (!st || isKnownSpace(st.system_class) || !st.class_title) return null;
    const css = WORMHOLE_CLASS_STYLES[String(st.system_class)] ?? '';
    return { title: st.class_title, color: css.startsWith('eve-wh-type-color-') ? `var(--${css})` : undefined };
  };
  const linkName = (id: string) => (
    <span
      className={classes.SysLink}
      onClick={e => {
        e.stopPropagation();
        goSys(id);
      }}
      data-al-tip={goTip(id)}
    >
      {secName(id)}
    </span>
  );
  // 18 Nov 2026: the bubbles reported on the route ahead of the character: on the two ends of a wormhole
  // connection (saved with the connection) and of a gate (the region map's gate marks)
  const gateMarks = useGateMarks(outCommand);
  const routeBubbles: RouteBubble[] = [];
  if (routeDest && !routeDest.arrived)
    for (let i = Math.max(0, stripLiveAt); i < stripWPath.length - 1; i++) {
      const a = stripWPath[i];
      const b = stripWPath[i + 1];
      const conn = (connections ?? []).find(
        c => (c.source === a && c.target === b) || (c.source === b && c.target === a),
      );
      const ends = conn ? parseEnds(conn.custom_info).ends : null;
      for (const sys of [a, b]) {
        if (conn && ends?.bubbles[sys])
          routeBubbles.push({
            key: `w|${conn.id}|${sys}`,
            a,
            b,
            sys,
            at: ends.bubbles[sys],
            by: ends.bubbledBy?.[sys],
          });
        const mark = gateMarks.get(gateMarkKey(a, b, sys));
        if (mark?.bub)
          routeBubbles.push({
            key: `g|${gateMarkKey(a, b, sys)}`,
            a,
            b,
            sys,
            at: gateIso(mark.bub.at),
            by: mark.bub.by || undefined,
          });
      }
    }
  const bubKey = routeBubbles.map(x => x.key).join(',');
  // a warning in the middle of the screen: when a route is planned or set through a bubble, and when a new
  // bubble is reported on it
  const bubDest = routeDest?.dest ?? null;
  useEffect(() => {
    if (bubWarned.dest !== bubDest) bubWarned = { dest: bubDest, keys: new Set() };
    // the route is not loaded yet (the list has just opened on the other map): nothing is known, so nothing is
    // forgotten either, or the same bubble would be warned about again on every change of map
    if (bubDest && !stripWPath.length) return;
    const fresh = routeBubbles.filter(x => !bubWarned.keys.has(x.key));
    bubWarned.keys = new Set(routeBubbles.map(x => x.key));
    if (!fresh.length) return;
    const lines = ['!BUBBLED! on your route'];
    for (const x of fresh.slice(0, 3)) {
      lines.push(
        `Bubble in ${sysName(x.sys)} on the ${sysName(x.sys === x.a ? x.b : x.a)} ${x.key.startsWith('g|') ? 'gate' : 'connection'}`,
      );
      lines.push(`reported ${fmtSince(x.at)} ago${x.by ? ` by ${x.by}` : ''}`);
    }
    if (fresh.length > 3) lines.push(`and ${fresh.length - 3} more, see the route list`);
    flashMe(lines.join('\n'), 8000, 'bad');
    playBubblePing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubKey, bubDest, stripWPath.length]);
  // 18 Nov 2026: the signature to jump through from system a into system b: EVE Scout's for a Thera / Turnur hole,
  // else the signature on this map that is linked to b
  const publicHoles = usePublicHoles(outCommand);
  const whSigCodes = useWhSigCodes();
  const sigFor = (a: string | null | undefined, b: string | null | undefined): string => {
    if (!a || !b) return '';
    for (const h of publicHoles) {
      if (h.hub === b && h.other === a && h.other_sig) return h.other_sig;
      if (h.hub === a && h.other === b && h.hub_sig) return h.hub_sig;
    }
    return whSigCodes[`${a}|${b}`] ?? '';
  };
  // 18 Nov 2026: the next step of the route, always shown at the top of the list
  const nextStep =
    routeDest && !routeDest.arrived && data && stripPath && stripPath.length > 1 && stripPath[0] === stripFrom
      ? {
          id: stripPath[1],
          gate:
            !!data.systems[stripPath[0]] && !!data.systems[stripPath[1]] && isGate(data, stripPath[0], stripPath[1]),
        }
      : null;
  // a jump (or a splash) moved the NEXT box on to a new step: it flashes again, half as long as after a route is set
  // only once the route asked for is the one answered (not the old route still on screen for a moment)
  const nextKey = nextStep && stripRouteTo === routeDest?.dest ? `${stripFrom}>${nextStep.id}` : null;
  if (routeDest && routeDest.dest !== lastNextDest) {
    lastNextDest = routeDest.dest;
    lastNextKey = null;
    firstNextKey = null;
  }
  // set = started with "Set route now", or something of it has been sent to EVE (or is sent by itself on arrival)
  const routeIsSet =
    !!routeDest &&
    (routeSetDest === routeDest.dest ||
      !!routeDest.made ||
      !!routeDest.all?.length ||
      (!!stripWatch && !stripWatch.hold));
  if (!routeDest) {
    lastNextDest = null;
    lastNextKey = null;
    firstNextKey = null;
  } else if (nextKey && nextKey !== lastNextKey) {
    if (lastNextKey && routeIsSet) nextStepAt = Date.now();
    if (!lastNextKey) firstNextKey = nextKey;
    lastNextKey = nextKey;
  }
  const nextIsFirst = !!nextKey && nextKey === firstNextKey && (!stripWatch || stripLiveAt <= 0);
  // "Clear route": remove our lines; if this route was set in EVE, also clear it there. EVE gives apps no "clear
  // route" command, so the destination is set to the pilot's current system with "clear other waypoints" on
  // (idea, 18 Oct 2026). The server never says whether EVE accepted it, so the note only says it was sent.
  const clearRoute = async () => {
    // 9 Nov 2026: a destination set for ALL characters is cleared for every one of them (each to its own system)
    const all = routeDest?.all;
    if (all?.length) {
      const got = readSent();
      const gotIds = got && got.dest === routeDest?.dest ? got.ids : [];
      forgetSent();
      clearRouteDest();
      const mine = (characters ?? []).filter(c => all.includes(c.eve_id));
      const inK = mine.filter(c => c.location?.solar_system_id != null && inKspace(c.location.solar_system_id));
      // in a wormhole and nothing was ever sent to EVE for this route: nothing to clear there, so nothing to say
      const inWh = mine.filter(c => !inK.includes(c) && gotIds.includes(c.eve_id));
      if (!inK.length && !inWh.length) return;
      let sent = 0;
      for (const c of inK) {
        try {
          await outCommand({
            type: OutCommand.setAutopilotWaypoint,
            data: {
              character_eve_ids: [c.eve_id],
              add_to_beginning: false,
              clear_other_waypoints: true,
              destination_id: String(c.location?.solar_system_id),
            },
          });
          sent++;
        } catch {
          // counted as not sent
        }
      }
      const lines = [`Sent to EVE: route cleared for ${sent} of ${inK.length + inWh.length} characters`];
      if (inWh.length)
        lines.push(`In a wormhole, so not cleared (clear these in the game): ${inWh.map(c => c.name).join(', ')}`);
      flashMe(lines.join('\n'), 5000);
      return;
    }
    const made = routeDest?.made;
    const pilotId = route?.pilotId;
    const here = (characters ?? []).find(c => c.eve_id === pilotId)?.location?.solar_system_id;
    clearRouteDest();
    if (!made || !pilotId) return;
    if (here == null || !inKspace(here)) {
      // EVE can't set a destination in a wormhole, so the route in EVE stays (19 Oct 2026)
      flashMe('Route removed here. In a wormhole EVE can not be cleared: clear the route in the game');
      return;
    }
    try {
      await outCommand({
        type: OutCommand.setAutopilotWaypoint,
        data: {
          character_eve_ids: [pilotId],
          add_to_beginning: false,
          clear_other_waypoints: true,
          destination_id: String(here),
        },
      });
      flashMe('Sent to EVE: route cleared');
    } catch {
      flashMe('Could not send "clear route" to EVE');
    }
  };
  // a route through low-sec / null-sec asks first, in big letters mid-screen (18 Oct 2026)
  const [confirmWhich, setConfirmWhich] = useState<'strip' | 'part' | 'away' | 'auto' | null>(null);
  const confirmOpen = useRef(false);
  confirmOpen.current = confirmWhich != null;
  useEffect(() => setConfirmWhich(null), [routeDest]);
  const [skipWarn, setSkipWarnState] = useState(() => readLS(SKIP_WARN_KEY) === '1');
  const setSkipWarn = (on: boolean) => {
    setSkipWarnState(on);
    writeLS(SKIP_WARN_KEY, on ? '1' : '0');
  };
  // route strip: "Set route in EVE" sends the gate parts as waypoints (the first one replaces the old route in EVE)
  const sendStrip = async () => {
    const wps = stripWps;
    const pilotId = route?.pilotId;
    if (!wps.length || !pilotId) return;
    const note = (t: string) => {
      setStripNote(t);
      clearTimeout(stripNoteTimer.current);
      stripNoteTimer.current = setTimeout(() => setStripNote(null), 8000);
    };
    note('Sending the route to EVE…');
    try {
      for (let i = 0; i < wps.length; i++) {
        await outCommand({
          type: OutCommand.setAutopilotWaypoint,
          data: {
            character_eve_ids: [pilotId],
            add_to_beginning: false,
            clear_other_waypoints: i === 0,
            destination_id: dockLastWp(wps, i, stripDestId),
          },
        });
      }
      await sendLaterToEve([pilotId]);
      setRouteMade(shortest ? 'red' : 'blue', wps);
      note(
        `Sent to EVE: ${wps.map(sysName).join(', ')}. Now and then EVE may fly a slightly different way between waypoints (rare)`,
      );
    } catch {
      note('Could not send the route to EVE');
    }
  };
  const askStrip = () => {
    if (!stripWps.length) return;
    if (stripBad.length && !skipWarn) setConfirmWhich('strip');
    else sendStrip();
  };
  // 10 Nov 2026: send ONE gate part of the route to EVE for these characters (it replaces their EVE route)
  const partNote = (t: ReactNode) => {
    setStripNote(t);
    clearTimeout(stripNoteTimer.current);
    stripNoteTimer.current = setTimeout(() => setStripNote(null), 10000);
  };
  const sendPart = async (chars: string[], parts: StripPart[], idx: number, path: string[]) => {
    const part = parts[idx];
    const dest = routeDest?.dest;
    if (!part || !chars.length || !dest || !data) return;
    // change 8: a character already along the part gets only the rest of it, from where it is
    const groups = new Map<string, { sub: StripPart; ids: string[] }>();
    for (const c of chars) {
      const sub = restOfPart(data, part, locOf(c));
      const g = groups.get(sub.from);
      if (g) g.ids.push(c);
      else groups.set(sub.from, { sub, ids: [c] });
    }
    const list = [...groups.values()].filter(g => g.sub.wps.length);
    if (!list.length) return;
    const shown = showParts(data, path, parts);
    const no = partNo(shown, idx);
    const many = shown.length > 1;
    partNote(many ? `Sending part ${no} to EVE…` : 'Sending to EVE…');
    if ((!stripWatch || stripWatch.hold) && Date.now() - nextGlintAt > 10000) nextGlintAt = Date.now();
    try {
      for (const g of list) {
        for (let i = 0; i < g.sub.wps.length; i++) {
          await outCommand({
            type: OutCommand.setAutopilotWaypoint,
            data: {
              character_eve_ids: g.ids,
              add_to_beginning: false,
              clear_other_waypoints: i === 0,
              destination_id: dockLastWp(g.sub.wps, i, dest),
            },
          });
        }
      }
      markSent(dest, chars);
      setPartWatch(ws => [
        ...ws.filter(w => !chars.includes(w.charId)),
        // 11 Nov 2026: kept after the LAST part too, so the strip shows every part as sent (no "Set route in EVE")
        ...chars.map(c => {
          const l = locOf(c);
          const k = l ? path.indexOf(l) : -1;
          return { charId: c, dest, parts, sent: idx, to: chars, path, ...(k >= 0 ? { at: k } : {}) };
        }),
      ]);
      const names = chars.map(charName).join(', ');
      const nf = nowFlashFor.current;
      if (nf && idx === 0 && chars.includes(nf.charId) && Date.now() - nf.at < 60000) {
        nowFlashFor.current = null;
        flashMe(
          `Follow the instructions in the blue box.\n${many ? `Part ${no}` : 'The route'} is sent to ${names}.`,
          6000,
        );
      }
      const from = list.length === 1 ? list[0].sub.from : part.from;
      partNote(
        <>
          {many ? `Part ${no} of ${shown.length} sent` : 'Sent'} to EVE for {names}: {secName(from)} to{' '}
          {secName(part.to)}
        </>,
      );
    } catch {
      partNote('Could not send the part to EVE');
    }
  };
  // the low-sec / null-sec check of a part (for one character: only the rest of the part from where it is) and,
  // change 13, of every later part
  const askPartSec = (ask: { chars: string[]; parts: StripPart[]; idx: number; path: string[]; now?: boolean }) => {
    const part = ask.parts[ask.idx];
    if (!part || !data) return;
    const eff = ask.chars.length === 1 ? restOfPart(data, part, locOf(ask.chars[0])) : part;
    const start = (ask.chars.length === 1 ? locOf(ask.chars[0]) : null) ?? eff.path[0];
    const lines = partLinesOf(data, ask.path, ask.parts, ask.idx, eff).lines;
    if (lines.some(l => riskier(data, start, l.bad).length) && !skipWarn) {
      setPartAsk({ ...ask, eff });
      setConfirmWhich('part');
    } else void sendPart(ask.chars, ask.parts, ask.idx, ask.path);
  };
  // change 7 (11 Nov 2026): a character not on the part gets a warning first: EVE would plan its own gate route to
  // the part's start (maybe a long way, maybe through low-sec / null-sec). On the part = no warning (re-sending ok)
  const askPart = (chars: string[], parts: StripPart[], idx: number, path: string[], now = false) => {
    const part = parts[idx];
    if (!part) return;
    const away = chars.filter(c => {
      const l = locOf(c);
      const k = l ? part.path.indexOf(l) : -1;
      return k < 0 || k >= part.path.length - 1;
    });
    if (away.length) {
      setPartAsk({ chars, parts, idx, path, away, now });
      setConfirmWhich('away');
    } else askPartSec({ chars, parts, idx, path, now });
  };
  // "Set route now" on a route that starts with a wormhole part: nothing can be sent yet; the characters are watched
  // from now on, and each gate part is sent by itself when a character arrives on it (as on a route that starts
  // with a gate part, after its one warning)
  const startAuto = (chars: string[], parts: StripPart[], path: string[]) => {
    const dest = routeDest?.dest;
    if (!dest || !chars.length) return;
    setPartWatch(ws => [
      ...ws.filter(w => !chars.includes(w.charId)),
      ...chars.map(c => {
        const l = locOf(c);
        const k = l ? path.indexOf(l) : -1;
        return { charId: c, dest, parts, sent: -1, to: chars, path, ...(k >= 0 ? { at: k } : {}) };
      }),
    ]);
    flashMe(
      `Follow the instructions in the blue box.\n${chars.length > 1 ? 'ALL characters are' : `${charName(chars[0])} is`} sent each K-space part on arrival.`,
      6000,
    );
  };
  // Cancel in the warning box: nothing is sent and the blue NEXT box does not flash; when the box came straight from
  // "Set route now", the route is taken off the map again too (a route that was already shown stays shown)
  const cancelConfirm = () => {
    const fromNow = confirmWhich !== 'strip' && !!partAsk?.now;
    setConfirmWhich(null);
    nextGlintAt = 0;
    if (fromNow) {
      nowFlashFor.current = null;
      routeSetDest = null;
      clearRouteDest();
    }
  };
  const confirmRoute = () => {
    const which = confirmWhich;
    setConfirmWhich(null);
    // the blue NEXT box's animation starts now, not while the warning was still open
    nextGlintAt = Date.now();
    if (which === 'auto' && partAsk) startAuto(partAsk.chars, partAsk.parts, partAsk.path);
    if (which === 'strip') sendStrip();
    if (which === 'part' && partAsk) void sendPart(partAsk.chars, partAsk.parts, partAsk.idx, partAsk.path);
    if (which === 'away' && partAsk) askPartSec(partAsk);
  };
  // change 8: the orange "In progress" line under the part being flown (between two parts in wormhole space)
  const progLine = stripProg ? (
    <span key="prog" className={classes.PartProg}>
      In progress: {stripProg.gate ? 'continue to' : 'jump into'} {secName(stripProg.next)}
      {!stripProg.gate && sigFor(stripFrom, stripProg.next)
        ? ` through ${sigFor(stripFrom, stripProg.next)} wormhole`
        : ''}
    </span>
  ) : null;
  // change 10 (look B, 11 Nov 2026): a character is on a part that can be sent: a green box with the send button
  // (also part 1 at the start); the cross closes it without sending (the plain row comes back)
  // 16 Nov 2026: the eye at the right end of every part: shows the start of that part on the region map (the first
  // k-space system of a wormhole part); a click on it never opens the part's own menu
  // the eye never goes backwards: once the character is past the start of the part (nowAt = where it is now), the
  // eye shows the character's own system instead, on whichever map that system is
  const eyeOf = (
    id: string | undefined,
    n: number,
    multi: boolean,
    nowAt: string | null = null,
    who: string | null = null,
  ) =>
    nowAt ? (
      <span
        className={clsx('pi pi-eye', classes.PartEye)}
        onClick={e => {
          e.stopPropagation();
          goSys(nowAt);
        }}
        data-al-tip={`Shows where ${who || 'your character'} is now\n<g>${sysName(nowAt)}</g>`}
      />
    ) : id ? (
      <span
        className={clsx('pi pi-eye', classes.PartEye)}
        onClick={e => {
          e.stopPropagation();
          goSys(id);
        }}
        data-al-tip={`Shows the start of ${multi ? `part ${n}` : 'the route'}\n<g>${sysName(id)}</g>`}
      />
    ) : null;
  const readyBox = (
    key: string,
    charId: string,
    parts: StripPart[],
    i: number,
    path: string[],
    dest: string,
    prog: ReactNode = null,
  ) => {
    const p = parts[i];
    const loc = locOf(charId);
    const rest = data ? restOfPart(data, p, loc) : p;
    const jumps = rest.path.length - 1;
    const shown = data ? showParts(data, path, parts) : [];
    const no = partNo(shown, i);
    const danger = data ? dangerOf(data, rest.path) : 'hs';
    return (
      <div key={key} className={classes.PartPop}>
        {/* 12 Nov 2026: starts with "Part 1: A to B" like the other parts */}
        {/* 16 Nov 2026: the texts on the left, the eye centred beside them (as in the other parts), the cross in
            the top right corner */}
        <div className={classes.PartPopTop}>
          <div className={classes.PartPopInfo}>
            <div className={classes.PartPopHead}>
              <span className={classes.PartPopTitle}>
                {danger !== 'hs' && (
                  <span
                    className={clsx(
                      'pi pi-exclamation-triangle',
                      classes.PartIcon,
                      danger === 'red' ? classes.PartWarnNs : classes.PartWarnLs,
                    )}
                  />
                )}
                <span>
                  {shown.length > 1 && <span className={classes.PartLabel}>Part {no}: </span>}
                  <b>
                    {secName(rest.from)} to {secName(rest.to)}
                  </b>
                </span>
              </span>
            </div>
            <div className={classes.PartPopJumps}>
              ({jumps} {jumps === 1 ? 'jump' : 'jumps'})
            </div>
            <div>
              <b>{charName(charId)}</b> is in {secName(loc)}
            </div>
          </div>
          {eyeOf(p.from, no, shown.length > 1, loc && loc !== p.from ? loc : null, charName(charId))}
          <span
            className={clsx('pi pi-times', classes.AboutClose, classes.PartPopX)}
            onClick={() => closePartBox(partBoxKey(charId, dest, i, loc))}
            data-al-tip="Close without sending this part"
          />
        </div>
        <WdButton
          size="small"
          icon="pi pi-send"
          severity="success"
          className={classes.PartPopBtn}
          onClick={() => askPart([charId], parts, i, path)}
          data-al-tip={`Sends ${sysName(rest.from)} to ${sysName(rest.to)} to EVE\n<g>Replaces ${charName(charId)}'s route in EVE</g>`}
        >
          <span className={classes.PartPopBtnText}>
            {shown.length > 1 ? `Send part ${no} to ` : 'Send to '}
            {charName(charId)}
          </span>
        </WdButton>
        {prog}
      </div>
    );
  };
  const confirmInfo = useMemo(() => {
    if ((confirmWhich === 'part' || confirmWhich === 'auto') && partAsk && data) {
      // 'auto': the route starts with a wormhole part: every part is listed, nothing is sent yet
      const auto = confirmWhich === 'auto';
      const part = partAsk.parts[partAsk.idx];
      if (!part) return null;
      const eff = partAsk.eff ?? part;
      const all = partLinesOf(data, partAsk.path, partAsk.parts, auto ? -1 : partAsk.idx, eff);
      const total = all.total;
      // only the systems more dangerous than where the character starts are listed (and make the box appear)
      const one = partAsk.chars.length === 1 ? (characters ?? []).find(c => c.eve_id === partAsk.chars[0]) : undefined;
      const loc = one?.online ? one.location?.solar_system_id : null;
      const start = auto ? partAsk.path[0] : loc != null ? String(loc) : eff.path[0];
      const lines = all.lines.map(l => ({ ...l, bad: riskier(data, start, l.bad) }));
      const bad = lines.flatMap(l => l.bad);
      if (!bad.length) return null;
      const kinds = [
        bad.some(id => levelOf(data, id) === 2) ? 'LOW-SEC' : '',
        bad.some(id => levelOf(data, id) === 3) ? 'NULL-SEC' : '',
        bad.some(id => levelOf(data, id) === 4) ? 'WORMHOLE SPACE' : '',
        bad.some(id => levelOf(data, id) === 5) ? 'POCHVEN' : '',
      ].filter(Boolean);
      const what = kinds.length > 1 ? `${kinds.slice(0, -1).join(', ')} AND ${kinds[kinds.length - 1]}` : kinds[0];
      const end = partAsk.path[partAsk.path.length - 1] ?? partAsk.parts[partAsk.parts.length - 1].to;
      const destKind = data.systems[end] ? secKind(data.systems[end][1]) : 'hs';
      return {
        from: auto ? (partAsk.path[0] ?? eff.from) : eff.from,
        to: end,
        title: `THIS ROUTE GOES THROUGH ${what}`,
        count: '',
        systems: [] as ConfirmSys[],
        more: 0,
        lines: lines.map(
          (l): ConfirmLine => ({
            ...l,
            n: total > 1 ? l.n : null,
            bad: l.bad.slice(0, CONFIRM_LIST),
            more: Math.max(0, l.bad.length - CONFIRM_LIST),
          }),
        ),
        // the later gate parts, sent to EVE by themselves
        autos: lines.filter((l, k) => k > 0 && l.gi >= 0).map(l => ({ n: l.n, from: l.path[0] })),
        chars: partAsk.chars,
        notes: [
          destKind !== 'hs' ? `The destination itself is ${destKind === 'ls' ? 'low-sec' : 'null-sec'}` : '',
        ].filter(Boolean),
      };
    }
    if (confirmWhich === 'strip') {
      if (!stripPath || !data || !stripBad.length) return null;
      const ls = stripBad.filter(id => secKind(data.systems[id][1]) === 'ls').length;
      const ns = stripBad.length - ls;
      const po = stripBad.filter(id => levelOf(data, id) === 5).length;
      const what = [ls ? 'LOW-SEC' : '', ns > po ? 'NULL-SEC' : '', po ? 'POCHVEN' : ''].filter(Boolean).join(' AND ');
      const last = stripPath[stripPath.length - 1];
      const destKind = data.systems[last] ? secKind(data.systems[last][1]) : 'hs';
      return {
        from: stripPath[0],
        to: last,
        title: `${shortest ? 'SHORTEST' : 'SAFEST'} ROUTE GOES THROUGH ${what}`,
        count: unsafeText({ ls, ns }),
        systems: stripBad.slice(0, CONFIRM_LIST).map(id => ({
          id,
          text: `${data.systems[id][0]}\u00a0${secShown(data.systems[id][1]).toFixed(1)}`,
          kind: secKind(data.systems[id][1]),
        })),
        more: Math.max(0, stripBad.length - CONFIRM_LIST),
        lines: [] as ConfirmLine[],
        autos: [] as { n: number; from: string }[],
        chars: [] as string[],
        notes: [
          !shortest ? 'Even the safest route leaves high-sec' : '',
          destKind !== 'hs' ? `The destination itself is ${destKind === 'ls' ? 'low-sec' : 'null-sec'}` : '',
        ].filter(Boolean),
      };
    }
    return null;
  }, [confirmWhich, data, stripPath, stripBad, shortest, partAsk, characters]);

  // change 12 (12 Nov 2026): a later part was sent to EVE by itself: say so in the middle of the screen (once)
  const autoFlash = useAutoFlash();
  useEffect(() => {
    if (!autoFlash) return;
    setAutoFlash(null);
    if (Date.now() - autoFlash.at < 60000) flashMe(autoFlash.text, autoFlash.ms ?? 4000, autoFlash.good);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFlash]);
  // bug 140 (11 Nov 2026): "Set route now" for ONE character waits for Wanderer's route first. Through wormhole space
  // (Thera, a chain) EVE would plan its own gate-only route to the destination, so part 1 is sent instead (when the
  // character is on it); no wormhole = the destination, as before. No answer within 8 s = the destination, as before.
  // item 11 (12 Nov 2026): chars = "All characters": through wormholes part 1 goes to every one of them
  const nowAsk = useRef<{ charId: string; dest: string; at: number; chars?: string[] } | null>(null);
  // 8 Dec 2026, "Add waypoint": after the route to the first waypoint, the rest of the journey goes to EVE as more
  // waypoints (added, nothing cleared), part by part, as far as it is all gates; the final one docks like a route end
  const sendLaterToEve = async (ids: string[]) => {
    const rd = routeDestNow();
    if (!rd?.later?.length || !data || stripCrossesWh || !ids.length) return;
    const seq = [rd.dest, ...rd.later];
    const routes_settings = { ...settingsRoutes, path_type: shortest ? 'shortest' : 'secure' };
    try {
      for (let i = 1; i < seq.length; i++) {
        const res = (await outCommand({
          type: OutCommand.getAllianceRoute,
          data: { from: seq[i - 1], to: seq[i], routes_settings },
        })) as { success?: boolean; systems?: (number | string)[] } | undefined;
        const path = res?.success ? (res.systems ?? []).map(String) : [];
        if (path.length < 2 || !path.every((s, k) => !!data.systems[s] && (k === 0 || isGate(data, path[k - 1], s))))
          return;
        const wps = stripWaypoints(data, path);
        if (wps[wps.length - 1] !== seq[i]) wps.push(seq[i]);
        for (let k = 0; k < wps.length; k++) {
          await outCommand({
            type: OutCommand.setAutopilotWaypoint,
            data: {
              character_eve_ids: ids,
              add_to_beginning: false,
              clear_other_waypoints: false,
              destination_id: i === seq.length - 1 && k === wps.length - 1 ? dockDest(wps[k]) : wps[k],
            },
          });
        }
      }
    } catch (e) {
      console.error('Ariadne: could not send the later waypoints to EVE', e);
    }
  };
  const sendDestNow = async (ids: string[], dest: string, name: string, text?: string) => {
    try {
      await outCommand({
        type: OutCommand.setAutopilotWaypoint,
        data: {
          character_eve_ids: ids,
          add_to_beginning: false,
          clear_other_waypoints: true,
          destination_id: dockDest(dest),
        },
      });
      await sendLaterToEve(ids);
      markSent(dest, ids);
      // 18 Nov 2026: every message after a route is set starts the same way and stays the same time
      flashMe(`Follow the instructions in the blue box.\n${text ?? `The route is sent to ${name}.`}`, 6000);
    } catch {
      flashMe('Could not send the destination to EVE');
    }
  };
  // 25 Nov 2026: EVE shows every system an app sends with a "+" (also the last one, also when it is sent
  // first with "clear other waypoints"), so the waypoints simply go in route order
  const sendWpsNow = async (charId: string, wps: string[], name: string) => {
    try {
      for (let i = 0; i < wps.length; i++) {
        await outCommand({
          type: OutCommand.setAutopilotWaypoint,
          data: {
            character_eve_ids: [charId],
            add_to_beginning: false,
            clear_other_waypoints: i === 0,
            destination_id: dockLastWp(wps, i, routeDest?.dest),
          },
        });
      }
      await sendLaterToEve([charId]);
      markSent(routeDest?.dest ?? wps[wps.length - 1], [charId]);
      flashMe(`Follow the instructions in the blue box.\nThe route is sent to ${name}.`, 6000);
    } catch {
      flashMe('Could not send the route to EVE');
    }
  };
  // a SET route of gates only (nothing is remembered in parts): the character left it through a wrong gate, the list
  // already shows the new route from where it is: that route's waypoints go to EVE again, so the game flies it too
  const lastSetPath = useRef<{ dest: string; path: string[] } | null>(null);
  useEffect(() => {
    const charId = route?.pilotId;
    if (!stripDestId || !stripPath || strip.loading || stripFrom == null) return;
    if (stripRouteFrom !== stripFrom || stripRouteTo !== stripDestId) return;
    const last = lastSetPath.current;
    lastSetPath.current = { dest: stripDestId, path: stripPath };
    if (!last || last.dest !== stripDestId || last.path.includes(stripFrom)) return;
    if (!charId || !routeIsSet || stripWatch || stripCrossesWh || !data?.systems[stripFrom]) return;
    if ((routeDest?.all?.length ?? 0) > 1) return;
    const wps = stripWps.length && stripWps[stripWps.length - 1] === stripDestId ? stripWps : [stripDestId];
    void sendWpsNow(charId, wps, charName(charId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stripPath, strip.loading, stripFrom, stripDestId]);
  const [nowTick, setNowTick] = useState(0);
  // a click on a wormhole part (jumped manually): the blue NEXT box does its short flash again, to point at it
  const [, setGlintTick] = useState(0);
  const glintNext = () => {
    nextStepAt = Date.now();
    setGlintTick(x => x + 1);
  };
  useEffect(() => {
    const a = nowAsk.current;
    if (!a) return;
    const ids = a.chars ?? [a.charId];
    const allText =
      ids.length > 1
        ? `The destination is sent to ALL characters.\nThe route list shows only ${charName(a.charId)}: one route at a time.`
        : undefined;
    // 17 Nov 2026: on the wormhole map the k-space data is only loaded once a route is set: wait for it
    if (!data && routeDest?.dest === a.dest && Date.now() - a.at < 8000) {
      const t = setTimeout(() => setNowTick(x => x + 1), 500);
      return () => clearTimeout(t);
    }
    if (!routeDest || routeDest.dest !== a.dest || route?.pilotId !== a.charId) {
      nowAsk.current = null; // the destination was changed or cleared meanwhile
      return;
    }
    const answered = !strip.loading && !!strip.route && strip.route.from === stripFrom && strip.route.to === a.dest;
    if (!answered) {
      if (Date.now() - a.at > 8000 || (strip.failed && !strip.loading)) {
        nowAsk.current = null;
        void sendDestNow(ids, a.dest, charName(a.charId), allText);
      } else {
        const t = setTimeout(() => setNowTick(x => x + 1), 1000);
        return () => clearTimeout(t);
      }
      return;
    }
    nowAsk.current = null;
    // 25 Nov 2026 (bug 228): ONE character gets the waypoints of the route (as the route list marks them with
    // "+"), so EVE flies the same route when several have the same number of jumps; several characters
    // stand in different places, so they still get the destination only
    const wps = ids.length === 1 && stripWps.length && stripWps[stripWps.length - 1] === a.dest ? stripWps : [];
    if (!stripCrossesWh && wps.length > 1) void sendWpsNow(a.charId, wps, charName(a.charId));
    else if (!stripCrossesWh) void sendDestNow(ids, a.dest, charName(a.charId), allText);
    else if (partOfLoc(stripPartsNow, stripFrom) === 0) {
      nowFlashFor.current = { charId: a.charId, at: Date.now() };
      askPart(ids, stripPartsNow, 0, stripPath ?? [], true);
    } else if (stripPartsNow.length === 0) {
      // a route of wormhole jumps only has nothing for EVE at all; the blue NEXT box says what to do
      flashMe(
        'Follow the instructions in the blue box.\nThis route is only wormhole jumps, so nothing is sent to EVE.',
        6000,
      );
    } else {
      // the route starts with a wormhole part: the one warning for the whole trip now, then every gate part is sent
      // by itself when the character arrives on it
      const path = stripPath ?? [];
      const warn =
        !!data &&
        !skipWarn &&
        partLinesOf(data, path, stripPartsNow, -1, stripPartsNow[0]).lines.some(
          l => riskier(data, path[0], l.bad).length,
        );
      if (warn) {
        setPartAsk({ chars: ids, parts: stripPartsNow, idx: 0, path, now: true });
        setConfirmWhich('auto');
      } else startAuto(ids, stripPartsNow, path);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strip, stripFrom, routeDest, route?.pilotId, stripCrossesWh, stripPartsNow, nowTick, data]);
  // "Show route here": only draws the route on the map; nothing is sent to EVE
  const planRoute = (dest: string, charId: string, station?: EndStation | null) => {
    avoidOnlyFor(dest);
    setEndStation(station ?? null);
    // only shown, not set: the box appears without its animation
    nextGlintAt = 0;
    routeSetDest = null;
    lastNextKey = null;
    writeLS(LAST_PILOT_KEY, charId);
    setRouteDest(dest, charId);
  };
  // 9 Nov 2026: "Set route now" sets the destination IN EVE straight away (like Wanderer's Set Destination) for
  // one character or for ALL online characters, and shows the route on the map for ONE character: that one, or
  // with All the followed one (the Follow character drop-down's pick, also when unticked); one route at a time
  const setRouteNow = (
    dest: string,
    who: CharacterTypeRaw[],
    followed?: string | null,
    station?: EndStation | null,
    carry?: string[],
  ) => {
    // carry = the same route goes on to another system (a stop): its avoid list and end station stay
    if (!carry) {
      avoidOnlyFor(dest);
      setEndStation(station ?? null);
    }
    forgetSent();
    nextGlintAt = Date.now();
    routeSetDest = dest;
    lastNextKey = null;
    // bug 140: one character = wait for Wanderer's route, then send part 1 or the destination (see nowAsk)
    if (who.length === 1) {
      nowAsk.current = { charId: who[0].eve_id, dest, at: Date.now() };
      setRouteDestAll(dest, who[0].eve_id, [who[0].eve_id], carry);
      setNowTick(x => x + 1);
      flashMe('Finding the route…', 2500);
      return;
    }
    // item 11 (12 Nov 2026): All characters waits for Wanderer's route too: through wormhole space part 1 is sent to every
    // character (each one is then watched, and its next part sent when IT arrives); no wormhole = the destination
    const shown = who.find(c => c.eve_id === followed) ?? who[0];
    nowAsk.current = { charId: shown.eve_id, dest, at: Date.now(), chars: who.map(c => c.eve_id) };
    setRouteDestAll(
      dest,
      shown.eve_id,
      who.map(c => c.eve_id),
      carry,
    );
    setNowTick(x => x + 1);
    flashMe('Finding the route…', 2500);
  };
  // 8 Dec 2026, "Add waypoint": the same route goes on to another system with these stops after it. A route that
  // is SET is set again for the same characters, so EVE flies there too; a route that is only shown is shown
  const goOn = (dest: string, later: string[]) => {
    if (!routeDest || routeDest.arrived) return;
    const ids = routeDest.all?.length ? routeDest.all : route?.pilotId ? [route.pilotId] : [];
    const who = (characters ?? []).filter(
      c => ids.includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    if (routeIsSet && who.length) {
      setRouteNow(dest, who, route?.pilotId, null, later);
      return;
    }
    nextGlintAt = 0;
    routeSetDest = null;
    lastNextKey = null;
    setRouteDest(dest, routeDest.charEveId, later);
  };
  const nextStop = () => {
    const later = routeDest?.later;
    if (!later?.length) return;
    quietSend.current = Date.now() + 15000;
    goOn(later[0], later.slice(1));
  };
  const stopFront = (sys: string) => {
    if (!routeDest || routeDest.arrived || sys === routeDest.dest || sys === stripFrom) return;
    goOn(sys, [routeDest.dest, ...(routeDest.later ?? [])]);
  };
  // "Add waypoint (most efficient journey)": the place among the waypoints (never after the destination) that adds
  // the fewest jumps to the whole journey, counted with the route service like the route itself
  const stopBest = async (sys: string) => {
    if (!routeDest || routeDest.arrived || sys === stripFrom) return;
    const seq = [routeDest.dest, ...(routeDest.later ?? [])];
    if (seq.includes(sys)) return;
    if (stripFrom == null) {
      stopFront(sys);
      return;
    }
    const routes_settings = { ...settingsRoutes, path_type: shortest ? 'shortest' : 'secure' };
    const memo = new Map<string, Promise<number>>();
    const jumps = (a: string, b: string) => {
      const key = `${a}>${b}`;
      let p = memo.get(key);
      if (!p) {
        p = (async () => {
          try {
            const res = (await outCommand({
              type: OutCommand.getAllianceRoute,
              data: { from: a, to: b, routes_settings },
            })) as { success?: boolean; systems?: unknown[] } | undefined;
            return res?.success && res.systems?.length ? res.systems.length - 1 : Infinity;
          } catch {
            return Infinity;
          }
        })();
        memo.set(key, p);
      }
      return p;
    };
    flashMe('Finding the best place for the waypoint…', 2500);
    let best = 0;
    let bestAdd = Infinity;
    for (let k = 0; k < seq.length; k++) {
      const prev = k === 0 ? stripFrom : seq[k - 1];
      const add = (await jumps(prev, sys)) + (await jumps(sys, seq[k])) - (await jumps(prev, seq[k]));
      if (add < bestAdd) {
        bestAdd = add;
        best = k;
      }
    }
    if (best === 0) stopFront(sys);
    else {
      insertLater(best - 1, sys);
      redoIfSet();
    }
  };
  // i counts the stops as the list shows them: 0 = the stop the route is going to now
  // the waypoints after the first one changed: a route that is SET is set again, so EVE gets the new journey too
  const redoIfSet = () => {
    if (routeIsSet) setTimeout(() => getRouteActions()?.redoRoute(), 300);
  };
  const stopEnd = (sys: string) => {
    addStopAtEnd(sys);
    redoIfSet();
  };
  const dropEnd = () => {
    const n = routeDest?.later?.length ?? 0;
    if (!n || routeDest?.arrived) return;
    removeLater(n - 1);
    redoIfSet();
  };
  const dropStop = (i: number) => {
    if (i === 0) nextStop();
    else {
      removeLater(i - 1);
      redoIfSet();
    }
  };
  // 7 Dec 2026: "Avoid system" changed the avoid list while a route is SET: the same route is set again for the same
  // characters, so the new way round goes to EVE too (a route that is only shown just follows the new answer)
  const redoRoute = () => {
    if (!routeDest || routeDest.arrived || !routeIsSet) return;
    const ids = routeDest.all?.length ? routeDest.all : route?.pilotId ? [route.pilotId] : [];
    const who = (characters ?? []).filter(
      c => ids.includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    if (who.length) setRouteNow(routeDest.dest, who, route?.pilotId, getEndStation());
  };
  // 7 Dec 2026: a station picked for the end of a route is forgotten once the route goes somewhere else or is cleared
  useEffect(() => {
    const e = getEndStation();
    if (e && e.sys !== routeDest?.dest && !routeDest?.later?.includes(e.sys)) setEndStation(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeDest?.dest, routeDest?.later?.join()]);
  // 17 Nov 2026: menus outside the route list (the wormhole map's system menu) start a route through these
  useEffect(() => {
    setRouteActions({
      planRoute,
      setRouteNow,
      redoRoute,
      clearRoute: () => (routeDest?.arrived ? clearRouteDest() : void clearRoute()),
      nextStop,
      stopFront,
      stopBest: sys => void stopBest(sys),
      stopEnd,
      dropEnd,
      dropStop,
    });
    return () => setRouteActions(null);
  });
  // a click on a gate part: the blue NEXT box does its short flash; a part that was sent and is still being flown is
  // sent again to the characters it was sent to (only those on the part, each from where it is now). The list of
  // characters (to send it to someone else) is on the right-click
  const clickPart = (i: number, resend: boolean) => {
    glintNext();
    const part = stripPartList[i];
    if (!resend || !stripWatch || !part) return;
    const who = (stripWatch.to?.length ? stripWatch.to : [stripWatch.charId]).filter(c => {
      const l = locOf(c);
      const k = l ? part.path.indexOf(l) : -1;
      return k >= 0 && k < part.path.length - 1;
    });
    if (who.length) void sendPart(who, stripPartList, i, stripWPath);
  };
  // 7 Dec 2026: right-click a system name on the strip: "Show route here" / "Set route now", the same rows as
  // a system's own menu on the maps
  const [nameMenu, setNameMenu] = useState<{ id: string; e: ReactMouseEvent } | null>(null);
  const getNameMenu = useAllianceWhRouteMenu(nameMenu?.id, true);
  useEffect(() => {
    if (nameMenu) showMenu(nameMenu.e, getNameMenu());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nameMenu]);
  const openNameMenu = (e: ReactMouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    setNameMenu({ id, e });
  };
  // 10 Nov 2026: right-click a route part on the strip: choose which character gets it in EVE (like "Set route now")
  const openPartMenu = (e: ReactMouseEvent, idx: number) => {
    e.preventDefault();
    e.stopPropagation();
    const parts = stripPartList;
    const ownOnline = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    const fid = followedId();
    const followFirst = fid ? ownOnline.find(c => c.eve_id === fid) : undefined;
    const order = followFirst ? [followFirst, ...ownOnline.filter(c => c !== followFirst)] : ownOnline;
    const row = (c: CharacterTypeRaw): MenuItem => ({
      label: c.name,
      className: menuSendClass,
      command: () => askPart([c.eve_id], parts, idx, stripWPath),
      ...(c === followFirst
        ? {
            template: () => (
              <a className="p-menuitem-link">
                <span className="p-menuitem-text">
                  {c.name} <span className={followingClass}>(following)</span>
                </span>
              </a>
            ),
          }
        : {}),
    });
    showMenu(
      e,
      ownOnline.length === 0
        ? [{ label: 'None of your characters are online', icon: PrimeIcons.SEND, disabled: true }]
        : [
            {
              label: stripShow.length > 1 ? `Send part ${partNo(stripShow, idx)} to EVE for:` : 'Send to EVE for:',
              disabled: true,
            },
            ...order.map(row),
            ...(ownOnline.length > 1
              ? [
                  { separator: true },
                  {
                    label: 'All characters',
                    icon: PrimeIcons.USERS,
                    className: menuSendClass,
                    command: () =>
                      askPart(
                        ownOnline.map(c => c.eve_id),
                        parts,
                        idx,
                        stripWPath,
                      ),
                  },
                ]
              : []),
          ],
    );
  };
  // 7 Dec 2026: a long station name at the end of the route makes the strip up to 25 % wider, so the system's own
  // name is never cut (about 7 px a letter; 20 letters of name + station fit the usual width)
  const endDock = routeDest && !routeDest.arrived ? endStationFor(routeDest.dest, settingsRoutes.dock_at_hub) : null;
  const endLetters = endDock
    ? (strip.route?.statics[routeDest!.dest]?.solar_system_name ?? sysName(routeDest!.dest)).length +
      endDock.short.length +
      (endDock.hub ? 10 : 0)
    : 0;
  // a route with waypoints gets the wider strip too: their labels and crosses sit after the names
  const stripW = Math.round(
    routeDest?.later?.length && !routeDest.arrived
      ? STRIP_W * 1.25
      : STRIP_W + Math.min(Math.max(endLetters - 20, 0) * 7, STRIP_W * 0.25),
  );
  const renderStrip = ({ stripRef, stats, showRs }: StripProps) => (
    <div
      ref={stripRef}
      className={classes.Strip}
      data-al-fit-avoid
      style={{ width: stripW, position: 'relative', left: 0, minHeight: 0, pointerEvents: 'auto' }}
      onPointerDown={e => e.stopPropagation()}
    >
      {routeDest && (
        <>
          <div className={classes.StripHead}>
            <div className={classes.StripTitle}>
              Route to{' '}
              {routeDest.later?.length && !routeDest.arrived
                ? sysName(routeDest.later[routeDest.later.length - 1])
                : route?.destName || sysName(routeDest.dest)}
              {route?.pilotName ? ` (${route.pilotName})` : ''}
            </div>
            <div className={classes.StripTop}>
              <span className={classes.StripJumps}>
                {strip.route
                  ? `${strip.route.path.length - 1 + laterIds.length} ${strip.route.path.length + laterIds.length === 2 ? 'jump' : 'jumps'}`
                  : ''}
                {strip.loading && strip.route ? ' (updating…)' : ''}
              </span>
            </div>
            {/* 18 Nov 2026: EVE's own words, one or the other (was the "Show shortest" tick box) */}
            <div className={classes.PrefBtns}>
              <button
                type="button"
                className={clsx(classes.PrefBtn, shortest && classes.PrefBtnShort)}
                onClick={() => setShortest(true)}
                data-al-tip={"Fewest jumps\n<g>Same as 'Prefer Shorter' in EVE's autopilot</g>"}
              >
                Prefer Shorter
              </button>
              <button
                type="button"
                className={clsx(classes.PrefBtn, !shortest && classes.PrefBtnSafe)}
                onClick={() => setShortest(false)}
                data-al-tip={"Keeps to high-sec where it can\n<g>Same as 'Prefer Safer' in EVE's autopilot</g>"}
              >
                Prefer Safer
              </button>
            </div>
            <div className={classes.PrefNote}>
              Set EVE&apos;s autopilot to &quot;
              <b className={shortest ? classes.PrefWordShort : classes.PrefWordSafe}>
                {shortest ? 'Prefer Shorter' : 'Prefer Safer'}
              </b>
              &quot; too. Then Ariadne and EVE routes should match.
            </div>
            {nextStep && (
              <div
                key={`${nextGlintAt}-${nextStepAt}`}
                className={clsx(
                  classes.StripNext,
                  !nextStep.gate && classes.StripNextWh,
                  !confirmWhich && Date.now() - nextGlintAt < 10000
                    ? classes.StripNextGo
                    : Date.now() - nextStepAt < 5000 && classes.StripNextStep,
                )}
              >
                <span className={classes.StripNextSheen} />
                <span className={classes.StripNextLabel}>{nextIsFirst ? 'First' : 'Next'}</span>
                {nextStep.gate ? (
                  <>
                    Jump into {linkName(nextStep.id)} through {sysName(nextStep.id)} gate
                  </>
                ) : (
                  <>
                    Splash into{' '}
                    {whClassOf(nextStep.id) && (
                      <span style={{ color: whClassOf(nextStep.id)!.color }}>{whClassOf(nextStep.id)!.title} </span>
                    )}
                    {linkName(nextStep.id)} through{' '}
                    {sigFor(stripFrom, nextStep.id) ? (
                      <span className={classes.StripNextSig}>{sigFor(stripFrom, nextStep.id)}</span>
                    ) : (
                      'the'
                    )}{' '}
                    wormhole
                  </>
                )}
              </div>
            )}
            {/* 7 Dec 2026: arrived in the last system of a route that ends at a station: the last instruction */}
            {!nextStep &&
              routeDest.arrived &&
              (() => {
                const dock = endStationFor(routeDest.dest, settingsRoutes.dock_at_hub);
                return dock ? (
                  <div className={classes.StripNext}>
                    <span className={classes.StripNextSheen} />
                    <span className={classes.StripNextLabel}>Next</span>
                    Dock at {dock.name}
                  </div>
                ) : null;
              })()}
          </div>
          {routeBubbles.length > 0 && (
            <div className={classes.RouteBub}>
              <div className={classes.RouteBubHead}>!BUBBLED! on your route</div>
              {routeBubbles.map(x => (
                <div key={x.key} className={classes.RouteBubRow}>
                  <div>
                    Bubble in {linkName(x.sys)} on the {linkName(x.sys === x.a ? x.b : x.a)}{' '}
                    {x.key.startsWith('g|') ? 'gate' : 'connection'}
                  </div>
                  <div className={classes.RouteBubSub}>
                    reported <span className={classes.RouteBubAge}>{fmtSince(x.at)} ago</span>
                    {x.by && (
                      <>
                        {' '}
                        by <span className={classes.RouteBubBy}>{x.by}</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className={classes.StripBody} data-al-scroll>
            {routeDest.arrived ? (
              <div className={classes.StripArrived}>
                {route?.pilotName || 'Your character'} has arrived in {secName(routeDest.dest)}.
              </div>
            ) : !stripFrom ? (
              <div className={classes.StripMsg}>{route?.msg ?? 'None of your characters are online'}</div>
            ) : strip.route ? (
              <div className={classes.StripGrid}>
                <span />
                <span />
                <span />
                <span />
                <span className={classes.StripKillsHead}>Kills</span>
                {strip.route.path.map((id, i) => {
                  const st = strip.route!.statics[id];
                  const last = i === strip.route!.path.length - 1;
                  const k = stats?.kills[id];
                  const kills = k ? k[0] + k[1] : 0;
                  const listed = kills > 0 && stats?.kills_source === 'zkb';
                  const known = !!st && isKnownSpace(st.system_class);
                  const kind = known ? secKind(parseFloat(st.security)) : null;
                  const wp = (!last || (!!routeDest.later?.length && !routeDest.arrived)) && stripWps.includes(id);
                  const row = clsx(last && classes.StripDest);
                  // 7 Dec 2026: a route that ends at a station (a trade hub's, or one picked in the assets windows)
                  // shows EVE's hollow box and the station
                  const dock = last && i > 0 ? endStationFor(id, settingsRoutes.dock_at_hub) : null;
                  const sHits = storms.on ? storms.hitsFor(id) : [];
                  return (
                    <Fragment key={`${i}-${id}`}>
                      <span
                        className={clsx(row, classes.StripMark)}
                        data-al-tip={i === 0 ? 'Your character is here' : wp ? 'Sent to EVE as a waypoint' : undefined}
                      >
                        {i === 0 ? '▸' : wp ? '+' : ''}
                      </span>
                      <span className={clsx(row, classes.StripShapeCell)}>
                        {st && (
                          <span
                            className={clsx(
                              classes.StripShape,
                              getBackgroundClass(st.system_class, st.security),
                              getShapeClass(st.system_class, st.triglavian_invasion_status),
                              dock && classes.StripShapeHollow,
                            )}
                            data-al-tip={dock ? `The route ends at\n${dock.name}` : shapeTip(st)}
                          />
                        )}
                      </span>
                      <span className={clsx(row, classes.StripName)}>
                        <span
                          className={clsx(classes.StripNameText, classes.SysLink, dock && classes.StripNameFull)}
                          onClick={() => goSys(id)}
                          onContextMenu={e => openNameMenu(e, id)}
                          data-al-tip={`${st?.region_name ? `${st.region_name}\n` : ''}${goTip(id)}\n<g>Right-click for routes</g>`}
                        >
                          {st?.solar_system_name ?? sysName(id)}
                        </span>
                        {/* 8 Dec 2026: a storm in this system: the cloud and the storm's type, the effects in the rollover */}
                        {sHits.length > 0 && (
                          <span className={classes.StripStorm} data-al-tip={stormTip(sHits)}>
                            <AllianceStormIcon
                              type={sHits[0].storm.type}
                              strong={sHits[0].strong}
                              width={16}
                              height={15}
                            />
                            {stormPills(sHits).map(p => (
                              <span
                                key={p.text}
                                className={classes.StripStormPill}
                                style={{ background: p.bg, opacity: p.weak ? 0.75 : 1 }}
                              >
                                {p.text}
                              </span>
                            ))}
                          </span>
                        )}
                        {dock && (
                          <span className={classes.StripStation} data-al-tip={dock.name}>
                            {dock.short}
                            {dock.hub ? ' Trade hub' : ''}
                          </span>
                        )}
                        {last && i > 0 && !!routeDest.later?.length && !routeDest.arrived && (
                          <span className={classes.StripStopWrap}>
                            <span className={classes.StripStopTag}>Waypoint 1</span>
                            <span
                              className={classes.RsAvoidX}
                              onClick={() => getRouteActions()?.dropStop(0)}
                              data-al-tip="Remove this waypoint"
                            >
                              ✕
                            </span>
                          </span>
                        )}
                        {/* 10 Dec 2026, his wish: "Destination" on the last row of every route, also with no waypoints
                            (no cross here: "Clear route" removes a route with no waypoints) */}
                        {last && i > 0 && !routeDest.later?.length && !routeDest.arrived && (
                          <span className={classes.StripStopWrap}>
                            <span className={classes.StripStopTag}>Destination</span>
                          </span>
                        )}
                        {/* change 9 (11 Nov 2026): the system the character is in now */}
                        {id === stripFrom && (
                          <span className={classes.HereMark}>
                            <span className="pi pi-map-marker" /> you are here
                          </span>
                        )}
                      </span>
                      <span
                        className={clsx(
                          row,
                          classes.StripSec,
                          kind === 'hs' ? classes.TextHs : kind === 'ls' ? classes.TextLs : kind ? classes.TextNs : '',
                        )}
                        style={known ? undefined : { color: whClassOf(id)?.color }}
                      >
                        {st ? (known ? st.security : st.class_title) : ''}
                      </span>
                      <span
                        className={clsx(row, classes.StripKills, kills > 0 && classes.RowKillsSome)}
                        data-al-tip={
                          listed
                            ? undefined
                            : `${
                                kills
                                  ? `Kills in the last hour: ${kills}\nships ${k![0]}, pods ${k![1]}`
                                  : 'No kills here in the last hour'
                              }\n<g>Opens zKillboard</g>`
                        }
                        {...killsListAttrs(listed, [[id, sysName(id)]], kills)}
                      >
                        <a
                          className={classes.StripKillsLink}
                          href={zkillUrl(id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={e => e.stopPropagation()}
                        >
                          {kills}
                        </a>
                      </span>
                    </Fragment>
                  );
                })}
                {/* 8 Dec 2026, "Add waypoint": the rest of the journey, stop by stop, to the final destination */}
                {laterLegs.legs.map((leg, li) => {
                  if (!leg.path)
                    return (
                      <span key={`leg-${li}`} className={classes.StripLegNone}>
                        No route found from {sysName(leg.from)} to {sysName(leg.to)}
                      </span>
                    );
                  const ids = leg.path.slice(1);
                  const finalLeg = li === laterLegs.legs.length - 1;
                  return ids.map((id, j) => {
                    const st = laterLegs.statics[id];
                    const end = j === ids.length - 1;
                    const k = stats?.kills[id];
                    const kills = k ? k[0] + k[1] : 0;
                    const listed = kills > 0 && stats?.kills_source === 'zkb';
                    const known = !!st && isKnownSpace(st.system_class);
                    const kind = known ? secKind(parseFloat(st.security)) : null;
                    const row = clsx(end && finalLeg && classes.StripDest);
                    const dock = end && finalLeg ? endStationFor(id, settingsRoutes.dock_at_hub) : null;
                    const sentWp = !(end && finalLeg) && !!laterWps[li]?.has(id);
                    return (
                      <Fragment key={`leg-${li}-${j}-${id}`}>
                        <span
                          className={clsx(row, classes.StripMark)}
                          data-al-tip={sentWp ? 'Sent to EVE as a waypoint' : undefined}
                        >
                          {sentWp ? '+' : ''}
                        </span>
                        <span className={clsx(row, classes.StripShapeCell)}>
                          {st && (
                            <span
                              className={clsx(
                                classes.StripShape,
                                getBackgroundClass(st.system_class, st.security),
                                getShapeClass(st.system_class, st.triglavian_invasion_status),
                                dock && classes.StripShapeHollow,
                              )}
                              data-al-tip={dock ? `The route ends at\n${dock.name}` : shapeTip(st)}
                            />
                          )}
                        </span>
                        <span className={clsx(row, classes.StripName)}>
                          <span
                            className={clsx(classes.StripNameText, classes.SysLink, dock && classes.StripNameFull)}
                            onClick={() => goSys(id)}
                            onContextMenu={e => openNameMenu(e, id)}
                            data-al-tip={`${st?.region_name ? `${st.region_name}\n` : ''}${goTip(id)}\n<g>Right-click for routes</g>`}
                          >
                            {st?.solar_system_name ?? sysName(id)}
                          </span>
                          {dock && (
                            <span className={classes.StripStation} data-al-tip={dock.name}>
                              {dock.short}
                              {dock.hub ? ' Trade hub' : ''}
                            </span>
                          )}
                          {end && !finalLeg && (
                            <span className={classes.StripStopWrap}>
                              <span className={classes.StripStopTag}>Waypoint {li + 2}</span>
                              <span
                                className={classes.RsAvoidX}
                                onClick={() => getRouteActions()?.dropStop(li + 1)}
                                data-al-tip="Remove this waypoint"
                              >
                                ✕
                              </span>
                            </span>
                          )}
                          {end && finalLeg && (
                            <span className={classes.StripStopWrap}>
                              <span className={classes.StripStopTag}>Destination</span>
                              <span
                                className={classes.RsAvoidX}
                                onClick={() => getRouteActions()?.dropEnd()}
                                data-al-tip={
                                  'Remove this destination\n<g>The last waypoint becomes the destination</g>'
                                }
                              >
                                ✕
                              </span>
                            </span>
                          )}
                        </span>
                        <span
                          className={clsx(
                            row,
                            classes.StripSec,
                            kind === 'hs'
                              ? classes.TextHs
                              : kind === 'ls'
                                ? classes.TextLs
                                : kind
                                  ? classes.TextNs
                                  : '',
                          )}
                          style={known ? undefined : { color: whClassOf(id)?.color }}
                        >
                          {st ? (known ? st.security : st.class_title) : ''}
                        </span>
                        <span
                          className={clsx(row, classes.StripKills, kills > 0 && classes.RowKillsSome)}
                          {...killsListAttrs(listed, [[id, sysName(id)]], kills)}
                        >
                          <a
                            className={classes.StripKillsLink}
                            href={zkillUrl(id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                          >
                            {kills}
                          </a>
                        </span>
                      </Fragment>
                    );
                  });
                })}
                {(() => {
                  // total kills on the route, like a sum at the bottom (19 Oct 2026)
                  let ships = 0;
                  let pods = 0;
                  const withKills: [string, string][] = [];
                  for (const id of [...strip.route!.path, ...laterIds]) {
                    const k = stats?.kills[id];
                    if (k) {
                      ships += k[0];
                      pods += k[1];
                      if (k[0] + k[1] > 0 && !withKills.some(w => w[0] === id)) withKills.push([id, sysName(id)]);
                    }
                  }
                  const total = ships + pods;
                  return (
                    <>
                      <span className={classes.StripTotal} style={{ gridColumn: '1 / 5' }}>
                        Total kills on route
                      </span>
                      <span
                        className={clsx(classes.StripTotal, classes.StripKills, total > 0 && classes.RowKillsSome)}
                        data-al-tip={`Total kills on this route, last hour: ${total}\nships ${ships}, pods ${pods}`}
                        {...killsListAttrs(total > 0 && stats?.kills_source === 'zkb', withKills, total)}
                      >
                        {total}
                      </span>
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className={classes.StripMsg}>
                {strip.failed ? 'No route found with your Wanderer Routes settings' : 'Finding the route…'}
              </div>
            )}
            {!routeDest.arrived && <AllianceAvoidList />}
          </div>
          <div className={classes.StripFoot}>
            {/* 10 Nov 2026: another character of yours is on a part it can be sent now: offer that part
                    (change 8: anywhere on the part, worked out live) */}
            {partWatch
              // 11 Nov 2026: not for the route shown here: then the part's own row becomes the box
              .filter(w => !(stripMulti && w === stripWatch))
              .map(w => {
                const ri = partOfLoc(w.parts, locOf(w.charId));
                if (ri <= w.sent || closedBoxes.includes(partBoxKey(w.charId, w.dest, ri, locOf(w.charId))))
                  return null;
                return readyBox(`pop-${w.charId}`, w.charId, w.parts, ri, watchPath(w), w.dest);
              })}
            {/* 10 Nov 2026: wormholes cut this route into gate parts: send them one at a time */}
            {stripMulti && (
              <div className={classes.PartsBox}>
                {!stripAllSent && stripPartList.length === 0 && (
                  <div className={classes.PartsWarn}>
                    {stripPartList.length === 0 ? (
                      <>This route is only wormhole jumps, so nothing can be sent to EVE. Jump it manually.</>
                    ) : null}
                  </div>
                )}
                {/* change 18 (12 Nov 2026): every part in its danger colour (green = only high-sec, orange =
                        low-sec, red = null-sec or wormhole space; the start system doesn't count); the wormhole bit is
                        its own part */}
                {stripShow.map((sp, k) => {
                  const n = k + 1;
                  const label = stripShow.length > 1 ? `Part ${n}: ` : '';
                  const done = stripAt >= 0 && sp.e >= 0 && stripAt >= sp.e;
                  // change 17: "Part 1 FINISHED", dimmed grey
                  const doneMark = done && <span className={classes.PartStamp}>FINISHED</span>;
                  // a wormhole part: jumped manually, nothing to send, so it can't be clicked
                  if (sp.gi < 0) {
                    const here = !!stripWatch && stripLiveAt >= sp.s && stripLiveAt < sp.e;
                    const nextGate = stripShow.slice(k + 1).find(x => x.gi >= 0);
                    return (
                      <div
                        key={`wh-${k}-${sp.from}`}
                        className={clsx(
                          classes.PartRow,
                          classes.PartRowWh,
                          done && classes.PartRowSent,
                          done && classes.PartRowDone,
                        )}
                        onClick={glintNext}
                        data-al-tip={`Wormhole space: you jump this part yourself\nThe blue box tells you each jump${nextGate && (!stripWatch || stripWatch.hold) ? `\n<g>The next part is offered to ${route?.pilotName || 'your character'} when you arrive in ${sysName(nextGate.from)}.</g>` : nextGate ? `\n<g>The next part is sent to ${(stripWatch?.to?.length ?? 1) > 1 ? 'all characters automatically when each of them arrives' : `${route?.pilotName || 'your character'} automatically, when you arrive`} in ${sysName(nextGate.from)}.</g>` : ''}`}
                      >
                        <span className={clsx('pi pi-exclamation-triangle', classes.PartIcon, classes.PartWarnWh)} />
                        <span className={classes.PartText}>
                          <span className={classes.PartMain}>
                            {label && <span className={classes.PartLabel}>{label}</span>}
                            {sp.path.map((id, j) => (
                              <Fragment key={`${id}-${j}`}>
                                {j > 0 && ' → '}
                                {linkName(id)}
                              </Fragment>
                            ))}
                          </span>
                          <span className={clsx(classes.PartJumps, classes.PartMain)}>(jump manually)</span>
                          {here && progLine}
                        </span>
                        {doneMark}
                        {eyeOf(
                          sp.path[0],
                          n,
                          stripShow.length > 1,
                          stripFrom != null && (done || stripLiveAt > sp.s) ? stripFrom : null,
                          route?.pilotName ?? null,
                        )}
                      </div>
                    );
                  }
                  const i = sp.gi;
                  const p = stripPartList[i];
                  const sent = !!stripWatch && i <= stripWatch.sent;
                  const jumpsTxt = `(${p.path.length - 1} ${p.path.length === 2 ? 'jump' : 'jumps'})`;
                  const progHere = stripProg && !stripProg.top && stripProg.idx === i ? progLine : null;
                  // the character is on this part and it can be sent: the row becomes the box
                  if (i === stripReadyIdx && route?.pilotId && routeDest)
                    return readyBox(
                      `${i}-${p.from}`,
                      route.pilotId,
                      stripPartList,
                      i,
                      stripWPath,
                      routeDest.dest,
                      progHere,
                    );
                  return (
                    <div
                      key={`${i}-${p.from}`}
                      className={clsx(classes.PartRow, sent && classes.PartRowSent, done && classes.PartRowDone)}
                      onClick={() => clickPart(i, sent && !done)}
                      onContextMenu={e => openPartMenu(e, i)}
                      data-al-tip={`Gate jumps from ${sysName(p.from)} to ${sysName(p.to)}${sent && !done ? `\nClick sends ${stripShow.length > 1 ? `part ${n}` : 'the route'} to EVE again` : ''}\n<g>Right-click to send ${stripShow.length > 1 ? `part ${n}` : 'it'} to EVE for another character</g>`}
                    >
                      {sp.danger !== 'hs' && (
                        <span
                          className={clsx(
                            'pi pi-exclamation-triangle',
                            classes.PartIcon,
                            sp.danger === 'red' ? classes.PartWarnNs : classes.PartWarnLs,
                          )}
                        />
                      )}
                      <span className={classes.PartText}>
                        <span className={classes.PartMain}>
                          {label && <span className={classes.PartLabel}>{label}</span>}
                          {linkName(p.from)} to {linkName(p.to)}
                        </span>
                        <span className={classes.PartJumpsRow}>
                          <span className={clsx(classes.PartJumps, classes.PartMain)}>{jumpsTxt}</span>
                        </span>
                        {sent && stripWatch && (
                          <span className={clsx(classes.PartSentTo, done && classes.PartSentToDone)}>
                            <span className={classes.PartSentDim}>
                              Sent to{' '}
                              {(stripWatch.to?.length ?? 1) > 1 ? 'all characters' : charName(stripWatch.charId)}
                            </span>
                            <span className={clsx('pi pi-check', classes.PartTick)} />
                          </span>
                        )}
                        {/* change 18: said once, on the part it belongs to */}
                        {stripWatch && !sent && (
                          <span className={classes.PartProgSub}>
                            {stripWatch.hold
                              ? `Offered to ${charName(stripWatch.charId)} when you arrive in `
                              : (stripWatch.to?.length ?? 1) > 1
                                ? 'Sent to all characters automatically when each of them arrives in '
                                : `Sent to ${charName(stripWatch.charId)} automatically when you arrive in `}
                            {secName(p.from)}
                          </span>
                        )}
                        {progHere}
                        {/* a last resort, so on the last line: only once the part has been sent and is still being
                            flown (before that the green box offers it, after it nothing is left to send) */}
                        {sent && !done && (
                          <span className={clsx(classes.PartSendBtn, classes.PartSendLast)}>Send again</span>
                        )}
                      </span>
                      {doneMark}
                      {eyeOf(
                        p.from,
                        n,
                        stripShow.length > 1,
                        stripFrom != null && (done || stripLiveAt > sp.s) ? stripFrom : null,
                        route?.pilotName ?? null,
                      )}
                    </div>
                  );
                })}
                {/* bug 146 (12 Nov 2026): under the last part (at the top it sat where the long warning usually is) */}
                {stripAllSent && (
                  <div className={classes.PartNext}>
                    {/* only the gate parts are sent; a wormhole part has nothing to send */}
                    {stripPartList.length >= 2
                      ? `All ${PART_COUNT_WORDS[stripPartList.length] ?? stripPartList.length} gate parts have been sent.`
                      : 'The gate part has been sent.'}
                    {stripShow.some(x => x.gi < 0) &&
                      (stripShow.filter(x => x.gi < 0).length > 1
                        ? ' The wormhole parts are jumped manually.'
                        : ' The wormhole part is jumped manually.')}
                  </div>
                )}
              </div>
            )}
            {/* once the route is set in EVE, the button becomes "Cancel route" (19 Oct 2026) */}
            {routeDest.arrived ? (
              <div className={classes.StripButtons}>
                <WdButton
                  size="small"
                  icon="pi pi-times"
                  className={classes.StripClearBtn}
                  label="Clear route"
                  severity="secondary"
                  onClick={clearRouteDest}
                  data-al-tip={'Removes this finished route from the map\n<g>Nothing is sent to EVE</g>'}
                />
              </div>
            ) : routeDest.made ? (
              <div className={classes.StripButtons}>
                {/* the strip now shows the OTHER route than the one set in EVE: offer to send it instead
                        (19 Oct 2026) */}
                {!stripMulti && routeDest.made.which !== (shortest ? 'red' : 'blue') && (
                  <WdButton
                    size="small"
                    icon="pi pi-refresh"
                    label="Update route"
                    severity="success"
                    disabled={!stripWps.length || !route?.pilotId}
                    onClick={askStrip}
                    data-al-tip={`Sends the ${shortest ? 'shortest' : 'safest'} route shown here to EVE\n<g>It replaces the route you set before</g>\n<g>Set EVE's autopilot to '${shortest ? 'Prefer Shorter' : 'Prefer Safer'}' too, or EVE may fly a different way</g>${skipWarn ? '\n<r>Low-sec / null-sec warning is switched off</r>' : '\n<g>If it goes into more dangerous space than where the character is, you are asked first</g>'}`}
                  />
                )}
                <WdButton
                  size="small"
                  icon="pi pi-times"
                  className={classes.StripClearBtn}
                  label={(routeDest.all?.length ?? 0) > 1 ? 'Cancel route for ALL characters' : 'Cancel route'}
                  severity="secondary"
                  outlined
                  onClick={clearRoute}
                  data-al-tip={
                    routeDest.all?.length
                      ? ALL_CLEAR_TIP
                      : 'Removes this route and clears it in EVE\n<g>Your EVE destination becomes the system you are in</g>\n<g>In a wormhole, clear it in the game yourself</g>'
                  }
                />
                {/* 18 Nov 2026: the button is small and grey; what it can't do is said beside it */}
                <span className={classes.StripClearNote}>Clear route only works on characters in k-space</span>
                {/* which route is set in EVE, next to Cancel route (19 Oct 2026) */}
                <span
                  className={clsx(
                    classes.StripSent,
                    routeDest.made.which === 'red' ? classes.StripSentRed : classes.StripSentBlue,
                  )}
                >
                  Current route in EVE is {routeDest.made.which === 'red' ? 'shortest' : 'safest'}
                </span>
              </div>
            ) : (
              <div className={classes.StripButtons}>
                {/* 9 Nov 2026: not after "Set route now" - the destination is already in EVE */}
                {!routeDest.all?.length && !stripMulti && (
                  <WdButton
                    size="small"
                    icon="pi pi-send"
                    label="Set route in EVE"
                    severity="success"
                    disabled={!stripWps.length || !route?.pilotId}
                    onClick={askStrip}
                    data-al-tip={`Sends the route to EVE as waypoints\n<g>Gate parts only: you jump the wormholes yourself</g>\n<g>Set EVE's autopilot to '${shortest ? 'Prefer Shorter' : 'Prefer Safer'}' too, or EVE may fly a different way</g>${skipWarn ? '\n<r>Low-sec / null-sec warning is switched off</r>' : '\n<g>If it goes into more dangerous space than where the character is, you are asked first</g>'}`}
                  />
                )}
                <WdButton
                  size="small"
                  icon="pi pi-times"
                  className={classes.StripClearBtn}
                  label={
                    (routeDest.all?.length ?? 0) > 1
                      ? 'Clear route for ALL characters'
                      : routeDest.all?.length
                        ? 'Clear route'
                        : 'Clear'
                  }
                  outlined
                  severity="secondary"
                  onClick={clearRoute}
                  data-al-tip={
                    routeDest.all?.length ? ALL_CLEAR_TIP : 'Removes this planned route\n<g>EVE is left as it is</g>'
                  }
                />
                {/* only once something of this route has been sent to EVE: before that there is nothing to clear */}
                {!!routeDest.all?.length && readSent()?.dest === routeDest.dest && !!readSent()?.ids.length && (
                  <span className={classes.StripClearNote}>Clear route only works on characters in k-space</span>
                )}
              </div>
            )}
            <label
              className={clsx(classes.Tick, classes.SkipWarn)}
              data-al-tip={
                'Sets the route without asking, even into more dangerous space\n<g>Unticked: a warning asks first</g>'
              }
            >
              <input type="checkbox" checked={skipWarn} onChange={e => setSkipWarn(e.target.checked)} />
              Skip low-sec / null-sec warning
            </label>
            {stripNote && (
              <div className={classes.StripNote}>
                {typeof stripNote === 'string' && stripNote.includes('Now and then') ? (
                  <>
                    {stripNote.slice(0, stripNote.indexOf('Now and then'))}
                    <span className={classes.StripNoteWarn}>{stripNote.slice(stripNote.indexOf('Now and then'))}</span>
                  </>
                ) : (
                  stripNote
                )}
              </div>
            )}
            <span
              className={clsx(classes.AboutLink, classes.RsGoldLink)}
              onClick={() => showRs(true)}
              data-al-tip={'Opens the Routes settings'}
            >
              Routes settings
            </span>
            {/* 9 Nov 2026: what an app can and can't do with routes in EVE; click to open / close */}
            <span className={classes.AboutLink} onClick={() => setAboutRoutes(o => !o)}>
              {aboutRoutes ? 'Close: about routes in EVE' : 'About routes in EVE'}
            </span>
            {aboutRoutes && (
              <div className={classes.AboutBox} onPointerDown={e => e.stopPropagation()}>
                <div className={classes.AboutTitle}>
                  About routes in EVE
                  <span
                    className={clsx('pi pi-times', classes.AboutClose)}
                    onClick={() => setAboutRoutes(false)}
                    data-al-tip="Close"
                  />
                </div>
                <p>
                  Ariadne can&apos;t read your route in EVE. EVE lets apps set a destination or add waypoints, but never
                  read the route back.
                </p>
                <p>
                  <b>EVE&apos;s autopilot can&apos;t route through wormhole space.</b> When a route goes through a
                  wormhole, Ariadne shows it in parts. The gate parts are sent to EVE one at a time, each when your
                  character reaches it. The wormhole parts you jump yourself.
                </p>
                <p>
                  <b>Use the same autopilot setting in EVE as in this list.</b> &quot;Prefer Shorter&quot; here goes
                  with &quot;Prefer Shorter&quot; in EVE, and &quot;Prefer Safer&quot; here goes with &quot;Prefer
                  Safer&quot; in EVE. With a different setting in EVE, EVE may fly another way than the line on the map.
                  Systems on that character&apos;s avoid list in EVE can change the way too.
                </p>
                <p>
                  <b>Clearing a route only works for characters in k-space.</b> EVE has no &quot;clear route&quot; for
                  apps, so Ariadne sets the destination to the system the character is in now. EVE won&apos;t accept a
                  wormhole system as a destination from an app, so a character in a wormhole has to clear the route in
                  the game.
                </p>
                <p>
                  <b>&quot;Set route now&quot; sends only the destination.</b> EVE&apos;s autopilot then picks the way
                  itself, using that character&apos;s autopilot setting (Prefer Shorter, Prefer Safer or Prefer Less
                  Secure) and its avoid list. The destination is always right, but the way EVE flies can differ from the
                  line on the map.
                </p>
                <p>
                  Even with <b>Prefer Shorter</b> the way can differ: when two ways have the same number of jumps, EVE
                  may pick the other one. The number of jumps should be the same. (Not tested yet.)
                </p>
                <p>
                  <b>&quot;Set route in EVE&quot;</b> (on this route strip) sends the line shown on the map as
                  waypoints, so EVE follows it.
                </p>
                <p>
                  The route itself is worked out by Wanderer&apos;s route service, with the settings of your Routes
                  window. The gate lines drawn on this region map come from EVE&apos;s data of June 2024: if EVE has
                  changed gates since, the drawing can be out of date.
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
  const renderConfirm = () => (
    <>
      {/* change 7 (11 Nov 2026): a part clicked while the character is not on it */}
      {confirmWhich === 'away' && partAsk && (partAsk.away?.length ?? 0) > 0 && (
        <div className={classes.ConfirmBack} onPointerDown={e => e.stopPropagation()} onClick={cancelConfirm}>
          <div className={classes.Confirm} onClick={e => e.stopPropagation()}>
            <div className={classes.AwayHead}>
              {(partAsk.away ?? []).map((c, i) => (
                <Fragment key={c}>
                  {i > 0 && ', '}
                  {charName(c)} is {locOf(c) ? <>in {secName(locOf(c))}</> : 'not online'}
                </Fragment>
              ))}
              , not {secName(partAsk.parts[partAsk.idx]?.from)}.
            </div>
            <div className={classes.AwayText}>
              EVE will plan its own gate route to {secName(partAsk.parts[partAsk.idx]?.from)} first.
            </div>
            <div className={classes.AwayText}>
              {(() => {
                const sh = data ? showParts(data, partAsk.path, partAsk.parts) : [];
                return sh.length > 1 ? `Send part ${partNo(sh, partAsk.idx)} anyway?` : 'Send it anyway?';
              })()}
            </div>
            <div className={classes.ConfirmButtons}>
              <WdButton label="Send anyway" icon="pi pi-send" severity="warning" onClick={confirmRoute} />
              <WdButton label="Cancel" icon="pi pi-times" outlined autoFocus onClick={cancelConfirm} />
            </div>
          </div>
        </div>
      )}
      {/* route through low-sec / null-sec: nothing is set in EVE until "Create route" (picked A, 18 Oct 2026) */}
      {confirmInfo && (
        <div className={classes.ConfirmBack} onPointerDown={e => e.stopPropagation()} onClick={cancelConfirm}>
          <div className={classes.Confirm} onClick={e => e.stopPropagation()}>
            <div className={classes.ConfirmRoute}>
              Route from {secName(confirmInfo.from)} to {secName(confirmInfo.to)}:
            </div>
            <div className={classes.ConfirmTitle}>⚠ {confirmInfo.title}</div>
            {confirmInfo.count && <div className={classes.ConfirmCount}>{confirmInfo.count}</div>}
            <div className={classes.ConfirmSystems}>
              {confirmInfo.systems.map((s, i) => (
                <Fragment key={s.id}>
                  {i > 0 && ', '}
                  <span className={s.kind === 'ls' ? classes.TextLs : classes.TextNs}>{s.text}</span>
                </Fragment>
              ))}
              {confirmInfo.more > 0 && `, and ${confirmInfo.more} more`}
            </div>
            {/* change 14 (12 Nov 2026): every part on its own line in its danger colour, with its low-sec / null-sec /
            wormhole systems */}
            <div className={classes.ConfirmParts}>
              {confirmInfo.lines.map(l => {
                // 18 Nov 2026: "Part N" in its own column on the left, in the part's danger colour; system names in
                // the normal text colour, each security number in its own colour
                const col = l.danger === 'red' ? classes.TextNs : l.danger === 'ls' ? classes.TextLs : classes.TextHs;
                return (
                  <Fragment key={`${l.gi}-${l.path[0]}`}>
                    <div className={clsx(classes.ConfirmPartLabel, col)}>{l.n != null ? `Part ${l.n}` : ''}</div>
                    <div className={classes.ConfirmPartBody}>
                      {l.gi < 0 ? (
                        l.path.map((id, j) => (
                          <Fragment key={`${id}-${j}`}>
                            {j > 0 && ' → '}
                            {secName(id)}
                          </Fragment>
                        ))
                      ) : (
                        <>
                          {secName(l.path[0])} to {secName(l.path[l.path.length - 1])}
                        </>
                      )}
                      {l.gi < 0 && <span className={col}> (jump manually)</span>}
                      {l.bad.length > 0 && (
                        <div className={classes.ConfirmPartSys}>
                          <span className={col}>Dangerous systems:</span>{' '}
                          {l.bad.map((id, j) => (
                            <Fragment key={id}>
                              {j > 0 && ', '}
                              {secName(id)}
                            </Fragment>
                          ))}
                          {l.more > 0 && `, and ${l.more} more`}
                        </div>
                      )}
                    </div>
                  </Fragment>
                );
              })}
            </div>
            {confirmInfo.autos.map(a => (
              <div key={a.n} className={classes.ConfirmAuto}>
                Part {a.n} will be sent to{' '}
                {confirmInfo.chars.length > 1 ? 'ALL characters' : charName(confirmInfo.chars[0] ?? '')} AUTOMATICALLY
                when {confirmInfo.chars.length > 1 ? 'each of them arrives' : 'they arrive'} in {secName(a.from)}{' '}
                without asking or showing a warning again.
              </div>
            ))}
            {confirmInfo.notes.map(n => (
              <div key={n} className={classes.ConfirmNote}>
                {n}
              </div>
            ))}
            <div className={classes.ConfirmButtons}>
              <WdButton
                label={(() => {
                  // what is sent: this part of the route (always a gate part), or the whole route
                  if (confirmWhich === 'auto' && partAsk)
                    return `Start the route for ${partAsk.chars.length > 1 ? 'ALL characters' : charName(partAsk.chars[0] ?? '')}`;
                  const sh =
                    confirmWhich === 'part' && partAsk && data ? showParts(data, partAsk.path, partAsk.parts) : [];
                  const what = sh.length > 1 && partAsk ? `part ${partNo(sh, partAsk.idx)}` : 'route';
                  const who =
                    confirmWhich === 'part' && partAsk && partAsk.chars.length > 1
                      ? 'ALL characters'
                      : confirmWhich === 'part' && partAsk
                        ? charName(partAsk.chars[0] ?? '')
                        : route?.pilotName || 'your character';
                  return `Send ${what} to ${who} now`;
                })()}
                severity="success"
                onClick={confirmRoute}
              />
              <WdButton label="Cancel" icon="pi pi-times" outlined autoFocus onClick={cancelConfirm} />
            </div>
          </div>
        </div>
      )}
    </>
  );
  return {
    stripW,
    routeDest,
    shortest,
    stripPath: wholePath,
    confirmOpen,
    setConfirmWhich,
    planRoute,
    setRouteNow,
    renderStrip,
    renderConfirm,
  };
};
