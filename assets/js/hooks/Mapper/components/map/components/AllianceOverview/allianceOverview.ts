// Alliance Map theme - "High level overview" (11 Dec 2026): pick a kind of site (gas, exploring, combat, mining)
// and every system on the wormhole map says how many of it are scanned there. One choice per browser tab, kept in
// memory only. The server lists every scanned site of the map (event get_alliance_overview, a read).
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

export type OverviewKind = 'gas' | 'explore' | 'combat' | 'mining' | 'hero';
// t = a wormhole's type ('' = not known), l = true when it is known which system a wormhole leads to
type SiteRow = { s: number | string; g?: string | null; n?: string | null; t?: string | null; l?: boolean | null };

// label = the menu row, line = the words on a system and in the window
export const OVERVIEW_KINDS: { kind: OverviewKind; label: string; line: string }[] = [
  { kind: 'gas', label: 'Gas', line: 'Gas sites' },
  { kind: 'explore', label: 'Exploring', line: 'Exploring sites' },
  { kind: 'combat', label: 'Combat', line: 'Combat sites' },
  { kind: 'mining', label: 'Mining', line: 'Mining sites' },
  { kind: 'hero', label: 'Ariadne Hero', line: 'Needs scanning' },
];
export const overviewLine = (kind: OverviewKind | '') => OVERVIEW_KINDS.find(k => k.kind === kind)?.line ?? '';

// a site scanned only as far as its group has no name yet
const UNSCANNED: Record<string, string> = {
  'Gas Site': 'Unscanned Gas',
  'Ore Site': 'Unscanned Ore',
  'Combat Site': 'Unscanned Combat',
  'Relic Site': 'Unscanned Relic',
  'Data Site': 'Unscanned Data',
};

// Sleeper relic and data sites (the name starts with "Forgotten" or "Unsecured") are fought like combat sites:
// they count as combat, not as exploring
const SLEEPER = /^\s*(forgotten|unsecured)\b/i;
export const overviewKindOf = (group: string, name: string): OverviewKind | null => {
  if (group === 'Gas Site') return 'gas';
  if (group === 'Ore Site') return 'mining';
  if (group === 'Combat Site') return 'combat';
  if (group === 'Relic Site' || group === 'Data Site') return SLEEPER.test(name) ? 'combat' : 'explore';
  return null;
};

// "Ariadne Hero": what is still missing about a signature - a site scanned only as far as its group, a signature
// not scanned at all, a wormhole with no type, a wormhole with no system it leads to (one wormhole can be both)
export const overviewGaps = (row: SiteRow): string[] => {
  const group = `${row.g ?? ''}`;
  if (group === 'Wormhole') {
    const out: string[] = [];
    if (`${row.t ?? ''}`.trim() === '') out.push('WH type unknown');
    if (!row.l) out.push('WH leads to unknown');
    return out;
  }
  if (UNSCANNED[group]) return `${row.n ?? ''}`.trim() === '' ? [UNSCANNED[group]] : [];
  return ['Unscanned'];
};

// the short form of a site's name for the pins on a system: a gas or ore site by its first word ("Vital Core
// Reservoir" -> "Vital"), any other site without the words that say which class of space it is for ("Core Garrison"
// -> "Garrison"), a relic or data site also without "Ruined" / "Central" and the pirate group's name
const TIER = /\b(Perimeter|Frontier|Core)\b/gi;
const PIRATES = /\b(Angel|Blood Raider|Guristas|Sansha|Serpentis)\b/gi;
// one word for each pirate relic and data site (the hacking sites of "Exploring"), whatever the first word and
// the pirate group are: [the end of the full name, the word]
const HACK_WORD: [RegExp, string][] = [
  [/\bcrystal quarry\s*$/i, 'Quarry'],
  [/\bmonument site\s*$/i, 'Monument'],
  [/\bscience outpost\s*$/i, 'Outpost'],
  [/\btemple site\s*$/i, 'Temple'],
  [/\bcommand center\s*$/i, 'Center'],
  [/\bdata mining site\s*$/i, 'Datamining'],
  [/\bsparking transmitter\s*$/i, 'Transmitter'],
  [/\bsurvey site\s*$/i, 'Survey'],
];
// one word for each combat site of wormhole space, C1 to C6 (four combat sites, two "Unsecured" data sites and two
// "Forgotten" relic sites per class); the key is the full name in small letters
const ONE_WORD: Record<string, string> = {
  'perimeter ambush point': 'Ambush',
  'perimeter camp': 'Camp',
  'phase catalyst node': 'Catalyst',
  'the line': 'Line',
  'unsecured perimeter amplifier': 'Amplifier',
  'unsecured perimeter information center': 'Information',
  'forgotten perimeter coronation platform': 'Coronation',
  'forgotten perimeter power array': 'Power',
  'perimeter checkpoint': 'Checkpoint',
  'perimeter hangar': 'Hangar',
  'the ruins of enclave cohort 27': 'Ruins',
  'sleeper data sanctuary': 'Sanctuary',
  'unsecured perimeter comms relay': 'Comms',
  'unsecured perimeter transponder farm': 'Transponder',
  'forgotten perimeter gateway': 'Gateway',
  'forgotten perimeter habitation coils': 'Habitation',
  'fortification frontier stronghold': 'Fortification',
  'outpost frontier stronghold': 'Outpost',
  'solar cell': 'Solar',
  'the oruze construct': 'Oruze',
  'unsecured frontier database': 'Database',
  'unsecured frontier receiver': 'Receiver',
  'forgotten frontier quarantine outpost': 'Quarantine',
  'forgotten frontier recursive depot': 'Recursive',
  'frontier barracks': 'Barracks',
  'frontier command post': 'Command',
  'integrated terminus': 'Terminus',
  'sleeper information sanctum': 'Sanctum',
  'unsecured frontier digital nexus': 'Nexus',
  'unsecured frontier trinary hub': 'Trinary',
  'forgotten frontier conversion module': 'Conversion',
  'forgotten frontier evacuation center': 'Evacuation',
  'core garrison': 'Garrison',
  'core stronghold': 'Stronghold',
  'oruze osobnyk': 'Osobnyk',
  'quarantine area': 'Area',
  'unsecured frontier enclave relay': 'Enclave',
  'unsecured frontier server bank': 'Server',
  'forgotten core data field': 'Field',
  'forgotten core information pen': 'Pen',
  'core citadel': 'Citadel',
  'core bastion': 'Bastion',
  'strange energy readings': 'Strange',
  'the mirror': 'Mirror',
  'unsecured core backup array': 'Backup',
  'unsecured core emergence': 'Emergence',
  'forgotten core assembly hall': 'Assembly',
  'forgotten core circuitry disassembler': 'Circuitry',
};
// blue loot of each of those sites in millions of ISK, from the wormhole sites guide sheet "Rykki's Guide 1.5" (its
// C1 to C6 tabs, the "Blue Loot" of each site, read 11 Dec 2026)
const SITE_MILLIONS: Record<string, number> = {
  'perimeter ambush point': 8.6,
  'perimeter camp': 9.6,
  'phase catalyst node': 9.0,
  'the line': 12.0,
  'unsecured perimeter amplifier': 10.2,
  'unsecured perimeter information center': 11.8,
  'forgotten perimeter coronation platform': 12.8,
  'forgotten perimeter power array': 9.2,
  'perimeter checkpoint': 12.9,
  'perimeter hangar': 15.6,
  'the ruins of enclave cohort 27': 15.6,
  'sleeper data sanctuary': 11.6,
  'unsecured perimeter comms relay': 20.2,
  'unsecured perimeter transponder farm': 26.7,
  'forgotten perimeter gateway': 19.1,
  'forgotten perimeter habitation coils': 25.4,
  'fortification frontier stronghold': 41.1,
  'outpost frontier stronghold': 45.1,
  'solar cell': 43.0,
  'the oruze construct': 44.5,
  'unsecured frontier database': 88.4,
  'unsecured frontier receiver': 75.1,
  'forgotten frontier quarantine outpost': 79.4,
  'forgotten frontier recursive depot': 92.5,
  'frontier barracks': 86.7,
  'frontier command post': 92.3,
  'integrated terminus': 56.8,
  'sleeper information sanctum': 86.1,
  'unsecured frontier digital nexus': 130.1,
  'unsecured frontier trinary hub': 91.6,
  'forgotten frontier conversion module': 146.5,
  'forgotten frontier evacuation center': 91.6,
  'core garrison': 253.4,
  'core stronghold': 234.9,
  'oruze osobnyk': 164.7,
  'quarantine area': 146.9,
  'unsecured frontier enclave relay': 329.9,
  'unsecured frontier server bank': 272.1,
  'forgotten core data field': 279.0,
  'forgotten core information pen': 332.9,
  'core citadel': 310.1,
  'core bastion': 445.6,
  'strange energy readings': 291.8,
  'the mirror': 363.2,
  'unsecured core backup array': 688.3,
  'unsecured core emergence': 627.1,
  'forgotten core assembly hall': 642.5,
  'forgotten core circuitry disassembler': 657.6,
};
const siteKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
// gas sites: the units of each fullerite in a site (EVE University wiki, the page of each site, read 11 Dec 2026)
// times the lowest Jita sell price of one unit in ISK (11 Dec 2026). The amounts are fixed, the prices move with
// the market. The server sends EVE's own average price of each gas with the list of sites (its price list is
// renewed every hour); GAS_ISK is only used until those arrive or when EVE gave none
const GAS_ISK: Record<string, number> = {
  c50: 6769,
  c60: 6452,
  c70: 8989,
  c72: 6445,
  c84: 8367,
  c28: 14240,
  c32: 21990,
  c320: 38330,
  c540: 51470,
};
const GAS_TYPE: Record<string, number> = {
  c50: 30370,
  c60: 30371,
  c70: 30372,
  c72: 30373,
  c84: 30374,
  c28: 30375,
  c32: 30376,
  c320: 30377,
  c540: 30378,
};
let gasLive: Record<string, number> = {}; // EVE's item type id -> ISK for one unit, from the server
const gasIsk = (gas: string): number => {
  const live = Number(gasLive[String(GAS_TYPE[gas])]);
  return live > 0 ? live : GAS_ISK[gas];
};
const gasIsLive = () => Object.values(GAS_TYPE).every(id => Number(gasLive[String(id)]) > 0);
const GAS_SITES: Record<string, [string, number, string, number]> = {
  'barren perimeter reservoir': ['c50', 12000, 'c60', 6000],
  'token perimeter reservoir': ['c60', 12000, 'c70', 6000],
  'minor perimeter reservoir': ['c70', 12000, 'c72', 6000],
  'ordinary perimeter reservoir': ['c72', 12000, 'c84', 6000],
  'sizeable perimeter reservoir': ['c84', 12000, 'c50', 6000],
  'sizable perimeter reservoir': ['c84', 12000, 'c50', 6000],
  'bountiful frontier reservoir': ['c28', 20000, 'c32', 4000],
  'vast frontier reservoir': ['c32', 20000, 'c28', 4000],
  'instrumental core reservoir': ['c320', 24000, 'c540', 2000],
  'vital core reservoir': ['c540', 24000, 'c320', 2000],
};
// ore sites: the units of each ore in a site (the wormhole sites guide sheet "Rykki's Guide 1.5", its Ore tab, read
// 11 Dec 2026; the ores are the "IV-Grade" kinds) times EVE's average price of one unit from the server. ORE_ISK is
// the sheet's own ISK for one unit, only used until the server's prices arrive or when EVE gave none
const ORE_TYPE: Record<string, number> = {
  arkonor: 46678,
  bistot: 46676,
  gneiss: 46679,
  hedbergite: 46680,
  kernite: 46683,
  omber: 46684,
  plagioclase: 46685,
  pyroxeres: 46686,
};
const ORE_ISK: Record<string, number> = {
  arkonor: 2573.13,
  bistot: 1972.93,
  gneiss: 1575.67,
  hedbergite: 667.66,
  kernite: 284.03,
  omber: 89.59,
  plagioclase: 20.97,
  pyroxeres: 26.27,
};
const oreIsk = (ore: string): number => {
  const live = Number(gasLive[String(ORE_TYPE[ore])]);
  return live > 0 ? live : ORE_ISK[ore];
};
const oreIsLive = () => Object.values(ORE_TYPE).every(id => Number(gasLive[String(id)]) > 0);
const ORE_SITES: Record<string, Record<string, number>> = {
  'average frontier deposit': {
    arkonor: 30000,
    bistot: 40000,
    gneiss: 450000,
    kernite: 300000,
    omber: 300000,
    pyroxeres: 700000,
  },
  'common perimeter deposit': {
    arkonor: 20000,
    bistot: 30000,
    gneiss: 40000,
    kernite: 300000,
    omber: 300000,
    pyroxeres: 520000,
  },
  'exceptional core deposit': {
    arkonor: 80000,
    bistot: 120000,
    gneiss: 160000,
    kernite: 1000000,
    omber: 1000000,
    plagioclase: 1530000,
  },
  'infrequent core deposit': {
    arkonor: 50000,
    bistot: 70000,
    gneiss: 90000,
    kernite: 800000,
    omber: 800000,
    pyroxeres: 1930000,
  },
  'isolated core deposit': { arkonor: 36000, bistot: 48000, gneiss: 72000, kernite: 720000, omber: 720000 },
  'ordinary perimeter deposit': {
    arkonor: 10000,
    bistot: 20000,
    gneiss: 20000,
    hedbergite: 200000,
    kernite: 200000,
    pyroxeres: 1620000,
  },
  'rarified core deposit': {
    arkonor: 100000,
    bistot: 160000,
    gneiss: 200000,
    kernite: 1200000,
    omber: 1000000,
    pyroxeres: 960000,
  },
  'unexceptional frontier deposit': { arkonor: 30000, bistot: 50000, gneiss: 60000, kernite: 400000, omber: 400000 },
  'unusual core deposit': { arkonor: 70000, bistot: 100000, gneiss: 120000, kernite: 800000, omber: 800000 },
  'uncommon core deposit': {
    arkonor: 40000,
    bistot: 60000,
    gneiss: 70000,
    kernite: 590000,
    omber: 600000,
    pyroxeres: 500000,
  },
};
// a gas or ore site typed by hand with only the start of its name ("Vital", "vital core") counts as the full name
// ("Vital Core Reservoir"), so it gets its ISK. The group decides: "Ordinary" is both a gas site and an ore site
const fullSiteName = (group: string, name: string): string => {
  const sites = group === 'Gas Site' ? GAS_SITES : group === 'Ore Site' ? ORE_SITES : null;
  const key = siteKey(name).replace(/^sizable\b/, 'sizeable');
  if (!sites || key === '') return name;
  const full = Object.keys(sites).find(site => site === key || site.startsWith(`${key} `));
  return full ? full.replace(/\b[a-z]/g, letter => letter.toUpperCase()) : name;
};
/** what one site is worth in millions of ISK (0 = not known): blue loot of a combat site, the gas of a gas site,
 * the ore of an ore site */
export const siteMillions = (name: string): number => {
  const key = siteKey(name);
  const blue = SITE_MILLIONS[key];
  if (blue) return blue;
  const gas = GAS_SITES[key];
  if (gas) return (gas[1] * gasIsk(gas[0]) + gas[3] * gasIsk(gas[2])) / 1e6;
  const ore = ORE_SITES[key];
  return ore ? Object.keys(ore).reduce((sum, o) => sum + ore[o] * oreIsk(o), 0) / 1e6 : 0;
};
// the heading of the rollover's ISK column says what the ISK is
const iskHead = (picked: string): string | undefined => {
  if (picked === 'combat') return 'Blue loot';
  if (picked === 'gas')
    return gasIsLive() ? "Gas at EVE's average market price" : 'Gas at Jita sell price, 11 Dec 2026';
  if (picked === 'mining')
    return oreIsLive() ? "Ore at EVE's average market price" : 'Ore at fixed prices, 11 Dec 2026';
  return undefined;
};
/** millions of ISK as people write it: 8.6m, 253m, 1.2b */
export const overviewIsk = (millions: number): string => {
  const r1 = (x: number) => (x < 10 ? String(Math.round(x * 10) / 10) : String(Math.round(x)));
  return millions >= 1000 ? `${r1(millions / 1000)}b` : `${r1(millions)}m`;
};
export const overviewShort = (group: string, name: string): string => {
  const word = ONE_WORD[siteKey(name)];
  if (word) return word;
  if (/^\s*rampant\b/i.test(name)) return 'Rampant'; // "Rampant Drone Fabricator"
  if (/^\s*collapsed drifter cache\s*$/i.test(name)) return 'Collapsed D.C.';
  if ((group === 'Gas Site' || group === 'Ore Site') && /\b(Reservoir|Deposit)\s*$/i.test(name)) {
    return name.trim().split(/\s+/)[0] || name;
  }
  if (group === 'Relic Site' || group === 'Data Site') {
    const hack = HACK_WORD.find(h => h[0].test(name));
    if (hack) return hack[1];
  }
  let s = name.replace(TIER, ' ');
  if (group === 'Relic Site' || group === 'Data Site')
    s = s.replace(/^\s*(Ruined|Central)\b/i, ' ').replace(PIRATES, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s || name;
};

// lines = each full name with its count (the rollover), pins = each short name with its count (on the system)
// millions = the blue loot of the sites here whose value is known, in millions of ISK (0 = none known)
// tip = the rollover as JSON rows (AllianceTips): each name with its count, its ISK in a column, the total last
export type OverviewSystem = {
  id: string;
  total: number;
  lines: string[];
  pins: string[];
  millions: number;
  tip: string;
};

// two lines of about 27 letters under a system's top line: how many of the pins fit inside the system (the rest
// are shown under it)
const LINE_LETTERS = 27;
export const overviewPinsShown = (pins: string[]): number => {
  let line = 0;
  let used = 0;
  let n = 0;
  for (const pin of pins) {
    const cost = pin.length + 2;
    if (used > 0 && used + cost > LINE_LETTERS) {
      if (line === 1) break;
      line = 1;
      used = 0;
    }
    used += cost;
    n += 1;
  }
  return n;
};

let kind: OverviewKind | '' = '';
let rows: SiteRow[] = [];
let bySystem: Record<string, OverviewSystem> = {};
let here: Record<string, string> = {}; // system id -> "<pin>\t<pin>\n<line>\t<line>" ('' = no match), a plain text for the store
let version = 0;
// the short names (on the pins) of data sites: under "Exploring" a data site's pin is orange-yellow, a relic site's yellow
let dataShorts = new Set<string>();
export const OV_RELIC_COLOUR = '#ffd43b';
export const OV_DATA_COLOUR = '#ffa03c';
// the sites worth a second look (a thin line inside their pin, first in the rollover): Rampant, Collapsed Drifter
// Cache, and sites not scanned to a name (also under "Ariadne Hero")
const HIGHLIGHT_PIN = /^\d+ (Rampant\b|Unknown\b|Unscanned\b|Collapsed D\.C\.)/i;
/** true when a pin ("1 Rampant") gets the thin line */
export const overviewPinIsMarked = (pin: string, _picked?: OverviewKind | '') => HIGHLIGHT_PIN.test(pin);
/** true when a pin is an unknown / unscanned site ("1 Unknown", "2 Unscanned Gas"): its colour is paler */
export const overviewPinIsUnknown = (pin: string) => /^\d+ (Unknown|Unscanned)\b/i.test(pin);
/** true when a pin ("2 Survey") is a data site */
export const overviewPinIsData = (systemId: string, pin: string) =>
  dataShorts.has(`${systemId}|${pin.slice(pin.indexOf(' ') + 1)}`);
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

// a gas site's value split by its two gases, for the rollover, the smaller cloud first: "C60:", "35m", "C50:", "83m" as
// four cells split by tabs (each a column of the rollover, so colons and numbers line up) (n = how many such sites)
const gasMid = (name: string, n: number): string => {
  const gas = GAS_SITES[siteKey(name)];
  if (!gas) return '';
  const part = (g: string, units: number) => {
    const isk = overviewIsk((n * units * gasIsk(g)) / 1e6);
    const mark = isk.endsWith('b') ? 'ib' : 'im';
    return `${g.toUpperCase()}:\t<${mark}>${isk}</${mark}>`;
  };
  return `${part(gas[2], gas[3])}\t${part(gas[0], gas[1])}`;
};

/** every system with a site of the picked kind: each name once with how many of it, most first */
export const countOverview = (list: SiteRow[], picked: OverviewKind | ''): Record<string, OverviewSystem> => {
  const counts: Record<string, Map<string, number>> = {};
  const shorts: Record<string, Map<string, number>> = {};
  const dataNames = new Set<string>(); // full names of data sites (the rollover's colour squares)
  const shortOf = new Map<string, string>(); // "<system>|<full name>" -> its short name (the same order on both)
  dataShorts = new Set<string>();
  if (picked === '') return {};
  for (const row of list) {
    const group = `${row.g ?? ''}`;
    const name = fullSiteName(group, `${row.n ?? ''}`.trim());
    const id = `${row.s}`;
    if (picked === 'hero') {
      for (const gap of overviewGaps(row)) {
        const g1 = (counts[id] ??= new Map());
        g1.set(gap, (g1.get(gap) ?? 0) + 1);
        const g2 = (shorts[id] ??= new Map());
        g2.set(gap, (g2.get(gap) ?? 0) + 1);
      }
      continue;
    }
    if (overviewKindOf(group, name) !== picked) continue;
    const label = name !== '' ? name : (UNSCANNED[group] ?? group);
    const m = (counts[id] ??= new Map());
    m.set(label, (m.get(label) ?? 0) + 1);
    const short = name !== '' ? overviewShort(group, name) : label;
    shortOf.set(`${id}|${label}`, short);
    if (group === 'Data Site') {
      dataShorts.add(`${id}|${short}`);
      dataNames.add(`${id}|${label}`);
    }
    const m2 = (shorts[id] ??= new Map());
    m2.set(short, (m2.get(short) ?? 0) + 1);
  }
  // most first; among the same count the shorter name first, so more pins fit on a system
  const byCount = (m: Map<string, number>) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))
      .map(([label, n]) => `${n} ${label}`);
  const out: Record<string, OverviewSystem> = {};
  Object.keys(counts).forEach(id => {
    let millions = 0;
    counts[id].forEach((n, label) => {
      millions += n * siteMillions(label);
    });
    const tone = (isk: string): 'im' | 'ib' => (isk.endsWith('b') ? 'ib' : 'im');
    // under "Exploring" the rollover lists relic sites first, then data sites (the same order as the key)
    // the same order on the system and in the rollover: for "Exploring" relic sites, then data sites, each with its
    // highlighted sites (Unknown, Unscanned, Collapsed Drifter Cache) first; for the other kinds the highlighted
    // sites first; within that the most first
    // the same order on the system and in the rollover: for "Exploring" relic sites, then data sites; inside each,
    // unknown / unscanned sites first, then the other highlighted ones (Rampant, Collapsed Drifter Cache), then the
    // rest; then the most first, then by the short name
    const unknown = /^\d+ (Unknown|Unscanned)\b/i;
    const rankOf = (isData: boolean, short: string, marked: boolean) =>
      (picked === 'explore' && isData ? 3 : 0) + (unknown.test(short) ? 0 : marked ? 1 : 2);
    const rest = (line: string) => line.slice(line.indexOf(' ') + 1);
    const countOf = (line: string) => Number(line.slice(0, line.indexOf(' ')));
    const sortBy = (lines: string[], key: (line: string) => [number, string]) =>
      lines
        .map(line => ({ line, k: key(line) }))
        .sort((x, y) => x.k[0] - y.k[0] || countOf(y.line) - countOf(x.line) || x.k[1].localeCompare(y.k[1]))
        .map(x => x.line);
    const ordered = sortBy(byCount(counts[id]), line => {
      const short = `${countOf(line)} ${shortOf.get(`${id}|${rest(line)}`) ?? rest(line)}`;
      return [rankOf(dataNames.has(`${id}|${rest(line)}`), short, HIGHLIGHT_PIN.test(short)), short];
    });
    const pinsOrdered = sortBy(byCount(shorts[id]), pin => [
      rankOf(dataShorts.has(`${id}|${rest(pin)}`), pin, HIGHLIGHT_PIN.test(pin)),
      pin,
    ]);
    const tipRows = ordered.map(line => {
      const cut = line.indexOf(' ');
      const each = siteMillions(line.slice(cut + 1));
      const isk = each ? overviewIsk(Number(line.slice(0, cut)) * each) : '';
      const mid = gasMid(line.slice(cut + 1), Number(line.slice(0, cut)));
      const swatch =
        picked === 'explore'
          ? dataNames.has(`${id}|${line.slice(cut + 1)}`)
            ? OV_DATA_COLOUR
            : OV_RELIC_COLOUR
          : undefined;
      return { name: line, mid, value: isk ? `${isk} ISK` : '', good: true, tone: tone(isk), swatch };
    });
    if (millions > 0) {
      const sum = overviewIsk(millions);
      tipRows.push({ name: 'Total', mid: '', value: `${sum} ISK`, good: true, tone: tone(sum), swatch: undefined });
    }
    out[id] = {
      id,
      total: [...counts[id].values()].reduce((sum, n) => sum + n, 0),
      // "2 Core Garrison, 506m ISK" where the site's blue loot is known
      lines: byCount(counts[id]).map(line => {
        const cut = line.indexOf(' ');
        const each = siteMillions(line.slice(cut + 1));
        return each ? `${line}, ${overviewIsk(Number(line.slice(0, cut)) * each)} ISK` : line;
      }),
      pins: pinsOrdered,
      millions,
      tip: JSON.stringify({
        head: millions > 0 ? iskHead(picked) : undefined,
        key:
          picked === 'explore'
            ? [
                { colour: OV_RELIC_COLOUR, text: 'Relic site' },
                { colour: OV_DATA_COLOUR, text: 'Data site' },
              ]
            : undefined,
        rows: tipRows,
      }),
    };
  });
  return out;
};

const recount = () => {
  bySystem = countOverview(rows, kind);
  const next: Record<string, string> = {};
  Object.values(bySystem).forEach(s => {
    const sum = s.millions > 0 ? overviewIsk(s.millions) : '';
    next[s.id] = `${s.pins.join('\t')}\n${s.tip}\n${sum}`;
  });
  here = next;
  version += 1;
  subs.forEach(f => f());
};

export const setOverviewKind = (next: OverviewKind | '') => {
  if (next === kind) return;
  kind = next;
  recount();
};
const setOverviewRows = (next?: SiteRow[] | null, gas?: Record<string, number> | null) => {
  rows = next ?? [];
  if (gas && Object.keys(gas).length > 0) gasLive = gas;
  recount();
};

/** '' = the overview is off */
export const useOverviewKind = () => useSyncExternalStore(subscribe, () => kind);
/** "<pin>\t<pin>\n<line>\t<line>" for this system, '' when it has no site of the picked kind */
export const useOverviewHere = (systemId: string) => useSyncExternalStore(subscribe, () => here[systemId] ?? '');
/** every system with a match (redraws when the list or the choice changes) */
export const useOverviewSystems = () => {
  useSyncExternalStore(subscribe, () => version);
  return bySystem;
};

/** reads the sites while a kind is picked, and again when anyone changes signatures */
export const useOverviewLoader = (outCommand: OutCommandHandler) => {
  const on = useOverviewKind() !== '';
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const load = useCallback(async () => {
    try {
      const res = (await outCommand({ type: OutCommand.getAllianceOverview, data: {} })) as {
        sites?: SiteRow[];
        gas?: Record<string, number>;
      };
      setOverviewRows(res?.sites, res?.gas);
    } catch (err) {
      console.error('Ariadne: could not load the sites for the high level overview', err);
    }
  }, [outCommand]);

  useEffect(() => {
    if (on) load();
    return () => clearTimeout(timer.current);
  }, [on, load]);

  useMapEventListener(event => {
    if (!on) return;
    if (event.name !== Commands.signaturesUpdated && event.name !== Commands.addSystems) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(load, 400);
  });
};
