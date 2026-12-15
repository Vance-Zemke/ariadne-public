// Alliance Map theme — the "Back" button's memory (13 Dec 2026): the region maps looked at before the one shown,
// newest last, and the region map that was on screen when the region map closed. Kept for this browser tab only
// (the region map is rebuilt every time it opens, so this cannot live inside it).
import { useSyncExternalStore } from 'react';
import { hubStartId } from './allianceHubView';
import { openRegionMap, saveWhViewNow } from './allianceRegionStore';

export type BackView = { x: number; y: number; k: number };
// region = region id (or the Thera view's own id), focus = the system the map was on, view = where the map was
export type RegionBackEntry = { region: string; focus: string; view: BackView | null; hub: string | null };

let list: RegionBackEntry[] = [];
let left: RegionBackEntry | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const sub = (cb: () => void) => {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
};

export const pushRegionBack = (e: RegionBackEntry) => {
  list = [...list, e].slice(-30);
  emit();
};
export const popRegionBack = () => {
  list = list.slice(0, -1);
  emit();
};
export const useRegionBackList = () => useSyncExternalStore(sub, () => list);

// the region map on screen when the region map closed (or was opened again somewhere else)
export const setRegionLeft = (e: RegionBackEntry | null) => {
  if (!e) return;
  left = e;
  emit();
};
export const getRegionLeft = () => left;
export const useRegionLeft = () => useSyncExternalStore(sub, () => left);

// "Back" on the wormhole map: the region map opens again where it was
let restore: { start: string; view: BackView | null; t: number } | null = null;
export const backToRegionLeft = () => {
  if (!left) return;
  const start = left.hub ? hubStartId(left.hub) : left.focus;
  restore = { start, view: left.view, t: Date.now() };
  saveWhViewNow();
  openRegionMap(start);
};
// read by the region map when it opens (not cleared here: React's double first render in dev reads it twice)
export const takeBackRestore = (startId: string) =>
  restore && restore.start === startId && Date.now() - restore.t < 3000 ? restore.view : null;

// the button is always as wide as "Back to" + the longest region name needs, so it never changes size
let longest = '';
export const longestRegionName = (regions: Record<string, string> | undefined) => {
  if (!longest && regions) longest = Object.values(regions).reduce((a, b) => (b.length > a.length ? b : a), '');
  return longest;
};
export const BACK_BTN =
  'flex items-center gap-1 h-7 px-2 border text-[13px] font-semibold rounded cursor-pointer whitespace-nowrap';
export const backBtnLook = (dark: boolean) =>
  dark
    ? 'border-[#2e7d4f] text-[#cfe9d9] bg-[#173f2b] hover:bg-[#1e5238]'
    : 'border-[#3f9a63] text-[#14532d] bg-[#d3efdc] hover:bg-[#bfe6cc]';
