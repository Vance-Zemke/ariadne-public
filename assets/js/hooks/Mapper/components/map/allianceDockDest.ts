// Alliance Map theme (7 Dec 2026): a trade hub as the LAST stop of a destination sent to EVE goes to the hub's main
// station, so EVE flies to its undock. In the middle of a route, or when a route is cleared, it stays the system (no
// stop to dock on the way). Routes settings tick box "End at trade hub station" (dock_at_hub, starts ticked).
// Station numbers checked in EVE's public data (ESI /universe/stations/), 7 Dec 2026
export type HubStation = { id: string; short: string; name: string };
const HUB_STATIONS: Record<string, HubStation> = {
  '30000142': { id: '60003760', short: '4-4 CNAP', name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant' },
  '30002187': { id: '60008494', short: '8 O-EFA', name: 'Amarr VIII (Oris) - Emperor Family Academy' },
  '30002659': { id: '60011866', short: '9-20 FNAP', name: 'Dodixie IX - Moon 20 - Federation Navy Assembly Plant' },
  '30002510': { id: '60004588', short: '6-8 BTT', name: 'Rens VI - Moon 8 - Brutor Tribe Treasury' },
  '30002053': { id: '60005686', short: '8-12 BCF', name: 'Hek VIII - Moon 12 - Boundless Creation Factory' },
};

// the station a route ending in this system goes to (null: not a trade hub, or the tick box is off)
export const hubStation = (id: string | number, on: boolean): HubStation | null =>
  on ? (HUB_STATIONS[String(id)] ?? null) : null;

// set from the routes settings (useMapUserSettings)
let dockOn = true;
export const setDockAtHub = (on: boolean) => {
  dockOn = on;
};

// 7 Dec 2026: a route the user ended at a station or structure (right-click it in "Assets search" or "Full Asset
// Details"): it wins over the trade hub station; remembered by the browser (a route in parts still ends there after a
// refresh), forgotten when any other route is set
export type EndStation = { sys: string; id: string; name: string };
const END_KEY = 'alliance-route-end-station';
let endSt: EndStation | null = (() => {
  try {
    const v = localStorage.getItem(END_KEY);
    return v ? (JSON.parse(v) as EndStation) : null;
  } catch {
    return null;
  }
})();
export const setEndStation = (st: EndStation | null) => {
  if ((st?.id ?? null) === (endSt?.id ?? null) && (st?.sys ?? null) === (endSt?.sys ?? null)) return;
  endSt = st;
  try {
    if (st) localStorage.setItem(END_KEY, JSON.stringify(st));
    else localStorage.removeItem(END_KEY);
  } catch {
    // browser storage not available: kept until the page is closed
  }
};
export const getEndStation = () => endSt;

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
const roman = (r: string) => {
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    const a = ROMAN[r[i]];
    const b = ROMAN[r[i + 1]] ?? 0;
    n += a < b ? -a : a;
  }
  return n;
};
// a short name the way players write the trade hubs: "Jita IV - Moon 4 - Caldari Navy Assembly Plant" = "4-4 CNAP",
// "Amarr VIII (Oris) - Emperor Family Academy" = "8 O-EFA"; a player structure keeps its own name (after "SYSTEM - ")
export const shortStation = (name: string, id: string | number): string => {
  const m = Number(id) < 64000000 ? name.match(/^.*? ([IVXL]+)(?: \(([^)]+)\))?(?: - Moon (\d+))? - (.+)$/) : null;
  if (m) {
    const initials = m[4]
      .split(/\s+/)
      .filter(w => /^[A-Z0-9]/.test(w))
      .map(w => w[0])
      .join('');
    return `${roman(m[1])}${m[3] ? `-${m[3]}` : ''} ${m[2] ? `${m[2][0]}-` : ''}${initials}`;
  }
  const own = name.includes(' - ') ? name.slice(name.indexOf(' - ') + 3) : name;
  return own.length > 26 ? `${own.slice(0, 25)}…` : own;
};

// the station shown at the end of a route on the route strip: the one the user picked, else the trade hub's
export type EndOfRoute = { id: string; name: string; short: string; hub: boolean };
export const endStationFor = (sys: string | number, hubOn: boolean): EndOfRoute | null => {
  if (endSt && endSt.sys === String(sys))
    return { id: endSt.id, name: endSt.name, short: shortStation(endSt.name, endSt.id), hub: false };
  const h = hubStation(sys, hubOn);
  return h ? { ...h, hub: true } : null;
};

// what is sent to EVE for the end of a route; a wormhole system is never sent (EVE can't take it as a destination)
export const dockDest = (id: string | number): string =>
  endSt && endSt.sys === String(id) && Number(id) < 31000000 ? endSt.id : (hubStation(id, dockOn)?.id ?? String(id));

// the i-th waypoint of a list: the station only when it is the last one AND the end of the whole route
export const dockLastWp = (wps: string[], i: number, end: string | number | null | undefined): string =>
  i === wps.length - 1 && end != null && String(wps[i]) === String(end) ? dockDest(wps[i]) : wps[i];
