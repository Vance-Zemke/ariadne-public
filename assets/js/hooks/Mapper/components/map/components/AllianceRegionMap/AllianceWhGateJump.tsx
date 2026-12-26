// Alliance Map theme — bug 15 (30 Oct 2026): the "gate jump" between the wormhole map and the region map.
// Lives inside the wormhole map's drawing (React Flow), Alliance themes only.
//  - "Go to region map": remember where the wormhole map is (position + zoom), glide that system to the middle,
//    zoom in on it, then open the region map zoomed in on the same system (it zooms out by itself). The hidden
//    wormhole map is put straight back to the remembered spot.
//  - Half card "Go to wormhole map" (region map): the wormhole map starts zoomed in on that wormhole system, zooms
//    out, then glides back to EXACTLY the remembered position + zoom ("keeping the original position is VITAL").
// Same timing as the region map's own gate jump (allianceGateJump.ts). "Smooth movement" unticked = no animation.
import { useEffect, useRef } from 'react';
import { useOnViewportChange, useReactFlow, useStoreApi, Viewport } from 'reactflow';
import { withSpare } from '../../allianceWhLightMove';
import { useMapState } from '../../MapProvider';
import { measureBox } from './AllianceWhPing';
import { JUMP, JumpSet, JumpView, jumpFrame, jumpSet, jumpTotal, swapZoom } from './allianceGateJump';
import { loadKspaceData } from './allianceKspaceData';
import { readRealCardLook } from './allianceRealCardLook';
import {
  getSavedWhView,
  openRegionMap,
  requestWhPing,
  setSavedWhView,
  setWhViewReader,
  setWhJumpStarter,
  setWhReturnHandler,
  useRegionMapSystem,
} from './allianceRegionStore';

const REGION_W = 166; // the region map's box size (AllianceRegionMap.tsx W, H)
const REGION_H = 50;
const SMOOTH_KEY = 'alRegionMapSmooth'; // the region map's "Smooth movement" tick box ('0' = unticked)
const readSmooth = () => {
  try {
    return localStorage.getItem(SMOOTH_KEY) !== '0';
  } catch {
    return true;
  }
};
const RESTORE_MS = 150; // put the hidden wormhole map back once the region map covers it

export const AllianceWhGateJump = () => {
  const rf = useReactFlow();
  const store = useStoreApi();
  const raf = useRef(0);
  const stop = useRef<(() => void) | null>(null); // a running jump: what a grab / wheel half way does

  // bug 86 (3 Nov 2026): cards came back EMPTY on the wormhole map after flipping maps quickly.
  // Wanderer only draws the inside of cards it thinks are on screen (useUpdateNodes.ts), but it checks at most
  // once per 200 ms and drops the last check, so after a quick jump its list can be out of date. Here: 250 ms
  // after the map stops moving, check again (the same test as Wanderer's, with its 50-unit margin).
  const { update } = useMapState();
  const recheck = useRef(0);
  const recheckVisible = () => {
    window.clearTimeout(recheck.current);
    recheck.current = window.setTimeout(() => {
      const el = document.querySelector('.react-flow__renderer');
      const r = el?.getBoundingClientRect();
      if (!r || !r.width || !r.height) return;
      const a = rf.screenToFlowPosition({ x: r.left, y: r.top });
      const b = rf.screenToFlowPosition({ x: r.right, y: r.bottom });
      const m = 50;
      const v = withSpare({ x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }); // the same area as Wanderer's check
      const visibleNodes = new Set(
        rf
          .getNodes()
          .filter(
            n =>
              n.position.x + (n.width ?? 0) + m > v.x &&
              n.position.x - m < v.x + v.width &&
              n.position.y + (n.height ?? 0) + m > v.y &&
              n.position.y - m < v.y + v.height,
          )
          .map(n => n.id),
      );
      update({ visibleNodes });
    }, 250);
  };
  useOnViewportChange({ onChange: recheckVisible, onEnd: recheckVisible });
  useEffect(() => () => window.clearTimeout(recheck.current), []);
  const recheckRef = useRef(recheckVisible);
  recheckRef.current = recheckVisible;

  // bug 120 (7 Nov 2026): cards still came back EMPTY after opening a region map and very quickly
  // pressing "Back to wormhole map". Putting the hidden wormhole map back to its old spot (restore) is done by
  // code, and a move made by code doesn't always tell Wanderer's visibility check, so its list was still the one
  // from the zoomed-in moment. Now: check again whenever the region map opens or closes, and again a bit later
  // (after the restore and any glide back have finished).
  const regionSys = useRegionMapSystem();
  useEffect(() => {
    recheckRef.current();
    const later = window.setTimeout(() => recheckRef.current(), 700);
    return () => window.clearTimeout(later);
  }, [regionSys]);

  useEffect(() => {
    const cancel = () => {
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
    const interrupt = () => {
      const f = stop.current;
      stop.current = null;
      cancel();
      if (f) f();
    };
    const set = (v: JumpView) => rf.setViewport({ x: v.x, y: v.y, zoom: v.k });
    // bug 50: the wormhole map's drawing area on the page (to swap with the region map at the same screen spot)
    const paneRect = () => {
      const el = (store.getState().domNode as HTMLElement | null) ?? document.querySelector('.react-flow');
      return el ? el.getBoundingClientRect() : null;
    };
    // the system box's centre and size (map units), measured on the page
    const boxOf = (id: string) => {
      const n = rf.getNode(id);
      if (!n) return null;
      const pos = n.positionAbsolute ?? n.position;
      const b = measureBox(id, rf.getViewport().zoom, n);
      return b.w > 0 && b.h > 0 ? { cx: pos.x + b.dx, cy: pos.y + b.dy, w: b.w, h: b.h } : null;
    };
    const run = (j: JumpSet, frame: (s: number, total: number) => void, done: () => void) => {
      const total = jumpTotal(j);
      const t0 = performance.now();
      const step = (now: number) => {
        const s = Math.min(total, now - t0);
        frame(s, total);
        if (s < total) {
          raf.current = requestAnimationFrame(step);
          return;
        }
        raf.current = 0;
        stop.current = null;
        done();
      };
      raf.current = requestAnimationFrame(step);
    };

    setWhViewReader(() => ({ ...rf.getViewport() }));
    // wormhole map → region map
    setWhJumpStarter((id, via) => {
      if (stop.current) return; // a jump is already running
      const saved: Viewport = { ...rf.getViewport() };
      setSavedWhView(saved);
      const restore = () =>
        setTimeout(() => {
          rf.setViewport(saved);
          recheckRef.current(); // bug 120
        }, RESTORE_MS);
      const { width: cw, height: ch } = store.getState();
      const other = !!via && via !== id && !rf.getNode(id); // zoom in on another system (20 Nov 2026)
      const c = boxOf(other && via ? via : id);
      if (!readSmooth() || !c || !cw || !ch) {
        openRegionMap(id); // straight there; the wormhole map hasn't moved
        return;
      }
      loadKspaceData().catch(() => undefined); // the first time per visit: load the region data while zooming in
      const a: JumpView = { x: saved.x, y: saved.y, k: saved.zoom };
      // 31 Oct 2026: zoom in until the box is as big on screen as in the region map's own gate jump
      // (its 166-wide box at 2.5x = 415 px; our 110-wide box needs about 3.8x) — the same zoom factor looked smaller
      const peak = Math.max(JUMP.peak * (REGION_W / c.w), a.k);
      const b: JumpView = { k: peak, x: cw / 2 - c.cx * peak, y: ch / 2 - c.cy * peak };
      stop.current = () => {
        openRegionMap(id); // grabbed half way: swap straight away
        restore();
      };
      const j = jumpSet(); // bug 34: at the chosen animation speed
      run(
        j,
        s => set(jumpFrame(a, b, cw, ch, j, s)),
        () => {
          // the region map starts with its box as big on screen as ours is now
          // bug 47 (1 Nov 2026): and with an exact copy of our card over it, which fades out as it zooms out
          const look = other ? null : readRealCardLook(id, REGION_W); // no copy of another system's card
          // bug 50 (2 Nov 2026): the card is in the middle of OUR drawing area — tell the region map
          // exactly where that is on the screen, so its box doesn't land 40 px lower
          const r = paneRect();
          const at = r ? { x: r.left + cw / 2, y: r.top + ch / 2 } : undefined;
          openRegionMap(id, swapZoom(c.w * peak, c.h * peak, REGION_W, REGION_H), look, at);
          restore();
        },
      );
    });

    // region map (half card) → wormhole map; false = not animated (the caller shows the crosshair instead)
    setWhReturnHandler((id, sw, sh, at, ping) => {
      const saved = getSavedWhView();
      if (!saved) return false;
      interrupt();
      const end = () => {
        rf.setViewport({ x: saved.x, y: saved.y, zoom: saved.zoom }); // EXACTLY the saved numbers
        recheckRef.current(); // bug 120
      };
      const { width: cw, height: ch } = store.getState();
      const c = boxOf(id);
      if (!readSmooth() || !c || !cw || !ch) {
        end();
        return false;
      }
      const a: JumpView = { x: saved.x, y: saved.y, k: saved.zoom };
      const k0 = Math.min(4, Math.max(0.2, swapZoom(sw, sh, c.w, c.h)));
      // bug 50: put the card exactly where the half card is on the screen (not just our middle)
      const r = at ? paneRect() : null;
      const b: JumpView =
        at && r
          ? { k: k0, x: at.x - r.left - c.cx * k0, y: at.y - r.top - c.cy * k0 }
          : { k: k0, x: cw / 2 - c.cx * k0, y: ch / 2 - c.cy * k0 };
      set(b);
      stop.current = end; // grabbed half way: straight to the saved spot
      const j = jumpSet(); // bug 34: at the chosen animation speed
      // bug 61 (2 Nov 2026): once back at the saved spot, a crosshair on the system (not when grabbed half way)
      run(
        j,
        (s, total) => set(jumpFrame(a, b, cw, ch, j, total - s)),
        () => {
          end();
          if (ping) requestWhPing(id, true);
        },
      );
      return true;
    });

    const onGrab = () => {
      if (stop.current) interrupt();
    };
    window.addEventListener('pointerdown', onGrab, true);
    window.addEventListener('wheel', onGrab, { capture: true, passive: true });
    return () => {
      setWhJumpStarter(null);
      setWhReturnHandler(null);
      setWhViewReader(null);
      stop.current = null;
      cancel();
      window.removeEventListener('pointerdown', onGrab, true);
      window.removeEventListener('wheel', onGrab, true);
    };
  }, [rf, store]);

  return null;
};
