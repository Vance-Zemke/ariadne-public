// Alliance Map theme — system box styled like a private EVE Dashboard map.
// Based on Wanderer's SolarSystemNodeTheme.tsx (Wanderer, MIT licence, (c) Wanderer Industries).
import { Fragment, memo, ReactNode, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider'; // Alliance Map: effect hover text
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { MapSolarSystemType } from '../../map.types';
import { Handle, NodeProps, Position } from 'reactflow';
import clsx from 'clsx';
import classes from './SolarSystemNodeAlliance.module.scss';
import { PrimeIcons } from 'primereact/api';
import { useSolarSystemNode } from '../../hooks';
import { RoutePinIcon, useRouteEndId, useWaypointNumbers } from '../AllianceRegionMap/allianceStops'; // Alliance Map: route pins (9 Dec 2026)
import { useAllianceKillsLastHour } from '../AllianceKills/allianceKillsLastHour'; // Alliance Map: own 1-hour kill count (job O)
import { AllianceKillsHover } from '../AllianceKills/AllianceKillsHover'; // Alliance Map: Wanderer's kill list on hover
import { HUB_MAX_JUMPS, hubParts, hubTipLines, useAllianceHubJumps } from '../AllianceHubs/allianceHubJumps'; // Alliance Map: trade-hub jumps (job M)
import {
  shortCount,
  sovLabel,
  sovLogoUrl,
  sovTip,
  useAllianceKspaceNums,
  useAllianceSov,
} from '../AllianceSov/allianceSovCards'; // Alliance Map: null-sec holder (bug 69)
import { stormPills, stormSwirlUrl, stormTip, useStorms } from '../AllianceStorms/allianceStorms'; // Alliance Map: storms (bug 89)
import { AllianceStormIcon } from '../AllianceStorms/AllianceStormIcon'; // Alliance Map: storms (bug 89)
import {
  EFFECT_BACKGROUND_STYLES,
  MARKER_BOOKMARK_BG_STYLES,
  STATUS_CLASSES,
  WORMHOLES_ADDITIONAL_INFO,
} from '@/hooks/Mapper/components/map/constants';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider.tsx';
import { UnsplashedSignatureColumn } from '@/hooks/Mapper/components/map/components/UnsplashedSignature';
import { TooltipPosition, WdTooltipWrapper } from '@/hooks/Mapper/components/ui-kit';
import { LocalCounter } from '@/hooks/Mapper/components/map/components/LocalCounter';
import { useLocalCounter } from '@/hooks/Mapper/components/hooks/useLocalCounter.ts';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { useFlashOnChange } from '@/hooks/Mapper/components/map/components/AllianceEnds/AllianceConnectionEnds'; // Alliance Map: preview the selected look while its settings move
import { homeNameOf, isAllianceHome, isOldHomeStatus } from '@/hooks/Mapper/components/map/allianceHome';
import { noteTip } from '@/hooks/Mapper/components/map/allianceNoteAge'; // Alliance Map: how old a hand-written text is
import {
  structureKind,
  structureTitle,
  useSystemStructuresOnMap,
} from '@/hooks/Mapper/components/map/components/AllianceStructures/allianceStructures';
import {
  openStructMenu,
  orderByGrid,
  parseStructMarks,
  closeGruntSoon,
  setGruntOpen,
  structGrids,
  useGruntOpen,
  useStructMenuHere,
  watchOfMarks,
} from '@/hooks/Mapper/components/map/components/AllianceStructures/allianceStructMarks';
import { STRUCT_ICON_URL } from '@/hooks/Mapper/components/map/components/AllianceStructures/allianceStructIcon';
import { markTip } from '@/hooks/Mapper/components/map/components/AllianceEnds/allianceEnds';
import { useAllianceSigRowIs } from '@/hooks/Mapper/components/map/components/AllianceSigHover/allianceSigHover'; // Alliance Map: bug 222
import {
  useOverviewHere,
  useOverviewKind,
  overviewPinIsData,
  overviewPinIsMarked,
  overviewPinIsUnknown,
} from '@/hooks/Mapper/components/map/components/AllianceOverview/allianceOverview'; // Alliance Map: "High level overview"
import { SCOUT_TIP, useScoutSystem } from '@/hooks/Mapper/components/map/components/AllianceScout/allianceScout'; // Alliance Map: Thera filled in from EVE Scout
import { useWantedQuiet, useWantedTip } from '@/hooks/Mapper/components/map/components/AllianceAlerts/allianceAlerts'; // Alliance Map: "My system alerts" (bug 160)

// how many structure icons fit in the bottom row; past that the last slot says "+N"
const MAX_STRUCT_ICONS = 6;
const MAX_STRUCT_ICONS_WITH_SOV = 3;

// Third row: one white box with a letter per structure (F = Fortizar, A = Astrahus...), like the EVE Dash Map.
// The row is always there (empty when no structures) so every box's rows line up.
// Right-click an icon → Watching / Bubbled menu (drawn by AllianceStructureMarks.tsx over the map).
const StructureRow = ({
  solarSystemId,
  labels,
  hubLine,
  left,
  right,
}: {
  solarSystemId: string | number;
  labels?: string | null;
  hubLine?: string;
  left?: ReactNode;
  right?: ReactNode;
}) => {
  const list = useSystemStructuresOnMap(solarSystemId);
  const marks = parseStructMarks(labels);
  // structures on the same grid side by side, so their shared 'eyes' icon fits under them (17 Oct 2026)
  const ordered = orderByGrid(list, structGrids(watchOfMarks(marks)));
  // the logo + ticker take room, so fewer structure icons fit next to it (bug 69)
  const maxIcons = left ? MAX_STRUCT_ICONS_WITH_SOV : MAX_STRUCT_ICONS;
  const shown = ordered.length > maxIcons ? ordered.slice(0, maxIcons - 1) : ordered;
  const more = ordered.length - shown.length;
  // Grunt level (bug 211): one icon stands for all the structures, the letter icons slide out of it on hover.
  // A bubbled structure shows them all, like FC level.
  const sysKey = String(solarSystemId);
  const grunt = useAllianceAppearance().uxLevel === 0;
  const hovered = useGruntOpen(sysKey);
  const menuHere = useStructMenuHere(sysKey); // stays open while a letter icon's right-click menu is open
  useEffect(() => () => setGruntOpen(null, sysKey), [sysKey]);
  const one = grunt && ordered.length > 0 && !ordered.some(st => !!marks[st.id]?.b);
  const wrap = (icons: ReactNode) =>
    one ? (
      <span
        className={clsx(classes.StructGrunt, (hovered || menuHere) && classes.StructGruntOpen)}
        onMouseEnter={() => setGruntOpen(sysKey)}
        onMouseLeave={() => closeGruntSoon(sysKey)}
      >
        <span
          className={clsx(classes.StructIcon, classes.StructOne)}
          style={{ backgroundImage: `url(${STRUCT_ICON_URL})` }}
        />
        <span className={classes.StructSlide}>{icons}</span>
      </span>
    ) : (
      icons
    );
  return (
    <div className={classes.StructRow}>
      {/* bug 69: the null-sec holder's logo + ticker in the bottom-left corner, like the region map (2 Nov 2026) */}
      {left}
      {wrap(
        <>
          {shown.map(st => {
            const letter = structureKind(st.structure_type)[1];
            return (
              <span
                key={st.id}
                data-al-struct={`${solarSystemId}|${st.id}`}
                // 'nopan': the map's right-drag panning ignores the icon, otherwise a right-click here also opens "Add System"
                className={clsx('nopan', classes.StructIcon, {
                  [classes.StructWatched]: !!marks[st.id]?.w?.length,
                  [classes.StructBubbled]: !!marks[st.id]?.b,
                })}
                // hover text; {since} = how long it's been bubbled, filled in on hover by AllianceTips (14 Oct 2026)
                data-al-tip={markTip(structureTitle(st), marks[st.id]?.b, marks[st.id]?.bb, marks[st.id]?.w)}
                onMouseDown={e => e.button === 2 && e.stopPropagation()}
                onPointerDown={e => e.button === 2 && e.stopPropagation()}
                onContextMenu={e => {
                  e.preventDefault();
                  e.stopPropagation();
                  openStructMenu({
                    sys: String(solarSystemId),
                    structId: st.id,
                    structName: st.name,
                    clientX: e.clientX,
                    clientY: e.clientY,
                  });
                }}
              >
                <span className={clsx(classes.StructLetter, { [classes.StructLetterTwo]: letter.length > 1 })}>
                  {letter}
                </span>
              </span>
            );
          })}
          {more > 0 && (
            <span
              className={clsx(classes.StructIcon, classes.StructMore)}
              title={`${more} more structure${more > 1 ? 's' : ''} — open the Structures window to see them all`}
            >
              +{more}
            </span>
          )}
        </>,
      )}
      {/* wormhole-exit cards: the nearest trade hubs, e.g. "Jita 7J, Amarr 1J" (job M) */}
      {hubLine && (
        <span
          className={classes.Hubs}
          data-al-tip={`Jumps to the nearest trade hubs\n${hubTipLines(hubParts(hubLine))}\n<g>Safest gate route, hubs within ${HUB_MAX_JUMPS} jumps only</g>`}
        >
          {hubParts(hubLine).map((p, i, all) => (
            <Fragment key={p.name}>
              <span className={classes.HubName}>{p.name}</span>
              <span className={classes.HubNum}>
                {` ${p.jumps}J`}
                {p.ls > 0 && <span className={classes.stcL}>{` ${p.ls}LS`}</span>}
                {p.ns > 0 && <span className={classes.stcN}>{` ${p.ns}NS`}</span>}
                {i < all.length - 1 && ', '}
              </span>
            </Fragment>
          ))}
        </span>
      )}
      {/* the people icon (local pilot count) sits in the card's bottom-right corner (2 Nov 2026) */}
      {right && <span className={classes.StructRight}>{right}</span>}
    </div>
  );
};

// Colour class for a class/static label ("C3", "H", "L", "N", "C13", "T", "P", "D"…)
const stcClass = (shortName: string | null | undefined) => {
  if (!shortName) return classes.stcOther;
  const key = `stc${shortName}`;
  return classes[key] ?? classes.stcOther;
};

// K-space class title is the security number ("0.9", "0.3", "-0.4"): colour it like the private map
// Per-decimal EVE security-status colour for the HS/LS/NS letters and security number in the title (15 Oct 2026)
const secClass = (title: string | null) => {
  const n = title == null ? NaN : parseFloat(title);
  if (isNaN(n)) return classes.stcOther;
  if (n >= 0.95) return classes.secBorder10;
  if (n >= 0.85) return classes.secBorder09;
  if (n >= 0.75) return classes.secBorder08;
  if (n >= 0.65) return classes.secBorder07;
  if (n >= 0.55) return classes.secBorder06;
  if (n >= 0.45) return classes.secBorder05;
  if (n >= 0.35) return classes.secBorder04;
  if (n >= 0.25) return classes.secBorder03;
  if (n >= 0.15) return classes.secBorder02;
  if (n > 0) return classes.secBorder01;
  if (n === 0) return classes.secBorder00;
  return classes.secBorderNeg;
};

// Per-decimal EVE security-status border colour (15 Oct 2026)
const secBorderClass = (title: string | null | undefined) => {
  const n = title == null ? NaN : parseFloat(title);
  if (isNaN(n)) return undefined;
  if (n >= 0.95) return classes.secBorder10;
  if (n >= 0.85) return classes.secBorder09;
  if (n >= 0.75) return classes.secBorder08;
  if (n >= 0.65) return classes.secBorder07;
  if (n >= 0.55) return classes.secBorder06;
  if (n >= 0.45) return classes.secBorder05;
  if (n >= 0.35) return classes.secBorder04;
  if (n >= 0.25) return classes.secBorder03;
  if (n >= 0.15) return classes.secBorder02;
  if (n > 0) return classes.secBorder01;
  if (n === 0) return classes.secBorder00;
  return classes.secBorderNeg;
};

// k-space title: "HS" / "LS" / "NS" letters, same thresholds as the colour above (15 Oct 2026)
const secLetters = (title: string | null) => {
  const n = title == null ? NaN : parseFloat(title);
  if (isNaN(n)) return '?';
  if (n >= 0.45) return 'HS';
  if (n > 0) return 'LS';
  return 'NS';
};

// One static: its destination class, coloured (same data Wanderer's WormholeClassComp uses)
const StaticLabel = ({ id }: { id: string }) => {
  const {
    data: { wormholesData },
  } = useMapState();
  const wh = wormholesData[id];
  const info = wh ? WORMHOLES_ADDITIONAL_INFO[wh.dest] : undefined;
  if (!info) return null;
  return <span className={stcClass(info.shortName)}>{info.shortName}</span>;
};

export const SolarSystemNodeAlliance = memo((props: NodeProps<MapSolarSystemType>) => {
  const nodeVars = useSolarSystemNode(props);
  const { localCounterCharacters } = useLocalCounter(nodeVars);
  const killsList = useAllianceKillsLastHour(nodeVars.solarSystemId);
  // 9 Dec 2026: the waypoint number or "D" (destination) of the route that is shown, like on the region map
  const wpNo = useWaypointNumbers();
  const wpEnd = useRouteEndId();
  // "High level overview" (11 Dec 2026): while a kind of site is picked, a system keeps only its top line; under it
  // ONE list of pins, one per type of site of that kind scanned here, each with how many. The list starts inside the
  // system and carries on over its bottom edge and below it; the blue loot total sits under the system at the right
  // and the pins flow round it
  const ovKind = useOverviewKind();
  const ovOn = ovKind !== '' && nodeVars.isWormhole; // wormhole systems only; a k-space system stays as it is
  const [ovPinText = '', ovLineText = '', ovIsk = ''] = useOverviewHere(String(nodeVars.solarSystemId)).split('\n');
  const ovPins = ovPinText === '' ? [] : ovPinText.split('\t');
  const pinN: number | 'D' | null = ovOn
    ? null
    : (wpNo.get(String(nodeVars.solarSystemId)) ?? (wpEnd === String(nodeVars.solarSystemId) ? 'D' : null));
  const sigRow = useAllianceSigRowIs(String(nodeVars.solarSystemId)); // bug 222: the Signatures window row under the mouse leads here
  const appearance = useAllianceAppearance();
  // the total hangs just under the system's bottom edge: an empty float above it is made as tall as the way from the
  // top of the pins to that edge (measured, in the pins' own pixels: the box is zoomed and the map is scaled)
  const ovGapRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const gap = ovGapRef.current;
    const pins = gap?.parentElement;
    const box = gap?.closest(`.${classes.AllianceNode}`);
    if (!gap || !pins || !box) return;
    const now = parseFloat(gap.style.height) || 40;
    const perPx = gap.getBoundingClientRect().height / now;
    if (!(perPx > 0)) return;
    const want = (box.getBoundingClientRect().bottom - pins.getBoundingClientRect().top) / perPx + 3;
    gap.style.height = `${Math.max(0, Math.round(want * 10) / 10)}px`;
  }, [ovOn, ovPinText, ovIsk, appearance, nodeVars.visible, props.data?.labels, nodeVars.status]);
  const selPreview = useFlashOnChange(`${appearance.selCol}|${appearance.selGlow}|${appearance.selBorder}`); // every box shows the selected look for 2 s while its settings move
  const {
    outCommand,
    data: { effects },
  } = useMapRootState();
  // job M: every k-space card gets the trade-hub line (20 Oct 2026: a k-space system on the wormhole
  // map once had a hole, even if it has rolled or died since). Wormhole systems never do.
  const hubLineAll = useAllianceHubJumps(String(nodeVars.solarSystemId), !nodeVars.isWormhole, outCommand);
  const hubLine = ovOn ? '' : hubLineAll;
  // bug 69 (2 Nov 2026): null-sec cards show who holds the system, "just like the region map"
  const secNum = nodeVars.isWormhole || nodeVars.classTitle == null ? NaN : parseFloat(nodeVars.classTitle);
  const sovAll = useAllianceSov(nodeVars.solarSystemId, !isNaN(secNum) && secNum <= 0, outCommand);
  const sov = ovOn ? null : sovAll;
  // low-sec and null-sec: jumps + rats killed in EVE's last hourly count, beside Kills
  const lowNull = !isNaN(secNum) && secNum < 0.45;
  // FC level only (4 Dec 2026); GRUNT shows the system as before
  const busyAll = useAllianceKspaceNums(nodeVars.solarSystemId, lowNull && appearance.uxLevel !== 0, outCommand);
  const busy = ovOn ? null : busyAll;
  // bug 89 (4 Nov 2026): metaliminal storms on k-space cards (tick box "Show storms" on the region map)
  const sHitsAll = useStorms(outCommand, !nodeVars.isWormhole).hitsFor(String(nodeVars.solarSystemId));
  const sHits = ovOn ? [] : sHitsAll;
  const sPills = stormPills(sHits);
  // hover on the effect square: effect name, then its bonuses at this system's strength, good ones first,
  // value green (good) / red (bad) — laid out like Wanderer's own effect tip (14 Oct 2026)
  const effectTip = useMemo(() => {
    const name = nodeVars.effectName;
    if (!name) return undefined;
    const power = getSystemStaticInfo(nodeVars.solarSystemId)?.effect_power ?? 0;
    const mods = effects?.[name]?.modifiers ?? [];
    const rows = power < 1 ? [] : mods.map(m => ({ name: m.name, value: m.power[power - 1] ?? '', good: m.positive }));
    rows.sort((x, y) => (x.good === y.good ? 0 : x.good ? -1 : 1));
    return JSON.stringify({ head: name, rows });
  }, [effects, nodeVars.effectName, nodeVars.solarSystemId]);

  // home is its own marker (allianceHome.ts), so a home can also have a status (Dangerous, Friendly…)
  const isHome = isAllianceHome(props.data?.labels, nodeVars.status);
  const statusClass =
    nodeVars.status !== undefined && !isOldHomeStatus(nodeVars.status)
      ? classes[STATUS_CLASSES[nodeVars.status]]
      : undefined;
  const kills = killsList?.length ?? 0;
  // a system added from EVE Scout (Thera exits) keeps a dashed outline + "EVE Scout" mark until a person adds to it
  const isScout = useScoutSystem(
    nodeVars.solarSystemId,
    !nodeVars.customName && !nodeVars.tag && !nodeVars.description && nodeVars.labelCustom === '',
  );

  // bug 160: someone's alert found this system — a mark for everyone, so nobody rolls it away ('' = no mark)
  const wantedTipAll = useWantedTip(String(nodeVars.solarSystemId));
  const wantedTip = ovOn ? '' : wantedTipAll;
  const wantedQuiet = useWantedQuiet(String(nodeVars.solarSystemId));

  // second line: Home / your custom name / region (k-space). The wormhole effect is a coloured square top right instead.
  const subParts: string[] = [];
  // bug 104 (7 Nov 2026): the Home card shows its own word when one is set in the system settings window
  const homeWord = isHome ? homeNameOf(props.data?.labels) || 'Home' : '';
  if (isHome) subParts.push(homeWord);
  // bug 88 (4 Nov 2026): no "·" dot (disliked) — a comma instead, and a custom name "Home" on the Home
  // card shows "Home" once (was "Home · Home")
  let nameTip: string | undefined; // hover on a hand-written name: how old it is and who wrote it
  if (nodeVars.customName) {
    // a Home with its own word: a hand-written name that only says "home" (or the word again) is not repeated
    if (!(isHome && ['home', homeWord.toLowerCase()].includes(nodeVars.customName.trim().toLowerCase()))) {
      subParts.push(nodeVars.customName);
      nameTip = noteTip(props.data?.labels, 'n', nodeVars.customName);
    }
  } else if (!nodeVars.isWormhole && nodeVars.regionName) subParts.push(nodeVars.regionName);
  const sub = subParts.join(', ');

  return (
    <>
      {nodeVars.visible && !ovOn && (
        <div className={clsx(classes.Bookmarks, { [classes.BookmarksHome]: isHome })}>
          {nodeVars.isShattered && (
            <div className={clsx(classes.Bookmark, MARKER_BOOKMARK_BG_STYLES.shattered, '!pr-[2px]')}>
              <WdTooltipWrapper content="Shattered" position={TooltipPosition.top}>
                <span className={clsx('block w-[10px] h-[10px]', classes.ShatteredIcon)} />
              </WdTooltipWrapper>
            </div>
          )}
          {nodeVars.labelCustom !== '' && (
            <div
              className={clsx(classes.Bookmark, MARKER_BOOKMARK_BG_STYLES.custom)}
              data-al-tip={noteTip(props.data?.labels, 'l')}
            >
              {nodeVars.labelCustom}
            </div>
          )}
          {nodeVars.labelsInfo.map(x => (
            <div key={x.id} className={clsx(classes.Bookmark, MARKER_BOOKMARK_BG_STYLES[x.id])}>
              {x.shortName}
            </div>
          ))}
        </div>
      )}

      {/* bug 92: the soft swirl round the OUTSIDE of the card is drawn by AllianceStormHalos (bug 103, 7 Nov 2026),
          in one layer behind every card, so it never covers the cards next to it */}
      {/* bugs 89-91: one word per storm on the card's top edge, right side, above the storm cloud (which sits at the
          right end of the title row). Outside the card, so the card doesn't move or grow */}
      {nodeVars.visible && isScout && !ovOn && (
        <div className={clsx(classes.ScoutMark, { [classes.ScoutMarkHome]: isHome })} data-al-tip={SCOUT_TIP}>
          EVE Scout
        </div>
      )}

      {nodeVars.visible && sPills.length > 0 && (
        <div className={clsx(classes.StormMark, { [classes.StormMarkHome]: isHome })} data-al-tip={stormTip(sHits)}>
          {sPills.map(p => (
            <span key={p.text} className={classes.StormPill} style={{ background: p.bg, opacity: p.weak ? 0.75 : 1 }}>
              {p.text}
            </span>
          ))}
        </div>
      )}

      <div
        className={clsx(
          classes.AllianceNode,
          statusClass,
          nodeVars.regionClass && classes[nodeVars.regionClass],
          appearance.secBorderColor === 1 && !nodeVars.isWormhole && secBorderClass(nodeVars.classTitle),
          appearance.simpleSec === 1 && classes.simpleSec,
          {
            [classes.home]: isHome,
            [classes.ovOpen]: ovOn && ovPins.length > 0,
            [classes.homeStatus]: isHome && !!statusClass,
            [classes.here]: nodeVars.hasUserCharacters && appearance.hereBorder === 1,
            [classes.selected]: nodeVars.selected || selPreview,
            [classes.selectedBorder]: (nodeVars.selected || selPreview) && appearance.selBorder === 1,
            [classes.rally]: nodeVars.isRally,
            [classes.hasSov]: !!sov && nodeVars.visible,
            [classes.scout]: isScout && nodeVars.visible,
          },
        )}
        data-al-kspace={nodeVars.isWormhole ? undefined : '1'}
        onMouseDownCapture={e => nodeVars.dbClick(e)}
      >
        {nodeVars.visible && (
          <>
            {/* bug 89: a faint swirl in the storm's colour behind the text */}
            {sHits.length > 0 && (
              <div
                className={classes.StormSwirl}
                style={{ backgroundImage: `url("${stormSwirlUrl(sHits[0].storm.type, sHits[0].strong)}")` }}
              />
            )}
            {!ovOn && nodeVars.tag != null && nodeVars.tag !== '' && <div className={classes.Tag}>{nodeVars.tag}</div>}
            {/* bug 69: the holder's logo spans the bottom two lines, bottom left (2 Nov 2026) */}
            {sov && (
              <span className={classes.SovBig} data-al-tip={sovTip(sov.sv, sov.ow)}>
                <img src={sovLogoUrl(sov.sv)} alt="" draggable={false} />
              </span>
            )}

            <div className={classes.TitleRow}>
              <span className={classes.Title}>
                {nodeVars.isWormhole ? (
                  <>
                    <span className={clsx(classes.ClassTitle, stcClass(nodeVars.classTitle))}>
                      {nodeVars.classTitle ?? '-'}
                    </span>{' '}
                    {nodeVars.systemName}
                  </>
                ) : (
                  // k-space: "NS/LS/HS  System Name  0.3" — letters and security number both coloured by
                  // security status, the name itself in the normal text colour (15 Oct 2026)
                  <>
                    <span className={clsx(classes.ClassTitle, secClass(nodeVars.classTitle))}>
                      {secLetters(nodeVars.classTitle)}
                    </span>{' '}
                    {nodeVars.systemName}{' '}
                    <span className={clsx(classes.ClassTitle, secClass(nodeVars.classTitle))}>
                      {nodeVars.classTitle ?? '-'}
                    </span>
                  </>
                )}
              </span>
              {pinN != null && (
                <span
                  className={classes.RoutePin}
                  data-al-tip={pinN === 'D' ? 'Destination of your route' : `Waypoint ${pinN} of your route`}
                >
                  <RoutePinIcon n={pinN} />
                </span>
              )}
              {sHits.length > 0 && (
                <span className={classes.StormIn} data-al-tip={stormTip(sHits)}>
                  <AllianceStormIcon type={sHits[0].storm.type} strong={sHits[0].strong} />
                </span>
              )}
              {nodeVars.isWormhole && (nodeVars.effectName || nodeVars.sortedStatics.length > 0) && (
                <span className={clsx(classes.TopRight, classes.Statics)}>
                  {/* statics first, then the wormhole effect: Wanderer's coloured square (blue = Pulsar...),
                      as tall as the statics' capital letters (14 Oct 2026 — same order as Wanderer) */}
                  {nodeVars.sortedStatics.map(id => (
                    <StaticLabel key={String(id)} id={String(id)} />
                  ))}
                  {nodeVars.effectName && (
                    <span
                      className={clsx(classes.Effect, EFFECT_BACKGROUND_STYLES[nodeVars.effectName])}
                      data-al-tip-rows={effectTip}
                    />
                  )}
                </span>
              )}
            </div>

            {ovOn ? (
              ovPins.length > 0 && (
                <div className={classes.OvPins} data-al-tip-rows={ovLineText}>
                  {ovIsk !== '' && <span ref={ovGapRef} className={classes.OvIskGap} />}
                  {ovIsk !== '' && (
                    <span className={clsx(classes.OvUnderIsk, ovIsk.endsWith('b') && classes.OvIskB)}>{ovIsk} ISK</span>
                  )}
                  {ovPins.map(pin => (
                    <span
                      key={pin}
                      className={clsx(classes.OvPin, classes[`OvPin_${ovKind}`], {
                        // a thin outline on the pins worth a second look: Rampant, and sites not scanned to a name
                        [classes.OvPinMark]: overviewPinIsMarked(pin, ovKind),
                        [classes.OvPinUnknown]: overviewPinIsUnknown(pin),
                        [classes.OvPin_data]:
                          ovKind === 'explore' && overviewPinIsData(String(nodeVars.solarSystemId), pin),
                      })}
                    >
                      {pin}
                    </span>
                  ))}
                </div>
              )
            ) : (
              <>
                <div className={classes.SubRow}>
                  <span className={classes.Sub} data-al-tip={nameTip}>
                    {sub}
                  </span>
                  <span className={classes.RightBits}>
                    {!ovOn && nodeVars.locked && <i className={clsx(PrimeIcons.LOCK, classes.SmallIcon)} />}
                    {!ovOn && nodeVars.hubs.includes(nodeVars.solarSystemId) && (
                      <i className={clsx(PrimeIcons.MAP_MARKER, classes.SmallIcon)} />
                    )}
                    <AllianceKillsHover kills={killsList} className={classes.Kills}>
                      Kills <b className={kills > 0 ? classes.KillsBusy : classes.KillsQuiet}>{kills}</b>
                    </AllianceKillsHover>
                  </span>
                </div>

                <StructureRow
                  solarSystemId={nodeVars.solarSystemId}
                  labels={props.data?.labels}
                  hubLine={hubLine}
                  left={
                    sov ? (
                      <span className={classes.Sov} data-al-tip={sovTip(sov.sv, sov.ow)}>
                        {sovLabel(sov.sv, sov.ow) && (
                          <span className={classes.SovText}>{sovLabel(sov.sv, sov.ow)}</span>
                        )}
                      </span>
                    ) : null
                  }
                  right={
                    busy || wantedTip !== '' || localCounterCharacters.length > 0 ? (
                      <>
                        {/* low-sec / null-sec: jumps + rats killed in EVE's last hourly count, on the bottom line */}
                        {busy && (
                          <span className={classes.BusyBits}>
                            <span className={classes.Kills} data-al-tip={'Jumps through this system in the last hour'}>
                              J<b className={busy.j > 0 ? classes.BusyNum : classes.KillsQuiet}>{shortCount(busy.j)}</b>
                            </span>
                            <span className={classes.Kills} data-al-tip={'Rats killed here in the last hour'}>
                              R<b className={busy.r > 0 ? classes.BusyNum : classes.KillsQuiet}>{shortCount(busy.r)}</b>
                            </span>
                          </span>
                        )}
                        {/* bug 160: the word sits in the bottom line, right, inside the box (keeps off the connections) */}
                        {wantedTip !== '' && (
                          <span
                            className={clsx(classes.Wanted, wantedQuiet && classes.WantedQuiet)}
                            data-al-tip={wantedTip}
                          >
                            WANTED
                          </span>
                        )}
                        {localCounterCharacters.length > 0 && (
                          <LocalCounter
                            hasUserCharacters={nodeVars.hasUserCharacters}
                            localCounterCharacters={localCounterCharacters}
                          />
                        )}
                      </>
                    ) : null
                  }
                />
              </>
            )}
          </>
        )}
        {sigRow && <div className={classes.SigRowWash} />}
      </div>

      {nodeVars.visible && (
        <>
          {!ovOn && nodeVars.unsplashedLeft.length > 0 && (
            <div className={classes.Unsplashed}>
              <UnsplashedSignatureColumn signatures={nodeVars.unsplashedLeft} wormholesData={nodeVars.wormholesData} />
            </div>
          )}
          {!ovOn && nodeVars.unsplashedRight.length > 0 && (
            <div className={clsx(classes.Unsplashed, classes['Unsplashed--right'])}>
              <UnsplashedSignatureColumn signatures={nodeVars.unsplashedRight} wormholesData={nodeVars.wormholesData} />
            </div>
          )}
        </>
      )}

      {nodeVars.systemHighlighted === nodeVars.solarSystemId && (
        <div
          className={clsx('absolute top-[-4px] left-[-4px]', 'w-[calc(100%+8px)] h-[calc(100%+8px)]', 'animate-pulse')}
        >
          <div className="absolute left-0 top-0 w-3 h-2 border-t-2 border-l-2 border-sky-600"></div>
          <div className="absolute right-0 top-0 w-3 h-2 border-t-2 border-r-2 border-sky-600"></div>
          <div className="absolute left-0 bottom-0 w-3 h-2 border-b-2 border-l-2 border-sky-600"></div>
          <div className="absolute right-0 bottom-0 w-3 h-2 border-b-2 border-r-2 border-sky-600"></div>
        </div>
      )}

      <div className={clsx(classes.Handlers, { [classes.HandlersHome]: isHome })}>
        {(
          [
            [Position.Top, 'a', classes.HandleTop],
            [Position.Right, 'b', classes.HandleRight],
            [Position.Bottom, 'c', classes.HandleBottom],
            [Position.Left, 'd', classes.HandleLeft],
          ] as const
        ).map(([pos, id, cls]) => (
          <Handle
            key={id}
            type="source"
            className={clsx(classes.Handle, cls, {
              [classes.selected]: nodeVars.selected,
              [classes.Tick]: nodeVars.isThickConnections,
            })}
            style={{ visibility: nodeVars.showHandlers ? 'visible' : 'hidden' }}
            position={pos}
            id={id}
          />
        ))}
      </div>
    </>
  );
});

SolarSystemNodeAlliance.displayName = 'SolarSystemNodeAlliance';
