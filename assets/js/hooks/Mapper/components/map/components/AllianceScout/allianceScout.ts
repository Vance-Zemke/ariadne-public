// Alliance Map theme — Thera filled in from EVE Scout (server: lib/wanderer_app/server/alliance_thera_fill.ex).
// The server marks each connection it adds with "al_scout" in the connection's custom_info:
//   { "al_scout": { "k": "<EVE Scout hole id>", "closed": true? } }
// closed = EVE Scout no longer lists that hole (the line goes grey, "?closed? (eve scout)").
// A system gets the EVE Scout look while every one of its connections carries the mark and nobody has
// added signatures, a name or a tag to it.
import { useMemo } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { SolarSystemConnection } from '@/hooks/Mapper/types/connection';

export const THERA_ID = '31000005';
// the description of a signature the server added from EVE Scout (alliance_thera_fill.ex)
const SCOUT_SIG_TEXT = 'from eve scout';
export const SCOUT_TIP = 'From EVE Scout, might not be 100% accurate';
export const SCOUT_CLOSED_TIP = 'Probably closed. EVE Scout no longer lists this hole.';

export type ScoutMark = { k: string; closed: boolean };

export function scoutOf(customInfo?: string | null): ScoutMark | null {
  if (!customInfo) return null;
  try {
    const obj = JSON.parse(customInfo);
    const m = obj && typeof obj === 'object' ? obj.al_scout : null;
    if (!m || typeof m !== 'object' || !m.k) return null;
    return { k: String(m.k), closed: m.closed === true };
  } catch {
    return null;
  }
}

/** true while this system shows the EVE Scout look (dashed outline + "EVE Scout" mark) */
export function useScoutSystem(solarSystemId: string, untouched: boolean): boolean {
  const {
    data: { connections, systemSignatures },
  } = useMapRootState();
  // signatures the server added itself from EVE Scout ("from eve scout") do not count as a person adding to it
  const sigCount = (systemSignatures?.[solarSystemId] ?? []).filter(
    sig => sig.description !== SCOUT_SIG_TEXT && !(sig.custom_info ?? '').includes('"al_scout"'),
  ).length;
  return useMemo(() => {
    if (!untouched || solarSystemId === THERA_ID || sigCount > 0) return false;
    const mine = (connections as SolarSystemConnection[]).filter(
      c => c.source === solarSystemId || c.target === solarSystemId,
    );
    return mine.length > 0 && mine.every(c => !!scoutOf(c.custom_info));
  }, [connections, solarSystemId, sigCount, untouched]);
}
