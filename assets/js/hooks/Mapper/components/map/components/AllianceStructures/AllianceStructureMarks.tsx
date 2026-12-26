// Alliance Map theme — bubbles and "watching" eyes on STRUCTURE icons (the white letter boxes on systems).
// Ported from the EVE Dash Map (mpStructWatch / mpStructBubble). One layer over the map, like
// AllianceConnectionEnds.tsx, because the system box cuts off anything drawn outside its edge.
//
// Right-click a structure icon (SolarSystemNodeAlliance.tsx calls openStructMenu) → small menu:
//   - Watching ▸  which of your characters are watching this structure (click to add / take off)
//   - Bubbled     (only in wormhole space and null-sec)
// Saved in the system's labels JSON on the server (allianceStructMarks.ts), so everyone sees it.
// A character watches one structure at a time, and comes off automatically when it logs off or is seen in
// another system (same rule as connection ends: watcherGone()).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { skipUndo } from '../AllianceUndo/allianceUndoStore';
import { Node, useStore, useStoreApi } from 'reactflow';
import clsx from 'clsx';
import classes from '../AllianceEnds/AllianceConnectionEnds.module.scss';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { SolarSystemRawType } from '@/hooks/Mapper/types';
import { useAllianceAppearance } from '@/hooks/Mapper/components/map/allianceAppearance';
import { FollowMapG, useTransformWhile } from '@/hooks/Mapper/components/map/allianceWhLightMove';
import { boxOf, makeAllianceEdge } from '../SolarSystemEdge/allianceEdgeGeometry';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { syncComms } from '../AllianceComms/allianceComms';
import {
  bubbleOk,
  bubblerName,
  dropWatcherFrom,
  registerWatchDropper,
  watchLabel,
  watcherGone,
} from '../AllianceEnds/allianceEnds';
import {
  EYE_IRIS_R,
  EYE_PUPIL_R,
  Rect,
  Seg,
  eyeShape,
  fmtTime,
  placeEye,
  sysNameOf,
  useFlashOnChange,
} from '../AllianceEnds/AllianceConnectionEnds';
import {
  StructMarks,
  openStructMenu,
  parseStructMarks,
  setStructMarks,
  structGrids,
  useGruntOpenSys,
  useStructMenuReq,
  watchOfMarks,
} from './allianceStructMarks';
import { useAllStructures } from './allianceStructures';
import { EyeLine, Watcher, eyeLines, goneEyesTip } from '../AllianceEnds/allianceEnds';
import { MarkItem, eyeAnim, gridEyeAnim, useMarkAnim } from '../AllianceEnds/allianceMarkAnim';

type SysNode = Node<SolarSystemRawType>;
type IconPos = { sys: string; id: string; x0: number; y0: number; x1: number; y1: number }; // map coordinates

type EyeSpot = {
  ex: number;
  ey: number;
  ix: number;
  iy: number;
  ty0: number;
  tw: number;
  TH: number;
  fk: number;
  LH: number;
  lines: EyeLine[];
};

// The eyes of one system, one per GRID (structures on the same grid share one eye, 17 Oct 2026), in a row
// under the box. Each eye is centred under its own structures (they sit side by side, see orderByGrid), in the
// same left-to-right order, so the dotted lines don't cross. Lines get longer when the row is wide → smaller angles.
function rowEyes(
  group: { key: string; ics: IconPos[]; w: Watcher[] }[],
  boxBottom: number,
  k: number,
  S: number,
  fs: number,
  iconOnly = false, // "Just show eyes icon": names only on hover, so they take no room
) {
  const fk = fs / 14;
  const LH = 16 * fk;
  const items = group
    .map(g => {
      const lines = eyeLines(g.w);
      const tw = lines.reduce((a, l) => Math.max(a, l.t.length), 0) * 8.2 * fk;
      return {
        ...g,
        lines,
        tw,
        TH: 2 + lines.length * LH,
        W: (iconOnly ? 36 : Math.max(36, tw + 8)) * k,
        cx: (Math.min(...g.ics.map(i => i.x0)) + Math.max(...g.ics.map(i => i.x1))) / 2,
        y1: Math.max(...g.ics.map(i => i.y1)),
      };
    })
    .sort((a, b) => a.cx - b.cx);
  const gap = 8 * S;
  const total = items.reduce((a, it) => a + it.W, 0) + gap * (items.length - 1);
  const mid = items.reduce((a, it) => a + it.cx, 0) / items.length;
  let x = mid - total / 2;
  const xs = items.map(it => {
    const ex = x + it.W / 2;
    x += it.W + gap;
    return ex;
  });
  const spread = Math.max(...items.flatMap((it, i) => it.ics.map(ic => Math.abs(xs[i] - (ic.x0 + ic.x1) / 2))));
  const ey = boxBottom + Math.max(26 * S, spread * 1.1) + 9 * k + (iconOnly ? 14 * S : 0);
  const out = new Map<string, EyeSpot>();
  items.forEach((it, i) => {
    const ex = xs[i];
    const ldx = ex - it.cx;
    const ldy = ey - it.y1;
    const ll = Math.hypot(ldx, ldy) || 1;
    out.set(it.key, {
      ex,
      ey,
      ix: ex + (-ldx / ll) * 6.5, // the iris looks towards its structures
      iy: ey + (-ldy / ll) * 1.5,
      ty0: ey + 12,
      tw: it.tw,
      TH: it.TH,
      fk,
      LH,
      lines: it.lines,
    });
  });
  return {
    out,
    rect: {
      x0: mid - total / 2,
      x1: mid + total / 2,
      y0: ey - 10 * k,
      y1: ey + (12 + (iconOnly ? 0 : Math.max(...items.map(i => i.TH)))) * k,
    },
  };
}

export const AllianceStructureMarks = () => {
  const nodeInternals = useStore(s => s.nodeInternals);
  const flowStore = useStoreApi();
  useTransformWhile(false); // the layer follows the map through FollowMapG
  const structures = useAllStructures();
  const appearance = useAllianceAppearance();
  const E = useMemo(() => makeAllianceEdge(appearance), [appearance]);
  const S = appearance.boxSize / 100;
  const {
    data: { characters, userCharacters, mainCharacterEveId },
    outCommand,
  } = useMapState();
  const req = useStructMenuReq();

  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [watchOpen, setWatchOpen] = useState(false);
  // while the eye-name sliders move, show the names even with "Just show eyes icon"
  const showNames = useFlashOnChange(`${appearance.eyeNameSize}|${appearance.eyeNameBright}|${appearance.eyeSeeThru}`);
  const [allIcons, setIcons] = useState<IconPos[]>([]);

  // ── what's saved on each system ──
  const marksBySys = useMemo(() => {
    const m = new Map<string, StructMarks>();
    nodeInternals.forEach((n, id) => {
      const mk = parseStructMarks((n as SysNode).data?.labels);
      if (Object.keys(mk).length) m.set(id, mk);
    });
    return m;
  }, [nodeInternals]);
  // Grunt level (bug 211): a system that shows only its one structure icon gets no 'eyes' drawn —
  // only while its letter icons are slid out, or when one of its structures is bubbled
  const openSys = useGruntOpenSys();
  const icons = useMemo(
    () =>
      appearance.uxLevel !== 0
        ? allIcons
        : allIcons.filter(
            ic =>
              ic.sys === openSys || ic.sys === req?.sys || Object.values(marksBySys.get(ic.sys) ?? {}).some(m => !!m.b),
          ),
    [allIcons, appearance.uxLevel, openSys, req, marksBySys],
  );

  // ── blink when bubbles / 'eyes' appear, blink then fade when they go (allianceMarkAnim.ts, 17 Oct 2026) ──
  const animIn = useMemo(() => {
    const items = new Map<string, MarkItem>();
    const parents = new Set<string>(nodeInternals.keys());
    marksBySys.forEach((marks, sys) => {
      for (const [id, m] of Object.entries(marks)) {
        if (m.b) items.set(`${sys}#b|${id}`, { kind: 'b', at: m.b, by: m.bb });
        for (const w of m.w ?? []) items.set(`${sys}#w|${id}|${w.id}`, { kind: 'w', w });
      }
    });
    return { items, parents };
  }, [marksBySys, nodeInternals]);
  const anim = useMarkAnim(animIn.items, animIn.parents);
  // structures that have something fading out (their icon position is still needed)
  const ghostStructs = useMemo(() => {
    const out = new Set<string>();
    anim.ghosts.forEach((_, k) => {
      const [sys, rest] = [k.slice(0, k.lastIndexOf('#')), k.slice(k.lastIndexOf('#') + 1)];
      out.add(`${sys}|${rest.split('|')[1]}`);
    });
    return out;
  }, [anim]);

  // ── where the icons are: measured from the page, turned into map coordinates ──
  // the letter icons SLIDE into place when the one structure icon opens (Grunt level), so the first
  // measurement catches them part of the way: measure again on every frame until the slide is over
  const [, setMeasureTick] = useState(0);
  const reqSys = req?.sys;
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = () => {
      setMeasureTick(t => t + 1);
      if (performance.now() - t0 < 400) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [openSys, reqSys, appearance.uxLevel]);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const flow = root?.closest('.react-flow');
    if (!root || !flow) return;
    const [tx, ty, zoom] = flowStore.getState().transform;
    const r = root.getBoundingClientRect();
    const out: IconPos[] = [];
    flow.querySelectorAll<HTMLElement>('[data-al-struct]').forEach(el => {
      const [sys, id] = (el.dataset.alStruct ?? '').split('|');
      if (!marksBySys.get(sys)?.[id] && !ghostStructs.has(`${sys}|${id}`)) return; // only icons that have something to draw
      const b = el.getBoundingClientRect();
      out.push({
        sys,
        id,
        x0: (b.left - r.left - tx) / zoom,
        y0: (b.top - r.top - ty) / zoom,
        x1: (b.right - r.left - tx) / zoom,
        y1: (b.bottom - r.top - ty) / zoom,
      });
    });
    const round = (v: number) => Math.round(v * 2) / 2;
    const key = (l: IconPos[]) =>
      l.map(i => `${i.sys}|${i.id}|${round(i.x0)}|${round(i.y0)}|${round(i.x1)}|${round(i.y1)}`).join(';');
    setIcons(prev => (key(prev) === key(out) ? prev : out));
  });

  // ── drawing ──
  const drawn = useMemo(() => {
    const k = (appearance.eyeSize / 100) * S;
    const boxes = [...nodeInternals.values()].map(n => boxOf(n, E)).filter(Boolean) as NonNullable<
      ReturnType<typeof boxOf>
    >[];
    const placed: Rect[] = [];
    const leads: Seg[] = [];
    const bubbles: JSX.Element[] = [];
    const eyes: JSX.Element[] = [];
    // ── group the watched structures of each system into GRIDS (17 Oct 2026) ──
    type Grid = { key: string; sys: string; ics: IconPos[]; ea: ReturnType<typeof gridEyeAnim> };
    const bySys = new Map<string, IconPos[]>();
    for (const ic of icons) bySys.set(ic.sys, [...(bySys.get(ic.sys) ?? []), ic]);
    const gridsBySys = new Map<string, Grid[]>();
    bySys.forEach((ics, sys) => {
      const part = (id: string) => ({ pre: `${sys}#w|${id}|`, cur: marksBySys.get(sys)?.[id]?.w ?? [] });
      // pilots there now AND just gone link a grid (so a fading pilot keeps it together while it fades)
      const watch: Record<string, Watcher[]> = {};
      ics.forEach(ic => (watch[ic.id] = eyeAnim(anim, part(ic.id).pre, part(ic.id).cur).list));
      const seen = new Set<string[]>();
      const list: Grid[] = [];
      structGrids(watch).forEach(ids => {
        if (seen.has(ids)) return;
        seen.add(ids);
        const gics = ics.filter(ic => ids.includes(ic.id)).sort((a, b) => a.x0 - b.x0);
        const ea = gridEyeAnim(
          anim,
          gics.map(ic => part(ic.id)),
        );
        if (ea.list.length) list.push({ key: `${sys}-${gics.map(ic => ic.id).join('+')}`, sys, ics: gics, ea });
      });
      if (list.length) gridsBySys.set(sys, list);
    });

    // bubbles: one per structure
    for (const ic of icons) {
      const mark = marksBySys.get(ic.sys)?.[ic.id] ?? {};
      const cx = (ic.x0 + ic.x1) / 2;
      const cy = (ic.y0 + ic.y1) / 2;
      const key = `${ic.sys}-${ic.id}`;
      const bGhost = anim.ghosts.get(`${ic.sys}#b|${ic.id}`);
      const bFresh = anim.fresh.get(`${ic.sys}#b|${ic.id}`);
      if (mark.b || bGhost) {
        const R = appearance.structBubbleSize * S; // Appearance → Bubbles → Structure bubble size
        const bCls = mark.b ? (bFresh ? classes.MarkNew : undefined) : classes.MarkGone;
        const by = bGhost?.data.kind === 'b' ? bGhost.data.by : undefined;
        bubbles.push(
          <circle
            key={`b-${key}-${bCls ? (bFresh ?? bGhost?.at) : ''}`}
            className={clsx(classes.Bubble, bCls, !mark.b && classes.MarkGoneHover)}
            data-al-tip={
              mark.b ? undefined : `<r>Bubble just removed</r>${by ? `\nWas reported by: <b>${by}</b>` : ''}`
            }
            cx={cx}
            cy={cy}
            r={R}
            strokeWidth={appearance.bubbleLine * S}
            strokeOpacity={1 - appearance.bubbleSeeThru / 100}
          />,
        );
      }
    }

    // eyes: one per grid
    gridsBySys.forEach((grids, sys) => {
      const own = boxOf(nodeInternals.get(sys), E) ?? undefined;
      const boxBottom = own ? own.cy + own.hh : Math.max(...grids.flatMap(g => g.ics.map(i => i.y1)));
      const iconOnly = appearance.eyeIconOnly === 1;
      // only ONE structure watched in this system: the eye finds its own free spot, like before
      const single = grids.length === 1 && grids[0].ics.length === 1;
      let spots = new Map<string, EyeSpot & { lx?: number; ly?: number }>();
      if (single) {
        const ic = grids[0].ics[0];
        const cx = (ic.x0 + ic.x1) / 2;
        const p = { x: cx, y: own ? boxBottom : ic.y1 }; // the dotted line starts on the box's bottom edge
        spots.set(
          grids[0].key,
          placeEye(grids[0].ea.list, p, { x: p.x, y: p.y + 1000 }, { x: p.x, y: p.y + 300 * S }, placed, leads, {
            boxes,
            own,
            segs: [],
            k,
            S,
            fs: appearance.eyeNameSize,
            iconOnly,
          }),
        );
      } else {
        const r = rowEyes(
          grids.map(g => ({ key: g.key, ics: g.ics, w: g.ea.list })),
          boxBottom,
          k,
          S,
          appearance.eyeNameSize,
          iconOnly,
        );
        spots = r.out;
        placed.push(r.rect);
      }

      for (const g of grids) {
        const e = spots.get(g.key);
        if (!e) continue;
        const ea = g.ea;
        const clipId = `al-seye-${g.key.replace(/[^A-Za-z0-9_-]/g, '_')}`;
        const eyePath = eyeShape(e.ex, e.ey);
        const sts = structures[sys] ?? [];
        const stName = (id: string) => {
          const st = sts.find(x => x.id === id);
          return st ? `${st.structure_type || 'Structure'}${st.name ? ` "${st.name}"` : ''}` : 'Structure';
        };
        const now = ea.list.filter(w => w.anim !== 'gone');
        const tip =
          ea.mode === 'gone'
            ? goneEyesTip(ea.gone)
            : `Watching: ${g.ics.map(ic => stName(ic.id)).join(', ')}\n'eyes': ${now
                .map(w => `<b>${watchLabel(w)}</b>`)
                .join(', ')}`;
        eyes.push(
          <g
            key={`w-${g.key}-${ea.mode === 'gone' || ea.mode === 'new' ? ea.stamp : ''}`}
            className={clsx(classes.Watch, {
              [classes.MarkGone]: ea.mode === 'gone',
              [classes.MarkNew]: ea.mode === 'new',
            })}
          >
            {g.ics.map((ic, i) => {
              const cx = (ic.x0 + ic.x1) / 2;
              let lx = e.lx;
              let ly = e.ly;
              if (lx === undefined || ly === undefined) {
                const ldx = e.ex - cx;
                const ldy = e.ey - ic.y1;
                const ll = Math.hypot(ldx, ldy) || 1;
                lx = e.ex - (ldx / ll) * 10 * k;
                ly = e.ey - (ldy / ll) * 8 * k;
              }
              // a structure that just joined the grid: only its line blinks in; one that left: its line fades
              const pm = ea.parts[i];
              const lineCls =
                pm === 'gone' && ea.mode !== 'gone'
                  ? classes.MarkGone
                  : pm === 'new' && ea.mode !== 'new'
                    ? classes.MarkNew
                    : undefined;
              return (
                <g key={`${ic.id}-${lineCls ? ea.stamp : ''}`} className={lineCls}>
                  <line className={classes.LeadUnder} x1={cx} y1={ic.y1} x2={lx} y2={ly} strokeWidth={2.6 * S} />
                  <line
                    className={classes.Lead}
                    x1={cx}
                    y1={ic.y1}
                    x2={lx}
                    y2={ly}
                    strokeWidth={2.6 * S}
                    strokeDasharray={`${6 * S} ${5 * S}`}
                  />
                </g>
              );
            })}
            <g
              className={clsx(classes.EyeTip, iconOnly && classes.EyeHover)}
              data-al-tip={tip}
              transform={`translate(${e.ex} ${e.ey}) scale(${k}) translate(${-e.ex} ${-e.ey})`}
            >
              <clipPath id={clipId}>
                <path d={eyePath} />
              </clipPath>
              {/* someone came or went but others stay: only the eye itself blinks */}
              <g key={ea.mode === 'mixed' ? ea.stamp : 0} className={clsx(ea.mode === 'mixed' && classes.MarkBlink)}>
                <path className={classes.EyeWhite} d={eyePath} />
                <g clipPath={`url(#${clipId})`}>
                  <circle className={classes.EyeIris} cx={e.ix} cy={e.iy} r={EYE_IRIS_R} />
                  <circle className={classes.EyePupil} cx={e.ix} cy={e.iy} r={EYE_PUPIL_R} />
                </g>
                <path className={classes.EyeRim} d={eyePath} />
              </g>
              <g className={classes.EyeNames}>
                <rect
                  className={classes.EyeBack}
                  x={e.ex - e.tw / 2 - 4}
                  y={e.ty0}
                  width={e.tw + 8}
                  height={e.TH}
                  rx={4}
                />
                {e.lines.map((l, i) => (
                  <text
                    key={`${i}|${l.t}|${l.anim ?? ''}`}
                    className={clsx(classes.EyeName, {
                      [classes.EyeMain]: l.main,
                      [classes.MarkGone]: l.anim === 'gone',
                      [classes.MarkNew]: l.anim === 'new',
                    })}
                    style={{ fontSize: `${appearance.eyeNameSize}px` }}
                    x={e.ex}
                    y={e.ty0 + 14 * e.fk + i * e.LH}
                    textAnchor="middle"
                  >
                    {l.t}
                  </text>
                ))}
              </g>
            </g>
          </g>,
        );
      }
    });
    return { bubbles, eyes };
  }, [icons, marksBySys, nodeInternals, appearance, E, S, anim, structures]);

  // ── saving: the whole labels text of one system ──
  const save = useCallback(
    (sys: string, marks: StructMarks) => {
      const n = nodeInternals.get(sys) as SysNode | undefined;
      if (!n) return;
      // bubbles and 'eyes' are never on the Undo list (16 Oct 2026) — they are taken off by hand,
      // or 'eyes' come off by themselves when the pilot leaves the system / logs off
      skipUndo(() =>
        outCommand({
          type: OutCommand.updateSystemLabels,
          data: { system_id: sys, value: setStructMarks(n.data?.labels, marks) },
        }),
      );
    },
    [nodeInternals, outCommand],
  );

  const myChars = useMemo(
    () =>
      (characters ?? [])
        .filter(ch => (userCharacters ?? []).includes(ch.eve_id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [characters, userCharacters],
  );
  syncComms(characters); // bug 71: comms names for the 'eyes'
  const mainName = useMemo(
    () => (characters ?? []).find(ch => ch.eve_id === mainCharacterEveId)?.name ?? '',
    [characters, mainCharacterEveId],
  );

  // marks of one system with one character taken off every structure (null = nothing changed)
  const without = (marks: StructMarks, charId: string): StructMarks | null => {
    let changed = false;
    const out: StructMarks = {};
    for (const [id, m] of Object.entries(marks)) {
      const w = (m.w ?? []).filter(x => x.id !== charId);
      if (w.length !== (m.w ?? []).length) changed = true;
      out[id] = { ...m, w };
    }
    return changed ? out : null;
  };

  const toggleWatch = useCallback(
    (sys: string, structId: string, charId: string) => {
      const ch = myChars.find(c => c.eve_id === charId);
      if (!ch) return;
      const marks = marksBySys.get(sys) ?? {};
      const already = (marks[structId]?.w ?? []).some(w => w.id === charId);
      if (!already && watcherGone(sys, ch)) return; // logged off, or in another system
      // several structures in ONE system are fine (they are then on one grid); other systems are dropped.
      // Everyone on a grid can see every structure on it (17 Oct 2026), so 'eyes' are added to the
      // WHOLE grid; taking a character off is for the one structure only.
      const here = { ...marks };
      const grids = structGrids(watchOfMarks(marks));
      if (already) {
        // taken off THIS structure only; the other structures of the grid keep their 'eyes'
        const m = here[structId];
        if (m) here[structId] = { ...m, w: (m.w ?? []).filter(w => w.id !== charId) };
      } else {
        dropWatcherFrom('ends', charId); // watching structures = not watching any hole
        dropWatcherFrom('gates', charId); // and not watching a gate on the region map
        const me: Watcher = { id: ch.eve_id, name: ch.name, at: new Date().toISOString() }; // bug 71: no main saved
        // the grid: this structure's grid, joined with any grid this character already watches here
        const members = new Set(grids.get(structId) ?? [structId]);
        for (const [sid, m] of Object.entries(marks))
          if ((m.w ?? []).some(w => w.id === charId)) (grids.get(sid) ?? [sid]).forEach(x => members.add(x));
        const all = new Map<string, Watcher>();
        members.forEach(sid => (marks[sid]?.w ?? []).forEach(w => !all.has(w.id) && all.set(w.id, w)));
        if (!all.has(me.id)) all.set(me.id, me);
        members.forEach(sid => {
          const m = here[sid] ?? {};
          const have = new Set((m.w ?? []).map(w => w.id));
          here[sid] = { ...m, w: [...(m.w ?? []), ...[...all.values()].filter(w => !have.has(w.id))] };
        });
        marksBySys.forEach((mk, s) => {
          if (s === sys) return;
          const left = without(mk, charId);
          if (left) save(s, left);
        });
      }
      save(sys, here);
    },
    [myChars, marksBySys, mainCharacterEveId, mainName, save],
  );

  // take a character off every structure in every system (used when it starts watching a hole)
  const dropEverywhere = useCallback(
    (charId: string) =>
      marksBySys.forEach((mk, s) => {
        const left = without(mk, charId);
        if (left) save(s, left);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marksBySys, save],
  );
  useEffect(() => {
    registerWatchDropper('structs', dropEverywhere);
    return () => registerWatchDropper('structs', null);
  }, [dropEverywhere]);

  const toggleBubble = useCallback(
    (sys: string, structId: string) => {
      const marks = { ...(marksBySys.get(sys) ?? {}) };
      const m = { ...(marks[structId] ?? {}) };
      if (m.b) {
        delete m.b;
        delete m.bb;
      } else {
        m.b = new Date().toISOString();
        m.bb = bubblerName(myChars, sys, mainCharacterEveId, mainName); // who marked it
      }
      marks[structId] = m;
      save(sys, marks);
    },
    [marksBySys, save, myChars, mainCharacterEveId, mainName],
  );

  // ── watchers that logged off or are seen in another system come off (checked in every open browser) ──
  const sentRef = useRef(new Set<string>());
  useEffect(() => {
    const byId = new Map((characters ?? []).map(ch => [ch.eve_id, ch]));
    marksBySys.forEach((marks, sys) => {
      let changed = false;
      const out: StructMarks = {};
      for (const [id, m] of Object.entries(marks)) {
        const w = (m.w ?? []).filter(x => !watcherGone(sys, byId.get(x.id)));
        if (w.length !== (m.w ?? []).length) changed = true;
        out[id] = { ...m, w };
      }
      if (!changed) return;
      const key = `${sys}|${(nodeInternals.get(sys) as SysNode | undefined)?.data?.labels ?? ''}`;
      if (sentRef.current.has(key)) return;
      sentRef.current.add(key);
      save(sys, out);
    });
  }, [characters, marksBySys, nodeInternals, save]);

  // ── the menu ──
  useEffect(() => setWatchOpen(false), [req]);
  useEffect(() => {
    if (!req) return;
    const down = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as globalThis.Node)) openStructMenu(null);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && openStructMenu(null);
    document.addEventListener('mousedown', down, true);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, [req]);

  // keep the menu inside the map
  useLayoutEffect(() => {
    const m = menuRef.current;
    const root = rootRef.current;
    if (!m || !root || !req) return;
    const r = root.getBoundingClientRect();
    m.style.left = `${Math.max(4, Math.min(req.clientX - r.left, root.clientWidth - m.offsetWidth - 6))}px`;
    m.style.top = `${Math.max(4, Math.min(req.clientY - r.top, root.clientHeight - m.offsetHeight - 6))}px`;
  });

  const reqStruct = req ? (structures[req.sys] ?? []).find(s => s.id === req.structId) : undefined;
  useEffect(() => {
    if (req && (!reqStruct || !nodeInternals.get(req.sys))) openStructMenu(null); // structure or system removed
  }, [req, reqStruct, nodeInternals]);

  const renderMenu = () => {
    if (!req || !reqStruct) return null;
    const { sys, structId } = req;
    const mark = marksBySys.get(sys)?.[structId] ?? {};
    const watching = mark.w ?? [];
    const bubOn = !!mark.b;
    const canBubble = bubOn || bubbleOk(getSystemStaticInfo(sys)?.system_class);
    const sysName = sysNameOf(nodeInternals.get(sys) as SysNode | undefined, sys);
    // "Remove from grid" (17 Oct 2026): only when this structure shares its eye with others
    const onGrid = (structGrids(watchOfMarks(marksBySys.get(sys) ?? {})).get(structId)?.length ?? 0) > 1;
    return (
      <div ref={menuRef} className={classes.Menu} style={{ left: 0, top: 0 }} onContextMenu={e => e.preventDefault()}>
        <div className={classes.MenuTitle}>
          {reqStruct.structure_type || 'Structure'}{' '}
          <span className={classes.MenuQuiet}>
            {reqStruct.name ? `"${reqStruct.name}" ` : ''}({sysName})
          </span>
        </div>
        {/* Bubbled first: most important (14 Oct 2026) */}
        {canBubble && (
          <>
            <button
              type="button"
              className={classes.MenuItem}
              title={bubOn ? `Bubbled since ${fmtTime(mark.b)}` : undefined}
              onClick={() => {
                openStructMenu(null);
                toggleBubble(sys, structId);
              }}
            >
              {bubOn ? 'Remove Bubble' : 'Report Bubble'}
            </button>
            <div className={classes.MenuSep} />
          </>
        )}
        <button
          type="button"
          className={clsx(classes.MenuItem, classes.MenuRow)}
          title="Pick which of your characters is watching this structure. Structures on the same grid share one 'eyes' icon: watching one of them means watching them all. A character can watch several structures in one system (but then no hole), and is taken off automatically when it logs off or is seen in another system."
          onClick={() => setWatchOpen(o => !o)}
        >
          <span>{"Add 'eyes'"}</span>
          <span className={classes.MenuQuiet}>
            {watching.length ? watching.map(watchLabel).join(', ') : ''} {watchOpen ? '▾' : '▸'}
          </span>
        </button>
        {watchOpen &&
          (myChars.length ? (
            <div className={classes.WatchList}>
              {myChars.map(ch => {
                const on = watching.some(w => w.id === ch.eve_id);
                const away = !on && watcherGone(sys, ch);
                return (
                  <button
                    key={ch.eve_id}
                    type="button"
                    disabled={away}
                    className={clsx(classes.WatchBtn, { [classes.WatchBtnOn]: on, [classes.WatchBtnAway]: away })}
                    title={
                      on
                        ? `Take ${ch.name} off this structure`
                        : away
                          ? `${ch.name} can't watch this structure: ${ch.online ? `not in ${sysName}` : 'logged off'}`
                          : `${ch.name} is watching this structure`
                    }
                    onClick={() => toggleWatch(sys, structId, ch.eve_id)}
                  >
                    {on ? '👁︎ ' : ''}
                    {ch.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={classes.MenuHint}>No characters of yours on this map.</div>
          ))}
        {onGrid && (
          <button
            type="button"
            className={classes.MenuItem}
            title="Added to the wrong grid by mistake? This takes all 'eyes' off this one structure. The other structures keep their shared 'eyes' icon."
            onClick={() => {
              openStructMenu(null);
              const marks = { ...(marksBySys.get(sys) ?? {}) };
              marks[structId] = { ...marks[structId], w: [] };
              save(sys, marks);
            }}
          >
            Remove from grid
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      className={clsx(classes.Root, showNames && classes.ShowNames)}
      style={req ? { zIndex: 6 } : undefined}
    >
      <svg className={classes.Svg}>
        <FollowMapG>
          {drawn.bubbles}
          {drawn.eyes}
        </FollowMapG>
      </svg>
      {renderMenu()}
    </div>
  );
};
