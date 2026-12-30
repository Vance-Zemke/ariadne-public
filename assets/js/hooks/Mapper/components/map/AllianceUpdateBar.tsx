// Alliance Map theme — 30 Dec 2026: "Ariadne has been updated". A page keeps running the version it was opened
// with until someone presses F5, even through a server restart (the map reconnects by itself). Every 2 minutes, and
// when the tab is shown again, the page asks the server about app.js and app.css; when either has changed since the
// page was opened, a box on the top bar, just right of the "Sounds" button, says so with a "Refresh now" button.
// It never refreshes by itself: the person may be typing a signature or flying a route.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const FILES = ['/assets/app.js', '/assets/app.css'];
const EVERY_MS = 2 * 60 * 1000;
const GAP = 12;
const BOX_H = 28;

// what the server says about the two files now; null = no clear answer (server restarting, no network)
const stamp = async (): Promise<string | null> => {
  try {
    const parts = await Promise.all(
      FILES.map(async f => {
        const r = await fetch(f, { method: 'HEAD', cache: 'no-store' });
        if (!r.ok) return null;
        const h = r.headers;
        return h.get('etag') || h.get('last-modified') || h.get('content-length') || '';
      }),
    );
    return parts.some(p => p === null) ? null : parts.join('|');
  } catch {
    return null;
  }
};

// true once the server has a newer app.js or app.css than the one this page was opened with
const useNewVersion = () => {
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    let first: string | null = null;
    let stop = false;
    const check = async () => {
      if (stop) return;
      const s = await stamp();
      if (stop || s === null || s === '|') return;
      if (first === null) first = s;
      else if (s !== first) {
        stop = true;
        setChanged(true);
      }
    };
    check();
    const timer = setInterval(check, EVERY_MS);
    const shown = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', shown);
    window.addEventListener('online', check);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', shown);
      window.removeEventListener('online', check);
    };
  }, []);
  return changed;
};

const soundsButton = () => document.querySelector<HTMLElement>('button[data-al-tip^="Sounds are"]');

// top / height = the top bar's row (from AllianceVersionTag); fallbackLeft is used until the Sounds button is found
export const AllianceUpdateBar = ({
  top,
  height,
  fallbackLeft,
}: {
  top: number;
  height: number;
  fallbackLeft: number;
}) => {
  const changed = useNewVersion();
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!changed) return;
    const measure = () => {
      const r = soundsButton()?.getBoundingClientRect();
      const x = r && r.width ? Math.round(r.right + GAP) : fallbackLeft;
      setLeft(old => (old === x ? old : x));
    };
    measure();
    const timer = setInterval(measure, 2000);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [changed, fallbackLeft]);

  if (!changed || left === null) return null;
  return createPortal(
    <div
      style={{
        position: 'fixed',
        left,
        top: Math.round(top + (height - BOX_H) / 2),
        height: BOX_H,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0 3px 0 10px',
        border: '1px solid #f59e0b',
        borderRadius: 4,
        background: 'rgba(69, 26, 3, 0.94)',
        color: '#fde68a',
        fontSize: 12,
        whiteSpace: 'nowrap',
        pointerEvents: 'auto',
      }}
    >
      <span>Ariadne has been updated. Refresh this page (F5) to get the new version.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="h-[22px] px-2 rounded border border-amber-400 bg-amber-500 text-stone-950 text-[12px] font-semibold hover:bg-amber-400 cursor-pointer"
      >
        Refresh now
      </button>
    </div>,
    document.body,
  );
};
