// Alliance Map theme — "Max time left" row in the Connection Info panel (17 Oct 2026)
import { InfoDrawer } from '@/hooks/Mapper/components/ui-kit';
import { SolarSystemConnection } from '@/hooks/Mapper/types';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { useLifetimeLeft } from './allianceLifetime';
import clsx from 'clsx';
import classes from './AllianceLifetime.module.scss';

export const AllianceLifetimeRow = ({ connection }: { connection: SolarSystemConnection }) => {
  const appearance = useAllianceAppearance();
  const left = useLifetimeLeft(appearance.showLifeTimer !== 0 ? connection : null);
  if (!left) return null;

  return (
    <InfoDrawer title={left.imm ? 'IMM for' : 'Max time left'}>
      <span
        data-al-tip={left.tip}
        className={left.past ? clsx(classes.PastText, { [classes.PastFlash]: appearance.flash1h !== 0 }) : undefined}
      >
        {left.imm ? left.text.replace('+', '') : left.text}
        {left.past && ', probably gone'}
      </span>
    </InfoDrawer>
  );
};
