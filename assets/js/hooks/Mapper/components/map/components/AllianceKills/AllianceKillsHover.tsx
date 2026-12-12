// Alliance Map theme (job O, 19 Oct 2026): the "Kills N" on our wormhole-map card shows Wanderer's own kill list
// on hover (the same list as on Wanderer's ⚡ badge: victim, ship, value, time, click a kill for zKillboard).
// We feed it OUR last-hour list, so the list always matches the number. No Wanderer files changed.
import { WithChildren } from '@/hooks/Mapper/types/common.ts';
import { WdTooltipWrapper } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper';
import { TooltipSize } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper/utils.ts';
import { KillRowDetail } from '@/hooks/Mapper/components/mapInterface/widgets/WSystemKills/components/KillRowDetail.tsx';
import classes from './AllianceKillsList.module.scss';
import { DetailedKill } from '@/hooks/Mapper/types/kills';

const QUIET_TIP = 'Kills here in the last hour';
// the same compact rows as the region map's kills list: lower rows, a little room between two kills
const ROW_H = 30;
const ROW_GAP = 2;
const MAX_H = 480;

type Props = { kills: DetailedKill[] | null; className?: string } & WithChildren;

export const AllianceKillsHover = ({ kills, className, children }: Props) => {
  // no kills (or not known yet): just our small hover text
  if (!kills || kills.length === 0) {
    return (
      <span className={className} data-al-tip={QUIET_TIP}>
        {children}
      </span>
    );
  }
  const height = Math.min(kills.length * (ROW_H + ROW_GAP) - ROW_GAP, MAX_H);
  return (
    <WdTooltipWrapper
      content={
        <div className="overflow-hidden flex w-[380px] flex-col" style={{ height: `${height}px` }}>
          <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto custom-scrollbar select-none">
            {kills.map((k, i) => (
              <div key={k.killmail_id} className={classes.Row} style={{ height: ROW_H, marginTop: i ? ROW_GAP : 0 }}>
                <KillRowDetail killDetails={k} systemName="" onlyOneSystem className="bg-stone-800/50" />
              </div>
            ))}
          </div>
        </div>
      }
      className={className}
      tooltipClassName="!px-0 !py-0"
      size={TooltipSize.lg}
      interactive
      smallPaddings
    >
      {children}
    </WdTooltipWrapper>
  );
};
