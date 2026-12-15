// Region map: the rollover of a system's friends mark. A list in the look of the wormhole map's character list:
// ship picture, ship type, character name (comms name), the ship's own name (its first 12 letters).
// A character of the person looking is orange, as in that list.
// ONE rollover for the whole page: an element opts in with friendsListAttrs(rows).
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { TooltipPosition, WdTooltip } from '@/hooks/Mapper/components/ui-kit';

export type FriendRow = {
  typeId: number | null;
  ship: string;
  shipName: string;
  name: string;
  comms: string;
  own: boolean;
  /** the character's id and whether its ship has a cyno fitted: read from EVE, set by hand (cynoBy = who), or '' */
  eveId?: string;
  cyno?: 'eve' | 'hand' | '';
  cynoBy?: string;
};

/** Attributes for an element whose rollover is the list of friends. */
export const friendsListAttrs = (rows: FriendRow[]) => ({
  'data-al-friends': JSON.stringify(rows),
  'data-al-tip': undefined, // no words rollover as well
  'data-al-tip-rows': '', // and none from an element further out
});

/** The friends mark at a small size, for a row of a list: the lime circle with how many friends, a C round the
 *  number when one of them has a cyno fitted (one friend alone with a cyno: just the C). Its rollover is the list. */
export const FriendsDot = ({ rows, size = 17, style }: { rows: FriendRow[]; size?: number; style?: CSSProperties }) => {
  const r = size / 2;
  // a cyno ship with other friends: a C round the number; a cyno ship alone: a bold C like a number
  const solo = rows.length === 1 && rows.some(x => x.cyno);
  const hasC = !solo && rows.some(x => x.cyno);
  const p = r * 0.76;
  const dx = p * Math.cos((42 * Math.PI) / 180);
  const dy = p * Math.sin((42 * Math.PI) / 180);
  return (
    <svg
      width={size}
      height={size}
      style={{ verticalAlign: 'middle', margin: '-3px 0 -2px 6px', overflow: 'visible', ...style }}
      {...friendsListAttrs(rows)}
    >
      <circle cx={r} cy={r} r={r} fill="#a3e635" />
      {hasC && (
        <path
          d={`M ${r + dx} ${r - dy} A ${p} ${p} 0 1 0 ${r + dx} ${r + dy}`}
          fill="none"
          stroke="#16202c"
          strokeWidth={r * 0.17}
        />
      )}
      {
        <text
          x={r}
          y={r}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#16202c"
          style={{
            fontWeight: 700,
            fontSize: ((solo ? 19 : hasC ? (rows.length > 9 ? 9 : 13) : rows.length > 9 ? 14 : 18) * r) / 11.5,
          }}
        >
          {solo ? 'C' : rows.length}
        </text>
      }
    </svg>
  );
};

const FriendsList = ({ rows }: { rows: FriendRow[] }) => (
  <div
    className="text-xs text-left"
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(5, auto)',
      columnGap: 8,
      rowGap: 2,
      alignItems: 'center',
      whiteSpace: 'nowrap',
    }}
  >
    {rows.map((r, i) => [
      // cyno fitted: the same look as the mark on the map, a dark C in a lime circle
      <span
        key={`c${i}`}
        style={{
          width: 16,
          height: 16,
          borderRadius: 8,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: r.cyno ? '#a3e635' : 'transparent',
          color: '#16202c',
          fontWeight: 700,
          fontSize: 11,
          lineHeight: 1,
        }}
      >
        {r.cyno ? 'C' : ''}
      </span>,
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
        {r.cyno === 'hand' && <span className="ml-2">C set by {r.cynoBy || 'a friend'}</span>}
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
