// Alliance Map theme — "at most … left" timer on a wormhole connection (17 Oct 2026).
// The server sends start_time = when the lifetime was last set by hand (or stepped down by itself,
// which keeps the same latest-close time). Latest close = start_time + the lifetime band's length.
// EVE's Show Info only gives bands, and the person may have looked late, so the hole can close
// sooner than this (and it can linger a little after it).
import { useSyncExternalStore } from 'react';
import { SolarSystemConnection, TimeStatus } from '@/hooks/Mapper/types';

const MIN = 60_000;
const HOUR = 60 * MIN;

// same lengths the server uses (map_server_connections_impl.ex)
const BAND_MS: Partial<Record<TimeStatus, number>> = {
  [TimeStatus.reserved]: 24 * HOUR, // not set: the server treats it as 24 hours
  [TimeStatus._1h]: 1 * HOUR,
  [TimeStatus._4h]: 4 * HOUR,
  [TimeStatus._4h30m]: 4.5 * HOUR,
  [TimeStatus._16h]: 16 * HOUR,
  [TimeStatus._24h]: 24 * HOUR,
  [TimeStatus._48h]: 48 * HOUR,
  [TimeStatus.imminent]: 10 * MIN, // IMM: likely to collapse in the next ~10 minutes
};

type LifetimeInput = Pick<SolarSystemConnection, 'start_time' | 'time_status'> | null | undefined;

/** Latest time (ms since 1970) the hole can still exist, or null when the server hasn't sent a start time. */
export const latestCloseMs = (c: LifetimeInput): number | null => {
  if (!c?.start_time) return null;
  const start = Date.parse(c.start_time);
  if (Number.isNaN(start)) return null;
  return start + (BAND_MS[c.time_status] ?? 24 * HOUR);
};

const MINUS = '−';

/** When the lifetime was last set (ms since 1970), or null. */
const startMs = (c: LifetimeInput): number | null => {
  if (!c?.start_time) return null;
  const start = Date.parse(c.start_time);
  return Number.isNaN(start) ? null : start;
};

// hours and minutes without the letter m, the minutes always two digits: 5h17, 0h05 (28 Nov 2026; it was 5h17m / 5m)
const hm = (mins: number) => `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}`;

/** IMM counts UP from when it was set (bug 85, 3 Nov 2026): +0m, +1m, +12m, +60m. A plus and minutes only,
 *  so a minus always means "past its max time" (28 Nov 2026; it was 0h00, −0h01, −0h12) */
export const formatSince = (ms: number): string => `+${Math.floor(Math.max(0, ms) / MIN)}m`;

/** Short form: 36h12 / 3h05 / 0h56 — past the latest close: −0h12 / −1h05 */
export const formatLeft = (ms: number): string => {
  const past = ms < 0;
  const mins = past ? Math.ceil(-ms / MIN) : Math.floor(ms / MIN);
  return past ? `${MINUS}${hm(mins)}` : hm(mins);
};

/** Long form for hover text: "3 hrs 12 mins" / "56 mins" */
export const formatLeftLong = (ms: number): string => {
  const mins = Math.ceil(Math.abs(ms) / MIN);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hPart = h > 0 ? `${h} ${h === 1 ? 'hr' : 'hrs'}` : '';
  const mPart = m > 0 || h === 0 ? `${m} ${m === 1 ? 'min' : 'mins'}` : '';
  return [hPart, mPart].filter(Boolean).join(' ');
};

// one shared clock for every connection: ticks each second, but a connection only redraws
// when its own text changes (once a minute)
let now = Date.now();
const listeners = new Set<() => void>();
window.setInterval(() => {
  now = Date.now();
  listeners.forEach(l => l());
}, 1000);
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** "Maybe IMM" (bug 87, 4 Nov 2026): the last 15 minutes before the latest close (and after it).
 *  Pass null when it doesn't apply (not a 1H wormhole, or the tick box is off). */
export const MAYBE_IMM_MS = 15 * MIN;
export const useMaybeImm = (c: LifetimeInput): boolean => {
  const close = latestCloseMs(c);
  return useSyncExternalStore(subscribe, () => close !== null && close - now <= MAYBE_IMM_MS);
};

/** Long past the latest close: a hole can linger after its lifetime has run out, so wait an hour more before
 *  showing it as gone. Works whatever lifetime style is chosen. Pass null when it doesn't apply. */
export const PAST_GONE_MS = 60 * MIN;
export const usePastClose = (c: LifetimeInput): boolean => {
  const close = latestCloseMs(c);
  return useSyncExternalStore(subscribe, () => close !== null && now - close >= PAST_GONE_MS);
};

export type LifetimeLeft = { text: string; past: boolean; tip: string; imm: boolean };

/** "At most … left" for a connection, updated live; null when unknown (or pass null for non-wormholes). */
export const useLifetimeLeft = (c: LifetimeInput): LifetimeLeft | null => {
  const close = latestCloseMs(c);
  const imm = c?.time_status === TimeStatus.imminent;
  const start = startMs(c);
  // the minute count only: a string, so nothing redraws until it changes
  const key = useSyncExternalStore(subscribe, () => {
    if (imm) return start === null ? '' : formatSince(now - start);
    return close === null ? '' : formatLeft(close - now);
  });
  // IMM: how long ago it was set, counting up from 0 (bug 85)
  if (imm) {
    if (start === null || key === '') return null;
    return {
      text: key,
      past: false,
      tip: `IMM manually set ${formatLeftLong(Math.max(0, Date.now() - start))} ago`,
      imm: true,
    };
  }
  if (close === null || key === '') return null;
  const past = key.startsWith(MINUS);
  const long = formatLeftLong(close - now);
  const tip = past ? `Probably gone, ${long} over its time` : `Up to about ${long} left`;
  return { text: key, past, tip, imm: false };
};
