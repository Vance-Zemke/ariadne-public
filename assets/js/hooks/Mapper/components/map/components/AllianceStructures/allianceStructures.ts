// Alliance Map theme — structure icons on the system boxes, like the earlier EVE Dash Map
// (index.html: MP_ST_KIND, mpStKind, mpStGlyph). A white box with a letter: F = Fortizar, A = Astrahus...
//
// One shared list of every structure on the map (solar system id → structures), loaded once from the server
// ("get_all_structures") and loaded again whenever anyone changes a system's structures ("structures_updated").
// Each system box reads only its own system from it.
import { useSyncExternalStore } from 'react';

export type MapStructure = {
  id: string;
  name: string;
  structure_type?: string | null;
  structure_type_id?: string | null;
  owner_ticker?: string | null;
  status?: string | null;
};

type All = Record<string, MapStructure[]>;

let all: All = {};
const listeners = new Set<() => void>();

// Order of the structure icons on a system box (19 Oct 2026): Fortizar first, then Astrahus, Raitaru,
// Athanor, then the rest by kind, biggest first. Anything not in this list goes last. Before this the icons came
// in whatever order the server sent them (Wanderer itself has no order). The box shows at most 6 icons, so the
// least important ones are the ones folded into "+N".
const STRUCTURE_ORDER = [
  'fortizar',
  'astrahus',
  'raitaru',
  'athanor',
  'keepstar',
  'sotiyo',
  'azbel',
  'tatara',
  'metenox moon drill',
];
const structureRank = (type?: string | null) => {
  const t = String(type || '').toLowerCase();
  const i = STRUCTURE_ORDER.indexOf(t);
  if (i >= 0) return i;
  if (/fortizar/.test(t)) return 0; // faction Fortizars ('Moreau' Fortizar etc.)
  if (/keepstar/.test(t)) return STRUCTURE_ORDER.indexOf('keepstar'); // Upwell Palatine Keepstar
  return STRUCTURE_ORDER.length;
};
// same type → by name (then id), so icons don't swap places when the map reloads
export const sortStructures = (list: MapStructure[]): MapStructure[] =>
  [...list].sort(
    (a, b) =>
      structureRank(a.structure_type) - structureRank(b.structure_type) ||
      String(a.name || '').localeCompare(String(b.name || '')) ||
      String(a.id).localeCompare(String(b.id)),
  );

export function setAllStructures(next: All | null | undefined) {
  all =
    next && typeof next === 'object'
      ? Object.fromEntries(
          Object.entries(next).map(([sys, list]) => [sys, Array.isArray(list) ? sortStructures(list) : []]),
        )
      : {};
  listeners.forEach(l => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const EMPTY: MapStructure[] = [];

// the structures in one system (same list object until something changes, so boxes only redraw when needed)
export function useSystemStructuresOnMap(solarSystemId: string | number): MapStructure[] {
  return useSyncExternalStore(subscribe, () => all[String(solarSystemId)] ?? EMPTY);
}

// [kind, letter, size] — kind picks nothing visual yet (all boxes are white with a black letter, like the
// EVE Dash Map) but is kept for the tooltip: citadel / engineering complex / refinery...
type Kind = 'cit' | 'eng' | 'ref' | 'drill' | 'nav' | 'pos' | 'other';
const KIND: Record<string, [Kind, string, string]> = {
  astrahus: ['cit', 'A', 'M'],
  fortizar: ['cit', 'F', 'L'],
  keepstar: ['cit', 'K', 'XL'],
  'upwell palatine keepstar': ['cit', 'K', 'XL'],
  raitaru: ['eng', 'R', 'M'],
  azbel: ['eng', 'Az', 'L'],
  sotiyo: ['eng', 'S', 'XL'],
  athanor: ['ref', 'At', 'M'],
  tatara: ['ref', 'T', 'L'],
  'metenox moon drill': ['drill', 'Mx', ''],
  'ansiblex jump bridge': ['nav', 'J', ''],
  'pharolux cyno beacon': ['nav', 'Cb', ''],
  'tenebrex cyno jammer': ['nav', 'CJ', ''],
};
const KIND_NAME: Record<Kind, string> = {
  cit: 'Citadel',
  eng: 'Engineering complex',
  ref: 'Refinery',
  drill: 'Moon drill',
  nav: 'Navigation structure',
  pos: 'POS tower',
  other: 'Structure',
};

export function structureKind(type?: string | null): [Kind, string, string] {
  const t = String(type || '').toLowerCase();
  if (KIND[t]) return KIND[t];
  if (/fortizar/.test(t)) return ['cit', 'F', 'L']; // faction Fortizars ('Moreau' Fortizar etc.)
  if (/control tower/.test(t)) return ['pos', 'P', /small/.test(t) ? 'S' : /medium/.test(t) ? 'M' : 'L'];
  return ['other', '?', ''];
}

// hover text: "Fortizar — Citadel (L)" / "Home Fort" / owner / status
export function structureTitle(st: MapStructure): string {
  const [kind, , size] = structureKind(st.structure_type);
  const lines = [`${st.structure_type || 'Unknown type'} — ${KIND_NAME[kind]}${size ? ` (${size})` : ''}`];
  if (st.name) lines.push(`"${st.name}"`);
  if (st.owner_ticker) lines.push(`Owner: [${st.owner_ticker}]`);
  if (st.status && st.status !== 'Powered') lines.push(`Status: ${st.status}`);
  return lines.join('\n');
}

// the whole list (so the structure-marks layer redraws when icons come or go)
export const useAllStructures = () => useSyncExternalStore(subscribe, () => all);
