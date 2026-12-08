// Alliance Map theme - "Show route here" / "Set route now" for a wormhole system on the wormhole map (17 Nov 2026)
import { useCallback, useEffect } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import { useFollowState } from './allianceRegionStore';
import { getRouteActions } from './allianceRoute';
import { AllianceWhereText } from './AllianceWhereText';
import { useAllianceAppearance } from '../../allianceAppearance';
import { loadKspaceData } from './allianceKspaceData';
import classes from './AllianceRegionMap.module.scss';
import type { EndStation } from '../../allianceDockDest.ts';
import { useAllianceAvoid } from './allianceAvoid';
import { useAllianceStops } from './allianceStops';

// the same two rows as on the region map's system menu: a route to this wormhole system, in parts (the wormhole
// jumps are done by hand); the route list shows down the left side of the wormhole map
// 7 Dec 2026: station = the route ends at that station or structure (the assets windows' right-click menu)
export const useAllianceWhRouteMenu = (systemId: string | undefined, on: boolean, station?: EndStation | null) => {
  const rows = useAllianceRouteRows(on);
  return useCallback((): MenuItem[] => (systemId ? rows(systemId, station) : []), [rows, systemId, station]);
};
// the same rows for any system (and station) asked for: a menu with several places builds one pair per place
export const useAllianceRouteRows = (on: boolean) => {
  const {
    data: { characters, userCharacters, mainCharacterEveId, systems },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  // the k-space system names for the character rows
  useEffect(() => {
    if (on) void loadKspaceData().catch(() => undefined);
  }, [on]);
  const follow = useFollowState();
  const simpleSec = useAllianceAppearance().simpleSec === 1;
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  const avoidRow = useAllianceAvoid().row;
  const stopRow = useAllianceStops().row;
  const routeRows = useCallback(
    (systemId: string, station?: EndStation | null): MenuItem[] => {
      if (!on) return [];
      const ownOnline = (characters ?? []).filter(
        c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
      );
      if (ownOnline.length === 0)
        return [{ label: 'Show route: none of your characters are online', icon: PrimeIcons.COMPASS, disabled: true }];
      // the character "Follow character" follows: the one chosen, else the main, else the first one online
      const pick =
        ownOnline.find(c => c.eve_id === follow.who) ??
        ownOnline.find(c => c.eve_id === mainCharacterEveId) ??
        ownOnline[0];
      const followFirst = follow.on ? pick : undefined;
      const order = followFirst ? [followFirst, ...ownOnline.filter(c => c !== followFirst)] : ownOnline;
      const plan = (charId: string) => () => getRouteActions()?.planRoute(systemId, charId, station);
      const now = (who: CharacterTypeRaw[]) => () =>
        getRouteActions()?.setRouteNow(systemId, who, pick.eve_id, station);
      const planClass = dark ? classes.MenuPlanDark : classes.MenuPlanLight;
      const sendClass = dark ? classes.MenuSendDark : classes.MenuSendLight;
      const followingClass = dark ? classes.MenuFollowingDark : classes.MenuFollowingLight;
      // a character row: the name, where the character is in grey; the followed one gets "(following)" in gold
      const charRow = (c: CharacterTypeRaw, command: () => void): MenuItem => ({
        label: c.name,
        command,
        template: () => (
          <a className="p-menuitem-link">
            <span className="p-menuitem-text">
              {c.name}
              <AllianceWhereText
                systemId={c.location?.solar_system_id}
                mapSystems={systems}
                dark={dark}
                simpleSec={simpleSec}
              />
              {c === followFirst && <span className={followingClass}> (following)</span>}
            </span>
          </a>
        ),
      });
      if (ownOnline.length === 1)
        return [
          {
            label: 'Show route here',
            icon: PrimeIcons.COMPASS,
            className: planClass,
            command: plan(ownOnline[0].eve_id),
          },
          { label: 'Set route now', icon: PrimeIcons.SEND, className: sendClass, command: now(ownOnline) },
        ];
      return [
        {
          // only shows the route list; nothing is sent to EVE
          label: 'Show route here',
          icon: PrimeIcons.COMPASS,
          className: planClass,
          items: order.map(c => charRow(c, plan(c.eve_id))),
        },
        {
          label: 'Set route now',
          icon: PrimeIcons.SEND,
          className: sendClass,
          items: [
            ...order.map(c => charRow(c, now([c]))),
            { separator: true },
            { label: 'All characters', icon: PrimeIcons.USERS, command: now(ownOnline) },
          ],
        },
      ];
    },
    [on, characters, userCharacters, mainCharacterEveId, follow, dark, systems, simpleSec],
  );
  // 7 Dec 2026: "Avoid system" / "Stop avoiding system" under the two route rows (not for a station's rows)
  return useCallback(
    (systemId: string, station?: EndStation | null): MenuItem[] => {
      const rows = routeRows(systemId, station);
      return on && !station ? [...rows, stopRow(systemId), avoidRow(systemId)] : rows;
    },
    [routeRows, avoidRow, stopRow, on],
  );
};
