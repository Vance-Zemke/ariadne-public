// Alliance Map theme - which friends have a cyno fitted (13 Dec 2026), for the "c" on the region map's
// Friends mark. Two sources:
// 1. read from EVE by the server (the same read as the fleet fuel's): a cyno module in a HIGH slot of the ship
//    the character flies. Only for characters added with the assets permission; EVE's list can be an hour old.
// 2. set by hand, for the time EVE's list is behind: kept in the server's memory only, one list per map, shared
//    with everyone on it (inside the pings event, key cyno_marks). A hand-set mark belongs to one ship type and
//    is not shown once the character flies another.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import { commsOf } from '../AllianceComms/allianceComms';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

/** Cynosural Field Generator I, Covert Cynosural Field Generator I, Industrial Cynosural Field Generator */
export const CYNO_TYPES = [21096, 28646, 52694];

// by = the main character of the person who set it, by_id = that character's id (for its comms name)
export type CynoMark = { id: string; ship: number; by: string; by_id?: string; at: number };
type Payload = { cyno_marks?: CynoMark[]; ok?: boolean };
type FleetFit = { eve_id: string; mods?: number[]; state?: string };
/** how a character's "c" is known: 'eve' = read from EVE, 'hand' = set by a person (by = who) */
export type CynoOf = { how: 'eve' | 'hand'; by: string };

let marks: CynoMark[] = [];
let read: Record<string, true> = {}; // "character:ship type" -> a cyno was read from EVE
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const tell = () => subs.forEach(f => f());
const take = (p?: Payload | null) => {
  if (!p || !Array.isArray(p.cyno_marks)) return;
  marks = p.cyno_marks;
  tell();
};

let loaded = false;
const loadCynoMarks = (outCommand: OutCommandHandler) =>
  outCommand<Payload>({ type: OutCommand.getAllianceCynoMarks, data: {} })
    .then(r => {
      if (r && Array.isArray(r.cyno_marks)) loaded = true;
      take(r);
    })
    .catch(e => console.warn('[AllianceCyno] could not load', e));

/** sets (on) or takes off a hand-set "c" for a character in the ship type it flies now */
export const setCynoMark = (outCommand: OutCommandHandler, characterEveId: string, shipTypeId: number, on: boolean) =>
  outCommand<Payload>({
    type: OutCommand.setAllianceCynoMark,
    data: { character_eve_id: characterEveId, ship: shipTypeId, on },
  })
    .then(take)
    .catch(e => console.warn('[AllianceCyno] could not save', e));

const keyOf = (c: CharacterTypeRaw) => `${c.eve_id}:${c.ship?.ship_type_id ?? 0}`;

/**
 * Runs while the region map is open: loads the hand-set marks, takes every change, and asks the server for the
 * fits of the online characters in the systems given (the map shown and the systems in jump range), again every
 * 5 minutes and sooner while a read is on its way.
 */
export const useAllianceCynoHost = (
  outCommand: OutCommandHandler,
  characters: CharacterTypeRaw[] | undefined,
  systemIds: Set<string>,
) => {
  useEffect(() => {
    let tries = 0;
    loadCynoMarks(outCommand);
    const t = setInterval(() => {
      tries += 1;
      if (loaded || tries > 24) clearInterval(t);
      else loadCynoMarks(outCommand);
    }, 5000);
    return () => clearInterval(t);
  }, [outCommand]);

  useMapEventListener(ev => {
    if (ev.name === Commands.allianceRegionPings) take(ev.data as Payload);
  });

  const askKey = useMemo(
    () =>
      (characters ?? [])
        .filter(
          c =>
            c.online &&
            c.ship?.ship_type_id != null &&
            c.location?.solar_system_id != null &&
            systemIds.has(String(c.location.solar_system_id)),
        )
        .map(keyOf)
        .sort()
        .join(','),
    [characters, systemIds],
  );
  const outRef = useRef(outCommand);
  outRef.current = outCommand;
  useEffect(() => {
    if (!askKey) return;
    const keys = askKey.split(',');
    const ids = keys.map(k => k.split(':')[0]);
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      // asked again by itself: an ask sent while the page loads gets no answer
      timer = setTimeout(ask, 15000);
      outRef
        .current({ type: OutCommand.getAllianceFleetFits, data: { character_eve_ids: ids } })
        .then(r => {
          if (!alive) return;
          const rows = (r as { fits?: FleetFit[] } | null)?.fits ?? [];
          const next = { ...read };
          keys.forEach(k => delete next[k]);
          rows.forEach(f => {
            const k = keys.find(x => x.split(':')[0] === f.eve_id);
            if (k && Array.isArray(f.mods) && f.mods.some(m => CYNO_TYPES.includes(m))) next[k] = true;
          });
          read = next;
          tell();
          clearTimeout(timer);
          timer = setTimeout(ask, rows.some(f => f.state === 'pending') ? 5000 : 300000);
        })
        .catch(() => undefined);
    };
    ask();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [askKey]);
};

/** the characters that show a "c", by character id. What EVE says comes before a hand-set mark. */
export const useCyno = (characters: CharacterTypeRaw[] | undefined) => {
  const handList = useSyncExternalStore(sub, () => marks);
  const readNow = useSyncExternalStore(sub, () => read);
  return useMemo(() => {
    const out = new Map<string, CynoOf>();
    const hand = new Map(handList.map(m => [`${m.id}:${m.ship}`, m]));
    for (const c of characters ?? []) {
      if (!c.online) continue;
      const k = keyOf(c);
      if (readNow[k]) out.set(c.eve_id, { how: 'eve', by: '' });
      else if (hand.has(k)) out.set(c.eve_id, { how: 'hand', by: commsOf(hand.get(k)!.by_id) || hand.get(k)!.by });
    }
    return out;
  }, [characters, handList, readNow]);
};

/** the names of the online characters with a "c", by the system they are in */
export const useCynoBySystem = (characters: CharacterTypeRaw[] | undefined) => {
  const cyno = useCyno(characters);
  return useMemo(() => {
    const out = new Map<string, string[]>();
    for (const c of characters ?? []) {
      const sys = c.location?.solar_system_id;
      if (sys == null || !cyno.has(c.eve_id)) continue;
      const k = String(sys);
      out.set(k, [...(out.get(k) ?? []), c.name]);
    }
    return out;
  }, [characters, cyno]);
};
