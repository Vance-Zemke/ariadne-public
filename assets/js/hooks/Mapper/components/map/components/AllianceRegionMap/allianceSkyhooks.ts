// Alliance Map theme — bug 172 (15 Nov 2026): raidable Skyhooks on the k-space region map.
// EVE's own public list (ESI /skyhooks/raidable): every Skyhook whose reagents can be stolen now, or within
// about two hours. The server reads it once for everyone, at most every 5 minutes, and only while someone
// has "Skyhooks" ticked in Additional Info (event get_alliance_skyhooks, a read). A null-sec system with
// such a Skyhook gets the widest band round its box, green = open now, blue = opens soon, and the time
// inside the box. View only.
import { useEffect, useMemo, useState } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

// s = solar system id, p = planet name (when EVE gave it), k = planet kind, from / to = the window in ms
export type Skyhook = { s: string; p?: string | null; k?: 'lava' | 'ice' | null; from: number; to: number };

const POLL_MS = 300_000; // EVE makes a new list every 5 minutes
const TICK_MS = 30_000; // the countdowns move on twice a minute
const RETRY_MS = 5_000;
const RETRY_MAX = 8;
const NONE: Skyhook[] = [];
const EMPTY = new Map<string, Skyhook[]>();

// open ones first (the one closing soonest first), then the ones still to open (soonest first)
const order = (now: number) => (a: Skyhook, b: Skyhook) => {
  const ao = a.from <= now;
  const bo = b.from <= now;
  if (ao !== bo) return ao ? -1 : 1;
  return ao ? a.to - b.to : a.from - b.from;
};

/** Asks the server only while Skyhooks is ticked: on ticking, then every 5 minutes. */
export const useSkyhooks = (outCommand: OutCommandHandler, on: boolean) => {
  const [list, setList] = useState<Skyhook[]>(NONE);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) {
      setList(NONE);
      return;
    }
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    const load = async () => {
      try {
        const res = (await outCommand({ type: OutCommand.getAllianceSkyhooks, data: {} })) as
          | { skyhooks?: Skyhook[]; pending?: boolean }
          | undefined;
        if (!alive || !res) return;
        if (Array.isArray(res.skyhooks) && (res.skyhooks.length > 0 || !res.pending))
          setList(
            res.skyhooks
              .map(h => ({ ...h, s: String(h.s), from: Number(h.from), to: Number(h.to) }))
              .filter(h => h.from > 0 && h.to > h.from),
          );
        setNow(Date.now());
        // the server's own read from EVE is still on its way: ask again in a few seconds
        if (res.pending && tries++ < RETRY_MAX) retry = setTimeout(load, RETRY_MS);
        else tries = 0;
      } catch (e) {
        console.error('Ariadne: could not load the raidable Skyhooks', e);
      }
    };
    load();
    const poll = setInterval(load, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => {
      alive = false;
      clearInterval(poll);
      clearInterval(tick);
      clearTimeout(retry);
    };
  }, [outCommand, on]);
  // per system, without the windows that have closed
  const bySys = useMemo(() => {
    if (!on || list.length === 0) return EMPTY;
    const m = new Map<string, Skyhook[]>();
    for (const h of list) {
      if (h.to <= now) continue;
      const a = m.get(h.s);
      if (a) a.push(h);
      else m.set(h.s, [h]);
    }
    for (const a of m.values()) a.sort(order(now));
    return m;
  }, [on, list, now]);
  return { bySys, now };
};

// "47m" / "1h5m" (never below 1m)
const short = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60}m`;
};
const long = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  const h = Math.floor(m / 60);
  return m < 60 ? `${m} min` : `${h} h ${m % 60} min`;
};
const hhmm = (ms: number) => new Date(ms).toISOString().slice(11, 16);

export const SKYHOOK_OPEN = '#16a34a'; // green = open now
export const SKYHOOK_SOON = '#0b3a1e'; // dim green = opens soon (12 Dec 2026, was blue; then much dimmer)

/** What the system shows: the most urgent Skyhook (open = time left, else time until it opens), "+N" for more. */
export const skyhookInfo = (hooks: Skyhook[], now: number) => {
  const h = hooks[0];
  const open = h.from <= now;
  return {
    open,
    colour: open ? SKYHOOK_OPEN : SKYHOOK_SOON,
    time: short(open ? h.to - now : h.from - now),
    more: hooks.length > 1 ? ` +${hooks.length - 1}` : '',
  };
};

const KIND: Record<string, string> = { lava: 'lava planet, magmatic gas', ice: 'ice planet, superionic ice' };

// " at E-BWUU Planet II", the planet part in gold so the number is easy to find (EVE's planet names are the
// system name + a Roman number)
const planetWords = (p?: string | null) => {
  if (!p) return '';
  const i = p.lastIndexOf(' ');
  return i > 0 ? ` at ${p.slice(0, i)} <y>Planet ${p.slice(i + 1)}</y>` : ` at <y>${p}</y>`;
};

/** For the system's hover: every raidable Skyhook of the system with its planet and window. */
export const skyhookTip = (hooks: Skyhook[], now: number) =>
  [
    ...hooks.flatMap(h => [
      `Raidable Skyhook${planetWords(h.p)}`,
      ...(h.k && KIND[h.k] ? [`(${KIND[h.k]})`] : []),
      h.from <= now
        ? `<r>Open now, closes in ${long(h.to - now)} (${hhmm(h.to)} EVE time)</r>`
        : `Opens in ${long(h.from - now)} (${hhmm(h.from)} to ${hhmm(h.to)} EVE time)`,
    ]),
    '<g>The window closes early when someone raids it</g>',
    '<g>From EVE, checked every 5 minutes</g>',
  ].join('\n');
