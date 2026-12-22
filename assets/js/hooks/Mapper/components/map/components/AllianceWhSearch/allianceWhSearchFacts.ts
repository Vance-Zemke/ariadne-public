// Alliance Map theme: WH prediction. What the wormhole map knows, in the shape the maths wants: which systems
// are joined by wormhole connections, each system's class, statics, effect, and (when a signature or a person
// says so) whose static a wormhole is.
import { useMemo } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic.ts';
import { ConnectionType } from '@/hooks/Mapper/types/connection';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { SOLAR_SYSTEM_CLASS_IDS } from '@/hooks/Mapper/components/map/constants.ts';
import { parseEnds, serializeEnds } from '../AllianceEnds/allianceEnds';
import { getWhSide, getWhType, useWhSides } from '../AllianceWhArrows/allianceWhArrows';
import { homeNameOf, isAllianceHome } from '../../allianceHome';
import { parseSharedSeeks, SharedSeek } from './allianceWhSearch';
import { MapFacts } from './allianceWhSearchMaths';

// a person's answer to "whose static is this wormhole": the id of that system, kept in the connection's
// custom_info beside the bubbles and flags, so everyone on the map has it
const OWNER_KEY = 'alStaticOf';
type Conn = { source: string; target: string; custom_info?: string | null };

export const staticOwnerOf = (c?: Conn | null): string => {
  if (!c?.custom_info || !c.custom_info.includes(OWNER_KEY)) return '';
  const v = parseEnds(c.custom_info).rest[OWNER_KEY];
  return typeof v === 'string' ? v : '';
};

// ownerId '' = back to "not known"
export function saveStaticOwner(outCommand: OutCommandHandler, c: Conn, ownerId: string) {
  const parsed = parseEnds(c.custom_info);
  const rest = { ...parsed.rest };
  if (ownerId) rest[OWNER_KEY] = ownerId;
  else delete rest[OWNER_KEY];
  outCommand({
    type: OutCommand.updateConnectionCustomInfo,
    data: { source: c.source, target: c.target, value: serializeEnds({ rest, ends: parsed.ends }) },
  });
}

export type WhHome = { id: string; labels: string | null | undefined; name: string; shared: SharedSeek[] };

export function useWhHomes(): WhHome[] {
  const {
    data: { systems },
  } = useMapRootState();
  return useMemo(
    () =>
      (systems ?? [])
        .filter(s => isAllianceHome(s.labels, s.status))
        .map(s => {
          const word = homeNameOf(s.labels);
          return {
            id: String(s.id),
            labels: s.labels,
            name: word ? `Home ${word}` : 'Home',
            shared: parseSharedSeeks(s.labels),
          };
        }),
    [systems],
  );
}

export function useWhFacts(): MapFacts {
  const {
    data: { systems, connections, wormholesData },
  } = useMapRootState();
  const sides = useWhSides(); // the signatures' wormhole types: a change makes new facts
  return useMemo((): MapFacts => {
    const onMap = new Set((systems ?? []).map(s => String(s.id)));
    const next = new Map<string, string[]>();
    const owner = new Map<string, string>();
    (connections ?? [])
      .filter(c => c.type === ConnectionType.wormhole && onMap.has(c.source) && onMap.has(c.target))
      .forEach(c => {
        next.set(c.source, [...(next.get(c.source) ?? []), c.target]);
        next.set(c.target, [...(next.get(c.target) ?? []), c.source]);
        const o = staticOwnerOf(c);
        if (o) owner.set(`${c.source}|${c.target}`, o);
      });
    const codesOf = (id: string) => getSystemStaticInfo(id)?.statics ?? [];
    return {
      next: id => next.get(id) ?? [],
      sys: id => {
        const st = getSystemStaticInfo(id);
        const cls = st ? SOLAR_SYSTEM_CLASS_IDS[st.system_class] : undefined;
        if (!st || !cls) return null;
        return {
          cls,
          statics: (st.statics ?? []).map(code => wormholesData[code]?.dest?.[0]).filter((d): d is string => !!d),
          effect: st.effect_name ?? '',
          shat: !!st.is_shattered,
          name: st.solar_system_name,
        };
      },
      link: (parentId, kidId) => {
        const o = owner.get(`${parentId}|${kidId}`) ?? owner.get(`${kidId}|${parentId}`);
        if (o === parentId) return 'parent!';
        if (o === kidId) return 'kid!';
        // the signatures: the end that shows a wormhole type (not K162) is the side the wormhole belongs to
        const a = getWhSide(parentId, kidId);
        const b = getWhSide(kidId, parentId);
        const typed = a === 't' || b === 'k' ? parentId : a === 'k' || b === 't' ? kidId : '';
        if (!typed || !sides) return '';
        const type = getWhType(parentId, kidId);
        if (type && !codesOf(typed).includes(type)) return 'other';
        return typed === parentId ? 'parent' : 'kid';
      },
    };
  }, [systems, connections, wormholesData, sides]);
}
