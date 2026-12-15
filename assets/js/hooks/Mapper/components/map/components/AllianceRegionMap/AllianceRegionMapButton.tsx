// Alliance Map theme — bug 24 (31 Oct 2026): a "Region map" button at the top of the wormhole map, so you
// don't have to right-click a k-space system to get there. Alliance themes only. Sits left of Undo / Redo.
// Where it opens (31 Oct 2026):
//  1. your main pilot's system, if he is online in k-space (a system with a region map)
//  2. else, every time, a drop-down list under the button: first "On the wormhole map" = every k-space system
//     joined to Home by wormhole connections (a thin line runs from each row to its box on the map; hovering a row
//     makes it stand out; picking one = the normal gate jump into the region map), then "All regions" + typing to
//     search, like the region map's own
// (A "last place opened" memory was tried first and dropped — just the list each time.)
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { noteMapBtnPos } from './allianceMapBtnPos';
import { BACK_BTN, backBtnLook, backToRegionLeft, longestRegionName, useRegionLeft } from './allianceRegionBack';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { ConnectionType } from '@/hooks/Mapper/types/connection';
import { isAllianceHome } from '../../allianceHome';
import { KspaceData, kspaceDataNow, loadKspaceData, secShown, HIDDEN_REGIONS } from './allianceKspaceData';
import {
  getFollowOn,
  openRegionMap,
  openRegionMapPicked,
  saveWhViewNow,
  requestWhPing,
  setFollowWhoId,
  setWhPilotPick,
  startRegionJump,
} from './allianceRegionStore';
import { THERA_ID, TURNUR_ID, hubName } from './allianceRegionPublic';
import { hubStartId } from './allianceHubView';
import classes from './AllianceRegionMap.module.scss';
import { setOverviewKind } from '../AllianceOverview/allianceOverview';

const BTN =
  'flex items-center gap-1.5 h-7 px-2.5 border border-[#b4c5ff] bg-[#8aa7ff] text-[#0b1026] text-[13px] font-semibold rounded hover:bg-[#a3baff] cursor-pointer';
const HEAD = 'px-[10px] pt-[6px] pb-[2px] text-[11px] font-bold uppercase tracking-wide text-stone-500';

type Hit = { kind: 'back' | 'chain' | 'hub' | 'region' | 'system'; id: string; name: string; sub: string };
type Line = { id: string; x1: number; y1: number; x2: number; y2: number; box: DOMRect };

// a k-space system that has a region map
const hasRegionMap = (data: KspaceData, id: string | null | undefined) => {
  if (!id) return false;
  const info = data.systems[id];
  return !!info && !!data.layouts[String(info[2])];
};

// a region: its system nearest the middle (same as the region map's search box)
const middleOf = (data: KspaceData, regionId: string) => {
  const layout = data.layouts[regionId];
  if (!layout) return null;
  const inside = Object.keys(layout).filter(id => String(data.systems[id]?.[2]) === regionId);
  if (!inside.length) return null;
  const xs = inside.map(id => layout[id][0]);
  const ys = inside.map(id => layout[id][1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const my = (Math.min(...ys) + Math.max(...ys)) / 2;
  return inside.reduce((b, id) =>
    Math.hypot(layout[id][0] - mx, layout[id][1] - my) < Math.hypot(layout[b][0] - mx, layout[b][1] - my) ? id : b,
  );
};

// where a line from (x, y) towards the box centre meets the box edge
const edgePoint = (x: number, y: number, b: DOMRect) => {
  const cx = b.left + b.width / 2;
  const cy = b.top + b.height / 2;
  const dx = x - cx;
  const dy = y - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const s = Math.min(dx ? b.width / 2 / Math.abs(dx) : Infinity, dy ? b.height / 2 / Math.abs(dy) : Infinity);
  return { x: cx + dx * s, y: cy + dy * s };
};

// the system's box on the wormhole map (React Flow node; our card inside it if there is one)
const boxOnMap = (id: string) => {
  const node = document.querySelector(`.react-flow__node[data-id="${id}"]`);
  if (!node) return null;
  const card = node.firstElementChild ?? node;
  const r = card.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : node.getBoundingClientRect();
};

export const AllianceRegionMapButton = () => {
  const {
    data: { systems, connections, characters, userCharacters, mainCharacterEveId },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  // 10 Dec 2026: note where the button is on the screen, for the region map's "Back to wormhole map" button
  const posRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const note = () => noteMapBtnPos(posRef.current?.getBoundingClientRect());
    note();
    const t = setInterval(note, 1000);
    window.addEventListener('resize', note);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', note);
    };
  }, [isAlliance]);
  const isDark = interfaceSettings.theme === AvailableThemes.allianceDark;

  // bug 59 (2 Nov 2026): pilot portrait clicked while on the wormhole map. Follow me ticked = that pilot is
  // followed from now on. In k-space: the region map opens on his system (gate jump, or straight with Smooth
  // movement off). In a wormhole: a crosshair on his card, the map only nudged to bring it on screen, never zoomed.
  useEffect(() => {
    if (!isAlliance) return;
    setWhPilotPick((eveId, sys) => {
      if (getFollowOn()) setFollowWhoId(eveId);
      if (Number(sys) < 31000000) startRegionJump(sys);
      else requestWhPing(sys);
    });
    return () => setWhPilotPick(null);
  }, [isAlliance]);

  const [data, setData] = useState<KspaceData | null>(null);
  // 13 Dec 2026: "Back" = the region map that was on screen when the region map was last closed
  const left = useRegionLeft();
  const leftData = data ?? kspaceDataNow();
  const leftName = left ? (left.hub ? hubName(left.hub) : (leftData?.regions[left.region] ?? '')) : '';
  const [searchOn, setSearchOn] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [cut, setCut] = useState<DOMRect | null>(null); // bug 32: the list's area, kept free of lines
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());

  // step 1: the main pilot (or, with no main pilot set, the first of your own pilots), online, in k-space
  const pilotSystem = (d: KspaceData) => {
    const mine = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    const c = mine.find(x => x.eve_id === mainCharacterEveId) ?? (mainCharacterEveId ? undefined : mine[0]);
    const id = c ? String(c.location?.solar_system_id) : null;
    return hasRegionMap(d, id) ? id : null;
  };

  const closeSearch = () => {
    setSearchOn(false);
    setQ('');
    setHi(0);
  };

  const onClick = async () => {
    setOverviewKind(''); // the "High level overview" ends as soon as the button is clicked
    if (searchOn) {
      closeSearch();
      return;
    }
    let d: KspaceData;
    try {
      d = data ?? (await loadKspaceData());
    } catch {
      return;
    }
    if (!data) setData(d);
    const id = pilotSystem(d);
    if (id) {
      startRegionJump(id); // glides in if that system is on the wormhole map, else straight there
      return;
    }
    setSearchOn(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  // every k-space system on our wormhole map
  // 31 Oct 2026: only k-space systems joined to Home by an unbroken run of WORMHOLE connections — not the
  // locked side systems (friends' holes, Pochven, bases). The walk goes on only through wormhole systems
  // (ids 31…), so it stops at each k-space (or Pochven) system. No Home = nothing in this part.
  const onMap = useMemo(() => {
    if (!data) return [];
    const home = (systems ?? []).find(s => isAllianceHome(s.labels, s.status));
    if (!home) return [];
    const next = new Map<string, string[]>();
    (connections ?? [])
      .filter(c => c.type === ConnectionType.wormhole)
      .forEach(c => {
        next.set(c.source, [...(next.get(c.source) ?? []), c.target]);
        next.set(c.target, [...(next.get(c.target) ?? []), c.source]);
      });
    const isWh = (id: string) => id.startsWith('31');
    const start = String(home.id);
    const seen = new Set([start]);
    const found: string[] = [];
    let ring = [start];
    while (ring.length) {
      const nextRing: string[] = [];
      ring.forEach(id => {
        if (id !== start && !isWh(id)) {
          if (hasRegionMap(data, id)) found.push(id);
          return; // k-space: don't walk on from here
        }
        (next.get(id) ?? []).forEach(n => {
          if (!seen.has(n)) {
            seen.add(n);
            nextRing.push(n);
          }
        });
      });
      ring = nextRing;
    }
    return found
      .map(id => ({ id, name: data.systems[id][0], sec: data.systems[id][1], region: data.systems[id][2] }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [systems, connections, data]);

  const searchLists = useMemo(() => {
    if (!data) return null;
    const regions = Object.keys(data.layouts)
      .filter(id => data.regions[id] && !HIDDEN_REGIONS.has(id))
      .map(id => ({ id, name: data.regions[id] }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const sys = Object.keys(data.systems)
      .filter(id => data.layouts[String(data.systems[id][2])] && !HIDDEN_REGIONS.has(String(data.systems[id][2])))
      .map(id => ({ id, name: data.systems[id][0], sec: data.systems[id][1], region: data.systems[id][2] }));
    return { regions, systems: sys };
  }, [data]);

  const hits = useMemo((): Hit[] => {
    if (!searchLists || !data) return [];
    const ql = q.trim().toLowerCase();
    const rank = (name: string) => (name.toLowerCase().startsWith(ql) ? 0 : 1);
    const subOf = (region: number, sec: number) => `${data.regions[String(region)] ?? ''} ${secShown(sec).toFixed(1)}`;
    const chain = onMap
      .filter(
        x =>
          !ql || x.name.toLowerCase().includes(ql) || (data.regions[String(x.region)] ?? '').toLowerCase().includes(ql),
      )
      .map(x => ({ kind: 'chain' as const, id: x.id, name: x.name, sub: subOf(x.region, x.sec) }));
    const regions = searchLists.regions
      .filter(r => !ql || r.name.toLowerCase().includes(ql))
      .sort((a, b) => rank(a.name) - rank(b.name))
      .map(r => ({ kind: 'region' as const, id: r.id, name: r.name, sub: 'region' }));
    // bug 19 (1 Nov 2026): the Thera and Turnur views of the region map
    const hubs = [THERA_ID, TURNUR_ID]
      .map(id => ({ kind: 'hub' as const, id, name: hubName(id), sub: 'public wormholes (EVE Scout)' }))
      .filter(h => !ql || h.name.toLowerCase().includes(ql));
    // the region map looked at last is the first row
    const back = left && leftName ? [{ kind: 'back' as const, id: left.region, name: leftName, sub: 'region' }] : [];
    // 13 Dec 2026: Thera and Turnur stand among the regions by their names, no longer first
    const places = [...regions, ...hubs].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
    if (!ql) return [...back, ...chain, ...places];
    const sys = searchLists.systems
      .filter(x => x.name.toLowerCase().includes(ql))
      .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
      .slice(0, 30)
      .map(x => ({ kind: 'system' as const, id: x.id, name: x.name, sub: `system, ${subOf(x.region, x.sec)}` }));
    return [...chain, ...[...places, ...sys].slice(0, 40)];
  }, [q, searchLists, data, onMap, left, leftName]);

  const chainIds = useMemo(() => hits.filter(h => h.kind === 'chain').map(h => h.id), [hits]);
  const hiId = hits[hi]?.kind === 'chain' ? hits[hi].id : null;

  // the lines from each "On the wormhole map" row to its box: measured every frame while the list is open
  useEffect(() => {
    if (!searchOn || !chainIds.length) {
      setLines([]);
      return;
    }
    let raf = 0;
    let lastKey = '';
    const step = () => {
      const next: Line[] = [];
      const lr = listRef.current?.getBoundingClientRect() ?? null;
      chainIds.forEach(id => {
        const row = rowRefs.current.get(id);
        const box = boxOnMap(id);
        if (!row || !box) return;
        const r = row.getBoundingClientRect();
        // bug 33: a row scrolled out of the list's view gets no line
        if (lr && (r.top + r.height / 2 < lr.top || r.top + r.height / 2 > lr.bottom)) return;
        const right = box.left + box.width / 2 > r.left + r.width / 2;
        const x1 = right ? r.right : r.left;
        const y1 = r.top + r.height / 2;
        const p = edgePoint(x1, y1, box);
        next.push({ id, x1, y1, x2: p.x, y2: p.y, box });
      });
      const key =
        next.map(l => [l.x1, l.y1, l.x2, l.y2].map(Math.round).join(',')).join(';') +
        (lr ? `|${[lr.left, lr.top, lr.width, lr.height].map(Math.round).join(',')}` : '');
      if (key !== lastKey) {
        lastKey = key;
        setLines(next);
        setCut(lr);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [searchOn, chainIds]);

  const pick = (h: Hit) => {
    closeSearch();
    if (!data) return;
    if (h.kind === 'back') {
      backToRegionLeft();
      return;
    }
    if (h.kind === 'chain') {
      startRegionJump(h.id); // the normal gate jump: glide + zoom into that box, then the region map
      return;
    }
    if (h.kind === 'hub') {
      saveWhViewNow();
      openRegionMap(hubStartId(h.id));
      return;
    }
    const id = h.kind === 'system' ? h.id : middleOf(data, h.id);
    if (id) openRegionMapPicked(id, h.kind === 'region'); // bug 127: like the region map's own search box
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation(); // keys typed here never reach the map (Undo's Ctrl+Z etc.)
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi(h => Math.min(h + 1, Math.max(hits.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hits[hi]) pick(hits[hi]);
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  };

  if (!isAlliance) return null;

  const firstChain = hits.findIndex(h => h.kind === 'chain');
  const firstOther = hits.findIndex(h => h.kind !== 'chain' && h.kind !== 'back');
  const lineCol = isDark ? '#8b949e' : '#6e7781';

  return (
    <span className="relative mr-16">
      {left && leftName && (
        // takes no room in the row (the other buttons stay where they are); small, just left of "Region map"
        <button
          type="button"
          onClick={() => {
            closeSearch();
            backToRegionLeft();
          }}
          className={clsx(BACK_BTN, backBtnLook(isDark))}
          style={{ position: 'absolute', right: 'calc(100% + 6px)', top: 0 }}
        >
          <i className="pi pi-arrow-left text-[12px]" />
          <span className="inline-grid text-left">
            <span className="invisible col-start-1 row-start-1">Back to {longestRegionName(leftData?.regions)}</span>
            <span className="col-start-1 row-start-1">Back to {leftName}</span>
          </span>
        </button>
      )}
      <button
        ref={posRef}
        type="button"
        onClick={onClick}
        className={BTN}
        data-al-tip={'Region maps (Also will open on your main character if they are in K-space)'}
      >
        <i className="pi pi-map text-[12px]" />
        <span>Region maps</span>
      </button>
      {searchOn && (
        // bug 30 + 31: floats under the button (position set inline — the .Search class's own "relative" won the
        // fight with Tailwind's "absolute", so the box took room in the row and moved the button)
        <span className={classes.Search} style={{ position: 'absolute', left: 0, top: 'calc(100% + 4px)' }}>
          <input
            ref={inputRef}
            className={clsx(classes.SearchInput, classes.SearchGold)}
            placeholder="Go to region or system…"
            value={q}
            onChange={e => {
              setQ(e.target.value);
              setHi(0);
            }}
            onBlur={closeSearch}
            onKeyDown={onKey}
            data-al-tip={'Pick a k-space system on the map, or type a region or system name'}
          />
          {hits.length > 0 && (
            <div ref={listRef} className={classes.SearchList}>
              {hits.map((h, i) => (
                <div key={`${h.kind}${h.id}`}>
                  {i === 0 && h.kind === 'back' && <div className={HEAD}>Last visited</div>}
                  {i === firstChain && <div className={HEAD}>On the wormhole map</div>}
                  {i === firstOther && (
                    <div className={HEAD}>{q.trim() ? 'All regions and systems' : 'All regions'}</div>
                  )}
                  <div
                    ref={el => {
                      if (h.kind !== 'chain') return;
                      if (el) rowRefs.current.set(h.id, el);
                      else rowRefs.current.delete(h.id);
                    }}
                    className={clsx(classes.SearchItem, i === hi && classes.SearchItemOn)}
                    onMouseDown={e => {
                      e.preventDefault(); // keep the box focused until the pick is done
                      pick(h);
                    }}
                    onMouseEnter={() => setHi(i)}
                  >
                    <span>{h.name}</span>
                    <span className={classes.SearchKind}>{h.sub}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </span>
      )}
      {searchOn &&
        lines.length > 0 &&
        createPortal(
          <svg className="fixed inset-0 w-full h-full pointer-events-none z-[49]">
            {/* bug 32: nothing is drawn over the list */}
            <defs>
              <mask id="alRegionBtnMask" maskUnits="userSpaceOnUse">
                <rect x={-1e6} y={-1e6} width={2e6} height={2e6} fill="white" />
                {cut && (
                  <rect
                    x={cut.left - 1}
                    y={cut.top - 1}
                    width={cut.width + 2}
                    height={cut.height + 2}
                    rx={6}
                    fill="black"
                  />
                )}
              </mask>
            </defs>
            <g mask="url(#alRegionBtnMask)">
              {lines.map(l => {
                const on = l.id === hiId;
                return (
                  <g key={l.id}>
                    <line
                      x1={l.x1}
                      y1={l.y1}
                      x2={l.x2}
                      y2={l.y2}
                      stroke={on ? '#8b5cf6' : lineCol}
                      strokeWidth={on ? 2.5 : 1.2}
                      strokeDasharray={on ? undefined : '4 3'}
                      opacity={on ? 1 : 0.8}
                    />
                    {on && (
                      <rect
                        x={l.box.left - 3}
                        y={l.box.top - 3}
                        width={l.box.width + 6}
                        height={l.box.height + 6}
                        rx={5}
                        fill="none"
                        stroke="#8b5cf6"
                        strokeWidth={3}
                      />
                    )}
                  </g>
                );
              })}
            </g>
          </svg>,
          document.body,
        )}
    </span>
  );
};
