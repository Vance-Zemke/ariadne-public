// Alliance Map theme — the region map's pings (job Q) on the WORMHOLE map too (29 Oct 2026 bug list:
// "we need to see the ping on both maps — if the FC is on the region map they can still ping for everyone to
// assemble on the Jspace system"). Every region map ping on a system that is ALSO on the wormhole map is drawn on
// its card: the same green look as on the region map — 4 green rings shrinking onto the card, a green outline
// outside the card edge, green stripes (not over its text), and a label in a free spot with a dotted line.
// The rings are hidden over every OTHER card, and the pinged card's own text stays on top (like job T).
// A "Meet at Y gate" ping lands on the card itself (the wormhole map has no gate dots).
// Pings are only made / removed on the region map; this layer just shows them. Works on every theme (like blips).
// A new ping also shows a short pop-up note while the region map is closed.
// Bug 11 (30 Oct 2026): a rally with a "Rally at" choice (made on a half card's system on the region map)
// gets its rings shrinking onto that wormhole end / structure icon (like the wormhole map rally), a small green
// circle there, and an "at the …" line in its label. A signature with no wormhole linked = the middle of the card.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Edge, Node, useStore } from 'reactflow';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useToast } from '@/hooks/Mapper/ToastProvider';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { useTransformWhile } from '@/hooks/Mapper/components/map/allianceWhLightMove';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { Box, boxOf, curveAt, distToBox, edgeCurveOf, makeAllianceEdge } from '../SolarSystemEdge/allianceEdgeGeometry';
import { RegionPing, pingText, useRegionPings } from '../AllianceRegionMap/allianceRegionPings';
import { spotParts, whClassOf } from '../AllianceRally/allianceRally';
import { useRegionMapSystem } from '../AllianceRegionMap/allianceRegionStore';
import { commsElseName } from '../AllianceComms/allianceComms';
import classes from './AllianceWhRegionPings.module.scss';

type Seg = [number, number, number, number];
type TextRect = [number, number, number, number];
type Mark = { key: string; sys: string; p: RegionPing; b: Box };

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// does the line a→b pass through the rectangle?
const segHitsRect = (s: Seg, x0: number, y0: number, x1: number, y1: number) => {
  for (let i = 0; i <= 12; i++) {
    const x = s[0] + ((s[2] - s[0]) * i) / 12;
    const y = s[1] + ((s[3] - s[1]) * i) / 12;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
  }
  return false;
};

export const AllianceWhRegionPings = ({ alliance }: { alliance: boolean }) => {
  const nodeInternals = useStore(s => s.nodeInternals);
  const edges = useStore(s => s.edges) as Edge[];
  const appearance = useAllianceAppearance();
  const E = useMemo(() => makeAllianceEdge(appearance), [appearance]);
  const S = appearance.boxSize / 100;
  const { outCommand } = useMapRootState();
  const { show } = useToast();
  const regionOpen = useRegionMapSystem() !== null;
  const regionOpenRef = useRef(regionOpen);
  regionOpenRef.current = regionOpen;
  const rootRef = useRef<HTMLDivElement>(null);

  const sysName = (id: string) => getSystemStaticInfo(id)?.solar_system_name ?? id;
  const rp = useRegionPings(outCommand, fresh => {
    if (regionOpenRef.current) return; // the region map shows its own note
    const p = fresh[0];
    show({
      severity: 'success',
      summary: `RALLY by ${commsElseName(p.character_name, p.character_eve_id)}: ${pingText(p, sysName)}`,
      detail: p.text || p.gate_to ? `in ${sysName(p.solar_system_id)}` : undefined,
      life: 4000,
    });
  });

  // a card's box in map coordinates: our Alliance card (home size right) or Wanderer's own card
  const boxFor = (n: Node | undefined): Box | null => {
    if (!n || !n.positionAbsolute || n.hidden) return null;
    if (alliance) return boxOf(n, E);
    const hw = (n.width ?? 130) / 2;
    const hh = (n.height ?? 34) / 2;
    return { cx: n.positionAbsolute.x + hw, cy: n.positionAbsolute.y + hh, hw, hh, rc: 4 };
  };

  // one mark per ping whose system is on the wormhole map
  const marks: Mark[] = [];
  for (const p of rp.pings) {
    const b = boxFor(nodeInternals.get(p.solar_system_id));
    if (b) marks.push({ key: p.id, sys: p.solar_system_id, p, b });
  }
  const pinged = new Set(marks.map(m => m.sys));

  // every card (for the masks and the label search)
  const allBoxes = useMemo(() => {
    const out: { id: string; b: Box }[] = [];
    nodeInternals.forEach(n => {
      const b = boxFor(n);
      if (b) out.push({ id: n.id, b });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeInternals, E, alliance]);

  // bug 11: where each rally's rings land — a wormhole end (also a signature linked to a connection), a structure
  // icon (measured below), or the middle of the card
  const connSpotOf = (m: Mark): [number, number] | null => {
    const t = m.p.target;
    if (!alliance || !t) return null;
    const id =
      t.k === 'c'
        ? t.id
        : t.k === 'g' && t.ln
          ? edges.find(e => (e.source === m.sys && e.target === t.ln) || (e.target === m.sys && e.source === t.ln))?.id
          : undefined;
    const edge = id ? edges.find(e => e.id === id) : undefined;
    if (!edge || edge.hidden) return null;
    const g = edgeCurveOf(edge, nodeInternals, edges, E);
    if (!g) return null;
    const pt = edge.source === m.sys ? g.pa : g.pb;
    return [pt.x, pt.y];
  };
  const [structSpots, setStructSpots] = useState<Record<string, [number, number]>>({});
  const spotOf = (m: Mark): [number, number] | null =>
    connSpotOf(m) ?? (m.p.target?.k === 's' ? (structSpots[m.key] ?? null) : null);

  // the pinged cards' own text (measured from the page), so rings + stripes never cover it
  const [tx, ty, zoom] = useTransformWhile(rp.pings.length > 0);
  const [texts, setTexts] = useState<Record<string, TextRect[]>>({});
  useLayoutEffect(() => {
    const spots: Record<string, [number, number]> = {};
    const next: Record<string, TextRect[]> = {};
    const root = rootRef.current;
    const flow = root?.closest('.react-flow');
    if (root && flow) {
      const r = root.getBoundingClientRect();
      const range = document.createRange();
      const q = (v: number) => Math.round(v * 10) / 10;
      pinged.forEach(sys => {
        const el = flow.querySelector<HTMLElement>(`.react-flow__node[data-id="${sys}"]`);
        if (!el) return;
        const list: TextRect[] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          if (!t.textContent?.trim()) continue;
          range.selectNodeContents(t);
          for (const b of Array.from(range.getClientRects())) {
            if (b.width < 0.5 || b.height < 0.5) continue;
            list.push([
              q((b.left - r.left - tx) / zoom),
              q((b.top - r.top - ty) / zoom),
              q(b.width / zoom),
              q(b.height / zoom),
            ]);
          }
        }
        next[sys] = list;
      });
      // bug 11: a structure icon inside the card (our Alliance card only)
      for (const m of marks) {
        const t = m.p.target;
        if (t?.k !== 's') continue;
        const el = flow.querySelector<HTMLElement>(`[data-al-struct="${m.sys}|${t.id}"]`);
        if (!el) continue;
        const b = el.getBoundingClientRect();
        spots[m.key] = [
          q(((b.left + b.right) / 2 - r.left - tx) / zoom),
          q(((b.top + b.bottom) / 2 - r.top - ty) / zoom),
        ];
      }
    }
    setTexts(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    setStructSpots(prev => (JSON.stringify(prev) === JSON.stringify(spots) ? prev : spots));
  });

  // the label's text and size (before it is scaled): same rows as on the region map
  // bug 12 (30 Oct 2026): a wormhole's name = "C3" in its class colour + "J123456" in grey, and the second
  // line always "Meet in …" (a gate rally keeps "Meet at X gate" / "in Otou")
  type Part = { t: string; col?: string; num?: boolean };
  const sysParts = (id: string): Part[] => {
    const wh = whClassOf(id);
    return wh
      ? [
          { t: `${wh.cls} `, col: wh.colour },
          { t: wh.name, num: true },
        ]
      : [{ t: sysName(id) }];
  };
  const labelOf = (p: RegionPing) => {
    const sp = sysParts(p.solar_system_id);
    const rows: Part[][] = p.text
      ? [[{ t: `RALLY: ${short(p.text, 40)}` }], [{ t: 'Meet in ' }, ...sp]]
      : p.gate_to
        ? [[{ t: `RALLY: Meet at ${sysName(p.gate_to)} gate` }], [{ t: 'in ' }, ...sp]]
        : [[{ t: 'RALLY: Meet in ' }, ...sp]];
    if (p.target?.t) rows.splice(1, 0, spotParts(`at the ${p.target.t}`)); // bug 11: "at the C3 J654321 WH"
    const len = (r: Part[]) => r.reduce((a, x) => a + x.t.length, 0);
    const who = `${commsElseName(p.character_name, p.character_eve_id)}, ${rp.age(p)}, ${rp.left(p)}`;
    const w = Math.max(len(rows[0]) * 9.6, ...rows.slice(1).map(r => len(r) * 9), who.length * 7.4) + 22;
    return { rows, w, h: 29 + rows.length * 19 };
  };

  // where each label goes: a free spot near its card (not on a card, few lines behind it, not on another label)
  const L = S; // label scale: about the size of the rally label
  const labelKey = marks
    .map(m => {
      const sp = spotOf(m); // bug 11 follow-up: a new spot (structure measured, hole moved) moves the label too
      return `${m.key}:${Math.round(m.b.cx)},${Math.round(m.b.cy)}:${Math.round(labelOf(m.p).w)},${labelOf(m.p).h}:${sp ? `${Math.round(sp[0])},${Math.round(sp[1])}` : ''}`;
    })
    .join('|');
  const labels = useMemo(() => {
    const out = new Map<string, { cx: number; cy: number; lx0: number; ly0: number; lx1: number; ly1: number }>();
    const segs: Seg[] = [];
    if (alliance)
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
    const taken: [number, number, number, number][] = [];
    for (const m of marks) {
      const lab = labelOf(m.p);
      const w = lab.w * L;
      const h = lab.h * L;
      // the label sits round the rally's spot (the chosen wormhole end / structure icon, 30 Oct 2026: the
      // dotted line must point at it, like the wormhole map rally), else round the card
      const sp = spotOf(m);
      const sx = sp ? sp[0] : m.b.cx;
      const sy = sp ? sp[1] : m.b.cy;
      const nearSys = (x: number, y: number, lim: number, skipOwn: boolean) =>
        allBoxes.some(o => !(skipOwn && o.id === m.sys) && distToBox(o.b, x, y) < lim);
      let best: { cx: number; cy: number; dx: number; dy: number } | null = null;
      let bestScore = Infinity;
      for (let a = 0; a < 360; a += 15) {
        const dx = Math.cos((a * Math.PI) / 180);
        const dy = Math.sin((a * Math.PI) / 180);
        const ext = Math.abs(dx) * (w / 2) + Math.abs(dy) * (h / 2);
        const own = sp ? 0 : Math.abs(dx) * m.b.hw + Math.abs(dy) * m.b.hh;
        for (const d of [30, 50, 75, 105, 140, 180, 230]) {
          const cx = sx + dx * (own + d * S + ext);
          const cy = sy + dy * (own + d * S + ext);
          const x0 = cx - w / 2;
          const x1 = cx + w / 2;
          const y0 = cy - h / 2;
          const y1 = cy + h / 2;
          let score = 0;
          for (let i = 0; i <= 4 && score < 1e6; i++)
            for (let j = 0; j <= 2; j++)
              if (nearSys(x0 + ((x1 - x0) * i) / 4, y0 + ((y1 - y0) * j) / 2, 6 * S, false)) {
                score += 1e6;
                break;
              }
          if (taken.some(([a0, b0, a1, b1]) => x0 < a1 + 4 && x1 > a0 - 4 && y0 < b1 + 4 && y1 > b0 - 4)) score += 1e6;
          const len = own + d * S;
          for (let t = own + 4 * S; t < len; t += 4 * S)
            if (nearSys(sx + dx * t, sy + dy * t, 2 * S, true)) {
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
      if (!best) continue;
      taken.push([best.cx - w / 2, best.cy - h / 2, best.cx + w / 2, best.cy + h / 2]);
      // dotted line: from the card edge (just outside the green outline) to the label edge
      const tl = Math.min(
        Math.abs(best.dx) > 1e-6 ? w / 2 / Math.abs(best.dx) : Infinity,
        Math.abs(best.dy) > 1e-6 ? h / 2 / Math.abs(best.dy) : Infinity,
      );
      // from the small green circle on the spot, or just outside the card's green outline
      const tb = sp
        ? 11 * S
        : Math.min(
            Math.abs(best.dx) > 1e-6 ? m.b.hw / Math.abs(best.dx) : Infinity,
            Math.abs(best.dy) > 1e-6 ? m.b.hh / Math.abs(best.dy) : Infinity,
          ) +
          8 * S;
      out.set(m.key, {
        cx: best.cx,
        cy: best.cy,
        lx0: sx + best.dx * tb,
        ly0: sy + best.dy * tb,
        lx1: best.cx - best.dx * tl,
        ly1: best.cy - best.dy * tl,
      });
    }
    return out;
    // labelKey says when the marks really changed (marks / labelOf are new every render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labelKey, allBoxes, edges, nodeInternals, E, S, alliance]);

  if (!marks.length) return <div ref={rootRef} className={classes.Root} />;

  const G = 5 * S; // gap between the card edge and the green outline
  return (
    <div ref={rootRef} className={clsx(classes.Root, !alliance && classes.Wanderer)}>
      <svg className={classes.Svg}>
        <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
          <defs>
            <pattern
              id="alWhRegionPingStripes"
              width={14}
              height={14}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <g>
                <rect x={0} y={0} width={5} height={14} fill="rgba(34, 197, 94, 0.32)" />
                <rect x={-14} y={0} width={5} height={14} fill="rgba(34, 197, 94, 0.32)" />
              </g>
            </pattern>
            {[...pinged].map(sys => (
              <mask
                key={`s${sys}`}
                id={`alWhRegionPingText${sys}`}
                maskUnits="userSpaceOnUse"
                x={-1e6}
                y={-1e6}
                width={2e6}
                height={2e6}
              >
                <rect x={-1e6} y={-1e6} width={2e6} height={2e6} fill="white" />
                {(texts[sys] ?? []).map(([x, y, w, h], i) => (
                  <rect
                    key={i}
                    x={x - 1.5 * S}
                    y={y - 0.5 * S}
                    width={w + 3 * S}
                    height={h + S}
                    rx={2 * S}
                    fill="black"
                  />
                ))}
              </mask>
            ))}
            {[...pinged].map(sys => (
              <mask
                key={`r${sys}`}
                id={`alWhRegionPingRings${sys}`}
                maskUnits="userSpaceOnUse"
                x={-1e6}
                y={-1e6}
                width={2e6}
                height={2e6}
              >
                <rect x={-1e6} y={-1e6} width={2e6} height={2e6} fill="white" />
                {allBoxes.map(({ id, b }) =>
                  id === sys ? null : (
                    <rect
                      key={id}
                      x={b.cx - b.hw - 1}
                      y={b.cy - b.hh - 1}
                      width={b.hw * 2 + 2}
                      height={b.hh * 2 + 2}
                      rx={b.rc + 1}
                      fill="black"
                    />
                  ),
                )}
                {(texts[sys] ?? []).map(([x, y, w, h], i) => (
                  <rect
                    key={`t${i}`}
                    x={x - 1.5 * S}
                    y={y - 0.5 * S}
                    width={w + 3 * S}
                    height={h + S}
                    rx={2 * S}
                    fill="black"
                  />
                ))}
              </mask>
            ))}
          </defs>

          {/* green outline outside the card edge + green stripes over the card (not over its text), once per card */}
          {[...pinged].map(sys => {
            const b = marks.find(m => m.sys === sys)!.b;
            return (
              <g key={`o${sys}`}>
                <rect
                  className={classes.Outline}
                  x={b.cx - b.hw - G}
                  y={b.cy - b.hh - G}
                  width={2 * (b.hw + G)}
                  height={2 * (b.hh + G)}
                  rx={b.rc + G}
                  strokeWidth={5 * S}
                />
                <rect
                  x={b.cx - b.hw}
                  y={b.cy - b.hh}
                  width={2 * b.hw}
                  height={2 * b.hh}
                  rx={b.rc}
                  fill="url(#alWhRegionPingStripes)"
                  mask={`url(#alWhRegionPingText${sys})`}
                />
              </g>
            );
          })}

          {/* the rings: hidden over every other card and over the pinged card's own text; one set per spot
              (the card's middle, or since bug 11 the chosen wormhole end / structure icon) */}
          {(() => {
            const sets = new Map<string, { sys: string; x: number; y: number; at: boolean }>();
            for (const m of marks) {
              const sp = spotOf(m);
              const x = sp ? sp[0] : m.b.cx;
              const y = sp ? sp[1] : m.b.cy;
              const k = `${m.sys}@${Math.round(x)},${Math.round(y)}`;
              if (!sets.has(k)) sets.set(k, { sys: m.sys, x, y, at: !!sp });
            }
            return [...sets.entries()].map(([k, v]) => (
              <g key={`g${k}`}>
                <g mask={`url(#alWhRegionPingRings${v.sys})`}>
                  {[0, 1, 2].map(i => (
                    <circle
                      key={i}
                      className={classes.Ring}
                      style={{ opacity: 0.85 - i * 0.25 }}
                      cx={v.x}
                      cy={v.y}
                      r={150 * S * (0.5 + i * 0.25)}
                      strokeWidth={5 * S}
                    />
                  ))}
                </g>
                {v.at && <circle className={classes.Centre} cx={v.x} cy={v.y} r={8 * S} strokeWidth={2.5 * S} />}
              </g>
            ));
          })()}

          {/* labels with their dotted lines */}
          {marks.map(m => {
            const at = labels.get(m.key);
            if (!at) return null;
            const lab = labelOf(m.p);
            return (
              <g key={`l${m.key}`}>
                <line
                  className={classes.LeadUnder}
                  x1={at.lx0}
                  y1={at.ly0}
                  x2={at.lx1}
                  y2={at.ly1}
                  strokeWidth={2.6 * S}
                />
                <line
                  className={classes.Lead}
                  x1={at.lx0}
                  y1={at.ly0}
                  x2={at.lx1}
                  y2={at.ly1}
                  strokeWidth={2.6 * S}
                  strokeDasharray={`${6 * S} ${5 * S}`}
                />
                <g transform={`translate(${at.cx},${at.cy}) scale(${L})`}>
                  <rect
                    className={classes.LabelBox}
                    x={-lab.w / 2}
                    y={-lab.h / 2}
                    width={lab.w}
                    height={lab.h}
                    rx={10}
                  />
                  {lab.rows.map((row, ri) => (
                    <text
                      key={ri}
                      className={ri === 0 ? classes.Msg : classes.In}
                      x={0}
                      y={-lab.h / 2 + 20 + ri * 19}
                      textAnchor="middle"
                    >
                      {row.map((part, pi) =>
                        part.col || part.num ? (
                          <tspan
                            key={pi}
                            className={part.num ? classes.WhNum : undefined}
                            style={part.col ? { fill: part.col } : undefined}
                          >
                            {part.t}
                          </tspan>
                        ) : (
                          <tspan key={pi}>{part.t}</tspan>
                        ),
                      )}
                    </text>
                  ))}
                  <text className={classes.Sub} x={0} y={lab.h / 2 - 9} textAnchor="middle">
                    <tspan className={classes.Who}>{commsElseName(m.p.character_name, m.p.character_eve_id)}</tspan>,{' '}
                    {rp.age(m.p)}, {rp.left(m.p)}
                  </text>
                </g>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
};
