// Alliance Map theme (job O, 19 Oct 2026): "kills in the last hour" for the wormhole-map cards.
//
// Why our own file: Wanderer's useNodeKillsCount shows two different numbers (about 24 hours until the
// system's kill list arrives, then 1 hour), its 24-hour total only ever goes up, and its 1-hour count only
// re-counts when a new kill arrives. This hook always means "last hour" and re-counts every minute.
// No Wanderer files are changed: we only READ Wanderer's live kill lists and ask the server with
// Wanderer's own "get_systems_kills" request.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { DetailedKill } from '@/hooks/Mapper/types/kills';

const HOUR_MS = 60 * 60 * 1000;
const TICK_MS = 60 * 1000; // re-count once a minute, so old kills drop off by themselves
const REFRESH_MS = 15 * 60 * 1000; // ask the server again now and then, in case a live update was missed
const BATCH_MS = 300; // gather all cards that appear together into ONE request

// ---- one shared minute clock for every card ----
let now = Date.now();
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;
const subscribeClock = (fn: () => void) => {
  clockListeners.add(fn);
  if (!clockTimer) {
    now = Date.now();
    clockTimer = setInterval(() => {
      now = Date.now();
      clockListeners.forEach(l => l());
    }, TICK_MS);
  }
  return () => {
    clockListeners.delete(fn);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
};
const getNow = () => now;

// ---- our own copy of each system's kill list (kept apart from Wanderer's, so its Kills window is unchanged) ----
type Fetched = { kills: DetailedKill[]; at: number };
const fetched = new Map<string, Fetched>();
let version = 0;
const storeListeners = new Set<() => void>();
const subscribeStore = (fn: () => void) => {
  storeListeners.add(fn);
  return () => storeListeners.delete(fn);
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
    const resp = await out({ type: OutCommand.getSystemsKills, data: { system_ids: ids, since_hours: 1 } });
    const got = (resp?.systems_kills ?? null) as Record<string, DetailedKill[]> | null;
    if (got) {
      const at = Date.now();
      // a system missing from the reply has no kills on the server's list
      ids.forEach(id => fetched.set(id, { kills: got[id] ?? [], at }));
      version++;
      storeListeners.forEach(l => l());
    }
  } catch (err) {
    console.warn('[AllianceKills] could not load kill lists', err);
  } finally {
    ids.forEach(id => asked.delete(id));
  }
};

const requestKills = (id: string, out: OutFn) => {
  const f = fetched.get(id);
  if (f && Date.now() - f.at < REFRESH_MS) return;
  if (asked.has(id)) return;
  waiting.add(id);
  batchOut = out;
  if (!batchTimer) batchTimer = setTimeout(sendBatch, BATCH_MS);
};

// pure: unique kills (by killmail id) from both lists with a time inside the last hour, newest first
export const listLastHour = (lists: (DetailedKill[] | undefined)[], nowMs: number): DetailedKill[] => {
  const from = nowMs - HOUR_MS;
  const seen = new Map<string, { k: DetailedKill; t: number }>();
  for (const list of lists) {
    if (!list) continue;
    for (const k of list) {
      if (!k?.kill_time) continue;
      const t = new Date(k.kill_time).getTime();
      if (isNaN(t) || t < from) continue;
      seen.set(String(k.killmail_id), { k, t });
    }
  }
  return [...seen.values()].sort((a, b) => b.t - a.t).map(x => x.k);
};

/** Kills in this system in the last hour (newest first), or null while not known yet. */
export const useAllianceKillsLastHour = (systemId: string | number): DetailedKill[] | null => {
  const id = String(systemId);
  const {
    outCommand,
    data: { detailedKills = {} },
  } = useMapRootState();
  const nowMs = useSyncExternalStore(subscribeClock, getNow);
  const ver = useSyncExternalStore(subscribeStore, getVersion);

  // ask on first show, and again every REFRESH_MS (checked on each minute tick)
  useEffect(() => {
    requestKills(id, outCommand as OutFn);
  }, [id, outCommand, nowMs]);

  const live = detailedKills[id]; // Wanderer's live list, updated when a new kill comes in
  return useMemo(() => {
    const ours = fetched.get(id);
    if (!ours && !live) return null;
    return listLastHour([ours?.kills, live], nowMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, live, nowMs, ver]);
};
