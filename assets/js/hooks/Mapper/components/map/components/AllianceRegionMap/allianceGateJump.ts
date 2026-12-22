// Alliance Map theme — the "gate jump" maths, shared by the region map (bug 14: neighbour box click) and the
// wormhole map ↔ region map swap (bug 15). picked these values with test sliders on 30 Oct 2026: glide fully
// sideways first (0.7 s, gentle start and stop), then zoom (1.2 s).
export type JumpView = { x: number; y: number; k: number }; // screen = world * k + (x, y)
export type JumpSet = {
  glideAcc: number;
  glideDec: number;
  zoomAcc: number;
  zoomDec: number;
  glideTime: number;
  lead: number;
  time: number;
  peak: number;
};
export const JUMP: JumpSet = {
  glideAcc: 2,
  glideDec: 2,
  zoomAcc: 3,
  zoomDec: 2,
  glideTime: 700,
  lead: 700,
  time: 1200,
  peak: 2.5,
};
// bug 34 (31 Oct 2026): "Animation speed" slider on the region map, next to "Smooth movement" — every gate
// jump and every glide on both maps takes 1 ÷ speed as long. Remembered in this browser.
export const SPEED_KEY = 'alRegionMapSpeed';
export const SPEED_MIN = 0.5;
export const SPEED_MAX = 3;
export const SPEED_DEF = 3; // the starting speed (27 Nov 2026; it was 2.5, before 24 Nov 1)
export const readAnimSpeed = () => {
  try {
    const n = Number(localStorage.getItem(SPEED_KEY));
    return n >= SPEED_MIN && n <= SPEED_MAX ? n : SPEED_DEF;
  } catch {
    return SPEED_DEF;
  }
};
// 24 Nov 2026: both settings are now set in Map settings, Appearance ("Smooth movement on region map",
// "Animation speed on region map"); the maps read them at the moment they move. null = back to the start value
export const SMOOTH_KEY = 'alRegionMapSmooth'; // '0' = unticked; anything else = ticked (the start value)
export const readSmooth = () => {
  try {
    return localStorage.getItem(SMOOTH_KEY) !== '0';
  } catch {
    return true;
  }
};
const saveLS = (key: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, v);
  } catch {
    // no storage: the start values stay
  }
};
export const saveSmooth = (on: boolean | null) => saveLS(SMOOTH_KEY, on === null ? null : on ? '1' : '0');
export const saveAnimSpeed = (v: number | null) => saveLS(SPEED_KEY, v === null ? null : String(v));
// 21 Dec 2026 (trial): while the region map moves, the browser moves the finished picture of it instead of
// painting every shape again at each step. Unticked = the way of before
export const QUICK_KEY = 'alRegionMapQuickMove'; // '0' = unticked; anything else = ticked (the start value)
export const readQuick = () => {
  try {
    return localStorage.getItem(QUICK_KEY) !== '0';
  } catch {
    return true;
  }
};
export const saveQuick = (on: boolean | null) => saveLS(QUICK_KEY, on === null ? null : on ? '1' : '0');
// read like a React ref, always the value of the moment
export const smoothNow = {
  get current() {
    return readSmooth();
  },
};
// the gate jump timing at the chosen speed (the zoom-in depth stays the same)
export const jumpSet = (speed = readAnimSpeed()): JumpSet => ({
  ...JUMP,
  glideTime: JUMP.glideTime / speed,
  lead: JUMP.lead / speed,
  time: JUMP.time / speed,
});
// 0..1 → 0..1: speeds up like t^a, slows down like 1 − (1 − t)^d; the two halves meet at t = a / (a + d) with the
// same speed, so there is no jerk in the middle (a = 1: no speeding up, d = 1: no slowing down)
export const easeAD = (t: number, a: number, d: number) => {
  const x = Math.min(1, Math.max(0, t));
  const m = a / (a + d);
  return x < m ? 0.5 * Math.pow(x / m, a) : 1 - 0.5 * Math.pow((1 - x) / (1 - m), d);
};
// the whole jump: until both the sideways glide and the zoom have finished
export const jumpTotal = (j: JumpSet) => Math.max(j.glideTime, j.lead + j.time, 1);
// the view s ms into a jump from view a to view b (b = the target box at the zoomed-in level); the sideways glide
// and the zoom each have their own time and start; both have reached b at s = jumpTotal(j).
// dy = how far below the screen middle the "middle" sits (region map 40 for its taller header, wormhole map 0)
export const jumpFrame = (
  a: JumpView,
  b: JumpView,
  cw: number,
  ch: number,
  j: JumpSet,
  s: number,
  dy = 0,
): JumpView => {
  const zt = Math.max(1, j.time);
  const g = j.glideTime <= 0 ? 1 : easeAD(s / j.glideTime, j.glideAcc, j.glideDec);
  const z = easeAD((s - j.lead) / zt, j.zoomAcc, j.zoomDec);
  const ax = (cw / 2 - a.x) / a.k;
  const ay = (ch / 2 + dy - a.y) / a.k;
  const bx = (cw / 2 - b.x) / b.k;
  const by = (ch / 2 + dy - b.y) / b.k;
  const k = a.k * Math.pow(b.k / a.k, z); // even by eye: each doubling takes the same share
  const cx = ax + (bx - ax) * g;
  const cy = ay + (by - ay) * g;
  return { k, x: cw / 2 - cx * k, y: ch / 2 + dy - cy * k };
};

// bug 15 (30 Oct 2026: "the system size during the swap must be the same on screen"): the boxes have
// different shapes on the two maps, so only one measure can match exactly — 'width', 'height' or 'area'
type SwapMatch = 'width' | 'height' | 'area';
export const SWAP_MATCH = 'area' as SwapMatch;
// the zoom that shows a box of w × h (map units) as big on screen as a box now shown sw × sh pixels
export const swapZoom = (sw: number, sh: number, w: number, h: number) => {
  if (SWAP_MATCH === 'width') return sw / w;
  if (SWAP_MATCH === 'height') return sh / h;
  return Math.sqrt((sw * sh) / (w * h));
};
