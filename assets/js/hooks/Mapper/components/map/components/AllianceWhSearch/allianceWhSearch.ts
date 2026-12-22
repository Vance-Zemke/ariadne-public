// Alliance Map theme: WH prediction ("which static should we roll?"). This file: whether the window is open
// (per browser tab), and the shared searches. They are kept on the Home system, inside its existing
// `labels` JSON text under the key "alSeek" (same place as the rally target and the structure marks), so
// everyone on the map gets it through the server with no server change. It is never on the Undo list.
import { useSyncExternalStore } from 'react';
import { skipUndo } from '../AllianceUndo/allianceUndoStore';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { labelsObject } from '../AllianceStructures/allianceStructMarks';
import { cleanSeek, Seek } from './allianceWhSearchMaths';

let open = false;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const setWhSearchOpen = (on: boolean) => {
  open = on;
  subs.forEach(f => f());
};
export const useWhSearchOpen = () => useSyncExternalStore(subscribe, () => open);

// prediction mode: the search drawn on the wormhole map itself (per browser tab, only for the person who
// switched it on). null = off.
export type WhPredict = { homeId: string; seek: Seek };
let predict: WhPredict | null = null;
export const setWhPredict = (p: WhPredict | null) => {
  const same =
    !!p && !!predict && p.homeId === predict.homeId && JSON.stringify(p.seek) === JSON.stringify(predict.seek);
  if (same || (!p && !predict)) return;
  predict = p;
  subs.forEach(f => f());
};
export const useWhPredict = () => useSyncExternalStore(subscribe, () => predict);

const KEY = 'alSeek';
// by = the name of the character of the person who shared it
export type SharedSeek = { seek: Seek; by: string; at: string };

// every shared search of a Home, oldest first: one per person. (On 22 Dec 2026 there was one per Home, kept as
// one object: read as a list of one.)
export function parseSharedSeeks(labels: string | null | undefined): SharedSeek[] {
  if (!labels || !labels.includes(KEY)) return [];
  const raw = labelsObject(labels)[KEY];
  return (Array.isArray(raw) ? raw : [raw]).flatMap((r): SharedSeek[] => {
    const seek = cleanSeek(r);
    if (!seek) return [];
    return [{ seek, by: typeof r.by === 'string' ? r.by : '', at: typeof r.at === 'string' ? r.at : '' }];
  });
}

// the labels text with these shared searches (none = taken off), everything else kept
export function setSharedSeeks(labels: string | null | undefined, list: SharedSeek[]): string {
  const o = labelsObject(labels);
  if (list.length) o[KEY] = list.map(s => ({ ...s.seek, by: s.by, at: s.at }));
  else delete o[KEY];
  if (!Array.isArray(o.labels)) o.labels = [];
  if (typeof o.customLabel !== 'string') o.customLabel = '';
  return JSON.stringify(o);
}

const save = (outCommand: OutCommandHandler, homeId: string, value: string) =>
  skipUndo(() => outCommand({ type: OutCommand.updateSystemLabels, data: { system_id: homeId, value } }));

// mine = the names of all characters of the person who shares: a new shared search takes the place of their own
// last one, never of someone else's
export function shareSeek(
  outCommand: OutCommandHandler,
  homeId: string,
  labels: string | null | undefined,
  s: SharedSeek,
  mine: string[],
) {
  const others = parseSharedSeeks(labels).filter(x => x.by !== s.by && !mine.includes(x.by));
  save(outCommand, homeId, setSharedSeeks(labels, [...others, s]));
}

export function endSharedSeek(
  outCommand: OutCommandHandler,
  homeId: string,
  labels: string | null | undefined,
  s: SharedSeek,
) {
  const list = parseSharedSeeks(labels);
  const left = list.filter(x => x.by !== s.by || x.at !== s.at);
  if (left.length !== list.length) save(outCommand, homeId, setSharedSeeks(labels, left));
}
