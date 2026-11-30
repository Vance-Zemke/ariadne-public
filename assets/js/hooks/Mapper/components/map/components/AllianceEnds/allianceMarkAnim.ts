// Alliance Map theme — 'eyes' and bubbles blink when they appear, and blink then fade when they go
// (17 Oct 2026). Everything here happens in the browser only: nothing extra is sent to the server.
//
// Each layer (connection ends, structures) gives a list of everything it shows right now, one entry per
// thing ("<parent>#<rest>": parent = the connection or system it belongs to). This remembers the last list:
//   - a thing that is gone, while its parent is still on the map  → kept as a "ghost" for GONE_MS
//   - a thing that is new, on a parent that was already on the map → "fresh" for APPEAR_MS
// So loading the map, or a whole connection/system appearing or going, never animates.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Watcher } from './allianceEnds';

export const APPEAR_MS = 3000; // pops in, blinks a few times, stays
export const GONE_MS = 5000; // blinks a few times, then fades out

export type MarkItem = { kind: 'b'; at: string; by?: string } | { kind: 'w'; w: Watcher };
export type Ghost = { data: MarkItem; at: number };
export type MarkAnim = { ghosts: Map<string, Ghost>; fresh: Map<string, number> };

const parentOf = (k: string) => k.slice(0, k.lastIndexOf('#'));

type State = {
  prev: Map<string, MarkItem> | null;
  prevParents: Set<string>;
  ghosts: Map<string, Ghost>;
  fresh: Map<string, number>;
};

export function useMarkAnim(items: Map<string, MarkItem>, parents: Set<string>): MarkAnim {
  const st = useRef<State>({ prev: null, prevParents: new Set(), ghosts: new Map(), fresh: new Map() });
  const [tick, setTick] = useState(0);
  const out = useMemo(() => {
    const s = st.current;
    const now = Date.now();
    if (s.prev && s.prev !== items) {
      for (const [k, v] of s.prev) {
        if (items.has(k)) continue;
        s.fresh.delete(k);
        // bug 173 extra (16 Nov 2026) + bug 218 (25 Nov 2026): a removed bubble and 'eyes' that go are gone
        // at once, no blink and no fade — so nothing is kept as a ghost any more
        void v;
      }
      for (const k of items.keys()) {
        if (s.prev.has(k)) continue;
        s.ghosts.delete(k); // came back while fading: just show it again
        if (s.prevParents.has(parentOf(k)) && parents.has(parentOf(k))) s.fresh.set(k, now);
      }
    }
    s.prev = items;
    s.prevParents = parents;
    s.ghosts.forEach((g, k) => {
      if (now - g.at >= GONE_MS || !parents.has(parentOf(k))) s.ghosts.delete(k);
    });
    s.fresh.forEach((t, k) => {
      if (now - t >= APPEAR_MS) s.fresh.delete(k);
    });
    return { ghosts: new Map(s.ghosts), fresh: new Map(s.fresh) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, parents, tick]);

  // redraw when the next ghost / fresh mark runs out
  useEffect(() => {
    let next = Infinity;
    out.ghosts.forEach(g => (next = Math.min(next, g.at + GONE_MS)));
    out.fresh.forEach(t => (next = Math.min(next, t + APPEAR_MS)));
    if (next === Infinity) return;
    const t = setTimeout(() => setTick(x => x + 1), Math.max(30, next - Date.now() + 30));
    return () => clearTimeout(t);
  }, [out]);

  return out;
}

// One eye's watchers to draw: who's there now (new ones marked 'new') plus who just left (marked 'gone').
// `pre` = "<parent>#w|<thing>|". mode: 'gone' = everyone left (whole eye fades), 'new' = a brand-new eye
// (whole eye pops in and blinks), 'mixed' = someone came or went (only that name + the eye blink),
// null = nothing changing. stamp = time of the latest change (used to restart the animation).
export function eyeAnim(anim: MarkAnim, pre: string, cur: Watcher[]) {
  return gridEyeAnim(anim, [{ pre, cur }]);
}

type PartMode = 'gone' | 'new' | null;
const modeOf = (l: Watcher[]): 'gone' | 'new' | 'mixed' | null =>
  !l.length
    ? null
    : l.every(w => w.anim === 'gone')
      ? 'gone'
      : l.every(w => w.anim === 'new')
        ? 'new'
        : l.some(w => w.anim)
          ? 'mixed'
          : null;

// The same for ONE eye shared by several things (structures on one grid, 17 Oct 2026): `parts` = one per
// structure. One line per pilot: there now beats just gone, and a pilot is 'new' only if new everywhere.
// `parts` in the result: per structure, 'new' = its dotted line just appeared, 'gone' = its line is fading.
export function gridEyeAnim(anim: MarkAnim, parts: { pre: string; cur: Watcher[] }[]) {
  let stamp = 0;
  const raw = parts.map(({ pre, cur }) => {
    const l: Watcher[] = cur.map(w => (anim.fresh.has(pre + w.id) ? { ...w, anim: 'new' as const } : w));
    cur.forEach(w => (stamp = Math.max(stamp, anim.fresh.get(pre + w.id) ?? 0)));
    anim.ghosts.forEach((g, k) => {
      if (!k.startsWith(pre) || g.data.kind !== 'w') return;
      const gw = g.data.w;
      if (cur.some(w => w.id === gw.id)) return;
      l.push({ ...gw, anim: 'gone' });
      stamp = Math.max(stamp, g.at);
    });
    return l;
  });
  const byId = new Map<string, Watcher>();
  for (const l of raw)
    for (const w of l) {
      const o = byId.get(w.id);
      if (!o) byId.set(w.id, w);
      else if (o.anim === w.anim || w.anim === 'gone') continue;
      else if (o.anim === 'gone') byId.set(w.id, w);
      else byId.set(w.id, { ...o, anim: undefined }); // new here, already there elsewhere = already there
    }
  const list = [...byId.values()];
  const mode = modeOf(list);
  const partModes: PartMode[] = raw.map(l => {
    const m = modeOf(l);
    return m === 'gone' || m === 'new' ? m : null;
  });
  // only the 'mixed' case animates single names; otherwise the whole eye animates
  const shown = mode === 'mixed' ? list : list.map(w => (w.anim ? { ...w, anim: undefined } : w));
  return { list: shown, mode, stamp, gone: list.filter(w => w.anim === 'gone'), parts: partModes };
}
