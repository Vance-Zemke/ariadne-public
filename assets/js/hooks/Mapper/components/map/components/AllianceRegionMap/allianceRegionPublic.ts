// Alliance Map theme — bug 18 (1 Nov 2026): public Thera + Turnur holes on the k-space region map.
// The holes come from EVE Scout (Signal Cartel's public Thera + Turnur scanning service), which Wanderer
// already reads every minute for its "Include Thera" routes; the server only hands us Wanderer's copy
// (event get_alliance_public_holes, a read). A k-space system in the region on screen that has such a hole
// gets a half card "Thera" / "Turnur" beside its box: always when the route goes through it, and for every
// hole when the "Show Thera + Turnur holes" tick box is on. View only.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

export const THERA_ID = '31000005';
export const TURNUR_ID = '30002086';
export const hubName = (hub: string) => (hub === THERA_ID ? 'Thera' : hub === TURNUR_ID ? 'Turnur' : hub);

// bugs 74 + 79 (2 Nov 2026): the server now also reads EVE Scout itself, so a hole can carry more — ship = EVE
// Scout's size word, expires / found = ms times, hub_sig = the signature IN Thera/Turnur, other_sig = the one at the
// far end, wh_type = the wormhole type (these are missing when only Wanderer's copy was available)
export type PublicHole = {
  hub: string;
  other: string;
  size?: number | null;
  short?: boolean;
  ship?: string | null;
  expires?: number | null;
  found?: number | null;
  hub_sig?: string | null;
  other_sig?: string | null;
  wh_type?: string | null;
};

// Wanderer's size letters (S M L H XL), from EVE Scout's five sizes when we have them, else Wanderer's three.
// 4 Nov 2026, bug 96: only Wanderer's letters on the maps, never the written-out words
export const shipWord = (h?: PublicHole) =>
  h?.ship === 'small'
    ? 'S'
    : h?.ship === 'medium'
      ? 'M'
      : h?.ship === 'large'
        ? 'L'
        : h?.ship === 'xlarge'
          ? 'H'
          : h?.ship === 'capital'
            ? 'XL'
            : sizeWord(h?.size);
export const shipTip = (h?: PublicHole) =>
  h?.ship === 'small'
    ? 'S (up to destroyers)'
    : h?.ship === 'medium'
      ? 'M (up to battlecruisers)'
      : h?.ship === 'large'
        ? 'L (up to battleships)'
        : h?.ship === 'xlarge'
          ? 'H (up to freighters)'
          : h?.ship === 'capital'
            ? 'XL (up to capitals)'
            : sizeTip(h?.size);
// the size letter on the line, the same letters + colours as the wormhole map's connections
export const shipLetter = (h?: PublicHole): { t: string; bg: string; fg: string } =>
  h?.ship === 'small' || h?.size === 0
    ? { t: 'S', bg: '#818cf8', fg: '#0d1117' }
    : h?.ship === 'medium'
      ? { t: 'M', bg: '#06b6d4', fg: '#0d1117' }
      : h?.ship === 'large'
        ? { t: 'L', bg: '#6b7280', fg: '#ffffff' }
        : h?.ship === 'capital'
          ? { t: 'XL', bg: '#f87171', fg: '#0d1117' }
          : h?.ship === 'xlarge' || h?.size === 2
            ? { t: 'H', bg: '#a3e635', fg: '#0d1117' }
            : { t: '?', bg: '#6b7280', fg: '#ffffff' }; // 4 Nov 2026: never two sizes, "?" = not known yet
// biggest first (for a far end with two holes)
export const shipRank = (h: PublicHole) =>
  h.ship === 'small'
    ? 0
    : h.ship === 'medium'
      ? 1
      : h.ship === 'large'
        ? 2
        : h.ship === 'xlarge'
          ? 3
          : h.ship === 'capital'
            ? 4
            : (h.size ?? 1) * 1.5;
// hours left (null = not known); short = the old "less than 2 hours" flag when there is no end time
export const hoursLeft = (h: PublicHole, now: number) =>
  h.expires ? Math.max(0, (h.expires - now) / 3_600_000) : h.short ? 1.5 : null;
const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16);
const agoWord = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
// every detail of one hole, for hover tips (far = the far end's name, hub = "Thera" / "Turnur")
export const holeTipLines = (h: PublicHole, far: string, hub: string, now: number) => {
  const hl = hoursLeft(h, now);
  const out: string[] = [];
  if (h.hub_sig || h.other_sig)
    out.push(`Signature in ${hub}: ${h.hub_sig || '?'}`, `Signature in ${far}: ${h.other_sig || '?'}`);
  if (h.wh_type) out.push(`Wormhole type: ${h.wh_type}`);
  out.push(`Biggest ship: ${shipTip(h)}`);
  if (h.expires && hl != null) {
    const w = `About ${hl < 1 ? `${Math.round(hl * 60)} minutes` : `${Math.floor(hl)} hr${Math.floor(hl) === 1 ? '' : 's'} ${Math.round((hl % 1) * 60)} mins`} left (ends ${hhmm(h.expires)} EVE time)`;
    out.push(hl < 4 ? `<r>${w}</r>` : w);
  } else if (h.short) out.push('<r>Less than 2 hours left</r>');
  if (h.found) out.push(`<g>Found ${agoWord(now - h.found)} ago</g>`);
  return out;
};

// Wanderer keeps only these three sizes for EVE Scout's holes (medium and large are one)
export const sizeWord = (s?: number | null) => (s === 0 ? 'S' : s === 2 ? 'H' : '?');
export const sizeTip = (s?: number | null) =>
  s === 0
    ? 'S (up to destroyers)'
    : s === 1
      ? 'Size not known yet (medium or large)'
      : s === 2
        ? 'H or XL (freighters or bigger)'
        : 'Size not known';

const PUBLIC_KEY = 'alRegionMapPublic';
// 24 Nov 2026: ticked from the start (it was unticked); set in Map settings, Appearance. null = the start value
export const readPublicOn = () => {
  try {
    return localStorage.getItem(PUBLIC_KEY) !== '0';
  } catch {
    return true;
  }
};
const publicSubs = new Set<() => void>();
export const writePublicOn = (on: boolean | null) => {
  try {
    if (on === null) localStorage.removeItem(PUBLIC_KEY);
    else localStorage.setItem(PUBLIC_KEY, on ? '1' : '0');
  } catch {
    // browser storage not available: the tick box just isn't remembered
  }
  publicSubs.forEach(f => f());
};
const subscribePublic = (f: () => void) => {
  publicSubs.add(f);
  return () => {
    publicSubs.delete(f);
  };
};
export const usePublicOn = () => useSyncExternalStore(subscribePublic, readPublicOn);

const POLL_MS = 60_000;
const NONE: PublicHole[] = [];

// asks the server on open and every minute (the region map is only mounted while it is open)
export const usePublicHoles = (outCommand: OutCommandHandler) => {
  const [holes, setHoles] = useState<PublicHole[]>(NONE);
  useEffect(() => {
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const res = (await outCommand({ type: OutCommand.getAlliancePublicHoles, data: {} })) as
          | { holes?: PublicHole[]; pending?: boolean }
          | undefined;
        if (alive && res && Array.isArray(res.holes))
          setHoles(res.holes.map(h => ({ ...h, hub: String(h.hub), other: String(h.other) })));
        // bug 74: the server's own EVE Scout read is still on its way — ask again in a few seconds
        if (alive && res?.pending) retry = setTimeout(load, 5000);
      } catch (e) {
        console.error('Ariadne: could not load the Thera / Turnur holes', e);
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
      clearTimeout(retry);
    };
  }, [outCommand]);
  return holes;
};
