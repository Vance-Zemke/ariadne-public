// Alliance Map theme - where a character is, as short words for a menu row (29 Nov 2026):
// "K-space (SYSTEM 0.9)", "WH space (SYSTEM)" or, in a Home, "WH space (Home NAME)".
import { SolarSystemRawType } from '@/hooks/Mapper/types';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { homeNameOf, isAllianceHome } from '@/hooks/Mapper/components/map/allianceHome';
import { kspaceDataNow } from './allianceKspaceData';

export type CharWhere = {
  space: 'K-space' | 'WH space';
  /** what goes inside the brackets ('' = nothing known, no brackets) */
  info: string;
  kind: 'k' | 'wh' | 'home';
  /** k-space only: the true security, when known */
  sec?: number;
};

// wormhole space (also Thera and the shattered systems) has ids 31000000 to 31999999
const isWhSpace = (id: number) => id >= 31000000 && id < 32000000;

export const charWhere = (
  solarSystemId: number | string | null | undefined,
  mapSystems: SolarSystemRawType[] | null | undefined,
): CharWhere | null => {
  if (solarSystemId == null) return null;
  const id = String(solarSystemId);
  const onMap = (mapSystems ?? []).find(s => s.id === id);
  const k = kspaceDataNow()?.systems[id];
  const info = onMap?.system_static_info ?? getSystemStaticInfo(id);
  const plain = k?.[0] ?? info?.solar_system_name ?? '';
  if (!isWhSpace(Number(id))) {
    const sec = k?.[1] ?? (info?.security != null ? parseFloat(String(info.security)) : NaN);
    return { space: 'K-space', info: plain, kind: 'k', sec: Number.isFinite(sec) ? sec : undefined };
  }
  if (onMap && isAllianceHome(onMap.labels, onMap.status))
    return { space: 'WH space', info: `Home ${homeNameOf(onMap.labels) || plain}`.trim(), kind: 'home' };
  return { space: 'WH space', info: plain, kind: 'wh' };
};
