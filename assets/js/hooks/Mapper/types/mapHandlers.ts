import { CommentType, MapOptions, PingData, SystemSignature, UserPermissions } from '@/hooks/Mapper/types';
import { ActivitySummary, CharacterTypeRaw, TrackingCharacter } from '@/hooks/Mapper/types/character.ts';
import { SolarSystemConnection } from '@/hooks/Mapper/types/connection.ts';
import { DetailedKill, Kill } from '@/hooks/Mapper/types/kills.ts';
import { RoutesList } from '@/hooks/Mapper/types/routes.ts';
import { RoutesByCategoryType } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { SolarSystemRawType, SolarSystemStaticInfoRaw } from '@/hooks/Mapper/types/system.ts';
import { WormholeDataRaw } from '@/hooks/Mapper/types/wormholes.ts';

export enum Commands {
  init = 'init',
  addSystems = 'add_systems',
  updateSystems = 'update_systems',
  systemCommentsUpdated = 'system_comments_updated',
  removeSystems = 'remove_systems',
  addConnections = 'add_connections',
  removeConnections = 'remove_connections',
  charactersUpdated = 'characters_updated',
  characterAdded = 'character_added',
  characterRemoved = 'character_removed',
  characterUpdated = 'character_updated',
  presentCharacters = 'present_characters',
  updateConnection = 'update_connection',
  mapUpdated = 'map_updated',
  killsUpdated = 'kills_updated',
  detailedKillsUpdated = 'detailed_kills_updated',
  routes = 'routes',
  userRoutes = 'user_routes',
  routesListBy = 'routes_list_by',
  centerSystem = 'center_system',
  selectSystem = 'select_system',
  selectSystems = 'select_systems',
  linkSignatureToSystem = 'link_signature_to_system',
  signaturesUpdated = 'signatures_updated',
  structuresUpdated = 'structures_updated', // Alliance Map theme
  systemCommentAdded = 'system_comment_added',
  systemCommentRemoved = 'system_comment_removed',
  characterActivityData = 'character_activity_data',
  trackingCharactersData = 'tracking_characters_data',
  updateActivity = 'update_activity',
  updateTracking = 'update_tracking',
  userSettingsUpdated = 'user_settings_updated',
  showTracking = 'show_tracking',
  showJumpPlanner = 'show_jump_planner',
  refreshTrackingData = 'refresh_tracking_data',
  pingAdded = 'ping_added',
  pingCancelled = 'ping_cancelled',
  pingBlocked = 'ping_blocked',
  allianceRegionPings = 'alliance_region_pings', // Alliance Map theme: pings on the region map
  allianceRegionBlip = 'alliance_region_blip', // Alliance Map theme: blips on the region map (job R)
}

export type Command =
  | Commands.init
  | Commands.addSystems
  | Commands.updateSystems
  | Commands.removeSystems
  | Commands.removeConnections
  | Commands.addConnections
  | Commands.charactersUpdated
  | Commands.characterAdded
  | Commands.characterRemoved
  | Commands.characterUpdated
  | Commands.presentCharacters
  | Commands.updateConnection
  | Commands.mapUpdated
  | Commands.killsUpdated
  | Commands.detailedKillsUpdated
  | Commands.routes
  | Commands.userRoutes
  | Commands.routesListBy
  | Commands.selectSystem
  | Commands.selectSystems
  | Commands.centerSystem
  | Commands.linkSignatureToSystem
  | Commands.signaturesUpdated
  | Commands.structuresUpdated
  | Commands.systemCommentAdded
  | Commands.systemCommentRemoved
  | Commands.systemCommentsUpdated
  | Commands.characterActivityData
  | Commands.trackingCharactersData
  | Commands.userSettingsUpdated
  | Commands.updateActivity
  | Commands.updateTracking
  | Commands.showTracking
  | Commands.showJumpPlanner
  | Commands.refreshTrackingData
  | Commands.pingAdded
  | Commands.pingCancelled
  | Commands.pingBlocked
  | Commands.allianceRegionPings // Alliance Map theme
  | Commands.allianceRegionBlip; // Alliance Map theme

export type CommandInit = {
  systems: SolarSystemRawType[];
  system_signatures: Record<string, SystemSignature[]>;
  kills: Kill[];
  detailed_kills: CommandDetailedKillsUpdated;
  system_static_infos: SolarSystemStaticInfoRaw[];
  connections: SolarSystemConnection[];
  wormholes: WormholeDataRaw[];

  // TODO WHY HERE ANY?!!?!?
  effects: any[];
  characters: CharacterTypeRaw[];
  present_characters: string[];
  user_characters: string[];
  user_permissions: UserPermissions;
  hubs: string[];
  user_hubs: string[];
  routes: RoutesList;
  options: MapOptions;
  reset?: boolean;
  is_subscription_active?: boolean;
  available_routes_by?: RoutesByCategoryType[];
  system_custom_label_max_length?: number;
  main_character_eve_id?: string | null;
  following_character_eve_id?: string | null;
  map_slug?: string;
  expired_characters: string[];
};

export type CommandAddSystems = SolarSystemRawType[];
export type CommandUpdateSystems = SolarSystemRawType[];
export type CommandRemoveSystems = number[];
export type CommandAddConnections = SolarSystemConnection[];
export type CommandRemoveConnections = string[];
export type CommandCharactersUpdated = CharacterTypeRaw[];
export type CommandCharacterAdded = CharacterTypeRaw;
export type CommandCharacterRemoved = CharacterTypeRaw;
export type CommandCharacterUpdated = CharacterTypeRaw;
export type CommandPresentCharacters = string[];
export type CommandUpdateConnection = SolarSystemConnection;
export type CommandSignaturesUpdated = string;
export type CommandMapUpdated = Partial<CommandInit>;
export type CommandRoutes = RoutesList;
export type CommandUserRoutes = RoutesList;
export type CommandRoutesListBy = RoutesList;
export type CommandKillsUpdated = Kill[];
export type CommandDetailedKillsUpdated = Record<string, DetailedKill[]>;
export type CommandSelectSystem = string | undefined;
export type CommandSelectSystems = {
  systems: string[];
  delay?: number;
};
export type CommandCenterSystem = string | undefined;
export type CommandLinkSignatureToSystem = {
  solar_system_source: number;
  solar_system_target: number;
};
export type CommandLinkSignaturesUpdated = number;
export type CommandCommentAdd = {
  solarSystemId: number;
  comment: CommentType;
};
export type CommandCommentRemoved = {
  commentId: string;
  solarSystemId: number;
};
export type CommandCharacterActivityData = { activity: ActivitySummary[]; loading?: boolean };
export type CommandTrackingCharactersData = { characters: TrackingCharacter[] };
export type CommandUserSettingsUpdated = {
  settings: UserSettings;
};

export type CommandShowTracking = null;
export type CommandShowJumpPlanner = {
  field: 'from' | 'destination';
  systemId: string;
};
export type CommandRefreshTrackingData = Record<string, never>;
export type CommandUpdateActivity = {
  characterId: number;
  systemId: number;
  shipTypeId: number;
  timestamp: number;
};
export type CommandUpdateTracking = {
  characterId: number;
  track: boolean;
  follow: boolean;
};
export type CommandPingAdded = PingData[];
export type CommandPingCancelled = Pick<PingData, 'type' | 'id'>;
export type CommandPingBlocked = {
  reason: string;
  message: string;
};

export interface UserSettings {
  primaryCharacterId?: string;
  mapSettings?: {
    showGrid?: boolean;
    snapToGrid?: boolean;
    gridSize?: number;
  };
  interfaceSettings?: {
    theme?: string;
    showMinimap?: boolean;
    showMenu?: boolean;
  };
  [key: string]: unknown;
}

export interface CommandData {
  [Commands.init]: CommandInit;
  [Commands.addSystems]: CommandAddSystems;
  [Commands.updateSystems]: CommandUpdateSystems;
  [Commands.removeSystems]: CommandRemoveSystems;
  [Commands.addConnections]: CommandAddConnections;
  [Commands.removeConnections]: CommandRemoveConnections;
  [Commands.charactersUpdated]: CommandCharactersUpdated;
  [Commands.characterAdded]: CommandCharacterAdded;
  [Commands.characterRemoved]: CommandCharacterRemoved;
  [Commands.characterUpdated]: CommandCharacterUpdated;
  [Commands.presentCharacters]: CommandPresentCharacters;
  [Commands.updateConnection]: CommandUpdateConnection;
  [Commands.mapUpdated]: CommandMapUpdated;
  [Commands.routes]: CommandRoutes;
  [Commands.userRoutes]: CommandUserRoutes;
  [Commands.routesListBy]: CommandRoutesListBy;
  [Commands.killsUpdated]: CommandKillsUpdated;
  [Commands.detailedKillsUpdated]: CommandDetailedKillsUpdated;
  [Commands.selectSystem]: CommandSelectSystem;
  [Commands.selectSystems]: CommandSelectSystems;
  [Commands.centerSystem]: CommandCenterSystem;
  [Commands.linkSignatureToSystem]: CommandLinkSignatureToSystem;
  [Commands.signaturesUpdated]: CommandLinkSignaturesUpdated;
  [Commands.structuresUpdated]: number | string; // Alliance Map theme: solar system id
  [Commands.characterActivityData]: CommandCharacterActivityData;
  [Commands.trackingCharactersData]: CommandTrackingCharactersData;
  [Commands.userSettingsUpdated]: CommandUserSettingsUpdated;
  [Commands.updateActivity]: CommandUpdateActivity;
  [Commands.updateTracking]: CommandUpdateTracking;
  [Commands.systemCommentAdded]: CommandCommentAdd;
  [Commands.systemCommentRemoved]: CommandCommentRemoved;
  [Commands.systemCommentsUpdated]: unknown;
  [Commands.showTracking]: CommandShowTracking;
  [Commands.showJumpPlanner]: CommandShowJumpPlanner;
  [Commands.refreshTrackingData]: CommandRefreshTrackingData;
  [Commands.pingAdded]: CommandPingAdded;
  [Commands.pingCancelled]: CommandPingCancelled;
  [Commands.pingBlocked]: CommandPingBlocked;
  [Commands.allianceRegionPings]: unknown; // Alliance Map theme: {pings, now}
  [Commands.allianceRegionBlip]: unknown; // Alliance Map theme: one blip
}

export interface MapHandlers {
  command<T extends Command>(type: T, data: CommandData[T]): void;
}

export enum OutCommand {
  addHub = 'add_hub',
  deleteHub = 'delete_hub',
  addUserHub = 'add_user_hub',
  deleteUserHub = 'delete_user_hub',
  getRoutes = 'get_routes',
  getUserRoutes = 'get_user_routes',
  getRoutesBy = 'get_routes_by',
  getCharacterJumps = 'get_character_jumps',
  getStructures = 'get_structures',
  getAllStructures = 'get_all_structures', // Alliance Map theme
  getKspaceStats = 'get_kspace_stats', // Alliance Map theme: region map numbers
  getAllianceKillsList = 'get_alliance_kills_list', // Alliance Map theme: one system's kills of the last hour
  alTheraPopulate = 'al_thera_populate', // Alliance Map theme: "Populate connections" on Thera
  getAllianceRoute = 'get_alliance_route', // Alliance Map theme: region map route strip
  getAllianceHubJumps = 'get_alliance_hub_jumps', // Alliance Map theme: trade-hub jumps on wormhole-exit cards (job M)
  getAllianceRegionPings = 'get_alliance_region_pings', // Alliance Map theme: pings on the region map
  getAlliancePublicHoles = 'get_alliance_public_holes', // Alliance Map theme: Thera + Turnur holes (bug 18)
  getAllianceStorms = 'get_alliance_storms', // Alliance Map theme: metaliminal storms (bug 89)
  getAllianceSkyhooks = 'get_alliance_skyhooks', // Alliance Map theme: raidable Skyhooks (bug 172)
  getAllianceWhEnds = 'get_alliance_wh_ends', // Alliance Map theme: arrow heads on wormhole lines (bug 187)
  getAllianceOverview = 'get_alliance_overview', // Alliance Map theme: "High level overview", the scanned sites of the map
  getAllianceAssets = 'get_alliance_assets', // Alliance Map theme: your characters' assets (bug 99)
  refreshAllianceAssets = 'refresh_alliance_assets', // Alliance Map theme: "Refresh assets" (bug 99)
  getAllianceAssetsDetail = 'get_alliance_assets_detail', // Alliance Map theme: assets "Details" window (bug 112)
  searchAllianceAssets = 'search_alliance_assets', // Alliance Map theme: "Search assets" window (bug 150)
  getAllianceSkill = 'get_alliance_skill', // Alliance Map theme: "Fetch skill level" (bug 113 part 2)
  getAllianceFleetFits = 'get_alliance_fleet_fits', // Alliance Map theme: fleet fuel in the jump range
  getAllianceFatigue = 'get_alliance_fatigue', // Alliance Map theme: jump fatigue of the friends
  getAllianceTraining = 'get_alliance_training', // Alliance Map theme: training marks on the portraits
  addAllianceRegionPing = 'add_alliance_region_ping', // Alliance Map theme
  cancelAllianceRegionPing = 'cancel_alliance_region_ping', // Alliance Map theme
  allianceRegionBlip = 'alliance_region_blip', // Alliance Map theme: blip on the region map (job R)
  getAllianceCynoMarks = 'get_alliance_cyno_marks', // Alliance Map theme: a hand-set "c" (cyno fitted) on a friend
  setAllianceCynoMark = 'set_alliance_cyno_mark', // Alliance Map theme
  getAllianceGateMarks = 'get_alliance_gate_marks', // Alliance Map theme: bubbles / 'eyes' on gate lines (bug 189)
  setAllianceGateBubble = 'set_alliance_gate_bubble', // Alliance Map theme (bug 189)
  addAllianceGateEyes = 'add_alliance_gate_eyes', // Alliance Map theme (bug 189)
  dropAllianceGateEyes = 'drop_alliance_gate_eyes', // Alliance Map theme (bug 189)
  getAllianceAlerts = 'get_alliance_alerts', // Alliance Map theme: "My system alerts" (bug 160)
  getAllianceAlertOptions = 'get_alliance_alert_options', // Alliance Map theme (bug 160)
  getAllianceAlertMarks = 'get_alliance_alert_marks', // Alliance Map theme (bug 160)
  findAllianceAlertSystems = 'find_alliance_alert_systems', // Alliance Map theme (bug 160)
  addAllianceAlert = 'add_alliance_alert', // Alliance Map theme (bug 160)
  removeAllianceAlert = 'remove_alliance_alert', // Alliance Map theme (bug 160)
  setAllianceAlertActive = 'set_alliance_alert_active', // Alliance Map theme (bug 160)
  setAllianceAlertDiscord = 'set_alliance_alert_discord', // Alliance Map theme (bug 160)
  testAllianceAlert = 'test_alliance_alert', // Alliance Map theme (bug 160)
  getSignatures = 'get_signatures',
  getSystemStaticInfos = 'get_system_static_infos',
  getConnectionInfo = 'get_connection_info',
  loadSignatures = 'load_signatures',
  updateConnectionTimeStatus = 'update_connection_time_status',
  updateConnectionType = 'update_connection_type',
  updateConnectionMassStatus = 'update_connection_mass_status',
  updateConnectionShipSizeType = 'update_connection_ship_size_type',
  updateConnectionLocked = 'update_connection_locked',
  updateConnectionCustomInfo = 'update_connection_custom_info',
  updateStructures = 'update_structures',
  updateSignatures = 'update_signatures',
  updateSystemName = 'update_system_name',
  updateSystemTemporaryName = 'update_system_temporary_name',
  updateSystemDescription = 'update_system_description',
  updateSystemLabels = 'update_system_labels',
  updateSystemLocked = 'update_system_locked',
  updateSystemStatus = 'update_system_status',
  updateSystemTag = 'update_system_tag',
  updateSystemPosition = 'update_system_position',
  updateSystemPositions = 'update_system_positions',
  deleteSystems = 'delete_systems',
  manualAddSystem = 'manual_add_system',
  manualAddConnection = 'manual_add_connection',
  manualPasteSystemsAndConnections = 'manual_paste_systems_and_connections',
  manualDeleteConnection = 'manual_delete_connection',
  setAutopilotWaypoint = 'set_autopilot_waypoint',
  addSystem = 'add_system',
  openUserSettings = 'open_user_settings',
  getPassages = 'get_passages',
  updatePassageMass = 'update_passage_mass',
  linkSignatureToSystem = 'link_signature_to_system',
  getCorporationNames = 'get_corporation_names',
  getCorporationTicker = 'get_corporation_ticker',
  getSystemKills = 'get_system_kills',
  getSystemsKills = 'get_systems_kills',
  addSystemComment = 'addSystemComment',
  deleteSystemComment = 'deleteSystemComment',
  getSystemComments = 'getSystemComments',
  toggleFollow = 'toggle_follow',
  getCharacterInfo = 'getCharacterInfo',
  getCharactersTrackingInfo = 'getCharactersTrackingInfo',
  updateCharacterTracking = 'updateCharacterTracking',
  updateFollowingCharacter = 'updateFollowingCharacter',
  updateMainCharacter = 'updateMainCharacter',
  addPing = 'add_ping',
  cancelPing = 'cancel_ping',
  startTracking = 'startTracking',

  // Only UI commands
  openSettings = 'open_settings',
  showActivity = 'show_activity',
  showTracking = 'show_tracking',
  getUserSettings = 'get_user_settings',
  exportMapData = 'export_map_data',
  importMapData = 'import_map_data',
  updateUserSettings = 'update_user_settings',
  saveDefaultSettings = 'save_default_settings',
  getDefaultSettings = 'get_default_settings',
  unlinkSignature = 'unlink_signature',
  searchSystems = 'search_systems',
  undoDeleteSignatures = 'undo_delete_signatures',
}

export type OutCommandHandler = <T = unknown>(event: { type: OutCommand; data: unknown }) => Promise<T>;
