import {
  AvailableThemes,
  DotlanBehavior,
  InterfaceStoredSettings,
  JumpPlannerSettings,
  KillNotificationScope,
  KillsWidgetSettings,
  LocalWidgetSettings,
  MapSettings,
  MiniMapPlacement,
  OnTheMapSettingsType,
  PingsPlacement,
  RoutesByType,
  RoutesType,
} from '@/hooks/Mapper/mapRootProvider/types.ts';
import { DEFAULT_WIDGETS, STORED_VISIBLE_WIDGETS_DEFAULT } from '@/hooks/Mapper/components/mapInterface/constants.tsx';

export const DEFAULT_KILL_NOTIFICATION_SCOPES = Object.values(KillNotificationScope);
export const DEFAULT_KILL_NOTIFICATION_TOAST_LIFETIME_SECONDS = 0;

export const STORED_INTERFACE_DEFAULT_VALUES: InterfaceStoredSettings = {
  isShowMenu: false,
  isShowKSpace: true, // Alliance Map: nebula backgrounds start on (2 Dec 2026)
  isThickConnections: false,
  isShowUnsplashedSignatures: false,
  isShowBackgroundPattern: true,
  isSoftBackground: false,
  theme: AvailableThemes.allianceDark, // Alliance Map: a new user starts on Ariadne Dark (28 Nov 2026)
  pingsPlacement: PingsPlacement.rightTop,
  minimapPlacement: MiniMapPlacement.rightBottom,
  hideBookmarkWarning: false,
  dotlanBehavior: DotlanBehavior.system,
  killActivityNotifications: false,
  killActivitySounds: false,
  killActivityExcludedSystems: [],
  killActivityScopes: DEFAULT_KILL_NOTIFICATION_SCOPES,
  killActivityToastLifetimeSeconds: DEFAULT_KILL_NOTIFICATION_TOAST_LIFETIME_SECONDS,
};

export const DEFAULT_ROUTES_SETTINGS: RoutesType = {
  path_type: 'shortest',
  include_mass_crit: false, // Alliance Map: starts unticked (28 Nov 2026)
  include_frig: true,
  include_cruise: true,
  include_thera: true,
  include_turnur: true, // Alliance Map (3 Dec 2026)
  dock_at_hub: true, // Alliance Map (7 Dec 2026)
  avoid_1h: false, // Alliance Map (28 Nov 2026): these two replace include_eol
  avoid_imm: true,
  avoid_wormholes: false,
  avoid_pochven: false,
  avoid_edencom: false,
  avoid_triglavian: false,
  avoid: [],
};

export const DEFAULT_WIDGET_LOCAL_SETTINGS: LocalWidgetSettings = {
  compact: true,
  showOffline: false,
  showShipName: false,
};

export const DEFAULT_ROUTES_BY_SETTINGS: RoutesByType = {
  routes: DEFAULT_ROUTES_SETTINGS,
  scope: 'ALL',
  type: 'blueLoot',
};

export const DEFAULT_ON_THE_MAP_SETTINGS: OnTheMapSettingsType = {
  hideOffline: false,
};

export const DEFAULT_KILLS_WIDGET_SETTINGS: KillsWidgetSettings = {
  showAll: false,
  whOnly: true,
  excludedSystems: [],
  timeRange: 4,
};

export const DEFAULT_MAP_SETTINGS: MapSettings = {
  viewport: { zoom: 1, x: 0, y: 0 },
};

export const DEFAULT_JUMP_PLANNER_SETTINGS: JumpPlannerSettings = {
  shipType: 'Rorqual',
  jumpDriveCalibration: 5,
  jumpFuelConservation: 4,
  jumpFreighter: 4,
  preferStationSystems: true,
  avoidIncursions: true,
};

export const getDefaultWidgetProps = () => ({
  visible: STORED_VISIBLE_WIDGETS_DEFAULT,
  windows: DEFAULT_WIDGETS,
});
