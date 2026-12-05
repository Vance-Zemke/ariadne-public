// Alliance Map theme — Rolling Assistant: which connection the window is open for (one per browser tab).
// The maths and everything drawn inside the window are in allianceRollPage.ts.
import { useSyncExternalStore } from 'react';

// free = opened from the empty map: no connection, so nothing is filled in from the map
export type RollTarget = { source: string; target: string; free?: boolean };
let rollTarget: RollTarget | null = null;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const openRoll = (t: RollTarget) => {
  rollTarget = t;
  subs.forEach(f => f());
};
export const closeRoll = () => {
  rollTarget = null;
  subs.forEach(f => f());
};
export const useRollTarget = () => useSyncExternalStore(subscribe, () => rollTarget);
