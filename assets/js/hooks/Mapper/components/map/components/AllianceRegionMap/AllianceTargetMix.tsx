// Alliance Map theme - the target score's mixer on the region map (12 Dec 2026, a trial): a triangle with Rats at
// the top, Jumps bottom left and Kills bottom right, and a marker to drag. The nearer the marker is to a corner,
// the more that number counts in the target score. The middle = the starting numbers. Kept in this browser.
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { getTargetMix, setTargetMix, subscribeTargetMix, TargetMix } from './allianceRegionStats';

export const useTargetMix = () => useSyncExternalStore(subscribeTargetMix, getTargetMix);

const POS_KEY = 'alRegionMapTargetMixPos'; // where the box was dragged to
const readPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(window.localStorage.getItem(POS_KEY) ?? 'null');
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? v : null;
  } catch {
    return null;
  }
};
// the triangle's corners inside the drawing
const TOP = { x: 60, y: 16 };
const LEFT = { x: 12, y: 96 };
const RIGHT = { x: 108, y: 96 };
const spot = (m: TargetMix) => ({
  x: m.rats * TOP.x + m.jumps * LEFT.x + m.kills * RIGHT.x,
  y: m.rats * TOP.y + m.jumps * LEFT.y + m.kills * RIGHT.y,
});
// a point of the drawing -> the three shares (never below 0, together 1), so the marker stays inside
const mixAt = (x: number, y: number): TargetMix => {
  const det = (LEFT.y - RIGHT.y) * (TOP.x - RIGHT.x) + (RIGHT.x - LEFT.x) * (TOP.y - RIGHT.y);
  let r = ((LEFT.y - RIGHT.y) * (x - RIGHT.x) + (RIGHT.x - LEFT.x) * (y - RIGHT.y)) / det;
  let j = ((RIGHT.y - TOP.y) * (x - RIGHT.x) + (TOP.x - RIGHT.x) * (y - RIGHT.y)) / det;
  let k = 1 - r - j;
  r = Math.max(0, r);
  j = Math.max(0, j);
  k = Math.max(0, k);
  const t = r + j + k || 1;
  return { rats: r / t, jumps: j / t, kills: k / t };
};

export const AllianceTargetMix = ({ dark }: { dark: boolean }) => {
  const mix = useTargetMix();
  const ref = useRef<SVGSVGElement>(null);
  // The box floats over the region map and can be dragged anywhere by its edge or its numbers (not by the
  // triangle, which moves the marker); the place is kept in this browser. Until it has been dragged it sits to
  // the right of the box it belongs to, level with that box's top (found from the small anchor left in its place).
  const anchorRef = useRef<HTMLSpanElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(readPos);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    if (saved) return;
    const measure = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      const p = { x: Math.round(r.left), y: Math.round(r.top) };
      setStart(v => (v && v.x === p.x && v.y === p.y ? v : p));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });
  const at = saved ?? start;
  const pos = at
    ? {
        x: Math.max(0, Math.min(at.x, window.innerWidth - 120)),
        y: Math.max(0, Math.min(at.y, window.innerHeight - 60)),
      }
    : null;
  const dragBox = (e: ReactPointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (e.button !== 0 || !box) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    let last: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      last = { x: Math.round(ev.clientX - dx), y: Math.round(ev.clientY - dy) };
      setSaved(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        if (last) window.localStorage.setItem(POS_KEY, JSON.stringify(last));
      } catch {
        // the place is kept for this visit only
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // the three shares as whole percentages that add up to 100
  const ratsPct = Math.round(mix.rats * 100);
  const jumpsPct = Math.round(mix.jumps * 100);
  const killsPct = 100 - ratsPct - jumpsPct;
  const p = spot(mix);
  const line = dark ? '#9aa4af' : '#57606a';
  const text = dark ? '#e6edf3' : '#1f2328';
  const moveTo = (clientX: number, clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || !box.width) return;
    setTargetMix(mixAt(((clientX - box.left) / box.width) * 120, ((clientY - box.top) / box.height) * 112));
  };
  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    moveTo(e.clientX, e.clientY);
    const move = (ev: PointerEvent) => moveTo(ev.clientX, ev.clientY);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <>
      <span ref={anchorRef} style={{ position: 'absolute', left: 'calc(100% + 8px)', top: -2, width: 0, height: 0 }} />
      {pos &&
        createPortal(
          <div
            ref={boxRef}
            onPointerDown={dragBox}
            style={{
              position: 'fixed',
              zIndex: 999,
              left: pos.x,
              top: pos.y,
              cursor: 'move',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              pointerEvents: 'auto',
              padding: '2px 6px 4px',
              borderRadius: 8,
              border: `2px solid ${dark ? '#8b949e' : '#6e7781'}`,
              background: dark ? 'rgba(22, 27, 34, 0.92)' : 'rgba(255, 255, 255, 0.92)',
              lineHeight: 0,
            }}
            data-al-tip={'What counts most in the target score\n<g>Middle: all three count the same</g>'}
            onContextMenu={e => e.stopPropagation()}
          >
            <svg
              ref={ref}
              width={180}
              height={168}
              viewBox="0 0 120 112"
              style={{ cursor: 'pointer', touchAction: 'none' }}
              onPointerDown={down}
            >
              <polygon
                points={`${TOP.x},${TOP.y} ${LEFT.x},${LEFT.y} ${RIGHT.x},${RIGHT.y}`}
                fill={dark ? 'rgba(59, 130, 246, 0.16)' : 'rgba(59, 130, 246, 0.12)'}
                stroke={line}
                strokeWidth={1.5}
                strokeLinejoin="round"
              />
              {/* the middle, where all three count the same */}
              <circle cx={60} cy={(TOP.y + LEFT.y + RIGHT.y) / 3} r={2} fill={line} />
              <text x={60} y={11} textAnchor="middle" fontSize={11} fontWeight={700} fill={text}>
                Rats
              </text>
              <text x={4} y={109} textAnchor="start" fontSize={11} fontWeight={700} fill={text}>
                Jumps
              </text>
              <text x={116} y={109} textAnchor="end" fontSize={11} fontWeight={700} fill={text}>
                Kills
              </text>
              <circle cx={p.x} cy={p.y} r={6} fill="#3b82f6" stroke={dark ? '#e6edf3' : '#ffffff'} strokeWidth={2} />
            </svg>
            {/* where the marker is, as three numbers to note down or pass on */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto auto',
                columnGap: 8,
                rowGap: 2,
                paddingRight: 4,
                fontSize: 13,
                lineHeight: '17px',
                fontWeight: 700,
                color: text,
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              }}
            >
              <span>Rats</span>
              <span style={{ textAlign: 'right' }}>{ratsPct}%</span>
              <span>Jumps</span>
              <span style={{ textAlign: 'right' }}>{jumpsPct}%</span>
              <span>Kills</span>
              <span style={{ textAlign: 'right' }}>{killsPct}%</span>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
