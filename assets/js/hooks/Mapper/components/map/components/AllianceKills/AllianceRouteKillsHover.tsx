// A kills number (route strip, region map) shows the kills of the last hour as a list on rollover
// (ship or pod, victim, value, time; a row opens the kill on zKillboard). The list comes from the same
// server reader as the number, and is only asked for when the rollover opens.
// ONE rollover for the whole page: an element opts in with killsListAttrs(...).
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { TooltipPosition, WdTooltip } from '@/hooks/Mapper/components/ui-kit';
import { sizeClass, TooltipSize } from '@/hooks/Mapper/components/ui-kit/WdTooltipWrapper/utils.ts';
import { KillRowDetail } from '@/hooks/Mapper/components/mapInterface/widgets/WSystemKills/components/KillRowDetail.tsx';
import { DetailedKill } from '@/hooks/Mapper/types/kills';
import classes from './AllianceKillsList.module.scss';

const KEEP_MS = 60 * 1000; // a list already fetched is shown again for a minute without asking
const LIST_MAX = 40; // the server sends at most this many
const ROW_H = 30; // lower than the row's own 40 (AllianceKillsList.module.scss)
const ROW_GAP = 2; // a little room between two kills
const HEAD_H = 22;
const MAX_H = 480;

/** Attributes for an element whose rollover is the kill list. `systems` = [id, name] pairs. */
export const killsListAttrs = (on: boolean, systems: [string, string][], count: number) =>
  on && systems.length > 0
    ? {
        'data-al-kills': systems.map(([id, name]) => `${id}:${name.replace(/[,:]/g, ' ')}`).join(','),
        'data-al-kills-n': count,
        'data-al-tip': undefined, // no words rollover as well
        'data-al-tip-rows': '', // and none from an element further out
      }
    : {};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OutFn = (payload: any) => Promise<any>;
const got = new Map<string, { kills: DetailedKill[]; at: number }>();
const fresh = (key: string): DetailedKill[] | null => {
  const g = got.get(key);
  return g && Date.now() - g.at < KEEP_MS ? g.kills : null;
};

const KillsList = ({ systems, count }: { systems: string; count: number }) => {
  const { outCommand } = useMapRootState();
  const names = useMemo(() => {
    const m = new Map<string, string>();
    systems.split(',').forEach(p => {
      const i = p.indexOf(':');
      if (i > 0) m.set(p.slice(0, i), p.slice(i + 1));
    });
    return m;
  }, [systems]);
  const key = useMemo(() => [...names.keys()].join(','), [names]);
  const [kills, setKills] = useState<DetailedKill[] | null>(() => fresh(key));

  useEffect(() => {
    if (fresh(key)) return;
    let alive = true;
    (outCommand as OutFn)({ type: OutCommand.getAllianceKillsList, data: { system_ids: key.split(',') } })
      .then(resp => {
        const list = (Array.isArray(resp?.kills) ? resp.kills : []) as DetailedKill[];
        got.set(key, { kills: list, at: Date.now() });
        if (alive) setKills(list);
      })
      .catch(() => {
        if (alive) setKills([]);
      });
    return () => {
      alive = false;
    };
  }, [key, outCommand]);

  const one = names.size === 1;
  const rows = Math.min(kills && kills.length > 0 ? kills.length : count, LIST_MAX);
  const cut = !!kills && kills.length >= LIST_MAX && count > kills.length;
  const height = Math.max(ROW_H, Math.min(rows * (ROW_H + ROW_GAP) - ROW_GAP + (cut ? HEAD_H : 0), MAX_H));

  return (
    <div className="overflow-hidden flex w-[380px] flex-col" style={{ height: `${height}px` }}>
      {kills === null ? (
        <div className="px-2 py-2 text-xs text-stone-400">Loading kills</div>
      ) : kills.length === 0 ? (
        <div className="px-2 py-2 text-xs text-stone-400">No kill list available</div>
      ) : (
        <>
          {cut && (
            <div className="px-2 text-xs text-stone-400 shrink-0" style={{ height: HEAD_H, lineHeight: `${HEAD_H}px` }}>
              Newest {kills.length} of {count} kills
            </div>
          )}
          <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto custom-scrollbar select-none">
            {kills.map((k, i) => (
              <div key={k.killmail_id} className={classes.Row} style={{ height: ROW_H, marginTop: i ? ROW_GAP : 0 }}>
                <KillRowDetail
                  killDetails={k}
                  systemName={names.get(String(k.solar_system_id)) ?? ''}
                  onlyOneSystem={one}
                  className="bg-stone-800/50"
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

/** Mounted once: the rollover for every element that carries killsListAttrs. */
export const AllianceKillsListTip = () => {
  const [target, setTarget] = useState<{ systems: string; count: number } | null>(null);

  useEffect(() => {
    const onOver = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest('[data-al-kills]') : null;
      if (!el) return; // the last list stays while the mouse is on it
      const systems = el.getAttribute('data-al-kills') ?? '';
      const count = Number(el.getAttribute('data-al-kills-n')) || 0;
      setTarget(t => (t && t.systems === systems && t.count === count ? t : { systems, count }));
    };
    document.addEventListener('mouseover', onOver, true);
    return () => document.removeEventListener('mouseover', onOver, true);
  }, []);

  return (
    <WdTooltip
      targetSelector="[data-al-kills]"
      // beside the number (left of it, or right when there is no room), never over it: the number stays clickable
      position={TooltipPosition.left}
      offset={6}
      interactive
      smallPaddings
      className={clsx(sizeClass(TooltipSize.lg), '!px-0 !py-0')}
      content={target ? <KillsList key={target.systems} systems={target.systems} count={target.count} /> : null}
    />
  );
};
