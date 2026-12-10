// Alliance Map theme (9 Dec 2026): which character "Follow character" follows right now, and the crosshair's colour,
// so the top bar can draw a box round that character's portrait. Ariadne themes only; null when nothing is followed.
// Same pick as AllianceFollowMe: the picked character (also while it is waited for), otherwise the main character
// if online, otherwise the first online one.
import { useMemo } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { FOLLOW_COLOURS, useAllianceAppearance } from '../../allianceAppearance';
import { useFollowState } from './allianceRegionStore';

export const useAllianceFollowedEveId = (): { id: string; colour: string } | null => {
  const {
    data: { characters, userCharacters, mainCharacterEveId },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const { on, who } = useFollowState();
  const ap = useAllianceAppearance();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  const isAlliance = dark || interfaceSettings.theme === AvailableThemes.alliance;

  const id = useMemo(() => {
    if (!isAlliance || !on) return null;
    if (who) return who;
    const mine = (characters ?? []).filter(c => (userCharacters ?? []).includes(c.eve_id) && c.online);
    return (
      (mine.find(c => c.eve_id === mainCharacterEveId) ?? [...mine].sort((a, b) => a.name.localeCompare(b.name))[0])
        ?.eve_id ?? null
    );
  }, [isAlliance, on, who, characters, userCharacters, mainCharacterEveId]);

  if (!id) return null;
  // the first colour (Purple) is lighter on the dark theme, like the crosshair
  const i = Math.round(ap.followCol);
  const colour = i > 0 ? (FOLLOW_COLOURS[i]?.c ?? '#facc15') : dark ? '#c4b5fd' : '#8b5cf6';
  return { id, colour };
};
