// Alliance Map theme — which k-space system the dotlan-style region map is open on (null = closed).
// Per browser tab; nothing is saved or shared.
import { useSyncExternalStore } from 'react';
import type { RealCardLook } from './allianceRealCardLook';

let current: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

// entryK (bug 15): the region map starts zoomed in on this system at this zoom, then zooms out (the 2nd half of
// the gate jump from the wormhole map)
// look (bug 47, 1 Nov 2026): the real wormhole-map card, read just before the switch — the region map
// draws an exact copy of it over the box and fades it out while zooming out
// at (bug 50, 2 Nov 2026): where on the SCREEN (page pixels) the card's middle was at the switch, so the
// region map puts its box on exactly that spot (the two maps' "middle" differs by 40 px — the box jumped down)
export type ScreenAt = { x: number; y: number };
let entryJump: { id: string; k: number; t: number; look?: RealCardLook | null; at?: ScreenAt } | null = null;
export const openRegionMap = (
  solarSystemId: string | number,
  entryK?: number,
  look?: RealCardLook | null,
  at?: ScreenAt,
) => {
  current = String(solarSystemId);
  entryJump = entryK ? { id: current, k: entryK, t: Date.now(), look, at } : null;
  emit();
};
// bug 127 (9 Nov 2026): opened from the wormhole map's search box: the region map then does what its own search
// box does (the system first, then out to the whole region, unless "Centre on entry system…" is ticked)
// region = a REGION was picked (opened on its middle system): no crosshair, nothing was picked there (9 Nov 2026)
let searchPick: { id: string; t: number; region: boolean } | null = null;
export const openRegionMapPicked = (solarSystemId: string | number, region = false) => {
  saveWhViewNow();
  searchPick = { id: String(solarSystemId), t: Date.now(), region };
  openRegionMap(solarSystemId);
};
export const takeSearchPick = (solarSystemId: string) =>
  !!searchPick && searchPick.id === solarSystemId && Date.now() - searchPick.t < 3000;
export const takeRegionPick = (solarSystemId: string) => takeSearchPick(solarSystemId) && !!searchPick?.region;
// read by the region map when it opens (not cleared here, so React's double first render in dev sees it too;
// a fresh open only — never replayed when the region map is mounted again later)
export const takeEntryJump = (solarSystemId: string) => {
  const e = entryJump;
  return e && e.id === solarSystemId && Date.now() - e.t < 3000 ? { id: e.id, k: e.k, look: e.look, at: e.at } : null;
};

// bug 15 (30 Oct 2026): the wormhole map's position + zoom from just before "Go to region map" —
// put back EXACTLY when coming back ("keeping the original position is VITAL")
export type WhView = { x: number; y: number; zoom: number };
let savedWhView: WhView | null = null;
export const setSavedWhView = (v: WhView | null) => {
  savedWhView = v;
};
// 18 Nov 2026: the region map opened straight from the wormhole map WITHOUT the zoom-in (a search pick, a name or
// eye in the route list, the asset search): remember the wormhole map's view then too, so going back by a half
// system glides and zooms as usual. The wormhole map hands over how to read its view.
let whViewReader: (() => WhView) | null = null;
export const setWhViewReader = (fn: (() => WhView) | null) => {
  whViewReader = fn;
};
export const saveWhViewNow = () => {
  if (current == null && whViewReader) savedWhView = whViewReader();
};
export const getSavedWhView = () => savedWhView;

// bug 59 (2 Nov 2026): a click on a pilot portrait in Wanderer's top bar (Characters.tsx). On our themes it
// no longer zooms the wormhole map in; the region map (when open) or the wormhole map (when not) handles it.
export type PilotPick = (eveId: string, solarSystemId: string) => void;
let pickInRegion: PilotPick | null = null;
let pickOnWh: PilotPick | null = null;
export const setRegionPilotPick = (fn: PilotPick | null) => {
  pickInRegion = fn;
};
export const setWhPilotPick = (fn: PilotPick | null) => {
  pickOnWh = fn;
};
// told about every click on a portrait (the "High level overview" ends then)
const pilotClickSubs = new Set<() => void>();
export const onPilotClick = (fn: () => void) => {
  pilotClickSubs.add(fn);
  return () => {
    pilotClickSubs.delete(fn);
  };
};
// true = handled here, so Wanderer's own "centre + zoom in" is skipped
export const pickPilotAlliance = (eveId: string, solarSystemId: string | undefined) => {
  pilotClickSubs.forEach(f => f());
  if (!solarSystemId) return false;
  const h = current ? pickInRegion : pickOnWh;
  if (!h) return false;
  h(String(eveId), String(solarSystemId));
  return true;
};

// bug 15: the wormhole map's gate jump (AllianceWhGateJump, inside the wormhole map's drawing) registers itself
// here; "Go to region map" asks it to zoom in first. Without it (another theme): straight there.
// via (20 Nov 2026): zoom in on THAT system of the wormhole map, then open the region map on solarSystemId (used by
// Follow character when the character is in a k-space system that is not on the wormhole map)
let whJumpStarter: ((solarSystemId: string, via?: string) => void) | null = null;
export const setWhJumpStarter = (fn: ((solarSystemId: string, via?: string) => void) | null) => {
  whJumpStarter = fn;
};
// 20 Nov 2026: the region map opened on solarSystemId came in through `via` (the chain's exit system): the thin
// orange outline stays on `via`, not on the opened system (that one has the purple crosshair)
let cameVia: { id: string; via: string; t: number } | null = null;
export const takeCameVia = (solarSystemId: string) =>
  cameVia && cameVia.id === solarSystemId && Date.now() - cameVia.t < 10000 ? cameVia.via : null;
export const startRegionJump = (solarSystemId: string | number, via?: string | number) => {
  cameVia =
    via != null && String(via) !== String(solarSystemId)
      ? { id: String(solarSystemId), via: String(via), t: Date.now() }
      : null;
  if (whJumpStarter) whJumpStarter(String(solarSystemId), via != null ? String(via) : undefined);
  else openRegionMap(solarSystemId);
};
// bug 15: half card "Go to wormhole map" — the wormhole map starts zoomed in on that system (screenW = the box
// size on screen at the swap, sw × sh px), then zooms out and glides back to the saved view. Returns false if nobody handles it.
// at (bug 50): where on the screen the half card's middle is at the switch — the wormhole map puts the card there
// ping (bug 61): a crosshair once back at the saved spot — only for Follow me / a portrait click, not a card click
type WhReturn = (solarSystemId: string, sw: number, sh: number, at?: ScreenAt, ping?: boolean) => boolean;
let whReturnHandler: WhReturn | null = null;
export const setWhReturnHandler = (fn: WhReturn | null) => {
  whReturnHandler = fn;
};
export const requestWhReturn = (solarSystemId: string, sw: number, sh: number, at?: ScreenAt, ping?: boolean) =>
  whReturnHandler ? whReturnHandler(String(solarSystemId), sw, sh, at, ping) : false;
export const closeRegionMap = () => {
  current = null;
  emit();
};
export const useRegionMapSystem = () =>
  useSyncExternalStore(
    cb => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );

// half wormhole card clicked (18 Oct 2026): back on the wormhole map, show that system with a
// shrinking crosshair (AllianceWhPing, inside the wormhole map's drawing)
// noMove (bug 15): only the crosshair, the map is NOT moved to bring the system on screen
let whPing: { id: string; seq: number; noMove?: boolean } | null = null;
const whListeners = new Set<() => void>();
export const requestWhPing = (solarSystemId: string, noMove = false) => {
  whPing = { id: String(solarSystemId), seq: Date.now(), noMove };
  whListeners.forEach(l => l());
};
export const useWhPingRequest = () =>
  useSyncExternalStore(
    cb => {
      whListeners.add(cb);
      return () => whListeners.delete(cb);
    },
    () => whPing,
  );

// bug 63 (2 Nov 2026): ONE Follow me for both maps (tick box + picked pilot), remembered per browser
const FOLLOW_KEY = 'alRegionMapFollow';
const FOLLOW_WHO_KEY = 'alRegionMapFollowWho'; // bug 58: eve id of the picked pilot ('' = main pilot)
const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    // browser storage not available: the choice just isn't remembered
  }
};
export type FollowState = { on: boolean; who: string };
let followState: FollowState = { on: lsGet(FOLLOW_KEY) === '1', who: lsGet(FOLLOW_WHO_KEY) ?? '' };
const followListeners = new Set<() => void>();
const followEmit = () => followListeners.forEach(l => l());
export const setFollowOn = (on: boolean) => {
  if (followState.on === on) return;
  followState = { ...followState, on };
  lsSet(FOLLOW_KEY, on ? '1' : '0');
  followEmit();
};
export const setFollowWhoId = (who: string) => {
  if (followState.who === who) return;
  followState = { ...followState, who };
  lsSet(FOLLOW_WHO_KEY, who);
  followEmit();
};
export const useFollowState = () =>
  useSyncExternalStore(
    cb => {
      followListeners.add(cb);
      return () => followListeners.delete(cb);
    },
    () => followState,
  );
export const getFollowOn = () => followState.on;

// bug 42 "Purple outline" tick box (moved to the top bar by bug 65, 2 Nov 2026): '0' = unticked, default ticked
const OUTLINE_KEY = 'alRegionMapOutline';
let outlineOn = lsGet(OUTLINE_KEY) !== '0';
const outlineListeners = new Set<() => void>();
export const setOutlineOn = (on: boolean) => {
  if (outlineOn === on) return;
  outlineOn = on;
  lsSet(OUTLINE_KEY, on ? '1' : '0');
  outlineListeners.forEach(l => l());
};
export const useOutlineOn = () =>
  useSyncExternalStore(
    cb => {
      outlineListeners.add(cb);
      return () => outlineListeners.delete(cb);
    },
    () => outlineOn,
  );
