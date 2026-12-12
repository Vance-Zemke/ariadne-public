// Alliance Map theme - "Add waypoint" (8 Dec 2026): extra stops of the route that is shown. The route list flies to
// the first stop like to any destination; on arrival the route goes on to the next one by itself.
// Only for THIS route: the stops go when the route is cleared, finished or goes to another destination.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { SystemStaticInfoShort } from '@/hooks/Mapper/types/routes';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { getRouteActions, useRouteDest } from './allianceRoute';
import classes from './AllianceRegionMap.module.scss';

// the menu row for a system: only while a route is shown, as the stops last for this route only
export const useAllianceStops = () => {
  const rd = useRouteDest();
  const hasRoute = !!rd && !rd.arrived;
  const dark = useMapRootState().storedSettings.interfaceSettings.theme === AvailableThemes.allianceDark;
  // the waypoints of the route in their order (the final destination is not one of them)
  const stopsKey = hasRoute && rd?.later?.length ? [rd.dest, ...rd.later].slice(0, -1).join(',') : '';
  const row = useCallback(
    (systemId: string): MenuItem => {
      const at = stopsKey ? stopsKey.split(',').indexOf(String(systemId)) : -1;
      // a system that is a waypoint already: the row takes it off the route again
      if (at >= 0)
        return {
          label: 'Remove waypoint',
          icon: PrimeIcons.MAP_MARKER,
          className: dark ? classes.MenuStopDark : classes.MenuStopLight,
          visible: hasRoute,
          command: () => getRouteActions()?.dropStop(at),
        };
      return {
        label: 'Add waypoint',
        icon: PrimeIcons.MAP_MARKER,
        className: dark ? classes.MenuStopDark : classes.MenuStopLight,
        visible: hasRoute,
        items: [
          { label: 'At beginning', command: () => getRouteActions()?.stopFront(String(systemId)) },
          { label: 'At end', command: () => getRouteActions()?.stopEnd(String(systemId)) },
          {
            label: 'Add waypoint (most efficient journey)',
            command: () => getRouteActions()?.stopBest(String(systemId)),
          },
        ],
      };
    },
    [hasRoute, dark, stopsKey],
  );
  return { row };
};

/** one later part of the journey: from the stop before it to `to`; path = its systems (the stop before it first),
 * null = no route found */
export type LaterLeg = { from: string; to: string; path: string[] | null };
type LegsState = { key: string; legs: LaterLeg[]; statics: Record<string, SystemStaticInfoShort> };
const NO_LEGS: LaterLeg[] = [];
const NO_STATICS: Record<string, SystemStaticInfoShort> = {};

/** the parts of the journey after the stop the route is going to now, asked from the route service like the route
 * itself; empty until every part has been answered for the stops as they are now */
export const useLaterLegs = (shortest: boolean, connKey: string) => {
  const {
    storedSettings: { settingsRoutes },
    outCommand,
  } = useMapRootState();
  const rd = useRouteDest();
  const seqKey = rd && !rd.arrived && rd.later?.length ? [rd.dest, ...rd.later].join(',') : '';
  const settingsKey = JSON.stringify(settingsRoutes ?? {});
  const [state, setState] = useState<LegsState>({ key: '', legs: NO_LEGS, statics: NO_STATICS });
  useEffect(() => {
    if (!seqKey) return;
    const seq = seqKey.split(',');
    let alive = true;
    const t = setTimeout(async () => {
      const legs: LaterLeg[] = [];
      const statics: Record<string, SystemStaticInfoShort> = {};
      for (let i = 1; i < seq.length; i++) {
        let path: string[] | null = null;
        try {
          const res = (await outCommand({
            type: OutCommand.getAllianceRoute,
            data: {
              from: seq[i - 1],
              to: seq[i],
              routes_settings: { ...JSON.parse(settingsKey), path_type: shortest ? 'shortest' : 'secure' },
            },
          })) as
            | { success?: boolean; systems?: (number | string)[]; systems_static_data?: SystemStaticInfoShort[] }
            | undefined;
          if (res?.success && res.systems?.length) {
            path = res.systems.map(String);
            for (const st of res.systems_static_data ?? []) if (st) statics[String(st.solar_system_id)] = st;
          }
        } catch {
          path = null;
        }
        if (!alive) return;
        legs.push({ from: seq[i - 1], to: seq[i], path });
      }
      setState({ key: seqKey, legs, statics });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [outCommand, seqKey, settingsKey, shortest, connKey]);
  const ok = !!seqKey && state.key === seqKey;
  return { legs: ok ? state.legs : NO_LEGS, statics: ok ? state.statics : NO_STATICS };
};

/** the waypoints of the route that is shown: system id -> its number (1 = the one the route is going to now) */
export const useWaypointNumbers = () => {
  const rd = useRouteDest();
  const key = rd && !rd.arrived && rd.later?.length ? [rd.dest, ...rd.later].slice(0, -1).join(',') : '';
  return useMemo(() => {
    const out = new Map<string, number>();
    if (key) key.split(',').forEach((id, i) => !out.has(id) && out.set(id, i + 1));
    return out;
  }, [key]);
};

/** the final destination of the route that is shown (with or without waypoints), null = no route */
export const useRouteEndId = () => {
  const rd = useRouteDest();
  if (!rd || rd.arrived) return null;
  return rd.later?.length ? rd.later[rd.later.length - 1] : rd.dest;
};

// 9 Dec 2026: the same pin for the wormhole map, drawn in the system's top line after its name (an icon on its own)
export const RoutePinIcon = ({ n, className }: { n: number | 'D'; className?: string }) => (
  <svg className={className} viewBox="0 0 20 26" style={{ pointerEvents: 'none' }}>
    <path
      d="M 10 25 L 2.6 14.25 A 8.5 8.5 0 1 1 17.4 14.25 Z"
      fill={n === 'D' ? '#238636' : '#1f6feb'}
      opacity={0.9}
      stroke="#ffffff"
      strokeWidth={1}
      strokeLinejoin="round"
    />
    <text x={10} y={10} textAnchor="middle" dominantBaseline="central" fontSize={10.6} fontWeight={700} fill="#ffffff">
      {n}
    </text>
  </svg>
);

// the sign on a waypoint system of the region map (svg units of the system box): a small map pin with the waypoint's
// number, under the system's name
const WP_BLUE = '#1f6feb';
const END_GREEN = '#238636';
// n = the waypoint's number, or 'D' for the destination (green)
export const WaypointSign = ({ w, h, n }: { w: number; h: number; n: number | 'D' }) => {
  // in the lower part of the box, under the system's name on the top line; its point stays near the bottom edge
  const top = h * 0.43;
  const ty = h * 0.95; // the pin's point
  const R = (ty - top) * 0.34; // the pin's round head
  const r = R / 0.62;
  const cx = w / 2;
  const hy = top + R; // the head's middle
  const dx = R * 0.87;
  const dy = R * 0.5;
  return (
    <g opacity={0.9} style={{ pointerEvents: 'none' }}>
      <path
        d={`M ${cx} ${ty} L ${cx - dx} ${hy + dy} A ${R} ${R} 0 1 1 ${cx + dx} ${hy + dy} Z`}
        fill={n === 'D' ? END_GREEN : WP_BLUE}
        stroke="#ffffff"
        strokeWidth={r * 0.08}
        strokeLinejoin="round"
      />
      <text
        x={cx}
        y={hy}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={R * 1.25}
        fontWeight={700}
        fill="#ffffff"
      >
        {n}
      </text>
    </g>
  );
};
