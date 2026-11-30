import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { useCallback, useRef } from 'react';
import { SolarSystemRawType } from '@/hooks/Mapper/types';
import { getSystemById } from '@/hooks/Mapper/helpers';
import clsx from 'clsx';
import { STATUS_COLOR_CLASSES, STATUS_NAMES, STATUSES_ORDER } from '@/hooks/Mapper/components/map/constants.ts';
import { GRADIENT_MENU_ACTIVE_CLASSES } from '@/hooks/Mapper/constants.ts';
import { STATUSES } from '@/hooks/Mapper/components/map/constants.ts'; // Alliance Map theme
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider'; // Alliance Map theme
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts'; // Alliance Map theme

export const useStatusMenu = (
  systems: SolarSystemRawType[],
  systemId: string | undefined,
  onSystemStatus: (val: number) => void,
): (() => MenuItem) => {
  // Alliance Map theme: home is its own marker (pencil icon -> "Home system" tick box), so the old
  // "Home" status is left out of this menu on Alliance themes (allianceHome.ts)
  const {
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  const ref = useRef({ onSystemStatus, systemId, systems, isAlliance });
  ref.current = { onSystemStatus, systemId, systems, isAlliance };

  return useCallback(() => {
    const { onSystemStatus, systemId, systems, isAlliance } = ref.current;
    const system = systemId ? getSystemById(systems, systemId) : undefined;

    if (!system) {
      return {
        label: 'Status',
        icon: PrimeIcons.BOLT,
        items: [],
      };
    }

    const isSelectedStatus = system.status;
    const allStatuses = system.status ? STATUSES_ORDER : STATUSES_ORDER.slice(1);
    const statusList = isAlliance ? allStatuses.filter(x => x !== STATUSES.home) : allStatuses; // Alliance Map theme

    const menuItem: MenuItem = {
      label: 'Status',
      icon: PrimeIcons.BOLT,
      className: clsx({ [GRADIENT_MENU_ACTIVE_CLASSES]: isSelectedStatus }),
      items: statusList.map(x => ({
        label: STATUS_NAMES[x],
        icon: x !== 0 ? `${PrimeIcons.BOLT} ${STATUS_COLOR_CLASSES[x]}` : PrimeIcons.BAN,
        command: () => onSystemStatus(x),
        className: clsx({ [GRADIENT_MENU_ACTIVE_CLASSES]: x === system.status }),
      })),
    };

    return menuItem;
  }, []);
};
