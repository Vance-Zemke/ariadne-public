// Alliance Map theme — job S (29 Oct 2026): the region map's quick "blips" (job R) on the WORMHOLE map too.
// Hold Shift and click a system box → everyone on the same map sees a purple splash on it, the pilot's name and a
// number 1-2-3 for a quick series. Same server event as the region map (alliance_region_blip), so a blip shows on
// every map where that system has a box, and one series counts across both maps.
// Works on every theme: our Alliance cards AND Wanderer's own cards (picked A). Drawn as one layer over the
// map (like the rally rings). Since 26 Dec 2026 the blip stands still: a purple frame round the box, no splash and
// no full-screen cut-out (5 blips took a whole map from 5% to 45% CPU).
// Glow, number and name are drawn in SCREEN pixels, so they look the same as on the region map at any map zoom.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Node, useStore } from 'reactflow';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useToast } from '@/hooks/Mapper/ToastProvider';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { useTransformWhile } from '@/hooks/Mapper/components/map/allianceWhLightMove';
import { boxOf, makeAllianceEdge } from '../SolarSystemEdge/allianceEdgeGeometry';
import { Blip, blipSecsText, useRegionBlips } from '../AllianceRegionMap/allianceRegionBlips';
import { useRegionMapSystem } from '../AllianceRegionMap/allianceRegionStore';
import classes from './AllianceWhBlips.module.scss';

const BORDER = 22; // the splash ends as a border this wide round the box (as wide as the number circle), like job R
const MOVE_PX = 5; // pressing, moving more than this and letting go is not a click
const MODE_CLASS = 'alWhBlipMode'; // crosshair pointer on the whole map while Shift is held

type ScreenBox = { x: number; y: number; w: number; h: number; r: number };

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

export const AllianceWhBlips = ({ alliance }: { alliance: boolean }) => {
  const nodeInternals = useStore(s => s.nodeInternals);
  const domNode = useStore(s => s.domNode);
  const appearance = useAllianceAppearance();
  const E = useMemo(() => makeAllianceEdge(appearance), [appearance]);
  const { outCommand } = useMapRootState();
  const { show } = useToast();
  const regionOpen = useRegionMapSystem() !== null; // the region map draws its own note + crosshair
  const blips = useRegionBlips(outCommand, () =>
    show({ severity: 'warn', summary: 'Blip: set a main pilot first', life: 2500 }),
  );
  const sendRef = useRef(blips.send);
  sendRef.current = blips.send;

  // ── Shift held: crosshair + note ──
  const [shiftHeld, setShiftHeld] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift' && !isTyping(e.target)) setShiftHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(false);
    };
    const off = () => setShiftHeld(false);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', off);
    };
  }, []);
  const mode = shiftHeld && !regionOpen;
  useEffect(() => {
    if (!domNode) return;
    domNode.classList.toggle(MODE_CLASS, mode);
    return () => domNode.classList.remove(MODE_CLASS);
  }, [domNode, mode]);

  // ── Shift + left-click on a system box = blip, and nothing else (no select, no drag) ──
  // Caught on the way DOWN (capture) on React Flow's own element, before React Flow / d3 see the press.
  useEffect(() => {
    if (!domNode) return;
    let pressed: { x: number; y: number; id: string } | null = null;
    const nodeOf = (t: EventTarget | null) =>
      ((t as HTMLElement | null)?.closest?.('.react-flow__node') as HTMLElement | null) ?? null;
    const onPress = (e: MouseEvent) => {
      if (!e.shiftKey || e.button !== 0) return;
      const n = nodeOf(e.target);
      if (!n || !n.dataset.id) return;
      e.stopPropagation();
      e.preventDefault();
      if (e.type === 'pointerdown' || !pressed) pressed = { x: e.clientX, y: e.clientY, id: n.dataset.id };
    };
    const onRelease = (e: MouseEvent) => {
      if (!e.shiftKey || e.button !== 0) return;
      if (nodeOf(e.target)) e.stopPropagation();
    };
    const onClick = (e: MouseEvent) => {
      if (!e.shiftKey || e.button !== 0) return;
      const n = nodeOf(e.target);
      if (!n) return;
      e.stopPropagation();
      e.preventDefault();
      const p = pressed;
      pressed = null;
      if (!p || p.id !== n.dataset.id || Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_PX) return;
      sendRef.current(p.id);
    };
    const onMove = (e: PointerEvent) => setShiftHeld(h => (h === e.shiftKey ? h : e.shiftKey));
    domNode.addEventListener('pointerdown', onPress, true);
    domNode.addEventListener('mousedown', onPress, true);
    domNode.addEventListener('pointerup', onRelease, true);
    domNode.addEventListener('mouseup', onRelease, true);
    domNode.addEventListener('click', onClick, true);
    domNode.addEventListener('pointermove', onMove);
    return () => {
      domNode.removeEventListener('pointerdown', onPress, true);
      domNode.removeEventListener('mousedown', onPress, true);
      domNode.removeEventListener('pointerup', onRelease, true);
      domNode.removeEventListener('mouseup', onRelease, true);
      domNode.removeEventListener('click', onClick, true);
      domNode.removeEventListener('pointermove', onMove);
    };
  }, [domNode]);

  // ── where each blipped system's box is on the screen ──
  const [tx, ty, zoom] = useTransformWhile(blips.bySystem.size > 0);
  const boxes: { sys: string; box: ScreenBox; fading: boolean; items: Blip[] }[] = [];
  blips.bySystem.forEach((b, sys) => {
    const node = nodeInternals.get(sys) as Node | undefined;
    if (!node || !node.positionAbsolute) return;
    let cx: number, cy: number, hw: number, hh: number, rc: number;
    const ab = alliance ? boxOf(node, E) : null;
    if (ab) {
      ({ cx, cy, hw, hh, rc } = ab);
    } else {
      hw = (node.width ?? 130) / 2;
      hh = (node.height ?? 34) / 2;
      cx = node.positionAbsolute.x + hw;
      cy = node.positionAbsolute.y + hh;
      rc = 4;
    }
    boxes.push({
      sys,
      fading: b.fading,
      items: b.items,
      box: { x: cx * zoom + tx, y: cy * zoom + ty, w: 2 * hw * zoom, h: 2 * hh * zoom, r: rc * zoom },
    });
  });

  return (
    <>
      {boxes.length > 0 && (
        <div className={clsx(classes.Root, !alliance && classes.Wanderer)}>
          <svg className={classes.Svg}>
            {/* the purple frame round the box (still: the end shape of the old splash, BORDER wide) */}
            {boxes.map(({ sys, box, fading, items }) => (
              <g key={`g${sys}`} className={clsx(classes.Blip, fading && classes.BlipFade)}>
                {items.map(it => (
                  <rect
                    key={it.key}
                    className={classes.BlipGlow}
                    strokeWidth={BORDER}
                    x={box.x - box.w / 2 - BORDER / 2}
                    y={box.y - box.h / 2 - BORDER / 2}
                    width={box.w + BORDER}
                    height={box.h + BORDER}
                    rx={Math.max(box.r, 8) + BORDER / 2}
                  />
                ))}
              </g>
            ))}
            {/* number(s) on the box corner + the pilot's name under the box */}
            {boxes.map(({ sys, box, fading, items }) => {
              const names = [...new Set(items.map(it => it.name))];
              return (
                <g key={`n${sys}`} className={clsx(classes.Blip, fading && classes.BlipFade)}>
                  {items.map((it, i) => (
                    <g key={it.key} transform={`translate(${box.x + box.w / 2 - i * 24},${box.y - box.h / 2})`}>
                      {it.num && <circle className={classes.BlipNum} r={11} />}
                      {it.num && (
                        <text className={classes.BlipNumText} textAnchor="middle" dy={4.5}>
                          {it.n}
                        </text>
                      )}
                      {blipSecsText(it) && (
                        <text className={classes.BlipSecs} textAnchor="middle" y={it.num ? -15 : 4.5}>
                          {blipSecsText(it)}
                        </text>
                      )}
                    </g>
                  ))}
                  {names.map((nm, i) => (
                    <text
                      key={nm}
                      className={classes.BlipName}
                      textAnchor="middle"
                      x={box.x}
                      y={box.y + box.h / 2 + 26 + i * 13}
                    >
                      {nm}
                    </text>
                  ))}
                </g>
              );
            })}
          </svg>
        </div>
      )}
      {mode && (
        <div className={clsx(classes.BlipNote, 'fixed top-11 left-1/2 -translate-x-1/2 z-[50] pointer-events-none')}>
          Blip mode: click a system
        </div>
      )}
    </>
  );
};
