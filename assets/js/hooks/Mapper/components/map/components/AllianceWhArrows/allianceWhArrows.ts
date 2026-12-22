// Alliance Map theme — bug 187 (17 Nov 2026): which end of a wormhole connection is its K162 side.
// The server lists every wormhole signature on the map that has a type and a "Leads to" system
// (event get_alliance_wh_ends, a read). A signature in system A that leads to system B says what the A end
// of the A-B connection is: type K162 = the exit side, any other wormhole type = the side with the type.
// Kept in one shared list per browser tab; asked again whenever signatures change.
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand } from '@/hooks/Mapper/types/mapHandlers';

const K162 = 'K162';
const WH_TYPE = /^[A-Z]\d{3}$/;

type EndRow = { s: number | string; l: number | string; t: string; e?: string | null };

// "<system>|<leads to>" → the signature's code in that system (for the route list: which signature to jump through)
let sigCodes: Record<string, string> = {};
export const useWhSigCodes = () => useSyncExternalStore(subscribe, () => sigCodes);

// "<system>|<leads to>" → 'k' (this end is the K162 side), 't' (this end has the wormhole type) or '' (unclear)
let sides: Record<string, string> = {};
// "<system>|<leads to>" → the wormhole type seen at that end when it is not K162 (for the Roll assistant: the hole's mass)
let whTypes: Record<string, string> = {};
export const getWhType = (a: number | string, b: number | string) => whTypes[`${a}|${b}`] ?? whTypes[`${b}|${a}`] ?? '';
// WH prediction: what the end in `system` of its wormhole to `leadsTo` shows ('k', 't' or '')
export const getWhSide = (system: number | string, leadsTo: number | string) => sides[`${system}|${leadsTo}`] ?? '';
export const useWhSides = () => useSyncExternalStore(subscribe, () => sides);
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const setWhEnds = (rows?: EndRow[] | null) => {
  const seen: Record<string, { k: boolean; t: boolean }> = {};
  const codes: Record<string, string> = {};
  const types: Record<string, string> = {};
  for (const row of rows ?? []) {
    if (row.e) codes[`${row.s}|${row.l}`] = `${row.e}`;
    const type = `${row.t ?? ''}`.trim().toUpperCase();
    const isK = type === K162;
    if (!isK && !WH_TYPE.test(type)) continue;
    const key = `${row.s}|${row.l}`;
    const cur = (seen[key] ??= { k: false, t: false });
    if (isK) cur.k = true;
    else {
      cur.t = true;
      types[key] = type;
    }
  }
  // a type corrected to another type (H296 to C248) is a change too: "Looking for" reads the types
  const sameTypes = JSON.stringify(types) === JSON.stringify(whTypes);
  whTypes = types;
  const next: Record<string, string> = {};
  Object.keys(seen)
    .sort()
    .forEach(key => {
      const { k, t } = seen[key];
      next[key] = k === t ? '' : k ? 'k' : 't';
    });
  const sameCodes = JSON.stringify(codes) === JSON.stringify(sigCodes);
  if (JSON.stringify(next) === JSON.stringify(sides) && sameCodes && sameTypes) return;
  sides = next;
  if (!sameCodes) sigCodes = codes;
  subs.forEach(f => f());
};

/** 1 = the K162 side is the target end, -1 = the K162 side is the source end, 0 = not known (or the ends disagree) */
export function useWhDirection(source: string, target: string, on: boolean): 1 | -1 | 0 {
  const a = useSyncExternalStore(subscribe, () => (on ? (sides[`${source}|${target}`] ?? '') : ''));
  const b = useSyncExternalStore(subscribe, () => (on ? (sides[`${target}|${source}`] ?? '') : ''));
  return useMemo(() => {
    const fwd = a === 't' || b === 'k';
    const back = a === 'k' || b === 't';
    return fwd === back ? 0 : fwd ? 1 : -1;
  }, [a, b]);
}

/** keeps the shared list up to date: when the map opens, and again when anyone changes signatures */
export const useWhEndsLoader = () => {
  const { outCommand } = useMapState();
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const load = useCallback(async () => {
    try {
      const res = (await outCommand({ type: OutCommand.getAllianceWhEnds, data: {} })) as { ends?: EndRow[] };
      setWhEnds(res?.ends);
    } catch (err) {
      console.error('Ariadne: could not load the wormhole ends for the arrow heads', err);
    }
  }, [outCommand]);

  useEffect(() => {
    load();
    const again = [setTimeout(load, 2000), setTimeout(load, 6000)]; // in case the map wasn't loaded on the server yet
    return () => {
      clearTimeout(timer.current);
      again.forEach(clearTimeout);
    };
  }, [load]);

  // several changes close together → one reload
  useMapEventListener(event => {
    if (event.name !== Commands.signaturesUpdated && event.name !== Commands.init && event.name !== Commands.addSystems)
      return;
    clearTimeout(timer.current);
    timer.current = setTimeout(load, 400);
  });
};
