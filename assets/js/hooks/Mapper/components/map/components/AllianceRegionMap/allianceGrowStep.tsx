// Alliance Map theme, 23 Dec 2026: a half system widens into a full one while the region map zooms in on it.
// How far it has got (0 = half, 1 = full) changes at every step of the zoom, so it is kept here and only that ONE
// half system is drawn again; before, every step drew the whole region map again.
import { ReactElement, useSyncExternalStore } from 'react';

let grown = 0;
const subs = new Set<() => void>();
export const setGrown = (f: number) => {
  grown = f;
  subs.forEach(s => s());
};
const watch = (cb: () => void) => {
  subs.add(cb);
  return () => {
    subs.delete(cb);
  };
};

export const GrowStep = ({ draw }: { draw: (f: number) => ReactElement }) =>
  draw(useSyncExternalStore(watch, () => grown));
