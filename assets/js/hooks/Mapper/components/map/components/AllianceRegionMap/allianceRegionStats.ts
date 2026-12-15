// Alliance Map theme — numbers for the k-space region map (18 Oct 2026, step 2).
// Jumps + rats come from EVE (about once an hour); player kills live from zKillboard (EVE's hourly numbers
// if zKillboard is down); all fetched ONCE on the server for everyone (alliance_kspace_stats.ex).
// Friends = our own tracked pilots, live (EVE doesn't publish pilot counts). Called 'pilots' in the code.
import { useEffect, useState } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { getAllianceAppearance } from '../../allianceAppearance';

// 'none' = "Nothing": no busy-system bands, no number on the box's second line (18 Oct 2026)
// 'sov' = "Sovereignty": the holder's logo + ticker instead of a number, no amber bands (bug 23, 31 Oct 2026)
// 'assets' = your own characters' assets in ISK (bug 99, 5 Nov 2026)
export type StatKey = 'jumps' | 'kills' | 'rats' | 'target' | 'skyhooks' | 'pilots' | 'assets' | 'sov' | 'none';
// 'pilots' (Friends) is not in this list since 12 Dec 2026: it has its own tick box and its own mark
// 'none' has no tick box since 12 Dec 2026: it is what is left when every box is unticked
export const STAT_KEYS: StatKey[] = ['jumps', 'kills', 'rats', 'target', 'skyhooks', 'assets', 'sov', 'none'];
export const STAT_LABEL: Record<StatKey, string> = {
  jumps: 'Jumps',
  kills: 'Kills',
  rats: 'Rats',
  target: 'Target score',
  skyhooks: 'Skyhooks', // bug 172 (15 Nov 2026): raidable Skyhooks
  pilots: 'Friends',
  assets: 'Assets',
  sov: 'Sov',
  none: 'Nothing',
};

export type PreyRow = [string, 'M' | 'R', string | null];

export type KspaceStats = {
  jumps: Record<string, number>;
  rats: Record<string, number>;
  kills: Record<string, [number, number]>; // [ships, pods]
  kills_source: 'zkb' | 'esi';
  // target score V2: per system one row per pilot lost in the last hour, [minutes ago, 1 = podded / 0 = ship only]
  // (only while the kills come live from zKillboard)
  kill_ages?: Record<string, [number, number][]>;
  // mining ships and ratters killed by players in the last hour, newest first, per system:
  // [time of the kill, 'M' mining ship / 'R' ratter, ship name (null while it is looked up)]
  prey?: Record<string, PreyRow[]>;
  // the kills of the last 5 minutes per system, for the radar rings: [kill id, time of the kill in ms]
  recent?: Record<string, [number, number][]>;
  esi_kills_modified?: string | null;
  esi_jumps_modified?: string | null;
  // bug 23 (31 Oct 2026): who holds each system (o = "a<alliance id>" or "f<NPC faction id>", h = holding corp)
  sov?: Record<string, { o: string; h?: string | null }>;
  // the holders: name, ticker, systems held in all of EVE, executor corp, founded (YYYY-MM-DD)
  sov_owners?: Record<
    string,
    { n?: string | null; t?: string | null; c: number; ex?: string | null; fd?: string | null }
  >;
};

const EMPTY: KspaceStats = { jumps: {}, rats: {}, kills: {}, kills_source: 'esi' };
const POLL_MS = 60_000; // ask the server again every minute while the region map is open

export const useKspaceStats = (outCommand: OutCommandHandler, systemIds: string[]) => {
  const [stats, setStats] = useState<KspaceStats | null>(null);
  const key = systemIds.join(',');

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const ids = key.split(',');
    const load = async () => {
      try {
        const res = (await outCommand({ type: OutCommand.getKspaceStats, data: { system_ids: ids } })) as
          | Partial<KspaceStats>
          | undefined;
        if (alive && res) setStats({ ...EMPTY, ...res });
      } catch (e) {
        console.error('Ariadne: could not load region map numbers', e);
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [outCommand, key]);

  return stats;
};

// "12:09" in this PC's own time
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// EVE's snapshot covers the hour BEFORE its "last-modified" time
const eveHour = (modified?: string | null) => {
  const t = modified ? Date.parse(modified) : NaN;
  return isNaN(t)
    ? 'Latest numbers from EVE (about the last hour)'
    : `Latest numbers from EVE: ${hhmm(t - 3600_000)}–${hhmm(t)}`;
};

// the small text next to the buttons: how old the numbers are
export const statAgeText = (stat: StatKey, s: KspaceStats | null): string => {
  if (stat === 'none') return '';
  if (stat === 'pilots') return 'Friends = our tracked pilots, live';
  if (stat === 'assets') return ''; // its own text (allianceAssets.ts)
  if (stat === 'sov') return 'Sovereignty from EVE, about once an hour';
  if (stat === 'skyhooks') return 'Raidable Skyhooks from EVE, checked every 5 minutes';
  if (!s) return 'Loading…';
  if (stat === 'jumps') return eveHour(s.esi_jumps_modified);
  if (stat === 'rats' || stat === 'target') return eveHour(s.esi_kills_modified);
  return s.kills_source === 'zkb'
    ? 'Live from zKillboard, last 60 min'
    : `${eveHour(s.esi_kills_modified)} — zKillboard not available`;
};

// how much a system stands out: log scale + "contrast" (picked this from a demo, 18 Oct 2026)
//   t = (ln(1+v) / ln(1+max)) ^ contrast   → 0 … 1
export const standOut = (v: number, max: number, contrast: number) =>
  v > 0 && max > 0 ? Math.pow(Math.log(1 + v) / Math.log(1 + max), contrast) : 0;

// ── Target score: how likely targets are in a system, a number from 0 to 100, from the last hour ──
// V1 (12 Dec 2026, first try; NOT used, kept as the record of the first algorithm):
//   rats: 1,000 or more = 100, fewer in proportion
//   a ship killed without its pod: 30% off each; a pod killed (with or without its ship): 25% off each, the
//   ship of a podded pilot is not counted again (the numbers are counts, so the smaller of the two is paired)
//   jumps: 2% off each, 50 or more = nothing left
export const targetScoreV1 = (rats: number, ships: number, pods: number, jumps: number) => {
  const base = Math.min(100, rats / 10);
  const killsCut = Math.min(1, 0.3 * Math.max(0, ships - pods) + 0.25 * pods);
  const jumpsCut = Math.min(1, 0.02 * jumps);
  return Math.round(base * (1 - killsCut) * (1 - jumpsCut));
};
// V2 (12 Dec 2026, the one in use). The four numbers are trial settings (Appearance, "Region map: trial").
//   rats: `ratsFull` or more = 100, fewer in proportion (start 1,000)
//   kills: a ship killed whose pilot got away takes 30 off per 100, a podded pilot 25 (the server pairs a pod
//     with its own ship by pilot); a kill just now counts in full and fades evenly to nothing at 60 minutes
//     old (the first build of V2 faded to a quarter); all of it times `killsPct` (start 100%). Without kill times (zKillboard down) the counts are used
//     as in V1, without fading.
//   jumps: (jumps / `jumpsZero`) to the power `bend` off, so the first jumps cost little and later ones more
//     (start: 320 jumps = a score of 0, bend 1.5: 50 jumps 6 off, 100 jumps 17 off, 300 jumps 90 off)
export type TargetScoreSet = { ratsFull: number; killsPct: number; jumpsZero: number; bend: number };
// The mixer (the triangle on the region map): three shares that add up to 1. A share of one third = the starting
// numbers; a share of 1 (the marker in that corner) makes that number count 2.5 times as much, a share of 0 a
// quarter as much. Kept in this browser.
export type TargetMix = { rats: number; jumps: number; kills: number };
const MIX_KEY = 'alRegionMapTargetMix';
const MIX_MIDDLE: TargetMix = { rats: 1 / 3, jumps: 1 / 3, kills: 1 / 3 };
// The shares are always whole percentages, so the three numbers shown beside the triangle are exactly what is
// used and give the same scores when typed in elsewhere. Shown as 33 / 33 / 34 = the middle (a third each).
const snapMix = (m: TargetMix): TargetMix => {
  const r = Math.round(m.rats * 100);
  let j = Math.round(m.jumps * 100);
  let k = 100 - r - j;
  if (k < 0) {
    j += k;
    k = 0;
  }
  return r === 33 && j === 33 && k === 34 ? MIX_MIDDLE : { rats: r / 100, jumps: j / 100, kills: k / 100 };
};
const readMix = (): TargetMix => {
  try {
    const v = JSON.parse(window.localStorage.getItem(MIX_KEY) ?? 'null');
    const ok = (x: unknown) => typeof x === 'number' && x >= 0 && x <= 1;
    if (v && ok(v.rats) && ok(v.jumps) && ok(v.kills) && Math.abs(v.rats + v.jumps + v.kills - 1) < 0.01)
      return snapMix(v);
  } catch {
    // not readable: the middle
  }
  return MIX_MIDDLE;
};
let mix: TargetMix = readMix();
const mixSubs = new Set<() => void>();
export const getTargetMix = () => mix;
export const subscribeTargetMix = (f: () => void) => {
  mixSubs.add(f);
  return () => {
    mixSubs.delete(f);
  };
};
export const setTargetMix = (m: TargetMix) => {
  mix = snapMix(m);
  try {
    window.localStorage.setItem(MIX_KEY, JSON.stringify(mix));
  } catch {
    // kept for this visit only
  }
  mixSubs.forEach(f => f());
};
const mixTimes = (share: number) => 0.25 + 2.25 * share;
export const targetScoreSet = (): TargetScoreSet => {
  const a = getAllianceAppearance();
  return {
    ratsFull: a.tsRats / mixTimes(mix.rats),
    killsPct: a.tsKills * mixTimes(mix.kills),
    jumpsZero: a.tsJumpsZero / mixTimes(mix.jumps),
    bend: a.tsBend / 100,
  };
};
const KILL_FADE_MIN = 60;
export const targetScoreV2 = (
  rats: number,
  ages: [number, number][] | null, // [minutes ago, 1 = podded / 0 = ship only]; null = no times known
  ships: number,
  pods: number,
  jumps: number,
  p: TargetScoreSet,
) => {
  const base = Math.min(100, (rats / Math.max(1, p.ratsFull)) * 100);
  const raw = ages
    ? ages.reduce(
        (t, [age, podded]) =>
          t + (podded ? 0.25 : 0.3) * (1 - Math.min(Math.max(0, age), KILL_FADE_MIN) / KILL_FADE_MIN),
        0,
      )
    : 0.3 * Math.max(0, ships - pods) + 0.25 * pods;
  const killsCut = Math.min(1, (raw * p.killsPct) / 100);
  const jumpsCut = Math.min(1, Math.pow(jumps / Math.max(1, p.jumpsZero), p.bend));
  return Math.round(base * (1 - killsCut) * (1 - jumpsCut));
};
export const targetScoreOf = (s: KspaceStats | null, id: string, p: TargetScoreSet = targetScoreSet()) => {
  if (!s) return 0;
  const k = s.kills[id];
  const ages = s.kills_source === 'zkb' && s.kill_ages ? (s.kill_ages[id] ?? []) : null;
  return targetScoreV2(s.rats[id] ?? 0, ages, k?.[0] ?? 0, k?.[1] ?? 0, s.jumps[id] ?? 0, p);
};

export const zkillUrl = (systemId: string) => `https://zkillboard.com/system/${systemId}/`;
