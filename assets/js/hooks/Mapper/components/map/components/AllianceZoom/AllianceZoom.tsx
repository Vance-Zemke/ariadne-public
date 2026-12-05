// Alliance Map theme — "Map zoom" slider (Map settings → Appearance, first row). 15 Oct 2026.
// For people without a mouse wheel. The slider shows the map's LIVE zoom and moving it zooms the map
// round the middle of the screen. Nothing extra is saved: Wanderer already remembers each person's zoom
// (the map's viewport) in their own browser.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useReactFlow, useStore } from 'reactflow';

// "100%" is a fixed LABEL for the size settled on and tested all through 15 Oct 2026 (real map zoom 1.5,
// box 165x60 on screen) — not the box's bare/unscaled size (110x40, which is smaller). This number never changes
// by itself; it's the same for every pilot, permanently, until someone edits this one line. 150% = 1.5x THIS size.
export const MAP_ZOOM_BASELINE = 1.5;
export const MAP_ZOOM_MIN = 15; // % of the baseline (≈ the map's own lowest real zoom, 0.2)
export const MAP_ZOOM_MAX = 165; // % of the baseline — the map's own highest real zoom (2.5) is reached here; past this the slider would do nothing
export const MAP_ZOOM_DEFAULT = 90; // 5 Dec 2026 (was 120)

let zoomPct = MAP_ZOOM_DEFAULT; // the map's current zoom, in %
let wanted: number | null = null; // a zoom the slider asked for, not yet done
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const tell = () => listeners.forEach(fn => fn());

// the last zoom the person chose with the slider (or its reset arrow), in % — remembered in this browser
const MINE_KEY = 'alMapZoomMine';
const readMine = () => {
  try {
    const n = Number(localStorage.getItem(MINE_KEY));
    return n >= MAP_ZOOM_MIN && n <= MAP_ZOOM_MAX ? Math.round(n) : MAP_ZOOM_DEFAULT;
  } catch {
    return MAP_ZOOM_DEFAULT;
  }
};
let mine = readMine();
const saveMine = (pct: number) => {
  mine = Math.round(pct);
  try {
    localStorage.setItem(MINE_KEY, String(mine));
  } catch {
    // not saved: the button still works until the page is loaded again
  }
};

// used by the slider in the Appearance tab
export const useMapZoomPercent = () => useSyncExternalStore(subscribe, () => zoomPct);
export function requestMapZoom(pct: number) {
  wanted = Math.min(MAP_ZOOM_MAX, Math.max(MAP_ZOOM_MIN, pct));
  saveMine(wanted);
  tell();
}
// the top row's "Reset zoom" button: back to the last zoom the person set with the slider (kept per browser),
// after something else (Wanderer's "centre on this system") has zoomed the map by itself
export const useMyMapZoom = () => useSyncExternalStore(subscribe, () => mine);
export const backToMyMapZoom = () => requestMapZoom(mine);
// used by the Appearance tab's "Reset all to default" button, which otherwise never touched Map zoom at all
// (found 15 Oct 2026 — it only reset the sliders below Map zoom, not Map zoom itself)
export const resetMapZoom = () => requestMapZoom(MAP_ZOOM_DEFAULT);
const useWanted = () => useSyncExternalStore(subscribe, () => wanted);

// mounted inside the map (Map.tsx): passes the live zoom out, does the zooms the slider asks for, and saves
// wherever the camera actually ends up (onSaveViewport = Map.tsx's own onChangeViewport, the SAME function a
// mouse-wheel zoom uses to remember your zoom).
//
// React Flow only calls that itself for a real mouse/touch event, never for code like ours (checked in its own
// source, 15 Oct 2026), so we save it ourselves — but NOT by reading the camera straight after asking it to move
// (tried that first: react-flow's own store hadn't actually finished updating yet at that exact instant, so it
// only worked sometimes). Instead we save from THIS effect, which is driven by the store's live zoom value and so
// only runs once react-flow has truly finished updating — a short pause (400ms) after the LAST change, so a drag
// or a fast run of slider moves is saved once, not on every tiny step in between.
//
// Map.tsx's own MapViewport type is written too narrowly ({ zoom: 1; x: 0; y: 0 }, literal values only — a
// pre-existing Wanderer slip, not ours; its own onMoveEnd handler works round it with a // @ts-ignore a few
// lines up in that file). We take any {x,y,zoom} here rather than copy that mistake into our own file.
export const AllianceZoom = ({
  onSaveViewport,
}: {
  onSaveViewport?: (v: { x: number; y: number; zoom: number }) => void;
}) => {
  const [x, y, zoom] = useStore(s => s.transform);
  const ask = useWanted();
  const { zoomTo } = useReactFlow();
  const saveRef = useRef(onSaveViewport);
  saveRef.current = onSaveViewport;

  useEffect(() => {
    const pct = Math.round((zoom / MAP_ZOOM_BASELINE) * 100);
    if (pct !== zoomPct) {
      zoomPct = pct;
      tell();
    }
    const t = setTimeout(() => saveRef.current?.({ x, y, zoom }), 400);
    return () => clearTimeout(t);
  }, [x, y, zoom]);

  useEffect(() => {
    if (ask == null) return;
    wanted = null;
    zoomTo((ask / 100) * MAP_ZOOM_BASELINE); // zooms round the middle of the screen
  }, [ask, zoomTo]);

  return null;
};
