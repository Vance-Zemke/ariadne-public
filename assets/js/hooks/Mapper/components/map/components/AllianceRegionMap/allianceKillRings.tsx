// Alliance Map theme - radar rings for new kills on the region map (15 Dec 2026): a system on the map being
// looked at where a player ship was killed in the last 5 minutes shows six faint red rings in steps (they
// appear one after the other from the inside outward, then go one after the other from the inside outward), once for each kill this browser has not
// shown yet. Nothing glides: a smooth movement made the whole region map be drawn again at every frame. Several systems play one after the other, the oldest kill
// first, 5 seconds apart. A kill whose system was not on screen plays when its system is (if it is still new).
import { useEffect, useSyncExternalStore } from 'react';
import './AllianceKillRings.scss';

/** system id -> the kills of the last 5 minutes there: [kill id, time of the kill in ms] */
export type RecentKills = Record<string, [number, number][]>;

const LS_SEEN = 'alKillRingsSeen';
const LS_ON = 'alRegionMapKillRings';
const GAP_MS = 5000; // from the start of one system's rings to the start of the next
const STEP_MS = 800; // from one ring appearing (or going) to the next; the last ring goes 8.8 s after the first came
const KEEP_MS = 15 * 60_000; // a shown kill is remembered a while longer than the server sends it
const RING_R = [90, 132, 175, 217, 260, 302]; // the six rings, the small one first

const readSeen = (): Map<number, number> => {
  try {
    const v = JSON.parse(window.localStorage.getItem(LS_SEEN) ?? '[]');
    return new Map(Array.isArray(v) ? (v as [number, number][]) : []);
  } catch {
    return new Map();
  }
};
let seen: Map<number, number> | null = null;
const markSeen = (kills: [number, number][]) => {
  if (!seen) seen = readSeen();
  const cutoff = Date.now() - KEEP_MS;
  kills.forEach(([id, t]) => seen!.set(id, t));
  [...seen].forEach(([id, t]) => t < cutoff && seen!.delete(id));
  try {
    window.localStorage.setItem(LS_SEEN, JSON.stringify([...seen]));
  } catch {
    // remembered for this visit only
  }
};

type Waiting = { sys: string; t: number; kills: [number, number][] };
let queue: Waiting[] = [];
// system id -> id: the number of its play (a new number = play again); the rings from..to-1 of RING_R show now
let playing: Record<string, { id: number; from: number; to: number }> = {};
let plays = 0;
let lastStart = 0;
let timer: number | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

const step = () => {
  timer = null;
  const next = queue.shift();
  if (!next) return;
  markSeen(next.kills);
  lastStart = Date.now();
  const mine = ++plays;
  const N = RING_R.length;
  playing = { ...playing, [next.sys]: { id: mine, from: 0, to: 1 } };
  emit();
  // steps 1 to N-1: one more ring outside; steps N to 2N-1: the innermost ring goes; after the last nothing is left
  for (let k = 1; k < 2 * N; k++)
    window.setTimeout(() => {
      if (playing[next.sys]?.id !== mine) return;
      if (k === 2 * N - 1) {
        const rest = { ...playing };
        delete rest[next.sys];
        playing = rest;
      } else playing = { ...playing, [next.sys]: { id: mine, from: Math.max(0, k - N + 1), to: Math.min(N, k + 1) } };
      emit();
    }, k * STEP_MS);
  if (queue.length) timer = window.setTimeout(step, GAP_MS);
};

/** the new kills of the systems on screen. on = false (the setting is not ticked): they count as shown */
const offerKills = (recent: RecentKills | undefined, on: boolean) => {
  if (!recent) return;
  if (!seen) seen = readSeen();
  let added = false;
  for (const [sys, rows] of Object.entries(recent)) {
    const waiting = queue.find(q => q.sys === sys);
    const fresh = rows.filter(([id]) => !seen!.has(id) && !waiting?.kills.some(k => k[0] === id));
    if (!fresh.length) continue;
    if (!on) {
      markSeen(fresh);
      continue;
    }
    const oldest = Math.min(...fresh.map(k => k[1]));
    if (waiting) {
      waiting.kills.push(...fresh);
      waiting.t = Math.min(waiting.t, oldest);
    } else queue.push({ sys, t: oldest, kills: fresh });
    added = true;
  }
  if (!added) return;
  queue.sort((a, b) => a.t - b.t);
  if (timer == null) timer = window.setTimeout(step, Math.max(0, lastStart + GAP_MS - Date.now()));
};

// the region shown has changed or the region map is closed: what has not played yet stays new
const clearKillRings = () => {
  queue = [];
  if (timer != null) window.clearTimeout(timer);
  timer = null;
  playing = {};
  emit();
};

// the "Live Kills Radar" tick box of the region map: kept in this browser, ticked until someone unticks it
const readOn = () => {
  try {
    return window.localStorage.getItem(LS_ON) !== '0';
  } catch {
    return true;
  }
};
let ringsOn = readOn();
const setRingsOn = (on: boolean) => {
  ringsOn = on;
  try {
    window.localStorage.setItem(LS_ON, on ? '1' : '0');
  } catch {
    // kept for this visit only
  }
  if (!on) clearKillRings();
  else emit();
};
const getRingsOn = () => ringsOn;

/** called once by the region map with the kills of the systems on screen */
export const useKillRings = (recent: RecentKills | undefined) => {
  const on = useSyncExternalStore(subscribe, getRingsOn);
  useEffect(() => offerKills(recent, on), [recent, on]);
  useEffect(() => clearKillRings, []);
};

/** the tick box in the region map's top row */
export const KillRingsTick = ({ className }: { className?: string }) => {
  const on = useSyncExternalStore(subscribe, getRingsOn);
  return (
    <label className={className} data-al-tip="Red rings on a system where a ship was just killed">
      <input type="checkbox" checked={on} onChange={e => setRingsOn(e.target.checked)} />
      Live Kills Radar
    </label>
  );
};

/** under everything else of the region map: the rings round each system that plays (x, y = its middle) */
export const KillRingsLayer = ({ nodes }: { nodes: { id: string; x: number; y: number }[] }) => {
  const now = useSyncExternalStore(subscribe, () => playing);
  return (
    <g className="al-kill-rings" style={{ pointerEvents: 'none' }}>
      {nodes.map(n =>
        now[n.id]
          ? RING_R.slice(now[n.id].from, now[n.id].to).map(r => (
              <circle key={`${n.id}:${now[n.id].id}:${r}`} cx={n.x} cy={n.y} r={r} />
            ))
          : null,
      )}
    </g>
  );
};
