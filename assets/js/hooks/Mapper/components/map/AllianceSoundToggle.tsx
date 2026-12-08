// Alliance Map theme - the "Sounds" button on the top bar of both maps (8 Dec 2026): switches the message sounds on
// and off. It is the same setting as "Play a sound with on-screen messages" in Map settings, Appearance.
// place "row" = in the wormhole map's top row (left of "Region map"); it remembers where on the screen it is.
// place "same" = the region map: drawn at that same spot of the screen, so the button does not move between the maps.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { useAllianceAppearance } from './allianceAppearance';
import { previewPing } from './alliancePing';

let lastPos: { left: number; top: number } | null = null;

export const AllianceSoundToggle = ({ place }: { place: 'row' | 'same' }) => {
  const {
    storedSettings: { interfaceSettings, setInterfaceSettings },
  } = useMapRootState();
  const a = useAllianceAppearance();
  const ref = useRef<HTMLButtonElement>(null);
  const [, redraw] = useState(0);
  // in the row: note where the button is (the row can shift when the window changes)
  useEffect(() => {
    if (place !== 'row') return;
    const note = () => {
      const r = ref.current?.getBoundingClientRect();
      if (r && r.width) lastPos = { left: Math.round(r.left), top: Math.round(r.top) };
    };
    note();
    const t = setInterval(note, 1000);
    window.addEventListener('resize', note);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', note);
    };
  }, [place]);
  useEffect(() => {
    if (place !== 'same') return;
    const again = () => redraw(x => x + 1);
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [place]);
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  if (!isAlliance) return null;
  const on = a.msgSound === 1;
  const toggle = () => {
    setInterfaceSettings(prev => ({
      ...prev,
      allianceAppearance: { ...(prev.allianceAppearance ?? {}), msgSound: on ? 0 : 1 },
    }));
    // switched on: the chime once, at the volume that is set
    if (!on) previewPing(a.msgSoundVol);
  };
  const button = (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      onPointerDown={e => e.stopPropagation()}
      className={clsx(
        'flex items-center gap-1.5 h-7 px-2.5 border bg-stone-900/80 text-[13px] rounded whitespace-nowrap cursor-pointer hover:bg-stone-800',
        on ? 'border-green-500 text-stone-100' : 'border-stone-600 text-stone-400',
      )}
      style={
        place === 'same'
          ? {
              position: 'fixed',
              zIndex: 60,
              left: lastPos ? lastPos.left : 'calc(50% - 420px)',
              top: lastPos ? lastPos.top : 8,
            }
          : undefined
      }
      data-al-tip={on ? 'Sounds are on' : 'Sounds are off'}
    >
      <i className={clsx('pi text-[12px]', on ? 'pi-volume-up' : 'pi-volume-off')} />
      <span>Sounds</span>
    </button>
  );
  // the region map's controls sit in a box that is moved with a transform, where "fixed" would not be the screen
  return place === 'same' ? createPortal(button, document.body) : button;
};
