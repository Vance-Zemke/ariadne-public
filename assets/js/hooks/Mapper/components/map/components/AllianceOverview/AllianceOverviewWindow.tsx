// Alliance Map theme - "High level overview" (11 Dec 2026): the small window that lists every system with a site
// of the picked kind. It also keeps the list of sites up to date while a kind is picked.
import { PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { emitMapEvent } from '@/hooks/Mapper/events';
import { Commands } from '@/hooks/Mapper/types/mapHandlers';
import classes from './AllianceOverview.module.scss';
import { mapBtnPos } from '../AllianceRegionMap/allianceMapBtnPos';
import { onPilotClick, useRegionMapSystem } from '../AllianceRegionMap/allianceRegionStore';
import {
  OVERVIEW_KINDS,
  overviewLine,
  setOverviewKind,
  useOverviewKind,
  useOverviewLoader,
  useOverviewSystems,
} from './allianceOverview';

const SHOW_WINDOW = false; // 11 Dec 2026: the sites are shown on the systems instead; true brings the window back
const LS_POS = 'alOverviewWinPos';
const WIN_W = 300;
const readWinPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_POS) ?? 'null');
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? v : null;
  } catch {
    return null;
  }
};
const clampWin = (x: number, y: number) => ({
  x: Math.round(Math.max(0, Math.min(x, window.innerWidth - WIN_W))),
  y: Math.round(Math.max(0, Math.min(y, window.innerHeight - 60))),
});

export const AllianceOverviewWindow = () => {
  const { outCommand } = useMapState();
  const {
    data: { systems },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  useOverviewLoader(outCommand);
  const kind = useOverviewKind();
  const found = useOverviewSystems();
  const [winPos, setWinPos] = useState(readWinPos);
  const ref = useRef<HTMLDivElement>(null);

  // only systems that are on the map now, most sites first
  const list = useMemo(
    () =>
      systems
        .filter(s => found[String(s.id)])
        .map(s => ({
          ...found[String(s.id)],
          name: s.system_static_info?.solar_system_name ?? s.name ?? String(s.id),
        }))
        .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
    [systems, found],
  );

  const isDark = interfaceSettings.theme === AvailableThemes.allianceDark;
  const ours = isDark || interfaceSettings.theme === AvailableThemes.alliance;

  // 12 Dec 2026: while a kind is picked a small bar under the top bar says so; its cross switches the overview off.
  // It sits near the top of the wormhole map (its top edge measured), so people don't forget the overview is on
  const [mapTop, setMapTop] = useState(0);
  useEffect(() => {
    if (kind === '') return;
    const measure = () => {
      // under the wormhole map's row of buttons ("Region map" ...), so it never covers them
      const flow = document.querySelector('.react-flow');
      const btn = mapBtnPos();
      setMapTop(btn ? btn.bottom + 4 : (flow ? Math.round(flow.getBoundingClientRect().top) : 0) + 40);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [kind]);
  // the overview ends when the person leaves the wormhole map's view: the region map opens, a portrait is clicked,
  // or Esc is pressed
  const regionOpen = useRegionMapSystem() != null;
  useEffect(() => {
    if (kind === '') return;
    if (regionOpen) {
      setOverviewKind('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverviewKind('');
    };
    // a right-click on any system of the wormhole map
    const onMenu = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest('.react-flow__node')) setOverviewKind('');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('contextmenu', onMenu, true);
    const off = onPilotClick(() => setOverviewKind(''));
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('contextmenu', onMenu, true);
      off();
    };
  }, [kind, regionOpen]);
  const banner =
    kind !== '' && ours
      ? createPortal(
          <div
            className={clsx(classes.BannerWrap, isDark && classes.Dark)}
            style={{ top: mapTop + 12 }}
            onContextMenu={e => e.stopPropagation()}
          >
            <div className={classes.Banner}>
              <div className={classes.BannerRow}>
                <span>High Level Overview mode:</span>
                <select
                  className={classes.Pick}
                  value={kind}
                  onChange={e => setOverviewKind(e.target.value as (typeof OVERVIEW_KINDS)[number]['kind'])}
                >
                  {OVERVIEW_KINDS.map(k => (
                    <option key={k.kind} value={k.kind}>
                      {k.label}
                    </option>
                  ))}
                </select>
                <button type="button" className={clsx(classes.X, classes.BannerX)} onClick={() => setOverviewKind('')}>
                  ✕
                </button>
              </div>
              <div className={classes.BannerNote}>Hover over a system for more details.</div>
            </div>
            <div className={classes.BannerWarn}>Warning! Some information is not shown while you are in this mode.</div>
          </div>,
          document.body,
        )
      : null;
  if (!SHOW_WINDOW || kind === '' || !ours) return banner;

  const startDrag = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    e.preventDefault();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let last: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      last = clampWin(ev.clientX - dx, ev.clientY - dy);
      setWinPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        if (last) window.localStorage.setItem(LS_POS, JSON.stringify(last));
      } catch {
        // the place is kept for this visit only
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const pos = winPos ? clampWin(winPos.x, winPos.y) : null;
  const words = overviewLine(kind);
  const win = createPortal(
    <div
      ref={ref}
      className={clsx(classes.Win, isDark && classes.Dark)}
      style={pos ? { left: pos.x, top: pos.y } : { left: `calc(50% - ${WIN_W / 2}px)`, top: '25vh' }}
      onContextMenu={e => e.stopPropagation()}
    >
      <div className={classes.Head} onPointerDown={startDrag}>
        <span>High level overview: {words}</span>
        <button
          type="button"
          className={classes.X}
          onPointerDown={e => e.stopPropagation()}
          onClick={() => setOverviewKind('')}
        >
          ✕
        </button>
      </div>
      <div className={classes.Body}>
        {list.length === 0 && <div className={classes.Empty}>No {words.toLowerCase()} are scanned on this map.</div>}
        {list.map(s => (
          <div key={s.id}>
            <div className={classes.Sys} onClick={() => emitMapEvent({ name: Commands.centerSystem, data: s.id })}>
              {s.name}
            </div>
            {s.lines.map(line => (
              <div key={line} className={classes.Line}>
                {line}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
  return (
    <>
      {banner}
      {win}
    </>
  );
};
