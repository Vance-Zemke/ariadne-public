// Alliance Map theme (job M, 20 Oct 2026): trade-hub jumps on every k-space card of the wormhole map, like "Jita 7J, Amarr 1J".
//
// Plan (19 Oct 2026): hubs Jita, Amarr, Dodixie, Rens, Hek; safest route by Wanderer's own route
// service; only hubs within HUB_MAX_JUMPS; only the 2 nearest, nearest first; nothing if none is near.
// The server counts the route over stargates only (the wormhole chain is not used), so the number never
// changes while the page is open — each system is asked once (failures again after a while).
// No Wanderer files are changed apart from the one new server request "get_alliance_hub_jumps".
import { useEffect, useSyncExternalStore } from 'react';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';

/** Only hubs this close are shown. One number on purpose, so it can become a setting later. */
export const HUB_MAX_JUMPS = 15;
/** How many hubs at most. */
export const HUB_SHOWN = 2;

export const TRADE_HUBS: { id: string; name: string }[] = [
  { id: '30000142', name: 'Jita' },
  { id: '30002187', name: 'Amarr' },
  { id: '30002659', name: 'Dodixie' },
  { id: '30002510', name: 'Rens' },
  { id: '30002053', name: 'Hek' },
];

const BATCH_MS = 300; // gather all cards that appear together into ONE request
const RETRY_MS = 5 * 60 * 1000; // a failed request is tried again after this long

// ---- one shared store for every card ----
type Jumps = Record<string, number>; // hub id -> jumps
const known = new Map<string, Jumps>();
// hub id -> [low-sec systems, null-sec systems] on that route (the start system is not counted)
type Danger = Record<string, [number, number]>;
const danger = new Map<string, Danger>();
const failedAt = new Map<string, number>();
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getVersion = () => version;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OutFn = (payload: any) => Promise<any>;
const waiting = new Set<string>();
const asked = new Set<string>(); // in flight
let batchTimer: ReturnType<typeof setTimeout> | null = null;
let batchOut: OutFn | null = null;

const sendBatch = async () => {
  batchTimer = null;
  const ids = [...waiting].filter(id => !asked.has(id));
  waiting.clear();
  const out = batchOut;
  if (!out || ids.length === 0) return;
  ids.forEach(id => asked.add(id));
  try {
    const resp = await out({ type: OutCommand.getAllianceHubJumps, data: { system_ids: ids } });
    const got = (resp?.hub_jumps ?? null) as Record<string, Jumps> | null;
    if (!got || resp?.error) throw new Error('no reply');
    ids.forEach(id => {
      if (got[id]) {
        known.set(id, got[id]);
        if (resp?.hub_danger?.[id]) danger.set(id, resp.hub_danger[id] as Danger);
        failedAt.delete(id);
      } else failedAt.set(id, Date.now());
    });
  } catch (err) {
    ids.forEach(id => failedAt.set(id, Date.now()));
    console.warn('[AllianceHubs] could not load trade-hub jumps', err);
  } finally {
    ids.forEach(id => asked.delete(id));
    version++;
    listeners.forEach(l => l());
  }
};

const requestJumps = (id: string, out: OutFn) => {
  if (known.has(id) || asked.has(id)) return;
  const f = failedAt.get(id);
  if (f && Date.now() - f < RETRY_MS) return;
  waiting.add(id);
  batchOut = out;
  if (!batchTimer) batchTimer = setTimeout(sendBatch, BATCH_MS);
};

// pure: "Jita 7J, Amarr 1J" — the HUB_SHOWN nearest hubs within HUB_MAX_JUMPS, nearest first ('' if none)
// a hub's own card leaves itself out ("Jita 0J" says nothing — 20 Oct 2026) and shows the next hubs
// each hub is followed by "~low~null": how many systems of that route are low-sec / null-sec ("Jita 8J~1~0")
export const hubJumpsText = (jumps: Jumps | undefined, dang?: Danger): string => {
  if (!jumps) return '';
  return TRADE_HUBS.map((h, order) => ({ ...h, order, j: jumps[h.id] }))
    .filter(h => typeof h.j === 'number' && h.j > 0 && h.j <= HUB_MAX_JUMPS)
    .sort((a, b) => a.j - b.j || a.order - b.order)
    .slice(0, HUB_SHOWN)
    .map(h => `${h.name} ${h.j}J~${dang?.[h.id]?.[0] ?? 0}~${dang?.[h.id]?.[1] ?? 0}`)
    .join(', ');
};

export type HubPart = { name: string; jumps: number; ls: number; ns: number };
/** The hub line taken apart again, for drawing. */
export const hubParts = (line: string): HubPart[] =>
  line
    .split(', ')
    .filter(Boolean)
    .map(p => {
      const [text, ls, ns] = p.split('~');
      const cut = text.lastIndexOf(' ');
      return { name: text.slice(0, cut), jumps: parseInt(text.slice(cut + 1), 10) || 0, ls: +ls || 0, ns: +ns || 0 };
    });

/** The rollover lines, one per hub: "Jita: 8 jumps, 1 of them low-sec". */
export const hubTipLines = (parts: HubPart[]): string =>
  parts
    .map(p => {
      const bad = [p.ls ? `<ls>${p.ls} of them low-sec</ls>` : '', p.ns ? `<ns>${p.ns} of them null-sec</ns>` : '']
        .filter(Boolean)
        .join(', ');
      return `${p.name}: ${p.jumps} ${p.jumps === 1 ? 'jump' : 'jumps'}${bad ? ', ' + bad : ', all high-sec'}`;
    })
    .join('\n');

/** The hub line for this system, or '' (nothing near, not known yet, or not wanted). */
export const useAllianceHubJumps = (systemId: string | number, wanted: boolean, outCommand: unknown): string => {
  const id = String(systemId);
  useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    if (wanted) requestJumps(id, outCommand as OutFn);
  }, [id, wanted, outCommand]);
  return wanted ? hubJumpsText(known.get(id), danger.get(id)) : '';
};
