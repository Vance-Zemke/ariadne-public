// Alliance Map theme, 23 Dec 2026 (trial): moving or zooming the wormhole map does less work.
// React Flow moves the whole map by itself; our layers over it only have to follow. Before, each of them was
// worked out again at every small step. Now only the one <g> that holds a layer gets the new place.
// Unticked in Map settings → Appearance = every layer is worked out again at every step, as before.
import { createElement, ReactNode } from 'react';
import { useStore } from 'reactflow';

const KEY = 'alWhMapLightMove'; // '0' = unticked; anything else = ticked (the start value)
const read = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};
let light = read(); // asked at every step, so kept here instead of read from the browser's storage each time

export const whLightOn = () => light;
export const saveWhLight = (on: boolean | null) => {
  try {
    if (on === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // no storage: it holds until the page is loaded again
  }
  light = on ?? true;
};

type Transform = [number, number, number];
const REST: Transform = [0, 0, 1];

/** The map's place and zoom, followed only while `active` (there is something to draw); else a fixed value. */
export const useTransformWhile = (active: boolean): Transform => useStore(s => (active || !light ? s.transform : REST));

/** Holds a layer drawn in the map's own coordinates and moves it along with the map; what is in it is not redrawn. */
export const FollowMapG = ({ children }: { children: ReactNode }) => {
  const [x, y, zoom] = useStore(s => s.transform);
  return createElement('g', { transform: `translate(${x} ${y}) scale(${zoom})` }, children);
};

// Only systems on (or just beside) the screen get their inside drawn, and that is checked at most 5 times a second.
// A fast drag got ahead of the check, so systems came in empty for a moment. Now one whole screen more on every
// side counts as on screen, so a system is filled in long before it is dragged into view.
type Area = { x: number; y: number; width: number; height: number };
export const withSpare = (v: Area): Area =>
  light ? { x: v.x - v.width, y: v.y - v.height, width: v.width * 3, height: v.height * 3 } : v;
