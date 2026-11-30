// Alliance Map theme — the rally target on the map (14 Oct 2026), when a rally was pinged on one
// wormhole end or structure (not "Whole system"):
//   - big green rings (orange until 29 Oct 2026) that shrink onto the spot and fade as they get close
//   - a two-line label, off to one side in a free spot:  "RALLY in C4 J123499" (the system)
//                                                          "at the C3 J123456 WH" / "at the [F] Home Fort" /
//                                                          "at the ABC-123 Frontier Barracks" (the spot)
//     A signature has no spot of its own: a wormhole signature linked to a connection uses that hole end,
//     any other signature the middle of the system box.
//     joined to the spot by a black & white dotted line like the watching eyes, so it doesn't cover the system's own info
// Drawn as one layer over the map (like the bubbles / eyes), because the system box cuts off anything
// that sticks out past its edge.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Edge, Node, useStore } from 'reactflow';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { SolarSystemRawType } from '@/hooks/Mapper/types';
import { Box, boxOf, curveAt, distToBox, edgeCurveOf, makeAllianceEdge } from '../SolarSystemEdge/allianceEdgeGeometry';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { structureKind, useSystemStructuresOnMap } from '../AllianceStructures/allianceStructures';
import { rallyConnChoices, rallyTargetFor, useRallyPing } from './allianceRally';
import { ageText } from '../AllianceRegionMap/allianceRegionPings';
import classes from './AllianceRally.module.scss';
import { syncComms, withComms } from '../AllianceComms/allianceComms';

type Spot = { x: number; y: number; r: number; centre: number };
type Seg = [number, number, number, number];

// class colour as a theme variable (same colours as the class on the system boxes)
const classColour = (t: string) => {
  const n = parseFloat(t);
  if (!isNaN(n)) return n >= 0.45 ? 'var(--al-h)' : n > 0 ? 'var(--al-l)' : 'var(--al-n)';
  const m: Record<string, string> = {
    C1: 'var(--al-c1)',
    C2: 'var(--al-c2)',
    C3: 'var(--al-c3)',
    C4: 'var(--al-c4)',
    C5: 'var(--al-c5)',
    C6: 'var(--al-c6)',
    C13: 'var(--al-c13)',
    D: 'var(--al-c13)',
    H: 'var(--al-h)',
    L: 'var(--al-l)',
    N: 'var(--al-n)',
    P: 'var(--al-p)',
    T: 'var(--al-t)',
  };
  return m[t] ?? 'var(--al-box-text)';
};

// wormhole systems are named "J" + 6 digits (e.g. J123456). Pilots usually say just the LAST three digits,
// so those are shown a touch brighter here and the first three a touch dimmer (15 Oct 2026).
const WH_NAME_RE = /^J(\d{3})(\d{3})$/;
// drop the leading "J" and the digits pilots don't normally say (15 Oct 2026); the 4th
// slot (true) makes both parts 3px bigger than the rest of the line
const nameParts = (name: string): [string, string | undefined, boolean?, boolean?][] => {
  const m = WH_NAME_RE.exec(name);
  if (!m) return [[name, undefined]];
  return [
    [m[1], 'var(--al-rally-wh-dim)', undefined, true],
    [m[2], 'var(--al-rally-wh-bright)', undefined, true],
  ];
};

const FONT = 'Shentox, Rogan, sans-serif';
let canvas: HTMLCanvasElement | null = null;
const textW = (t: string, px: number) => {
  canvas = canvas ?? document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return t.length * px * 0.62;
  ctx.font = `700 ${px}px ${FONT}`;
  return ctx.measureText(t).width;
};

// does the line a→b pass through the rectangle?
const segHitsRect = (s: Seg, x0: number, y0: number, x1: number, y1: number) => {
  for (let i = 0; i <= 12; i++) {
    const x = s[0] + ((s[2] - s[0]) * i) / 12;
    const y = s[1] + ((s[3] - s[1]) * i) / 12;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
  }
  return false;
};

export const AllianceRallyRings = () => {
  const nodeInternals = useStore(s => s.nodeInternals);
  const edges = useStore(s => s.edges) as Edge[];
  const transform = useStore(s => s.transform);
  const appearance = useAllianceAppearance();
  const E = useMemo(() => makeAllianceEdge(appearance), [appearance]);
  const S = appearance.boxSize / 100;
  const ping = useRallyPing();
  const {
    data: { connections, characters },
  } = useMapRootState();
  syncComms(characters); // bug 71
  const commsAll = appearance.commsEverywhere !== 0;
  const rootRef = useRef<HTMLDivElement>(null);
  const [structSpot, setStructSpot] = useState<Spot | null>(null);

  const sys = ping?.solar_system_id;
  const node = sys ? (nodeInternals.get(sys) as Node<SolarSystemRawType> | undefined) : undefined;
  const target = rallyTargetFor(node?.data?.labels, ping);
  const structs = useSystemStructuresOnMap(sys ?? '');

  // a signature: its name and linked system were saved with the rally (allianceRally.ts)
  const sig = useMemo(
    () => (target?.k === 'g' ? { id: target.id, text: target.t || 'Signature', linkedId: target.ln } : undefined),
    [target?.k, target?.id, target?.t, target?.ln],
  );

  // wormhole end: the joining point of that connection on the rally system
  // (also for a wormhole signature linked to one of this system's connections)
  const connId = useMemo(() => {
    if (!sys) return undefined;
    if (target?.k === 'c') return target.id;
    if (target?.k === 'g' && sig?.linkedId)
      return edges.find(
        e => (e.source === sys && e.target === sig.linkedId) || (e.target === sys && e.source === sig.linkedId),
      )?.id;
    return undefined;
  }, [sys, target?.k, target?.id, sig, edges]);
  const connSpot = useMemo<Spot | null>(() => {
    if (!sys || !connId) return null;
    const edge = edges.find(e => e.id === connId);
    if (!edge || edge.hidden) return null;
    const g = edgeCurveOf(edge, nodeInternals, edges, E);
    if (!g) return null;
    const p = edge.source === sys ? g.pa : g.pb;
    return { x: p.x, y: p.y, r: 140 * S, centre: 8 * S };
  }, [sys, connId, edges, nodeInternals, E, S]);

  // any other signature: the middle of the system box
  const boxSpot = useMemo<Spot | null>(() => {
    if (!sys || target?.k !== 'g' || connId) return null;
    const b = boxOf(nodeInternals.get(sys), E);
    return b ? { x: b.cx, y: b.cy, r: 160 * S, centre: 6 * S } : null;
  }, [sys, target?.k, connId, nodeInternals, E, S]);

  // structure: measured from the page (the icon inside the system box), turned into map coordinates
  const [tx, ty, zoom] = transform;
  useLayoutEffect(() => {
    let next: Spot | null = null;
    const root = rootRef.current;
    const flow = root?.closest('.react-flow');
    if (root && flow && sys && target?.k === 's') {
      const el = flow.querySelector<HTMLElement>(`[data-al-struct="${sys}|${target.id}"]`);
      if (el) {
        const r = root.getBoundingClientRect();
        const b = el.getBoundingClientRect();
        const half = Math.max(b.width, b.height) / 2 / zoom;
        next = {
          x: ((b.left + b.right) / 2 - r.left - tx) / zoom,
          y: ((b.top + b.bottom) / 2 - r.top - ty) / zoom,
          r: Math.max(140 * S, half * 10),
          centre: half * 1.45,
        };
      }
    }
    const same = (a: Spot | null, b: Spot | null) =>
      a === b ||
      (!!a &&
        !!b &&
        Math.abs(a.x - b.x) < 0.5 &&
        Math.abs(a.y - b.y) < 0.5 &&
        Math.abs(a.r - b.r) < 0.5 &&
        Math.abs(a.centre - b.centre) < 0.5);
    setStructSpot(prev => (same(prev, next) ? prev : next));
  });

  const spot = connSpot ?? (target?.k === 's' ? structSpot : boxSpot);

  // job T (29 Oct 2026): every OTHER system box, so the rings can be hidden over them (never covering a
  // neighbour's text); over the rally system's own box they stay on top, so you see them close in on the spot
  const otherBoxes = useMemo(() => {
    const out: { id: string; b: Box }[] = [];
    if (!spot) return out;
    nodeInternals.forEach(n => {
      if (n.id === sys || n.hidden) return;
      const b = boxOf(n, E);
      if (b) out.push({ id: n.id, b });
    });
    return out;
  }, [spot, nodeInternals, sys, E]);

  // job T (29 Oct 2026): the rally system's OWN text (measured from the page, each line), so the rings are hidden
  // under it too and the text stays readable on top of the animation
  type TextRect = [number, number, number, number];
  const [textRects, setTextRects] = useState<TextRect[]>([]);
  useLayoutEffect(() => {
    const next: TextRect[] = [];
    const root = rootRef.current;
    const flow = root?.closest('.react-flow');
    const el = flow && sys && spot ? flow.querySelector<HTMLElement>(`.react-flow__node[data-id="${sys}"]`) : null;
    if (root && el) {
      const r = root.getBoundingClientRect();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const q = (v: number) => Math.round(v * 10) / 10;
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        if (!t.textContent?.trim()) continue;
        range.selectNodeContents(t);
        for (const b of Array.from(range.getClientRects())) {
          if (b.width < 0.5 || b.height < 0.5) continue;
          next.push([
            q((b.left - r.left - tx) / zoom),
            q((b.top - r.top - ty) / zoom),
            q(b.width / zoom),
            q(b.height / zoom),
          ]);
        }
      }
    }
    setTextRects(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });

  // the label's two lines, each a list of [text, colour?, in a letter box?]
  const ORANGE = '#16a34a'; // green since 29 Oct 2026 (all rallies green) — name kept
  const spotWords = useMemo<[string, string | undefined, boolean?, boolean?][][] | null>(() => {
    if (!sys || !target) return null;
    const here = getSystemStaticInfo(sys);
    const hereClass = here?.class_title ?? '?';
    const line1: [string, string | undefined, boolean?, boolean?][] = [
      ['RALLY in ', ORANGE],
      [hereClass, classColour(hereClass)],
      [' ', undefined],
      ...nameParts(here?.solar_system_name ?? String(sys)),
    ];
    if (target.k === 'c') {
      const c = rallyConnChoices(sys, connections).find(x => x.id === target.id);
      if (!c) return null;
      const kind = c.kind === 'Wormhole' ? 'WH' : c.kind;
      return [
        line1,
        [
          ['at the ', ORANGE],
          [c.classTitle, classColour(c.classTitle)],
          [' ', undefined],
          ...nameParts(c.name),
          [` ${kind}`, undefined],
        ],
      ];
    }
    if (target.k === 'g') {
      if (!sig) return null;
      return [
        line1,
        [
          ['at the ', ORANGE],
          [`${sig.id} ${sig.text}`, undefined],
        ],
      ];
    }
    const st = structs.find(x => x.id === target.id);
    if (!st) return null;
    return [
      line1,
      [
        ['at the ', ORANGE],
        [structureKind(st.structure_type)[1], undefined, true], // letter in a white box, like on the map
        [` ${st.name || st.structure_type || 'Structure'}`, undefined],
      ],
    ];
  }, [sys, target, connections, structs, sig]);

  // third line(s): the ping's message, when one was typed (14 Oct 2026) — wrapped at ~40 letters,
  // at most 3 lines (the full text is in Wanderer's Rally Point panel, bottom-left)
  const message = (ping?.message ?? '').trim();
  const words = useMemo(() => {
    if (!spotWords || !message) return spotWords;
    const out: string[] = [];
    let cur = '';
    for (const w of message.split(/\s+/)) {
      if (cur && (cur + ' ' + w).length > 40) {
        out.push(cur);
        cur = w;
      } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) out.push(cur);
    const lines = out.slice(0, 3).map(l => (l.length > 44 ? `${l.slice(0, 43)}…` : l));
    if (out.length > 3) lines[2] = `${lines[2].replace(/…$/, '')}…`;
    return [
      ...spotWords,
      ...lines
        .map((l, i): [string, string | undefined, boolean?, boolean?][] => [[i === 0 ? `“${l}` : l, undefined]])
        .map(
          (row, i, all) =>
            (i === all.length - 1 ? [[`${row[0][0]}”`, undefined]] : row) as [
              string,
              string | undefined,
              boolean?,
              boolean?,
            ][],
        ),
    ];
  }, [spotWords, message]);

  // last line, like the region map rallies (29 Oct 2026: every rally label looks like the dashed note):
  // who made it, how long ago, how long is left (a rally lasts 60 minutes)
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!ping) return;
    const t = setInterval(() => setTick(x => x + 1), 10000);
    return () => clearInterval(t);
  }, [ping]);
  const whoText = (() => {
    if (!ping) return '';
    const n = Number(ping.inserted_at);
    const at = !isNaN(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : Date.parse(String(ping.inserted_at));
    if (isNaN(at)) return '';
    const who = (characters ?? []).find(c => c.eve_id === ping.character_eve_id);
    const name = who ? (commsAll ? withComms(who.name, who.eve_id) : who.name) : 'Someone'; // bug 71
    const leftM = Math.max(1, Math.ceil((at + 60 * 60 * 1000 - Date.now()) / 60000));
    return `${name}|, ${ageText(Date.now() - at)}, ${leftM === 1 ? '1 min' : `${leftM} mins`} left`;
  })();
  const wordsAll = useMemo(() => {
    if (!words || !whoText) return words;
    const [name, rest] = whoText.split('|');
    return [
      ...words,
      [
        [name, '#2563eb'],
        [rest, '#8b949e'],
      ] as [string, string | undefined, boolean?, boolean?][],
    ];
  }, [words, whoText]);

  // where the label goes: a free spot near the target (not on a system, few lines behind it)
  const label = useMemo(() => {
    if (!spot || !wordsAll) return null;
    const fs = 17 * S; // font size in map units
    const padX = 8 * S;
    const letterPad = 6 * S;
    const lineH = fs * 1.4;
    const rows = wordsAll.map(line =>
      line.map(([t, col, boxed, big]) => {
        const partFs = big ? fs + 3 * S : fs; // Alliance Map theme: WH number 3px bigger (15 Oct 2026)
        const w = textW(t, partFs) + (boxed ? letterPad * 2 : 0);
        return { t, col, boxed, big, w };
      }),
    );
    const w = Math.max(...rows.map(r => r.reduce((a, p) => a + p.w, 0))) + padX * 2;
    const h = lineH * rows.length + fs * 0.5;

    const boxes: Box[] = [];
    nodeInternals.forEach(n => {
      const b = boxOf(n, E);
      if (b) boxes.push(b);
    });
    const own = sys ? boxOf(nodeInternals.get(sys), E) : null;
    const segs: Seg[] = [];
    for (const e of edges) {
      if (e.hidden) continue;
      const g = edgeCurveOf(e, nodeInternals, edges, E);
      if (!g) continue;
      let prev = curveAt(g.c, 0);
      for (let i = 1; i <= 10; i++) {
        const pt = curveAt(g.c, i / 10);
        segs.push([prev.x, prev.y, pt.x, pt.y]);
        prev = pt;
      }
    }
    const nearSys = (x: number, y: number, lim: number, skipOwn: boolean) =>
      boxes.some(b => !(skipOwn && b === own) && distToBox(b, x, y) < lim);

    let best: { cx: number; cy: number; dx: number; dy: number } | null = null;
    let bestScore = Infinity;
    for (let a = 0; a < 360; a += 15) {
      const dx = Math.cos((a * Math.PI) / 180);
      const dy = Math.sin((a * Math.PI) / 180);
      const ext = Math.abs(dx) * (w / 2) + Math.abs(dy) * (h / 2);
      for (const d of [40, 60, 85, 115, 150, 190, 240]) {
        const cx = spot.x + dx * (d * S + ext);
        const cy = spot.y + dy * (d * S + ext);
        const x0 = cx - w / 2;
        const x1 = cx + w / 2;
        const y0 = cy - h / 2;
        const y1 = cy + h / 2;
        let score = 0;
        // the label must not sit on a system
        for (let i = 0; i <= 4 && score < 1e6; i++)
          for (let j = 0; j <= 2; j++)
            if (nearSys(x0 + ((x1 - x0) * i) / 4, y0 + ((y1 - y0) * j) / 2, 6 * S, false)) {
              score += 1e6;
              break;
            }
        // the dotted line should not cross other systems (it may leave its own box)
        const L = d * S;
        for (let t = 8 * S; t < L; t += 4 * S)
          if (nearSys(spot.x + dx * t, spot.y + dy * t, 2 * S, true)) {
            score += 3e4;
            break;
          }
        score += segs.filter(sg => segHitsRect(sg, x0 - 3, y0 - 3, x1 + 3, y1 + 3)).length * 700;
        score += d * S * 1.5;
        if (dy > 0.2) score += 30 * S; // above is easier to read
        if (score < bestScore) {
          bestScore = score;
          best = { cx, cy, dx, dy };
        }
      }
    }
    if (!best) return null;
    // the dotted line: from the edge of the centre ring to the edge of the label
    const t = Math.min(
      Math.abs(best.dx) > 1e-6 ? w / 2 / Math.abs(best.dx) : Infinity,
      Math.abs(best.dy) > 1e-6 ? h / 2 / Math.abs(best.dy) : Infinity,
    );
    return {
      ...best,
      w,
      h,
      fs,
      padX,
      letterPad,
      rows,
      lineH,
      lx0: spot.x + best.dx * spot.centre,
      ly0: spot.y + best.dy * spot.centre,
      lx1: best.cx - best.dx * t,
      ly1: best.cy - best.dy * t,
    };
  }, [spot, wordsAll, S, nodeInternals, edges, E, sys]);

  return (
    <div ref={rootRef} className={classes.Root}>
      {spot && (
        <svg className={classes.Svg}>
          <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
            <defs>
              <mask id="alRallyRingMask" maskUnits="userSpaceOnUse" x={-1e6} y={-1e6} width={2e6} height={2e6}>
                <rect x={-1e6} y={-1e6} width={2e6} height={2e6} fill="white" />
                {otherBoxes.map(({ id, b }) => (
                  <rect
                    key={id}
                    x={b.cx - b.hw - 1}
                    y={b.cy - b.hh - 1}
                    width={b.hw * 2 + 2}
                    height={b.hh * 2 + 2}
                    rx={b.rc + 1}
                    fill="black"
                  />
                ))}
                {textRects.map(([x, y, w, h], i) => (
                  <rect
                    key={`t${i}`}
                    x={x - 1.5 * S}
                    y={y - 0.5 * S}
                    width={w + 3 * S}
                    height={h + 1 * S}
                    rx={2 * S}
                    fill="black"
                  />
                ))}
              </mask>
            </defs>
            <g mask="url(#alRallyRingMask)">
              {[0, 1, 2, 3].map(i => (
                <circle
                  key={i}
                  className={classes.Ring}
                  style={{ animationDelay: `${-i * 0.6}s` }}
                  cx={spot.x}
                  cy={spot.y}
                  r={spot.r}
                  strokeWidth={7 * S}
                />
              ))}
            </g>
            <circle className={classes.Centre} cx={spot.x} cy={spot.y} r={spot.centre} strokeWidth={2.5 * S} />

            {label && (
              <g>
                <line
                  className={classes.LeadUnder}
                  x1={label.lx0}
                  y1={label.ly0}
                  x2={label.lx1}
                  y2={label.ly1}
                  strokeWidth={2.6 * S}
                />
                <line
                  className={classes.Lead}
                  x1={label.lx0}
                  y1={label.ly0}
                  x2={label.lx1}
                  y2={label.ly1}
                  strokeWidth={2.6 * S}
                  strokeDasharray={`${6 * S} ${5 * S}`}
                />
                <rect
                  className={classes.LabelBox}
                  x={label.cx - label.w / 2}
                  y={label.cy - label.h / 2}
                  width={label.w}
                  height={label.h}
                  rx={10 * S}
                  strokeWidth={2 * S}
                  strokeDasharray={`${7 * S} ${5 * S}`}
                />
                {label.rows.map((parts, row) => {
                  let x = label.cx - label.w / 2 + label.padX;
                  // middle of this line
                  const my = label.cy - label.h / 2 + label.fs * 0.25 + label.lineH * (row + 0.5);
                  const base = my + label.fs * 0.36;
                  return parts.map((p, i) => {
                    const x0 = x;
                    x += p.w;
                    if (p.boxed) {
                      const bw = p.w - label.letterPad * 0.6;
                      const bh = label.fs * 1.15;
                      return (
                        <g key={`${row}-${i}`}>
                          <rect
                            className={classes.LabelLetterBox}
                            x={x0 + label.letterPad * 0.3}
                            y={my - bh / 2}
                            width={bw}
                            height={bh}
                            rx={3 * S}
                            strokeWidth={1.5 * S}
                          />
                          <text
                            className={classes.LabelLetter}
                            x={x0 + p.w / 2}
                            y={base}
                            fontSize={label.fs * 0.85}
                            textAnchor="middle"
                          >
                            {p.t}
                          </text>
                        </g>
                      );
                    }
                    return (
                      <text
                        key={`${row}-${i}`}
                        className={classes.LabelText}
                        x={x0}
                        y={base}
                        fontSize={p.big ? label.fs + 3 * S : label.fs}
                        style={p.col ? { fill: p.col } : undefined}
                        xmlSpace="preserve"
                      >
                        {p.t}
                      </text>
                    );
                  });
                })}
              </g>
            )}
          </g>
        </svg>
      )}
    </div>
  );
};
