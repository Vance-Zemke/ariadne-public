import React, { RefObject, useMemo } from 'react';
import { ContextMenu } from 'primereact/contextmenu';
import { PrimeIcons } from 'primereact/api';
import { MenuItem } from 'primereact/menuitem';
import { PasteSystemsAndConnections } from '@/hooks/Mapper/components/map/components';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider.tsx';
import { checkPermissions } from '@/hooks/Mapper/components/map/helpers';
import { MenuItemWithInfo, WdMenuItem } from '@/hooks/Mapper/components/ui-kit';
import clsx from 'clsx';
// Alliance Map theme: the "My system alerts" row
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { openAlerts } from '@/hooks/Mapper/components/map/components/AllianceAlerts/allianceAlerts';
import { openRoll } from '@/hooks/Mapper/components/map/components/AllianceRoll/allianceRoll'; // Alliance Map theme
// Alliance Map theme: the "High level overview" row
import {
  OVERVIEW_KINDS,
  setOverviewKind,
  useOverviewKind,
} from '@/hooks/Mapper/components/map/components/AllianceOverview/allianceOverview';
import ovClasses from '@/hooks/Mapper/components/map/components/AllianceOverview/AllianceOverview.module.scss';

export interface ContextMenuRootProps {
  contextMenuRef: RefObject<ContextMenu>;
  pasteSystemsAndConnections: PasteSystemsAndConnections | undefined;
  onAddSystem(): void;
  onPasteSystemsAnsConnections(): void;
}

export const ContextMenuRoot: React.FC<ContextMenuRootProps> = ({
  contextMenuRef,
  onAddSystem,
  onPasteSystemsAnsConnections,
  pasteSystemsAndConnections,
}) => {
  const {
    data: { options, userPermissions },
  } = useMapState();
  // Alliance Map theme: the "My system alerts" row
  const {
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;

  const ovKind = useOverviewKind(); // Alliance Map theme: '' = the high level overview is off

  const items: MenuItem[] = useMemo(() => {
    const allowPaste = checkPermissions(userPermissions, options.allowed_paste_for);

    return [
      {
        label: 'Add System',
        icon: PrimeIcons.PLUS,
        command: onAddSystem,
      },
      ...(pasteSystemsAndConnections != null
        ? [
            {
              icon: 'pi pi-clipboard',
              disabled: !allowPaste,
              command: onPasteSystemsAnsConnections,
              template: () => {
                if (allowPaste) {
                  return (
                    <WdMenuItem icon="pi pi-clipboard">
                      Paste
                    </WdMenuItem>
                  );
                }

                return (
                  <MenuItemWithInfo
                    infoTitle="Action is blocked because you don’t have permission to Paste."
                    infoClass={clsx(PrimeIcons.QUESTION_CIRCLE, 'text-stone-500 mr-[12px]')}
                    tooltipWrapperClassName="flex"
                  >
                    <WdMenuItem disabled icon="pi pi-clipboard">
                      Paste
                    </WdMenuItem>
                  </MenuItemWithInfo>
                );
              },
            },
          ]
        : []),
      // Alliance Map theme: the "My system alerts" window
      ...(isAlliance ? [{ label: 'My system alerts', icon: PrimeIcons.BELL, command: openAlerts }] : []),
      // Alliance Map theme: the Rolling Assistant with nothing filled in
      ...(isAlliance
        ? [
            {
              label: 'Rolling Assistant',
              icon: 'pi pi-sync',
              command: () => openRoll({ source: '', target: '', free: true }),
            },
          ]
        : []),
      // Alliance Map theme: "High level overview" - pick a kind of site, every system says how many it has
      ...(isAlliance
        ? [
            {
              label: 'High level overview',
              icon: 'pi pi-eye',
              className: ovClasses.OvMenu,
              items: [
                ...OVERVIEW_KINDS.map(k => ({
                  label: k.label,
                  icon: ovKind === k.kind ? 'pi pi-check' : 'pi pi-circle',
                  command: () => setOverviewKind(k.kind),
                })),
                ...(ovKind !== ''
                  ? [{ label: 'Clear high level overview', icon: 'pi pi-times', command: () => setOverviewKind('') }]
                  : []),
              ],
            },
          ]
        : []),
    ];
  }, [
    userPermissions,
    options,
    onAddSystem,
    pasteSystemsAndConnections,
    onPasteSystemsAnsConnections,
    isAlliance,
    ovKind,
  ]);

  return (
    <>
      <ContextMenu model={items} ref={contextMenuRef} breakpoint="767px" />
    </>
  );
};
