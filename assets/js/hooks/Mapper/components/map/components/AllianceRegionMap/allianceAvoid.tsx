// Alliance Map theme - "Avoid system" (7 Dec 2026): the user's own list of systems that routes go round. It is
// the "avoid" list of the Routes settings, which the route service already reads; kept in this browser.
// 8 Dec 2026 (his choice): only for THIS route - the list empties when the route is cleared, finished or goes elsewhere
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic.ts';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { getRouteActions, useRouteDest } from './allianceRoute';
import { KspaceData, kspaceDataNow, loadKspaceData } from './allianceKspaceData';
import { routePilotOf } from './AllianceRouteList';
import classes from './AllianceRegionMap.module.scss';

// 8 Dec 2026 (his wish): a coloured no-entry sign (red circle, white bar) for everything about "Avoid system"
const NE_RED = '#d32f2f';
export const NoEntryIcon = ({ size = 14, className }: { size?: number; className?: string }) => (
  <svg
    className={className}
    width={size}
    height={size}
    viewBox="0 0 20 20"
    style={{ flex: 'none', verticalAlign: 'middle', overflow: 'visible' }}
    aria-hidden
  >
    <circle cx={10} cy={10} r={9} fill={NE_RED} stroke="#ffffff" strokeWidth={1.2} />
    <rect x={4} y={8} width={12} height={4} rx={0.8} fill="#ffffff" />
  </svg>
);
// the big sign on an avoided system of the region map (svg units of the system box), see-through so the name reads
export const NoEntrySign = ({ w, h }: { w: number; h: number }) => {
  const r = Math.min(w, h) * 0.46;
  return (
    <g opacity={0.6} style={{ pointerEvents: 'none' }}>
      <circle cx={w / 2} cy={h / 2} r={r} fill={NE_RED} stroke="#ffffff" strokeWidth={r * 0.08} />
      <rect x={w / 2 - r * 0.66} y={h / 2 - r * 0.2} width={r * 1.32} height={r * 0.4} rx={r * 0.06} fill="#ffffff" />
    </g>
  );
};

export const useAllianceAvoid = () => {
  const {
    storedSettings: { settingsRoutes, settingsRoutesUpdate },
  } = useMapRootState();
  const key = (settingsRoutes.avoid ?? []).join(',');
  const ids = useMemo(() => (key ? key.split(',') : []), [key]);
  const set = useMemo(() => new Set(ids), [ids]);
  const toggle = useCallback(
    (systemId: string) => {
      const n = Number(systemId);
      if (!Number.isFinite(n)) return;
      settingsRoutesUpdate(p => {
        const cur = p.avoid ?? [];
        return { ...p, avoid: cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n] };
      });
      // a route that is SET is set again once the new route is being asked for, so EVE flies round it too
      setTimeout(() => getRouteActions()?.redoRoute(), 300);
    },
    [settingsRoutesUpdate],
  );
  // empties the list (a new route starts with nothing avoided)
  const clear = useCallback(
    () => settingsRoutesUpdate(p => (p.avoid?.length ? { ...p, avoid: [] } : p)),
    [settingsRoutesUpdate],
  );
  // the menu row for a system: only while a route is shown, as an avoid lasts for this route only
  const rd = useRouteDest();
  const hasRoute = !!rd && !rd.arrived;
  // 28 Dec 2026 (his bug): the two ends of the route can't be avoided - its destination (there would be no route)
  // and the system the route's character is in
  const {
    data: { characters, userCharacters, mainCharacterEveId },
  } = useMapRootState();
  const startId = useMemo(() => {
    const c = rd ? routePilotOf(rd, characters, userCharacters, mainCharacterEveId) : null;
    const at = c?.online ? c.location?.solar_system_id : null;
    return at == null ? '' : String(at);
  }, [rd, characters, userCharacters, mainCharacterEveId]);
  const dark = useMapRootState().storedSettings.interfaceSettings.theme === AvailableThemes.allianceDark;
  const avoidClass = dark ? classes.MenuAvoidDark : classes.MenuAvoidLight;
  const row = useCallback(
    (systemId: string): MenuItem =>
      set.has(String(systemId))
        ? {
            label: 'Stop avoiding system',
            icon: PrimeIcons.CHECK_CIRCLE,
            className: avoidClass,
            command: () => toggle(systemId),
          }
        : {
            label: 'Avoid system (this route only)',
            className: avoidClass,
            icon: <NoEntryIcon size={15} className="p-menuitem-icon" />,
            command: () => toggle(systemId),
            visible: hasRoute && String(systemId) !== String(rd?.dest) && String(systemId) !== startId,
          },
    [set, toggle, hasRoute, avoidClass, rd?.dest, startId],
  );
  // 28 Dec 2026 (his wish): "Clear route" with the other route rows, while a route is shown
  const clearRow = useCallback(
    (): MenuItem => ({
      label: 'Clear route',
      icon: PrimeIcons.TIMES,
      command: () => getRouteActions()?.clearRoute(),
      visible: !!rd,
    }),
    [rd],
  );
  return { ids, set, toggle, row, clear, clearRow };
};

// 8 Dec 2026: mounted ONCE (in the route list hook): no route, a finished route, or a route to another destination
// empties the list; the same route set again ("Avoid system" redoing a SET route) keeps it
export const useAvoidOnlyThisRoute = () => {
  const { ids, clear } = useAllianceAvoid();
  const rd = useRouteDest();
  const key = rd && !rd.arrived ? String(rd.rid ?? rd.setAt) : '';
  const n = ids.length;
  const prev = useRef<string | null>(null);
  useEffect(() => {
    if (!key && n) clear();
  }, [key, n, clear]);
  useEffect(() => {
    if (prev.current !== null && prev.current !== key && n) clear();
    prev.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
};

// the last lines of the route strip (was: the "Routes settings" box on both maps): every avoided system with a cross to take it off
export const AllianceAvoidList = () => {
  const {
    data: { systems },
  } = useMapRootState();
  const { ids, toggle } = useAllianceAvoid();
  const [data, setData] = useState<KspaceData | null>(kspaceDataNow);
  useEffect(() => {
    let alive = true;
    if (ids.length && !data)
      void loadKspaceData()
        .then(d => alive && setData(d))
        .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [ids.length, data]);
  if (!ids.length) return null;
  const nameOf = (id: string) =>
    data?.systems[id]?.[0] ??
    getSystemStaticInfo(id)?.solar_system_name ??
    (systems ?? []).find(s => String(s.id) === id)?.system_static_info?.solar_system_name ??
    id;
  return (
    <div className={classes.RsAvoid}>
      <div className={classes.RsAvoidHead}>
        <NoEntryIcon /> Avoided systems (only for this route): <NoEntryIcon />
      </div>
      {ids.map(id => (
        <div key={id} className={classes.RsAvoidRow}>
          <span className={classes.RsAvoidName}>
            <NoEntryIcon /> {nameOf(id)}
          </span>
          <span className={classes.RsAvoidX} onClick={() => toggle(id)} data-al-tip="Stop avoiding system">
            ✕
          </span>
        </div>
      ))}
    </div>
  );
};
