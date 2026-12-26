// Alliance Map theme — bug 71 comms name (6 Nov 2026).
// Each person sets ONE comms name (their Discord name, e.g. "Timmy") on the Characters page; the server sends it
// with every character as `al_comms`. This file keeps an eve_id → comms name lookup made from the map's character
// list, so any part of the map can show "Some Alt (Timmy)".
//   - 'eyes' always show it (instead of the main character's name in brackets).
//   - Friends / rally / character hovers show it too: "Show comms name everywhere" is fixed ON for everyone (27 Nov 2026).
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';

type CommsChar = { eve_id: string | number; name?: string | null; al_comms?: string | null };

let lastChars: unknown = null;
const byEve = new Map<string, string>();
const byName = new Map<string, string>(); // character name → comms name (bubbles keep only the reporter's name)

// rebuilds the lookup when the character list changes (cheap; same list = nothing done)
export function syncComms(chars?: CommsChar[] | null) {
  if (!chars || chars === lastChars) return;
  lastChars = chars;
  byEve.clear();
  byName.clear();
  for (const c of chars)
    if (c?.al_comms) {
      byEve.set(String(c.eve_id), c.al_comms);
      if (c.name) byName.set(c.name, c.al_comms);
    }
}

export const commsOf = (eveId?: string | number | null) => (eveId == null ? '' : (byEve.get(String(eveId)) ?? ''));

// "Some Alt (Timmy)" — or just the name when the owner has no comms name
export const withComms = (name: string, eveId?: string | number | null) => {
  const c = commsOf(eveId);
  return c ? `${name} (${c})` : name;
};

// who set a ping or rally = the person's comms name ONLY (the character is just the one set as main and may
// not even be online). No comms name = the character name.
export const commsElseName = (name: string, eveId?: string | number | null) => commsOf(eveId) || name;

// bug 173 (16 Nov 2026): who reported a bubble = the person's comms name ONLY, found by the character's NAME
// (a bubble saves only the name). Any of their characters may have reported it, and the bubble can stay for hours
// after that character left, so the character name says little. No comms name = the character name.
export const commsOrName = (name: string) => byName.get(name) || name;

// keeps the lookup up to date from the map's characters; returns true while "Show comms name everywhere" is on (fixed on since 27 Nov 2026)
export function useCommsEverywhere(): boolean {
  const {
    data: { characters },
  } = useMapRootState();
  syncComms(characters as CommsChar[] | undefined);
  return useAllianceAppearance().commsEverywhere !== 0;
}
