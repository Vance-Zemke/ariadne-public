import { Dispatch, SetStateAction, useEffect } from 'react';
import { AvailableThemes, MapUserSettingsStructure } from '@/hooks/Mapper/mapRootProvider/types.ts';

// Alliance Map: the nebula backgrounds hang on "Highlight Low/High-security systems" (isShowKSpace).
// A browser that saved its settings before that started ticked gets it switched on ONCE per map,
// only on the Ariadne themes. After that the tick box is the user's own choice.
const DONE_KEY = 'al-nebula-on-once';

export const useAllianceNebulaOnce = (
  isReady: boolean,
  map_slug: string | null,
  mapUserSettings: MapUserSettingsStructure,
  setMapUserSettings: Dispatch<SetStateAction<MapUserSettingsStructure>>,
) => {
  useEffect(() => {
    if (!isReady || map_slug == null) {
      return;
    }
    const current = mapUserSettings[map_slug];
    if (current?.interface == null) {
      return;
    }
    try {
      const done = JSON.parse(localStorage.getItem(DONE_KEY) || '{}');
      if (done[map_slug]) {
        return;
      }
      done[map_slug] = 1;
      localStorage.setItem(DONE_KEY, JSON.stringify(done));
    } catch (error) {
      return;
    }
    const { theme, isShowKSpace } = current.interface;
    const isAlliance = theme === AvailableThemes.alliance || theme === AvailableThemes.allianceDark;
    if (!isAlliance || isShowKSpace) {
      return;
    }
    setMapUserSettings(old => {
      const mine = old[map_slug];
      if (mine?.interface == null) {
        return old;
      }
      return { ...old, [map_slug]: { ...mine, interface: { ...mine.interface, isShowKSpace: true } } };
    });
  }, [isReady, map_slug, mapUserSettings, setMapUserSettings]);
};
