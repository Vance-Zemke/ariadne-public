// Alliance Map theme - the small square in the region map's "Extra info:" box (12 Dec 2026). It is drawn like the
// band round a system: one colour for one info, two halves for two, a Y for three, an X for four, with the letter
// of each info in its part. Dragging a part onto another one, or clicking one and then another, swaps the two.
import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { STAT_LABEL, StatKey } from './allianceRegionStats';

const BW = 44;
const BH = 34;
export const PLACE_LETTER: Partial<Record<StatKey, string>> = {
  jumps: 'J',
  kills: 'K',
  rats: 'R',
  target: 'T',
  skyhooks: 'S',
  assets: 'A',
};
// which part of the band each choice gets, in the order of the choices
export const PLACE_WORDS: Record<number, string[]> = {
  2: ['left half', 'right half'],
  3: ['left third', 'top third', 'right third'],
  4: ['left quarter', 'top quarter', 'right quarter', 'bottom quarter'],
};
// the outline of each part and the spot of its letter, for one to four choices
const PARTS: Record<number, { p: string; x: number; y: number }[]> = {
  1: [{ p: '0,0 44,0 44,34 0,34', x: 22, y: 17 }],
  2: [
    { p: '0,0 22,0 22,34 0,34', x: 11, y: 17 },
    { p: '22,0 44,0 44,34 22,34', x: 33, y: 17 },
  ],
  3: [
    { p: '0,0 22,17 22,34 0,34', x: 10, y: 23 },
    { p: '0,0 44,0 22,17', x: 22, y: 7.5 },
    { p: '44,0 44,34 22,34 22,17', x: 34, y: 23 },
  ],
  4: [
    { p: '0,0 22,17 0,34', x: 8, y: 17 },
    { p: '0,0 44,0 22,17', x: 22, y: 7 },
    { p: '44,0 44,34 22,17', x: 36, y: 17 },
    { p: '0,34 22,17 44,34', x: 22, y: 27.5 },
  ],
};

export const AllianceBandPlaces = ({
  keys,
  colours,
  dark,
  onSwap,
}: {
  keys: StatKey[]; // the choices that draw a band, in the order of their places
  colours: string[];
  dark: boolean;
  onSwap: (a: number, b: number) => void;
}) => {
  const [picked, setPicked] = useState<number | null>(null); // clicked, waiting for the second click
  const [held, setHeld] = useState<number | null>(null); // being dragged
  const from = useRef<number | null>(null);
  const parts = PARTS[keys.length] ?? [];
  const partAt = (e: ReactPointerEvent) => {
    const v = document.elementFromPoint(e.clientX, e.clientY)?.getAttribute('data-al-place');
    return v == null ? null : Number(v);
  };
  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    const i = partAt(e);
    if (i == null || keys.length < 2) return;
    from.current = i;
    setHeld(i);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const up = (e: ReactPointerEvent<SVGSVGElement>) => {
    const a = from.current;
    from.current = null;
    setHeld(null);
    if (a == null) return;
    const b = partAt(e);
    if (b == null || b >= keys.length) return;
    if (b !== a) {
      onSwap(a, b);
      setPicked(null);
    } else if (picked == null || picked >= keys.length) setPicked(a);
    else if (picked === a) setPicked(null);
    else {
      onSwap(picked, a);
      setPicked(null);
    }
  };
  const mark = held ?? (picked != null && picked < keys.length ? picked : null);
  return (
    <svg
      width={BW}
      height={BH}
      viewBox={`0 0 ${BW} ${BH}`}
      style={{
        flex: 'none',
        overflow: 'visible',
        pointerEvents: 'auto',
        userSelect: 'none',
        touchAction: 'none',
        cursor: keys.length > 1 ? 'grab' : 'default',
      }}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => {
        from.current = null;
        setHeld(null);
      }}
      data-al-tip={parts.length ? undefined : 'Where each info sits on the band round a system'}
    >
      {parts.map((pt, i) => (
        <polygon
          key={keys[i]}
          data-al-place={i}
          points={pt.p}
          style={{ fill: colours[i] ?? '#f59e0b', stroke: dark ? '#0d1117' : '#ffffff', strokeWidth: 1 }}
          data-al-tip={
            `${STAT_LABEL[keys[i]]}: ` +
            (keys.length > 1
              ? `the ${PLACE_WORDS[keys.length][i]} of the band\n<g>Drag onto another part to swap the two</g>`
              : 'the whole band')
          }
        />
      ))}
      {parts.map((pt, i) => (
        <text
          key={keys[i]}
          x={pt.x}
          y={pt.y}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ fontSize: keys.length > 2 ? 10 : 11, fontWeight: 700, fill: '#0b0b0b', pointerEvents: 'none' }}
        >
          {PLACE_LETTER[keys[i]] ?? ''}
        </text>
      ))}
      <rect
        x={0}
        y={0}
        width={BW}
        height={BH}
        style={{ fill: 'none', stroke: dark ? '#8b949e' : '#57606a', strokeWidth: 1, pointerEvents: 'none' }}
      />
      {mark != null && parts[mark] && (
        <polygon
          points={parts[mark].p}
          style={{ fill: 'none', stroke: dark ? '#d0d4d8' : '#1f2328', strokeWidth: 2, pointerEvents: 'none' }}
        />
      )}
    </svg>
  );
};
