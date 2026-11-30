// Alliance Map theme — bug 113 (7 Nov 2026): the "suitcase calculation": works out whether the ticked things fit into the
// freighters you choose as "suitcases", or whether you need more space.
// Only the ticked rows of the Details window are packed. EVE cargo is just m³ (no shapes), so this is plain filling:
// most valuable per m³ first (what doesn't fit is the cheapest stuff), stacks may be split like in EVE.
// Assembled ships only go into a ship maintenance bay (Bowhead). A freighter's own hull is never packed (it flies).
import { AssetsDetail, hullCounted, itemCounted } from './allianceAssetsDetailStore';

// one suitcase as the window knows it (an assembled freighter here, or one added by hand)
export type Bag = {
  key: string;
  name: string;
  owner: string | null; // null = added by hand ("borrowed")
  typeId?: number; // the freighter's EVE type (bug 113 part 2: which skill to read)
  cap: number;
  smb: number;
  mult: number;
  loadedCargo: number;
  loadedBay: number;
  loadedValue: number;
};

export type Line = { name: string; qty: number; volume: number; value: number; warn?: boolean };

export type BagResult = {
  key: string;
  cargoCap: number;
  bayCap: number;
  cargoUsed: number; // incl. what was already inside
  bayUsed: number;
  cargo: Line[];
  bay: Line[];
};

export type PackResult = {
  bags: Map<string, BagResult>;
  left: Line[]; // what doesn't fit
  leftVolume: number;
  leftValue: number;
  repackVolume: number; // the left-over assembled ships, if they were repackaged
};

// EVE: every freighter skill level = +5 % cargo hold; for the Bowhead (has a ship bay) +5 % ship bay instead.
// Fitted cargo expanders multiply the cargo hold (no stacking penalty — checked: Obelisk 550,000 x 1.275^3 = 1,139,970)
export const bagSizes = (b: Pick<Bag, 'cap' | 'smb' | 'mult'>, level: number) => {
  const skill = 1 + 0.05 * level;
  return b.smb > 0 ? { cargo: b.cap * b.mult, bay: b.smb * skill } : { cargo: b.cap * b.mult * skill, bay: 0 };
};

const addLine = (lines: Line[], l: Line) => {
  const old = lines.find(x => x.name === l.name);
  if (old) {
    old.qty += l.qty;
    old.volume += l.volume;
    old.value += l.value;
    old.warn = old.warn || l.warn;
  } else lines.push({ ...l });
};

const EPS = 1e-6;

// unused = freighters here whose "use as suitcase" box is unticked: what is already inside them is left over too
export const pack = (
  d: AssetsDetail,
  off: Set<string>,
  bags: Bag[],
  level: (key: string) => number,
  unused: Bag[] = [],
): PackResult => {
  const res = new Map<string, BagResult>();
  bags.forEach(b => {
    const s = bagSizes(b, level(b.key));
    res.set(b.key, {
      key: b.key,
      cargoCap: s.cargo,
      bayCap: s.bay,
      cargoUsed: b.loadedCargo,
      bayUsed: b.loadedBay,
      cargo: [],
      bay: [],
    });
  });
  const left: Line[] = [];
  let repackVolume = 0;
  const all = [...res.values()];

  // 1. everything else (ticked item rows), most valuable per m³ first
  const pieces = d.groups
    .flatMap(g =>
      g.items
        .filter(i => itemCounted(off, g.name, i.name) && i.qty > 0 && i.volume > 0)
        .map(i => ({ name: i.name, qty: i.qty, unitVol: i.volume / i.qty, unitVal: i.value / i.qty })),
    )
    .sort((a, b) => b.unitVal / b.unitVol - a.unitVal / a.unitVol);
  // biggest hold first
  const holds = [...all].sort((a, b) => b.cargoCap - a.cargoCap);
  pieces.forEach(p => {
    let rest = p.qty;
    for (const h of holds) {
      if (rest <= 0) break;
      const fit = Math.min(rest, Math.floor((h.cargoCap - h.cargoUsed + EPS) / p.unitVol));
      if (fit <= 0) continue;
      h.cargoUsed += fit * p.unitVol;
      addLine(h.cargo, { name: p.name, qty: fit, volume: fit * p.unitVol, value: fit * p.unitVal });
      rest -= fit;
    }
    if (rest > 0) addLine(left, { name: p.name, qty: rest, volume: rest * p.unitVol, value: rest * p.unitVal });
  });

  // 2. ticked assembled ships (not the freighters themselves) into ship bays, most valuable per m³ first,
  // each into the fullest bay it still fits in
  const ships = d.hulls
    .filter(h => !h.freighter && h.count > 0 && hullCounted(off, h.name))
    .sort((a, b) => b.value / Math.max(b.volume, 1) - a.value / Math.max(a.volume, 1));
  ships.forEach(h => {
    const unitVol = h.volume / h.count;
    const unitVal = h.value / h.count;
    const warn = (h.cargo_units ?? 0) > 0;
    for (let n = 0; n < h.count; n++) {
      const bay = all
        .filter(b => b.bayCap - b.bayUsed + EPS >= unitVol)
        .sort((a, b) => a.bayCap - a.bayUsed - (b.bayCap - b.bayUsed))[0];
      if (bay) {
        bay.bayUsed += unitVol;
        addLine(bay.bay, { name: h.name, qty: 1, volume: unitVol, value: unitVal, warn });
      } else {
        addLine(left, { name: h.name, qty: 1, volume: unitVol, value: unitVal, warn });
        repackVolume += h.packaged ?? 0;
      }
    }
  });

  unused.forEach(b => {
    const v = b.loadedCargo + b.loadedBay;
    if (v > 0 || b.loadedValue > 0)
      left.push({
        name: `Already inside ${b.name} (${b.owner ?? 'added'}), not used as a suitcase`,
        qty: 1,
        volume: v,
        value: b.loadedValue,
      });
  });

  const leftVolume = left.reduce((a, l) => a + l.volume, 0);
  const leftValue = left.reduce((a, l) => a + l.value, 0);
  return { bags: res, left: left.sort((a, b) => b.volume - a.volume), leftVolume, leftValue, repackVolume };
};
