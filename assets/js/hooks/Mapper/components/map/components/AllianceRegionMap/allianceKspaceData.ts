// Alliance Map theme — k-space static data for the region map: system names / security / region,
// gates, and the dotlan-style region layouts (made by the earlier EVE Dash Map, regionlayouts.json).
// The file is /assets/alliance-kspace.json (source: assets/static/assets/), loaded the first time
// a region map is opened, then kept for the rest of the visit.

export type KspaceData = {
  regions: Record<string, string>;
  /** id -> [name, security, region id] */
  systems: Record<string, [string, number, number]>;
  gates: [number, number][];
  /** region id -> system id -> [x, y] (includes the neighbouring systems drawn round the edge) */
  layouts: Record<string, Record<string, [number, number]>>;
  /** region id -> system id -> the place a system had before it was first moved by hand (only moved systems) */
  layoutsBefore?: Record<string, Record<string, [number, number]>>;
  /** sticky points on gate lines: region id -> "<smaller system id>-<bigger system id>" -> points in layout
   *  units, running from the system named first in the key to the other */
  pins?: Record<string, Record<string, [number, number][]>>;
};

let loading: Promise<KspaceData> | null = null;
// bug 44 (1 Nov 2026): the data once it has arrived, so the region map can draw it in its very FIRST frame
// (waiting for the promise again always showed "Loading the region map…" for a few frames, even when loaded)
let loaded: KspaceData | null = null;
export const kspaceDataNow = (): KspaceData | null => loaded;

export const loadKspaceData = (): Promise<KspaceData> => {
  if (!loading) {
    loading = fetch('/assets/alliance-kspace.json')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<KspaceData>;
      })
      .then(d => {
        loaded = d;
        return d;
      })
      .catch(e => {
        loading = null; // try again next time
        throw e;
      });
  }
  return loading;
};

/** security as EVE shows it: tiny positive values round up to 0.1 */
// 31 Oct 2026: regions nobody but CCP can reach (the Jove regions) — left out of the search lists
export const HIDDEN_REGIONS = new Set(['10000004', '10000017', '10000019']); // UUA-F4, J7HZ-F, A821-A
export const secShown = (sec: number) => (sec > 0 && sec < 0.05 ? 0.1 : Math.round(sec * 10) / 10);
export const secKind = (sec: number): 'hs' | 'ls' | 'ns' => {
  const s = secShown(sec);
  return s >= 0.5 ? 'hs' : s > 0 ? 'ls' : 'ns';
};
