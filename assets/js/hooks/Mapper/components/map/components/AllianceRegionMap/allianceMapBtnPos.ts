// 10 Dec 2026, his wish: the "Region map" button (wormhole map) and the "Back to wormhole map" button (region map)
// "on the same top level (same place)" and the same size. The wormhole map's button notes where on the screen it
// is; the region map draws its button at that spot (the way the "Sounds" button does it, AllianceSoundToggle.tsx).
let pos: { left: number; top: number; bottom: number } | null = null;
export const noteMapBtnPos = (r: DOMRect | undefined) => {
  if (r && r.width) pos = { left: Math.round(r.left), top: Math.round(r.top), bottom: Math.round(r.bottom) };
};
export const mapBtnPos = () => pos;
