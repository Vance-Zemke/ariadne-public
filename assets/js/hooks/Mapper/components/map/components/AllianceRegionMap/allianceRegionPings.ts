// Alliance Map theme — pings on the k-space region map (28 Oct 2026): for pilots roaming out of
// wormhole space, e.g. in null-sec — "Meet in X", "Meet at Y gate" or an own message. Everyone on the
// same map with the region map open sees it. Kept only in the server's memory (alliance_region_pings_event_handler.ex):
// one ping per pilot, 60 minutes, anyone can remove one. NOT Wanderer's rally ping (that one needs the system on
// the wormhole map, and only one per map).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

// bug 11 (30 Oct 2026): "Rally at" on a half card's wormhole system — k c = connection, s = structure,
// g = signature; t = the words after "at the " ("C3 J654321 WH"); ln = where a signature's wormhole leads
export type RegionPingTarget = { k: 'c' | 's' | 'g'; id: string; t?: string | null; ln?: string | null };
export type RegionPing = {
  id: string;
  solar_system_id: string;
  gate_to: string | null;
  text: string;
  character_eve_id: string;
  character_name: string;
  at: number; // server clock, ms
  expires?: number; // server clock, ms (how long was chosen in the Ping window)
  target?: RegionPingTarget | null; // bug 11: null / missing = whole system
};
type Payload = { pings?: RegionPing[]; now?: number; ok?: boolean };

export const PING_LIFE_MS = 60 * 60 * 1000; // never longer than this (same as the server)
// how long a ping lasts: boxes in the Ping window, default 10 minutes (28 Oct 2026) — same list as the server
export const PING_MINUTES = [1, 5, 10, 15, 30, 60];
export const PING_DEFAULT_MIN = 10;
export const PING_TEXT_MAX = 100;

// what the ping says — "Meet at Hek gate", not "Meet on the gate to Hek" (28 Oct 2026)
export const gateText = (gateName: string) => `Meet at ${gateName} gate`;
export const pingText = (p: RegionPing, sysName: (id: string) => string) =>
  p.text ? p.text : p.gate_to ? gateText(sysName(p.gate_to)) : `Meet in ${sysName(p.solar_system_id)}`;

export const ageText = (ms: number) => {
  const m = Math.floor(Math.max(0, ms) / 60000);
  return m < 1 ? 'just now' : m === 1 ? '1 min ago' : `${m} mins ago`;
};
const leftText = (ms: number) => {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m === 1 ? '1 min left' : `${m} mins left`;
};
const endOf = (p: RegionPing) => Math.min(p.expires ?? Infinity, p.at + PING_LIFE_MS);

export const useRegionPings = (outCommand: OutCommandHandler, onNew: (fresh: RegionPing[]) => void) => {
  const [pings, setPings] = useState<RegionPing[]>([]);
  const offset = useRef(0); // server clock minus this browser's clock
  const known = useRef<Set<string> | null>(null); // ids already seen; null until the first list arrived
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;
  const [, setTick] = useState(0);

  const take = useCallback((p?: Payload | null) => {
    if (!p || !Array.isArray(p.pings)) return;
    if (typeof p.now === 'number') offset.current = p.now - Date.now();
    const list = [...p.pings].sort((a, b) => b.at - a.at); // newest first
    if (known.current) {
      const seen = known.current;
      const fresh = list.filter(x => !seen.has(x.id));
      if (fresh.length) onNewRef.current(fresh);
    }
    known.current = new Set(list.map(x => x.id));
    setPings(list);
  }, []);

  // the pings already there when the region map opens (no crosshair / message for those)
  useEffect(() => {
    let alive = true;
    outCommand<Payload>({ type: OutCommand.getAllianceRegionPings, data: {} })
      .then(r => alive && take(r))
      .catch(e => console.warn('[AllianceRegionPings] could not load pings', e));
    return () => {
      alive = false;
    };
  }, [outCommand, take]);

  // every change anyone makes comes to everyone on the map as the whole list
  useMapEventListener(ev => {
    if (ev.name === Commands.allianceRegionPings) take(ev.data as Payload);
  });

  // ages ("5 mins ago"), "mins left" and the end move on by themselves
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 10000);
    return () => clearInterval(t);
  }, []);

  const serverNow = () => Date.now() + offset.current;
  const live = pings.filter(p => serverNow() < endOf(p));

  const add = async (
    systemId: string,
    gateTo: string | null,
    text: string,
    minutes: number,
    target: RegionPingTarget | null = null,
  ) => {
    try {
      const r = await outCommand<Payload>({
        type: OutCommand.addAllianceRegionPing,
        data: {
          solar_system_id: systemId,
          gate_to: gateTo,
          text: text.trim().slice(0, PING_TEXT_MAX),
          minutes,
          target,
        },
      });
      if (r?.ok) take(r);
      return !!r?.ok;
    } catch (e) {
      console.warn('[AllianceRegionPings] could not send ping', e);
      return false;
    }
  };
  const cancel = async (id: string) => {
    try {
      take(await outCommand<Payload>({ type: OutCommand.cancelAllianceRegionPing, data: { id } }));
    } catch (e) {
      console.warn('[AllianceRegionPings] could not remove ping', e);
    }
  };
  const age = (p: RegionPing) => ageText(serverNow() - p.at);
  const left = (p: RegionPing) => leftText(endOf(p) - serverNow());

  return { pings: live, add, cancel, age, left };
};
