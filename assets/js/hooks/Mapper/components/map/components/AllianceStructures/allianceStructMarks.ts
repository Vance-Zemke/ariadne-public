// Alliance Map theme — bubbles and "watching" eyes on STRUCTURES (the white letter boxes on a system).
// Like the EVE Dash Map (index.html: mpStructWatch, mpStructBubble), and like the connection ends
// (AllianceEnds/allianceEnds.ts).
//
// Saved on the SYSTEM, inside its existing `labels` JSON text (the same place as the home marker, see
// allianceHome.ts), under the key "alStruct":
//   { "customLabel": "...", "labels": [...], "alStruct": { "<structure id>": { "b": "<bubbled since>", "w": [watchers] } } }
// Wanderer's LabelsManager keeps keys it doesn't know, so its own label changes leave this alone.
// Linked by structure id: if a structure is deleted and added again, its watch/bubble is gone.
import { useSyncExternalStore } from 'react';
import { LabelsManager } from '@/hooks/Mapper/utils/labelsManager';
import { Watcher } from '../AllianceEnds/allianceEnds';

export type StructMark = { b?: string; bb?: string; w?: Watcher[] }; // b = bubbled since, bb = bubbled by
export type StructMarks = Record<string, StructMark>;

const KEY = 'alStruct';

export function labelsObject(labels: string | null | undefined): Record<string, unknown> {
  if (!labels) return { customLabel: '', labels: [] };
  try {
    const o = JSON.parse(labels);
    if (o && typeof o === 'object' && !Array.isArray(o)) return o as Record<string, unknown>;
  } catch {
    // old comma-separated labels: fall through
  }
  return { ...new LabelsManager(labels).parse() };
}

const EMPTY: StructMarks = {};
const cache = new Map<string, StructMarks>(); // same labels text → same object (so boxes only redraw on change)

export function parseStructMarks(labels: string | null | undefined): StructMarks {
  if (!labels || !labels.includes(KEY)) return EMPTY;
  const hit = cache.get(labels);
  if (hit) return hit;
  const raw = labelsObject(labels)[KEY];
  const out: StructMarks = {};
  if (raw && typeof raw === 'object') {
    for (const [id, m] of Object.entries(raw as Record<string, StructMark>)) {
      if (!m || typeof m !== 'object') continue;
      const w = Array.isArray(m.w) ? m.w.filter(x => x && x.id && x.name) : [];
      const mark: StructMark = {};
      if (m.b) mark.b = String(m.b);
      if (m.b && m.bb) mark.bb = String(m.bb);
      if (w.length) mark.w = w;
      if (mark.b || mark.w) out[id] = mark;
    }
  }
  if (cache.size > 500) cache.clear();
  cache.set(labels, out);
  return out;
}

// the labels text with new structure marks (everything else in the labels kept)
export function setStructMarks(labels: string | null | undefined, marks: StructMarks): string {
  const o = labelsObject(labels);
  const clean = Object.fromEntries(Object.entries(marks).filter(([, m]) => m.b || m.w?.length));
  if (Object.keys(clean).length) o[KEY] = clean;
  else delete o[KEY];
  if (!Array.isArray(o.labels)) o.labels = [];
  if (typeof o.customLabel !== 'string') o.customLabel = '';
  return JSON.stringify(o);
}

// ── GRIDS (17 Oct 2026): structures on the same grid share ONE 'eyes' icon ──
// A pilot who watches more than one structure puts them on one grid (structures you can see from one spot).
// So a grid = structures linked by a shared watcher (a chain counts: A on 1+2, B on 2+3 → 1, 2, 3 one grid).
// Only watched structures are on a grid. When nobody watches any more, the grid is simply forgotten.
// Returns structure id → the ids on its grid (same array object for every member).
export function structGrids(watch: Record<string, { id: string }[] | undefined>): Map<string, string[]> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const byChar = new Map<string, string>();
  for (const [sid, w] of Object.entries(watch)) {
    if (!w?.length) continue;
    if (!parent.has(sid)) parent.set(sid, sid);
    for (const x of w) {
      const o = byChar.get(x.id);
      if (o === undefined) byChar.set(x.id, sid);
      else parent.set(find(sid), find(o));
    }
  }
  const groups = new Map<string, string[]>();
  parent.forEach((_, sid) => {
    const r = find(sid);
    groups.set(r, [...(groups.get(r) ?? []), sid]);
  });
  const out = new Map<string, string[]>();
  groups.forEach(g => g.forEach(sid => out.set(sid, g)));
  return out;
}

export const watchOfMarks = (marks: StructMarks) =>
  Object.fromEntries(Object.entries(marks).map(([id, m]) => [id, m.w]));

// the structure icons in grid order: structures on the same grid side by side (first one keeps its place),
// so a grid's eye sits neatly under its own structures. Bubbles and 'eyes' are saved by structure id,
// so they move with their structure.
export function orderByGrid<T extends { id: string }>(list: T[], grids: Map<string, string[]>): T[] {
  const done = new Set<string>();
  const out: T[] = [];
  for (const st of list) {
    if (done.has(st.id)) continue;
    const g = grids.get(st.id);
    if (g && g.length > 1) {
      for (const s2 of list)
        if (g.includes(s2.id) && !done.has(s2.id)) {
          done.add(s2.id);
          out.push(s2);
        }
    } else {
      done.add(st.id);
      out.push(st);
    }
  }
  return out;
}

// ── the right-click menu request: the icon (inside the system box) asks, the map layer shows it ──
export type StructMenuReq = { sys: string; structId: string; structName: string; clientX: number; clientY: number };
let menuReq: StructMenuReq | null = null;
const listeners = new Set<() => void>();
// when a structure menu was last opened: the map's own right-click ("Add system") menu skips itself just
// after it, because with right-drag panning the map also gets that same right-click (Map.tsx)
let lastOpenAt = 0;
export const structMenuJustOpened = () => Date.now() - lastOpenAt < 400;
export function openStructMenu(r: StructMenuReq | null) {
  if (r) lastOpenAt = Date.now();
  menuReq = r;
  listeners.forEach(l => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useStructMenuReq = () => useSyncExternalStore(subscribe, () => menuReq);
export const useStructMenuHere = (sys: string) => useSyncExternalStore(subscribe, () => menuReq?.sys === sys);

// ── Grunt level (bug 211): the system whose one structure icon the mouse is on (its letter icons are slid out) ──
let gruntOpen: string | null = null;
const openListeners = new Set<() => void>();
export function setGruntOpen(sys: string | null, onlyIf?: string) {
  if (onlyIf !== undefined && gruntOpen !== onlyIf) return;
  if (sys !== null) clearTimeout(closeTimer);
  if (gruntOpen === sys) return;
  gruntOpen = sys;
  openListeners.forEach(l => l());
}
// the letter icons stay for 2 seconds after the mouse has left them
let closeTimer: ReturnType<typeof setTimeout> | undefined;
export function closeGruntSoon(sys: string) {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => setGruntOpen(null, sys), 2000);
}
const subOpen = (l: () => void) => {
  openListeners.add(l);
  return () => openListeners.delete(l);
};
export const useGruntOpenSys = () => useSyncExternalStore(subOpen, () => gruntOpen);
export const useGruntOpen = (sys: string) => useSyncExternalStore(subOpen, () => gruntOpen === sys);
