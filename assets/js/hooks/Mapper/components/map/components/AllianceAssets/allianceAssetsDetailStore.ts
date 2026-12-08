// Alliance Map theme — bug 112 (6 Nov 2026): which system's "Details" window is open (per tab, not saved)
import { useSyncExternalStore } from 'react';

// 5 Dec 2026: the window has two forms. 'full' = "Full Asset Details": every ship and everything else, nothing to
// tick, freighters are ships like any other. 'suitcase' = "Suitcasing": the suitcases area + tick boxes to plan
// what to move out (wormhole systems).
export type AssetsDetailMode = 'full' | 'suitcase';
let openId: string | null = null;
let openMode: AssetsDetailMode = 'full';
const subs = new Set<() => void>();
const tell = () => subs.forEach(f => f());

export const openAssetsDetail = (systemId: string, mode: AssetsDetailMode = 'full') => {
  openId = systemId;
  openMode = mode;
  tell();
};
export const closeAssetsDetail = () => {
  openId = null;
  tell();
};
export const useAssetsDetailSystem = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => openId,
  );
export const useAssetsDetailMode = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => openMode,
  );

// what the server sends back (get_alliance_assets_detail); value = ISK (EVE's average price)
// 5 Dec 2026: one row per assembled ship. id = that ship, own = the name its owner gave it, owner = the character
// it belongs to, fit = its fit as EFT text (pyfa and EVE's fitting window read that)
export type DetailHull = {
  id: string;
  name: string;
  own?: string | null;
  owner?: string;
  place?: string | null; // the station or structure it is in
  place_id?: string | null; // 7 Dec 2026: its own number (right-click it for routes)
  fit?: string;
  // the same fit for the fit window: sections (hull, each rack, each bay) of rows; n = the line, v = its ISK,
  // m = the module's kind (faction / deadspace / officer / abyssal) when it has one
  fit_rows?: { n: string; v: number; m?: string | null }[][];
  count: number;
  volume: number;
  value: number;
  freighter?: boolean;
  // bug 113: the ship's packaged volume + 1 when it has cargo inside (a Bowhead's bay can't take that)
  packaged?: number | null;
  cargo_units?: number;
};
export type DetailItem = { name: string; qty: number; volume: number; value: number };
export type DetailGroup = { name: string; volume: number; value: number; items: DetailItem[] };
// bug 113 suitcases: one assembled freighter here. cap = its cargo hold, smb = its ship bay (Bowhead), mult = what
// its fitted cargo expanders multiply the hold by; loaded_* = what is already inside it
export type Suitcase = {
  id: string;
  type_id: number;
  name: string;
  owner: string;
  cap: number;
  smb: number;
  mult: number;
  loaded_cargo: number;
  loaded_bay: number;
  loaded_value: number;
};
// for "Add a freighter" (sizes from EVE)
export type FreighterType = { type_id: number; name: string; cap: number; smb: number };
export type AssetsDetail = {
  hulls: DetailHull[];
  groups: DetailGroup[];
  suitcases?: Suitcase[];
  freighter_types?: FreighterType[];
  pods?: { count: number; value: number };
  error?: boolean;
};

// the tick box key of the assembled ships heading (groups use their own name)
export const SHIPS_KEY = '__ships';
// each ship row has its own tick box too (6 Nov 2026); since 5 Dec 2026 by the ship's own id
export const hullKey = (id: string) => `hull:${id}`;
export const hullCounted = (off: Set<string>, id: string) => !off.has(SHIPS_KEY) && !off.has(hullKey(id));
// Nighthawk "Ratter"; a ship whose name was not read: Nighthawk "no name"
export const hullLabel = (h: DetailHull) => `${h.name} "${h.own || 'no name'}"`;
// and each item row (6 Nov 2026: "add tick boxes to everything on the list")
export const itemKey = (group: string, name: string) => `item:${group}:${name}`;
export const itemCounted = (off: Set<string>, group: string, name: string) =>
  !off.has(group) && !off.has(itemKey(group, name));
// a group's counted volume (only its ticked items)
export const groupCounted = (off: Set<string>, g: DetailGroup) =>
  g.items.filter(i => itemCounted(off, g.name, i.name)).reduce((a, i) => a + i.volume, 0);

// biggest volume first, but P0…P4 + P(other) always together in that order, where the biggest of them would be
// (6 Nov 2026: "it's silly to have them all over the list")
const P_ORDER = ['P0 (raw planetary)', 'P1', 'P2', 'P3', 'P4', 'P(other)'];
export const orderGroups = (groups: DetailGroup[]) => {
  const sorted = [...groups].sort((a, b) => b.volume - a.volume || a.name.localeCompare(b.name));
  const at = sorted.findIndex(g => P_ORDER.includes(g.name));
  if (at < 0) return sorted;
  const p = sorted
    .filter(g => P_ORDER.includes(g.name))
    .sort((a, b) => P_ORDER.indexOf(a.name) - P_ORDER.indexOf(b.name));
  const rest = sorted.filter(g => !P_ORDER.includes(g.name));
  return [...rest.slice(0, at), ...p, ...rest.slice(at)];
};

// the 3 totals, counting only ticked headings
export const detailTotals = (d: AssetsDetail, off: Set<string>) => {
  const ships = d.hulls.filter(h => hullCounted(off, h.id)).reduce((a, h) => a + h.volume, 0);
  const other = d.groups.reduce((a, g) => a + groupCounted(off, g), 0);
  // ISK of the ticked hulls + items (6 Nov 2026: shown in the title bar next to the selected volume)
  const value =
    d.hulls.filter(h => hullCounted(off, h.id)).reduce((a, h) => a + h.value, 0) +
    d.groups.reduce(
      (a, g) => a + g.items.filter(i => itemCounted(off, g.name, i.name)).reduce((b, i) => b + i.value, 0),
      0,
    );
  return { ships, other, total: ships + other, value };
};

// "1,250,000 m³" (whole numbers; under 10 m³ one decimal)
export const m3 = (v: number) => `${(v < 10 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('en-US')} m³`;

// the spreadsheet file (Excel / Google Sheets): one row per assembled ship / item type, totals use the ticks
export const detailCsv = (systemName: string, d: AssetsDetail, off: Set<string>) => {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const t = detailTotals(d, off);
  const lines = [
    [q('System'), q(systemName)].join(','),
    [q('Total volume counted (m3)'), Math.round(t.total)].join(','),
    [q('Assembled/Unpackaged ships (m3)'), Math.round(t.ships)].join(','),
    [q('Everything else (m3)'), Math.round(t.other)].join(','),
    q('Shuttles and containers themselves not included; things fitted to or inside assembled ships not included'),
    '',
    ['Section', 'Group', 'Counted', 'Name', 'Quantity', 'Volume (m3)', 'Value (ISK)'].map(q).join(','),
    ...d.hulls.map(h =>
      [
        q('Assembled/Unpackaged ships'),
        q(h.freighter ? 'Freighter' : ''),
        q(hullCounted(off, h.id) ? 'yes' : 'no'),
        q(hullLabel(h) + (h.owner ? ` (${h.owner})` : '')),
        h.count,
        h.volume,
        h.value,
      ].join(','),
    ),
    ...orderGroups(d.groups).flatMap(g =>
      g.items.map(i =>
        [
          q('Everything else'),
          q(g.name),
          q(itemCounted(off, g.name, i.name) ? 'yes' : 'no'),
          q(i.name),
          i.qty,
          i.volume,
          i.value,
        ].join(','),
      ),
    ),
  ];
  return '﻿' + lines.join('\r\n');
};
