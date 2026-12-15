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
// 14 Dec 2026, his wishes: a lock (no marker moves, no typing) and a size, both kept in this browser
const LOCK_KEY = 'alRegionMapTargetMixLock';
// his words (14 Dec 2026), spelling tidied
const INFO_TEXT =
  'Set how sensitive each parameter is for calculating the Target Likelihood Score:\n\u2022 <w>Rats</w> increase the score\n\u2022 <w>Kills</w> reduce the score greatly (recent kills very much, kills an hour ago hardly at all)\n\u2022 <w>Jumps</w> also reduce the score, but not in a straight line: a few jumps not so much, more jumps reduce it by larger amounts';
const SCALE_KEY = 'alRegionMapTargetMixScale';
const SCALE_MIN = 0.5;
const SCALE_MAX = 1.5;
const readLock = () => {
  try {
    return window.localStorage.getItem(LOCK_KEY) === '1';
  } catch {
    return false;
  }
};
const readScale = () => {
  try {
    const v = Number(window.localStorage.getItem(SCALE_KEY));
    return v >= SCALE_MIN && v <= SCALE_MAX ? v : 1;
  } catch {
    return 1;
  }
};
const keep = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // kept for this visit only
  }
};
type MixKey = 'rats' | 'jumps' | 'kills';
const MIX_KEYS: MixKey[] = ['rats', 'jumps', 'kills'];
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
  const [locked, setLocked] = useState(readLock);
  const [scale, setScale] = useState(readScale);
  const [info, setInfo] = useState(false);
  // drag the bottom right corner: the whole box grows or shrinks (half to one and a half of its first size)
  const dragSize = (e: ReactPointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (e.button !== 0 || !box) return;
    e.preventDefault();
    e.stopPropagation();
    const natural = box.width / scale;
    let last = scale;
    const move = (ev: PointerEvent) => {
      last = Math.max(SCALE_MIN, Math.min(SCALE_MAX, (ev.clientX - box.left) / natural));
      setScale(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      keep(SCALE_KEY, String(Math.round(last * 100) / 100));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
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
  const p = spot(mix);
  const line = dark ? '#9aa4af' : '#57606a';
  const text = dark ? '#e6edf3' : '#1f2328';
  const corner = dark ? '#ffffff' : '#000000'; // the three corner words, brighter (14 Dec 2026)
  // the three shares as whole percentages that add up to 100
  const ratsPct = Math.round(mix.rats * 100);
  const jumpsPct = Math.round(mix.jumps * 100);
  const killsPct = 100 - ratsPct - jumpsPct;
  // typing a percentage into a box: that box keeps its number, the box typed into before it keeps its number
  // too, and the third takes what is left to 100 (so three numbers passed on can be typed in any order)
  const typed = useRef<{ cur: MixKey | null; prev: MixKey | null }>({ cur: null, prev: null });
  const [draft, setDraft] = useState<{ key: MixKey; text: string } | null>(null);
  const typePct = (key: MixKey, textIn: string) => {
    const clean = textIn.replace(/[^0-9]/g, '').slice(0, 3);
    setDraft({ key, text: clean });
    if (typed.current.cur !== key) typed.current = { cur: key, prev: typed.current.cur };
    if (clean === '') return;
    const pct = { rats: ratsPct, jumps: jumpsPct, kills: killsPct };
    const val = Math.min(100, Number(clean));
    const others = MIX_KEYS.filter(k => k !== key);
    const keep = typed.current.prev && typed.current.prev !== key ? typed.current.prev : others[0];
    const rest = others.find(k => k !== keep) ?? others[1];
    pct[key] = val;
    pct[keep] = Math.min(pct[keep], 100 - val);
    pct[rest] = 100 - val - pct[keep];
    setTargetMix({ rats: pct.rats / 100, jumps: pct.jumps / 100, kills: pct.kills / 100 });
  };
  const pctBox = (key: MixKey, label: string, value: number) => (
    <>
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        aria-label={`${label} percent`}
        value={draft?.key === key ? draft.text : String(value)}
        readOnly={locked}
        onChange={e => typePct(key, e.target.value)}
        onFocus={e => e.target.select()}
        onBlur={() => setDraft(null)}
        onPointerDown={e => e.stopPropagation()}
        onKeyDown={e => e.stopPropagation()}
        style={{
          width: 36,
          height: 19,
          padding: '0 3px',
          textAlign: 'right',
          font: 'inherit',
          lineHeight: '17px',
          color: text,
          background: dark ? '#0d1117' : '#ffffff',
          border: `1px solid ${dark ? '#8b949e' : '#6e7781'}`,
          borderRadius: 3,
          cursor: locked ? 'default' : 'text',
          opacity: locked ? 0.7 : 1,
        }}
      />
      <span>%</span>
    </>
  );
  const moveTo = (clientX: number, clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || !box.width) return;
    setTargetMix(mixAt(((clientX - box.left) / box.width) * 120, ((clientY - box.top) / box.height) * 112));
  };
  const down = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    if (locked) {
      // locked: no marker move, and no text selection either (14 Dec 2026, his bug)
      e.preventDefault();
      e.stopPropagation();
      return;
    }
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
              transform: scale === 1 ? undefined : `scale(${scale})`,
              transformOrigin: 'top left',
              userSelect: 'none',
              cursor: 'move',
              display: 'flex',
              flexDirection: 'column',
              pointerEvents: 'auto',
              padding: '0 6px 4px',
              borderRadius: 8,
              border: `2px solid ${dark ? '#8b949e' : '#6e7781'}`,
              background: dark ? 'rgba(22, 27, 34, 0.92)' : 'rgba(255, 255, 255, 0.92)',
              lineHeight: 0,
            }}
            data-al-tip={'What counts most in the target score\n<g>Middle: all three count the same</g>'}
            onContextMenu={e => e.stopPropagation()}
          >
            {/* 14 Dec 2026, his wish: an obvious place to drag the box by */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                margin: '0 -6px 2px',
                padding: '3px 8px',
                borderRadius: '6px 6px 0 0',
                background: dark ? 'rgba(139, 148, 158, 0.28)' : 'rgba(110, 119, 129, 0.2)',
                color: text,
                fontSize: 12,
                lineHeight: '14px',
                fontWeight: 700,
                letterSpacing: 1,
                userSelect: 'none',
              }}
            >
              <span style={{ color: line, letterSpacing: 0 }}>{'\u2807\u2807\u2807'}</span>
              <span style={{ letterSpacing: 0 }}>Target Likelihood Score</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <svg
                ref={ref}
                width={180}
                height={168}
                viewBox="0 0 120 112"
                style={{ cursor: locked ? 'default' : 'pointer', touchAction: 'none' }}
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
              {/* where the marker is, as three numbers to note down or pass on; typing one moves the marker */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'auto auto auto',
                  alignItems: 'center',
                  columnGap: 4,
                  rowGap: 3,
                  paddingRight: 4,
                  // 25 px above the middle of the box
                  marginBottom: 22,
                  fontSize: 13,
                  lineHeight: '17px',
                  fontWeight: 700,
                  color: text,
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {pctBox('rats', 'Rats', ratsPct)}
                {pctBox('jumps', 'Jumps', jumpsPct)}
                {pctBox('kills', 'Kills', killsPct)}
                <label
                  onPointerDown={e => e.stopPropagation()}
                  style={{
                    gridColumn: '1 / 4',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 5,
                    marginTop: 2,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={locked}
                    onChange={e => {
                      setLocked(e.target.checked);
                      keep(LOCK_KEY, e.target.checked ? '1' : '0');
                    }}
                    style={{ accentColor: '#3b82f6', cursor: 'pointer' }}
                  />
                  Lock
                </label>
                {/* 14 Dec 2026, his wish: an "i" under the lock, the same words on rollover and on click */}
                <span
                  onPointerDown={e => e.stopPropagation()}
                  onClick={() => setInfo(v => !v)}
                  data-al-tip={info ? undefined : INFO_TEXT}
                  style={{
                    gridColumn: '1 / 4',
                    justifySelf: 'start',
                    marginTop: 3,
                    width: 17,
                    height: 17,
                    borderRadius: '50%',
                    border: `1.5px solid ${line}`,
                    color: text,
                    fontSize: 12,
                    fontWeight: 800,
                    fontStyle: 'italic',
                    fontFamily: 'Georgia, serif',
                    lineHeight: '14px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    background: info ? (dark ? 'rgba(59, 130, 246, 0.35)' : 'rgba(59, 130, 246, 0.2)') : 'transparent',
                  }}
                >
                  i
                </span>
              </div>
            </div>
            {info && (
              <div
                onPointerDown={e => e.stopPropagation()}
                onClick={() => setInfo(false)}
                style={{
                  position: 'absolute',
                  left: 'calc(100% + 6px)',
                  top: 0,
                  width: 300,
                  padding: '6px 9px',
                  borderRadius: 6,
                  border: `2px solid ${dark ? '#8b949e' : '#6e7781'}`,
                  background: dark ? 'rgba(22, 27, 34, 0.96)' : 'rgba(255, 255, 255, 0.96)',
                  color: text,
                  fontSize: 12,
                  lineHeight: '17px',
                  fontWeight: 600,
                  whiteSpace: 'pre-wrap',
                  cursor: 'default',
                }}
              >
                {INFO_TEXT.split(/<w>|<\/w>/).map((part, i) =>
                  i % 2 ? (
                    <span key={i} style={{ color: corner, fontWeight: 800 }}>
                      {part}
                    </span>
                  ) : (
                    part
                  ),
                )}
              </div>
            )}
            {/* the corner to drag for a smaller or bigger box */}
            <span
              onPointerDown={dragSize}
              style={{
                position: 'absolute',
                right: 1,
                bottom: 1,
                width: 12,
                height: 12,
                cursor: 'nwse-resize',
                background: `linear-gradient(135deg, transparent 0 55%, ${line} 55% 62%, transparent 62% 75%, ${line} 75% 82%, transparent 82%)`,
              }}
            />
          </div>,
          document.body,
        )}
    </>
  );
};
