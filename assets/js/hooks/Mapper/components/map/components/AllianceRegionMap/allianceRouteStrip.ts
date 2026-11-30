// Alliance Map theme — the route strip on the region map (19 Oct 2026).
// One route from your pilot to the system picked with "Plan route here", worked out by Wanderer's own route
// service (through the map's wormholes, with your Wanderer Routes window settings), shown down the left side.
import { useEffect, useRef, useState } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { RoutesType } from '@/hooks/Mapper/mapRootProvider/types';
import { SystemStaticInfoShort } from '@/hooks/Mapper/types/routes';

export type StripRoute = {
  from: string;
  to: string;
  shortest: boolean;
  path: string[];
  statics: Record<string, SystemStaticInfoShort>;
};
export type StripState = { loading: boolean; failed: boolean; route: StripRoute | null };

type Reply = {
  success?: boolean;
  systems?: (number | string)[];
  systems_static_data?: SystemStaticInfoShort[];
  error?: boolean;
};

// "Show shortest" tick box, remembered in this browser (ticked = shortest, unticked = safest)
const SHORTEST_KEY = 'alRegionMapShortest';
export const readShortest = () => {
  try {
    return localStorage.getItem(SHORTEST_KEY) !== '0';
  } catch {
    return true;
  }
};
export const writeShortest = (on: boolean) => {
  try {
    localStorage.setItem(SHORTEST_KEY, on ? '1' : '0');
  } catch {
    // browser storage not available: the tick box just isn't remembered
  }
};

/** asks the server for the route whenever the destination, the settings, "Show shortest" or the map's wormholes
 * (connKey) change, or the pilot moves OFF the route. (24 Nov 2026) A pilot who moves ALONG the route keeps the
 * rest of that same route: asked again from the next system, the route service may answer with another route
 * of the same number of jumps, and the list would no longer be the route that was sent to EVE */
export const useStripRoute = (
  outCommand: OutCommandHandler,
  from: string | null,
  to: string | null,
  settings: RoutesType,
  shortest: boolean,
  connKey: string,
): StripState => {
  const [state, setState] = useState<StripState>({ loading: false, failed: false, route: null });
  const settingsKey = JSON.stringify(settings ?? {});
  const kept = useRef<{ key: string; route: StripRoute } | null>(null);

  useEffect(() => {
    if (!from || !to) {
      setState({ loading: false, failed: false, route: null });
      if (!to) kept.current = null;
      return;
    }
    const key = `${to}|${settingsKey}|${shortest}|${connKey}`;
    const at = kept.current?.key === key ? kept.current.route.path.indexOf(from) : -1;
    if (kept.current && at >= 0) {
      const route = { ...kept.current.route, from, path: kept.current.route.path.slice(at) };
      kept.current = { key, route };
      setState({ loading: false, failed: false, route });
      return;
    }
    let alive = true;
    // a new destination clears the old strip; a move / setting change keeps it until the new one arrives
    setState(s => ({
      loading: true,
      failed: false,
      route: s.route && s.route.to === to ? s.route : null,
    }));
    const t = setTimeout(async () => {
      try {
        const res = (await outCommand({
          type: OutCommand.getAllianceRoute,
          data: {
            from,
            to,
            routes_settings: { ...JSON.parse(settingsKey), path_type: shortest ? 'shortest' : 'secure' },
          },
        })) as Reply | undefined;
        if (!alive) return;
        const path = (res?.systems ?? []).map(String);
        if (!res?.success || !path.length) {
          setState({ loading: false, failed: true, route: null });
          return;
        }
        const statics: Record<string, SystemStaticInfoShort> = {};
        for (const s of res.systems_static_data ?? []) if (s) statics[String(s.solar_system_id)] = s;
        const route = { from, to, shortest, path, statics };
        kept.current = { key, route };
        setState({ loading: false, failed: false, route });
      } catch (e) {
        console.error('Ariadne: could not load the route', e);
        if (alive) setState({ loading: false, failed: true, route: null });
      }
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [outCommand, from, to, settingsKey, shortest, connKey]);

  return state;
};
