// Alliance Map theme - the "Sounds" button (8 Dec 2026): switches the message sounds on and off. It is the same
// setting as "Play a sound with on-screen messages" in Map settings, Appearance.
// 13 Dec 2026: it sits beside the Ariadne version at the top left (AllianceVersionTag), the same spot on both maps.
import type { CSSProperties } from 'react';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { useAllianceAppearance } from './allianceAppearance';
import { previewPing } from './alliancePing';

export const AllianceSoundToggle = ({ style }: { style?: CSSProperties }) => {
  const {
    storedSettings: { interfaceSettings, setInterfaceSettings },
  } = useMapRootState();
  const a = useAllianceAppearance();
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
  return (
    <button
      type="button"
      onClick={toggle}
      onPointerDown={e => e.stopPropagation()}
      className={clsx(
        'flex items-center gap-1.5 h-7 px-2.5 border bg-stone-900/80 text-[13px] rounded whitespace-nowrap cursor-pointer hover:bg-stone-800',
        on ? 'border-green-500 text-stone-100' : 'border-stone-600 text-stone-400',
      )}
      style={style}
      data-al-tip={on ? 'Sounds are on' : 'Sounds are off'}
    >
      <i className={clsx('pi text-[12px]', on ? 'pi-volume-up' : 'pi-volume-off')} />
      <span>Sounds</span>
    </button>
  );
};
