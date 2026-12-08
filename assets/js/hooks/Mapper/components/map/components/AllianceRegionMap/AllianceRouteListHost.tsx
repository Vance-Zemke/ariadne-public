// Alliance Map theme - the route list on the wormhole map (16 Nov 2026)
import { useEffect, useRef, useState } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { ContextMenu } from 'primereact/contextmenu';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { KspaceData, kspaceDataNow, loadKspaceData } from './allianceKspaceData';
import { openRegionMapPicked, requestWhPing, startRegionJump, useFollowState } from './allianceRegionStore';
import { useKspaceStats } from './allianceRegionStats';
import { useRouteDest } from './allianceRoute';
import { STRIP_W, useAllianceRouteList } from './AllianceRouteList';
import { ROUTE_TICKS, RS_TIP } from './allianceRouteTicks';
import classes from './AllianceRegionMap.module.scss';

// 16 Nov 2026: the same route list on the WORMHOLE map: down the left side whenever a route is set, with its own
// centre messages, right-click menu and warning box. Shown by the top-level AllianceRegionMap while the region map
// is closed (the region map has its own copy, so only one of the two is ever there).
const WH_LIST_TOP = 52; // below Wanderer's top bar
const NO_IDS: string[] = [];
// the "Routes settings" box under the list: closed until its link in the list is clicked (remembered)
const WH_RS_OPEN_KEY = 'alWhMapRouteSetOpen';
const readRsOpen = () => {
  try {
    return localStorage.getItem(WH_RS_OPEN_KEY) === '1';
  } catch {
    return false;
  }
};
export const AllianceRouteListHost = () => {
  const {
    data: { characters, userCharacters, mainCharacterEveId, systems },
    storedSettings: { interfaceSettings, settingsRoutes, settingsRoutesUpdate },
    outCommand,
  } = useMapRootState();
  const routeSet = !!useRouteDest();
  // the k-space data is only loaded once a route is set
  const [data, setData] = useState<KspaceData | null>(kspaceDataNow);
  useEffect(() => {
    if (!routeSet || data) return;
    let alive = true;
    loadKspaceData()
      .then(d => alive && setData(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [routeSet, data]);
  // short messages in the middle of the screen (good = the bigger green one)
  const [msg, setMsg] = useState<{ text: string; good: boolean | 'bad' } | null>(null);
  const msgTimer = useRef<ReturnType<typeof setTimeout>>();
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
    setMsg({ text, good });
    clearTimeout(msgTimer.current);
    msgTimer.current = setTimeout(() => setMsg(null), ms);
  };
  useEffect(() => () => clearTimeout(msgTimer.current), []);
  const menuRef = useRef<ContextMenu>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  // the character "Follow character" follows: the one chosen, else the main, else the first one online
  const follow = useFollowState();
  const followedId = () => {
    if (!follow.on) return null;
    const mine = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    const pick = follow.who
      ? mine.find(c => c.eve_id === follow.who)
      : (mine.find(c => c.eve_id === mainCharacterEveId) ?? mine[0]);
    return pick?.eve_id ?? null;
  };
  const { routeDest, stripPath, confirmOpen, setConfirmWhich, renderStrip, renderConfirm } = useAllianceRouteList({
    data,
    flashMe,
    showMenu: (e, items) => {
      setMenuItems(items);
      menuRef.current?.show(e);
    },
    followedId,
    // a k-space system that is on the wormhole map: the usual glide and zoom into it, then the region map (like
    // "Go to region map"); any other k-space system: straight to the region map
    showSystem: id => ((systems ?? []).some(s => String(s.id) === id) ? startRegionJump(id) : openRegionMapPicked(id)),
    showWhSystem: id => requestWhPing(id),
  });
  const [rsOpen, setRsOpen] = useState(readRsOpen);
  const showRs = (on: boolean) => {
    setRsOpen(on);
    try {
      localStorage.setItem(WH_RS_OPEN_KEY, on ? '1' : '0');
    } catch {
      // browser storage not available: the choice just isn't remembered
    }
  };
  const stats = useKspaceStats(outCommand, stripPath ?? NO_IDS);
  const stripRef = useRef<HTMLDivElement>(null);
  // Esc cancels the warning box (confirmOpen is a ref and setConfirmWhich never changes)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && confirmOpen.current) setConfirmWhich(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const theme = interfaceSettings.theme;
  if (theme !== AvailableThemes.alliance && theme !== AvailableThemes.allianceDark) return null;
  return (
    <div className={classes.WhHost} onContextMenu={e => e.preventDefault()}>
      <ContextMenu
        className={clsx('min-w-[200px]', classes.Menu)}
        model={menuItems}
        ref={menuRef}
        appendTo={document.body}
      />
      {/* the messages sit near the top of the wormhole map, one under the other, so they don't cover the chain */}
      {(badMsg || msg) && (
        <div className={classes.WhMsgCol}>
          {badMsg && <div className={clsx(classes.CentreMsg, classes.CentreMsgBad)}>{badMsg}</div>}
          {msg && <div className={clsx(classes.CentreMsg, msg.good === true && classes.CentreMsgGood)}>{msg.text}</div>}
        </div>
      )}
      {data && routeDest && (
        <div className={classes.LeftCol} style={{ top: WH_LIST_TOP, maxHeight: `calc(100% - ${WH_LIST_TOP + 8}px)` }}>
          {renderStrip({ stripRef, stats, rsOpen, showRs })}
          {/* the same "Routes settings" box as on the region map, under the list */}
          {rsOpen && (
            <div
              className={classes.Quick}
              onPointerDown={e => e.stopPropagation()}
              style={{ width: STRIP_W, pointerEvents: 'auto', flexShrink: 0 }}
            >
              <div className={classes.RsHeadRow}>
                <div className={clsx(classes.QuickHead, classes.RsHeadGrow)} data-al-tip={RS_TIP}>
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
