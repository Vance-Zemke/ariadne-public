// bug 46 (1 Nov 2026): while a half card zooms in for "Go to wormhole map", an exact copy of the REAL
// wormhole-map card fades in over it (bug 41 read it from the hidden wormhole map), so at the switch every word,
// icon and number is already where the real card has it. The copy keeps the real card's own CSS (the Appearance
// settings are set on a wrapper round BOTH maps, so they apply here too). Scaled so its height fills the half
// card; its width follows the half card as it widens (the card's rows lay themselves out, text cut with "…").

import { useLayoutEffect, useRef } from 'react';
import { RealCardLook } from './allianceRealCardLook';

export const RealCardCopy = ({ look, w, h }: { look: RealCardLook; w: number; h: number }) => {
  const ref = useRef<HTMLDivElement>(null);
  const k = h / Math.max(1, look.visH); // uniform scale, no stretched text
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    box.innerHTML = look.html;
    const el = box.firstElementChild as HTMLElement | null;
    if (!el) return;
    el.style.position = 'relative';
    el.style.left = '0';
    el.style.top = '0';
    el.style.margin = '0';
    el.style.pointerEvents = 'none';
  }, [look.html]);
  // every frame of the widening: the copy's width in its own (zoomed) CSS pixels
  useLayoutEffect(() => {
    const el = ref.current?.firstElementChild as HTMLElement | null;
    if (!el) return;
    el.style.width = `${w / k / look.zoom}px`;
    el.style.height = `${h / k / look.zoom}px`;
  });
  return (
    <div
      ref={ref}
      style={{ width: w / k, height: h / k, transform: `scale(${k})`, transformOrigin: '0 0', pointerEvents: 'none' }}
    />
  );
};
