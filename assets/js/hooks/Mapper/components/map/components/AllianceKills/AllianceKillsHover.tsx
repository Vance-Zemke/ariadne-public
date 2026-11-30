// Alliance Map theme (job O, 19 Oct 2026): the "Kills N" on our wormhole-map card shows Wanderer's own kill list
// on hover (the same list as on Wanderer's ⚡ badge: victim, ship, value, time, click a kill for zKillboard).
// We feed it OUR last-hour list, so the list always matches the number. No Wanderer files changed.
import { WithChildren } from '@/hooks/Mapper/types/common.ts';
import { WdTooltipWrapper } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper';
import { TooltipSize } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper/utils.ts';
import {
  KILLS_ROW_HEIGHT,
  SystemKillsList,
} from '@/hooks/Mapper/components/mapInterface/widgets/WSystemKills/SystemKillsList';
import { DetailedKill } from '@/hooks/Mapper/types/kills';

const QUIET_TIP = 'Kills here in the last hour';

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
  // same sizes as Wanderer's KillsCounter
  const height = Math.max(40, Math.min(kills.length * KILLS_ROW_HEIGHT + 10, 500));
  return (
    <WdTooltipWrapper
      content={
        <div className="overflow-hidden flex w-[450px] flex-col" style={{ height: `${height}px` }}>
          <div className="flex-1 h-full">
            <SystemKillsList kills={kills} onlyOneSystem timeRange={1} />
          </div>
        </div>
      }
      className={className}
      tooltipClassName="!px-0"
      size={TooltipSize.lg}
      interactive
      smallPaddings
    >
      {children}
    </WdTooltipWrapper>
  );
};
