// Alliance Map theme — remembers where the Map settings window was moved to and its size.
// Saved per browser (localStorage), like the other interface settings. Not shared with anyone.
import { CSSProperties, useCallback, useRef, useState } from 'react';
import { Dialog } from 'primereact/dialog';

type Place = { left: number; top: number; width: number; height: number };

const read = (key: string): Place | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if ([p.left, p.top, p.width, p.height].every(v => typeof v === 'number' && isFinite(v))) return p;
  } catch {
    /* storage blocked or bad data: just use the default */
  }
  return null;
};

const write = (key: string, p: Place) => {
  try {
    localStorage.setItem(key, JSON.stringify(p));
  } catch {
    /* ignore */
  }
};

// Keep the window fully on screen (e.g. after the browser window was made smaller).
const fit = (p: Place, minW: number, minH: number): Place => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.max(Math.min(p.width, vw - 8), Math.min(minW, vw));
  const height = Math.max(Math.min(p.height, vh - 8), Math.min(minH, vh));
  const left = Math.min(Math.max(p.left, 0), Math.max(vw - width, 0));
  // top must not be 0: PrimeReact treats top 0 as "never dragged" and resizes twice as fast.
  const top = Math.min(Math.max(p.top, 1), Math.max(vh - height, 1));
  return { left, top, width, height };
};

const px = (v: string, fallback: number) => (v.endsWith('px') ? parseFloat(v) : fallback);

/**
 * Returns the props for a PrimeReact Dialog: `ref`, `style`, `onDragEnd`, `onResizeEnd`.
 * First time (nothing saved): default size, centred. After a move/resize: reopens there.
 */
export const useRememberedDialog = (
  key: string,
  size: { width: number; height: number; minWidth: number; minHeight: number },
) => {
  const ref = useRef<Dialog>(null);

  // Worked out once when the window opens, so React never overwrites PrimeReact's own drag/resize.
  const [style] = useState<CSSProperties>(() => {
    const saved = read(key);
    if (!saved) return { ...size };
    const p = fit(saved, size.minWidth, size.minHeight);
    return {
      minWidth: size.minWidth,
      minHeight: size.minHeight,
      width: p.width,
      height: p.height,
      position: 'fixed',
      left: p.left,
      top: p.top,
      margin: 0,
    };
  });

  const save = useCallback(() => {
    const el = ref.current?.getElement();
    if (!el) return;
    const r = el.getBoundingClientRect();
    write(key, {
      left: px(el.style.left, r.left),
      top: px(el.style.top, r.top),
      width: px(el.style.width, r.width),
      height: px(el.style.height, r.height),
    });
  }, [key]);

  return { ref, style, onDragEnd: save, onResizeEnd: save };
};
