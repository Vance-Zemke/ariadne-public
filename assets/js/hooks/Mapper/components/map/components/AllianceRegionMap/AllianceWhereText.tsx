// Alliance Map theme - where a character is, drawn after its name in the route submenus (29 Nov 2026).
// The menus are drawn outside the map's theme box, so the colours are fixed ones chosen by the theme setting.
import { SolarSystemRawType } from '@/hooks/Mapper/types';
import { SECURITY_FOREGROUND_CLASSES } from '@/hooks/Mapper/components/map/constants';
import { secKind, secShown } from './allianceKspaceData';
import { charWhere } from './allianceCharWhere';
import classes from './AllianceRegionMap.module.scss';

// "Simpler k-space colours" ticked: the theme's three colours (high-sec, low-sec, null-sec)
const SIMPLE = {
  dark: { hs: '#3d9bf0', ls: '#f0923a', ns: '#f0473c' },
  light: { hs: '#1f63c9', ls: '#b85e00', ns: '#c4122f' },
};

type Props = {
  systemId: number | string | null | undefined;
  mapSystems: SolarSystemRawType[] | null | undefined;
  dark: boolean;
  simpleSec: boolean;
};

export const AllianceWhereText = ({ systemId, mapSystems, dark, simpleSec }: Props) => {
  const w = charWhere(systemId, mapSystems);
  if (!w) return null;
  const secText = w.sec != null ? secShown(w.sec).toFixed(1) : '';
  const color =
    w.kind === 'home'
      ? dark
        ? '#c9782c'
        : '#b45309'
      : w.kind === 'k' && w.sec != null
        ? simpleSec
          ? SIMPLE[dark ? 'dark' : 'light'][secKind(w.sec)]
          : `var(--${SECURITY_FOREGROUND_CLASSES[secText] ?? 'eve-security-color-00'})`
        : undefined;
  return (
    <span className={dark ? classes.MenuWhereDark : classes.MenuWhereLight}>
      {w.space}
      {w.info && (
        <>
          {' ('}
          <span style={color ? { color } : undefined}>
            {w.info}
            {secText && ` ${secText}`}
          </span>
          {')'}
        </>
      )}
    </span>
  );
};
