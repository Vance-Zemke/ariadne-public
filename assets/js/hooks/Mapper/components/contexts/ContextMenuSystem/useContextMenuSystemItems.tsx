import {
  useLabelsMenu,
  useStatusMenu,
  useTagMenu,
  useUserRoute,
} from '@/hooks/Mapper/components/contexts/ContextMenuSystem/hooks';
import { useMemo } from 'react';
import { getSystemById } from '@/hooks/Mapper/helpers';
import classes from './ContextMenuSystem.module.scss';
import { PrimeIcons } from 'primereact/api';
import { ContextMenuSystemProps } from '@/hooks/Mapper/components/contexts';
import { useJumpMenu, useWaypointMenu } from '@/hooks/Mapper/components/contexts/hooks';
import { FastSystemActions } from '@/hooks/Mapper/components/contexts/components';
import { useMapCheckPermissions } from '@/hooks/Mapper/mapRootProvider/hooks/api';
import { UserPermission } from '@/hooks/Mapper/types/permissions.ts';
import { isWormholeSpace } from '@/hooks/Mapper/components/map/helpers/isWormholeSpace.ts';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { MapAddIcon, MapDeleteIcon } from '@/hooks/Mapper/icons';
import { PingType } from '@/hooks/Mapper/types';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers'; // Alliance Map theme
import { THERA_ID } from '@/hooks/Mapper/components/map/components/AllianceScout/allianceScout'; // Alliance Map theme
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import clsx from 'clsx';
import { MenuItem } from 'primereact/menuitem';
import { MenuItemWithInfo, WdMenuItem } from '@/hooks/Mapper/components/ui-kit';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts'; // Alliance Map theme
import { STATUS_NAMES, STATUSES } from '@/hooks/Mapper/components/map/constants'; // Alliance Map theme
import { startRegionJump } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceRegionStore'; // Alliance Map theme
import { useAllianceWhRouteMenu } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceWhRouteMenu'; // Alliance Map theme
import { useAllianceAssetsMenu } from '@/hooks/Mapper/components/map/components/AllianceAssets/useAllianceAssetsMenu'; // Alliance Map theme — bug 99 assets

export const useContextMenuSystemItems = ({
  onDeleteSystem,
  onLockToggle,
  onHubToggle,
  onUserHubToggle,
  onTogglePing,
  onSystemTag,
  onSystemStatus,
  onSystemLabels,
  onCustomLabelDialog,
  onOpenSettings,
  onJumpFrom,
  onJumpTo,
  onWaypointSet,
  systemId,
  hubs,
  userHubs,
  systems,
}: Omit<ContextMenuSystemProps, 'contextMenuRef'>) => {
  const getTags = useTagMenu(systems, systemId, onSystemTag);
  const getStatus = useStatusMenu(systems, systemId, onSystemStatus);
  const getLabels = useLabelsMenu(systems, systemId, onSystemLabels, onCustomLabelDialog);
  const getJumpMenu = useJumpMenu({ onJumpFrom, onJumpTo });
  const getWaypointMenu = useWaypointMenu(onWaypointSet);
  const canLockSystem = useMapCheckPermissions([UserPermission.LOCK_SYSTEM]);
  const canManageSystem = useMapCheckPermissions([UserPermission.UPDATE_SYSTEM]);
  const canDeleteSystem = useMapCheckPermissions([UserPermission.DELETE_SYSTEM]);
  const getUserRoutes = useUserRoute({ userHubs, systemId, onUserHubToggle });

  const {
    data: { pings, isSubscriptionActive },
    storedSettings: { interfaceSettings }, // Alliance Map theme
    outCommand, // Alliance Map theme
  } = useMapRootState();
  // Alliance Map theme: home is its own tick box in the Edit window (allianceHome.ts), not a Status
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  const getAssetsMenu = useAllianceAssetsMenu(systemId, isAlliance); // Alliance Map theme — bug 99 assets
  const getWhRouteMenu = useAllianceWhRouteMenu(systemId, isAlliance); // Alliance Map theme

  const ping = useMemo(() => (pings.length === 1 ? pings[0] : undefined), [pings]);
  const isShowPingBtn = useMemo(() => {
    if (!isSubscriptionActive) {
      return false;
    }

    if (pings.length === 0) {
      return true;
    }

    return pings[0].solar_system_id === systemId;
  }, [isSubscriptionActive, pings, systemId]);

  return useMemo((): MenuItem[] => {
    const system = systemId ? getSystemById(systems, systemId) : undefined;
    const systemStaticInfo = getSystemStaticInfo(systemId)!;

    const hasPing = ping?.solar_system_id === systemId;

    if (!system || !systemId) {
      return [];
    }

    return [
      {
        className: classes.FastActions,
        template: () => {
          return (
            <FastSystemActions
              systemId={systemId}
              systemName={systemStaticInfo.solar_system_name}
              regionName={systemStaticInfo.region_name}
              isWH={isWormholeSpace(systemStaticInfo.system_class)}
              showEdit
              onOpenSettings={onOpenSettings}
            />
          );
        },
      },
      { separator: true },
      // Alliance Map theme: dotlan-style region map for k-space systems (18 Oct 2026)
      ...(isAlliance && !isWormholeSpace(systemStaticInfo.system_class)
        ? [
            { label: 'Go to region map', icon: PrimeIcons.MAP, command: () => startRegionJump(systemId) },
            { separator: true },
          ]
        : []),
      // Alliance Map theme: Thera and every EVE Scout exit as real systems, straight away (12 Nov 2026)
      ...(isAlliance && systemId === THERA_ID && canManageSystem
        ? [
            {
              label: 'Populate connections',
              icon: PrimeIcons.SITEMAP,
              command: () => outCommand({ type: OutCommand.alTheraPopulate, data: {} }),
            },
            { separator: true },
          ]
        : []),
      getTags(),
      // Alliance Map theme: no "Home" in the Status list (home is set in the Edit window)
      (() => {
        const st = getStatus();
        if (!isAlliance) return st;
        return {
          ...st,
          items: (st.items as MenuItem[] | undefined)?.filter(i => i.label !== STATUS_NAMES[STATUSES.home]),
        };
      })(),
      ...getLabels(),
      ...getWaypointMenu(systemId, systemStaticInfo.system_class),
      {
        // Alliance Map theme (7 Dec 2026): the row says what it does (Wanderer's words: Add Route / Remove Route)
        label: !hubs.includes(systemId)
          ? isAlliance
            ? 'Add to Routes Window (visible to all)'
            : 'Add Route'
          : isAlliance
            ? 'Remove from Routes Window (visible to all)'
            : 'Remove Route',
        icon: !hubs.includes(systemId) ? (
          <MapAddIcon className="mr-1 relative left-[-2px]" />
        ) : (
          <MapDeleteIcon className="mr-1 relative left-[-2px]" />
        ),
        command: onHubToggle,
      },
      ...getUserRoutes(),
      // Alliance Map theme: a route to this system, wormhole or k-space, in parts where needed (17 Nov 2026)
      ...getWhRouteMenu(),
      ...getAssetsMenu(), // Alliance Map theme — bug 99 assets (5 Nov 2026: after the route rows)
      { separator: true },
      ...getJumpMenu(systemId, systemStaticInfo.system_class),
      { separator: true },
      {
        command: () => onTogglePing(PingType.Rally, systemId, ping?.id, hasPing),
        disabled: !isShowPingBtn,
        template: () => {
          const iconClasses = clsx({
            'pi text-cyan-400 hero-signal': !hasPing,
            'pi text-red-400 hero-signal-slash': hasPing,
          });

          if (isShowPingBtn) {
            return (
              <WdMenuItem icon={iconClasses} className="!ml-[-2px]">
                {!hasPing ? 'Ping: RALLY' : 'Cancel: RALLY'}
              </WdMenuItem>
            );
          }

          return (
            <MenuItemWithInfo
              infoTitle="Locked. Ping can be set only for one system."
              infoClass="pi-lock text-stone-500 mr-[12px]"
            >
              <WdMenuItem disabled icon={iconClasses} className="!ml-[-2px]">
                {!hasPing ? 'Ping: RALLY' : 'Cancel: RALLY'}
              </WdMenuItem>
            </MenuItemWithInfo>
          );
        },
      },
      ...(system.locked && canLockSystem
        ? [
            {
              label: 'Unlock',
              icon: PrimeIcons.LOCK_OPEN,
              command: onLockToggle,
            },
          ]
        : []),
      ...(!system.locked && canManageSystem
        ? [
            {
              label: 'Lock',
              icon: PrimeIcons.LOCK,
              command: onLockToggle,
            },
          ]
        : []),

      ...(canDeleteSystem && !system.locked
        ? [
            { separator: true },
            {
              command: onDeleteSystem,
              disabled: hasPing,
              template: () => {
                if (!hasPing) {
                  return <WdMenuItem icon="text-red-400 pi pi-trash">Delete</WdMenuItem>;
                }

                return (
                  <MenuItemWithInfo
                    infoTitle="Locked. System can not be deleted until ping set."
                    infoClass="pi-lock text-stone-500 mr-[12px]"
                  >
                    <WdMenuItem disabled icon="text-red-400 pi pi-trash">
                      Delete
                    </WdMenuItem>
                  </MenuItemWithInfo>
                );
              },
            },
          ]
        : []),
    ];
  }, [
    systemId,
    systems,
    getTags,
    getStatus,
    getLabels,
    getJumpMenu,
    getWaypointMenu,
    getUserRoutes,
    hubs,
    onHubToggle,
    canLockSystem,
    canManageSystem,
    onLockToggle,
    canDeleteSystem,
    onDeleteSystem,
    onOpenSettings,
    onTogglePing,
    ping,
    isShowPingBtn,
    isAlliance,
    getAssetsMenu, // Alliance Map theme — bug 99 assets
    getWhRouteMenu, // Alliance Map theme
    outCommand, // Alliance Map theme
  ]);
};
