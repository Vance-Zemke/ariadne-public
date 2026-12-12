// Region map: the rollover of a system's friends mark. A list in the look of the wormhole map's character list:
// ship picture, ship type, character name (comms name), the ship's own name (its first 12 letters).
// A character of the person looking is orange, as in that list.
// ONE rollover for the whole page: an element opts in with friendsListAttrs(rows).
import { useEffect, useState } from 'react';
import { TooltipPosition, WdTooltip } from '@/hooks/Mapper/components/ui-kit';

export type FriendRow = {
  typeId: number | null;
  ship: string;
  shipName: string;
  name: string;
  comms: string;
  own: boolean;
};

/** Attributes for an element whose rollover is the list of friends. */
export const friendsListAttrs = (rows: FriendRow[]) => ({
  'data-al-friends': JSON.stringify(rows),
  'data-al-tip': undefined, // no words rollover as well
  'data-al-tip-rows': '', // and none from an element further out
});

const FriendsList = ({ rows }: { rows: FriendRow[] }) => (
  <div
    className="text-xs text-left"
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(4, auto)',
      columnGap: 8,
      rowGap: 2,
      alignItems: 'center',
      whiteSpace: 'nowrap',
    }}
  >
    {rows.map((r, i) => [
      r.typeId ? (
        <img
          key={`i${i}`}
          src={`https://images.evetech.net/types/${r.typeId}/icon?size=32`}
          width={18}
          height={18}
          alt=""
        />
      ) : (
        <span key={`i${i}`} style={{ width: 18, height: 18 }} />
      ),
      <span key={`t${i}`} className="text-gray-200">
        {r.ship}
      </span>,
      <span key={`n${i}`}>
        <span className={r.own ? 'text-orange-400' : 'text-gray-200'}>{r.name}</span>
        {r.comms && <span className="text-gray-400 ml-1">({r.comms})</span>}
      </span>,
      <span key={`s${i}`} className="text-gray-400">
        {r.shipName}
      </span>,
    ])}
  </div>
);

/** Mounted once: the rollover for every element that carries friendsListAttrs. */
export const AllianceFriendsListTip = () => {
  const [rows, setRows] = useState<{ key: string; rows: FriendRow[] } | null>(null);

  useEffect(() => {
    const onOver = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target.closest('[data-al-friends]') : null;
      if (!el) return;
      const key = el.getAttribute('data-al-friends') ?? '[]';
      setRows(t => {
        if (t && t.key === key) return t;
        try {
          return { key, rows: JSON.parse(key) as FriendRow[] };
        } catch {
          return t;
        }
      });
    };
    document.addEventListener('mouseover', onOver, true);
    return () => document.removeEventListener('mouseover', onOver, true);
  }, []);

  return (
    <WdTooltip
      targetSelector="[data-al-friends]"
      position={TooltipPosition.right}
      offset={6}
      smallPaddings
      content={rows ? <FriendsList rows={rows.rows} /> : null}
    />
  );
};
