import { dockDest, dockLastWp } from '@/hooks/Mapper/components/map/allianceDockDest.ts';
// Alliance Map theme — dotlan-style k-space region map (18 Oct 2026).
// Opened from a k-space system's right-click menu ("Zoom to map"); covers the wormhole map until
// "Back to wormhole map" (or Esc). A view only: nothing here is saved or sent to the server.
// Layouts come from the earlier EVE Dash Map (regionlayouts.json), copied into alliance-kspace.json.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { mapBtnPos } from './allianceMapBtnPos';
import {
  BACK_BTN,
  backBtnLook,
  getRegionLeft,
  longestRegionName,
  popRegionBack,
  pushRegionBack,
  setRegionLeft,
  takeBackRestore,
  useRegionBackList,
} from './allianceRegionBack';
import type { RegionBackEntry } from './allianceRegionBack';
import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { ContextMenu } from 'primereact/contextmenu';
import { Dropdown } from 'primereact/dropdown';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import clsx from 'clsx';
import { TooltipPosition, WdButton, WdImageSize, WdImgButton } from '@/hooks/Mapper/components/ui-kit';
import { LAST_PILOT_KEY, STRIP_W, inKspace, routePilotOf, useAllianceRouteList } from './AllianceRouteList';
import { AllianceRouteListHost } from './AllianceRouteListHost';
import { AllianceKillsListTip, killsListAttrs } from '../AllianceKills/AllianceRouteKillsHover';
import { AllianceFriendsListTip, FriendRow, friendsListAttrs } from './AllianceFriendsTip';
import { ROUTE_TICKS, RS_TIP } from './allianceRouteTicks';
import { fitAvoiding, FitRect, FitView } from './allianceRegionFit'; // bug 108
import {
  getEditGateW,
  getInfoMaxed,
  isEditsOn,
  isLayoutEditing,
  layoutWithEdits,
  orientedPins,
  pinsToDraw,
  useLayoutEditsVersion,
} from './allianceLayoutEdits'; // layout editor
import classes from './AllianceRegionMap.module.scss';
import {
  closeRegionMap,
  getSavedWhView,
  requestWhPing,
  requestWhReturn,
  takeEntryJump,
  takeSearchPick,
  takeRegionPick,
  takeCameVia,
  setRegionPilotPick,
  setFollowWhoId,
  useFollowState,
  useOutlineOn,
  ScreenAt,
  useRegionMapSystem,
} from './allianceRegionStore';
import { smoothNow, easeAD, jumpFrame, jumpSet, jumpTotal, readAnimSpeed, readQuick } from './allianceGateJump';
import { AllianceSwirlIcon } from './AllianceSwirlIcon';
import { CARD_H, CARD_W, CardConn, CardSide, MAX_STUBS, placeWhCards } from './allianceWhCards';
import { AllianceRegionEnds } from './AllianceRegionEnds';
import { MAYBE_IMM_MS, PAST_GONE_MS, latestCloseMs } from '../AllianceLifetime/allianceLifetime';
import { useGateMarksHost } from './allianceGateMarks';
import { setCynoMark, useAllianceCynoHost, useCyno } from './allianceCyno';
import {
  BendBox,
  BendLine,
  BendPath,
  BendPt,
  bendLines,
  keptBends,
  pathD,
  pathMiddle,
  visible,
} from './allianceGateBends';
import {
  PublicHole,
  THERA_ID,
  TURNUR_ID,
  holeTipLines,
  hoursLeft,
  hubName,
  shipLetter,
  shipRank,
  shipWord,
  usePublicHoles,
} from './allianceRegionPublic';
import { HUB_PREFIX, HubItem, hubOfStartId, hubSlots, sortHubItems } from './allianceHubView';
import { SKYHOOK_OPEN, skyhookInfo, skyhookTip, useSkyhooks } from './allianceSkyhooks';
import { readRealCardLook, RealCardLook } from './allianceRealCardLook';
import type { PilotPick } from './allianceRegionStore';
import { RealCardCopy } from './AllianceRealCardCopy';
import { useLoadSystemStatic } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { homeNameOf, isAllianceHome } from '@/hooks/Mapper/components/map/allianceHome';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { AllianceWhereText } from './AllianceWhereText';
import { KspaceData, kspaceDataNow, loadKspaceData, secKind, secShown, HIDDEN_REGIONS } from './allianceKspaceData';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { commsElseName, commsOf, useCommsEverywhere, withComms } from '../AllianceComms/allianceComms';
import { getShipName } from '@/hooks/Mapper/components/ui-kit/CharacterCard/CharacterCard';
import { SECURITY_FOREGROUND_CLASSES, SOLAR_SYSTEM_CLASS_IDS } from '../../constants'; // bug 132
import { bubbleOk } from '../AllianceEnds/allianceEnds';
import { FOLLOW_COLOURS, useAllianceAppearance } from '../../allianceAppearance'; // bug 101: Stargate line thickness
import { useWhSigCodes } from '../AllianceWhArrows/allianceWhArrows'; // bug 221
import {
  STAT_KEYS,
  STAT_LABEL,
  StatKey,
  standOut,
  statAgeText,
  targetScoreOf,
  useKspaceStats,
  zkillUrl,
} from './allianceRegionStats';
import { PingBoxShape } from './AlliancePingBox';
import {
  assetsAgeText,
  assetsPerSystem,
  assetsReading,
  grandTotal,
  grandTotalTip,
  iskMarkClass,
  assetTipLines,
  chosenChars,
  iskShort,
  iskTier,
  refreshState,
  useAllianceAssets,
} from './allianceAssets'; // bug 99
import { blipSecsText, useRegionBlips } from './allianceRegionBlips';
import {
  PING_DEFAULT_MIN,
  PING_MINUTES,
  PING_TEXT_MAX,
  RegionPing,
  RegionPingTarget,
  gateText,
  pingText,
  useRegionPings,
} from './allianceRegionPings';
import {
  clearRouteDest,
  getRouteActions,
  setReachNote,
  setRouteArrived,
  isGate,
  partNo,
  showParts,
  partOfLoc,
  restOfPart,
  setAutoFlash,
  setRouteDest,
  setPartWatches,
  usePartWatches,
  useRouteDest,
  watchPath,
} from './allianceRoute';
import { CharacterTypeRaw, TimeStatus } from '@/hooks/Mapper/types';
import {
  RallyChoice,
  rallySpotText,
  rallyTargetFor,
  spotParts,
  useRallyPing,
  whClassOf,
} from '../AllianceRally/allianceRally';
import { AllianceRallyPicker } from '../AllianceRally/AllianceRallyPicker';
import { useSystemStructuresOnMap } from '../AllianceStructures/allianceStructures';
import { PingType } from '@/hooks/Mapper/types/ping';
import {
  stormLine,
  stormHaloUrl,
  stormPills,
  stormSwirlUrl,
  stormTip,
  useStorms,
} from '../AllianceStorms/allianceStorms'; // bug 89
import { AllianceStormIcon } from '../AllianceStorms/AllianceStormIcon'; // bug 89
import { openAssetsSearch } from '../AllianceAssets/AllianceAssetsSearch'; // bug 150
import { assetsInfoItems } from '../AllianceAssets/useAllianceAssetsMenu';
import { useAllianceRouteRows } from './allianceWhRouteMenu';
import { NoEntrySign, useAllianceAvoid } from './allianceAvoid';
import { WaypointSign, useAllianceStops, useRouteEndId, useWaypointNumbers } from './allianceStops';
import { AllianceJumpRangeWindow, JumpRangeSign, useAllianceJumpRange } from './allianceJumpRange';
import { GrowStep, setGrown } from './allianceGrowStep';
import { KillRingsLayer, KillRingsTick, useKillRings } from './allianceKillRings';
import { AllianceTargetMix, useTargetMix } from './AllianceTargetMix';
import { AllianceBandPlaces, PLACE_WORDS } from './AllianceBandPlaces';
import { playPing } from '../../alliancePing';

const SCALE = 1.25; // same spread as the EVE Dash Map's region view
const W = 166; // box size, same as the EVE Dash Map's region view
// bug 15 (30 Oct 2026, "try C"): 60 tall (was 50) = the same shape as a wormhole map box (110 × 40), so the
// box is exactly the same size on screen at the wormhole map ↔ region map swap. To go back: 50 here and CARD_H
const H = 60;
// bug 22 (31 Oct 2026): the two text lines sit at the TOP again (as on the old 50-tall box), leaving ~10 px
// free at the bottom of each box for more info (e.g. sovereignty logos, bug 23). Was (H - 50) / 2.
const TDY = -1; // 31 Oct 2026 (bug 25): top line 2 px lower, away from the top edge (bug 23 had -3; -5 was too close)
const INFO_Y = 47; // bug 23 (31 Oct 2026): the box's one chosen info (bigger) + the small "Kills N", under the name
const MIN_K = 0.15;
const MAX_K = 2.5;

// hub (bug 19): a box in the "Go to Thera" / "Go to Turnur" view — wh = wormhole class (wormhole systems and Thera),
// regionName, the hole's size + "less than 2 hours left"; centre = Thera / Turnur itself (count = its public holes)
type HubInfo = {
  wh?: string;
  regionName: string;
  size?: number | null;
  short?: boolean;
  centre?: boolean;
  count?: number;
  holes?: PublicHole[]; // bug 79: every public hole between this far end and the hub, biggest first
};
// bug 77 (2 Nov 2026): the hub view's ring boxes are taller (a third line: signature + size); the middle box
// keeps the normal size, so the gate jump into the hub view is unchanged
const HH = 76;
// round 2 (feedback: "maybe make Thera bigger"): the middle box of the hub view, bigger, 3 lines
const CW = 220;
const CH = 80;
const nodeW = (n: { hub?: HubInfo }) => (n.hub?.centre ? CW : W);
// the time badge on a hub-view line: hours left in the wormhole map's time colours (Tailwind orange-300 = 16H+,
// indigo-300 = 4.5H, purple-300 = 4H, purple-400 = 1H)
// round 3: length of a drawn line, and the point a distance d along it (clamped to the ends)
const pathLen = (pts: BendPt[]) => {
  let t = 0;
  for (let i = 0; i + 1 < pts.length; i++) t += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  return t;
};
const pointAlong = (pts: BendPt[], d: number): BendPt => {
  let run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const seg = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    if (seg > 0 && run + seg >= d) {
      const t = Math.max(0, (d - run) / seg);
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
    }
    run += seg;
  }
  return pts[pts.length - 1];
};
// 19 Nov 2026 (a try): no red / blue border inside the systems on the route any more, only the band between them.
// true brings the borders back
const ROUTE_EDGE: boolean = false;
// 19 Nov 2026: the route band's ">" marks, as on the wormhole map: evenly spaced along the piece (pts = the part
// of the line you can see, in the direction of travel; back = the route runs the other way), sized from the band
const routeMarks = (pts: BendPt[], band: number, back = false): string[] => {
  if (pts.length < 2) return [];
  const total = pathLen(pts);
  const room = total - 1.2 * band;
  if (room < 0) return [];
  const gap = 1.8 * band;
  const n = Math.floor(room / gap) + 1;
  const first = total / 2 - ((n - 1) * gap) / 2;
  const len = 0.38 * band;
  const half = 0.43 * band;
  const f = (v: number) => v.toFixed(1);
  return Array.from({ length: n }, (_, k) => {
    const d = first + k * gap;
    const p = pointAlong(pts, d);
    const p0 = pointAlong(pts, Math.max(0, d - 2));
    const p1 = pointAlong(pts, Math.min(total, d + 2));
    const a = Math.atan2(p1.y - p0.y, p1.x - p0.x) + (back ? Math.PI : 0);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const tx = p.x + (ux * len) / 2;
    const ty = p.y + (uy * len) / 2;
    const bx = tx - ux * len;
    const by = ty - uy * len;
    return `M${f(bx - uy * half)},${f(by + ux * half)} L${f(tx)},${f(ty)} L${f(bx + uy * half)},${f(by - ux * half)}`;
  });
};
// bug 221: under a signature line in a k-space box's hover, when the chain behind that wormhole reaches Home
// bug 234: with more than one Home on the map `chain` says which ("the NAME home chain"), else "the Home chain"
const homeChainLine = (name: string, chain = 'the Home chain') => `\n<hs>${name} currently connects to ${chain}</hs>`;
// the system name in orange in every "Sig … to <system>" hover line
const sigTo = (name: string) => `<o>${name}</o>`;
// the time left after a "Sig … to <system>" hover line; most = our own connection's latest close ("at most")
const leftWord = (hl: number | null, most = false) =>
  hl == null
    ? ''
    : hl < 1
      ? ' <pk>(less than 1hr remaining)</pk>'
      : ` (${most ? 'at most ' : ''}${Math.floor(hl)}hr${Math.floor(hl) > 1 ? 's' : ''} remaining)`;
const timeBadge = (hl: number | null) =>
  hl == null
    ? null
    : {
        t: hl < 1 ? '<1H' : `${Math.floor(hl)}H`,
        bg: hl < 1 ? '#c084fc' : hl < 4 ? '#d8b4fe' : hl < 4.5 ? '#a5b4fc' : '#fdba74',
      };
const nodeH = (n: { hub?: HubInfo }) => (n.hub ? (n.hub.centre ? CH : HH) : H);
type RNode = {
  id: string;
  name: string;
  sec: number;
  region: number;
  x: number;
  y: number;
  outside: boolean;
  hub?: HubInfo;
};
const NO_HOLES: PublicHole[] = [];
const NO_IDS: string[] = [];
type RLink = { a: RNode; b: RNode; cross: boolean };
type WhCardDraw = {
  key: string;
  otherId: string;
  stubs: number;
  toHome: boolean;
  public: boolean; // a public Thera / Turnur hole from EVE Scout (bug 18): view only, dashed edge
  fromHub?: boolean; // a public hole seen from Turnur's own box: the card stands for the far system
  via?: { x: number; y: number }[]; // a far-column card: its line from the box goes through these points
  // the line to the card in the wormhole map's lifetime colours: under 4 hours, under 1 hour, probably IMM (or IMM),
  // an hour or more past its latest close. None = a normal line
  life?: 'h4' | 'h1' | 'immq' | 'over';
  label?: string; // the small text above the card (public holes: "EVE Scout"); else "To Home" when toHome
  side: CardSide;
  x: number;
  y: number;
  k: RNode; // the k-space box the card sits beside
  kspace: boolean; // the other end is k-space (name + security instead of class + J-number)
  kind?: 'hs' | 'ls' | 'ns';
  colour?: string;
  top: string;
  bottom: string;
  tip: string;
  kSig?: string; // bug 221: 'ABC-123 to J123456' - the signature in the k-space box that leads here, when known
};
// wormhole class colour = the Alliance Map's own class colours (light / dark set by the theme)
const whColour = (cls: string) => {
  const m = /^C(\d+)$/.exec(cls);
  if (m && ['1', '2', '3', '4', '5', '6', '13'].includes(m[1])) return `var(--al-c${m[1]})`;
  if (cls === 'P') return 'var(--al-p)';
  if (cls === 'T') return 'var(--al-t)';
  return 'var(--al-c13)';
};
const SIDE_VEC: Record<CardSide, [number, number]> = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] };
type View = { x: number; y: number; k: number }; // screen = world * k + (x, y)

// this browser's "Centre on entry system when the region changes" tick box — ticked unless unticked
// (new key on 18 Oct 2026, so everyone starts with it ticked)
// bug 174 (16 Nov 2026): tick box "Show full region as often as possible" - off unless ticked. While ticked,
// "Centre on entry system..." counts as unticked (its own saved value is left alone)
const QUICK_PAD = 400; // px; see viewFrame
const FULL_KEY = 'alRegionMapFullRegion';
const readFull = () => {
  try {
    return localStorage.getItem(FULL_KEY) !== '0';
  } catch {
    return true;
  }
};

// this browser's choices for the numbers (step 2): which stat, contrast, one outline colour
const STAT_KEY = 'alRegionMapStat';
const readLS = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeLS = (key: string, v: string) => {
  try {
    localStorage.setItem(key, v);
  } catch {
    // browser storage not available: the choice just isn't remembered
  }
};
const readStat = (): StatKey => {
  const v = readLS(STAT_KEY);
  return STAT_KEYS.includes(v as StatKey) ? (v as StatKey) : 'kills';
};
// bug 83 (3 Nov 2026): up to TWO Additional Info choices at once, each with its own colour
const STATS_KEY = 'alRegionMapStats'; // the ticked choices in the order of their places on the band, e.g. "jumps,rats"
const STATS_POS_KEY = 'alRegionMapStatsPos'; // '1' = the saved order is the order of the places
// Skyhooks and Friends (24 Nov 2026) have no cut-off: every system that has one gets the widest band
const NO_CUT_KEYS: StatKey[] = ['skyhooks'];
const BAND_KEYS: StatKey[] = ['jumps', 'kills', 'rats', 'target', 'skyhooks', 'assets']; // the choices that draw a band (two can be ticked)
// Friends (12 Dec 2026): its own tick box beside the Additional Info choices, on unless switched off
const FRIENDS_KEY = 'alRegionMapFriends'; // '0' = off
const FRIENDS_FILL = '#a3e635';
// the mark's size (radius): a system with one friend = 11.5 (23 across), the system with the most friends on
// the map shown = 17.5 (35 across), the others in proportion between; friendsMost is set on every draw
let friendsMost = 1;
const friendsR = (n: number) =>
  friendsMost > 1 ? 11.5 + (6 * (Math.min(Math.max(1, n), friendsMost) - 1)) / (friendsMost - 1) : 11.5;
// the mark's middle on the second line; a big mark moves down (over the box's bottom edge) to keep off the name
const friendsY = (lineY: number, n: number) => Math.max(lineY - 5, 26 + friendsR(n));
// the mark: a filled circle with how many friends are in the system; the rollover lists them.
// 13 Dec 2026: when a friend there has a cyno fitted, a big C is drawn round the number (the number counts
// the cyno ship too); one friend alone with a cyno is just a C. A right-click opens the menu that sets it by hand
const friendsC = (cx: number, cy: number, r: number) => {
  const p = r * 0.76;
  const dx = p * Math.cos((42 * Math.PI) / 180);
  const dy = p * Math.sin((42 * Math.PI) / 180);
  return (
    <path
      d={`M ${cx + dx} ${cy - dy} A ${p} ${p} 0 1 0 ${cx + dx} ${cy + dy}`}
      fill="none"
      stroke="#16202c"
      strokeWidth={r * 0.17}
    />
  );
};
const friendsMark = (
  rows: FriendRow[],
  cx: number,
  cy: number,
  cls: Record<string, string>,
  onMenu?: (e: ReactMouseEvent, rows: FriendRow[]) => void,
) => {
  const r = friendsR(rows.length);
  // a cyno ship with other friends: a C round the number; a cyno ship alone: a bold C like a number
  const solo = rows.length === 1 && rows.some(x => x.cyno);
  const hasC = !solo && rows.some(x => x.cyno);
  return (
    <g
      className={cls.FriendsMark}
      {...friendsListAttrs(rows)}
      onContextMenu={onMenu ? e => onMenu(e, rows) : undefined}
    >
      <circle cx={cx} cy={cy} r={r} fill={FRIENDS_FILL} />
      {hasC && friendsC(cx, cy, r)}
      {
        <text
          className={cls.Friends}
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ fontSize: ((solo ? 19 : hasC ? (rows.length > 9 ? 9 : 13) : rows.length > 9 ? 14 : 18) * r) / 11.5 }}
        >
          {solo ? 'C' : rows.length}
        </text>
      }
    </g>
  );
};
// rough width of a row of big numbers and small words on a system's second line
const infoWidth = (parts: [string, boolean, string?][]) =>
  parts.reduce((t, [s, num]) => t + s.length * (num ? 10.5 : 6.5), 0);
// where the mark's middle goes on the second line: the box's middle when it is free, else the middle of the gap
const friendsX = (leftEnd: number, rightStart: number, w: number, r: number) =>
  leftEnd + 3 <= w / 2 - r && rightStart - 3 >= w / 2 + r
    ? w / 2
    : Math.max(18, Math.min(w - 18, (leftEnd + rightStart) / 2));
// one letter in place of the word after a number, so the middle of the second line stays free
const SHORT_WORD: Partial<Record<StatKey, string>> = { kills: 'K', rats: 'R', jumps: 'J', target: 'T' };
const readStats = (): StatKey[] => {
  const v = (readLS(STATS_KEY) ?? '').split(',').filter(k => STAT_KEYS.includes(k as StatKey)) as StatKey[];
  if (v.length === 1) return v;
  // 12 Dec 2026: up to FOUR choices
  if (v.length >= 2 && v.length <= 4 && new Set(v).size === v.length && v.every(k => BAND_KEYS.includes(k))) {
    if (readLS(STATS_POS_KEY) === '1') return v;
    // saved while the places still followed the order of the tick boxes: keep that look once
    const sorted = [...v].sort((a, b) => STAT_KEYS.indexOf(a) - STAT_KEYS.indexOf(b));
    writeLS(STATS_KEY, sorted.join(','));
    writeLS(STATS_POS_KEY, '1');
    return sorted;
  }
  return [readStat()];
};
// the colours to pick from for the bands (purple, green, red and blue are already used on the map)
// in rainbow order, strong and pastel mixed (3 Nov 2026); no strong red / blue / green / purple, as the
// route border, rallies and the focus outline use those
const BAND_COLOURS: { name: string; c: string }[] = [
  { name: 'Red', c: '#ef4444' }, // Kills' starting colour from 9 Nov to 12 Dec 2026
  { name: 'Coral', c: '#fb7185' },
  { name: 'Orange', c: '#f97316' },
  { name: 'Peach', c: '#fdba74' },
  { name: 'Amber', c: '#f59e0b' },
  { name: 'Yellow', c: '#fde047' },
  { name: 'Butter', c: '#fef3c7' },
  { name: 'Lime', c: '#a3e635' },
  { name: 'Mint', c: '#86efac' },
  { name: 'Teal', c: '#14b8a6' },
  { name: 'Cyan', c: '#22d3ee' },
  { name: 'Sky', c: '#7dd3fc' },
  { name: 'Blue', c: '#3b82f6' }, // 12 Dec 2026: the target score's starting colour
  { name: 'Periwinkle', c: '#a5b4fc' },
  { name: 'Lavender', c: '#d8b4fe' },
  { name: 'Pink', c: '#ec4899' },
  { name: 'Rose', c: '#fbcfe8' },
];
// each info type keeps its OWN colour, wherever it sits (3 Nov 2026: Rats stays orange when Kills is ticked)
const COLOUR_KEY = (k: StatKey) => `alRegionMapColour_${k}`;
const ASSETS_TOTAL_KEY = 'alRegionMapAssetsTotal'; // bug 99: '1' = show the grand total
const ASSETS_WHO_KEY = 'alRegionMapAssetsWho'; // bug 99: '' = all characters, else one character's id
const COLOUR_DEFAULT: Partial<Record<StatKey, string>> = {
  // starting colours (3 Nov 2026)
  jumps: '#14b8a6', // teal
  kills: '#fb7185', // coral (12 Dec 2026; red from 9 Nov, coral before that)
  rats: '#f59e0b', // amber
  target: '#3b82f6', // blue
  pilots: '#a3e635', // lime
  assets: '#22d3ee', // cyan (bug 99, 5 Nov 2026)
};
const readColours = (): Partial<Record<StatKey, string>> => {
  const o: Partial<Record<StatKey, string>> = {};
  for (const k of BAND_KEYS) {
    const v = readLS(COLOUR_KEY(k));
    o[k] = v && BAND_COLOURS.some(x => x.c === v) ? v : (COLOUR_DEFAULT[k] ?? '#f59e0b');
  }
  return o;
};
// "Show my area": how much is shown round your pilot (0 = a few systems … 100 = a wide area)
const AREA_KEY = 'alRegionMapArea2'; // 19 Oct 2026: new scale with half the range; an old 'alRegionMapArea' value is doubled once
const OLD_AREA_KEY = 'alRegionMapArea';
const WH_WAIT_MS = 3000; // bug 49: how long to wait for the new wormhole's half card before going back without it
const QUICK_POS_KEY = 'alRegionMapQuickPos'; // bug 122: where the quick links box was dragged to
const readQuickPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(readLS(QUICK_POS_KEY) ?? 'null');
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? { x: v.x, y: v.y } : null;
  } catch {
    return null;
  }
};
// 9 Nov 2026: the "Routes settings" box (the tick boxes of Wanderer's Routes window): where it was dragged to,
// and '0' = closed with its X
const RS_POS_KEY = 'alRegionMapRouteSetPos';
const RS_OPEN_KEY = 'alRegionMapRouteSetOpen';
const readRsPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(readLS(RS_POS_KEY) ?? 'null');
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? { x: v.x, y: v.y } : null;
  } catch {
    return null;
  }
};
// keep the box's heading on the screen (also after the window gets smaller)
// 7 Dec 2026: the whole box stays on the screen (w, h = its size; before only a strip of it had to)
const clampQuick = (x: number, y: number, w = 80, h = 30) => ({
  x: Math.round(Math.max(0, Math.min(x, window.innerWidth - w))),
  y: Math.round(Math.max(0, Math.min(y, window.innerHeight - h))),
});
const readArea = () => {
  const v = readLS(AREA_KEY);
  const n = v == null ? NaN : Number(v);
  if (n >= 0 && n <= AREA_MAX) return n;
  // the old scale went twice as far: the same zoom is twice the number on the new scale
  const o = readLS(OLD_AREA_KEY);
  const old = o == null ? NaN : Number(o);
  return old >= 0 && old <= 100 ? Math.min(100, old * 2) : 80;
};
// Area size slider: 0 … 100 now covers what was 0 … 40 on the old scale (18 Oct 2026: max was far too wide)
// 19 Oct 2026: halved again — the right end is where the old halfway point was
// 24 Nov 2026: the slider's wide end now goes to 192 (it was 100): 1.5 times as wide a view; saved levels keep their meaning
const AREA_MAX = 192;
const areaToK = (v: number) => 1.6 * Math.pow(0.175 / 1.6, (0.2 * v) / 100);

// each neighbouring region gets its own soft background "zone" (18 Oct 2026)
const ZONE_COLOURS = ['#8b7fd6', '#3fa7c9', '#c97fb4', '#7fb069', '#d69a5c', '#5c7fd6'];
const ZONE_PAD = 46;
// bug 21: one zone piece round a box, with its own padding per side; each corner rounded by the smaller of its two sides
const zonePath = (n: { x: number; y: number }, p: { l: number; r: number; t: number; b: number }) => {
  const x0 = n.x - W / 2 - p.l;
  const x1 = n.x + W / 2 + p.r;
  const y0 = n.y - H / 2 - p.t;
  const y1 = n.y + H / 2 + p.b;
  const tl = Math.min(p.l, p.t);
  const tr = Math.min(p.r, p.t);
  const br = Math.min(p.r, p.b);
  const bl = Math.min(p.l, p.b);
  return (
    `M${x0 + tl},${y0}H${x1 - tr}A${tr},${tr} 0 0 1 ${x1},${y0 + tr}V${y1 - br}A${br},${br} 0 0 1 ${x1 - br},${y1}` +
    `H${x0 + bl}A${bl},${bl} 0 0 1 ${x0},${y1 - bl}V${y0 + tl}A${tl},${tl} 0 0 1 ${x0 + tl},${y0}Z`
  );
};
// 9 Nov 2026: the orange crosshair on the region map goes round the widest Additional Info band, just outside
// the purple one (gap BAND_MAX + 10), so both show when they are on the same system; shorter arms
const ORANGE_GAP = 21 + 16;
const ORANGE_ARM = 30;
// three choices: the part of a system's band each one gets (percentages of the band's own outline)
const Y_THIRDS = [
  'polygon(0% 0%, 50% 50%, 50% 100%, 0% 100%)', // first: left
  'polygon(0% 0%, 100% 0%, 50% 50%)', // second: top
  'polygon(100% 0%, 100% 100%, 50% 100%, 50% 50%)', // third: right
];
// four choices: an X, the same three places and the fourth at the bottom
const X_QUARTERS = [
  'polygon(0% 0%, 50% 50%, 0% 100%)', // first: left
  'polygon(0% 0%, 100% 0%, 50% 50%)', // second: top
  'polygon(100% 0%, 100% 100%, 50% 50%)', // third: right
  'polygon(0% 100%, 50% 50%, 100% 100%)', // fourth: bottom
];
const BAND_MAX = 21; // bug 28 (31 Oct 2026): 1.5x thicker (was 14) — outline 1 px … 15 px (1 + 14·t), drawn as a band outside the box (doubled, 18 Oct)

const LIST_GAP = 8; // route list down the left side: gap below the controls and from the edges
const PING_MS = 2100; // crosshair: shrinks onto the system and fades in 2 s, then removed
const GLIDE_MS = 1000; // "Centre on system" ticked / unticked: the map glides there (slow - fast - slow)
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// bug 14 + 15: the gate jump maths (JUMP, jumpFrame, …) live in allianceGateJump.ts

const clampK = (k: number) => Math.min(MAX_K, Math.max(MIN_K, k));
// zoom slider 0 … 100, even steps on a log scale (each step zooms by the same amount)
const kToSlider = (k: number) => Math.round((100 * Math.log(k / MIN_K)) / Math.log(MAX_K / MIN_K));
const sliderToK = (v: number) => MIN_K * Math.pow(MAX_K / MIN_K, v / 100);
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// when your pilot arrives the route is marked as arrived (the list shows "has arrived", every part FINISHED); also
// while the region map is closed
const ARRIVED_MS = 8000; // how long the green "has reached their destination" message stays
const ARRIVED_LIST_MS = 20000; // how long the finished route stays in the route list before it clears itself
const useRouteArrival = () => {
  const route = useRouteDest();
  const {
    data: { characters, userCharacters, mainCharacterEveId },
  } = useMapRootState();
  useEffect(() => {
    if (!route || route.arrived) return;
    const c = routePilotOf(route, characters, userCharacters, mainCharacterEveId);
    if (!c?.online || String(c.location?.solar_system_id) !== route.dest) return;
    // 8 Dec 2026, "Add waypoint": this was a stop: the route goes on to the next one
    if (route.later?.length) {
      const nameOf = (id: string) =>
        kspaceDataNow()?.systems[id]?.[0] ?? getSystemStaticInfo(id)?.solar_system_name ?? '';
      const here = nameOf(route.dest);
      const next = nameOf(route.later[0]);
      const reached = `${c.name} has reached a waypoint${here ? ` (${here})` : ''}${
        next ? `\nThe route goes on to ${next}` : ''
      }`;
      setReachNote(reached);
      setAutoFlash(reached, 5000, true);
      playPing('waypoint');
      const acts = getRouteActions();
      if (acts) acts.nextStop();
      else setRouteDest(route.later[0], route.charEveId, route.later.slice(1));
      return;
    }
    // 16 Nov 2026: say so in the middle of the screen (bigger, green)...
    const sys =
      kspaceDataNow()?.systems[route.dest]?.[0] ??
      getSystemStaticInfo(route.dest)?.solar_system_name ??
      (route.dest === String(THERA_ID) ? 'Thera' : '');
    setAutoFlash(`${c.name} has reached their destination${sys ? `\n(${sys})` : ''}`, ARRIVED_MS, true);
    playPing('autopilot');
    setRouteArrived();
  }, [route, characters, userCharacters, mainCharacterEveId]);
  // ...then the finished route clears itself (nothing is sent to EVE); it used to stay until "Clear route" was clicked
  const arrivedAt = route?.arrived ? route.setAt : null;
  useEffect(() => {
    if (arrivedAt == null) return;
    const t = setTimeout(clearRouteDest, ARRIVED_LIST_MS);
    return () => clearTimeout(t);
  }, [arrivedAt]);
};

// 10 Nov 2026: route in parts: follows each watched character along its route (also while the region map is
// closed or showing another region); a new destination forgets the old watches
// change 8 (11 Nov 2026): remembers WHERE on the route the character was last seen, for "In progress" and FINISHED;
// which part is offered is worked out live from where the character is
const usePartArrival = () => {
  const route = useRouteDest();
  const {
    data: { characters },
    outCommand,
  } = useMapRootState();
  const dest = route?.dest;
  useEffect(() => {
    setPartWatches(ws => {
      let changed = false;
      const out: typeof ws = [];
      for (const w of ws) {
        if (!dest || w.dest !== dest) {
          changed = true;
          continue;
        }
        const loc = (characters ?? []).find(c => c.eve_id === w.charId)?.location?.solar_system_id;
        const k = loc != null ? watchPath(w).indexOf(String(loc)) : -1;
        if (k >= 0 && k !== w.at) {
          changed = true;
          out.push({ ...w, at: k });
        } else out.push(w);
      }
      return changed ? out : ws;
    });
  }, [dest, characters]);
  // change 12 (12 Nov 2026): a character a part was sent to arrives on a LATER part (e.g. out of Thera): that part
  // is sent to EVE by itself. The low-sec / null-sec warning already covered every part when the first was sent.
  const ws = usePartWatches();
  // 8 Dec 2026: the character moved on to the next part of its route (gate part or wormhole part), so there is a new
  // instruction: the chime
  const partAt = useRef(new Map<string, number>());
  useEffect(() => {
    const data = kspaceDataNow();
    if (!dest || !data) return;
    for (const w of ws) {
      if (w.dest !== dest) continue;
      const c = (characters ?? []).find(x => x.eve_id === w.charId);
      const l = c?.online ? c.location?.solar_system_id : null;
      if (l == null) continue;
      const path = watchPath(w);
      const k = path.indexOf(String(l));
      if (k < 0) continue;
      const idx = showParts(data, path, w.parts).findIndex(p => k >= p.s && k < p.e);
      if (idx < 0) continue;
      const key = `${w.charId}|${w.dest}|${w.n ?? 0}`;
      const before = partAt.current.get(key);
      partAt.current.set(key, idx);
      if (before != null && idx > before) playPing();
    }
  }, [dest, characters, ws]);
  const busy = useRef(new Set<string>());
  useEffect(() => {
    const data = kspaceDataNow();
    if (!dest || !data) return;
    for (const w of ws) {
      if (w.dest !== dest || w.hold) continue;
      const c = (characters ?? []).find(x => x.eve_id === w.charId);
      const l = c?.online ? c.location?.solar_system_id : null;
      if (l == null) continue;
      const loc = String(l);
      const j = partOfLoc(w.parts, loc);
      const key = `${w.charId}|${w.dest}|${j}|${w.n ?? 0}`;
      if (j <= w.sent || busy.current.has(key)) continue;
      busy.current.add(key);
      const sub = restOfPart(data, w.parts[j], loc);
      const nm = (id: string) => data.systems[id]?.[0] ?? id;
      const who = c?.name ?? w.charId;
      const shown = showParts(data, watchPath(w), w.parts);
      const no = partNo(shown, j);
      const mark = () =>
        setPartWatches(all =>
          all.map(x => (x.charId === w.charId && x.dest === w.dest ? { ...x, sent: Math.max(x.sent, j) } : x)),
        );
      if (!sub.wps.length) {
        mark();
        continue;
      }
      void (async () => {
        try {
          for (let i = 0; i < sub.wps.length; i++) {
            await outCommand({
              type: OutCommand.setAutopilotWaypoint,
              data: {
                character_eve_ids: [w.charId],
                add_to_beginning: false,
                clear_other_waypoints: i === 0,
                destination_id: dockLastWp(sub.wps, i, w.dest),
              },
            });
          }
          mark();
          setAutoFlash(
            `${shown.length > 1 ? `Part ${no} of route` : 'Route'} sent to ${who}\n(${nm(sub.from)} to ${nm(sub.to)})`,
          );
        } catch {
          setAutoFlash(`Could not send part ${no} of the route to EVE for ${who}`);
        }
      })();
    }
  }, [dest, characters, ws, outCommand]);
};

// 5 Dec 2026: "Show assets info" clicked in a region map system's menu (kept for this tab, also when the region
// changes) — reads your assets without the "Assets" tick box
let regionAssetsAsked = false;

export const AllianceRegionMap = () => {
  const sysId = useRegionMapSystem();
  useRouteArrival();
  usePartArrival();
  // bug 189: the bubbles and 'eyes' on gate lines are kept up to date all the time the map is open
  const {
    data: { characters: gateChars },
    outCommand: gateOut,
  } = useMapRootState();
  useGateMarksHost(gateOut, gateChars);
  // the region map is closed: the route list (if a route is set) shows on the wormhole map
  if (!sysId)
    return (
      <>
        <AllianceRouteListHost />
        <AllianceKillsListTip />
      </>
    );
  return (
    <>
      <RegionMap key={sysId} startId={sysId} />
      <AllianceKillsListTip />
      <AllianceFriendsListTip />
    </>
  );
};

const RegionMap = ({ startId }: { startId: string }) => {
  // bug 44: already loaded (every time but the first per visit) = drawn in the very first frame, no "Loading…" flash
  const [data, setData] = useState<KspaceData | null>(kspaceDataNow);
  const [error, setError] = useState<string | null>(null);
  // the system the map is centred on: where it was opened, or a neighbouring system clicked since
  // bug 19 (1 Nov 2026): the "Go to Thera" / "Go to Turnur" view — Thera or Turnur in the middle, every
  // public hole's far end round it. Acts like a region (Previous region goes back). null = a normal region.
  // Turnur has no view of its own any more (its holes stand beside its box on its region map): a remembered one
  // opens Turnur's region map
  const startHub0 = hubOfStartId(startId);
  const startHub = startHub0 === TURNUR_ID ? null : startHub0;
  const [focusId, setFocusId] = useState(startHub0 ?? startId);
  const [hub, setHub] = useState<string | null>(startHub);
  const focusOn = (id: string) => {
    setHub(null);
    setFocusId(id);
  };
  const wrapRef = useRef<HTMLDivElement>(null);
  const fitCache = useRef<{ key: string; v: FitView | null }>({ key: '', v: null }); // bug 108
  const ctrlRef = useRef<HTMLDivElement>(null); // top-left column: the quick links
  // bug 122 (9 Nov 2026): the quick links box can be dragged by its heading; where it was left is remembered
  // (per browser); double-click the heading = back to its normal place
  const [quickPos, setQuickPos] = useState(readQuickPos);
  const quickRef = useRef<HTMLDivElement>(null);
  // 7 Dec 2026: the box's own size, so a remembered place can never leave part of it off the screen
  const [quickSize, setQuickSize] = useState({ w: 200, h: 220 });
  useEffect(() => {
    const measure = () => {
      const b = quickRef.current?.getBoundingClientRect();
      if (b && b.width && b.height)
        setQuickSize(s =>
          Math.abs(s.w - b.width) < 1 && Math.abs(s.h - b.height) < 1 ? s : { w: b.width, h: b.height },
        );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });
  const startQuickDrag = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const box = quickRef.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let last: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      last = clampQuick(ev.clientX - dx, ev.clientY - dy);
      setQuickPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (last) writeLS(QUICK_POS_KEY, JSON.stringify(last));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const resetQuickPos = () => {
    setQuickPos(null);
    writeLS(QUICK_POS_KEY, '');
  };
  // 9 Nov 2026: the "Routes settings" box: dragged like the quick links box, closed with its X (remembered)
  const [rsPos, setRsPos] = useState(readRsPos);
  const [rsOpen, setRsOpen] = useState(() => readLS(RS_OPEN_KEY) !== '0');
  const rsRef = useRef<HTMLDivElement>(null);
  const startRsDrag = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const box = rsRef.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let last: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      last = clampQuick(ev.clientX - dx, ev.clientY - dy);
      setRsPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (last) writeLS(RS_POS_KEY, JSON.stringify(last));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const resetRsPos = () => {
    setRsPos(null);
    writeLS(RS_POS_KEY, '');
  };
  const showRs = (on: boolean) => {
    // 3 Dec 2026: the link in the route list also puts a dragged box back under the list
    if (on) resetRsPos();
    setRsOpen(on);
    writeLS(RS_OPEN_KEY, on ? '1' : '0');
  };
  const centreRef = useRef<HTMLDivElement>(null); // the centred controls
  const [routeTop, setRouteTop] = useState(52);
  const [stripTop, setStripTop] = useState(LIST_GAP);
  const stripRef = useRef<HTMLDivElement>(null);
  // 21 Dec 2026: where the map is and its zoom. A move (drag, glide, zoom, gate jump) used to draw the whole region
  // map again at every step. Now a step only writes the new place onto the drawn map (moveView); everything is
  // drawn again when the move has stopped, or when the zoom has changed enough for the line thickness to differ.
  // viewRef always holds the place of this moment; the state only asks for a new drawing.
  const [, setViewState] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);
  const viewG = useRef<SVGGElement>(null);
  const zoomSlider = useRef<HTMLInputElement>(null);
  const drawnK = useRef(0); // the zoom everything was last drawn at
  const settleT = useRef(0);
  // 21 Dec 2026 (trial, "Move region map as a picture"): the map is drawn in a frame that is QUICK_PAD bigger than
  // the screen on every side and keeps the place it was drawn at (drawnView); a step of a move only moves and
  // resizes that frame, which costs the browser almost nothing. (Moving the svg itself with its overflow shown made
  // the browser paint everything again at every step: measured, much heavier than the way of before.)
  const viewFrame = useRef<HTMLDivElement>(null);
  const drawnView = useRef<View | null>(null);
  const quickOn = readQuick();
  const quick = useRef(quickOn);
  const pad = useRef(quickOn ? QUICK_PAD : 0);
  const moving = useRef(false);
  // 29 Dec 2026: a gate jump in the trial way draws far less. jumpSoft: how far the picture may be stretched
  // before the map is drawn again (0 = no gate jump is running: the usual 1.5 and the line thickness rules).
  // drawAt: the place the map is drawn at while the place on screen (viewRef) is another one: a new region is
  // drawn once, where its zoom out ends, and the zoom out only moves that picture
  const jumpSoft = useRef(0);
  const drawAt = useRef<View | null>(null);
  // where the frame goes for the place v, when the map was drawn at d
  const frameAt = (v: View, d: View) => {
    const s = v.k / d.k;
    return { s, x: v.x - s * d.x, y: v.y - s * d.y };
  };
  const paintView = (v: View | null) => {
    if (!v) return;
    const frame = viewFrame.current;
    const d = drawnView.current;
    if (quick.current && frame && d) {
      const f = frameAt(v, d);
      const same = f.s === 1 && f.x === 0 && f.y === 0;
      if (!same && moving.current) frame.style.willChange = 'transform';
      frame.style.transform = same ? '' : `translate(${f.x}px,${f.y}px) scale(${f.s})`;
    } else {
      const p = pad.current;
      viewG.current?.setAttribute('transform', `translate(${v.x + p},${v.y + p}) scale(${v.k})`);
    }
    if (zoomSlider.current) zoomSlider.current.value = String(kToSlider(v.k));
  };
  // the trial way: does the moved frame still cover the whole screen? (false = draw the map again at its new place)
  const frameCovers = (v: View) => {
    const d = drawnView.current;
    const el = wrapRef.current;
    if (!d || !el) return false;
    const f = frameAt(v, d);
    const p = pad.current;
    return (
      -f.x / f.s >= -p &&
      -f.y / f.s >= -p &&
      (el.clientWidth - f.x) / f.s <= el.clientWidth + p &&
      (el.clientHeight - f.y) / f.s <= el.clientHeight + p
    );
  };
  // a move that is finished, or made in one go
  const setView: Dispatch<SetStateAction<View | null>> = a => {
    const v = typeof a === 'function' ? a(viewRef.current) : a;
    window.clearTimeout(settleT.current);
    viewRef.current = v;
    moving.current = false;
    jumpSoft.current = 0;
    drawAt.current = null;
    paintView(v);
    setViewState(v);
  };
  // the move has stopped: draw everything at its place (in the trial way always, so the picture gets sharp again)
  const settle = () => {
    moving.current = false;
    jumpSoft.current = 0;
    drawAt.current = null;
    setViewState(quick.current && viewRef.current ? { ...viewRef.current } : viewRef.current);
  };
  // one step of a running move
  const moveView = (v: View) => {
    window.clearTimeout(settleT.current);
    viewRef.current = v;
    moving.current = true;
    paintView(v);
    const d = drawnK.current;
    const off = (a: number, b: number) => Math.abs(a / b - 1) > 0.08;
    const soft = quick.current ? jumpSoft.current : 0;
    if (
      !viewG.current ||
      !d ||
      (!soft &&
        (off(Math.max(1, 1.2 / v.k), Math.max(1, 1.2 / d)) || off(Math.max(4.5, 3 / v.k), Math.max(4.5, 3 / d)))) ||
      // the trial way: a picture stretched this far gets drawn again, so it never looks too soft; and so does one
      // moved or shrunk so far that its frame no longer covers the screen
      (quick.current && (v.k / d > (soft || 1.5) || !frameCovers(v)))
    ) {
      drawAt.current = null;
      setViewState(v);
      if (quick.current) settleT.current = window.setTimeout(settle, 120);
      return;
    }
    settleT.current = window.setTimeout(settle, 120);
  };
  const view = drawAt.current ?? viewRef.current;
  drawnK.current = view?.k ?? 0;
  // after every drawing: the drawn map is at `view` again, so the svg goes back to its own place (and to sharp
  // painting when the move is over); the Zoom slider follows every drawing
  useLayoutEffect(() => {
    const frame = viewFrame.current;
    quick.current = quickOn;
    pad.current = quickOn ? QUICK_PAD : 0;
    const p = pad.current;
    if (view) viewG.current?.setAttribute('transform', `translate(${view.x + p},${view.y + p}) scale(${view.k})`);
    drawnView.current = view;
    if (frame) {
      frame.style.transform = '';
      if (!moving.current || !quick.current) frame.style.willChange = '';
    }
    paintView(viewRef.current);
  });
  // the title and the system copy of a gate jump fade by writing straight to the page too
  const jumpTitleEl = useRef<HTMLDivElement>(null);
  const entryCardEl = useRef<SVGForeignObjectElement>(null);
  const jumpFade = useRef({ title: 1, card: 1 });
  const moved = useRef(false);
  const glide = useRef(0); // running glide (requestAnimationFrame id), 0 = none
  const lastBox = useRef<unknown>(null);
  // bug 14: a running gate jump's "swap the region now" (also run when the jump is stopped half way, e.g. by a drag)
  const jumpEnd = useRef<(() => void) | null>(null);
  // the new region starts zoomed in on this box (bug 15: also on the very first region, when coming from the
  // wormhole map by a gate jump)
  const jumpIn = useRef<{ id: string; k: number; look?: RealCardLook | null; at?: ScreenAt } | null>(
    takeEntryJump(startId),
  );
  // bug 17 (30 Oct 2026): big "Entering PROVIDENCE" title while a gate jump shows the new region;
  // o = opacity (fades out during the final glide)
  const [jumpTitle, setJumpTitle] = useState<{ name: string; o: number } | null>(null);
  // bug 47 (1 Nov 2026): coming from the wormhole map, an exact copy of the real wormhole-map card sits over
  // the box we arrive at and fades out while the region map zooms out (o = its opacity)
  const [entryCard, setEntryCard] = useState<{ id: string; look: RealCardLook; o: number } | null>(null);
  // bug 38 follow-up (1 Nov 2026): the dashed box you clicked turns solid at once, so the zoom in has no
  // moving dashes and the swap to the new region (solid boxes) is seamless
  const [jumpBox, setJumpBox] = useState<string | null>(null);
  // bug 77: a taller hub-view box shrinks to the normal box size while the gate jump zooms onto it (0 → 1)
  const [jumpShrink, setJumpShrink] = useState(0);
  // bug 93 (4 Nov 2026): the size a box is DRAWN at right now — the Thera / Turnur view's boxes are bigger
  // than 166 x 60 (and a ring box shrinks back to 60 tall while a gate jump zooms onto it), so anything drawn round
  // a box (Additional Info bands, blip glow, ping cut-outs) uses this instead of W / H
  const drawW = (n: RNode) => nodeW(n);
  const drawH = (n: RNode) => (n.hub && !n.hub.centre && jumpBox === n.id ? HH - (HH - H) * jumpShrink : nodeH(n));
  // bug 121 (8 Nov 2026): a waiting "then zoom out to the whole region" (search box pick); any other move cancels it
  const wholeAfter = useRef<ReturnType<typeof setTimeout>>();
  const stopGlide = () => {
    if (glide.current) cancelAnimationFrame(glide.current);
    glide.current = 0;
    jumpSoft.current = 0;
    drawAt.current = null;
    if (wholeAfter.current) clearTimeout(wholeAfter.current);
    wholeAfter.current = undefined;
    setJumpTitle(null);
    setEntryCard(null);
    const end = jumpEnd.current;
    jumpEnd.current = null;
    if (end) end();
  };
  // tick box on the map: put the clicked system in the middle of the screen (18 Oct 2026)
  // bug 212: "Centre on me" / "Show my area" keep THAT character in the middle on every jump, until
  // "Show whole region" / "Back to whole region" or the "full region" tick box. Either this or "Show full region
  // as often as possible": while a character is kept in the middle the tick box counts as unticked (its saved
  // value is not touched)
  const [keep, setKeep] = useState<{ char: string } | null>(null);
  const keepRef = useRef(keep);
  keepRef.current = keep;
  // bug 212: the kept character jumps into a neighbour region - where the gate jump's zoom out has to end
  const keepArrive = useRef<{ id: string; k: number } | null>(null);
  const lastMe = useRef<string | null>(null); // the character the two buttons last went to
  const [fullSet, setFullState] = useState(readFull); // bug 174
  const full = fullSet && !keep;
  // 24 Nov 2026: the two tick boxes are gone. "Show whole region" and "Centre on me" are the remembered choice
  // (fullSet: true = the whole region, the start; false = my character); a region always opens on all of it
  const centre = false;
  const outlineSet = useOutlineOn(); // bug 42 tick box, in the top bar since bug 65
  const outline = outlineSet;
  const saveFull = (on: boolean) => {
    setFullState(on);
    try {
      localStorage.setItem(FULL_KEY, on ? '1' : '0');
    } catch {
      // browser storage not available: the tick box just isn't remembered
    }
  };

  // the numbers (step 2)
  const {
    data: { characters, userCharacters, mainCharacterEveId, connections, userHubs },
    storedSettings: { settingsRoutes, settingsRoutesUpdate },
    outCommand,
  } = useMapRootState();
  // bug 71 comms name: "Some Alt (Timmy)" in the Friends hover and rally labels when ticked in Appearance
  const commsAll = useCommsEverywhere();
  // bug 101 (7 Nov 2026): Map settings → Appearance → "Stargate line thickness" also sets the gate lines here
  const gateLineSetting = useAllianceAppearance().gateLine;
  // bug 233 (25 Nov 2026): one tick box for both maps, Map settings → Appearance → "Simpler k-space colours".
  // Unticked: EVE's own colour for each security level (bug 132). Ticked: the wormhole map's three colours.
  const followAp = useAllianceAppearance();
  const simpleSec = followAp.simpleSec === 1;
  const trueSecStyle = (sec: number) => {
    const kind = secKind(sec);
    return {
      '--al-sec': simpleSec
        ? `var(--${kind === 'hs' ? 'al-hs-blue' : kind === 'ls' ? 'al-l' : 'al-n'})`
        : `var(--${SECURITY_FOREGROUND_CLASSES[secShown(sec).toFixed(1)] ?? 'eve-security-color-00'})`,
    } as CSSProperties;
  };
  // layout editor (8 Nov 2026): its own gate line thickness while it is open
  const gateW = isLayoutEditing() ? getEditGateW() : gateLineSetting;
  const pingWho = (p: { character_name: string; character_eve_id: string }) =>
    commsElseName(p.character_name, p.character_eve_id);
  // bug 18: public Thera + Turnur holes (EVE Scout); bug 19 also draws the hub view from them
  const publicHoles = usePublicHoles(outCommand);
  // bug 221 (21 Nov 2026): the signatures on our map that lead to a system, for the half cards' hover
  const whSigCodes = useWhSigCodes();
  // bug 89 (4 Nov 2026): metaliminal storms (shared with the wormhole map's cards, tick box "Show storms")
  const storms = useStorms(outCommand);
  // bug 83: up to two choices, kept in the order they were ticked (the newest last)
  const [picks, setPicks] = useState<StatKey[]>(readStats);
  const [friendsOn, setFriendsOn] = useState(() => readLS(FRIENDS_KEY) !== '0');
  // in the order of their places on the band: two = left, right; three = left, top, right; four = left, top,
  // right, bottom. A newly ticked one goes last; the small square in the box swaps two of them
  const shown = picks;
  const stat: StatKey = shown[0] ?? 'none'; // the first (or only) choice
  const dual = shown.length >= 2; // more than one choice (two, or three since 12 Dec 2026)
  const triple = shown.length === 3;
  const many = shown.length >= 3; // three or four
  const quad = shown.length === 4;
  // bug 172 (15 Nov 2026): raidable Skyhooks (EVE's public list), only read while Skyhooks is ticked. Its band
  // is always the widest, green = open now, blue = opens soon (no colour to pick, no Contrast / Cutoff)
  const skyhooksOn = picks.includes('skyhooks');
  const skyhooks = useSkyhooks(outCommand, skyhooksOn);
  // Contrast + Cutoff for each choice: a new choice starts with Contrast fully right (18 Oct 2026)
  // and no cutoff (bug 28); and again every time the region map opens (19 Oct 2026)
  // bug 83 (3 Nov 2026): ONE Contrast slider for both choices; Cutoff is one slider too, but each choice
  // keeps its own cutoff NUMBER (the same slider spot means a different number for rats than for kills)
  // bug 220 (24 Nov 2026): no Contrast slider any more. Two cut-off sliders instead, and the one in use sets
  // the contrast by itself: "Proportional" = 75% of the old slider's travel, "Busiest first" = its far left
  // (24 Nov 2026, later) the start: "Proportional" in use at far left (a cut-off of 1)
  const [cutMode, setCutMode] = useState<'prop' | 'order'>('prop');
  // the slider in use: 100 = far right = the busiest number on screen, 0 = far left = a cut-off of 1.
  // There is no "no cut-off" any more; while not in use "Proportional" rests at far left and
  // "Busiest first" at far right
  const [cutPos, setCutPos] = useState(0);
  const contrast = cutMode === 'prop' ? 2.3 : 0.3;
  const toggleStat = (k: StatKey) => {
    let next: StatKey[];
    if (!BAND_KEYS.includes(k)) next = picks.includes(k) && k !== 'none' ? ['none'] : [k];
    else if (picks.includes(k)) {
      // any box can be unticked; unticking the last one = "Nothing" (3 Nov 2026)
      next = picks.length < 2 ? ['none'] : picks.filter(x => x !== k);
    } else {
      const band = picks.filter(x => BAND_KEYS.includes(x));
      if (band.length >= 4) return; // four ticked already: untick one first
      next = [...band, k];
    }
    setPicks(next);
    writeLS(STATS_KEY, next.join(','));
    writeLS(STATS_POS_KEY, '1');
    writeLS(STAT_KEY, STAT_KEYS.filter(x => next.includes(x))[0] ?? 'kills');
    if (!picks.includes(k)) {
      setCutMode('prop');
      setCutPos(0);
    }
  };
  // two choices change places on the band (the small square in the box)
  const swapPicks = (a: number, b: number) => {
    const next = [...shown];
    [next[a], next[b]] = [next[b], next[a]];
    setPicks(next);
    writeLS(STATS_KEY, next.join(','));
    writeLS(STATS_POS_KEY, '1');
  };
  // bug 83: the band colour for the first (left) and second (right) choice, remembered in this browser
  const [colourOf, setColourOfState] = useState(readColours);
  const colours = shown.map(k => (k === 'skyhooks' ? SKYHOOK_OPEN : (colourOf[k] ?? '#f59e0b'))); // in the order shown: [left, right]
  const setColour = (k: StatKey, c: string) => {
    setColourOfState(o => ({ ...o, [k]: c }));
    writeLS(COLOUR_KEY(k), c);
  };
  // "Reset colours" button: every info type back to its starting colour
  const resetColours = () => {
    for (const k of BAND_KEYS) writeLS(COLOUR_KEY(k), '');
    setColourOfState(readColours());
  };
  // ── bug 99 part 2 (5 Nov 2026): your characters' assets — read only while Assets is ticked ──
  const assetsOn = picks.includes('assets');
  const [assetsAsked, setAssetsAsked] = useState(() => regionAssetsAsked);
  // read while ticked, or after "Show assets info" in a system's menu (the tick box still decides the colours)
  const assetsRead = assetsOn || assetsAsked;
  const assets = useAllianceAssets(outCommand, assetsRead);
  // its OWN character drop-down, not the Follow character one ("i might not want the person being followed")
  const [assetsWho, setAssetsWhoState] = useState(() => readLS(ASSETS_WHO_KEY) ?? '');
  const setAssetsWho = (v: string) => {
    setAssetsWhoState(v);
    writeLS(ASSETS_WHO_KEY, v);
  };
  const assetsChars = useMemo(() => chosenChars(assets.reply, assetsWho), [assets.reply, assetsWho]);
  const assetsBySys = useMemo(() => assetsPerSystem(assetsOn ? assetsChars : []), [assetsOn, assetsChars]);
  const assetsMenuBySys = useMemo(() => assetsPerSystem(assetsRead ? assetsChars : []), [assetsRead, assetsChars]);
  const [assetsNow, setAssetsNow] = useState(Date.now()); // for "Next refresh possible at …"
  useEffect(() => {
    if (!assetsOn) return;
    const t = setInterval(() => setAssetsNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [assetsOn]);
  const assetsRefresh = refreshState(assets.reply, assetsWho, assetsNow);
  const assetsBusy = assetsReading(assets.reply, assetsWho, assets.pending); // red + pulsing (5 Nov 2026)
  // "Show total" tick box, off by default (5 Nov 2026: hide it when sharing your screen)
  const [assetsTotalOn, setAssetsTotalOnState] = useState(() => readLS(ASSETS_TOTAL_KEY) === '1');
  const setAssetsTotalOn = (v: boolean) => {
    setAssetsTotalOnState(v);
    writeLS(ASSETS_TOTAL_KEY, v ? '1' : '0');
  };

  useEffect(() => {
    let alive = true;
    loadKspaceData()
      .then(d => alive && setData(d))
      .catch(e => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, []);

  const regionId = hub ? HUB_PREFIX + hub : data?.systems[focusId] ? String(data.systems[focusId][2]) : null;
  const regionName = hub ? hubName(hub) : data && regionId ? (data.regions[regionId] ?? '') : '';
  // ── bug 3 (29 Oct 2026): "Back to previous region", like a browser's Back button ──
  // each entry = a region you left (by a neighbour click, the search box or the Rallies list) and where the map was
  // 13 Dec 2026: kept outside the region map (it is rebuilt every time it opens), so "Back" still knows the
  // regions looked at before the wormhole map was shown in between
  const regionBack = useRegionBackList();
  // used once by the fit effect when going back (also by "Back" on the wormhole map)
  const restoreView = useRef<View | null>(takeBackRestore(startId));
  // the region an entry was already made for (or that "Back" was pressed in): the watch below adds nothing for it
  const backDone = useRef<string | null>(null);
  const rememberRegion = (toRegion: string | null) => {
    if (!regionId || toRegion === regionId) return;
    backDone.current = regionId;
    pushRegionBack({ region: regionId, focus: focusId, view: viewRef.current, hub });
  };
  // every other way the region shown changes is remembered too (Follow character, a portrait click, a region map
  // opened from the wormhole map after another one was looked at)
  const seen = useRef<RegionBackEntry | null>(null);
  const seenStarted = useRef(false);
  useEffect(() => {
    if (!regionId) return;
    if (!seenStarted.current) {
      seenStarted.current = true;
      seen.current = getRegionLeft();
    }
    const prev = seen.current;
    if (prev && prev.region !== regionId) {
      if (backDone.current !== prev.region) pushRegionBack(prev);
      backDone.current = null;
    }
    seen.current = { region: regionId, focus: focusId, view: viewRef.current, hub };
  });
  useEffect(() => () => setRegionLeft(seen.current), []);

  // bug 19: the hub view's holes, and the wormhole systems' names + classes (loaded from Wanderer when needed)
  const hubHoles = useMemo(() => (hub ? publicHoles.filter(h => h.hub === hub) : NO_HOLES), [hub, publicHoles]);
  const hubWhKey = [...new Set(hubHoles.filter(h => !inKspace(h.other)).map(h => h.other))].sort().join(',');
  const hubWhIds = useMemo(() => (hubWhKey ? hubWhKey.split(',') : NO_IDS), [hubWhKey]);
  const { lastUpdateKey: hubStaticKey } = useLoadSystemStatic({ systems: hubWhIds });
  // layout editor (8 Nov 2026): systems moved by hand, drawn while "Use edited layouts" is ticked or the editor is open
  const layoutVer = useLayoutEditsVersion();
  const layoutEditing = isLayoutEditing();
  const {
    nodes: baseNodes,
    links: baseLinks,
    box: rawBox,
  } = useMemo(() => {
    if (hub) {
      if (!data) return { nodes: [] as RNode[], links: [] as RLink[], box: null };
      // one box per far end; bug 79: every hole to it kept, biggest first (the box + line show the biggest)
      const all = new Map<string, PublicHole[]>();
      for (const h of hubHoles) all.set(h.other, [...(all.get(h.other) ?? []), h]);
      for (const l of all.values()) l.sort((a, b) => shipRank(b) - shipRank(a));
      const best = new Map<string, PublicHole>([...all].map(([k, l]) => [k, l[0]]));
      const items: (HubItem & { hole: PublicHole })[] = [];
      for (const [id, hole] of best) {
        const st = getSystemStaticInfo(id);
        if (inKspace(id)) {
          const ks = data.systems[id];
          const region = ks ? ks[2] : 0;
          items.push({
            id,
            hole,
            name: ks?.[0] ?? st?.solar_system_name ?? id,
            sec: ks ? ks[1] : parseFloat(String(st?.security ?? '0')) || 0,
            region,
            regionName: ks ? (data.regions[String(region)] ?? '') : (st?.region_name ?? ''),
          });
        } else
          items.push({
            id,
            hole,
            name: st?.solar_system_name ?? id,
            sec: -1,
            region: 0,
            regionName: '',
            wh: st?.class_title ?? '?',
          });
      }
      const sorted = sortHubItems(items) as (HubItem & { hole: PublicHole })[];
      const slots = hubSlots(sorted.length);
      const tk = data.systems[TURNUR_ID];
      const centre: RNode =
        hub === TURNUR_ID && tk
          ? {
              id: TURNUR_ID,
              name: tk[0],
              sec: tk[1],
              region: tk[2],
              x: 0,
              y: 0,
              outside: false,
              hub: { regionName: data.regions[String(tk[2])] ?? '', centre: true, count: sorted.length },
            }
          : {
              id: hub,
              name: hubName(hub),
              sec: -1,
              region: 0,
              x: 0,
              y: 0,
              outside: false,
              hub: { wh: 'Thera', regionName: '', centre: true, count: sorted.length },
            };
      const nodes: RNode[] = [
        centre,
        ...sorted.map((it, i) => ({
          id: it.id,
          name: it.name,
          sec: it.sec,
          region: it.region,
          x: slots[i].x,
          y: slots[i].y,
          outside: false,
          hub: {
            wh: it.wh,
            regionName: it.regionName,
            size: it.hole.size,
            short: !!it.hole.short,
            holes: all.get(it.id) ?? [it.hole],
          },
        })),
      ];
      const xs = nodes.map(n => n.x);
      const ys = nodes.map(n => n.y);
      return {
        nodes,
        links: [] as RLink[],
        box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
      };
    }
    const layout =
      data && regionId && data.layouts[regionId] ? layoutWithEdits(data.layouts[regionId], regionId) : undefined;
    if (!data || !layout) return { nodes: [] as RNode[], links: [] as RLink[], box: null };
    const nodes: RNode[] = [];
    const byId: Record<string, RNode> = {};
    for (const id in layout) {
      const s = data.systems[id];
      if (!s) continue;
      const n: RNode = {
        id,
        name: s[0],
        sec: s[1],
        region: s[2],
        x: layout[id][0] * SCALE,
        y: layout[id][1] * SCALE,
        outside: String(s[2]) !== regionId,
      };
      nodes.push(n);
      byId[id] = n;
    }
    const links: RLink[] = [];
    for (const [a, b] of data.gates) {
      const na = byId[a];
      const nb = byId[b];
      if (na && nb) links.push({ a: na, b: nb, cross: na.region !== nb.region });
    }
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const n of nodes) {
      x0 = Math.min(x0, n.x);
      y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x);
      y1 = Math.max(y1, n.y);
    }
    return { nodes, links, box: nodes.length ? { x0, y0, x1, y1 } : null };
    // hubStaticKey: the wormhole systems' names arrived
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, regionId, hub, hubHoles, hubStaticKey, layoutVer]);
  // the same box object while the region (and its size) stays the same, so the hub view's every-minute update
  // doesn't jump the map back to the whole view
  // (the hub view only counts as "new" when it goes from no holes to some, so a hole coming or going keeps your zoom)
  const boxKeyNow = !rawBox
    ? ''
    : hub
      ? `${regionId}|${baseNodes.length > 1 ? 'ring' : 'alone'}`
      : `${regionId}|${[rawBox.x0, rawBox.y0, rawBox.x1, rawBox.y1].map(Math.round).join('|')}`;
  // layout editor: moving a box at the region's edge must not re-fit the map while editing (re-fits once after Done)
  const boxKeyKeep = useRef('');
  if (!layoutEditing || !boxKeyKeep.current.startsWith(`${regionId}|`)) boxKeyKeep.current = boxKeyNow;
  const boxKey = boxKeyKeep.current;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const box = useMemo(() => rawBox, [boxKey]);

  // half wormhole cards (step 3, 18 Oct 2026): every wormhole on our map from a k-space system in
  // this region gets a half card beside that box; boxes in the way are pushed outward (only those); since
  // 19 Oct 2026 a card also keeps off the gate lines (slides beside the line, or picks another side)
  const {
    data: { systems: mapSystems, connections: mapConns },
  } = useMapRootState();
  // bug 18 (1 Nov 2026): public Thera + Turnur holes (EVE Scout) as half cards — every one, always
  // (3 Dec 2026: the "Show Thera + Turnur holes" tick box is gone)
  const publicConns = useMemo(() => {
    const out: CardConn[] = [];
    const seen = new Set<string>(); // bug 79: two holes between the same pair = still ONE half card
    for (const h of publicHoles)
      if (!seen.has(`${h.other}>${h.hub}`)) {
        seen.add(`${h.other}>${h.hub}`);
        out.push({ source: h.other, target: h.hub, type: 0, public: true });
        // the other direction: beside Turnur's own box (a k-space box on its region map), one half card for
        // each far system. Thera has no box on a region map, so nothing is placed for it
        out.push({ source: h.hub, target: h.other, type: 0, public: true });
      }
    return out;
  }, [publicHoles]);
  // names and classes of the wormhole systems behind Turnur's public holes, for those half cards
  const turnurWhKey = [...new Set(publicHoles.filter(h => h.hub === TURNUR_ID && !inKspace(h.other)).map(h => h.other))]
    .sort()
    .join(',');
  const turnurWhIds = useMemo(() => (turnurWhKey ? turnurWhKey.split(',') : NO_IDS), [turnurWhKey]);
  const { lastUpdateKey: turnurStaticKey } = useLoadSystemStatic({ systems: turnurWhIds });
  // bug 82: the shown public holes by their k-space end, for the box hover tips (biggest ship first)
  const publicByK = useMemo(() => {
    const shown = new Set(publicConns.map(c => `${c.source}>${c.target}`));
    const m = new Map<string, PublicHole[]>();
    for (const h of publicHoles) {
      if (!shown.has(`${h.other}>${h.hub}`)) continue;
      const l = m.get(h.other) ?? [];
      l.push(h);
      m.set(h.other, l);
    }
    for (const l of m.values()) l.sort((a, b) => shipRank(b) - shipRank(a));
    return m;
  }, [publicHoles, publicConns]);
  const whPlaced = useMemo(() => {
    const homeIds = new Set((mapSystems ?? []).filter(s => isAllianceHome(s.labels, s.status)).map(s => String(s.id)));
    // the hub view (bug 19) has no half cards
    return placeWhCards(baseNodes, hub ? [] : [...(mapConns ?? []), ...publicConns], homeIds, W, H, baseLinks);
  }, [baseNodes, baseLinks, mapSystems, mapConns, publicConns, hub]);
  const { nodes, links } = useMemo(() => {
    // layout editor: no boxes pushed aside by half cards while editing, so every box is where its layout says
    if (!whPlaced.shift.size || layoutEditing) return { nodes: baseNodes, links: baseLinks };
    const byId = new Map<string, RNode>();
    const nodes = baseNodes.map(n => {
      const s = whPlaced.shift.get(n.id);
      const m = s ? { ...n, x: n.x + s.dx, y: n.y + s.dy } : n;
      byId.set(n.id, m);
      return m;
    });
    const links = baseLinks.map(l => ({ ...l, a: byId.get(l.a.id) ?? l.a, b: byId.get(l.b.id) ?? l.b }));
    return { nodes, links };
  }, [baseNodes, baseLinks, whPlaced, layoutEditing]);
  const whCards = useMemo(() => {
    const sysById = new Map((mapSystems ?? []).map(s => [String(s.id), s]));
    const nodeById = new Map(nodes.map(n => [n.id, n]));
    const manyHomes = (mapSystems ?? []).filter(s => isAllianceHome(s.labels, s.status)).length > 1;
    const homeWord = (id: string) => {
      const s = sysById.get(id);
      return (
        homeNameOf(s?.labels) ||
        s?.system_static_info?.solar_system_name ||
        getSystemStaticInfo(id)?.solar_system_name ||
        id
      );
    };
    const out: WhCardDraw[] = [];
    for (const c of whPlaced.cards) {
      const k = nodeById.get(c.kId);
      if (!k) continue;
      const sh = whPlaced.shift.get(c.kId); // the box itself was pushed by another box's cards
      const x = c.x + (sh?.dx ?? 0);
      const y = c.y + (sh?.dy ?? 0);
      const st = sysById.get(c.otherId)?.system_static_info ?? getSystemStaticInfo(c.otherId);
      // a chain that reaches a Home: how many wormhole jumps from the k-space system to that Home (this one counts);
      // any other chain: how many other connections the system behind this wormhole has
      const more = c.toHome
        ? c.homes
            .map((h, i) => {
              const n = c.homeSplashes[i];
              return `\n${n} splash${n > 1 ? 'es' : ''} to reach Home (${homeWord(h)})`;
            })
            .join('')
        : c.stubs
          ? `\n${c.stubs} more connection${c.stubs > 1 ? 's' : ''} behind it`
          : '';
      // bug 234: with more than one Home on the map, say WHICH Home (its Home Name, else the system's name)
      const homeWords = manyHomes ? c.homes.map(homeWord) : [];
      const chain = homeWords.length ? homeWords.map(w => `the ${w} home chain`).join(' and ') : undefined;
      const homeLabel = homeWords.length ? `To Home ${homeWords.join(', ')}` : undefined;
      const help = `\n<g>Opens the wormhole map</g>\n<g>Right-click to set a rally here</g>`;
      // bug 221: the signature at each end of this wormhole, when known - from our map's signatures ("Leads to"),
      // and for a Thera / Turnur hole from EVE Scout too
      const sigIn = (a: string, b: string) => {
        const l: string[] = [];
        const own = whSigCodes[`${a}|${b}`];
        if (own) l.push(own.toUpperCase());
        for (const h of publicHoles) {
          const s = h.hub === a && h.other === b ? h.hub_sig : h.hub === b && h.other === a ? h.other_sig : null;
          if (s && !l.includes(s.toUpperCase())) l.push(s.toUpperCase());
        }
        return l.join(', ');
      };
      // the time left, when known, after both signature lines: EVE Scout's time for a Thera / Turnur hole, else
      // our own connection's latest close (its lifetime counted from when it was last set)
      const left = (() => {
        const ph = publicHoles.find(
          x => (x.hub === c.otherId && x.other === c.kId) || (x.hub === c.kId && x.other === c.otherId),
        );
        const hl = ph ? hoursLeft(ph, Date.now()) : null;
        if (hl != null) return leftWord(hl);
        const conn = (mapConns ?? []).find(
          x => (x.source === c.kId && x.target === c.otherId) || (x.source === c.otherId && x.target === c.kId),
        );
        if (!conn) return '';
        if (conn.time_status === TimeStatus.imminent) return ' <pk>(IMM)</pk>';
        const close = latestCloseMs(conn);
        return close == null ? '' : leftWord(Math.max(0, (close - Date.now()) / 3_600_000), true);
      })();
      const kSigOf = (farName: string) => {
        const near = sigIn(c.kId, c.otherId);
        return near
          ? `<y>${near}</y> to ${sigTo(farName)}${left}${c.toHome ? homeChainLine(farName, chain) : ''}`
          : undefined;
      };
      const sigLines = (farName: string) => {
        // 10 Dec 2026: BOTH ends, each line saying which system its signature is in (his words: "it should say
        // the sig from WH TO turner no? (at the very least mention both"); the time left once, on the last line
        const near = sigIn(c.kId, c.otherId);
        const far = sigIn(c.otherId, c.kId);
        const l = [
          ...(near ? [`In ${k.name}: Sig <y>${near}</y> to ${sigTo(farName)}`] : []),
          ...(far ? [`In ${farName}: Sig <y>${far}</y> to ${sigTo(k.name)}`] : []),
        ];
        return l.length ? `\n${l.join('\n')}${left}` : '';
      };
      if (c.public && c.kId === TURNUR_ID) {
        // beside Turnur's own box: the far system of a public hole (EVE Scout), not on our map
        const hs = publicHoles
          .filter(x => x.hub === c.kId && x.other === c.otherId)
          .sort((a, b) => shipRank(b) - shipRank(a));
        const now = Date.now();
        const ks = inKspace(c.otherId) ? data?.systems[c.otherId] : undefined;
        const far = ks?.[0] ?? st?.solar_system_name ?? c.otherId;
        const holeLines = hs.flatMap((x, i) => [
          ...(hs.length > 1 ? [`Hole ${i + 1}`] : []),
          ...(x.other_sig ? [`Sig <y>${x.other_sig}</y> to ${sigTo(k.name)}`] : []),
          ...holeTipLines(x, far, k.name, now).filter(l => !l.startsWith('Signature in ')),
        ]);
        const body =
          `\nPublic wormhole to ${k.name}` +
          (holeLines.length ? `\n${holeLines.join('\n')}` : '') +
          `\n<g>From EVE Scout, checked every minute</g>` +
          `\n<g>Not on our wormhole map</g>`;
        if (ks) {
          const sec = ks[1];
          const rName = data?.regions[String(ks[2])] ?? '';
          const canGo = !!data?.layouts[String(ks[2])];
          out.push({
            ...c,
            x,
            y,
            k,
            fromHub: true,
            kspace: true,
            kind: secKind(sec),
            top: short(far, 9),
            bottom: secShown(sec).toFixed(1),
            label: 'EVE Scout',
            tip:
              `${far} ${secShown(sec).toFixed(1)}` +
              (rName ? `\n${rName}` : '') +
              body +
              (canGo ? `\n<g>Opens the ${rName} map</g>` : '') +
              `\n<g>Right-click to show route here</g>`,
          });
        } else {
          const cls = st?.class_title ?? '?';
          out.push({
            ...c,
            x,
            y,
            k,
            fromHub: true,
            kspace: false,
            colour: whColour(cls),
            top: cls,
            bottom: short(far, 9),
            label: 'EVE Scout',
            tip:
              `${far}\nClass ${cls}` +
              (st?.effect_name ? `, ${st.effect_name}` : '') +
              body +
              `\n<g>No region map for this system</g>` +
              `\n<g>Right-click to show route here</g>`,
          });
        }
        continue;
      }
      if (c.public) {
        // bug 18: a public Thera / Turnur hole (EVE Scout) — not on our map, view only
        const hs = publicHoles
          .filter(x => x.hub === c.otherId && x.other === c.kId)
          .sort((a, b) => shipRank(b) - shipRank(a));
        const h = hs[0];
        const hub = hubName(c.otherId);
        const now = Date.now();
        // bug 82: type, biggest ship and time left (like the Thera / Turnur view)
        // bug 221: about the system this half card stands for - only the signature inside it; the one in the
        // k-space box is in that box's hover
        const holeLines = (x: PublicHole) =>
          holeTipLines(x, k.name, hub, now).filter(l => !l.startsWith('Signature in '));
        const sigLine = (x: PublicHole) => (x.hub_sig ? [`Sig <y>${x.hub_sig}</y> to ${sigTo(k.name)}`] : []);
        const tip =
          (hs.length > 1
            ? `${hub}\n${hs.length} public wormholes to ${k.name}\n` +
              hs.map((x, i) => [`Hole ${i + 1}`, ...sigLine(x), ...holeLines(x)].join('\n')).join('\n')
            : h
              ? [`${hub}\nPublic wormhole to ${k.name}`, ...sigLine(h), ...holeLines(h)].join('\n')
              : `${hub}\nPublic wormhole to ${k.name}`) +
          `\n<g>From EVE Scout, checked every minute</g>` +
          (sysById.has(c.otherId) ? '' : `\n<g>Not on our wormhole map</g>`) +
          (c.otherId === TURNUR_ID
            ? `\n<g>Goes to Turnur on its region map</g>`
            : sysById.has(c.otherId)
              ? `\n<g>Opens the wormhole map</g>`
              : `\n<g>Opens the ${hub} view</g>`);
        if (inKspace(c.otherId)) {
          const ks = data?.systems[c.otherId];
          const sec = ks ? ks[1] : 0;
          out.push({
            ...c,
            x,
            y,
            k,
            kspace: true,
            kind: secKind(sec),
            top: hub,
            // bug 96 (4 Nov 2026): the size on the card, like the Thera card (no room for the security
            // number as well, so it moves into the hover)
            bottom: shipWord(h),
            label: 'EVE Scout',
            tip: tip.replace('\n', `\n${hub} is ${secShown(sec).toFixed(1)} security\n`),
          });
        } else
          out.push({
            ...c,
            x,
            y,
            k,
            kspace: false,
            colour: whColour('T'),
            top: hub,
            bottom: shipWord(h), // Wanderer's letters (bug 96), from EVE Scout's sizes
            label: 'EVE Scout',
            tip,
          });
        continue;
      }
      if (inKspace(c.otherId)) {
        // k-space → k-space wormhole: the other system's name + security
        const ks = data?.systems[c.otherId];
        const name = ks?.[0] ?? st?.solar_system_name ?? '?';
        const sec = ks ? ks[1] : parseFloat(st?.security ?? '0') || 0;
        const rName = ks ? (data?.regions[String(ks[2])] ?? '') : (st?.region_name ?? '');
        out.push({
          ...c,
          x,
          y,
          k,
          kspace: true,
          kind: secKind(sec),
          top: short(name, 9),
          bottom: secShown(sec).toFixed(1),
          label: homeLabel,
          kSig: kSigOf(name),
          tip:
            `${name} ${secShown(sec).toFixed(1)}` +
            (rName ? `\n${rName}` : '') +
            sigLines(name) +
            (c.toHome ? homeChainLine(name, chain) : '') +
            more +
            (ks && rName && data?.layouts[String(ks[2])]
              ? `\n<g>Opens the ${rName} map</g>\n<g>Right-click for the wormhole map, or to set a rally here</g>`
              : help),
        });
      } else {
        const cls = st?.class_title ?? '?';
        const jName = st?.solar_system_name ?? '?';
        out.push({
          ...c,
          x,
          y,
          k,
          kspace: false,
          colour: whColour(cls),
          top: cls,
          bottom: short(jName, 9),
          label: homeLabel,
          kSig: kSigOf(jName),
          tip:
            `${jName}\nClass ${cls}` +
            (st?.effect_name ? `, ${st.effect_name}` : '') +
            sigLines(jName) +
            (c.toHome ? homeChainLine(jName, chain) : '') +
            more +
            help,
        });
      }
    }
    // the lifetime colour of each card's line: EVE Scout's end time for a public hole, else our own connection's
    // lifetime, read the way the wormhole map reads it
    const nowL = Date.now();
    const lifeOfMs = (ms: number): WhCardDraw['life'] =>
      ms <= -PAST_GONE_MS
        ? 'over'
        : ms <= MAYBE_IMM_MS
          ? 'immq'
          : ms <= 3_600_000
            ? 'h1'
            : ms <= 4 * 3_600_000
              ? 'h4'
              : undefined;
    for (const o of out) {
      const kId = o.k.id;
      const hs = publicHoles.filter(
        x => (x.hub === o.otherId && x.other === kId) || (x.hub === kId && x.other === o.otherId),
      );
      if (o.public) {
        // several holes between the same two systems: the one with the most time left
        const ms = hs.map(h => (h.expires ? h.expires - nowL : h.short ? 1.5 * 3_600_000 : null));
        const known = ms.filter((v): v is number => v != null);
        o.life = known.length && known.length === ms.length ? lifeOfMs(Math.max(...known)) : undefined;
        continue;
      }
      const conn = (mapConns ?? []).find(
        x => (x.source === kId && x.target === o.otherId) || (x.source === o.otherId && x.target === kId),
      );
      if (!conn) continue;
      if (conn.time_status === TimeStatus.imminent) o.life = 'immq';
      else if (conn.time_status === TimeStatus._1h) {
        const close = latestCloseMs(conn);
        o.life = close == null ? 'h1' : (lifeOfMs(Math.min(close - nowL, 3_600_000)) ?? 'h1');
      } else if (conn.time_status === TimeStatus._4h || conn.time_status === TimeStatus._4h30m) o.life = 'h4';
    }
    // a far-column card's line points move with its box when that box was pushed by another box's cards
    for (const o of out) {
      const sh = whPlaced.shift.get(o.k.id);
      if (o.via && sh) o.via = o.via.map(p => ({ x: p.x + sh.dx, y: p.y + sh.dy }));
    }
    return out;
  }, [whPlaced, nodes, mapSystems, mapConns, data, publicHoles, whSigCodes, turnurStaticKey]);
  // "Highlight systems with known wormholes" (18 Oct 2026): the crosshair on every k-space box in
  // this region that has a half card
  const highlightEntries = () => {
    // 24 Nov 2026: the EVE Scout holes (Thera, Turnur) count too, while they are shown
    const ids = [...new Set(whCards.map(c => c.k.id))];
    if (!ids.length) {
      flashMe('No systems with known wormholes in this region');
      return;
    }
    // 24 Nov 2026: zoomed in or moved away ("Centre on me"): out to the whole region first, so every crosshair is seen;
    // the remembered choice is not changed
    if (offRegion && wholeView) glideTo(wholeView);
    setPing({ ids, seq: Date.now() });
  };
  // bug 26 (31 Oct 2026): while zooming in for "Go to wormhole map", the half card grows sideways to the
  // full wormhole-card shape (W wide), centred on itself; f = 0 (half) .. 1 (full)
  // bug 41: look = the real wormhole-map card's look, faded in over the half card as it grows
  const [grow, setGrow] = useState<{ key: string; look?: RealCardLook | null } | null>(null); // how far (f): allianceGrowStep.tsx
  // auto (bug 49): started by Follow me, not by a click, so an old drag doesn't count
  // a public Thera hole's card while Thera itself is on our wormhole map: a click goes to Thera there, like a
  // card from our own map (the Thera view stays a right-click row). Turnur's goes to Turnur's region map
  const hubOnWhMap = (c: WhCardDraw) =>
    c.public && !c.fromHub && c.otherId !== TURNUR_ID && (mapSystems ?? []).some(s => String(s.id) === c.otherId);
  const goToWhMap = (c: WhCardDraw, auto = false) => {
    if (!auto && moved.current) return; // the end of a drag, not a click
    if (jumpEnd.current) return; // a gate jump is already running
    // straight back: the wormhole map is already at its saved spot, so only the crosshair (it doesn't move the map)
    const plain = () => {
      setGrow(null);
      requestWhPing(c.otherId, !!getSavedWhView());
      closeRegionMap();
    };
    stopGlide();
    const el = wrapRef.current;
    const a = viewRef.current;
    if (!el || !a || !smoothRef.current || !getSavedWhView()) {
      plain();
      return;
    }
    // bug 15: glide the half card to the middle, zoom in on it, then the wormhole map takes over (zoomed in on
    // that wormhole system, then zooms out and glides back to exactly where it was)
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const j = jumpSet(); // bug 34: at the chosen animation speed
    const peak = Math.max(j.peak, a.k);
    const b: View = { k: peak, x: cw / 2 - c.x * peak, y: ch / 2 - c.y * peak + 40 };
    const total = jumpTotal(j);
    const t0 = performance.now();
    const look = readRealCardLook(c.otherId, W); // bug 41: read once, at the start
    jumpEnd.current = plain; // stopped half way: straight back
    let lastF = -1;
    const step = (now: number) => {
      const s = Math.min(total, now - t0);
      moveView(jumpFrame(a, b, cw, ch, j, s, 40));
      const f = easeAD((s - j.lead) / Math.max(1, j.time), j.zoomAcc, j.zoomDec);
      if (f !== lastF) setGrown(f);
      if (lastF < 0) setGrow({ key: c.key, look });
      lastF = f;
      if (s < total) {
        glide.current = requestAnimationFrame(step);
        return;
      }
      glide.current = 0;
      jumpEnd.current = null;
      // the card is now full size, so the wormhole map matches a full box (bug 26)
      // bug 50: tell the wormhole map exactly where on the screen the card is now
      const wr = el.getBoundingClientRect();
      const at = { x: wr.left + cw / 2, y: wr.top + ch / 2 + 40 };
      if (!requestWhReturn(c.otherId, W * peak, H * peak, at, auto)) {
        requestWhPing(c.otherId, true);
        closeRegionMap();
        setGrow(null);
        return;
      }
      // bug 45 (1 Nov 2026): the wormhole map has just been zoomed in on the card UNDER us; sometimes the
      // browser painted our removal a frame before that zoom (one frame of the unmoved wormhole map). So stay on
      // top for two more frames until the zoomed-in wormhole map is painted, then go.
      const finish = () => {
        closeRegionMap();
        setGrow(null);
      };
      jumpEnd.current = finish; // grabbed in these two frames: go at once
      glide.current = requestAnimationFrame(() => {
        glide.current = requestAnimationFrame(() => {
          glide.current = 0;
          jumpEnd.current = null;
          finish();
        });
      });
    };
    glide.current = requestAnimationFrame(step);
  };

  const systemIds = useMemo(() => nodes.map(n => n.id), [nodes]);

  // bugs 51 + 52 (2 Nov 2026): a gate line (or a half card's line) that would pass behind another box
  // or lie on top of another line bends smoothly round it; lines already clear stay straight
  const boxOf = (n: { id: string; x: number; y: number; hub?: HubInfo }): BendBox => ({
    id: n.id,
    x: n.x,
    y: n.y,
    hw: nodeW(n) / 2,
    hh: nodeH(n) / 2,
  });
  // bugs 74–76 (2 Nov 2026): the hub view's lines (middle box → each far end) bend round the boxes and keep
  // off each other, with a foot at both ends, like the gate lines
  const hubLinks = useMemo(() => {
    const c = hub ? nodes.find(n => n.hub?.centre) : undefined;
    return c ? nodes.filter(n => n.hub && !n.hub.centre).map(n => ({ a: c, b: n })) : [];
  }, [hub, nodes]);
  const cardBoxOf = (c: WhCardDraw): BendBox => ({
    id: `card:${c.key}`,
    x: c.x,
    y: c.y,
    hw: CARD_W / 2,
    hh: CARD_H / 2,
  });
  // worked out again only when a box, card or line really moves (the map's own updates every few seconds give new
  // objects with the same places)
  // sticky points on gate lines: the lines that have them go through them. The region file's own, or this
  // browser's while its edited layouts are in use (layout editor)
  const linePins = !regionId ? undefined : layoutEditing || isEditsOn() ? pinsToDraw(regionId) : data?.pins?.[regionId];
  const pinsKey = linePins ? JSON.stringify(linePins) : '';
  const bendKey = useMemo(
    () =>
      [
        pinsKey,
        nodes.map(n => `${n.id}:${Math.round(n.x)},${Math.round(n.y)}`).join(' '),
        links.map(l => `${l.a.id}-${l.b.id}`).join(' '),
        whCards.map(c => `${c.key}:${Math.round(c.x)},${Math.round(c.y)}:${c.k.id}`).join(' '),
        hubLinks.map(l => `${l.a.id}-${l.b.id}`).join(' '),
      ].join('|'),
    [nodes, links, whCards, hubLinks, pinsKey],
  );
  // 26 Dec 2026: kept between drawings (keptBends), so a region seen before is not worked out again
  const bends = useMemo(() => {
    const boxes: BendBox[] = [...nodes.map(boxOf), ...whCards.map(cardBoxOf)];
    const lines: BendLine[] = [
      ...links.map(l => ({ key: `${l.a.id}-${l.b.id}`, a: boxOf(l.a), b: boxOf(l.b) })),
      ...whCards.map(c => ({ key: `whl${c.key}`, a: boxOf(c.k), b: cardBoxOf(c) })),
      ...hubLinks.map(l => ({ key: `${l.a.id}-${l.b.id}`, a: boxOf(l.a), b: boxOf(l.b) })),
    ];
    const pins = linePins
      ? orientedPins(
          links.map(l => [l.a.id, l.b.id] as [string, string]),
          linePins,
          SCALE,
        )
      : undefined;
    // a far-column half card's line goes through its own two points, like a line with sticky points
    const viaCards = whCards.filter(c => c.via);
    const allPins = viaCards.length ? new Map(pins ?? []) : pins;
    for (const c of viaCards) allPins!.set(`whl${c.key}`, c.via!);
    const viaKey = viaCards.map(c => c.via!.map(p => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ')).join(';');
    return keptBends(`${regionId ?? ''}|${hub ?? ''}|${viaKey}|${bendKey}`, () => bendLines(lines, boxes, allPins));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bendKey]);
  // a gate's path either way round (pts from a's middle to b's middle)
  const bendOf = (a: string, b: string): BendPath | undefined => {
    const r = bends.get(`${a}-${b}`);
    if (r) return r;
    const q = bends.get(`${b}-${a}`);
    return q && { pts: [...q.pts].reverse(), bent: q.bent, fa: q.fb, fb: q.fa };
  };

  // A (18 Oct 2026): a dot where each gate line really meets a box's edge, so a line that only
  // passes BEHIND a box (no dot) is easy to tell from a real connection
  const dots = useMemo(() => {
    // nx, ny = which way the box side faces, so only the OUTSIDE half is drawn — a "foot" like on the wormhole
    // map, never over the system name (31 Oct 2026)
    const out: { key: string; id: string; x: number; y: number; nx: number; ny: number }[] = [];
    const edge = (from: RNode, to: RNode) => {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const tx = dx ? W / 2 / Math.abs(dx) : Infinity;
      const ty = dy ? H / 2 / Math.abs(dy) : Infinity;
      const t = Math.min(tx, ty);
      if (!(t < 1)) return; // boxes touching / on top of each other: no dot
      const side = tx <= ty ? { nx: Math.sign(dx), ny: 0 } : { nx: 0, ny: Math.sign(dy) };
      out.push({ key: `${from.id}>${to.id}`, id: from.id, x: from.x + dx * t, y: from.y + dy * t, ...side });
    };
    for (const l of links) {
      // bug 51: where the (maybe bent) line really leaves each box
      const r = bends.get(`${l.a.id}-${l.b.id}`);
      if (!r) {
        edge(l.a, l.b);
        edge(l.b, l.a);
        continue;
      }
      if (r.fa) out.push({ key: `${l.a.id}>${l.b.id}`, id: l.a.id, ...r.fa });
      if (r.fb) out.push({ key: `${l.b.id}>${l.a.id}`, id: l.b.id, ...r.fb });
    }
    // bug 75: the hub view's lines get feet too
    for (const l of hubLinks) {
      const r = bends.get(`${l.a.id}-${l.b.id}`);
      if (r?.fa) out.push({ key: `${l.a.id}>${l.b.id}`, id: l.a.id, ...r.fa });
      if (r?.fb) out.push({ key: `${l.b.id}>${l.a.id}`, id: l.b.id, ...r.fb });
    }
    return out;
  }, [links, bends, hubLinks]);
  const dotBy = useMemo(() => new Map(dots.map(d => [d.key, d])), [dots]);

  // neighbouring regions: one soft background zone each (the group's opacity keeps overlaps within one zone even;
  // an opaque base under each zone stops two zones mixing — bug 21)
  const zones = useMemo(() => {
    const byRegion = new Map<number, RNode[]>();
    for (const n of nodes) if (n.outside) byRegion.set(n.region, [...(byRegion.get(n.region) ?? []), n]);
    // bug 21 (31 Oct 2026): each side of a zone stops HALFWAY to the nearest box of any other region
    const P = ZONE_PAD;
    const padsOf = (n: RNode) => {
      const p = { l: P, r: P, t: P, b: P };
      for (const o of nodes) {
        if (o.region === n.region) continue;
        const gx = Math.abs(o.x - n.x) - W; // gap between the two boxes, across and down
        const gy = Math.abs(o.y - n.y) - H;
        if (gx >= 2 * P || gy >= 2 * P) continue; // padded areas don't meet
        if (gx >= gy) {
          const half = Math.max(gx / 2, 2);
          if (o.x > n.x) p.r = Math.min(p.r, half);
          else p.l = Math.min(p.l, half);
        } else {
          const half = Math.max(gy / 2, 2);
          if (o.y > n.y) p.b = Math.min(p.b, half);
          else p.t = Math.min(p.t, half);
        }
      }
      return p;
    };
    return [...byRegion.entries()].map(([region, list], i) => ({
      region,
      nodes: list.map(n => ({ n, d: zonePath(n, padsOf(n)) })),
      colour: ZONE_COLOURS[i % ZONE_COLOURS.length],
    }));
  }, [nodes]);

  // our tracked pilots, live: names per system
  const pilots = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const c of characters ?? []) {
      const sys = c.online ? c.location?.solar_system_id : null;
      if (sys == null) continue;
      (m[String(sys)] ||= []).push(commsAll ? withComms(c.name, c.eve_id) : c.name); // bug 71
    }
    return m;
  }, [characters, commsAll]);
  // the most friends in one system of the map shown: that system's mark is the biggest
  friendsMost = nodes.reduce((m, n) => Math.max(m, pilots[n.id]?.length ?? 0), 1);
  // the same friends for the mark's rollover: ship first, then the character, then the comms name
  const cyno = useCyno(characters);
  const friendRows = useMemo(() => {
    const m: Record<string, FriendRow[]> = {};
    for (const c of characters ?? []) {
      const sys = c.online ? c.location?.solar_system_id : null;
      if (sys == null) continue;
      (m[String(sys)] ||= []).push({
        ship: c.ship?.ship_type_info?.name || 'Ship not known',
        typeId: c.ship?.ship_type_id ?? null,
        shipName: getShipName(c.ship?.ship_name ?? '').slice(0, 12),
        name: c.name,
        comms: commsOf(c.eve_id),
        own: (userCharacters ?? []).includes(c.eve_id),
        eveId: c.eve_id,
        cyno: cyno.get(c.eve_id)?.how ?? '',
        cynoBy: cyno.get(c.eve_id)?.by ?? '',
      });
    }
    for (const k of Object.keys(m)) m[k].sort((x, y) => x.ship.localeCompare(y.ship) || x.name.localeCompare(y.name));
    return m;
  }, [characters, commsAll, userCharacters, cyno]);

  // the route list (16 Nov 2026): the planned route, its parts, the warning box and the sending to EVE live in
  // AllianceRouteList.tsx, so the wormhole map can show the same list. flashMe, the menu and the followed
  // character are defined further down, so they are handed over as functions
  const assetRouteRows = useAllianceRouteRows(true);
  // 7 Dec 2026: "Avoid system": the menu row and the mark on an avoided system
  const { set: avoidSet, row: avoidRow, clearRow } = useAllianceAvoid();
  const stopRow = useAllianceStops().row;
  // 9 Dec 2026: jump range: the menu rows, the mark on every system in range and the small window
  const jumpRange = useAllianceJumpRange(data);
  // 13 Dec 2026: cyno fitted ("c"): the fits are asked for the friends on the map shown and in jump range
  const cynoSystems = useMemo(() => {
    const s = new Set<string>(nodes.map(n => n.id));
    jumpRange.inRange.forEach((_ly, id) => s.add(id));
    if (jumpRange.originId) s.add(jumpRange.originId);
    return s;
  }, [nodes, jumpRange.inRange, jumpRange.originId]);
  useAllianceCynoHost(outCommand, characters, cynoSystems);
  useTargetMix(); // the target score's mixer: the scores follow the marker
  const wpNo = useWaypointNumbers();
  const wpEnd = useRouteEndId();
  const {
    stripW,
    routeDest,
    shortest,
    stripPath,
    confirmOpen,
    setConfirmWhich,
    planRoute,
    setRouteNow,
    renderStrip,
    renderConfirm,
  } = useAllianceRouteList({
    data,
    flashMe: (text, ms, good) => flashMe(text, ms, good),
    showMenu: (e, items) => {
      setMenuItems(items);
      showMenu(e);
    },
    followedId: () => (follow && followId ? followId : null),
    showSystem: id => showSystem(id),
    showWhSystem: id => {
      // a wormhole system with a half system on this region map: the usual zoom into it, then the wormhole map
      // (like clicking the half system); any other: straight to the wormhole map with the crosshair
      const card = smoothRef.current ? whCards.find(c => c.otherId === id && !c.public) : undefined;
      if (card && !jumpEnd.current) {
        goToWhMap(card, true);
        return;
      }
      stopGlide();
      requestWhPing(id);
      closeRegionMap();
    },
  });
  // "User routes quick links" (19 Oct 2026): Jita + Amarr always, then the systems in the pilot's own
  // Wanderer User Routes window; a click plans a route there, like "Plan route here"
  const quickLinks = useMemo(() => {
    if (!data) return [];
    const ids = [...new Set(['30000142', '30002187', ...(userHubs ?? []).map(String)])];
    return ids.filter(id => data.systems[id]);
  }, [data, userHubs]);
  // left-click a quick link (19 Oct 2026): the planned route's pilot, else the pilot picked last time,
  // else the only pilot online; with 2+ online and none of those, the pilot list pops up
  // the same choice is shown in the quick links' hover text (19 Oct 2026)
  // 25 Nov 2026: with "Follow character" ticked, the character picked beside it comes first
  const quickFollow = useFollowState();
  const quickPick = () => {
    const own = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    const last = readLS(LAST_PILOT_KEY);
    const pick =
      (quickFollow.on && quickFollow.who ? own.find(c => c.eve_id === quickFollow.who) : undefined) ??
      (routeDest?.charEveId ? own.find(c => c.eve_id === routeDest.charEveId) : undefined) ??
      (last ? own.find(c => c.eve_id === last) : undefined) ??
      (own.length === 1 ? own[0] : undefined);
    return { own, pick };
  };
  const planQuick = (e: ReactMouseEvent, id: string, name: string) => {
    const { own, pick } = quickPick();
    if (!own.length) {
      flashMe('None of your characters are online');
      return;
    }
    if (!pick) {
      openMenu(e, { id, name }, true);
      return;
    }
    writeLS(LAST_PILOT_KEY, pick.eve_id);
    setRouteDest(id, pick.eve_id);
  };
  const quickNow = quickPick();

  const sysName = (id: string) => data?.systems[id]?.[0] ?? getSystemStaticInfo(id)?.solar_system_name ?? id;
  // what of the route is on screen: line pieces, which boxes get an outline, where it leaves
  // since 19 Oct 2026 the lines show the ROUTE STRIP's route (picked A): one line, red when "Show shortest"
  // is ticked, blue when not; only gate jumps between systems on screen (wormhole jumps aren't drawn)
  const routeDraw = useMemo(() => {
    if (!routeDest || !stripPath || !data) return null;
    const byId = new Map(nodes.map(n => [n.id, n]));
    const kind: 'red' | 'blue' = shortest ? 'red' : 'blue';
    type Pt = { x: number; y: number };
    // mx / my: where the arrow goes (the middle of the line, or of the gap between a half card and its box)
    // pts / angle: the bent path when the gate line is bent (bug 51)
    const lines: {
      key: string;
      a: Pt;
      b: Pt;
      mx: number;
      my: number;
      kind: 'red' | 'blue';
      pts?: Pt[];
      angle?: number;
      vis: Pt[]; // the part outside the two boxes, in the direction of travel (for the ">" marks)
    }[] = [];
    const cards = new Set<string>();
    // bug 98 (4 Nov 2026): in the Thera / Turnur view a route step between the middle box and a ring box
    // (a public hole) is drawn on that hole's own line: ring box id -> 'out' (from the middle) / 'in' (to it)
    const hubRoute = new Map<string, 'out' | 'in'>();
    const edge = (c: Pt, p: Pt, hw: number, hh: number): Pt => {
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity, 1);
      return { x: c.x + dx * t, y: c.y + dy * t };
    };
    for (let i = 0; i + 1 < stripPath.length; i++) {
      const ia = stripPath[i];
      const ib = stripPath[i + 1];
      const a = byId.get(ia);
      const b = byId.get(ib);
      if (a?.hub && b?.hub && !!a.hub.centre !== !!b.hub.centre) {
        if (a.hub.centre) hubRoute.set(b.id, 'out');
        else hubRoute.set(a.id, 'in');
        continue;
      }
      if (a && b && isGate(data, a.id, b.id)) {
        const r = bendOf(a.id, b.id);
        if (r?.bent) {
          const vis = visible(r.pts, boxOf(a), boxOf(b));
          const m = pathMiddle(vis);
          lines.push({ key: `${i}|${a.id}|${b.id}`, a, b, mx: m.x, my: m.y, kind, pts: r.pts, angle: m.angle, vis });
        } else
          lines.push({
            key: `${i}|${a.id}|${b.id}`,
            a,
            b,
            mx: (a.x + b.x) / 2,
            my: (a.y + b.y) / 2,
            kind,
            vis: [edge(a, b, nodeW(a) / 2, H / 2), edge(b, a, nodeW(b) / 2, H / 2)],
          });
        continue;
      }
      // a wormhole jump between a half card's system and the k-space box it sits beside (29 Oct 2026):
      // the line starts at the card (leaving wormhole space) or ends at it (going in)
      const c = whCards.find(x => (x.otherId === ia && x.k.id === ib) || (x.otherId === ib && x.k.id === ia));
      if (!c) continue;
      cards.add(c.key);
      const from: Pt = c.otherId === ia ? c : c.k;
      const to: Pt = c.otherId === ia ? c.k : c;
      const fe = edge(from, to, from === c ? CARD_W / 2 : W / 2, from === c ? CARD_H / 2 : H / 2);
      const te = edge(to, from, to === c ? CARD_W / 2 : W / 2, to === c ? CARD_H / 2 : H / 2);
      const cr = bends.get(`whl${c.key}`); // pts run from the box to the card
      if (cr?.bent) {
        const pts = c.otherId === ia ? [...cr.pts].reverse() : cr.pts;
        const m = pathMiddle(visible(cr.pts, boxOf(c.k), cardBoxOf(c)));
        const back = c.otherId === ia ? 180 : 0;
        const vis = visible(pts, boxOf(c.k), cardBoxOf(c));
        lines.push({
          key: `${i}|card${c.key}`,
          a: from,
          b: to,
          mx: m.x,
          my: m.y,
          kind,
          pts,
          angle: m.angle + back,
          vis,
        });
        continue;
      }
      lines.push({
        key: `${i}|card${c.key}`,
        a: { x: from.x, y: from.y },
        b: { x: to.x, y: to.y },
        mx: (fe.x + te.x) / 2,
        my: (fe.y + te.y) / 2,
        kind,
        vis: [fe, te],
      });
    }
    const on = new Set(stripPath.filter(id => byId.has(id)));
    return { lines, on, cards, kind, hubRoute };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeDest, stripPath, shortest, nodes, data, whCards, bends]);

  // numbers for the systems on screen AND every system on the strip's route (for the route kills)
  const statIds = useMemo(() => {
    const extra = stripPath ?? [];
    if (!extra.length) return systemIds;
    return [...new Set([...systemIds, ...extra])];
  }, [systemIds, stripPath]);
  const stats = useKspaceStats(outCommand, statIds);
  useKillRings(stats?.recent);
  // bug 23: how many systems of THIS region each holder has (for the logo's hover tip)
  const sovHere = useMemo(() => {
    const m: Record<string, number> = {};
    for (const n of nodes) {
      if (n.outside) continue;
      const o = stats?.sov?.[n.id]?.o;
      if (o) m[o] = (m[o] ?? 0) + 1;
    }
    return m;
  }, [nodes, stats]);
  const valueOf = (id: string, which: StatKey) => {
    if (which === 'none' || which === 'sov') return 0; // no amber bands for these
    if (which === 'pilots') return pilots[id]?.length ?? 0;
    if (which === 'skyhooks') return skyhooks.bySys.has(id) ? 1 : 0; // bug 172: has one or not
    if (which === 'assets') return assetsBySys.get(id)?.total ?? 0; // bug 99
    if (!stats) return 0;
    if (which === 'target') return targetScoreOf(stats, id);
    if (which === 'kills') {
      const k = stats.kills[id];
      return k ? k[0] + k[1] : 0;
    }
    return stats[which][id] ?? 0;
  };
  // bug 83: the scale for each ticked choice, worked out from its OWN numbers (Contrast shared, its own cutoff)
  const scaleOf = (k: StatKey) => {
    // the busiest system on screen (region + neighbours) gets the thickest outline
    const maxValue = nodes.reduce((m, n) => Math.max(m, valueOf(n.id, k)), 0);
    // bug 220: the cut-off runs on a log scale from 1 (far left) to the busiest number on screen (far right)
    const logMax = Math.log(1 + maxValue);
    const cutoff =
      maxValue >= 1
        ? Math.max(1, Math.round(Math.exp(Math.LN2 + (cutPos / 100) * Math.max(0, logMax - Math.LN2)) - 1))
        : 0;
    // bug 99: "155m", "1.2b"; bug 172: Skyhooks has no numbers
    const num = (x: number) => (NO_CUT_KEYS.includes(k) ? '' : k === 'assets' ? iskShort(x) : String(x));
    const scaleHigh = num(maxValue);
    // bug 28: band size 0..1. No cutoff = the old log scale. With a cutoff: below it nothing; from it up to the
    // busiest on screen a log scale again (bent by Contrast), starting at a thin 10% band so it still shows
    const bandT = (v: number) => {
      if (NO_CUT_KEYS.includes(k)) return v > 0 ? 1 : 0; // bug 172: always the widest band
      if (!(cutoff > 0)) return standOut(v, maxValue, contrast);
      if (v <= 0 || v < cutoff) return 0;
      const lo = Math.log(1 + cutoff);
      const hi = Math.log(1 + maxValue);
      const f = hi > lo ? (Math.log(1 + v) - lo) / (hi - lo) : 1;
      return 0.1 + 0.9 * Math.pow(Math.min(1, Math.max(0, f)), contrast);
    };
    return {
      k,
      contrast,
      cutoff,
      cutoffText: num(cutoff),
      cutoffLow: maxValue >= 1 ? num(1) : num(0),
      scaleHigh,
      bandT,
    };
  };
  const scales = shown.map(scaleOf);

  // the whole region on screen (or, if "Centre on system" is ticked or the boxes would be too small,
  // the clicked system in the middle)
  // wholeRegion: always fit the whole region, however small the boxes get (first open, "Show region")
  const fitView = (useCentre: boolean, wholeRegion = false): View | null => {
    const el = wrapRef.current;
    const bx = rawBox; // the latest size (the hub view's rings can grow while it is open)
    if (!el || !bx) return null;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    // bug 108 (8 Nov 2026): the whole region as big as possible, with no system box under the left icon bar,
    // the route strip, the button row, the region name + search box or the Additional Info box (their real
    // outlines, marked data-al-fit-avoid). Not counted: the two tick boxes under Additional Info, the Rallies
    // list, the quick links box. Nothing above the top of the button row.
    const r = el.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const row1 = centreRef.current?.firstElementChild?.getBoundingClientRect();
    const area: FitRect = {
      l: Math.min(cw / 2, Math.max(8, 3.5 * rem + 8 - r.left)),
      t: Math.min(ch / 2, Math.max(8, (row1 && row1.height > 0 ? row1.top : r.top + 56) - r.top)),
      r: cw - 8,
      b: ch - 8,
    };
    // 9 Dec 2026: a window that sits at the right edge ("Don't cover systems" of the jump range window): the region
    // goes in the room left of it (as a control to keep clear of, no place was left for the region at all)
    const dock = el.querySelector('[data-al-fit-dock]')?.getBoundingClientRect();
    if (dock && dock.width > 0) area.r = Math.max(area.l + 200, Math.min(area.r, dock.left - r.left - 10));
    const avoid: FitRect[] = [...el.querySelectorAll('[data-al-fit-avoid]')]
      .map(e => e.getBoundingClientRect())
      .filter(b => b.width > 0 && b.height > 0)
      .map(b => ({ l: b.left - r.left - 6, r: b.right - r.left + 6, t: b.top - r.top - 6, b: b.bottom - r.top + 6 }));
    // 10 Dec 2026: the largest zoom of "Show whole region" (Appearance, Region map block)
    const fitMax = Math.max(MIN_K, (followAp.regionFitMax ?? 100) / 100);
    // 10 Dec 2026, his words: place the region's centre "centrally from bottom edge of addition info bar to bottom
    // edge of screen" (it sat nearer the controls than the bottom)
    const info = el.querySelector('[data-al-fit-info]')?.getBoundingClientRect();
    const midY = info && info.height > 0 ? (info.bottom - r.top + ch) / 2 : undefined;
    const key = [
      cw,
      ch,
      bx.x0,
      bx.y0,
      bx.x1,
      bx.y1,
      nodes.length,
      ...whCards.flatMap(c => [c.x, c.y]),
      area.l,
      area.t,
      area.r,
      ...avoid.flatMap(a => [a.l, a.t, a.r, a.b]),
      fitMax * 100,
      midY ?? -1,
    ]
      .map(Math.round)
      .join('|');
    if (fitCache.current.key !== key)
      fitCache.current = {
        key,
        v: fitAvoiding(
          // 9 Dec 2026: the half systems count too, so none ends up under a window or off the screen
          [...nodes, ...whCards].map(n => ({ x: n.x, y: n.y })),
          W + 30,
          H + 30,
          area,
          avoid,
          MIN_K,
          fitMax,
          midY,
        ),
      };
    const whole = fitCache.current.v;
    let k =
      whole?.k ?? Math.max(MIN_K, Math.min(cw / (bx.x1 - bx.x0 + W + 120), ch / (bx.y1 - bx.y0 + H + 160), fitMax));
    if (whole && (wholeRegion || !(k < 0.4 || useCentre))) return whole;
    let cx = (bx.x0 + bx.x1) / 2;
    let cy = (bx.y0 + bx.y1) / 2;
    if (!wholeRegion && (k < 0.4 || useCentre)) {
      k = Math.max(k, 0.4);
      const f = nodes.find(n => n.id === focusId);
      if (f) {
        cx = f.x;
        cy = f.y;
      }
    }
    return { k, x: cw / 2 - cx * k, y: ch / 2 - cy * k + 40 };
  };

  // a new region: fit it on screen; if that would make the boxes too small (or "Centre on system" is
  // ticked), put the clicked system in the middle instead
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el || !box) return;
    // the very first region shown: the whole region (18 Oct 2026); later ones follow the tick box
    const back = restoreView.current;
    restoreView.current = null;
    // bug 174: "Show full region as often as possible" ticked = always the whole region, however small
    // bug 212: a kept character arriving by a gate jump ends in the middle, at the kept zoom
    const ka = keepArrive.current;
    const kn = ka ? nodes.find(n => n.id === ka.id && !n.outside) : undefined;
    if (kn || jumpIn.current) keepArrive.current = null;
    const to =
      back ??
      (ka && kn
        ? { k: ka.k, x: el.clientWidth / 2 - kn.x * ka.k, y: el.clientHeight / 2 - kn.y * ka.k + 40 }
        : lastBox.current === null || full
          ? fitView(false, true)
          : fitView(centre));
    if (!to) return;
    // bug 14: arriving by a gate jump — start zoomed in on the same box, then zoom out (the zoom in played backwards)
    const jin = jumpIn.current;
    jumpIn.current = null;
    const jn = jin && !back ? nodes.find(n => n.id === jin.id) : undefined;
    if (jin && jn && smoothRef.current) {
      lastBox.current = box;
      stopGlide();
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      // bug 50 (2 Nov 2026): from the wormhole map, start with the box on exactly the screen spot where the
      // card was (our own "middle" sits 40 px lower, so the box used to jump down at the switch)
      const er = jin.at ? el.getBoundingClientRect() : null;
      const b: View =
        jin.at && er
          ? { k: jin.k, x: jin.at.x - er.left - jn.x * jin.k, y: jin.at.y - er.top - jn.y * jin.k }
          : { k: jin.k, x: cw / 2 - jn.x * jin.k, y: ch / 2 - jn.y * jin.k + 40 };
      const j = jumpSet(); // bug 34: at the chosen animation speed
      const total = jumpTotal(j);
      const t0 = performance.now();
      // bug 17: the title stays while the region zooms out, then fades during the final glide (played backwards,
      // the glide is the LAST glideTime ms)
      const title = regionName;
      const look = jin.look ?? null;
      const fadeAt = total - j.glideTime;
      const step = (now: number) => {
        const s = Math.min(total, now - t0);
        moveView(jumpFrame(to, b, cw, ch, j, total - s, 40));
        const o = s <= fadeAt ? 1 : 1 - easeInOut(Math.min(1, (s - fadeAt) / Math.max(1, j.glideTime)));
        jumpFade.current.title = o;
        if (jumpTitleEl.current) jumpTitleEl.current.style.opacity = String(o);
        if (title && s >= total) setJumpTitle(null);
        // bug 47: the card copy fades out while the region map zooms out
        // bug 48 (1 Nov 2026: "keep the WH card around for longer"): fully there for the first half of the
        // zoom out, then a slow fade over the rest of the trip (incl. the final glide)
        if (look) {
          const holdT = 0.5 * j.time;
          const co = s <= holdT ? 1 : 1 - easeInOut(Math.min(1, (s - holdT) / Math.max(1, total - holdT)));
          jumpFade.current.card = Math.max(0, Math.min(1, co));
          if (entryCardEl.current) entryCardEl.current.style.opacity = String(jumpFade.current.card);
          if (s >= total) setEntryCard(null);
        }
        glide.current = s < total ? requestAnimationFrame(step) : 0;
      };
      jumpFade.current = { title: 1, card: 1 };
      // 29 Dec 2026 (trial way): the region is drawn ONCE, at the place where the zoom out ends (mid: the zoom of
      // `to`, the same spot in the middle as b); the zoom out moves that picture, soft at first, sharp at its end
      const mid: View = {
        k: to.k,
        x: cw / 2 - ((cw / 2 - b.x) / b.k) * to.k,
        y: ch / 2 + 40 - ((ch / 2 + 40 - b.y) / b.k) * to.k,
      };
      if (quick.current && b.k > mid.k) {
        window.clearTimeout(settleT.current);
        drawAt.current = mid;
        jumpSoft.current = (b.k / mid.k) * 1.05;
        viewRef.current = b;
        moving.current = true;
        setViewState({ ...mid });
      } else setView(b);
      if (title) setJumpTitle({ name: title, o: 1 });
      if (look) setEntryCard({ id: jin.id, look, o: 1 });
      glide.current = requestAnimationFrame(step);
      return;
    }
    const sameRegion = lastBox.current === box && !back;
    lastBox.current = box;
    stopGlide();
    const from = view;
    if (!sameRegion || !from || !smoothRef.current) {
      setView(to); // a new region, or smooth movement off: straight there
      return;
    }
    // only the tick box changed: glide from where the map is now
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / (GLIDE_MS / readAnimSpeed()));
      const e = easeInOut(t);
      moveView({ k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      glide.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    glide.current = requestAnimationFrame(step);
    // only when the region changes (box) or the tick box is changed, not on every focus change inside it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, centre, full]);

  // glide from wherever the map is now to a new view (slow - fast - slow)
  const glideTo = (to: View) => {
    stopGlide();
    const from = viewRef.current;
    if (!from || !smoothRef.current) {
      setView(to);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / (GLIDE_MS / readAnimSpeed()));
      const e = easeInOut(t);
      moveView({ k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      glide.current = t < 1 ? requestAnimationFrame(step) : 0;
    };
    glide.current = requestAnimationFrame(step);
  };

  // bug 14: the first half of a gate jump (old region): glide + zoom in onto the clicked neighbour box, then swap
  // toHub (bug 19): jump into the "Go to Thera" / "Go to Turnur" view instead (n = the card or box zoomed in on)
  // growKey: a half card zoomed in on widens into a full box while zooming (as "Go to wormhole map" does, bug 26)
  const gateJump = (n: { id: string; x: number; y: number }, toHub: string | null = null, growKey?: string) => {
    setJumpBox(growKey ? null : n.id);
    const go = (k?: number) => {
      jumpSoft.current = 0;
      if (growKey) setGrow(null);
      setJumpBox(null);
      setJumpShrink(0);
      const id = toHub ?? n.id;
      if (k) jumpIn.current = { id, k };
      pendingPing.current = id;
      setHub(toHub);
      setFocusId(id);
    };
    stopGlide();
    const el = wrapRef.current;
    const a = viewRef.current;
    if (!el || !a || !smoothRef.current) {
      go();
      return;
    }
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    const j = jumpSet(); // bug 34: at the chosen animation speed
    const peak = Math.max(j.peak, a.k);
    const b: View = { k: peak, x: cw / 2 - n.x * peak, y: ch / 2 - n.y * peak + 40 };
    const total = jumpTotal(j);
    const t0 = performance.now();
    // 29 Dec 2026 (trial way): the old region is drawn again only ONCE while it zooms in, half way
    if (quick.current) jumpSoft.current = Math.max(1.5, Math.sqrt(peak / a.k) * 1.02);
    jumpEnd.current = () => go(); // stopped half way: just swap, no zoom out
    let lastF = -1;
    const step = (now: number) => {
      const s = Math.min(total, now - t0);
      moveView(jumpFrame(a, b, cw, ch, j, s, 40));
      // only a box of the Thera view shrinks
      if (!growKey && hub) setJumpShrink(Math.min(1, Math.max(0, s / total)));
      if (growKey) {
        const f = easeAD((s - j.lead) / Math.max(1, j.time), j.zoomAcc, j.zoomDec);
        if (f !== lastF) setGrown(f);
        if (lastF < 0) setGrow({ key: growKey });
        lastF = f;
      }
      if (s < total) {
        glide.current = requestAnimationFrame(step);
        return;
      }
      glide.current = 0;
      jumpEnd.current = null;
      go(peak);
    };
    glide.current = requestAnimationFrame(step);
  };

  // bug 19: open the Thera / Turnur view — from a card or Turnur's box (from = what to zoom in on: a gate jump),
  // or straight there (the search box)
  const goToHub = (toHub: string, from?: { x: number; y: number }, growKey?: string) => {
    if (jumpEnd.current) return; // a gate jump is already running
    if (toHub === TURNUR_ID) {
      showSystem(TURNUR_ID); // Turnur's own box on its region map, with every hole beside it
      return;
    }
    endMyArea();
    setPing(null);
    rememberRegion(HUB_PREFIX + toHub);
    if (from) gateJump({ id: toHub, x: from.x, y: from.y }, toHub, growKey);
    else {
      pendingPing.current = null;
      setHub(toHub);
      setFocusId(toHub);
    }
  };
  // "Show whole region" button (19 Oct 2026): shown whenever the whole region is not on screen — after
  // moving or zooming the map, Centre on me, Show my area, the search box, Follow me …
  const wholeView = view && box ? fitView(false, true) : null;
  const offRegion =
    !!view &&
    !!wholeView &&
    (Math.abs(view.k / wholeView.k - 1) > 0.03 || Math.hypot(view.x - wholeView.x, view.y - wholeView.y) > 30);

  // "Show my area" (18 Oct 2026): go to your own pilot's system and zoom in round it
  const [area, setAreaState] = useState(readArea);
  // k: the zoom to use (none = the "Area size" zoom)
  // thenWhole (bug 121): after centring on the system, zoom out to the whole region
  const [meReq, setMeReq] = useState<{
    id: string;
    seq: number;
    glide: boolean;
    k?: number;
    thenWhole?: boolean;
    whole?: boolean; // 9 Dec 2026: the whole region straight away, no glide (the jump range window)
  } | null>(() =>
    // bug 127: opened from the wormhole map's search box = the system first, then the whole region (like bug 121)
    // 24 Nov 2026: the saved choice is "Centre on me" and a SYSTEM was picked: it stays on that system
    takeSearchPick(startId) && readFull() ? { id: startId, seq: 1, glide: false, k: 1, thenWhole: true } : null,
  );
  const meApplied = useRef(0);
  const meActive = useRef(false); // true while showing "my area" (the button then says "Back to whole region")
  const [meOn, setMeOn] = useState(false);
  const endMyArea = () => {
    meActive.current = false;
    setMeOn(false);
    setKeep(null);
    keepArrive.current = null;
  };
  const meIndex = useRef(0); // several of your characters in the region shown: each press goes to the next one
  const [meMsg, setMeMsg] = useState<string | null>(null);
  const meMsgTimer = useRef<ReturnType<typeof setTimeout>>();
  const [meGood, setMeGood] = useState<boolean | 'bad'>(false); // the bigger green message (a character reached its destination)
  // the red warning is kept apart (and shown higher up), so a normal message doesn't replace it
  const [badMsg, setBadMsg] = useState<string | null>(null);
  const badTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(badTimer.current), []);
  const flashMe = (text: string, ms = 1000, good: boolean | 'bad' = false) => {
    if (good === 'bad') {
      setBadMsg(text);
      clearTimeout(badTimer.current);
      badTimer.current = setTimeout(() => setBadMsg(null), ms);
      return;
    }
    setMeMsg(text);
    setMeGood(good);
    clearTimeout(meMsgTimer.current);
    meMsgTimer.current = setTimeout(() => setMeMsg(null), ms); // centre of the screen for 1 s (18 Oct 2026)
  };
  useEffect(() => () => clearTimeout(meMsgTimer.current), []);
  // bug 19: the hub view with no public holes right now (waits a moment: the holes may still be loading)
  const hubCount = hub ? nodes.length - 1 : -1;
  useEffect(() => {
    if (!hub || hubCount !== 0) return;
    const t = setTimeout(() => flashMe(`No public holes from ${hubName(hub)} right now`, 4000), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub, hubCount]);

  // "Centre on me": zoom in round my character and keep it in the middle
  const goToMe = (auto = false) => {
    // bug 212: never a character in ANOTHER region unless it is the character of "Follow character" (the picked
    // one, or the one its drop-down shows)
    const pickId = followWho || (follow ? followId : null);
    const own = (characters ?? []).filter(x => (userCharacters ?? []).includes(x.eve_id));
    // the region (on the region map) a character is in; none = a wormhole, or not known
    const regionOf = (x: (typeof own)[number]) => {
      const at = x.location?.solar_system_id;
      const inf = at != null ? data?.systems[String(at)] : undefined;
      return inf && data?.layouts[String(inf[2])] ? String(inf[2]) : null;
    };
    const pick = pickId ? own.find(x => x.eve_id === pickId) : undefined;
    // "Centre on me" is for flying on the region map: a character in the region SHOWN comes first (the picked
    // one if it is there, else the only one there, else each press the next one of those there); nobody
    // there = the picked character when it is in k-space
    const here = regionId ? own.filter(x => x.online && regionOf(x) === regionId) : [];
    const usable = pick && pick.online && regionOf(pick) ? pick : undefined;
    let c = usable && here.includes(usable) ? usable : undefined;
    if (!c && here.length) {
      c = here[meIndex.current % here.length];
      meIndex.current += 1;
    }
    // nobody in the region shown: the character these buttons last went to, then the picked one
    const last = lastMe.current ? own.find(x => x.eve_id === lastMe.current) : undefined;
    if (!c && last && last.online && regionOf(last)) c = last;
    if (!c) c = usable;
    if (!c) {
      const who = pick?.name ?? 'Your character';
      const at = pick?.location?.solar_system_id;
      flashMe(
        !pickId
          ? 'None of your characters are in this region'
          : !pick || !pick.online
            ? `${who} is not online`
            : at == null
              ? `The system ${who} is in is not known yet`
              : Number(at) >= 31000000
                ? `${who} is in wormhole space`
                : `${who} is not on the region map`,
        4000,
      );
      return false;
    }
    const sys = String(c.location?.solar_system_id);
    const info = data?.systems[sys];
    if (!data || !info) return false;
    if (here.length > 1 && c !== pick) flashMe(`Showing ${c.name}`, 2000);
    else setMeMsg(null);
    lastMe.current = c.eve_id;
    setKeep({ char: c.eve_id });
    meActive.current = true;
    setMeOn(true);
    focusOn(sys);
    // bug 124 (chose A): the orange crosshair for this character, until the character leaves the system
    // gone to by itself on a region map that opened ON this system: its crosshair is already there, no second one
    if (!(auto && sys === startId && !openByRegion.current)) {
      const seq = Date.now();
      setPing({ ids: [sys], seq });
      // 21 Dec 2026: the followed character has its own crosshair, so the orange outline stays where it is (the
      // system you arrived in, or the one you picked)
      if (!(follow && c.eve_id === followId)) stayOn(sys, seq, c.eve_id);
    }
    setMeReq({
      id: sys,
      seq: Date.now(),
      glide: String(info[2]) === regionId,
    });
    return true;
  };
  const autoMe = useRef(false); // true once the saved choice was applied, or a button was clicked
  // the saved choice is "Centre on me" and the region map opens ON a system one of your characters is in (logged
  // in or not, with or without an entry animation): it ends there at the "Centre on me zoom" (one movement, like a kept character
  // arriving by a gate), not on the whole region first
  const arriveInit = useRef(false);
  if (!arriveInit.current && data && characters) {
    arriveInit.current = true;
    if (
      !fullSet &&
      characters.some(x => (userCharacters ?? []).includes(x.eve_id) && String(x.location?.solar_system_id) === startId)
    )
      keepArrive.current = { id: startId, k: areaToK(area) };
    else if (!fullSet && takeSearchPick(startId) && !takeRegionPick(startId)) {
      // a SYSTEM picked in the wormhole map's search box: it stays on that system (no going to a character after)
      keepArrive.current = { id: startId, k: areaToK(area) };
      autoMe.current = true;
    }
  }
  const showMe = (auto: boolean) => {
    autoMe.current = true;
    if (goToMe(auto)) saveFull(false);
  };
  // the saved choice is "Centre on me": when the region map opens with one of your characters in the region shown,
  // go to that character once (after a gate jump animation that is still running)
  const showMyArea = () => showMe(false);
  const showMeRef = useRef(showMe);
  showMeRef.current = showMe;
  const hereN = (characters ?? []).filter(
    x =>
      (userCharacters ?? []).includes(x.eve_id) &&
      x.online &&
      x.location?.solar_system_id != null &&
      !!regionId &&
      String(data?.systems[String(x.location.solar_system_id)]?.[2]) === regionId,
  ).length;
  const viewReady = !!view;
  useEffect(() => {
    if (autoMe.current || fullSet || !hereN || !viewReady) return;
    if (meReq) {
      autoMe.current = true; // opened by a search pick: that system comes first
      return;
    }
    const t = setInterval(() => {
      if (jumpEnd.current || glide.current || jumpIn.current) return; // an animation is still running
      clearInterval(t);
      if (autoMe.current) return;
      showMeRef.current(true);
    }, 300);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullSet, hereN, viewReady]);
  const keepChar = keep ? (characters ?? []).find(x => x.eve_id === keep.char) : undefined;
  const keepSys =
    keepChar?.online && keepChar.location?.solar_system_id != null ? String(keepChar.location.solar_system_id) : null;
  const keepPrev = useRef<string | null>(null);
  useEffect(() => {
    const prev = keepPrev.current;
    const now = keep && keepSys ? `${keep.char}:${keepSys}` : null;
    keepPrev.current = now;
    if (!keep || !keepSys || !prev || prev === now || !prev.startsWith(`${keep.char}:`)) return;
    const info = data?.systems[keepSys];
    if (!data || !info || !data.layouts[String(info[2])]) return; // into wormhole space: the map stays
    // into a neighbour region: the same gate jump as Follow character, ending on the system at the kept zoom
    const out = String(info[2]) !== regionId ? nodes.find(x => x.id === keepSys && x.outside) : undefined;
    if (out && !jumpEnd.current) {
      keepArrive.current = {
        id: keepSys,
        k: areaToK(area),
      };
      pendingChar.current = keep.char;
      gateJump(out);
      return;
    }
    // through a wormhole into another region: the same jump, into the half card that stands for that system
    const card = !hub && String(info[2]) !== regionId ? whCards.find(c => c.otherId === keepSys) : undefined;
    if (card && !jumpEnd.current) {
      keepArrive.current = {
        id: keepSys,
        k: areaToK(area),
      };
      pendingChar.current = keep.char;
      gateJump({ id: keepSys, x: card.x, y: card.y }, null, card.key);
      return;
    }
    focusOn(keepSys);
    // 21 Dec 2026: not for the followed character, see goToMe
    if (!(follow && keep.char === followId)) stayOn(keepSys, Date.now(), keep.char);
    setMeReq({
      id: keepSys,
      seq: Date.now(),
      glide: String(info[2]) === regionId,
    });
    // only when the kept character changes system
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keep, keepSys]);

  // "Follow me" tick box (off unless ticked, remembered per browser): each time your pilot jumps, the
  // map glides so their system is in the middle (same zoom), into another region too. Follows your main
  // pilot, or the first of your pilots online.
  // bug 63: the same Follow me as the wormhole map's (allianceRegionStore)
  const followState = useFollowState();
  const follow = followState.on;
  // bug 13 (30 Oct 2026, chose B): opening the region map does NOT move it to your pilot — it stays on the
  // region you opened, like a neighbour click; Follow me moves it on your pilot's next jump or when you tick the box
  const followFirst = useRef(true); // the first Follow me move since the region map opened
  // "Smooth movement" (19 Oct 2026): off = the map jumps straight to the new view, no glide; default on
  // 24 Nov 2026: set in Map settings, Appearance; read at the moment the map moves
  const smoothRef = smoothNow;
  // bug 58 (2 Nov 2026): a drop-down next to Follow me shows WHICH pilot is followed and lets you pick one.
  // Your online pilots, main pilot first. Nothing picked (or the picked one isn't online since the region map
  // opened) = your main pilot, else the first online. The picked pilot logging off STOPS Follow me (no quiet switch).
  const followWho = followState.who;
  const setFollowWho = setFollowWhoId;
  const myOnline = useMemo(() => {
    const mine = (characters ?? []).filter(c => (userCharacters ?? []).includes(c.eve_id) && c.online);
    return [...mine].sort((a, b) =>
      a.eve_id === mainCharacterEveId ? -1 : b.eve_id === mainCharacterEveId ? 1 : a.name.localeCompare(b.name),
    );
  }, [characters, userCharacters, mainCharacterEveId]);
  // 18 Nov 2026: a picked character that goes offline is waited for: Follow character stays ticked and nobody
  // else is followed meanwhile
  const followSeen = useRef(new Set<string>()); // pilots seen online since the region map opened
  const followLost = !!followWho && !myOnline.some(c => c.eve_id === followWho) && followSeen.current.has(followWho);
  const followPilot = followWho
    ? (myOnline.find(c => c.eve_id === followWho) ?? null)
    : (myOnline.find(c => c.eve_id === mainCharacterEveId) ?? myOnline[0] ?? null);
  const followId = followPilot?.eve_id ?? null;
  const followSys =
    followPilot?.location?.solar_system_id != null ? String(followPilot.location.solar_system_id) : null;
  const followLostName = useRef('');
  useEffect(() => {
    myOnline.forEach(c => followSeen.current.add(c.eve_id));
    const p = myOnline.find(c => c.eve_id === followWho);
    if (p) followLostName.current = p.name;
  }, [myOnline, followWho]);
  useEffect(() => {
    if (!followLost) return;
    followSeen.current.delete(followWho);
    if (follow)
      flashMe(
        `${followLostName.current || 'Your character'} went offline\nFollow character waits for it to come back`,
        4000,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followLost]);
  // bug 49 (1 Nov 2026): the followed pilot jumps from k-space into a wormhole system → back to the wormhole
  // map the same way as clicking that wormhole's half card (picked A, 2 Nov 2026); no half card within
  // WH_WAIT_MS (the new connection isn't on the map yet, or it's in another region) → straight back with a crosshair
  const [whGo, setWhGo] = useState<{ id: string; seq: number } | null>(null);
  const followPrev = useRef<{ who: string; sys: string } | null>(null);
  const followSkip = useRef<string | null>(null); // bug 59: the follow move a portrait click has already done
  // bug 59 (2 Nov 2026): show a system with a crosshair — same region: glide; another region: straight there,
  // no gate jump (bug 62: a portrait click only changes the view, nobody travels)
  // 9 Nov 2026: like a search box pick: "Centre on entry system…" unticked = the system, then out to the whole
  // region; ticked = stay on the system (keeps your zoom)
  const sysReq = (sys: string, glide: boolean) =>
    !fullSet
      ? { id: sys, seq: Date.now(), glide, k: viewRef.current?.k }
      : { id: sys, seq: Date.now(), glide, k: 1, thenWhole: true };
  const showSystem = (sys: string, char?: string) => {
    const info = data?.systems[sys];
    if (!data || !info || !data.layouts[String(info[2])]) {
      flashMe(`${sysName(sys)} has no region map`, 2500);
      return;
    }
    // 24 Nov 2026: the remembered choice is "Centre on me" and a character's portrait was clicked: that character
    // is the one kept in the middle now, at the "Centre on me zoom"; else the system (then the whole region when
    // "Show whole region" is the choice)
    const me = !!char && !fullSet;
    if (me && char) {
      autoMe.current = true;
      lastMe.current = char;
      setKeep({ char });
      meActive.current = true;
      setMeOn(true);
    } else endMyArea();
    const req = (glide: boolean) => (me ? { id: sys, seq: Date.now(), glide } : sysReq(sys, glide));
    if (!hub && String(info[2]) === regionId) {
      focusOn(sys);
      setMeReq(req(true));
      const seq = Date.now();
      setPing({ ids: [sys], seq });
      stayOn(sys, seq, char);
      return;
    }
    stopGlide();
    focusOn(sys);
    pendingChar.current = char ?? null;
    pendingPing.current = sys;
    setMeReq(req(false));
  };
  // 9 Dec 2026: from the jump range window: straight to the whole region of that system, no glide; a crosshair on
  // the system when a system (not a region name) was clicked
  const jumpGo = (sys: string, cross: boolean) => {
    const info = data?.systems[sys];
    if (!data || !info || !data.layouts[String(info[2])]) {
      flashMe(`${sysName(sys)} has no region map`, 2500);
      return;
    }
    endMyArea();
    stopGlide();
    const same = !hub && String(info[2]) === regionId;
    if (!same) focusOn(sys);
    const seq = Date.now();
    setMeReq({ id: sys, seq, glide: false, whole: true });
    if (!cross) return;
    if (same) {
      setPing({ ids: [sys], seq });
      stayOn(sys, seq);
    } else {
      pendingChar.current = null;
      pendingPing.current = sys;
    }
  };
  const jumpRefit = () => {
    const whole = fitView(false, true);
    if (!whole) return;
    stopGlide();
    setView(whole);
  };
  // a pilot portrait clicked while the region map is open: Follow me ticked = follow that pilot from now on;
  // pilot in a wormhole = back to the wormhole map (the half card's zoom when there is one), else his system here
  const pickRef = useRef<PilotPick | null>(null);
  pickRef.current = (eveId, sys) => {
    if (follow) {
      setFollowWho(eveId);
      if (eveId !== followId) followSkip.current = sys;
    }
    if (!inKspace(sys)) {
      const card = smoothRef.current ? whCards.find(c => c.otherId === sys && !c.public) : undefined;
      if (card && !jumpEnd.current) {
        goToWhMap(card, true);
        return;
      }
      stopGlide();
      requestWhPing(sys);
      closeRegionMap();
      return;
    }
    showSystem(sys, eveId);
  };
  useEffect(() => {
    setRegionPilotPick((eveId, sys) => pickRef.current?.(eveId, sys));
    return () => setRegionPilotPick(null);
  }, []);
  useEffect(() => {
    const prev = followPrev.current;
    followPrev.current = followId && followSys ? { who: followId, sys: followSys } : null;
    if (!follow || !prev || !followId || !followSys) return;
    if (prev.who !== followId || prev.sys === followSys) return;
    if (!inKspace(prev.sys) || inKspace(followSys)) return;
    setWhGo({ id: followSys, seq: Date.now() });
  }, [follow, followId, followSys]);
  useEffect(() => {
    if (!whGo) return;
    const card = whCards.find(c => c.otherId === whGo.id && !c.public);
    if (card) {
      setWhGo(null);
      goToWhMap(card, true);
      return;
    }
    const t = setTimeout(
      () => {
        setWhGo(null);
        stopGlide();
        requestWhPing(whGo.id, !!getSavedWhView());
        closeRegionMap();
      },
      Math.max(0, whGo.seq + WH_WAIT_MS - Date.now()),
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whGo, whCards]);
  // bug 124 (9 Nov 2026, chose A): the PURPLE crosshair = ONLY the followed character, only while Follow character
  // is ticked, moving with them; it fades out over 1 s when Follow character is unticked (never jumps elsewhere)
  const purpleId: string | null = follow && followSys && inKspace(followSys) ? followSys : null;
  const [purpleFade, setPurpleFade] = useState<string | null>(null);
  const purplePrev = useRef<string | null>(null);
  useEffect(() => {
    const prev = purplePrev.current;
    purplePrev.current = purpleId;
    if (purpleId) {
      setPurpleFade(null);
      return;
    }
    if (!prev) return;
    setPurpleFade(prev);
    const t = setTimeout(() => setPurpleFade(f => (f === prev ? null : f)), 1000);
    return () => clearTimeout(t);
  }, [purpleId]);
  const followMove = (sys: string) => {
    const info = data?.systems[sys];
    if (!data || !info || !data.layouts[String(info[2])]) return; // in wormhole space: stay where we are
    // bug 60 (2 Nov 2026): into a neighbour region = the same gate jump as clicking that neighbour box
    const n = hub || String(info[2]) !== regionId ? nodes.find(x => x.id === sys && x.outside) : undefined;
    if (n && !jumpEnd.current) {
      endMyArea();
      if (!fullSet) keepArrive.current = { id: sys, k: viewRef.current?.k ?? areaToK(area) };
      followJump.current = true; // bug 124: no orange crosshair stays for a Follow character move
      gateJump(n);
      return;
    }
    // through a wormhole into another region: the same jump, into the half card that stands for that system
    const card = !hub && String(info[2]) !== regionId ? whCards.find(c => c.otherId === sys) : undefined;
    if (card && !jumpEnd.current) {
      endMyArea();
      if (!fullSet) keepArrive.current = { id: sys, k: viewRef.current?.k ?? areaToK(area) };
      followJump.current = true;
      gateJump({ id: sys, x: card.x, y: card.y }, null, card.key);
      return;
    }
    focusOn(sys);
    if (full) {
      // bug 174: the map stays on the whole region and only the crosshair moves; if the map was moved or zoomed
      // by hand it glides back to the whole region. Another region: the "fit the region" effect shows all of it
      if (!hub && String(info[2]) === regionId && offRegion && wholeView) {
        endMyArea();
        glideTo(wholeView);
      }
      return;
    }
    setMeReq({ id: sys, seq: Date.now(), glide: String(info[2]) === regionId, k: viewRef.current?.k });
  };
  useEffect(() => {
    if (!data) return;
    const first = followFirst.current;
    followFirst.current = false; // only the run straight after opening counts (also when Follow me is off then)
    if (!follow || !followSys) return;
    const info = data.systems[followSys];
    if (!info || !data.layouts[String(info[2])]) return; // in wormhole space: stay where we are
    const openRegion = data.systems[startId] ? String(data.systems[startId][2]) : null;
    if (first && String(info[2]) !== openRegion) return; // just opened on another region: stay there (bug 13)
    if (followSkip.current === followSys) {
      followSkip.current = null; // a portrait click already moved the map there (bug 59)
      return;
    }
    if (keepRef.current?.char === followId) return; // kept in the middle by "Centre on me" (bug 212)
    followMove(followSys);
    // only when the pilot moves or Follow me is ticked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, followSys, data]);
  // right-click a system: "Plan route here" draws the red + blue routes but sets NOTHING in EVE — you then pick
  // Shortest or Safest at the top, which has the low-sec / null-sec check (picked B, 18 Oct 2026); + zKillboard
  const menuRef = useRef<ContextMenu>(null);
  // 5 Dec 2026: a menu opened near the bottom of the screen ran off it (PrimeReact measures it before all its rows
  // are drawn) — after opening, it is moved up so its bottom stays on the screen
  const lastMenuAt = useRef({ pageX: 0, pageY: 0 });
  const reopenAssets = useRef<{ at: { pageX: number; pageY: number }; n: { id: string; name: string } } | null>(null);
  const showMenu = (e: ReactMouseEvent) => {
    lastMenuAt.current = { pageX: e.pageX, pageY: e.pageY };
    menuRef.current?.show(e);
    for (const t of [0, 60, 300]) {
      setTimeout(() => {
        const el = menuRef.current?.getElement?.();
        if (!el) return;
        const r = el.getBoundingClientRect();
        const over = r.bottom - (window.innerHeight - 4);
        if (over > 0) el.style.top = `${Math.max(4, r.top - over) + window.scrollY}px`;
      }, t);
    }
  };
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  // fromList: right-click on a quick link (19 Oct 2026) — never the end of a map drag
  // top: extra items above everything else (half wormhole cards: "Go to wormhole map", 29 Oct 2026)
  // onlyTop: show ONLY the top items (half wormhole cards: no k-space part any more, 29 Oct 2026 bug list)
  // bug 97 (4 Nov 2026): the system name at the top of a right-click menu gets Wanderer's own copy icon
  // (PrimeIcons.COPY + "Copy system name", like the wormhole map's system menu) at its right end; click = copy
  const nameItem = (name: string, copy = name): MenuItem => ({
    className: classes.MenuName,
    template: () => (
      <div className="flex items-center justify-between gap-4 w-full">
        <span className={classes.MenuNameText}>{name}</span>
        <WdImgButton
          textSize={WdImageSize.off}
          className={PrimeIcons.COPY}
          tooltip={{ position: TooltipPosition.top, content: 'Copy system name' }}
          onClick={async ev => {
            ev.stopPropagation();
            menuRef.current?.hide(ev);
            try {
              await navigator.clipboard.writeText(copy);
              flashMe(`Copied: ${copy}`, 1500);
            } catch (err) {
              console.error(err);
              flashMe('Could not copy the system name', 2000);
            }
          }}
        />
      </div>
    ),
  });
  // bug 99 (5 Nov 2026): right-click → "Assets ▸" each place with its value; click = set destination in EVE
  // (a station or structure itself, so EVE takes you to its undock; in space: the system), per online character
  // bug 163 (16 Nov 2026): + "Assets search" on EVERY system (no tick needed), with "in <this system>" ready in
  // the search window's second box
  const assetsMenu = (sysId: string, sysName: string): MenuItem[] => {
    const searchItem: MenuItem = {
      label: 'Assets search',
      icon: PrimeIcons.SEARCH,
      command: () => openAssetsSearch('', { id: sysId, name: sysName }),
    };
    if (!assetsRead)
      return [
        searchItem,
        {
          label: 'Assets in this system', // 5 Dec 2026 (was "Show assets info")
          icon: PrimeIcons.BOX,
          command: () => {
            regionAssetsAsked = true;
            setAssetsAsked(true);
            reopenAssets.current = { at: lastMenuAt.current, n: { id: sysId, name: sysName } };
            flashMe('Reading your assets from EVE…', 4000);
          },
        },
      ];
    const s = assetsMenuBySys.get(sysId);
    if (!s) return [searchItem];
    // 7 Dec 2026: a place opens "Show route here" / "Set route now"; the route ends at that station or structure
    const rows: MenuItem[] = s.places.map(p => ({
      label: `${p.name}: ${iskShort(p.total)}`,
      items: assetRouteRows(
        sysId,
        (p.kind === 'station' || p.kind === 'structure') && p.name
          ? { sys: sysId, id: String(p.id), name: p.name }
          : null,
      ),
    }));
    return [
      searchItem,
      {
        label: `Assets in this system ${iskShort(s.total)}`,
        icon: PrimeIcons.BOX,
        // 5 Dec 2026: the same rows as the wormhole map ("Value by character (summary)" with the places,
        // "Full Assets")
        items: assetsInfoItems(
          sysId,
          s,
          assetsChars,
          assetsWho ? [] : (assets.reply?.characters ?? []).filter(c => !c.permission),
          [{ label: 'Places here', disabled: true }, ...rows],
        ),
      },
    ];
  };
  // bug 126 (9 Nov 2026): the menu is drawn outside the map's theme box, so the gold comes from the theme setting
  const {
    storedSettings: { interfaceSettings: menuIfs },
    data: { userPermissions: menuPerms },
  } = useMapRootState();
  // 21 Dec 2026: a half system's own row to take a connection off the map without leaving the region map (a false
  // connection after a filament or a jump to a cyno). When the system behind it has nothing else on the map, is
  // not locked and is not a Home, that system goes too; otherwise only the connection, so a chain is never lost
  // (the same for the system the half system stands beside)
  const removeRow = (c: { key: string; otherId: string }): MenuItem[] => {
    if (!menuPerms?.delete_connection) return [];
    const kId = c.key.split('>')[0]; // the k-space system the half system stands beside
    const conn = (mapConns ?? []).find(
      x => (x.source === kId && x.target === c.otherId) || (x.source === c.otherId && x.target === kId),
    );
    if (!conn) return [];
    // an end of the connection goes too when nothing else on the map is connected to it (never a locked system or a
    // Home): a system left loose on the wormhole map is of no use to anyone
    const loose = (id: string) => {
      const sys = (mapSystems ?? []).find(s => String(s.id) === id);
      return (
        !!sys &&
        !!menuPerms?.delete_system &&
        !sys.locked &&
        !`${sys.labels ?? ''}`.includes('al-home') &&
        !(mapConns ?? []).some(x => x !== conn && (x.source === id || x.target === id))
      );
    };
    const gone = [c.otherId, kId].filter(loose);
    return [
      { separator: true },
      {
        // one text for every case (21 Dec 2026): on the region map a person has no reason yet to think about systems
        label: 'Delete wormhole connection',
        icon: PrimeIcons.TRASH,
        className: menuIfs.theme === AvailableThemes.allianceDark ? classes.MenuRemoveDark : classes.MenuRemoveLight,
        // a system that is taken off the map takes its connections with it
        command: () =>
          void Promise.resolve(
            gone.length
              ? outCommand({ type: OutCommand.deleteSystems, data: gone })
              : outCommand({
                  type: OutCommand.manualDeleteConnection,
                  data: { source: conn.source, target: conn.target },
                }),
          ).catch(e => console.error('remove from the region map failed', e)),
      },
    ];
  };
  const followingClass =
    menuIfs.theme === AvailableThemes.allianceDark ? classes.MenuFollowingDark : classes.MenuFollowingLight;
  // bug 128 (9 Nov 2026): "Plan route here" blue, "Set route now" green (and their character rows), so the right
  // one is easy to pick in a rush
  const menuPlanClass = menuIfs.theme === AvailableThemes.allianceDark ? classes.MenuPlanDark : classes.MenuPlanLight;
  const menuSendClass = menuIfs.theme === AvailableThemes.allianceDark ? classes.MenuSendDark : classes.MenuSendLight;
  // a right-click on a system's Friends mark: a row per friend there, to set or take off a hand-set "c"
  const friendsMenu = (e: ReactMouseEvent, rows: FriendRow[]) => {
    // the character's name with the comms name after it
    const who = (r: FriendRow) => (r.comms ? `${r.name} (${r.comms})` : r.name);
    return openMenu(
      e,
      { id: '', name: '' },
      true,
      rows.map(r =>
        r.cyno === 'eve'
          ? { label: `${who(r)} has a cyno fitted (read from EVE)`, disabled: true }
          : !r.eveId || !r.typeId
            ? { label: `${who(r)}: ship not known`, disabled: true }
            : r.cyno === 'hand'
              ? {
                  label: `Remove "C" from ${who(r)} (set by ${r.cynoBy || 'a friend'})`,
                  command: () => void setCynoMark(outCommand, r.eveId!, r.typeId!, false),
                }
              : {
                  label: `Mark ${who(r)} as cyno fitted ("C")`,
                  command: () => void setCynoMark(outCommand, r.eveId!, r.typeId!, true),
                },
      ),
      true,
    );
  };
  const openMenu = (
    e: ReactMouseEvent,
    n: { id: string; name: string },
    fromList = false,
    top: MenuItem[] = [],
    onlyTop = false,
    // 17 Nov 2026: with onlyTop: the two route rows after the top items, then these (Thera's box in the Thera view)
    afterRoute: MenuItem[] | null = null,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (moved.current && !fromList) return; // the end of a right-drag, not a right-click
    if (onlyTop && !afterRoute) {
      setMenuItems(top);
      showMenu(e);
      return;
    }
    // any of your pilots online can start a route — also from a wormhole (route strip, 19 Oct 2026)
    const ownOnline = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    const plan = (charId: string) => () => planRoute(n.id, charId);
    const followFirst = follow && followId ? ownOnline.find(c => c.eve_id === followId) : undefined;
    const setNowInEve = (who: CharacterTypeRaw[]) => setRouteNow(n.id, who, followPilot?.eve_id);
    const planOrder = followFirst ? [followFirst, ...ownOnline.filter(c => c !== followFirst)] : ownOnline;
    // a character row: the name, where the character is in grey (29 Nov 2026); the followed one gets
    // "(following)" in gold (bug 126, 9 Nov 2026)
    const charRow = (c: CharacterTypeRaw, command: () => void): MenuItem => ({
      label: c.name,
      command,
      template: () => (
        <a className="p-menuitem-link">
          <span className="p-menuitem-text">
            {c.name}
            <AllianceWhereText
              systemId={c.location?.solar_system_id}
              mapSystems={mapSystems}
              dark={menuIfs.theme === AvailableThemes.allianceDark}
              simpleSec={simpleSec}
            />
            {c === followFirst && <span className={followingClass}> (following)</span>}
          </span>
        </a>
      ),
    });
    const planItems: MenuItem[] =
      ownOnline.length === 0
        ? [{ label: 'Show route: none of your characters are online', icon: PrimeIcons.COMPASS, disabled: true }]
        : ownOnline.length === 1
          ? [
              {
                label: 'Show route here',
                icon: PrimeIcons.COMPASS,
                className: menuPlanClass,
                command: plan(ownOnline[0].eve_id),
              },
              {
                label: 'Set route now',
                icon: PrimeIcons.SEND,
                className: menuSendClass,
                command: () => void setNowInEve(ownOnline),
              },
            ]
          : [
              {
                // only draws the route on the map; nothing is sent to EVE
                label: 'Show route here',
                icon: PrimeIcons.COMPASS,
                className: menuPlanClass,
                items: planOrder.map(c => charRow(c, plan(c.eve_id))),
              },
              {
                // sets the destination in EVE now (9 Nov 2026)
                label: 'Set route now',
                icon: PrimeIcons.SEND,
                className: menuSendClass,
                items: [
                  ...planOrder.map(c => charRow(c, () => void setNowInEve([c]))),
                  { separator: true },
                  { label: 'All characters', icon: PrimeIcons.USERS, command: () => void setNowInEve(ownOnline) },
                ],
              },
            ];
    // 10 Dec 2026, his order (the same as allianceWhRouteMenu.tsx): "Set route now", "Add waypoint" (when shown),
    // "Show route here", "Avoid system"
    const routeRowsNow: MenuItem[] =
      planItems.length === 2
        ? [planItems[1], stopRow(n.id), planItems[0], avoidRow(n.id), clearRow()]
        : [...planItems, stopRow(n.id), avoidRow(n.id), clearRow()];
    if (onlyTop && afterRoute) {
      setMenuItems([...top, { separator: true }, ...routeRowsNow, ...afterRoute]);
      showMenu(e);
      return;
    }
    setMenuItems([
      ...(top.length ? [...top, { separator: true }] : []),
      nameItem(n.name),
      { separator: true },
      ...routeRowsNow,
      ...jumpRange.rows(n.id),
      ...assetsMenu(n.id, n.name), // bug 99
      ...pingMenu(n), // region map pings (28 Oct 2026)
      {
        label: 'Open on zKillboard',
        icon: PrimeIcons.EXTERNAL_LINK,
        command: () => window.open(zkillUrl(n.id), '_blank', 'noopener'),
      },
    ]);
    showMenu(e);
  };
  // 5 Dec 2026: after "Show assets info" in a system's menu, the same menu opens again by itself at the same place
  // once that system's assets are read (or everything is read)
  useEffect(() => {
    const r = reopenAssets.current;
    if (!r || !assets.reply) return;
    const reading = assets.reply.characters.some(c => c.pending);
    if (reading && !assetsMenuBySys.get(r.n.id)) return;
    reopenAssets.current = null;
    const noop = () => {};
    const fake = { ...r.at, preventDefault: noop, stopPropagation: noop } as unknown as ReactMouseEvent;
    openMenu(fake, r.n, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets.reply, assetsMenuBySys]);

  // search box (18 Oct 2026): type a region or system name, pick it → the map moves there
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  // the orange box-shaped crosshair (AlliancePingBox) on systems: search box pick, opening the map, neighbour click,
  // "Highlight systems with known wormholes" (all box-shaped since 19 Oct 2026, job P)
  const [ping, setPing] = useState<{ ids: string[]; seq: number } | null>(null);
  // bug 124 (9 Nov 2026): the orange crosshair STAYS on the system you picked (opening the map, a search box,
  // "(show Jita)", a portrait click, a neighbour region's box, a row in the Pings list) until the next pick or
  // until the region map closes; one at a time
  // char (9 Nov): an orange crosshair from a portrait click belongs to that character: it fades out when the
  // character leaves the system, and when the purple crosshair is on the same system it only does the short fade
  const [stay, setStay] = useState<{ id: string; seq: number; char?: string } | null>(null);
  const stayOn = (id: string, seq = Date.now(), char?: string) => setStay({ id, seq, char });
  const pendingChar = useRef<string | null>(null); // the character for the next pendingPing (portrait click)
  // 18 Nov 2026: the orange crosshair with arms always fades; the picked system keeps a thin orange outline
  const followJump = useRef(false); // the next gate jump is a Follow character move: no orange that stays
  // opening the region map ("Zoom to map"): the same crosshair shrinks onto the system it was opened on
  // (18 Oct 2026) — once, as soon as that system is drawn
  const openPinged = useRef(false);
  const openByRegion = useRef(takeRegionPick(startId)); // 9 Nov 2026: a region picked = no crosshair on its middle
  const cameVia = useRef(takeCameVia(startId)); // 20 Nov 2026: Follow character came in through the chain's exit
  useEffect(() => {
    if (openPinged.current || !nodes.some(n => n.id === startId)) return;
    openPinged.current = true;
    if (openByRegion.current) return;
    const seq = Date.now();
    setPing({ ids: [startId], seq });
    const via = cameVia.current;
    // the outline stays on the chain's exit system when it is on this region map; none when it is not
    if (via) {
      if (nodes.some(n => n.id === via)) stayOn(via, seq);
    } else stayOn(startId, seq);
  }, [nodes, startId]);
  // a neighbouring system clicked: its region opens, then a box-shaped crosshair shrinks onto that system so you
  // see where you came in (19 Oct 2026) — once the new region is drawn (the system no longer 'outside')
  const pendingPing = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingPing.current;
    if (!id || !nodes.some(n => n.id === id && !n.outside)) return;
    pendingPing.current = null;
    const seq = Date.now();
    setPing({ ids: [id], seq });
    const ch = pendingChar.current ?? undefined;
    pendingChar.current = null;
    if (followJump.current) followJump.current = false;
    else stayOn(id, seq, ch);
  }, [nodes]);
  useEffect(() => {
    if (!ping) return;
    const t = setTimeout(() => setPing(null), PING_MS);
    return () => clearTimeout(t);
  }, [ping]);

  // ── pings on the region map (28 Oct 2026) — allianceRegionPings.ts ──
  // right-click a system: "Meet in X" / "Meet at Y gate" / own message + how long; everyone on the map sees it
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const rp = useRegionPings(outCommand, fresh => {
    const p = fresh[0]; // the newest
    flashMe(
      `RALLY by ${commsElseName(p.character_name, p.character_eve_id)}: ${pingText(p, sysName)} (${sysName(p.solar_system_id)})`,
      3000,
    );
    const ids = fresh.map(x => x.solar_system_id).filter(id => nodesRef.current.some(m => m.id === id));
    if (ids.length) setPing({ ids, seq: Date.now() });
  });
  // Wanderer's rally (made on the wormhole map) shown here too, in orange, with the same look as a ping
  // (29 Oct 2026 bug list) — on its k-space box and on any half wormhole card showing that system
  const rallyPing = useRallyPing();
  const rallyAsPing: RegionPing | null = (() => {
    if (!rallyPing) return null;
    const n = Number(rallyPing.inserted_at);
    const at = !isNaN(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : Date.parse(String(rallyPing.inserted_at));
    const who = (characters ?? []).find(c => c.eve_id === rallyPing.character_eve_id)?.name ?? 'Someone';
    const msg = (rallyPing.message ?? '').trim();
    return {
      id: `rally-${rallyPing.id}`,
      solar_system_id: String(rallyPing.solar_system_id),
      gate_to: null,
      text: msg ? `RALLY: ${msg}` : 'RALLY',
      character_eve_id: rallyPing.character_eve_id,
      character_name: who,
      at: isNaN(at) ? Date.now() : at,
      expires: (isNaN(at) ? Date.now() : at) + 60 * 60 * 1000,
    };
  })();
  const isRally = (p: RegionPing) => p.id.startsWith('rally-');
  // where on the system the wormhole map rally is ("at the C3 J654321 WH" …) — an extra label line (bug 10)
  const rallySys = rallyPing ? String(rallyPing.solar_system_id) : '';
  const rallyStructs = useSystemStructuresOnMap(rallySys);
  const rallySpot = rallyPing
    ? rallySpotText(
        rallySys,
        rallyTargetFor((mapSystems ?? []).find(s => String(s.id) === rallySys)?.labels, rallyPing),
        connections ?? [],
        rallyStructs,
      )
    : null;
  // every rally on this map: Wanderer's one (made on the wormhole map) first, then the region map ones
  const allRallies = rallyAsPing ? [rallyAsPing, ...rp.pings] : rp.pings;
  // cancel any rally from here — also the wormhole map one (29 Oct 2026 bug list), with Wanderer's own command
  const cancelRally = (p: RegionPing) => {
    if (!isRally(p)) {
      rp.cancel(p.id);
      return;
    }
    if (!rallyPing) return;
    outCommand({ type: OutCommand.cancelPing, data: { type: PingType.Rally, id: rallyPing.id } }).catch(e =>
      console.warn('[AllianceRegionPings] could not cancel the rally', e),
    );
  };
  // ── blips (job R, 29 Oct 2026) — allianceRegionBlips.ts ──
  // hold Shift + click a system: a short purple splash, numbered, for everyone on the map
  const blips = useRegionBlips(outCommand, () => flashMe('Blip: set a main pilot first', 2500));
  const [shiftHeld, setShiftHeld] = useState(false);
  useEffect(() => {
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Shift' && !isTyping(e.target)) setShiftHeld(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setShiftHeld(false);
    };
    const off = () => setShiftHeld(false);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', off);
    };
  }, []);
  // every system's stargate neighbours
  const gateNbrs = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const [a, b] of data?.gates ?? []) {
      const sa = String(a);
      const sb = String(b);
      if (!m.has(sa)) m.set(sa, new Set());
      if (!m.has(sb)) m.set(sb, new Set());
      m.get(sa)!.add(sb);
      m.get(sb)!.add(sa);
    }
    return m;
  }, [data]);
  // the Ping window (28 Oct 2026): where to meet, then how long the ping lasts (default 10 minutes)
  // wh + at (bug 11, 30 Oct 2026): a half card's wormhole system also gets the "Rally at" list
  type PingAsk = {
    id: string;
    name: string;
    gates: string[];
    choice: string;
    text: string;
    minutes: number;
    wh: boolean;
    at: RallyChoice;
  };
  const [pingAsk, setPingAsk] = useState<PingAsk | null>(null);
  const askStructs = useSystemStructuresOnMap(pingAsk?.wh ? pingAsk.id : '');
  const sendPing = (
    id: string,
    gateTo: string | null,
    text: string,
    minutes: number,
    target: RegionPingTarget | null = null,
  ) => {
    rp.add(id, gateTo, text, minutes, target).then(ok => {
      if (!ok) flashMe('The rally could not be sent', 2500);
    });
  };
  const askOk = (a: PingAsk | null) => !!a && (a.choice !== 'own' || !!a.text.trim());
  const sendAsk = () => {
    const a = pingAsk;
    if (!a || !askOk(a)) return;
    const gate = a.choice === 'sys' || a.choice === 'own' ? null : a.choice;
    // bug 11: the "Rally at" choice, with its words worked out now ("C3 J654321 WH") so both maps can show them
    let target: RegionPingTarget | null = null;
    if (a.wh && a.at) {
      const words = rallySpotText(a.id, { ...a.at, at: '' }, connections ?? [], askStructs);
      target = { k: a.at.k, id: a.at.id, t: words ? words.replace(/^at the /, '') : null, ln: a.at.ln ?? null };
    }
    sendPing(a.id, gate, a.choice === 'own' ? a.text : '', a.minutes, target);
    setPingAsk(null);
  };
  // the region map's own key handler (further down) needs these while the window is open
  const pingAskOpen = useRef(false);
  pingAskOpen.current = !!pingAsk;
  const sendAskRef = useRef(sendAsk);
  sendAskRef.current = sendAsk;
  const pingMenu = (n: { id: string; name: string }): MenuItem[] => {
    if (!data) return [];
    // a k-space box, or the system on a half wormhole card (29 Oct 2026)
    if (!data.systems[n.id] && !whCards.some(c => c.otherId === n.id)) return [];
    const gates = [...(data.systems[n.id] ? (gateNbrs.get(n.id) ?? []) : [])]
      .filter(id => data.systems[id])
      .sort((a, b) => sysName(a).localeCompare(sysName(b)));
    const items: MenuItem[] = [
      !mainCharacterEveId
        ? { label: 'Ping: RALLY — set a main pilot first', icon: 'pi pi-megaphone', disabled: true }
        : {
            label: 'Ping: RALLY…',
            icon: 'pi pi-megaphone',
            command: () =>
              setPingAsk({
                id: n.id,
                name: n.name,
                gates,
                choice: 'sys',
                text: '',
                minutes: PING_DEFAULT_MIN,
                wh: !data.systems[n.id],
                at: null,
              }),
          },
    ];
    for (const p of allRallies.filter(x => x.solar_system_id === n.id))
      items.push({
        label: `Cancel: RALLY by ${commsElseName(p.character_name, p.character_eve_id)}`,
        icon: PrimeIcons.TIMES,
        command: () => cancelRally(p),
      });
    return items;
  };
  // a row in the Pings list: open that region and centre on the system, with the crosshair
  const goToPing = (p: RegionPing) => {
    const id = p.solar_system_id;
    if (data && !data.systems[id]) {
      // a wormhole system: its half card beside a k-space box on this region map, if there is one
      const c = whCards.find(x => x.otherId === id);
      if (!c) {
        flashMe(`${sysName(id)} has no half card on this region map`, 2500);
        return;
      }
      endMyArea();
      setPing({ ids: [c.k.id], seq: Date.now() });
      stayOn(c.k.id);
      setMeReq({ id: c.k.id, seq: Date.now(), glide: true, k: Math.max(viewRef.current?.k ?? 0.6, 0.4) });
      return;
    }
    if (!data?.systems[id] || !data.layouts[String(data.systems[id][2])]) return;
    endMyArea();
    rememberRegion(String(data.systems[id][2]));
    focusOn(id);
    setPing({ ids: [id], seq: Date.now() });
    stayOn(id);
    const same = String(data.systems[id][2]) === regionId;
    setMeReq({ id, seq: Date.now(), glide: same, k: Math.max(viewRef.current?.k ?? 0.6, 0.4) });
  };
  // what is drawn (28 Oct 2026: the same look as the wormhole map's rally): the pinged box gets the orange
  // outline + moving stripes; big orange rings shrink onto the spot (the box, or the gate of a gate ping); a label
  // box above, joined by a black & white dotted line
  const pingDraw = (() => {
    const byId = new Map(nodes.map(m => [m.id, m]));
    const boxes = new Set<string>();
    const count = new Map<string, number>();
    // own: the box the rings land on (a system id, or "card:<key>" for a half wormhole card); hw / hh: its half size
    const cards = new Set<string>();
    const rallyOwn = new Set<string>(); // boxes / "card:<key>" with the rally on them
    const pingOwn = new Set<string>(); // … with a region map ping on them
    const marks: {
      key: string;
      p: RegionPing;
      own: string;
      sx: number;
      sy: number;
      hw: number;
      hh: number;
      gate: boolean;
      i: number;
    }[] = [];
    for (const p of rallyAsPing ? [rallyAsPing, ...rp.pings] : rp.pings) {
      const own = isRally(p) ? rallyOwn : pingOwn;
      // a half wormhole card showing this system (29 Oct 2026): the rings land on the card's middle
      for (const c of whCards)
        if (c.otherId === p.solar_system_id) {
          cards.add(c.key);
          own.add(`card:${c.key}`);
          marks.push({
            key: `${p.id}|c${c.key}`,
            p,
            own: `card:${c.key}`,
            sx: c.x,
            sy: c.y,
            hw: CARD_W / 2,
            hh: CARD_H / 2,
            gate: false,
            i: 0,
          });
        }
      const n = byId.get(p.solar_system_id);
      if (!n) continue;
      boxes.add(n.id);
      own.add(n.id);
      const i = count.get(n.id) ?? 0;
      count.set(n.id, i + 1);
      const b = p.gate_to ? byId.get(p.gate_to) : undefined;
      let sx = n.x;
      let sy = n.y;
      if (b) {
        // on the gate's little dot on the box edge (same place as the dots drawn on every gate line)
        const dx = b.x - n.x;
        const dy = b.y - n.y;
        const t = Math.min(dx ? nodeW(n) / 2 / Math.abs(dx) : Infinity, dy ? nodeH(n) / 2 / Math.abs(dy) : Infinity);
        if (t < 1) {
          sx = n.x + dx * t;
          sy = n.y + dy * t;
        }
      }
      marks.push({ key: `${p.id}|${n.id}`, p, own: n.id, sx, sy, hw: nodeW(n) / 2, hh: nodeH(n) / 2, gate: !!b, i });
    }
    // only the rally on it (no ping too): the outline + stripes are orange instead of green
    const rallyOnly = new Set([...rallyOwn].filter(x => !pingOwn.has(x)));
    return { boxes, cards, marks, rallyOnly };
  })();
  // the label's text and size (before it is scaled with the zoom)
  // rows: "Meet at [Hek] gate" / "in [Otou]" / pilot, age, left — the [names] are links that set your destination
  // in EVE (29 Oct 2026). "Meet in [Otou]" needs no second row.
  // col = own colour; num = a wormhole J number in grey (bug 12)
  type LabelPart = { t: string; link?: string; col?: string; num?: boolean };
  // a system's name on a label: a wormhole = "C3" in its class colour + "J123456" in grey (bug 12, 30 Oct 2026)
  const sysParts = (id: string, link?: string): LabelPart[] => {
    const wh = data?.systems[id] ? null : whClassOf(id);
    return wh
      ? [
          { t: `${wh.cls} `, col: wh.colour },
          { t: wh.name, num: true },
        ]
      : [{ t: sysName(id), link }];
  };
  const pingLabelOf = (m: { p: RegionPing; own?: string }) => {
    const p = m.p;
    const sys = p.solar_system_id;
    const link = data?.systems[sys] ? sys : undefined; // EVE can't set a wormhole system as the destination
    // "Meet in C3 J123456" (bug 12: always "Meet in"; a gate rally keeps "Meet at X gate" / "in Otou")
    const inRow: LabelPart[] = [{ t: p.gate_to ? 'in ' : 'Meet in ' }, ...sysParts(sys, link)];
    const pre = p.id.startsWith('rally-') ? '' : 'RALLY: '; // all called rallies (29 Oct 2026)
    const rows: LabelPart[][] = p.text
      ? [[{ t: pre + short(p.text, 40) }], inRow]
      : p.gate_to
        ? [[{ t: `${pre}Meet at ` }, { t: sysName(p.gate_to), link: p.gate_to }, { t: ' gate' }], inRow]
        : [[{ t: `${pre}Meet in ` }, ...sysParts(sys, link)]];
    if (p.id.startsWith('rally-') && rallySpot)
      rows.push(spotParts(rallySpot)); // bug 10: "at the C3 J654321 WH"
    else if (p.target?.t) rows.push(spotParts(`at the ${p.target.t}`)); // bug 11: a region rally's "Rally at"
    // bug 6 (29 Oct 2026): on a half card, name the k-space system the wormhole is in, as a destination link
    if (m.own?.startsWith('card:')) {
      const card = whCards.find(c => `card:${c.key}` === m.own);
      // 30 Oct 2026: "(Home Hole is in X)" — the alliance's word for the hole from k-space into the chain; "Wormhole
      // is in X" read as if the "at the …" wormhole above it were in X
      if (card) rows.push([{ t: '(Home Hole is in ' }, { t: sysName(card.k.id), link: card.k.id }, { t: ')' }]);
    }
    const len = (r: LabelPart[]) => r.reduce((a, x) => a + x.t.length, 0);
    const who = `${pingWho(p)}, ${rp.age(p)}, ${rp.left(p)}`;
    const w = Math.max(len(rows[0]) * 9.6, ...rows.slice(1).map(r => len(r) * 9), who.length * 7.4) + 22;
    return { rows, w, h: 29 + rows.length * 19 };
  };
  // a name in a ping label clicked: set it as the destination in EVE (one pilot online: straight away; several: pick)
  const setDestFromPing = (e: ReactMouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const own = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    if (!own.length) {
      flashMe('None of your characters are online', 2000);
      return;
    }
    const send = async (list: CharacterTypeRaw[]) => {
      try {
        await outCommand({
          type: OutCommand.setAutopilotWaypoint,
          data: {
            character_eve_ids: list.map(c => c.eve_id),
            add_to_beginning: false,
            clear_other_waypoints: true,
            destination_id: dockDest(id),
          },
        });
        flashMe(`Destination set in EVE: ${sysName(id)} (${list.map(c => c.name).join(', ')})`, 2500);
      } catch {
        flashMe('Could not set the destination in EVE', 2500);
      }
    };
    if (own.length === 1) {
      send(own);
      return;
    }
    setMenuItems([
      { label: `Set destination: ${sysName(id)}`, disabled: true },
      { separator: true },
      ...own.map(c => ({ label: c.name, command: () => send([c]) })),
      { label: 'All of them', command: () => send(own) },
    ]);
    showMenu(e);
  };
  const searchLists = useMemo(() => {
    if (!data) return null;
    const regions = Object.keys(data.layouts)
      .filter(id => data.regions[id] && !HIDDEN_REGIONS.has(id))
      .map(id => ({ id, name: data.regions[id] }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const systems = Object.keys(data.systems)
      .filter(id => data.layouts[String(data.systems[id][2])] && !HIDDEN_REGIONS.has(String(data.systems[id][2])))
      .map(id => ({ id, name: data.systems[id][0], sec: data.systems[id][1], region: data.systems[id][2] }));
    return { regions, systems };
  }, [data]);
  type Hit = { kind: 'back' | 'hub' | 'region' | 'system'; id: string; name: string; sub: string };
  const hits = useMemo((): Hit[] => {
    if (!searchLists || !data) return [];
    // 13 Dec 2026: the region map looked at just before this one is the first row
    const last = regionBack.length ? regionBack[regionBack.length - 1] : null;
    const lastName = last ? (last.hub ? hubName(last.hub) : (data.regions[last.region] ?? '')) : '';
    const back =
      last && lastName && last.region !== regionId
        ? [{ kind: 'back' as const, id: last.region, name: lastName, sub: 'last visited' }]
        : [];
    const ql = q.trim().toLowerCase();
    const rank = (name: string) => (name.toLowerCase().startsWith(ql) ? 0 : 1);
    const regions = searchLists.regions
      .filter(r => !ql || r.name.toLowerCase().includes(ql))
      .sort((a, b) => rank(a.name) - rank(b.name))
      .map(r => ({ kind: 'region' as const, id: r.id, name: r.name, sub: 'region' }));
    // bug 19: the Thera and Turnur views
    const hubs = [THERA_ID]
      .map(id => ({ kind: 'hub' as const, id, name: hubName(id), sub: 'public wormholes (EVE Scout)' }))
      .filter(h => !ql || h.name.toLowerCase().includes(ql));
    // 13 Dec 2026: Thera stands among the regions by its name, no longer first
    const places = [...regions, ...hubs].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
    if (!ql) return [...back, ...places];
    const systems = searchLists.systems
      .filter(x => x.name.toLowerCase().includes(ql))
      .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
      .slice(0, 30)
      .map(x => ({
        kind: 'system' as const,
        id: x.id,
        name: x.name,
        sub: `system, ${data.regions[String(x.region)] ?? ''} ${secShown(x.sec).toFixed(1)}`,
      }));
    return [...places, ...systems].slice(0, 40);
  }, [q, searchLists, data, regionBack, regionId]);
  // bug 123 (9 Nov 2026): "(show Jita)" beside a quick link: that region, the whole of it, crosshairs on the system
  const showQuick = (id: string) => {
    if (!data?.systems[id] || !data.layouts[String(data.systems[id][2])]) return;
    endMyArea();
    rememberRegion(String(data.systems[id][2]));
    focusOn(id);
    setPing({ ids: [id], seq: Date.now() });
    stayOn(id);
    const same = String(data.systems[id][2]) === regionId;
    setMeReq({ id, seq: Date.now(), glide: same, k: 1, thenWhole: true });
  };
  const pickHit = (h: Hit) => {
    setQ('');
    setSearchOpen(false);
    searchRef.current?.blur();
    if (!data) return;
    if (h.kind === 'back') {
      goBackRegion();
      return;
    }
    endMyArea();
    if (h.kind === 'hub') {
      goToHub(h.id);
      return;
    }
    if (h.kind === 'system') {
      rememberRegion(String(data.systems[h.id][2]));
      focusOn(h.id);
      setPing({ ids: [h.id], seq: Date.now() });
      stayOn(h.id);
      const same = String(data.systems[h.id][2]) === regionId;
      // bug 121 (8 Nov 2026): "Centre on entry system" ticked = stay on the system (as before); unticked = the
      // system in the middle with the boxes full size, then zoom out to the whole region
      // 24 Nov 2026: "Centre on me" the choice = stay on the system at the "Centre on me zoom"
      setMeReq(
        !fullSet
          ? { id: h.id, seq: Date.now(), glide: same }
          : { id: h.id, seq: Date.now(), glide: same, k: 1, thenWhole: true },
      );
      return;
    }
    // a region: focus on its system nearest the middle, then show the whole region
    const layout = data.layouts[h.id];
    const inside = Object.keys(layout).filter(id => String(data.systems[id]?.[2]) === h.id);
    if (!inside.length) return;
    rememberRegion(h.id);
    const xs = inside.map(id => layout[id][0]);
    const ys = inside.map(id => layout[id][1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const mid = inside.reduce((b, id) =>
      Math.hypot(layout[id][0] - mx, layout[id][1] - my) < Math.hypot(layout[b][0] - mx, layout[b][1] - my) ? id : b,
    );
    focusOn(mid);
  };
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSearchOpen(true);
      setHi(h => Math.min(h + 1, Math.max(hits.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hits[hi]) pickHit(hits[hi]);
    } else if (e.key === 'Escape') {
      setQ('');
      setSearchOpen(false);
      searchRef.current?.blur();
    }
  };

  // bug 3: step back one region, to exactly where the map was
  const prevRegion = regionBack.length ? regionBack[regionBack.length - 1] : null;
  const prevRegionName = prevRegion?.hub
    ? hubName(prevRegion.hub)
    : prevRegion && data
      ? (data.regions[prevRegion.region] ?? '')
      : '';
  const goBackRegion = () => {
    if (!prevRegion) return;
    popRegionBack();
    endMyArea();
    setPing(null);
    pendingPing.current = null;
    setHub(prevRegion.hub);
    if (prevRegion.region === regionId) {
      // same region (e.g. Follow me moved you back here meanwhile): just glide to where you were
      setFocusId(prevRegion.focus);
      if (prevRegion.view) glideTo(prevRegion.view);
      return;
    }
    backDone.current = regionId;
    restoreView.current = prevRegion.view;
    setFocusId(prevRegion.focus);
  };

  // "Back to whole region": glide back to the whole region
  const backToFullMap = () => {
    autoMe.current = true;
    saveFull(true);
    endMyArea();
    setMeMsg(null);
    const to = fitView(false, true);
    if (to) glideTo(to);
  };

  const setArea = (v: number) => {
    setAreaState(v);
    writeLS(AREA_KEY, String(v));
    // looking at my area: change the view straight away
    if (meActive.current && meReq) setMeReq({ id: meReq.id, seq: Date.now(), glide: false });
  };

  // runs after the "fit the region" effect above, so on a new region it wins
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!meReq || !el || meApplied.current === meReq.seq) return;
    const f = nodes.find(n => n.id === meReq.id);
    if (!f) return; // that region isn't drawn yet
    meApplied.current = meReq.seq;
    if (meReq.whole) {
      const whole = fitView(false, true);
      stopGlide();
      if (whole) setView(whole);
      return;
    }
    const k = meReq.k ?? areaToK(area);
    const to: View = { k, x: el.clientWidth / 2 - f.x * k, y: el.clientHeight / 2 - f.y * k + 40 };
    if (meReq.glide) glideTo(to);
    else {
      stopGlide();
      setView(to);
    }
    // bug 121: a moment on the system (the crosshair shrinks onto it), then out to the whole region
    if (meReq.thenWhole) {
      const wait = (meReq.glide && smoothRef.current ? GLIDE_MS / readAnimSpeed() : 0) + 700;
      wholeAfter.current = setTimeout(() => {
        wholeAfter.current = undefined;
        const whole = fitView(false, true);
        if (whole) glideTo(whole);
      }, wait);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, meReq]);

  // stop a running glide when the region map closes
  useEffect(
    () => () => {
      jumpEnd.current = null; // closing: don't swap the region (bug 14)
      stopGlide();
      window.clearTimeout(settleT.current);
    },
    [],
  );

  // zoom slider: zooms round the middle of the screen
  const zoomToCentre = (k: number) => {
    const el = wrapRef.current;
    if (!el) return;
    stopGlide();
    const mx = el.clientWidth / 2;
    const my = el.clientHeight / 2;
    const v = viewRef.current;
    if (!v) return;
    const nk = clampK(k);
    moveView({ k: nk, x: mx - ((mx - v.x) * nk) / v.k, y: my - ((my - v.y) * nk) / v.k });
  };

  // mouse wheel zooms round the mouse
  const moveViewRef = useRef(moveView);
  moveViewRef.current = moveView;
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-al-scroll]')) return; // the route list scrolls
      e.preventDefault();
      stopGlide();
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const v = viewRef.current;
      if (!v) return;
      const k = clampK(v.k * Math.exp(-e.deltaY * 0.0015));
      moveViewRef.current({ k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // the route box (top-left) sits just under control line 1 — or under line 2 too if it would run into the centred
  // controls (narrow screens, long region names); the route list starts under the route box (18 Oct 2026)
  const measureList = useRef(() => {});
  measureList.current = () => {
    const c = ctrlRef.current;
    const m = centreRef.current;
    const root = wrapRef.current;
    if (!c || !m || !root) return;
    const cr = c.getBoundingClientRect();
    const mr = m.getBoundingClientRect();
    const line1 = m.firstElementChild?.getBoundingClientRect();
    const clash = cr.width > 0 && mr.left < cr.right + 12;
    const top = Math.round((clash || !line1 ? mr.bottom : line1.bottom) + LIST_GAP);
    setRouteTop(top);
    // the strip: under control line 1, or under both lines if the centred controls would run into it
    const sr = stripRef.current?.getBoundingClientRect();
    const stripClash = !!sr && sr.width > 0 && mr.left < sr.right + 12;
    // bug 108 (8 Nov 2026): level with the TOP of the button row (was: under it)
    const sTop = Math.round(stripClash || !line1 ? mr.bottom + LIST_GAP : line1.top);
    setStripTop(Math.max(LIST_GAP, sTop - Math.round(root.getBoundingClientRect().top)));
  };
  useLayoutEffect(() => measureList.current()); // every render: a few measurements, state only changes when a number does
  useLayoutEffect(() => {
    const c = ctrlRef.current;
    const m = centreRef.current;
    const root = wrapRef.current;
    if (!c || !m || !root) return;
    const ro = new ResizeObserver(() => measureList.current());
    ro.observe(c);
    ro.observe(m);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  // keys: Esc goes back; no other key may reach the hidden wormhole map (e.g. Delete would delete systems)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.querySelector('.p-dialog')) return; // a window (e.g. Map settings) is open: leave its keys alone
      if (isLayoutEditing()) {
        e.stopPropagation(); // the layout editor handles its own keys (Esc clears its selection, not close the map)
        return;
      }
      if (pingAskOpen.current) {
        if (e.key === 'Escape') setPingAsk(null);
        else if (e.key === 'Enter') sendAskRef.current();
        e.stopPropagation();
        return;
      }
      if (e.key === 'Escape') {
        if (confirmOpen.current)
          setConfirmWhich(null); // the route warning is open: Esc = Cancel
        else closeRegionMap();
      }
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // confirmOpen (a ref) and setConfirmWhich come from the route list and never change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // drag (any mouse button) moves the map
  const onPointerDown = (e: ReactPointerEvent) => {
    stopGlide();
    const v0 = viewRef.current;
    if (!v0) return;
    const start = { sx: e.clientX, sy: e.clientY, vx: v0.x, vy: v0.y };
    moved.current = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.sx;
      const dy = ev.clientY - start.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4 && !moved.current) moved.current = true;
      const v = viewRef.current;
      if (moved.current && v) moveView({ ...v, x: start.vx + dx, y: start.vy + dy });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // route line / outline thickness: thicker in world units when zoomed out, so it stays visible
  const u = view ? Math.max(1, 1.2 / view.k) : 1;
  // the gate "feet" (half-circles just outside a box's border): size, how far out, and the middle of the half-circle
  // where the gate line now ends, so a line at a glancing angle still meets its foot (31 Oct 2026)
  const footR = Math.max(4.5, 3 / (view?.k ?? 1));
  // 19 Nov 2026: the route as on the wormhole map: a wide half see-through band BEHIND the lines, with ">" marks
  // that point the way the route goes (was: a solid line on top of the gate line + one arrow head)
  const routeBandW = Math.max(5 * gateW, 9 * u);
  const routeBand = (key: string, kind: 'red' | 'blue', d: string, vis: BendPt[], back = false) => (
    <g key={key} className={kind === 'blue' ? classes.RouteBlue : classes.RouteRed}>
      <path className={classes.RouteBand} style={{ strokeWidth: routeBandW }} d={d} />
      {routeMarks(vis, routeBandW, back).map((m, i) => (
        <path key={i} className={classes.RouteMark} style={{ strokeWidth: routeBandW * 0.18 }} d={m} />
      ))}
    </g>
  );
  const footOff = (id: string) =>
    ROUTE_EDGE && routeDraw?.on.has(id) ? Math.max(0.75, Math.min(3.5 * u, 4) / 2) : 0.75;
  const footMid = (d: { id: string; x: number; y: number; nx: number; ny: number }) => {
    const o = footOff(d.id) + (4 * footR) / (3 * Math.PI); // the middle of a half-disc sits 4r/3π from its flat side
    return { x: d.x + d.nx * o, y: d.y + d.ny * o };
  };
  // bug 66 (2 Nov 2026): a bent line can leave its box sideways, hugging the edge — its first bend point
  // then sat under the purple outline / behind the foot, so the line seemed to come out beside its foot. Drop the
  // bend points closer to an end box than its foot, so every line runs straight out of the middle of its foot
  const offFeet = (pts: BendPt[], a: RNode, b: RNode) => {
    const clear = (p: BendPt, n: RNode) => {
      const m = footOff(n.id) + 2 * footR;
      return Math.abs(p.x - n.x) >= nodeW(n) / 2 + m || Math.abs(p.y - n.y) >= nodeH(n) / 2 + m;
    };
    return pts.filter(p => clear(p, a) && clear(p, b));
  };

  // where each ping label goes (28 Oct 2026: right next to the system it covered the gate lines) — like
  // the wormhole map's rally label: the nearest free spot (off every box, card and other label, crossing as few
  // gate lines as possible), joined to the ping by the black & white dotted line
  const pingLabelKey = pingDraw.marks
    .map(m => `${m.key}:${Math.round(m.sx)},${Math.round(m.sy)}:${Math.round(pingLabelOf(m).w)},${pingLabelOf(m).h}`)
    .join('|');
  const pingLabels = useMemo(() => {
    type Place = { cx: number; cy: number; lx0: number; ly0: number; lx1: number; ly1: number };
    const out = new Map<string, Place>();
    const pad = 8 * u;
    const rects: [number, number, number, number][] = nodes.map(n => [
      n.x - nodeW(n) / 2 - pad,
      n.y - nodeH(n) / 2 - pad,
      n.x + nodeW(n) / 2 + pad,
      n.y + nodeH(n) / 2 + pad,
    ]);
    const nodeCount = rects.length;
    for (const c of whCards)
      rects.push([c.x - CARD_W / 2 - pad, c.y - CARD_H / 2 - pad, c.x + CARD_W / 2 + pad, c.y + CARD_H / 2 + pad]);
    // bug 51: a bent gate line counts as its little straight pieces
    const segs: number[][] = [];
    for (const l of links) {
      const r = bends.get(`${l.a.id}-${l.b.id}`);
      if (!r?.bent) segs.push([l.a.x, l.a.y, l.b.x, l.b.y]);
      else
        for (let i = 0; i + 1 < r.pts.length; i++) segs.push([r.pts[i].x, r.pts[i].y, r.pts[i + 1].x, r.pts[i + 1].y]);
    }
    const segHits = (sg: number[], x0: number, y0: number, x1: number, y1: number) => {
      for (let i = 0; i <= 16; i++) {
        const x = sg[0] + ((sg[2] - sg[0]) * i) / 16;
        const y = sg[1] + ((sg[3] - sg[1]) * i) / 16;
        if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
      }
      return false;
    };
    for (const m of pingDraw.marks) {
      const size = pingLabelOf(m);
      const w = size.w * u;
      const h = size.h * u;
      const own = nodes.findIndex(n => n.id === m.own);
      let best: { cx: number; cy: number; dx: number; dy: number; base: number } | null = null;
      let bestScore = Infinity;
      for (let a = 0; a < 360; a += 15) {
        const dx = Math.cos((a * Math.PI) / 180);
        const dy = Math.sin((a * Math.PI) / 180);
        const ext = Math.abs(dx) * (w / 2) + Math.abs(dy) * (h / 2);
        // a system ping: the line starts at the box edge; a gate ping: at the gate dot
        const base = m.gate
          ? 0
          : Math.min(
              Math.abs(dx) > 1e-6 ? m.hw / Math.abs(dx) : Infinity,
              Math.abs(dy) > 1e-6 ? m.hh / Math.abs(dy) : Infinity,
            );
        for (const d of [50, 80, 120, 170, 230, 300]) {
          const cx = m.sx + dx * (base + d * u + ext);
          const cy = m.sy + dy * (base + d * u + ext);
          const x0 = cx - w / 2;
          const x1 = cx + w / 2;
          const y0 = cy - h / 2;
          const y1 = cy + h / 2;
          let score = 0;
          for (const r of rects) if (r[0] < x1 && r[2] > x0 && r[1] < y1 && r[3] > y0) score += 1e6;
          score += segs.filter(sg => segHits(sg, x0, y0, x1, y1)).length * 700;
          // the dotted line should not cross other systems
          const L = base + d * u;
          for (let t = base + 6 * u; t < L; t += 6 * u) {
            const x = m.sx + dx * t;
            const y = m.sy + dy * t;
            if (rects.some((r, k) => k < nodeCount && k !== own && x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3])) {
              score += 3e4;
              break;
            }
          }
          score += d * 1.5;
          if (dy > 0.2) score += 30; // above is easier to read
          if (score < bestScore) {
            bestScore = score;
            best = { cx, cy, dx, dy, base };
          }
        }
      }
      if (!best) continue;
      const tE = Math.min(
        Math.abs(best.dx) > 1e-6 ? w / 2 / Math.abs(best.dx) : Infinity,
        Math.abs(best.dy) > 1e-6 ? h / 2 / Math.abs(best.dy) : Infinity,
      );
      out.set(m.key, {
        cx: best.cx,
        cy: best.cy,
        lx0: m.sx + best.dx * best.base,
        ly0: m.sy + best.dy * best.base,
        lx1: best.cx - best.dx * tE,
        ly1: best.cy - best.dy * tE,
      });
      rects.push([best.cx - w / 2 - pad, best.cy - h / 2 - pad, best.cx + w / 2 + pad, best.cy + h / 2 + pad]);
    }
    return out;
    // pingDraw / pingLabelOf change every render; pingLabelKey says when they really changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pingLabelKey, nodes, links, whCards, u]);
  // job T (29 Oct 2026): where the pinged boxes' own text sits (measured after drawing), so the rings are hidden
  // under it too and the text stays readable on top of the animation
  type TextRect = [number, number, number, number];
  const [, setPingTextRects] = useState<TextRect[]>([]);
  useLayoutEffect(() => {
    const next: TextRect[] = [];
    for (const id of [...pingDraw.boxes, ...[...pingDraw.cards].map(k => `card:${k}`)]) {
      const g = document.querySelector(`[data-al-pingbox="${id}"]`);
      // a box is drawn moved to its place; a half card's texts are already in map coordinates
      const n = nodes.find(o => o.id === id);
      if (!g || (!n && !id.startsWith('card:'))) continue;
      const ox = n ? n.x - drawW(n) / 2 : 0;
      const oy = n ? n.y - drawH(n) / 2 : 0;
      g.querySelectorAll('text').forEach(t => {
        if (!t.textContent?.trim()) return;
        const b = (t as SVGTextElement).getBBox();
        if (b.width > 0)
          next.push([
            Math.round((ox + b.x) * 10) / 10,
            Math.round((oy + b.y) * 10) / 10,
            Math.round(b.width * 10) / 10,
            Math.round(b.height * 10) / 10,
          ]);
      });
    }
    setPingTextRects(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });
  // bug 19: a box in the "Go to Thera" / "Go to Turnur" view — name + security (or class), region name and the
  // hole's size; a k-space box gate-jumps to its own region map, a wormhole system box does nothing.
  // Bugs 77–79 (2 Nov 2026): kills on every box; the ring boxes are taller with a third line (the
  // signature in that system + the size, or "2 holes"); every hole's details in the hover tip
  const nowMs = Date.now();
  const LIFE_WORD: Record<number, string> = {
    1: '1 hour',
    2: '4 hours',
    3: '4.5 hours',
    4: '16 hours',
    5: '24 hours',
    6: '48 hours',
    7: 'collapsing',
  };
  const ourConn = (id: string) => {
    if (!hub) return '';
    const c = (mapConns ?? []).find(
      x => (x.source === hub && x.target === id) || (x.target === hub && x.source === id),
    );
    if (!c) return '';
    const life = LIFE_WORD[c.time_status as number];
    const mass = c.mass_status === 1 ? 'half mass' : c.mass_status === 2 ? 'verge of collapse' : 'mass fine';
    return `<b>Also on our map</b>${life ? `, life ${life}` : ''}, ${mass}`;
  };
  const hubHoleTip = (n: RNode) => {
    const holes = n.hub?.holes ?? [];
    const hn = hub ? hubName(hub) : '';
    const parts = holes.map(
      (h, i) => (holes.length > 1 ? `Hole ${i + 1}\n` : '') + holeTipLines(h, n.name, hn, nowMs).join('\n'),
    );
    const ours = ourConn(n.id);
    return (
      `${holes.length > 1 ? `${holes.length} public holes` : 'Public wormhole'} from ${n.name} to ${hn}\n` +
      parts.join('\n') +
      (ours ? `\n${ours}` : '') +
      '\n<g>From EVE Scout, checked every minute</g>'
    );
  };
  const hubBox = (n: RNode) => {
    const h = n.hub as HubInfo;
    const wh = !!h.wh;
    const kind = secKind(n.sec);
    const sec = secShown(n.sec).toFixed(1);
    const names = pilots[n.id] ?? [];
    const pinged = pingDraw.boxes.has(n.id);
    const onRoute = ROUTE_EDGE && routeDraw?.on.has(n.id) ? routeDraw.kind : null;
    const routeW = onRoute ? Math.min(3.5 * u, 4) : 0;
    const canJump = !wh && !!data?.systems[n.id] && !!data?.layouts[String(n.region)];
    const holesWord = `${h.count} public hole${h.count === 1 ? '' : 's'}`;
    const kills = stats?.kills[n.id] ?? [0, 0];
    const killsN = kills[0] + kills[1];
    const killsTip = `Kills ${killsN}` + (killsN ? ` (ships ${kills[0]}, pods ${kills[1]})` : '') + ' in the last hour';
    const scout = '\n<g>From EVE Scout, checked every minute</g>';
    const holes = h.holes ?? [];
    const tip = h.centre
      ? (wh ? `${n.name}\n${holesWord}` : `${n.name} ${sec}\n${h.regionName}\n${holesWord}`) +
        `\n${killsTip}` +
        scout +
        (canJump ? `\n<g>Opens the ${h.regionName} map</g>` : '')
      : (wh ? `${n.name}\nClass ${h.wh}` : `${n.name} ${sec}\n${h.regionName}`) +
        `\n${killsTip}\n` +
        hubHoleTip(n) +
        (wh
          ? '\n<g>No region map for this system</g>\n<g>Right-click to show route here</g>'
          : canJump
            ? `\n<g>Opens the ${h.regionName} map</g>\n<g>Right-click to show route here, or to set a rally here</g>`
            : '\n<g>No region map for this system</g>');
    // bug 99 (5 Nov 2026): assets in the Thera / Turnur view too — hover lines + right-click list
    const assetsTip = assetsOn
      ? '\n' +
        assetTipLines(
          assetsBySys.get(n.id),
          assetsWho
            ? ((assets.reply?.characters ?? []).find(c => c.eve_id === assetsWho)?.name ?? 'Your character')
            : 'All characters',
          !!assetsWho,
        ).join('\n')
      : '';
    const style = wh ? ({ '--hubc': whColour(h.wh === 'Thera' ? 'T' : (h.wh ?? '')) } as CSSProperties) : undefined;
    // bug 77: the ring box shrinks to the normal size while a gate jump zooms onto it
    const f = jumpBox === n.id ? jumpShrink : 0;
    const bh = h.centre ? CH : HH - (HH - H) * f;
    const bw = h.centre ? CW : W;
    const left = h.centre ? holesWord : wh ? 'Wormhole' : h.regionName;
    const h0 = holes[0];
    const line3L = holes.length > 1 ? `${holes.length} holes` : h0?.other_sig ? `Sig ${h0.other_sig}` : '';
    const line3R = holes.length > 1 ? `biggest ${shipWord(h0)}` : shipWord(h0);
    const killsText = (
      <text
        className={classes.Stat}
        x={h.centre ? 8 : bw - 8}
        y={h.centre ? 68 + TDY : 41 + TDY}
        textAnchor={h.centre ? 'start' : 'end'}
      >
        {'Kills '}
        <tspan
          className={clsx(classes.KillsLink, killsN > 0 && classes.KillsSome)}
          data-al-tip={`Opens zKillboard for ${n.name}\n<g>${killsN} player kills in the last hour</g>`}
          {...killsListAttrs(killsN > 0 && stats?.kills_source === 'zkb', [[n.id, n.name]], killsN)}
          onClick={e => {
            e.stopPropagation();
            if (moved.current) return;
            window.open(zkillUrl(n.id), '_blank', 'noopener');
          }}
        >
          {killsN}
        </tspan>
      </text>
    );
    return (
      <g
        key={n.id}
        className={clsx(
          classes.Node,
          wh ? classes.HubWh : classes[kind],
          !wh && classes.TrueSec,
          h.centre && classes.HubCentre,
          canJump && classes.HubGo,
          canJump && !h.centre && jumpBox !== n.id && classes.HubRing,
        )}
        style={style ?? trueSecStyle(n.sec)}
        transform={`translate(${n.x - bw / 2},${n.y - bh / 2})`}
        data-al-tip={
          tip +
          assetsTip +
          (avoidSet.has(n.id) ? '\n<o>Your route avoids this system</o>' : '') +
          jumpRange.tip(n.id) +
          (wpNo.has(n.id) ? `\n<o>Waypoint ${wpNo.get(n.id)} of your route</o>` : '') +
          (wpEnd === n.id ? '\n<o>Destination of your route</o>' : '')
        }
        data-al-pingbox={pinged ? n.id : undefined}
        onContextMenu={e =>
          wh
            ? openMenu(
                e,
                n,
                false,
                [
                  nameItem(n.name),
                  {
                    label: h.centre ? `${holesWord}, from EVE Scout` : 'Wormhole system, no region map',
                    disabled: true,
                  },
                ],
                true,
                // the route rows, then the assets (bug 99): Thera's own box and, since 3 Dec 2026, every
                // wormhole system box round it
                assetsMenu(n.id, n.name),
              )
            : openMenu(e, n)
        }
        onClick={e => {
          if (moved.current) return; // the end of a drag
          if (e.shiftKey) {
            blips.send(n.id); // blip (job R) instead of anything else — every box, Thera and wormholes too
            return;
          }
          if (!canJump || jumpEnd.current) return;
          endMyArea();
          setPing(null);
          rememberRegion(String(n.region));
          gateJump(n);
        }}
      >
        {pinged && (
          <rect
            className={clsx(classes.PingOutline, pingDraw.rallyOnly.has(n.id) && classes.RallyOutline)}
            x={-4}
            y={-4}
            width={bw + 8}
            height={bh + 8}
            rx={9}
          />
        )}
        <rect className={classes.Box} width={bw} height={bh} rx={5} />
        {/* 8 Dec 2026: on the avoid list: a big no-entry sign on the system (was: yellow dashes) */}
        {avoidSet.has(n.id) && <NoEntrySign w={bw} h={bh} />}
        {jumpRange.active && (jumpRange.originId === n.id || jumpRange.inRange.has(n.id)) && (
          <JumpRangeSign w={bw} h={bh} origin={jumpRange.originId === n.id} id={n.id} />
        )}
        {wpNo.has(n.id) && <WaypointSign w={bw} h={bh} n={wpNo.get(n.id)!} />}
        {wpEnd === n.id && !wpNo.has(n.id) && <WaypointSign w={bw} h={bh} n="D" />}
        {/* bug 98: on the route — red / blue border inside the box edge, like the region boxes */}
        {onRoute && (
          <rect
            className={clsx(classes.RouteLine, onRoute === 'red' ? classes.RouteRed : classes.RouteBlue)}
            x={routeW / 2}
            y={routeW / 2}
            width={bw - routeW}
            height={bh - routeW}
            rx={Math.max(1, 5 - routeW / 2)}
            style={{ strokeWidth: routeW }}
          />
        )}
        {pinged && (
          <rect
            className={classes.PingStripes}
            width={bw}
            height={bh}
            rx={5}
            fill={pingDraw.rallyOnly.has(n.id) ? 'url(#alRegionRallyStripes)' : 'url(#alRegionPingStripes)'}
          />
        )}
        <text className={clsx(classes.Name, classes.NameBig)} x={8} y={21 + TDY}>
          {short(n.name, 11)}
        </text>
        {friendsOn &&
          names.length > 0 &&
          friendsMark(
            friendRows[n.id] ?? [],
            friendsX(
              8 + Math.min(left.length, 12) * 7.5,
              h.centre ? bw - 8 : bw - 8 - (6 + String(killsN).length) * 7.3,
              bw,
              friendsR(names.length),
            ),
            friendsY((h.centre ? 45 : 41) + TDY, names.length),
            classes,
            friendsMenu,
          )}
        <text className={classes.Sec} x={bw - 8} y={21 + TDY} textAnchor="end">
          {wh ? (h.centre ? '' : h.wh) : sec}
        </text>
        <text className={classes.Stat} x={8} y={h.centre ? 45 + TDY : 41 + TDY}>
          {short(left, 12)}
        </text>
        {killsText}
        {!h.centre && (
          <g style={{ opacity: 1 - f }}>
            <text className={classes.Stat} x={8} y={62 + TDY}>
              {line3L}
            </text>
            <text className={classes.Stat} x={bw - 8} y={62 + TDY} textAnchor="end">
              {line3R}
            </text>
          </g>
        )}
      </g>
    );
  };

  let message: string | null = null;
  if (error) message = `Couldn't load the region map (${error}).`;
  else if (!data) message = 'Loading the region map…';
  else if (!nodes.length || (!hub && !data.systems[focusId])) message = 'There is no region map for this system.';

  return (
    <div
      ref={wrapRef}
      className={clsx(classes.Root, 'nopan', shiftHeld && classes.BlipMode)}
      onPointerDown={onPointerDown}
      onPointerMove={e => e.shiftKey !== shiftHeld && setShiftHeld(e.shiftKey)}
      onContextMenu={e => e.preventDefault()}
    >
      {/* bug 17: "Entering PROVIDENCE" during a gate jump into a region (clicks pass through) */}
      {jumpTitle && (
        <div ref={jumpTitleEl} className={classes.JumpTitle} style={{ opacity: jumpFade.current.title }} aria-hidden>
          <div className={classes.JumpTitleSmall}>Entering</div>
          <div className={classes.JumpTitleBig}>{jumpTitle.name}</div>
        </div>
      )}
      {/* top-left: "User routes quick links" (where the old route box was, 19 Oct 2026); right of the route strip
          while a route is planned; under control line 1, or under both lines if it would run into them */}
      <div
        ref={ctrlRef}
        className={clsx(classes.Controls, 'fixed z-[50] pointer-events-none flex flex-col items-start gap-2')}
        style={{
          left: `calc(3.5rem + 8px + ${routeDest || (rsOpen && !rsPos) ? (routeDest ? stripW : STRIP_W) + 8 : 0}px)`,
          top: routeTop,
        }}
        onPointerDown={e => e.stopPropagation()}
      >
        {data && quickLinks.length > 0 && (
          <div
            ref={quickRef}
            className={classes.Quick}
            style={
              quickPos
                ? {
                    position: 'fixed',
                    left: clampQuick(quickPos.x, quickPos.y, quickSize.w, quickSize.h).x,
                    top: clampQuick(quickPos.x, quickPos.y, quickSize.w, quickSize.h).y,
                  }
                : undefined
            }
          >
            <div
              className={clsx(classes.QuickHead, classes.QuickHeadDrag)}
              onPointerDown={startQuickDrag}
              onDoubleClick={resetQuickPos}
              data-al-tip={
                'Routes to Jita, Amarr and your Wanderer User Routes systems\n<g>Right-click a system to choose the character</g>\n<g>Drag to move, double-click to put it back</g>'
              }
            >
              User routes quick links
            </div>
            <div className={classes.QuickHint}>
              Left-click: current pilot
              <br />
              Right-click: choose pilot
            </div>
            <div className={classes.QuickList}>
              {quickLinks.map(id => {
                const [name, sec, reg] = data.systems[id];
                const pilotLine = !quickNow.own.length
                  ? '<r>None of your characters are online</r>'
                  : quickNow.pick
                    ? `For <b>${quickNow.pick.name}</b>`
                    : "<g>You'll be asked which character</g>";
                return (
                  <span key={id} className={classes.QuickRow}>
                    <span
                      className={clsx(
                        classes.QuickItem,
                        classes.QuickGold, // 9 Nov 2026: gold (was the security colour)
                        routeDest?.dest === id && classes.QuickOn,
                      )}
                      onClick={e => planQuick(e, id, name)}
                      onContextMenu={e => openMenu(e, { id, name }, true)}
                      data-al-tip={`Route to ${name}\n${pilotLine}\n<g>${data.regions[String(reg)] ?? ''}, security ${secShown(sec).toFixed(1)}</g>\n<g>Right-click for another character or zKillboard</g>`}
                    >
                      {name}
                    </span>
                    <span
                      className={classes.QuickShow}
                      onClick={() => showQuick(id)}
                      data-al-tip={`Shows ${name} on the region map`}
                    >
                      (show {name})
                    </span>
                  </span>
                );
              })}
            </div>
            {!rsOpen && (
              <span
                className={clsx(classes.QuickShow, classes.RsLink)}
                onClick={() => showRs(true)}
                data-al-tip={'Opens the Routes settings'}
              >
                Routes settings
              </span>
            )}
          </div>
        )}
      </div>
      {/* the other controls, centred; the route box is not in here, so they never move when it comes and goes */}
      <div
        ref={centreRef}
        className={clsx(
          classes.Controls,
          classes.CtrlCentre,
          'fixed top-14 left-1/2 -translate-x-1/2 z-[50] pointer-events-none flex flex-col items-center gap-2 w-max', // under Wanderer's top bar, so the pilot portraits stay free (2 Nov 2026)
        )}
        style={{ maxWidth: 'calc(100vw - 2 * (3.5rem + 300px))' }}
        onPointerDown={e => e.stopPropagation()}
      >
        <div
          className={clsx(classes.CtrlShade, 'flex flex-wrap justify-center items-baseline gap-3')}
          data-al-fit-avoid
        >
          {/* line 1: Back + the map controls (18 Oct 2026) */}
          {/* the same filled green and button look as the wormhole map's "Region map" button (AllianceRegionMapButton) */}
          <span className="relative inline-flex">
            {/* 10 Dec 2026: at the same spot of the screen and the same size as the wormhole map's "Region map"
                button (drawn outside this box, which is moved with a transform and has its own size) */}
            {createPortal(
              <>
                {/* 13 Dec 2026: "Back" = the region map looked at just before, small, just left of the button */}
                {prevRegion && prevRegionName && (
                  <button
                    type="button"
                    className={clsx(BACK_BTN, backBtnLook(menuIfs.theme === AvailableThemes.allianceDark))}
                    style={{
                      position: 'fixed',
                      zIndex: 60,
                      left: `calc(${mapBtnPos() ? mapBtnPos()!.left + 'px' : '50% - 300px'} - 6px)`,
                      top: mapBtnPos()?.top ?? 8,
                      transform: 'translateX(-100%)',
                    }}
                    onClick={goBackRegion}
                    onPointerDown={e => e.stopPropagation()}
                  >
                    <i className="pi pi-arrow-left text-[12px]" />
                    <span className="inline-grid text-left">
                      <span className="invisible col-start-1 row-start-1">
                        Back to {longestRegionName(data?.regions)}
                      </span>
                      <span className="col-start-1 row-start-1">Back to {prevRegionName}</span>
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className="flex items-center gap-1.5 h-7 px-2.5 border border-[#b4c5ff] bg-[#8aa7ff] text-[#0b1026] text-[13px] font-semibold rounded hover:bg-[#a3baff] cursor-pointer whitespace-nowrap"
                  style={{
                    position: 'fixed',
                    zIndex: 60,
                    left: mapBtnPos()?.left ?? 'calc(50% - 300px)',
                    top: mapBtnPos()?.top ?? 8,
                  }}
                  onClick={closeRegionMap}
                  onPointerDown={e => e.stopPropagation()}
                  data-al-tip={'Back to the wormhole map\n<g>Esc works too</g>'}
                >
                  <i className="pi pi-arrow-left text-[12px]" />
                  <span>Back to wormhole map</span>
                </button>
              </>,
              document.body,
            )}
          </span>
          <span className={classes.MeGroup}>
            <WdButton
              size="small"
              icon={<AllianceSwirlIcon />}
              label="Show known wormholes"
              onClick={highlightEntries}
              data-al-tip="Marks every system here with a known wormhole"
            />
            {/* left of "Centre on me" (19 Oct 2026); hidden but keeping its space while the whole region is
                on screen, so the other controls never move */}
            {/* 24 Nov 2026: always there; the filled one of the two buttons is the remembered choice */}
            <span className={classes.ShowRegion}>
              <WdButton
                size="small"
                icon="pi pi-window-maximize"
                className={clsx(classes.ZoomBtn, !fullSet && classes.ZoomBtnOff)}
                label="Show whole region"
                onClick={backToFullMap}
                data-al-tip="Fits the whole region on your screen"
              />
            </span>
            {/* 24 Nov 2026: each zoom slider sits under the button it belongs to */}
            <span className={classes.ZoomCol}>
              {/* 24 Nov 2026: pale and switched off while "Zoom on me" is on, so only one zoom slider works at a time */}
              <label
                className={classes.Tick}
                style={meOn ? { opacity: 0.4, cursor: 'default' } : undefined}
                data-al-tip={meOn ? 'Switched off while "Centre on me" is on' : 'Zooms the map in and out'}
              >
                Zoom
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  ref={zoomSlider}
                  defaultValue={view ? kToSlider(view.k) : 50}
                  onChange={e => zoomToCentre(sliderToK(Number(e.target.value)))}
                  disabled={meOn}
                  className={classes.Slider}
                />
              </label>
            </span>
            {/* its words never change: "Show whole region" is the way back; its slider sits right of it */}
            <WdButton
              size="small"
              icon="pi pi-user"
              className={clsx(classes.ZoomBtn, fullSet && classes.ZoomBtnOff)}
              label="Centre on me"
              onClick={showMyArea}
              data-al-tip="Goes to your character and keeps it in the middle"
            />
            {/* hidden (space kept) until "Zoom on me" is on, so the other controls never move */}
            <label
              className={clsx(classes.Tick, !meOn && classes.ShowRegionHidden)}
              data-al-tip={"How close 'Centre on me' zooms in\n<g>Left: wide. Right: close.</g>"}
            >
              Centre on me zoom
              <input
                type="range"
                min={0}
                max={AREA_MAX}
                step={1}
                value={AREA_MAX - area}
                onChange={e => setArea(AREA_MAX - Number(e.target.value))}
                className={classes.Slider}
              />
            </label>
          </span>
          <KillRingsTick className={classes.Tick} />
        </div>
        {/* line 2: region name (big) + search box at the LEFT, under the Back button; the Sovereignty tick box +
            the Jumps / Kills … box at the right (31 Oct 2026) */}
        <div className="flex flex-wrap justify-center items-start gap-8 self-stretch">
          <div className="flex items-center gap-3" data-al-fit-avoid>
            {regionName && <span className={clsx(classes.Title, classes.TitleBig)}>{regionName}</span>}
            <span className={classes.Search}>
              <input
                ref={searchRef}
                className={classes.SearchInput}
                placeholder="Go to region or system…"
                value={q}
                onChange={e => {
                  setQ(e.target.value);
                  setHi(0);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setSearchOpen(false)}
                onKeyDown={onSearchKey}
                data-al-tip={'Find a region or system\n<g>Leave it empty to list every region</g>'}
              />
              {searchOpen && hits.length > 0 && (
                <div className={classes.SearchList}>
                  {hits.map((h, i) => (
                    <div
                      key={`${h.kind}${h.id}`}
                      className={clsx(classes.SearchItem, i === hi && classes.SearchItemOn)}
                      onMouseDown={e => {
                        e.preventDefault(); // keep the box focused until the pick is done
                        pickHit(h);
                      }}
                      onMouseEnter={() => setHi(i)}
                    >
                      <span>{h.name}</span>
                      <span className={classes.SearchKind}>{h.sub}</span>
                    </div>
                  ))}
                </div>
              )}
            </span>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className={classes.StatBox} data-al-fit-avoid data-al-fit-info>
              <div className={classes.StatTicks}>
                {/* label so it is clear what these tick boxes do (19 Oct 2026) */}
                <span
                  className={classes.StatLabel}
                  data-al-tip={
                    'Extra numbers on each system\n<g>Busy systems get a coloured band</g>\n<g>Tick up to four and the band splits between them</g>'
                  }
                >
                  Extra info:
                </span>
                <AllianceBandPlaces
                  keys={BAND_KEYS.includes(stat) ? shown : []}
                  colours={colours}
                  dark={menuIfs.theme === AvailableThemes.allianceDark}
                  onSwap={swapPicks}
                />
                {STAT_KEYS.filter(k => k !== 'none').map(k => (
                  <label
                    key={k}
                    className={clsx(
                      classes.Tick,
                      classes.StatChip,
                      picks.includes(k) && classes.StatChipOn,
                      quad && !picks.includes(k) && BAND_KEYS.includes(k) && classes.ContrastOff,
                    )}
                    style={
                      shown.includes(k) && BAND_KEYS.includes(k)
                        ? { borderColor: colours[shown.indexOf(k)] }
                        : undefined
                    }
                    data-al-tip={
                      {
                        jumps: 'Jumps in the last hour\n<g>From EVE, about once an hour</g>',
                        kills: 'Player ships and pods killed in the last hour\n<g>Live from zKillboard</g>',
                        rats: 'Rats killed in the last hour\n<g>From EVE, about once an hour</g>',
                        target:
                          'How likely you are to find a target here\n<g>More rats: higher. Kills and jumps: lower.</g>',
                        skyhooks:
                          'Skyhooks you can raid now, or within about 2 hours\n<g>Green: open now. Dim green: opens soon.</g>\n<g>The time shown is the time left, or the time until it opens</g>',
                        pilots: '',
                        assets:
                          'ISK value of your own assets in each system\n<g>Only you see them</g>\n<g>Needs "Permission to read character assets" ticked on the Characters page</g>',
                        sov: 'Who holds each null-sec system\n<g>From EVE, about once an hour</g>',
                        none: 'No extra numbers',
                      }[k]
                    }
                  >
                    <input
                      type="checkbox"
                      checked={picks.includes(k)}
                      disabled={quad && !picks.includes(k) && BAND_KEYS.includes(k)} // untick one of the four first
                      onChange={() => toggleStat(k)}
                    />
                    {STAT_LABEL[k]}
                    {/* bug 83 (3 Nov 2026): ticked = a colour drop-down appears just under this tick box */}
                    {shown.includes(k) && BAND_KEYS.includes(k) && k !== 'skyhooks' && (
                      <span
                        className={classes.ColourUnder}
                        data-al-tip={
                          `Band colour for ${STAT_LABEL[k]}` +
                          (dual
                            ? `\n<g>The ${PLACE_WORDS[shown.length]?.[shown.indexOf(k)]} of the band round each system</g>`
                            : '')
                        }
                        onClick={e => e.preventDefault()} // a click here opens the list, it doesn't untick
                      >
                        <Dropdown
                          value={colours[shown.indexOf(k)]}
                          options={BAND_COLOURS.map(x => ({ label: x.name, value: x.c }))}
                          onChange={e => setColour(k, String(e.value))}
                          itemTemplate={(o: { label: string; value: string }) => (
                            <span className="flex items-center gap-2">
                              <span className={classes.Swatch} style={{ background: o.value }} />
                              {o.label}
                            </span>
                          )}
                          valueTemplate={() => (
                            <span className="flex items-center gap-2">
                              <span className={classes.Swatch} style={{ background: colours[shown.indexOf(k)] }} />
                              {BAND_COLOURS.find(x => x.c === colours[shown.indexOf(k)])?.name}
                            </span>
                          )}
                          appendTo={document.body}
                          className={classes.ColourChip}
                        />
                        {/* bug 99: whose assets — its own drop-down, "All characters" first */}
                        {k === 'assets' && (
                          <Dropdown
                            value={assetsWho || 'all'} // an empty value showed as blank (bug 99 test)
                            options={[
                              { label: 'All characters', value: 'all', disabled: false },
                              ...[...(assets.reply?.characters ?? [])]
                                .sort((a, b) => a.name.localeCompare(b.name)) // alphabetical (5 Nov 2026)
                                .map(c => ({
                                  label: c.permission ? c.name : `${c.name} (no asset permission)`,
                                  value: c.eve_id,
                                  disabled: !c.permission,
                                })),
                            ]}
                            optionDisabled="disabled"
                            onChange={e => setAssetsWho(e.value && e.value !== 'all' ? String(e.value) : '')}
                            appendTo={document.body}
                            className={classes.ColourChip}
                          />
                        )}
                      </span>
                    )}
                  </label>
                ))}
                <span className={classes.FriendsSep} />
                <label
                  className={clsx(classes.Tick, classes.StatChip, friendsOn && classes.StatChipOn)}
                  style={friendsOn ? { borderColor: FRIENDS_FILL } : undefined}
                  data-al-tip={"Where the map's tracked characters are, live"}
                >
                  <input
                    type="checkbox"
                    checked={friendsOn}
                    onChange={() => {
                      writeLS(FRIENDS_KEY, friendsOn ? '0' : '1');
                      setFriendsOn(!friendsOn);
                    }}
                  />
                  Friends
                </label>
              </div>
              {(() => {
                // bug 83 (3 Nov 2026): one Contrast and one Cutoff slider, as before. With two choices the
                // left choice's numbers sit ABOVE each slider, the right choice's UNDER it
                const sc0 = scales[0];
                // bug 172: Skyhooks alone has nothing to slide; with a second choice the sliders are that one's
                const off = !BAND_KEYS.includes(sc0.k) || scales.every(sc => NO_CUT_KEYS.includes(sc.k));
                const ends = (
                  low: (sc: (typeof scales)[number]) => string,
                  high: (sc: (typeof scales)[number]) => string,
                  sc: (typeof scales)[number],
                  i: number,
                ) => (
                  <span className={classes.DualRow}>
                    <span>
                      <span className={classes.Swatch} style={{ background: colours[i] }} /> {STAT_LABEL[sc.k]}{' '}
                      {low(sc)}
                    </span>
                    <span>{high(sc)}</span>
                  </span>
                );
                // always laid out for two, so ticking a second box changes only the map, not these controls
                // (3 Nov 2026): with one ticked, the row under the slider is there but empty
                const slider = (
                  input: JSX.Element,
                  low: (sc: (typeof scales)[number]) => string,
                  high: (sc: (typeof scales)[number]) => string,
                ) => (
                  <span className={classes.DualCol}>
                    <span style={off ? { visibility: 'hidden' } : undefined}>{ends(low, high, sc0, 0)}</span>
                    {input}
                    <span style={dual ? undefined : { visibility: 'hidden' }}>
                      {ends(low, high, dual ? scales[1] : sc0, 1)}
                    </span>
                    {many && <span>{ends(low, high, scales[2], 2)}</span>}
                    {quad && <span>{ends(low, high, scales[3], 3)}</span>}
                  </span>
                );
                // bug 220: one cut-off slider; while the other one is in use "Proportional" rests at far left and
                // "Busiest first" at far right
                const cut = (m: 'prop' | 'order', word: string, tip: string) => (
                  <label
                    className={clsx(classes.Tick, classes.ContrastBox, off && classes.ContrastOff)}
                    data-al-tip={
                      tip +
                      (dual
                        ? '\n<g>More than one ticked: the first choice above the slider, the others under it</g>'
                        : '')
                    }
                  >
                    <span className={classes.ContrastLead}>{word}</span>
                    {slider(
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={cutMode === m ? cutPos : m === 'prop' ? 0 : 100}
                        onChange={e => {
                          setCutMode(m);
                          setCutPos(Number(e.target.value));
                        }}
                        disabled={off}
                        className={clsx(classes.Slider, classes.SliderLong)}
                        style={{ accentColor: colours[0] }}
                      />,
                      () => '',
                      sc => (cutMode === m ? sc.cutoffText : m === 'prop' ? sc.cutoffLow : sc.scaleHigh),
                    )}
                  </label>
                );
                return (
                  <>
                    {cut(
                      'prop',
                      'Proportional',
                      'Systems below this number get no band\n<g>Above it the band grows with the number</g>',
                    )}
                    {cut(
                      'order',
                      'Busiest first',
                      'Systems below this number get no band\n<g>Above it every system gets a full band</g>',
                    )}
                    <button
                      type="button"
                      className={classes.ResetColours}
                      onClick={resetColours}
                      data-al-tip={'Back to the starting colours'}
                    >
                      Reset colours
                    </button>
                  </>
                );
              })()}
              {stat !== 'none' && (
                <span className={classes.Age}>
                  {shown.map((k, i) => (
                    <Fragment key={k}>
                      {i > 0 && '\n'}
                      {k !== 'assets' ? (
                        (dual ? `${STAT_LABEL[k]}: ` : '') + statAgeText(k, stats)
                      ) : assetsBusy ? (
                        <span className={classes.AssetsBusy}>Assets: reading from EVE…</span>
                      ) : (
                        <>
                          {assetsAgeText(assets.reply, assetsWho, false)}
                          {assetsTotalOn && assetsChars.length > 0 && (
                            <span className={classes.AssetsTotal} data-al-tip={grandTotalTip(assetsChars)}>
                              {' — Total: '}
                              <span className={iskMarkClass(grandTotal(assetsChars), classes)}>
                                {iskShort(grandTotal(assetsChars))}
                              </span>
                            </span>
                          )}
                        </>
                      )}
                    </Fragment>
                  ))}
                  {/* bug 99: "Refresh assets", at most once an hour per character */}
                  {/* 5 Dec 2026: on the same line as "Assets from EVE" (three lines took up too much room) */}
                  {assetsOn && assets.reply?.enabled && assetsChars.length > 0 && (
                    <>
                      <button
                        type="button"
                        className={clsx(classes.ResetColours, classes.AssetsRefresh)}
                        disabled={assets.pending || assetsRefresh.ready.length === 0}
                        onClick={() => assets.refresh(assetsRefresh.ready)}
                        data-al-tip={'Reads your assets from EVE again\n<g>Once an hour at most</g>'}
                      >
                        {assets.pending ? (
                          <span className={classes.AssetsBusy}>Reading assets…</span>
                        ) : assetsRefresh.ready.length === 0 && assetsRefresh.nextText ? (
                          `Next refresh possible at ${assetsRefresh.nextText}`
                        ) : (
                          'Refresh assets'
                        )}
                      </button>
                      <label
                        className={clsx(classes.Tick, classes.AssetsTotalTick)}
                        data-al-tip={
                          'Shows the total value of all your assets\n<g>Untick it when you share your screen</g>'
                        }
                      >
                        <input
                          type="checkbox"
                          checked={assetsTotalOn}
                          onChange={e => setAssetsTotalOn(e.target.checked)}
                        />
                        Show total
                      </label>
                    </>
                  )}
                </span>
              )}
              {/* the target score's mixer, while Target score is ticked or a jump range is shown: to the right of
                  the box, level with its top */}
              {(picks.includes('target') || jumpRange.active) && (
                <AllianceTargetMix dark={menuIfs.theme === AvailableThemes.allianceDark} />
              )}
            </div>
          </div>
        </div>
      </div>
      {message && <div className={classes.Msg}>{message}</div>}
      <ContextMenu
        className={clsx('min-w-[200px]', classes.Menu)}
        model={menuItems}
        ref={menuRef}
        appendTo={document.body}
      />

      {!message && view && (
        <div
          ref={viewFrame}
          className={classes.SvgFrame}
          style={quickOn ? { inset: -QUICK_PAD, transformOrigin: `${QUICK_PAD}px ${QUICK_PAD}px` } : undefined}
        >
          <svg className={classes.Svg} width="100%" height="100%">
            <defs>
              {/* bug 89: the storm swirl stays inside the box's rounded edge */}
              <clipPath id="alStormClip">
                <rect width={W} height={H} rx={5} />
              </clipPath>
              {/* 24 Dec 2026: the moving stripes exist only while a ping or rally is shown. Kept in the svg all the
                  time, their never-ending animation made Chrome draw the whole region map again at every frame */}
              {(pingDraw.boxes.size > 0 || pingDraw.cards.size > 0) && (
                <>
                  {/* region map pings: the wormhole map's rally stripes, standing still (nothing here moves: a moving
                      part made the whole region map be drawn again at every frame) */}
                  <pattern
                    id="alRegionPingStripes"
                    width={21}
                    height={21}
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <g>
                      <rect x={0} y={0} width={8} height={21} fill="rgba(34, 197, 94, 0.32)" />
                      <rect x={-21} y={0} width={8} height={21} fill="rgba(34, 197, 94, 0.32)" />
                    </g>
                  </pattern>
                  {/* Wanderer's rally shown here (bug list, 29 Oct 2026): green like every rally since 29 Oct 2026 */}
                  <pattern
                    id="alRegionRallyStripes"
                    width={21}
                    height={21}
                    patternUnits="userSpaceOnUse"
                    patternTransform="rotate(45)"
                  >
                    <g>
                      <rect x={0} y={0} width={8} height={21} fill="rgba(34, 197, 94, 0.32)" />
                      <rect x={-21} y={0} width={8} height={21} fill="rgba(34, 197, 94, 0.32)" />
                    </g>
                  </pattern>
                </>
              )}
            </defs>
            <g
              ref={viewG}
              transform={`translate(${view.x + (quickOn ? QUICK_PAD : 0)},${view.y + (quickOn ? QUICK_PAD : 0)}) scale(${view.k})`}
            >
              {zones.map(z => {
                // bug 21 (31 Oct 2026): an opaque background-coloured copy first, so where zones overlap the
                // later zone covers the earlier one with a clean edge instead of the two tints mixing
                const rects = z.nodes.map(({ n, d }) => <path key={n.id} d={d} />);
                return (
                  <g key={z.region}>
                    <g className={classes.ZoneBase}>{rects}</g>
                    <g className={classes.Zone} style={{ fill: z.colour }}>
                      {rects}
                    </g>
                  </g>
                );
              })}
              {/* the radar rings of new kills: under the bands, the gate lines and the systems */}
              <KillRingsLayer nodes={nodes} />
              {/* region map pings: three still circles round the spot, UNDER the gate lines and the systems */}
              {pingDraw.marks.map(m => {
                const R = (m.gate ? 70 : m.own.startsWith('card:') ? 90 : 110) * u;
                return (
                  <g key={`pc${m.key}`} className={classes.PingMark}>
                    {[0, 1, 2].map(i => (
                      <circle
                        key={i}
                        className={classes.PingRingStill}
                        style={{ opacity: 0.85 - i * 0.25 }}
                        cx={m.sx}
                        cy={m.sy}
                        r={R * (0.6 + i * 0.2)}
                        strokeWidth={5 * u}
                      />
                    ))}
                  </g>
                );
              })}
              {/* the amber "busy" bands: under the gate lines (and so under the feet too) — 31 Oct 2026 */}
              {nodes.map(n => {
                const pingGap = pingDraw.boxes.has(n.id) ? 6 : 0;
                // layout editor "Additional info maxed" (9 Nov 2026): every box drawn with the widest band
                const maxed = layoutEditing && getInfoMaxed();
                // bug 83: two choices = the band split down the middle; left half = first choice, right half = second
                // 12 Dec 2026: three choices = the band split in thirds by a Y shape (its arms run from the middle to
                // the two top corners, its stem to the bottom middle): first = left, second = top, third = right
                return (
                  <Fragment key={`band${n.id}`}>
                    {(maxed && !scales.length ? [null] : scales).map((sc, i) => {
                      const band = maxed || !sc ? BAND_MAX : BAND_MAX * sc.bandT(valueOf(n.id, sc.k));
                      if (!(band > 0.05)) return null;
                      const b = band + pingGap;
                      const x0 = n.x - drawW(n) / 2 - b;
                      const x1 = n.x + drawW(n) / 2 + b;
                      const y0 = n.y - drawH(n) / 2 - b;
                      const y1 = n.y + drawH(n) / 2 + b;
                      const r = 5 + b;
                      // bug 172: a Skyhook band is green (open now) or blue (opens soon), whatever side it is on
                      const hk = sc?.k === 'skyhooks' ? skyhooks.bySys.get(n.id) : undefined;
                      const fill = hk ? skyhookInfo(hk, skyhooks.now).colour : (colours[i] ?? '#f59e0b');
                      if (!dual)
                        return (
                          <rect
                            key={sc?.k ?? 'max'}
                            className={classes.Band}
                            x={x0}
                            y={y0}
                            width={x1 - x0}
                            height={y1 - y0}
                            rx={r}
                            style={{ fill }}
                          />
                        );
                      if (many)
                        return (
                          <rect
                            key={sc?.k ?? i}
                            className={classes.Band}
                            x={x0}
                            y={y0}
                            width={x1 - x0}
                            height={y1 - y0}
                            rx={r}
                            style={{ fill, clipPath: (quad ? X_QUARTERS : Y_THIRDS)[i] }}
                          />
                        );
                      const d =
                        i === 0
                          ? `M${n.x},${y0}H${x0 + r}A${r},${r} 0 0 0 ${x0},${y0 + r}V${y1 - r}A${r},${r} 0 0 0 ${x0 + r},${y1}H${n.x}Z`
                          : `M${n.x},${y0}H${x1 - r}A${r},${r} 0 0 1 ${x1},${y0 + r}V${y1 - r}A${r},${r} 0 0 1 ${x1 - r},${y1}H${n.x}Z`;
                      return <path key={sc?.k ?? i} className={classes.Band} d={d} style={{ fill }} />;
                    })}
                  </Fragment>
                );
              })}
              {/* bug 92 (4 Nov 2026): a soft swirl round the OUTSIDE of every box in a storm, behind the boxes */}
              {/* bug 103 (7 Nov 2026): drawn BEFORE the gate lines, so the swirls never cover them */}
              {storms.on &&
                nodes.map(n => {
                  if (n.hub) return null;
                  const h = storms.hitsFor(n.id);
                  if (!h.length) return null;
                  return (
                    <image
                      key={`storm${n.id}`}
                      href={stormHaloUrl(h[0].storm.type, h[0].strong)}
                      x={n.x - W / 2 - 70}
                      y={n.y - H / 2 - 60}
                      width={W + 140}
                      height={H + 120}
                      preserveAspectRatio="none"
                      pointerEvents="none"
                    />
                  );
                })}
              {routeDraw?.lines.map(l => routeBand(`band${l.key}`, l.kind, pathD(l.pts ?? [l.a, l.b]), l.vis))}
              {links.map(l => {
                // from foot to foot (the middle of each half-circle); boxes touching = no feet = centre to centre
                const fa = dotBy.get(`${l.a.id}>${l.b.id}`);
                const fb = dotBy.get(`${l.b.id}>${l.a.id}`);
                const a = fa && fb ? footMid(fa) : l.a;
                const b = fa && fb ? footMid(fb) : l.b;
                const r = bends.get(`${l.a.id}-${l.b.id}`);
                if (r?.bent)
                  return (
                    <path
                      key={`${l.a.id}-${l.b.id}`}
                      className={clsx(classes.Gate, l.cross && classes.Cross)}
                      style={{ fill: 'none', strokeWidth: gateW }}
                      d={pathD([a, ...offFeet(visible(r.pts, boxOf(l.a), boxOf(l.b)), l.a, l.b), b])}
                    />
                  );
                return (
                  <line
                    key={`${l.a.id}-${l.b.id}`}
                    className={clsx(classes.Gate, l.cross && classes.Cross)}
                    style={{ strokeWidth: gateW }}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                  />
                );
              })}
              {/* bugs 74–76 (2 Nov 2026): the hub view's lines, like the wormhole map's connections — a foot at
                both ends, bent round the boxes, purple under 4 hours left (pink under 1), and a label in the middle:
                the signature IN Thera/Turnur, the size letter (wormhole map colours) and the hours left */}
              {hub &&
                hubLinks.map(({ a: c, b: n }) => {
                  const r = bends.get(`${c.id}-${n.id}`);
                  const fa = dotBy.get(`${c.id}>${n.id}`);
                  const fb = dotBy.get(`${n.id}>${c.id}`);
                  const pa = fa ? footMid(fa) : c;
                  const pb = fb ? footMid(fb) : n;
                  const pts = [pa, ...(r ? offFeet(visible(r.pts, boxOf(c), boxOf(n)), c, n) : []), pb];
                  const holes = n.hub?.holes ?? [];
                  const h0 = holes[0];
                  const hl = h0 ? hoursLeft(h0, nowMs) : null;
                  const life =
                    hl != null && hl < 1 ? classes.HubLife1 : hl != null && hl < 4 ? classes.HubLife4 : undefined;
                  // bug 82 follow-up (4 Nov 2026): the signature in Thera/Turnur at the Thera end, the far
                  // system's signature at the far end, the size box + time badge between them. Measured: the Thera
                  // signature right at Thera's box crowds the neighbouring lines' signatures, so it sits 30% along
                  // the line (with the boxes spread 25% further, nothing on one line touches for 5-45 holes)
                  const m = pathMiddle(pts);
                  const hubSig = holes.length > 1 ? `${holes.length} holes` : (h0?.hub_sig ?? '');
                  const farSig = holes.length > 1 ? '' : (h0?.other_sig ?? '');
                  const letter = shipLetter(h0);
                  const tb = timeBadge(hl);
                  const sigW = (t: string) => (t ? t.length * 6.7 + 8 : 0);
                  const hw = sigW(hubSig);
                  const fw = sigW(farSig);
                  const bw = letter.t.length * 7.5 + 8;
                  const tw = tb ? tb.t.length * 6.7 + 8 : 0;
                  const rad = (m.angle * Math.PI) / 180;
                  const ax = Math.abs(Math.cos(rad));
                  const ay = Math.abs(Math.sin(rad));
                  // how far along the line two pieces must be apart so their boxes (14 tall) don't touch
                  const apart = (w1: number, w2: number) =>
                    Math.min(ax > 0.01 ? ((w1 + w2) / 2 + 4) / ax : 1e9, ay > 0.01 ? 18 / ay : 1e9);
                  const len = pts.length > 1 ? pathLen(pts) : 0;
                  // how far from a box (the line's end) a piece w wide must be so it doesn't touch that box
                  const endAngle = (fromEnd: boolean) => {
                    const p0 = pointAlong(pts, fromEnd ? len : 0);
                    const p1 = pointAlong(pts, fromEnd ? len - 20 : 20);
                    const d = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
                    return { ex: Math.abs(p1.x - p0.x) / d, ey: Math.abs(p1.y - p0.y) / d };
                  };
                  const clear = (w: number, fromEnd: boolean) => {
                    const { ex, ey } = endAngle(fromEnd);
                    return Math.min(ex > 0.01 ? (w / 2 + 6) / ex : 1e9, ey > 0.01 ? 14 / ey : 1e9);
                  };
                  const hubD = Math.max(clear(Math.max(hw, 40), false), 0.3 * len);
                  const farD = len - clear(Math.max(fw, 40), true);
                  const mid = (hubD + farD) / 2;
                  const gap = tb ? apart(bw, tw) / 2 : 0;
                  const hp = hubSig ? pointAlong(pts, hubD) : null;
                  const fp = farSig ? pointAlong(pts, farD) : null;
                  const zp = pointAlong(pts, mid - gap);
                  const tp = tb ? pointAlong(pts, mid + gap) : null;
                  // bug 98: this hole is on the route — red / blue line + arrow pointing the way the route goes
                  const rd = routeDraw?.hubRoute.get(n.id);
                  const sigLabel = (p: BendPt, t: string, w: number) => (
                    <>
                      <rect className={classes.HubLabelBack} x={p.x - w / 2} y={p.y - 8} width={w} height={16} rx={4} />
                      <text className={classes.HubLabelText} x={p.x} y={p.y + 4} textAnchor="middle">
                        {t}
                      </text>
                    </>
                  );
                  return (
                    <g key={`hubl${n.id}`} data-al-tip={hubHoleTip(n)}>
                      {rd && routeBand('band', routeDraw?.kind ?? 'red', pathD(pts), pts, rd === 'in')}
                      <path className={classes.HubHit} d={pathD(pts)} />
                      <path className={clsx(classes.HubLine, life)} d={pathD(pts)} />
                      <g className={classes.HubLabel}>
                        {hp && sigLabel(hp, hubSig, hw)}
                        {fp && sigLabel(fp, farSig, fw)}
                        <rect
                          x={zp.x - bw / 2}
                          y={zp.y - 7}
                          width={bw}
                          height={14}
                          rx={3}
                          style={{ fill: letter.bg }}
                        />
                        <text
                          className={classes.HubLabelSize}
                          x={zp.x}
                          y={zp.y + 4}
                          textAnchor="middle"
                          style={{ fill: letter.fg }}
                        >
                          {letter.t}
                        </text>
                        {tp && tb && (
                          <>
                            <rect
                              x={tp.x - tw / 2}
                              y={tp.y - 7}
                              width={tw}
                              height={14}
                              rx={3}
                              style={{ fill: tb.bg }}
                            />
                            <text
                              className={classes.HubLabelSize}
                              x={tp.x}
                              y={tp.y + 4}
                              textAnchor="middle"
                              style={{ fill: '#0d1117' }}
                            >
                              {tb.t}
                            </text>
                          </>
                        )}
                      </g>
                    </g>
                  );
                })}
              {whCards.map(c => {
                const r = bends.get(`whl${c.key}`);
                const d = r?.bent ? pathD(r.pts) : `M${c.k.x} ${c.k.y}L${c.x} ${c.y}`;
                const cls = clsx(
                  classes.WhLink,
                  c.life === 'h4' && classes.WhLife4h,
                  c.life === 'h1' && classes.WhLife1h,
                  c.life === 'immq' && classes.WhLifeImm,
                  c.life === 'over' && classes.WhLifeOver,
                );
                return (
                  <g key={`whl${c.key}`}>
                    <path className={cls} style={{ fill: 'none' }} d={d} />
                    {c.life === 'immq' && <path className={classes.WhLifeImmBars} style={{ fill: 'none' }} d={d} />}
                  </g>
                );
              })}
              {/* blips (job R): a still purple border round the box, behind it (26 Dec 2026: no splash) */}
              {nodes.map(n => {
                const b = blips.bySystem.get(n.id);
                if (!b) return null;
                return (
                  <g
                    key={`blip${n.id}`}
                    className={clsx(classes.Blip, b.fading && classes.BlipFade)}
                    transform={`translate(${n.x},${n.y})`}
                  >
                    {b.items.map(it => (
                      <rect
                        key={it.key}
                        className={classes.BlipGlow}
                        x={-drawW(n) / 2 - 22}
                        y={-drawH(n) / 2 - 22}
                        width={drawW(n) + 44}
                        height={drawH(n) + 44}
                        rx={24}
                      />
                    ))}
                  </g>
                );
              })}
              {nodes.map(n => {
                if (n.hub) return hubBox(n); // bug 19: the Thera / Turnur view
                const kind = secKind(n.sec);
                const sec = secShown(n.sec).toFixed(1);
                const rName = data?.regions[String(n.region)] ?? '';
                const focus = n.id === focusId;
                const kills = stats?.kills[n.id] ?? [0, 0];
                const killsN = kills[0] + kills[1];
                const names = pilots[n.id] ?? [];
                const sHits = storms.hitsFor(n.id); // bug 89
                const hooks = skyhooks.bySys.get(n.id); // bug 172
                const v = valueOf(n.id, stat);
                const pinged = pingDraw.boxes.has(n.id);
                // on the route: the box border itself turns red / blue, thicker (19 Oct 2026: no dotted rings)
                const onRoute = ROUTE_EDGE && routeDraw?.on.has(n.id) ? routeDraw.kind : null;
                const routeW = onRoute ? Math.min(3.5 * u, 4) : 0; // max 4: the text starts 5 in from the box edge, never covered
                // bug 99 (5 Nov 2026): with Assets ticked, the hover is about assets only: no jumps, rats, kills,
                // friends; the region in brackets after the security number (in its colour) to save a line
                const assetsTitle = assetsWho
                  ? ((assets.reply?.characters ?? []).find(c => c.eve_id === assetsWho)?.name ?? 'Your character')
                  : 'All characters';
                const lines = [
                  ...(assetsOn ? [] : [`Jumps ${valueOf(n.id, 'jumps')}`]),
                  ...(assetsOn
                    ? assetTipLines(assetsBySys.get(n.id), assetsTitle, !!assetsWho)
                    : [
                        `Rats ${valueOf(n.id, 'rats')}`,
                        ...(picks.includes('target') || jumpRange.active
                          ? [`Target score ${valueOf(n.id, 'target')}`]
                          : []),
                        `Kills ${killsN}` + (killsN ? ` (ships ${kills[0]}, pods ${kills[1]})` : ''),
                        names.length ? `Friends: <b>${names.join(', ')}</b>` : 'Friends 0',
                      ]),
                  ...sHits.map(stormLine), // bug 89
                  ...(hooks ? [skyhookTip(hooks, skyhooks.now)] : []), // bug 172: planet, kind, window times
                  // bug 82: each public Thera / Turnur hole shown from this system: its signature here + time left
                  // Turnur's own box: the signature IN Turnur of each public hole, and where it leads
                  ...(n.id === TURNUR_ID ? publicHoles.filter(h => h.hub === n.id) : []).map(
                    h => `Sig <y>${h.hub_sig || '?'}</y> to ${sigTo(sysName(h.other))}${leftWord(hoursLeft(h, nowMs))}`,
                  ),
                  ...(publicByK.get(n.id) ?? []).map(h => {
                    const left = leftWord(hoursLeft(h, nowMs));
                    const home = whCards.some(c => !c.public && c.k.id === n.id && c.otherId === h.hub && c.toHome);
                    return `Sig <y>${h.other_sig || '?'}</y> to ${sigTo(hubName(h.hub))}${left}${home ? homeChainLine(hubName(h.hub)) : ''}`;
                  }),
                  // bug 221: each wormhole on our map from this system: its signature here, when known
                  // (not a second time when the line above already has that signature)
                  ...whCards
                    .filter(c => !c.public && c.k.id === n.id && c.kSig)
                    .filter(c => !(publicByK.get(n.id) ?? []).some(h => h.hub === c.otherId && h.other_sig))
                    .map(c => `Sig ${c.kSig}`),
                ].join('\n');
                const head = `<y>${n.name}</y> <${kind}>${sec}</${kind}> ${rName}`;
                const tip =
                  (n.outside
                    ? `${head}\n${lines}\n<g>Opens the ${rName} map</g>`
                    : `${head}\n${lines}` + (focus ? '\n<g>The map was opened on this system</g>' : '')) +
                  '\n<g>Right-click to show route here, or to set a rally here</g>';
                // the chosen info: the NUMBER big, its word small after it, so it fits beside "Kills N"
                // (bug 23, 31 Oct 2026); [text, true = the number]. Bug 83: with two choices, the first on the
                // left and the second on the right (in place of the small "Kills N"), kills as one number
                // bug 172: "47m left" (green, open now) or "in 40m" (blue, opens soon); nothing when there is none
                const sky = hooks && skyhooksOn ? skyhookInfo(hooks, skyhooks.now) : null;
                const skyInfo: [string, boolean, string?][] = !sky
                  ? []
                  : sky.open
                    ? [
                        [sky.time, true, classes.SkyOpen],
                        [` left${sky.more}`, false],
                      ]
                    : [
                        ['in ', false],
                        [sky.time, true, classes.SkySoon],
                        [sky.more, false],
                      ];
                const infoOf = (k: StatKey): [string, boolean, string?][] =>
                  k === 'none' || k === 'sov'
                    ? []
                    : k === 'skyhooks'
                      ? skyInfo // bug 172
                      : k === 'assets'
                        ? [
                            // bug 99: billions cyan, millions green (5 Nov 2026)
                            [
                              iskShort(valueOf(n.id, k)),
                              true,
                              { b: classes.IskB, m: classes.IskM, '': undefined }[iskTier(valueOf(n.id, k))],
                            ],
                            [quad ? ' A' : ' assets', false],
                          ]
                        : k === 'kills'
                          ? dual
                            ? [
                                [String(killsN), true],
                                [friendsOn || many ? ' K' : ' kills', false],
                              ]
                            : [
                                [String(kills[0]), true],
                                [' ships ', false],
                                [String(kills[1]), true],
                                [' pods', false],
                              ]
                          : [
                              [String(valueOf(n.id, k)), true],
                              [
                                ` ${((friendsOn || many) && SHORT_WORD[k]) || (k === 'target' ? 'target' : STAT_LABEL[k].toLowerCase())}`,
                                false,
                              ],
                            ];
                const left = infoOf(stat);
                // four choices: smaller numbers along the second line, in the order left, top, bottom, right
                const quadRow = quad
                  ? (() => {
                      const ks = [shown[0], shown[1], shown[3], shown[2]];
                      const ps = ks.map(infoOf);
                      const ws = ps.map(p => p.reduce((t, [s, num]) => t + s.length * (num ? 8.4 : 5.2), 0));
                      const gap = Math.max(2, (W - 16 - ws.reduce((a, b) => a + b, 0)) / 3);
                      let x = 8;
                      return ks.map((k, i) => {
                        const q = { k, parts: ps[i], x };
                        x += ws[i] + gap;
                        return q;
                      });
                    })()
                  : [];
                const openKills = (e: ReactMouseEvent) => {
                  e.stopPropagation();
                  if (moved.current) return;
                  window.open(zkillUrl(n.id), '_blank', 'noopener');
                };
                const killsTip = `Opens zKillboard for ${n.name}\n<g>${killsN} player kills in the last hour</g>`;
                const killsAttrs = killsListAttrs(
                  killsN > 0 && stats?.kills_source === 'zkb',
                  [[n.id, n.name]],
                  killsN,
                );
                const infoSpans = (parts: [string, boolean, string?][], k: StatKey) =>
                  parts.map(([t, num, cls], i) =>
                    dual && k === 'kills' && num ? (
                      <tspan
                        key={i}
                        className={clsx(classes.KillsLink, killsN > 0 && classes.KillsSome)}
                        data-al-tip={killsTip}
                        {...killsAttrs}
                        onClick={openKills}
                      >
                        {t}
                      </tspan>
                    ) : (
                      <tspan key={i} className={num ? cls : classes.StatWord}>
                        {t}
                      </tspan>
                    ),
                  );
                return (
                  <g
                    key={n.id}
                    className={clsx(
                      classes.Node,
                      classes[kind],
                      classes.TrueSec,
                      n.outside && classes.Outside,
                      jumpBox === n.id && classes.Solid,
                    )}
                    style={trueSecStyle(n.sec)}
                    transform={`translate(${n.x - W / 2},${n.y - H / 2})`}
                    data-al-tip={
                      tip +
                      (avoidSet.has(n.id) ? '\n<o>Your route avoids this system</o>' : '') +
                      jumpRange.tip(n.id) +
                      (wpNo.has(n.id) ? `\n<o>Waypoint ${wpNo.get(n.id)} of your route</o>` : '') +
                      (wpEnd === n.id ? '\n<o>Destination of your route</o>' : '')
                    }
                    data-al-pingbox={pinged ? n.id : undefined}
                    onContextMenu={e => openMenu(e, n)}
                    onClick={e => {
                      if (!moved.current && e.shiftKey) {
                        blips.send(n.id); // blip (job R) instead of anything else
                        return;
                      }
                      if (!moved.current && n.outside) {
                        if (jumpEnd.current) return; // a gate jump is already running (bug 14)
                        endMyArea();
                        setPing(null);
                        rememberRegion(String(n.region));
                        gateJump(n);
                      }
                    }}
                  >
                    {/* pinged: a green outline just OUTSIDE the box edge, as well as every other outline (
                      29 Oct 2026 — not instead of them; the amber band moves out by pingGap to make room) */}
                    {pinged && (
                      <rect
                        className={clsx(classes.PingOutline, pingDraw.rallyOnly.has(n.id) && classes.RallyOutline)}
                        x={-4}
                        y={-4}
                        width={W + 8}
                        height={H + 8}
                        rx={9}
                      />
                    )}
                    <rect className={classes.Box} width={W} height={H} rx={5} />
                    {/* 8 Dec 2026: on the avoid list: a big no-entry sign on the system (was: yellow dashes) */}
                    {avoidSet.has(n.id) && <NoEntrySign w={W} h={H} />}
                    {jumpRange.active && (jumpRange.originId === n.id || jumpRange.inRange.has(n.id)) && (
                      <JumpRangeSign w={W} h={H} origin={jumpRange.originId === n.id} id={n.id} />
                    )}
                    {wpNo.has(n.id) && <WaypointSign w={W} h={H} n={wpNo.get(n.id)!} />}
                    {wpEnd === n.id && !wpNo.has(n.id) && <WaypointSign w={W} h={H} n="D" />}
                    {/* bug 89: a faint swirl in the storm's colour behind the text (strong storm = stronger) */}
                    {sHits.length > 0 && (
                      <image
                        href={stormSwirlUrl(sHits[0].storm.type, sHits[0].strong)}
                        width={W}
                        height={H}
                        preserveAspectRatio="none"
                        clipPath="url(#alStormClip)"
                        pointerEvents="none"
                      />
                    )}
                    {pinged && (
                      <rect
                        className={classes.PingStripes}
                        width={W}
                        height={H}
                        rx={5}
                        fill={pingDraw.rallyOnly.has(n.id) ? 'url(#alRegionRallyStripes)' : 'url(#alRegionPingStripes)'}
                      />
                    )}
                    {/* on the route: a red / blue border drawn INSIDE the box edge, so the amber band keeps exactly
                      its place and size (19 Oct 2026: a band reaching further out looks busier) */}
                    {onRoute && (
                      <rect
                        className={clsx(classes.RouteLine, onRoute === 'red' ? classes.RouteRed : classes.RouteBlue)}
                        x={routeW / 2}
                        y={routeW / 2}
                        width={W - routeW}
                        height={H - routeW}
                        rx={Math.max(1, 5 - routeW / 2)}
                        style={{ strokeWidth: routeW }}
                      />
                    )}
                    {/* bigger name, easier to read zoomed out (31 Oct 2026) */}
                    <text className={clsx(classes.Name, classes.NameBig)} x={8} y={21 + TDY}>
                      {short(n.name, 11)}
                    </text>
                    <text className={classes.Sec} x={W - 8} y={21 + TDY} textAnchor="end">
                      {sec}
                    </text>
                    {/* bug 23 (31 Oct 2026): ONE chosen info, bigger, on the left; "Kills N" small on the right */}
                    {!quad && (
                      <text className={clsx(classes.StatBig, v === 0 && classes.Zero)} x={8} y={INFO_Y}>
                        {infoSpans(left, stat)}
                      </text>
                    )}
                    {friendsOn &&
                      names.length > 0 &&
                      friendsMark(
                        friendRows[n.id] ?? [],
                        many
                          ? W / 2
                          : friendsX(
                              stat === 'sov' && kind === 'ns' && stats?.sov?.[n.id] ? 100 : 8 + infoWidth(left),
                              dual ? W - 8 - infoWidth(infoOf(shown[1])) : W - 8 - (6 + String(killsN).length) * 7.3,
                              W,
                              friendsR(names.length),
                            ),
                        many ? H + friendsR(names.length) - 5 : friendsY(INFO_Y - 1, names.length),
                        classes,
                        friendsMenu,
                      )}
                    {triple && (
                      // three choices: the second one in the middle of the line
                      <text
                        className={clsx(classes.StatBig, valueOf(n.id, shown[1]) === 0 && classes.Zero)}
                        x={W / 2}
                        y={INFO_Y}
                        textAnchor="middle"
                      >
                        {infoSpans(infoOf(shown[1]), shown[1])}
                      </text>
                    )}
                    {quad ? (
                      quadRow.map(q => (
                        <text
                          key={q.k}
                          className={clsx(classes.StatBig, classes.StatQuad, valueOf(n.id, q.k) === 0 && classes.Zero)}
                          x={q.x}
                          y={INFO_Y}
                        >
                          {infoSpans(q.parts, q.k)}
                        </text>
                      ))
                    ) : dual ? (
                      // bug 83: the second choice on the right, the same size as the first
                      <text
                        className={clsx(classes.StatBig, valueOf(n.id, shown[shown.length - 1]) === 0 && classes.Zero)}
                        x={W - 8}
                        y={INFO_Y}
                        textAnchor="end"
                      >
                        {infoSpans(infoOf(shown[shown.length - 1]), shown[shown.length - 1])}
                      </text>
                    ) : (
                      <text className={classes.Stat} x={W - 8} y={INFO_Y} textAnchor="end">
                        {'Kills '}
                        <tspan
                          className={clsx(classes.KillsLink, killsN > 0 && classes.KillsSome)}
                          data-al-tip={killsTip}
                          {...killsAttrs}
                          onClick={openKills}
                        >
                          {killsN}
                        </tspan>
                      </text>
                    )}
                    {stat === 'sov' &&
                      kind === 'ns' &&
                      (() => {
                        // bug 23: the holder's logo + ticker in the info spot on the left (no square round the logo)
                        const sv = stats?.sov?.[n.id];
                        const ow = sv ? stats?.sov_owners?.[sv.o] : undefined;
                        if (!sv || !ow) return null;
                        const npc = sv.o.startsWith('f');
                        const oid = sv.o.slice(1);
                        const name = ow.n ?? (npc ? 'NPC faction' : 'Unknown alliance');
                        // only logo + ticker on the box; the name is in the hover tip. NPC: "(NPC)" (31 Oct 2026)
                        const label = npc ? '(NPC)' : ow.t ? `[${ow.t}]` : '';
                        const here = n.outside ? 0 : (sovHere[sv.o] ?? 0);
                        const sTip = [
                          `${name}${ow.t ? ` [${ow.t}]` : ''}${npc ? ' (NPC)' : ''}`,
                          `<g>Holds ${ow.c} system${ow.c === 1 ? '' : 's'} in all of EVE${here ? `, ${here} in this region` : ''}</g>`,
                          ...(ow.ex ? [`<g>Executor: ${ow.ex}</g>`] : []),
                          ...(sv.h ? [`<g>Holding corporation here: ${sv.h}</g>`] : []),
                          ...(ow.fd ? [`<g>Founded: ${ow.fd}</g>`] : []),
                        ].join('\n');
                        return (
                          <g className={classes.Sov} data-al-tip={sTip}>
                            {/* a borderless square behind the logo, so a see-through logo doesn't blend into the box colour */}
                            <rect className={classes.SovBack} x={5} y={24} width={34} height={34} rx={3} />
                            <image
                              href={`https://images.evetech.net/${npc ? 'corporations' : 'alliances'}/${oid}/logo?size=64`}
                              x={6}
                              y={25}
                              width={32}
                              height={32}
                            />
                            <text className={classes.SovText} x={45} y={INFO_Y}>
                              {label}
                            </text>
                          </g>
                        );
                      })()}
                    {/* bugs 89-91 (4 Nov 2026): ONE storm cloud inside the box, between the name and the sec number
                      (or the friends icon), a bit down so it can be bigger; above it, on the box's top edge, one word
                      per storm ("No cloak" in red for Electrical, else the type). Measured 4 Nov: 18 px names end at
                      x 81-104, the sec number starts at 130, the second line's big text starts at y 29. The box
                      itself doesn't move or grow. */}
                    {sHits.length > 0 &&
                      (() => {
                        const pills = stormPills(sHits);
                        const shown = short(n.name, 11);
                        const nameEnd = 8 + [...shown].reduce((t, ch) => t + (/[a-z]/.test(ch) ? 9.5 : 13.5), 0);
                        const rightStart = W - 8 - 8 * sec.length;
                        const iw = Math.max(18, Math.min(28, rightStart - nameEnd - 6));
                        const ih = iw * (30 / 32);
                        const cx = Math.max(iw / 2 + 4, Math.min(W - iw / 2 - 4, (nameEnd + rightStart) / 2));
                        const widths = pills.map(p => p.text.length * 7.4 + 12);
                        const total = widths.reduce((t, w) => t + w, 0) + 3 * (pills.length - 1);
                        let px = Math.max(2, Math.min(W - 2 - total, cx - total / 2));
                        return (
                          <g className={classes.StormMark} data-al-tip={stormTip(sHits)}>
                            <AllianceStormIcon
                              type={sHits[0].storm.type}
                              strong={sHits[0].strong}
                              x={cx - iw / 2}
                              y={29 - ih}
                              width={iw}
                              height={ih}
                            />
                            {pills.map((p, i) => {
                              const x = px;
                              px += widths[i] + 3;
                              return (
                                <g key={p.text} opacity={p.weak ? 0.75 : 1}>
                                  <rect x={x} y={-13} width={widths[i]} height={18} rx={5} fill={p.bg} />
                                  <text className={classes.StormPill} x={x + widths[i] / 2} y={0.6} textAnchor="middle">
                                    {p.text}
                                  </text>
                                </g>
                              );
                            })}
                          </g>
                        );
                      })()}
                    {n.outside && (
                      <text className={classes.RegionName} x={4} y={-7}>
                        {short(rName, 22)}
                      </text>
                    )}
                    {/* bug 47 (1 Nov 2026): arriving from the wormhole map, the real card's copy fades out */}
                    {entryCard?.id === n.id && (
                      <foreignObject
                        ref={entryCardEl}
                        x={0}
                        y={0}
                        width={W}
                        height={H}
                        style={{ opacity: jumpFade.current.card, pointerEvents: 'none' }}
                      >
                        <RealCardCopy look={entryCard.look} w={W} h={H} />
                      </foreignObject>
                    )}
                  </g>
                );
              })}
              {(grow
                ? [...whCards.filter(x => x.key !== grow.key), ...whCards.filter(x => x.key === grow.key)]
                : whCards
              ).map(c => {
                const drawCard = (f: number) => {
                  const [vx, vy] = SIDE_VEC[c.side];
                  // bug 26: the growing card is drawn last (on top) and wider
                  // round 2: a public (Thera/Turnur) card grows into the bigger middle box of the hub view
                  // a card for Thera grows into the Thera view's bigger middle box; any other into a normal box
                  const toHubBox = c.otherId === THERA_ID;
                  const cardW = grow?.key === c.key ? CARD_W + ((toHubBox ? CW : W) - CARD_W) * f : CARD_W;
                  const cardH = grow?.key === c.key && toHubBox ? CARD_H + (CH - CARD_H) * f : CARD_H;
                  // short dotted stubs out of the far side: the chain goes on (one per other connection)
                  const ex = c.x + (vx * cardW) / 2;
                  const ey = c.y + (vy * cardH) / 2;
                  const ns = Math.min(c.stubs, MAX_STUBS);
                  const x0 = c.x - cardW / 2;
                  const y0 = c.y - cardH / 2;
                  return (
                    <g
                      key={`whc${c.key}`}
                      className={clsx(classes.WhCard, c.kspace && c.kind && classes[c.kind])}
                      data-al-tip={c.tip}
                      data-al-pingbox={pingDraw.cards.has(c.key) ? `card:${c.key}` : undefined}
                      // bug 38 (1 Nov 2026): left-click goes there again (wormhole map / Thera view), like a
                      // neighbour region's box; the right-click menu keeps the same item
                      onClick={e => {
                        if (moved.current || e.shiftKey) return; // the end of a drag / a blip try
                        // a card for a k-space system that has a region map (public or from our wormhole map): that
                        // map, with the same jump as clicking a neighbour region's box. The wormhole map is a
                        // right-click row for the ones from our own map
                        const r = c.kspace ? data?.systems[c.otherId]?.[2] : undefined;
                        if (r != null && data?.layouts[String(r)]) {
                          if (jumpEnd.current) return;
                          endMyArea();
                          setPing(null);
                          rememberRegion(String(r));
                          gateJump({ id: c.otherId, x: c.x, y: c.y }, null, c.key);
                        } else if (c.fromHub)
                          return; // a wormhole system behind a public hole: nothing to open
                        else if (c.public && !hubOnWhMap(c)) goToHub(c.otherId, c, c.key);
                        else goToWhMap(c);
                      }}
                      // (was: no click — going back to the wormhole map is a right-click item, 29 Oct 2026): going back to the wormhole map is a right-click item (29 Oct 2026);
                      // only the card's own system in the menu — the k-space part is on the k-space box itself (bug list)
                      // 3 Dec 2026: the two route rows too, with the half system's own system as the destination
                      onContextMenu={e =>
                        openMenu(
                          e,
                          {
                            id: c.otherId,
                            name: c.fromHub
                              ? c.kspace
                                ? sysName(c.otherId)
                                : c.bottom
                              : c.public
                                ? hubName(c.otherId)
                                : sysName(c.otherId),
                          },
                          false,
                          c.fromHub
                            ? [
                                nameItem(c.kspace ? sysName(c.otherId) : c.bottom),
                                { label: 'From EVE Scout, not on our wormhole map', disabled: true },
                              ]
                            : c.public
                              ? [
                                  ...(hubOnWhMap(c)
                                    ? [
                                        {
                                          label: 'Go to wormhole map',
                                          icon: PrimeIcons.SITEMAP,
                                          command: () => goToWhMap(c),
                                        },
                                      ]
                                    : []),
                                  {
                                    label: `Go to ${hubName(c.otherId)}`,
                                    icon: PrimeIcons.ARROW_CIRCLE_RIGHT,
                                    command: () => goToHub(c.otherId, c, c.key),
                                  },
                                  { separator: true },
                                  nameItem(`${hubName(c.otherId)} (public hole)`, hubName(c.otherId)),
                                  {
                                    label: hubOnWhMap(c) ? 'From EVE Scout' : 'From EVE Scout, not on our wormhole map',
                                    disabled: true,
                                  },
                                ]
                              : [
                                  {
                                    label: 'Go to wormhole map',
                                    icon: PrimeIcons.SITEMAP,
                                    command: () => goToWhMap(c),
                                  },
                                  { separator: true },
                                  nameItem(sysName(c.otherId)),
                                ],
                          true,
                          c.public ? [] : [...pingMenu({ id: c.otherId, name: sysName(c.otherId) }), ...removeRow(c)],
                        )
                      }
                    >
                      {Array.from({ length: ns }, (_, i) => {
                        const a = ((i - (ns - 1) / 2) * 30 * Math.PI) / 180;
                        const dx = vx * Math.cos(a) - vy * Math.sin(a);
                        const dy = vx * Math.sin(a) + vy * Math.cos(a);
                        return (
                          <line
                            key={i}
                            className={classes.WhStub}
                            x1={ex}
                            y1={ey}
                            x2={ex + dx * 20}
                            y2={ey + dy * 20}
                          />
                        );
                      })}
                      {pingDraw.cards.has(c.key) && (
                        <rect
                          className={clsx(
                            classes.PingOutline,
                            pingDraw.rallyOnly.has(`card:${c.key}`) && classes.RallyOutline,
                          )}
                          x={x0 - 4}
                          y={y0 - 4}
                          width={cardW + 8}
                          height={CARD_H + 8}
                          rx={9}
                        />
                      )}
                      <rect
                        className={c.kspace ? classes.Box : classes.WhBox}
                        x={x0}
                        y={y0}
                        width={cardW}
                        height={cardH}
                        rx={5}
                        style={{
                          ...(c.kspace ? {} : { stroke: c.colour }),
                          // bug 38: dashed = click to go there; solid once clicked (it widens into a full box)
                          ...(grow?.key === c.key ? {} : { strokeDasharray: '7 4' }),
                          // bug 41: the half card's own outline fades out as the real card's look fades in
                          ...(grow?.key === c.key && grow.look ? { strokeOpacity: 1 - f } : {}),
                        }}
                      />
                      {/* bug 41 (1 Nov 2026): the real wormhole-map card fades in while it grows (bug 46: all of it) */}
                      {grow?.key === c.key && grow.look && (
                        <foreignObject
                          x={x0}
                          y={y0}
                          width={cardW}
                          height={cardH}
                          style={{ opacity: Math.max(0, Math.min(1, f)), pointerEvents: 'none' }}
                        >
                          {/* bug 46: an exact copy of the real card (border, fill, text, icons) */}
                          <RealCardCopy look={grow.look} w={cardW} h={CARD_H} />
                        </foreignObject>
                      )}
                      {/* on the route: the same red / blue border inside the edge as a k-space box (29 Oct 2026) */}
                      {ROUTE_EDGE && routeDraw?.cards.has(c.key) && (
                        <rect
                          className={clsx(
                            classes.RouteLine,
                            routeDraw.kind === 'red' ? classes.RouteRed : classes.RouteBlue,
                          )}
                          x={x0 + Math.min(3.5 * u, 4) / 2}
                          y={y0 + Math.min(3.5 * u, 4) / 2}
                          width={cardW - Math.min(3.5 * u, 4)}
                          height={CARD_H - Math.min(3.5 * u, 4)}
                          rx={Math.max(1, 5 - Math.min(3.5 * u, 4) / 2)}
                          style={{ strokeWidth: Math.min(3.5 * u, 4) }}
                        />
                      )}
                      {pingDraw.cards.has(c.key) && (
                        <rect
                          className={classes.PingStripes}
                          x={x0}
                          y={y0}
                          width={cardW}
                          height={cardH}
                          rx={5}
                          fill={
                            pingDraw.rallyOnly.has(`card:${c.key}`)
                              ? 'url(#alRegionRallyStripes)'
                              : 'url(#alRegionPingStripes)'
                          }
                        />
                      )}
                      <text
                        className={c.kspace ? classes.Name : classes.WhClass}
                        x={x0 + 7}
                        y={y0 + 21 + TDY}
                        style={{
                          ...(c.kspace ? {} : { fill: c.colour }),
                          // bug 46: the half card's own words fade out as the real card's copy fades in
                          ...(grow?.key === c.key && grow.look ? { opacity: 1 - f } : {}),
                        }}
                      >
                        {c.top}
                      </text>
                      <text
                        className={c.kspace && (!c.public || c.fromHub) ? classes.Sec : classes.WhName}
                        x={x0 + 7}
                        y={y0 + 41 + TDY}
                        style={grow?.key === c.key && grow.look ? { opacity: 1 - f } : undefined}
                      >
                        {c.bottom}
                      </text>
                      {(c.label || c.toHome) && (
                        <text className={classes.WhHome} x={c.x} y={y0 - 4} textAnchor="middle">
                          {c.label ?? 'To Home'}
                        </text>
                      )}
                    </g>
                  );
                };
                return grow?.key === c.key ? <GrowStep key={`whc${c.key}`} draw={drawCard} /> : drawCard(0);
              })}
              <g className={classes.Dots}>
                {dots.map(d => {
                  // half a circle, flat side just OUTSIDE the box's border, round side outwards (31 Oct 2026):
                  // moved out by half the border's thickness (normal 1.5, focus 4, route border routeW)
                  const r = footR;
                  const off = footOff(d.id);
                  const fx = d.x + d.nx * off;
                  const fy = d.y + d.ny * off;
                  const px = -d.ny * r;
                  const py = d.nx * r;
                  return <path key={d.key} d={`M ${fx + px} ${fy + py} A ${r} ${r} 0 0 0 ${fx - px} ${fy - py} Z`} />;
                })}
              </g>
              {/* bubbles and 'eyes' on both ends of the short wormhole line to a half system: the same ones as on the
                wormhole map */}
              <AllianceRegionEnds
                cards={whCards
                  .filter(c => !c.public)
                  .map(c => ({
                    key: c.key,
                    kId: c.k.id,
                    otherId: c.otherId,
                    kName: c.k.name,
                    otherName: sysName(c.otherId),
                    pts: bends.get(`whl${c.key}`)?.pts ?? [c.k, c],
                    kBox: boxOf(c.k),
                    cardBox: cardBoxOf(c),
                  }))}
                gates={links.flatMap(l => {
                  const fa = dotBy.get(`${l.a.id}>${l.b.id}`);
                  const fb = dotBy.get(`${l.b.id}>${l.a.id}`);
                  if (!fa || !fb) return [];
                  const end = (n: RNode, o: RNode, at: typeof fa, far: typeof fa) => ({
                    a: l.a.id,
                    b: l.b.id,
                    sys: n.id,
                    name: n.name,
                    other: o.name,
                    at,
                    far,
                    own: boxOf(n),
                    bubbleOk: bubbleOk(SOLAR_SYSTEM_CLASS_IDS[secKind(n.sec)]),
                  });
                  return [end(l.a, l.b, fa, fb), end(l.b, l.a, fb, fa)];
                })}
                boxes={[...nodes.map(boxOf), ...whCards.map(cardBoxOf)]}
                lines={[
                  ...links.map(l => bends.get(`${l.a.id}-${l.b.id}`)?.pts ?? [l.a, l.b]),
                  ...whCards.map(c => bends.get(`whl${c.key}`)?.pts ?? [c.k, c]),
                ].flatMap(pts =>
                  pts.slice(1).map((q, i): [number, number, number, number] => [pts[i].x, pts[i].y, q.x, q.y]),
                )}
                conns={mapConns}
                characters={characters}
                userCharacters={userCharacters}
                mainCharacterEveId={mainCharacterEveId}
                classOf={id =>
                  (mapSystems ?? []).find(s => String(s.id) === id)?.system_static_info?.system_class ??
                  getSystemStaticInfo(id)?.system_class
                }
                outCommand={outCommand}
                openMenu={(e, items) => openMenu(e, { id: '', name: '' }, false, items, true)}
              />
              {/* blips (job R): number(s) on the box corner + the pilot's name under the box, on top of everything */}
              {nodes.map(n => {
                const b = blips.bySystem.get(n.id);
                if (!b) return null;
                const names = [...new Set(b.items.map(it => it.name))];
                return (
                  <g
                    key={`blipn${n.id}`}
                    className={clsx(classes.Blip, b.fading && classes.BlipFade)}
                    transform={`translate(${n.x},${n.y})`}
                  >
                    {b.items.map((it, i) => (
                      <g key={it.key} transform={`translate(${drawW(n) / 2 - i * 24},${-drawH(n) / 2})`}>
                        {it.num && <circle className={classes.BlipNum} r={11} />}
                        {it.num && (
                          <text className={classes.BlipNumText} textAnchor="middle" dy={4.5}>
                            {it.n}
                          </text>
                        )}
                        {blipSecsText(it) && (
                          <text className={classes.BlipSecs} textAnchor="middle" y={it.num ? -15 : 4.5}>
                            {blipSecsText(it)}
                          </text>
                        )}
                      </g>
                    ))}
                    {names.map((nm, i) => (
                      <text key={nm} className={classes.BlipName} textAnchor="middle" y={drawH(n) / 2 + 26 + i * 13}>
                        {nm}
                      </text>
                    ))}
                  </g>
                );
              })}
              {/* region map pings: label box, dotted line (the circles are drawn earlier, under the systems) */}
              {pingDraw.marks.map(m => {
                const lab = pingLabelOf(m);
                const at = pingLabels.get(m.key);
                return (
                  <g key={`pm${m.key}`} className={clsx(classes.PingMark, isRally(m.p) && classes.RallyMark)}>
                    {m.gate && (
                      <circle className={classes.PingCentre} cx={m.sx} cy={m.sy} r={9 * u} strokeWidth={3 * u} />
                    )}
                    {at && (
                      <>
                        <line
                          className={classes.PingLeadUnder}
                          x1={at.lx0}
                          y1={at.ly0}
                          x2={at.lx1}
                          y2={at.ly1}
                          strokeWidth={2.6 * u}
                        />
                        <line
                          className={classes.PingLead}
                          x1={at.lx0}
                          y1={at.ly0}
                          x2={at.lx1}
                          y2={at.ly1}
                          strokeWidth={2.6 * u}
                          strokeDasharray={`${6 * u} ${5 * u}`}
                        />
                        <g transform={`translate(${at.cx},${at.cy}) scale(${u})`}>
                          <rect
                            className={classes.PingLabelBox}
                            x={-lab.w / 2}
                            y={-lab.h / 2}
                            width={lab.w}
                            height={lab.h}
                            rx={10}
                          />
                          {lab.rows.map((row, ri) => (
                            <text
                              key={ri}
                              className={ri === 0 ? classes.PingMsg : classes.PingIn}
                              x={0}
                              y={-lab.h / 2 + 20 + ri * 19}
                              textAnchor="middle"
                            >
                              {row.map((part, pi) =>
                                part.link ? (
                                  <tspan
                                    key={pi}
                                    className={classes.PingLink}
                                    data-al-tip={`Sets ${part.t} as your destination in EVE`}
                                    onPointerDown={e => e.stopPropagation()}
                                    onClick={e => setDestFromPing(e, part.link!)}
                                  >
                                    {part.t}
                                  </tspan>
                                ) : part.col || part.num ? (
                                  <tspan
                                    key={pi}
                                    className={part.num ? classes.PingWhNum : undefined}
                                    style={part.col ? { fill: part.col } : undefined}
                                  >
                                    {part.t}
                                  </tspan>
                                ) : (
                                  <Fragment key={pi}>{part.t}</Fragment>
                                ),
                              )}
                            </text>
                          ))}
                          <text className={classes.PingSub} x={0} y={lab.h / 2 - 9} textAnchor="middle">
                            <tspan className={classes.PingWho}>{pingWho(m.p)}</tspan>, {rp.age(m.p)}, {rp.left(m.p)}
                          </text>
                        </g>
                      </>
                    )}
                  </g>
                );
              })}
              {ping &&
                nodes
                  // bug 124: the system that keeps its orange crosshair draws it below instead (no fade)
                  .filter(m => ping.ids.includes(m.id))
                  .map(n => (
                    <g key={`${ping.seq}-${n.id}`} className={classes.Ping} transform={`translate(${n.x},${n.y})`}>
                      <PingBoxShape w={W} h={H} gap={ORANGE_GAP} len={ORANGE_ARM} />
                    </g>
                  ))}
              {stay &&
                !layoutEditing &&
                nodes
                  .filter(m => m.id === stay.id && !m.outside)
                  .map(n => (
                    <g
                      key={`stay-${stay.seq}`}
                      className={clsx(classes.Ping, classes.PickMark)}
                      transform={`translate(${n.x},${n.y})`}
                      // 25 Nov 2026: the crosshair's thickness and see-through settings apply to this outline too
                      opacity={1 - followAp.followSeeThru / 100}
                    >
                      // the picked system: only the box of the crosshair stays, thin, without arms
                      <rect
                        x={-W / 2 - ORANGE_GAP}
                        y={-H / 2 - ORANGE_GAP}
                        width={W + 2 * ORANGE_GAP}
                        height={H + 2 * ORANGE_GAP}
                        rx={5 + ORANGE_GAP}
                        style={{ strokeWidth: followAp.followThick }}
                      />
                    </g>
                  ))}
              {/* bug 64 (2 Nov 2026): the focused system gets four thin, short purple arms pointing at it
                (instead of the thick purple outline, which got lost among the other borders); hidden while a
                crosshair is shrinking onto that same system */}
              {outline &&
                !layoutEditing && // not in the layout editor (8 Nov 2026)
                (purpleId ?? purpleFade) &&
                !ping?.ids.includes(purpleId ?? purpleFade ?? '') &&
                nodes
                  .filter(m => m.id === (purpleId ?? purpleFade) && !m.outside)
                  .map(n => {
                    const bx = boxOf(n);
                    // a thin box just outside the widest Additional Info band (+ the crosshair gap), the arms
                    // start from it (3 Nov 2026)
                    // 25 Nov 2026: the same thin, see-through crosshair as on the wormhole map, with the same
                    // Appearance settings (thickness, colour, see-through, gap, leg length)
                    const fu = (2 * bx.hh) / 50;
                    const gap = BAND_MAX + followAp.followGap * fu;
                    const len = followAp.followLegs * fu; // arm length
                    const fcol =
                      Math.round(followAp.followCol) > 0
                        ? FOLLOW_COLOURS[Math.round(followAp.followCol)]?.c
                        : undefined;
                    const fline = fcol
                      ? { strokeWidth: followAp.followThick, stroke: fcol }
                      : { strokeWidth: followAp.followThick };
                    const fr = Math.min(bx.hw + gap, bx.hh + gap, 5 + gap); // the box's rounded corner
                    return (
                      <g key={`focus-${n.id}`} className={clsx(!purpleId && classes.FocusFade)}>
                        <g className={classes.FocusMark} opacity={1 - followAp.followSeeThru / 100}>
                          <rect
                            x={bx.x - bx.hw - gap}
                            y={bx.y - bx.hh - gap}
                            width={2 * (bx.hw + gap)}
                            height={2 * (bx.hh + gap)}
                            rx={fr}
                            style={fline}
                          />
                          {/* bug 100: four arms turned 45 degrees: each lies on the straight line from the middle of the box
                          through its corner and points at the middle, so they don't cover the connection lines
                          that leave the box sideways, up or down */}
                          {[
                            [-1, -1],
                            [1, -1],
                            [-1, 1],
                            [1, 1],
                          ].map(([sx, sy]) => {
                            const a = bx.hw + gap;
                            const b = bx.hh + gap;
                            const r = fr;
                            // where the line from the middle to the corner meets the rounded corner (larger root)
                            const qa = a * a + b * b;
                            const qb = a * (a - r) + b * (b - r);
                            const qc = (a - r) * (a - r) + (b - r) * (b - r) - r * r;
                            const t = (qb + Math.sqrt(Math.max(0, qb * qb - qa * qc))) / qa;
                            const L = Math.sqrt(qa);
                            const ux = (sx * a) / L;
                            const uy = (sy * b) / L;
                            const x1 = bx.x + sx * a * t;
                            const y1 = bx.y + sy * b * t;
                            return len > 0 ? (
                              <line
                                key={`${sx}${sy}`}
                                x1={x1}
                                y1={y1}
                                x2={x1 + ux * len}
                                y2={y1 + uy * len}
                                style={fline}
                              />
                            ) : null;
                          })}
                        </g>
                      </g>
                    );
                  })}
            </g>
          </svg>
        </div>
      )}
      {/* blips (job R): while Shift is held — crosshair pointer + this note under the centred controls */}
      {data && shiftHeld && (
        <div
          className={clsx(classes.BlipNote, 'fixed left-1/2 -translate-x-1/2 z-[50] pointer-events-none')}
          style={{ top: (centreRef.current?.getBoundingClientRect().bottom ?? 120) + 8 }}
        >
          Blip mode: click a system
        </div>
      )}
      <AllianceJumpRangeWindow
        jr={jumpRange}
        data={data}
        outCommand={outCommand}
        onGo={jumpGo}
        onMenu={(e, id, name) => openMenu(e, { id, name }, true)}
        friends={friendRows}
        onRefit={jumpRefit}
      />
      {/* region map pings (28 Oct 2026): every ping on this map, any region; click one to go there */}
      {data && allRallies.length > 0 && (
        <div className={clsx(classes.PingList, 'fixed right-2 top-14 z-[50]')} onPointerDown={e => e.stopPropagation()}>
          <div
            className={classes.QuickHead}
            data-al-tip={'One rally per character, up to 60 mins\n<g>Right-click a system, then Ping: RALLY</g>'}
          >
            Rallies
          </div>
          {allRallies.map(p => {
            const s = data.systems[p.solar_system_id];
            const kind = s ? secKind(s[1]) : null; // null: a wormhole system (half card), no security colour
            const rName = s
              ? (data.regions[String(s[2])] ?? '')
              : `${getSystemStaticInfo(p.solar_system_id)?.class_title ?? ''} wormhole`.trim();
            return (
              <div
                key={p.id}
                className={classes.PingRow}
                onClick={() => goToPing(p)}
                data-al-tip={`Shows ${sysName(p.solar_system_id)} on the map\n<g>${rName}</g>`}
              >
                <div className={classes.PingRowTop}>
                  <span
                    className={clsx(
                      classes.PingRowSys,
                      kind === 'hs' ? classes.TextHs : kind === 'ls' ? classes.TextLs : kind && classes.TextNs,
                    )}
                  >
                    {sysName(p.solar_system_id)}
                  </span>
                  <span className={classes.PingRowRegion}>{rName}</span>
                  <span
                    className={classes.PingRemove}
                    onClick={e => {
                      e.stopPropagation();
                      cancelRally(p);
                    }}
                    data-al-tip="Cancel this rally for everyone"
                  >
                    ✕
                  </span>
                </div>
                <div className={classes.PingRowMsg}>{pingText(p, sysName)}</div>
                <div className={classes.PingRowWho}>
                  <span className={classes.PingWho}>{pingWho(p)}</span>, {rp.age(p)}, {rp.left(p)}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {/* the Ping window from the right-click menu: where to meet + how long (28 Oct 2026) */}
      {pingAsk && (
        <div className={classes.ConfirmBack} onPointerDown={e => e.stopPropagation()} onClick={() => setPingAsk(null)}>
          <div
            className={classes.PingAsk}
            tabIndex={-1}
            ref={el => {
              if (el && !el.contains(document.activeElement)) el.focus();
            }}
            onClick={e => e.stopPropagation()}
          >
            <div className={classes.PingAskTitle}>RALLY in {pingAsk.name}</div>
            <div className={classes.PingAskHead}>Where to meet</div>
            <div className={classes.PingChoices}>
              {[
                { key: 'sys', label: `Meet in ${pingAsk.name}` },
                ...pingAsk.gates.map(g => ({ key: g, label: gateText(sysName(g)) })),
              ].map(c => (
                <div
                  key={c.key}
                  className={clsx(classes.PingChoice, pingAsk.choice === c.key && classes.PingChoiceOn)}
                  onClick={() => setPingAsk({ ...pingAsk, choice: c.key })}
                >
                  <span className={clsx(classes.PingDot, pingAsk.choice === c.key && classes.PingDotOn)} />
                  {c.label}
                </div>
              ))}
              <div
                className={clsx(classes.PingChoice, pingAsk.choice === 'own' && classes.PingChoiceOn)}
                onClick={() => setPingAsk({ ...pingAsk, choice: 'own' })}
              >
                <span className={clsx(classes.PingDot, pingAsk.choice === 'own' && classes.PingDotOn)} />
                <input
                  className={classes.PingInput}
                  maxLength={PING_TEXT_MAX}
                  value={pingAsk.text}
                  placeholder="Or write your own message"
                  onFocus={() => setPingAsk(a => (a ? { ...a, choice: 'own' } : a))}
                  onChange={e => setPingAsk({ ...pingAsk, text: e.target.value, choice: 'own' })}
                  onKeyDown={e => {
                    if (e.key === 'Enter') sendAsk();
                    else if (e.key === 'Escape') setPingAsk(null);
                  }}
                />
              </div>
            </div>
            {pingAsk.wh && ( // bug 11: which wormhole / signature / structure, like the wormhole map's Ping: RALLY window
              <>
                <div className={classes.PingAskHead}>Rally at</div>
                <div className={classes.PingPick}>
                  <AllianceRallyPicker
                    systemId={pingAsk.id}
                    value={pingAsk.at}
                    onChange={v => setPingAsk(a => (a ? { ...a, at: v } : a))}
                  />
                </div>
              </>
            )}
            <div className={classes.PingAskHead}>How long</div>
            <div className={classes.PingTimes}>
              {PING_MINUTES.map(min => (
                <span
                  key={min}
                  className={clsx(classes.PingTime, pingAsk.minutes === min && classes.PingTimeOn)}
                  onClick={() => setPingAsk({ ...pingAsk, minutes: min })}
                >
                  {min}m
                </span>
              ))}
            </div>
            <div className={classes.ConfirmButtons}>
              <WdButton label="Ping: RALLY" icon="pi pi-megaphone" disabled={!askOk(pingAsk)} onClick={sendAsk} />
              <WdButton label="Cancel" icon="pi pi-times" outlined onClick={() => setPingAsk(null)} />
            </div>
          </div>
        </div>
      )}
      {/* short messages in the middle of the screen, so the control rows don't shift (18 Oct 2026) */}
      {/* 9 Nov 2026: one and a half box heights higher, so it doesn't cover the crosshairs on the centred system */}
      {/* 18 Nov 2026: no messages in the middle of the map any more: a column near the top, under the control rows */}
      {(badMsg || meMsg) && (
        <div className={clsx(classes.WhMsgCol, classes.RegionMsgCol)} style={{ top: stripTop }}>
          {badMsg && <div className={clsx(classes.CentreMsg, classes.CentreMsgBad)}>{badMsg}</div>}
          {meMsg && <div className={clsx(classes.CentreMsg, meGood === true && classes.CentreMsgGood)}>{meMsg}</div>}
        </div>
      )}
      {/* the created route: every system, security colour, kills; + = waypoint set in EVE (18 Oct 2026) */}
      {/* the route strip (19 Oct 2026): Wanderer's route shapes + security colours, name, kills; "Show
          shortest" at the top, "Set route in EVE" at the bottom */}
      {/* 9 Nov 2026: the left column = the route strip, with the Routes settings box under it (or alone) */}
      {data && (routeDest || rsOpen) && (
        <div className={classes.LeftCol} style={{ top: stripTop, maxHeight: `calc(100% - ${stripTop + LIST_GAP}px)` }}>
          {routeDest && renderStrip({ stripRef, stats, rsOpen, showRs })}
          {rsOpen && (
            <div
              ref={rsRef}
              className={classes.Quick}
              data-al-fit-avoid={rsPos ? undefined : true}
              onPointerDown={e => e.stopPropagation()}
              style={
                rsPos
                  ? {
                      position: 'fixed',
                      left: clampQuick(rsPos.x, rsPos.y).x,
                      top: clampQuick(rsPos.x, rsPos.y).y,
                      width: STRIP_W,
                      pointerEvents: 'auto',
                    }
                  : { width: STRIP_W, pointerEvents: 'auto', flexShrink: 0 }
              }
            >
              <div className={classes.RsHeadRow}>
                <div
                  className={clsx(classes.QuickHead, classes.QuickHeadDrag, classes.RsHeadGrow)}
                  onPointerDown={startRsDrag}
                  onDoubleClick={resetRsPos}
                  data-al-tip={`${RS_TIP}\n<g>Drag to move, double-click to put it back</g>`}
                >
                  Routes settings
                </div>
                <span
                  className={classes.RsClose}
                  onClick={() => showRs(false)}
                  data-al-tip={'Close\n<g>The "Routes settings" link opens it again</g>'}
                >
                  ✕
                </span>
              </div>
              <div className={classes.RsList}>
                {ROUTE_TICKS.map(({ label, prop, tip }) => (
                  <label
                    key={prop}
                    className={clsx(
                      classes.RsTick,
                      prop === 'avoid_1h' && classes.RsGap,
                      prop === 'dock_at_hub' && classes.RsYellow,
                    )}
                    data-al-tip={tip ?? RS_TIP}
                  >
                    <input
                      type="checkbox"
                      checked={!!settingsRoutes[prop]}
                      onChange={e => {
                        const on = e.target.checked;
                        settingsRoutesUpdate(p => ({ ...p, [prop]: on }));
                      }}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {renderConfirm()}
    </div>
  );
};
