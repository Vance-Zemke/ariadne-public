// Alliance Map theme (bug 69, 2 Nov 2026): who holds each null-sec system, on the wormhole map's k-space cards —
// "just like the region map": the holder's logo + [TICKER] bottom left, hover for the details.
// Same server data as the region map's "Sovereignty" (alliance_kspace_stats.ex, the "get_kspace_stats" request),
// so no server changes. One shared store for every card: cards that appear together are asked in ONE request,
// and everything known is asked again every 10 minutes (EVE updates sovereignty about once an hour).
import { useEffect, useSyncExternalStore } from 'react';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';

const BATCH_MS = 300;
const REFRESH_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;

export type SovHere = { o: string; h?: string | null };
export type SovOwner = { n?: string | null; t?: string | null; c: number; ex?: string | null; fd?: string | null };

const sys = new Map<string, SovHere | null>(); // null = asked, nobody holds it
const owners = new Map<string, SovOwner>();
// jumps + rats killed in EVE's last hourly count, for low-sec and null-sec systems on the wormhole map
export type KspaceNums = { j: number; r: number };
const nums = new Map<string, KspaceNums>();
const askedAt = new Map<string, number>();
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
let batchTimer: ReturnType<typeof setTimeout> | null = null;
let batchOut: OutFn | null = null;

const sendBatch = async () => {
  batchTimer = null;
  const ids = [...waiting];
  waiting.clear();
  const out = batchOut;
  if (!out || ids.length === 0) return;
  const now = Date.now();
  ids.forEach(id => askedAt.set(id, now));
  try {
    const res = await out({ type: OutCommand.getKspaceStats, data: { system_ids: ids } });
    const sv = (res?.sov ?? null) as Record<string, SovHere> | null;
    const ow = (res?.sov_owners ?? {}) as Record<string, SovOwner>;
    if (!sv) throw new Error('no sovereignty in the reply');
    Object.entries(ow).forEach(([k, v]) => owners.set(k, v));
    ids.forEach(id => sys.set(id, sv[id] ?? null));
    const jm = (res?.jumps ?? {}) as Record<string, number>;
    const rt = (res?.rats ?? {}) as Record<string, number>;
    ids.forEach(id => nums.set(id, { j: Number(jm[id]) || 0, r: Number(rt[id]) || 0 }));
  } catch (err) {
    // try again in a minute
    ids.forEach(id => askedAt.set(id, now - REFRESH_MS + RETRY_MS));
    console.warn('[AllianceSov] could not load sovereignty', err);
  } finally {
    version++;
    listeners.forEach(l => l());
  }
};

const request = (id: string, out: OutFn) => {
  const t = askedAt.get(id);
  if (t && Date.now() - t < REFRESH_MS) return;
  waiting.add(id);
  batchOut = out;
  if (!batchTimer) batchTimer = setTimeout(sendBatch, BATCH_MS);
};

/** The holder of this system (null-sec only — pass wanted=false for anything else), or null. */
export const useAllianceSov = (
  systemId: string | number,
  wanted: boolean,
  outCommand: unknown,
): { sv: SovHere; ow: SovOwner } | null => {
  const id = String(systemId);
  useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    if (!wanted) return;
    request(id, outCommand as OutFn);
    const t = setInterval(() => request(id, outCommand as OutFn), REFRESH_MS + 1000);
    return () => clearInterval(t);
  }, [id, wanted, outCommand]);
  if (!wanted) return null;
  const sv = sys.get(id);
  const ow = sv ? owners.get(sv.o) : undefined;
  return sv && ow ? { sv, ow } : null;
};

/** Jumps and rats killed in this system in EVE's last hourly count, or null until the server has answered. */
export const useAllianceKspaceNums = (
  systemId: string | number,
  wanted: boolean,
  outCommand: unknown,
): KspaceNums | null => {
  const id = String(systemId);
  useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    if (!wanted) return;
    request(id, outCommand as OutFn);
    const t = setInterval(() => request(id, outCommand as OutFn), REFRESH_MS + 1000);
    return () => clearInterval(t);
  }, [id, wanted, outCommand]);
  return wanted ? (nums.get(id) ?? null) : null;
};

/** 1234 -> "1.2k", so three numbers fit on a system's second line. */
export const shortCount = (n: number) =>
  n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);

/** Hover text, the same lines as the region map's logo (without "in this region"). */
export const sovTip = (sv: SovHere, ow: SovOwner): string => {
  const npc = sv.o.startsWith('f');
  const name = ow.n ?? (npc ? 'NPC faction' : 'Unknown alliance');
  return [
    `${name}${ow.t ? ` [${ow.t}]` : ''}${npc ? ' (NPC)' : ''}`,
    `<g>Holds ${ow.c} system${ow.c === 1 ? '' : 's'} in all of EVE</g>`,
    ...(ow.ex ? [`<g>Executor: ${ow.ex}</g>`] : []),
    ...(sv.h ? [`<g>Holding corporation here: ${sv.h}</g>`] : []),
    ...(ow.fd ? [`<g>Founded: ${ow.fd}</g>`] : []),
  ].join('\n');
};

export const sovLogoUrl = (sv: SovHere) =>
  `https://images.evetech.net/${sv.o.startsWith('f') ? 'corporations' : 'alliances'}/${sv.o.slice(1)}/logo?size=64`;

/** "[TICKER]", or "(NPC)" for NPC null-sec. */
export const sovLabel = (sv: SovHere, ow: SovOwner) => (sv.o.startsWith('f') ? '(NPC)' : ow.t ? `[${ow.t}]` : '');
