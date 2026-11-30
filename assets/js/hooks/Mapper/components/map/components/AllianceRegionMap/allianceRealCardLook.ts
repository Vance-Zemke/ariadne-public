// bug 41 (1 Nov 2026): when going back to the wormhole map from a half card, the half card turns into the
// REAL wormhole-map card's look (solid border in its colour + thickness, its fill) while the map zooms in.
// The wormhole map is only covered by the region map, so its card is still on the page: we read how it looks right
// now, which follows each person's own settings (colour border by sec status, simpler k-space colours, status
// fills, border thickness, home look, ...) by itself.

export type RealCardLook = {
  border: string; // border colour
  borderW: number; // border thickness, in region-map units
  radius: number; // corner, in region-map units
  bg: string; // background colour
  bgImage: string; // e.g. the status tint gradient ('' = none)
  nebula: string; // the faction picture behind k-space cards ('' = none)
  nebulaOpacity: number;
  // bug 46: the real card itself (its text, icons, statics) to fade in as an exact copy
  html: string;
  zoom: number; // the card's own CSS zoom (0.5)
  visH: number; // its height as drawn on the wormhole map (CSS height × zoom, e.g. 40)
};

const px = (v: string) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

/** How the system's card looks on the wormhole map right now, scaled so its width = boxW (region-map units). */
export const readRealCardLook = (systemId: string, boxW: number): RealCardLook | null => {
  try {
    const node = document.querySelector(`.react-flow__node[data-id="${CSS.escape(systemId)}"]`);
    if (!node) return null;
    // the card's parts sit side by side inside the node (e.g. the little bookmark pills come FIRST), so take the
    // BIGGEST element (two levels deep) that has a border: that is the card itself (ours or Wanderer's own)
    const cands: Element[] = [];
    for (const a of Array.from(node.children)) cands.push(a, ...Array.from(a.children));
    let best: { el: Element; cs: CSSStyleDeclaration; w: number } | null = null;
    for (const el of cands) {
      const cs = getComputedStyle(el);
      if (cs.borderTopStyle === 'none' || px(cs.borderTopWidth) <= 0) continue;
      const w = px(cs.width) || (el as HTMLElement).offsetWidth; // CSS width before the card's own zoom
      if (w > (best?.w ?? 0)) best = { el, cs, w };
    }
    if (best) {
      const { el, cs, w } = best;
      const k = boxW / w;
      const h = px(cs.height) || (el as HTMLElement).offsetHeight || w / 2.75;
      const rr = cs.borderTopLeftRadius;
      const r = rr.trim().endsWith('%') ? (px(rr) / 100) * h : px(rr);
      const after = getComputedStyle(el, '::after');
      const neb = after.backgroundImage && after.backgroundImage !== 'none' ? after.backgroundImage : '';
      return {
        border: cs.borderTopColor,
        borderW: px(cs.borderTopWidth) * k,
        radius: Math.min(r, h / 2) * k,
        bg: cs.backgroundColor,
        bgImage: cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : '',
        nebula: neb,
        nebulaOpacity: neb ? px(after.opacity) : 0,
        html: el.outerHTML,
        zoom: px(cs.zoom) || 1,
        visH: h * (px(cs.zoom) || 1),
      };
    }
    return null;
  } catch {
    return null;
  }
};
