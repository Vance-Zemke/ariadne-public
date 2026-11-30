// Alliance Map theme — bubbles and 'eyes' on the two ends of a GATE line on the region map (bug 189).
// Kept in the server's memory only, like the region map's pings (alliance_region_pings_event_handler.ex): one list
// per map, shared with everyone on it; a server restart clears it. A bubble goes by itself 3 hours after it was
// reported; 'eyes' go when the character leaves the system or logs off. Every change comes to everyone as the whole
// list, inside the pings event (key gate_marks).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { registerWatchDropper, watcherGone } from '../AllianceEnds/allianceEnds';

export type GateWatcher = { id: string; name: string; at: number }; // at = server clock, ms
export type GateMark = {
  a: string; // the gate's two systems, lower id first
  b: string;
  sys: string; // which end
  bub: { at: number; by: string } | null;
  w: GateWatcher[];
};
type Payload = { gate_marks?: GateMark[]; now?: number; ok?: boolean };
type Char = { eve_id: string; online: boolean; location: { solar_system_id: number | null } | null };

export const GATE_BUBBLE_MS = 3 * 60 * 60 * 1000; // same as the server

let marks: GateMark[] = [];
let offset = 0; // server clock minus this browser's clock
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const take = (p?: Payload | null) => {
  if (!p || !Array.isArray(p.gate_marks)) return;
  if (typeof p.now === 'number') offset = p.now - Date.now();
  marks = p.gate_marks;
  subs.forEach(f => f());
};

// Asking for the list. An ask sent while the map page is still starting gets no answer at all, so the first
// ask is repeated until one is answered, and the list is asked for again every time the region map opens.
let loaded = false;
export const loadGateMarks = (outCommand: OutCommandHandler) =>
  outCommand<Payload>({ type: OutCommand.getAllianceGateMarks, data: {} })
    .then(r => {
      if (r && Array.isArray(r.gate_marks)) loaded = true;
      take(r);
    })
    .catch(e => console.warn('[AllianceGateMarks] could not load', e));

export const gateMarkKey = (a: string, b: string, sys: string) =>
  Number(a) < Number(b) ? `${a}|${b}|${sys}` : `${b}|${a}|${sys}`;
// a server time as this browser's clock would show it (for the "25 mins" hover texts)
export const gateIso = (at: number) => new Date(at - offset).toISOString();
const bubbleLive = (m: GateMark) => !!m.bub && Date.now() + offset < m.bub.at + GATE_BUBBLE_MS;

// the marks to draw, by gateMarkKey; a bubble past its 3 hours is left out without waiting for the server
export const useGateMarks = (outCommand: OutCommandHandler) => {
  const list = useSyncExternalStore(sub, () => marks);
  useEffect(() => {
    loadGateMarks(outCommand);
  }, [outCommand]);
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 30000);
    return () => clearInterval(t);
  }, []);
  const out = new Map<string, GateMark>();
  for (const m of list) out.set(gateMarkKey(m.a, m.b, m.sys), bubbleLive(m) ? m : { ...m, bub: null });
  return out;
};

const send = (outCommand: OutCommandHandler, type: OutCommand, data: Record<string, unknown>) =>
  outCommand<Payload>({ type, data })
    .then(take)
    .catch(e => console.warn('[AllianceGateMarks] could not save', e));

export const setGateBubble = (
  outCommand: OutCommandHandler,
  end: { a: string; b: string; sys: string },
  on: boolean,
  by: string,
) => send(outCommand, OutCommand.setAllianceGateBubble, { a: end.a, b: end.b, sys: end.sys, on, by });
export const addGateEyes = (
  outCommand: OutCommandHandler,
  end: { a: string; b: string; sys: string },
  characterEveId: string,
) =>
  send(outCommand, OutCommand.addAllianceGateEyes, {
    a: end.a,
    b: end.b,
    sys: end.sys,
    character_eve_id: characterEveId,
  });
export const dropGateEyes = (outCommand: OutCommandHandler, characterEveIds: string[]) =>
  send(outCommand, OutCommand.dropAllianceGateEyes, { character_eve_ids: characterEveIds });

// Runs all the time the map is open (also while the region map is closed): loads the list, takes every change,
// lets the wormhole map take a character off a gate when it starts watching a wormhole end or a structure, and
// takes 'eyes' off a gate when their character has left that system or logged off (any browser on the map does
// this, like for the 'eyes' on the wormhole map).
export const useGateMarksHost = (outCommand: OutCommandHandler, characters: Char[] | undefined) => {
  const list = useSyncExternalStore(sub, () => marks);

  useEffect(() => {
    let tries = 0;
    loadGateMarks(outCommand);
    const t = setInterval(() => {
      tries += 1;
      if (loaded || tries > 24) clearInterval(t);
      else loadGateMarks(outCommand);
    }, 5000);
    return () => clearInterval(t);
  }, [outCommand]);

  useMapEventListener(ev => {
    if (ev.name === Commands.allianceRegionPings) take(ev.data as Payload);
  });

  useEffect(() => {
    registerWatchDropper('gates', charId => {
      if (marks.some(m => m.w.some(w => w.id === charId))) dropGateEyes(outCommand, [charId]);
    });
    return () => registerWatchDropper('gates', null);
  }, [outCommand]);

  const asked = useRef(new Map<string, number>()); // character → when its removal was last asked for
  useEffect(() => {
    if (!characters?.length) return;
    const byId = new Map(characters.map(c => [c.eve_id, c]));
    const now = Date.now();
    const gone: string[] = [];
    for (const m of list)
      for (const w of m.w) {
        if (!watcherGone(m.sys, byId.get(w.id))) continue;
        if (now - (asked.current.get(w.id) ?? 0) < 10000) continue;
        asked.current.set(w.id, now);
        gone.push(w.id);
      }
    if (gone.length) dropGateEyes(outCommand, [...new Set(gone)]);
  }, [list, characters, outCommand]);
};
