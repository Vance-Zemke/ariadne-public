import { WindowStoreInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useStoreWidgets.ts';
import { SignatureSettingsType } from '@/hooks/Mapper/constants/signatures.ts';
import type { AllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance.ts'; // Alliance Map theme

export enum AvailableThemes {
  default = 'default',
  pathfinder = 'pathfinder',
  alliance = 'alliance', // Alliance Map theme (light)
  allianceDark = 'alliance-dark', // Alliance Map theme (dark)
  accessibleDark = 'accessible-dark',
  accessibleLarge = 'accessible-large',
  accessibleLargeColorblind = 'accessible-large-colorblind',
}

export enum MiniMapPlacement {
  rightTop = 'rightTop',
  rightBottom = 'rightBottom',
  leftTop = 'leftTop',
  leftBottom = 'leftBottom',
  hide = 'hide',
}

export enum PingsPlacement {
  rightTop = 'rightTop',
  rightBottom = 'rightBottom',
  leftTop = 'leftTop',
  leftBottom = 'leftBottom',
}

export enum DotlanBehavior {
  system = 'system',
  security = 'sec',
  sovereignty = 'sov',
  constellation = 'const',
  jumps = 'jumps',
  kills = 'kills',
  npcKills = 'npc',
  npcKillsDelta = 'npc_delta',
}

export enum KillNotificationScope {
  wormhole = 'wormhole',
  highSec = 'highSec',
  lowSec = 'lowSec',
  nullSec = 'nullSec',
  pochven = 'pochven',
  other = 'other',
}

export type InterfaceStoredSettings = {
  isShowMenu: boolean;
  isShowKSpace: boolean;
  isThickConnections: boolean;
  isShowUnsplashedSignatures: boolean;
  isShowBackgroundPattern: boolean;
  isSoftBackground: boolean;
  theme: AvailableThemes;
  minimapPlacement: MiniMapPlacement;
  pingsPlacement: PingsPlacement;
  hideBookmarkWarning: boolean;
  dotlanBehavior: DotlanBehavior;
  allianceAppearance?: Partial<AllianceAppearance>; // Alliance Map theme (Map settings → Appearance)
  killActivityNotifications: boolean;
  killActivitySounds: boolean;
  killActivityExcludedSystems: number[];
  killActivityScopes: KillNotificationScope[];
  killActivityToastLifetimeSeconds: number;
};

export type RoutesType = {
  path_type: 'shortest' | 'secure' | 'insecure';
  include_mass_crit: boolean;
  avoid_1h: boolean; // Alliance Map (28 Nov 2026): these two replace include_eol
  avoid_imm: boolean;
  include_frig: boolean;
  include_cruise: boolean;
  include_thera: boolean;
  include_turnur: boolean; // Alliance Map (3 Dec 2026)
  dock_at_hub: boolean; // Alliance Map (7 Dec 2026): a trade hub at the end of a route = its main station
  avoid_wormholes: boolean;
  avoid_pochven: boolean;
  avoid_edencom: boolean;
  avoid_triglavian: boolean;
  avoid: number[];
};

export type RoutesByCategoryType = 'blueLoot' | 'redLoot' | 'thera' | 'turnur' | 'so_cleaning' | 'trade_hubs';

export type RoutesByScopeType = 'ALL' | 'HIGH';

export type RoutesByType = {
  routes: RoutesType;
  scope: RoutesByScopeType;
  type: RoutesByCategoryType;
};

export type LocalWidgetSettings = {
  compact: boolean;
  showOffline: boolean;
  showShipName: boolean;
};

export type OnTheMapSettingsType = {
  hideOffline: boolean;
};

export type KillsWidgetSettings = {
  showAll: boolean;
  whOnly: boolean;
  excludedSystems: number[];
  timeRange: number;
};

export type MapViewPort = { zoom: number; x: number; y: number };

export type MapSettings = {
  viewport: MapViewPort;
};

export type JumpSkillLevel = 0 | 1 | 2 | 3 | 4 | 5;

export type JumpPlannerSettings = {
  shipType: string;
  jumpDriveCalibration: JumpSkillLevel;
  jumpFuelConservation: JumpSkillLevel;
  jumpFreighter: JumpSkillLevel;
  preferStationSystems: boolean;
  avoidIncursions: boolean;
};

export type SettingsWrapper<T> = T;

export type MapUserSettings = {
  migratedFromOld: boolean;
  version: number;
  widgets: SettingsWrapper<WindowStoreInfo>;
  interface: SettingsWrapper<InterfaceStoredSettings>;
  onTheMap: SettingsWrapper<OnTheMapSettingsType>;
  routes: SettingsWrapper<RoutesType>;
  routesBy: SettingsWrapper<RoutesByType>;
  localWidget: SettingsWrapper<LocalWidgetSettings>;
  signaturesWidget: SettingsWrapper<SignatureSettingsType>;
  killsWidget: SettingsWrapper<KillsWidgetSettings>;
  map: SettingsWrapper<MapSettings>;
  jumpPlanner: SettingsWrapper<JumpPlannerSettings>;
};

export type MapUserSettingsStructure = {
  [mapId: string]: MapUserSettings;
};

export type WdResponse<T> = T;

export type RemoteAdminSettingsResponse = { default_settings?: string };

export enum SettingsTypes {
  killsWidget = 'killsWidget',
  localWidget = 'localWidget',
  widgets = 'widgets',
  routes = 'routes',
  routesBy = 'routesBy',
  onTheMap = 'onTheMap',
  signaturesWidget = 'signaturesWidget',
  interface = 'interface',
  map = 'map',
  jumpPlanner = 'jumpPlanner',
}

export type MigrationFunc = (prev: any) => any;
export type MigrationStructure = {
  to: number;
  up: MigrationFunc;
};
