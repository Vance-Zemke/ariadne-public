// Alliance Map theme — flags on a connection: a short message anyone on the map can leave on a connection
// ("in use, don't roll it"), for a time they pick. Saved with the bubbles and 'eyes' in the connection's
// custom_info (allianceEnds.ts), so everyone sees it. A flag past its time is no longer drawn, and is dropped
// from the saved text the next time anything on that connection is saved.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { commsOf } from '@/hooks/Mapper/components/map/components/AllianceComms/allianceComms';
import type { Flag } from '@/hooks/Mapper/components/map/components/AllianceEnds/allianceEnds';

export const FLAG_MINS = [10, 20, 30, 40, 50, 60, 90, 120];
export const FLAG_MINS_START = 60;
export const FLAG_TEXT_MAX = 60;

// which connection the "Flag connection" window is open for
export type FlagTarget = { source: string; target: string };
let flagTarget: FlagTarget | null = null;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const openFlag = (t: FlagTarget) => {
  flagTarget = t;
  subs.forEach(f => f());
};
export const closeFlag = () => {
  flagTarget = null;
  subs.forEach(f => f());
};
export const useFlagTarget = () => useSyncExternalStore(subscribe, () => flagTarget);

export const liveFlags = (flags: Flag[] | undefined, now = Date.now()) =>
  (flags ?? []).filter(f => new Date(f.until).getTime() > now);

// redraws every 30 seconds while there is a flag, so one that runs out goes by itself (every second where a
// countdown with seconds is on screen)
export const useFlagClock = (on: boolean, ms = 30000) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setN(x => x + 1), ms);
    return () => clearInterval(t);
  }, [on, ms]);
  return n;
};

// "Some Alt (Timmy)" - the comms name is looked up live, never saved
export const flagWho = (f: Flag) => {
  const c = commsOf(f.byId);
  return c ? `${f.by} (${c})` : f.by;
};

// "25 mins ago", "1 hr 5 mins ago"
export const flagAgo = (iso: string) => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  const p = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return `${m < 60 ? p(m, 'min') : `${p(Math.floor(m / 60), 'hr')} ${p(m % 60, 'min')}`} ago`;
};

// time until a flag expires. Whole minutes rounded UP ("8 mins", "1 hr 20 mins"), so that with the "set ... ago"
// time (rounded down) the two add up to the time the flag was set for; in the last 5 minutes with seconds
// ("4 mins 20 secs", "20 secs")
export const flagLeft = (untilIso: string) => {
  const ms = Math.max(0, new Date(untilIso).getTime() - Date.now());
  const p = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (ms < 5 * 60000) {
    const s = Math.floor(ms / 1000);
    return s < 60 ? p(s, 'sec') : `${p(Math.floor(s / 60), 'min')} ${p(s % 60, 'sec')}`;
  }
  const m = Math.ceil(ms / 60000);
  return m < 60 ? p(m, 'min') : `${p(Math.floor(m / 60), 'hr')} ${p(m % 60, 'min')}`;
};

// the message as it is saved: one line, nothing the hover box would read as a colour mark
export const cleanFlagText = (t: string) =>
  t
    .replace(/[<>{}\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, FLAG_TEXT_MAX);

// hover lines (AllianceTips marks): the message in gold, who set it in blue, how long ago
export const flagTipLines = (flags: Flag[]) =>
  flags.flatMap(f => [
    `<y>Flag${f.text ? `: ${f.text}` : ''}</y>`,
    `Set by: <b>${flagWho(f)}</b>`,
    `Set: {since:${f.at}} ago`,
    `Flag expires in: <r>{until:${f.until}}</r>`,
  ]);

// who is setting a flag: one of your characters in either system of the connection, else Wanderer's "Main
// character", else your first character on the map
type Mine = { eve_id: string; name: string; online: boolean; location: { solar_system_id: number | null } | null };
export const flagAuthor = (mine: Mine[], t: FlagTarget, mainId: string | null | undefined) => {
  const at = (sys: string) =>
    mine.find(c => c.online && c.location?.solar_system_id != null && String(c.location.solar_system_id) === sys);
  return at(t.source) ?? at(t.target) ?? mine.find(c => c.eve_id === mainId) ?? mine[0];
};
