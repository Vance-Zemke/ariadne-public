// Alliance Map theme — numbers for the k-space region map (18 Oct 2026, step 2).
// Jumps + rats come from EVE (about once an hour); player kills live from zKillboard (EVE's hourly numbers
// if zKillboard is down); all fetched ONCE on the server for everyone (alliance_kspace_stats.ex).
// Friends = our own tracked pilots, live (EVE doesn't publish pilot counts). Called 'pilots' in the code.
import { useEffect, useState } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

// 'none' = "Nothing": no busy-system bands, no number on the box's second line (18 Oct 2026)
// 'sov' = "Sovereignty": the holder's logo + ticker instead of a number, no amber bands (bug 23, 31 Oct 2026)
// 'assets' = your own characters' assets in ISK (bug 99, 5 Nov 2026)
export type StatKey = 'jumps' | 'kills' | 'rats' | 'skyhooks' | 'pilots' | 'assets' | 'sov' | 'none';
export const STAT_KEYS: StatKey[] = ['jumps', 'kills', 'rats', 'skyhooks', 'pilots', 'assets', 'sov', 'none'];
export const STAT_LABEL: Record<StatKey, string> = {
  jumps: 'Jumps',
  kills: 'Kills',
  rats: 'Rats',
  skyhooks: 'Skyhooks', // bug 172 (15 Nov 2026): raidable Skyhooks
  pilots: 'Friends',
  assets: 'Assets',
  sov: 'Sovereignty',
  none: 'Nothing',
};

export type KspaceStats = {
  jumps: Record<string, number>;
  rats: Record<string, number>;
  kills: Record<string, [number, number]>; // [ships, pods]
  kills_source: 'zkb' | 'esi';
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
  if (stat === 'rats') return eveHour(s.esi_kills_modified);
  return s.kills_source === 'zkb'
    ? 'Live from zKillboard, last 60 min'
    : `${eveHour(s.esi_kills_modified)} — zKillboard not available`;
};

// how much a system stands out: log scale + "contrast" (picked this from a demo, 18 Oct 2026)
//   t = (ln(1+v) / ln(1+max)) ^ contrast   → 0 … 1
export const standOut = (v: number, max: number, contrast: number) =>
  v > 0 && max > 0 ? Math.pow(Math.log(1 + v) / Math.log(1 + max), contrast) : 0;

export const zkillUrl = (systemId: string) => `https://zkillboard.com/system/${systemId}/`;
