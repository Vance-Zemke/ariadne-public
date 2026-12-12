// Alliance Map theme — 11 Dec 2026: the Ariadne version in small on the top bar, two lines, a little to the right
// of the map's own buttons at the top left (the map name and the icons after it). Those are drawn by the page, not
// by this app, so their right end is measured on the screen and followed when it changes.
import { useEffect, useState } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { ARIADNE_VERSION } from './allianceVersion.ts';

const GAP = 14;
const MONTHS = /\b(January|February|March|April|June|July|August|September|October|November|December)\b/g;
// "10 December 2026, 18:15 EVE time" is shown as "10 Dec 2026, 18:15" (the full words are in Map settings). A copy
// that is not a GitHub update has no date: it shows the pattern of one, so the room it takes can be judged.
const shortVersion = /\d/.test(ARIADNE_VERSION)
  ? ARIADNE_VERSION.replace(MONTHS, m => m.slice(0, 3))
      .replace(/\s*EVE time/i, '')
      .trim()
  : 'XX MMM YYYY, TT:TT';

const pageButtons = () => document.querySelector<HTMLElement>('#mapper ~ div.absolute.left-16');

export const AllianceVersionTag = () => {
  const theme = useMapRootState().storedSettings.interfaceSettings.theme;
  const ours = theme === AvailableThemes.alliance || theme === AvailableThemes.allianceDark;
  const [at, setAt] = useState<{ left: number; top: number; height: number } | null>(null);

  useEffect(() => {
    if (!ours) return;
    const measure = () => {
      const box = pageButtons();
      if (!box) return;
      const r = box.getBoundingClientRect();
      if (!r.width) return;
      setAt(old =>
        old && old.left === r.right + GAP && old.top === r.top && old.height === r.height
          ? old
          : { left: r.right + GAP, top: r.top, height: r.height },
      );
    };
    measure();
    const box = pageButtons();
    const watch = box ? new ResizeObserver(measure) : null;
    if (box) watch?.observe(box);
    window.addEventListener('resize', measure);
    // the page draws its buttons a moment after the map: look a few more times
    const timer = setInterval(measure, 2000);
    return () => {
      watch?.disconnect();
      window.removeEventListener('resize', measure);
      clearInterval(timer);
    };
  }, [ours]);

  if (!ours || !at) return null;
  return (
    <div
      style={{
        position: 'fixed',
        left: at.left,
        top: at.top,
        height: at.height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        fontSize: 10,
        lineHeight: '12px',
        color: '#9aa3ad',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
        zIndex: 5,
      }}
    >
      <span>Ariadne version:</span>
      <span style={{ fontSize: 9 }}>{shortVersion}</span>
    </div>
  );
};
