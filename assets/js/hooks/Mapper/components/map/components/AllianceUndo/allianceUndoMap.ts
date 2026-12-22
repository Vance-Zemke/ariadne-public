// Alliance Map theme — undo / redo for map actions (16 Oct 2026):
//   moving systems (only while "Undo includes moving systems" is ticked), adding / deleting systems,
//   adding / deleting connections, and changing a system's or connection's settings.
// Same rule as signatures: every step remembers BEFORE and AFTER; undo puts "before" back and redo puts
// "after" back, but only where the thing is still exactly as this person left it. Anything someone else
// changed since is left alone and the person is told.
// All commands sent from here use `raw` (the un-recorded sender), so undo/redo never record themselves.
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { emitMapEvent } from '@/hooks/Mapper/events';
import { SolarSystemRawType } from '@/hooks/Mapper/types/system';
import { SolarSystemConnection } from '@/hooks/Mapper/types/connection';
import { getAllianceAppearance } from '../../allianceAppearance';
import { getTopUndo, pushUndo, touchUndo, UndoEntry, UndoResult } from './allianceUndoStore';
import { parseStructMarks, setStructMarks } from '../AllianceStructures/allianceStructMarks';
import { parseRallyTarget, setRallyTarget } from '../AllianceRally/allianceRally';
import { parseSharedSeeks, setSharedSeeks } from '../AllianceWhSearch/allianceWhSearch';

type Sys = SolarSystemRawType;
type Conn = SolarSystemConnection;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sig = Record<string, any>;
type XY = { x: number; y: number };

/** a signature that leads from one system to another (put back with Wanderer's own "link signature") */
type Link = { sig: string; from: string; to: string };
/** everything needed to put systems / connections back */
type Snap = { systems: Sys[]; conns: Conn[]; links: Link[] };

// ── the map as this browser sees it (kept up to date by AllianceUndoButton) ──
let mapState: { systems: Sys[]; connections: Conn[] } = { systems: [], connections: [] };
const waiters = new Set<() => void>();

export const setUndoMapState = (systems: Sys[], connections: Conn[]) => {
  mapState = { systems, connections };
  waiters.forEach(w => w());
};

/** wait until the map shows a change (the server sends it back a moment after we ask) */
const waitFor = (pred: () => boolean, ms = 4000) =>
  new Promise<boolean>(resolve => {
    if (pred()) return resolve(true);
    const done = (v: boolean) => {
      clearTimeout(timer);
      waiters.delete(check);
      resolve(v);
    };
    const check = () => {
      if (pred()) done(true);
    };
    const timer = setTimeout(() => done(false), ms);
    waiters.add(check);
  });

// ── small helpers ──
const findSys = (id: string) => mapState.systems.find(s => s.id === `${id}`);
const connKey = (a: string, b: string) => [`${a}`, `${b}`].sort().join('|');
const findConn = (a: string, b: string) =>
  mapState.connections.find(c => connKey(c.source, c.target) === connKey(a, b));
const connsOf = (id: string) => mapState.connections.filter(c => c.source === id || c.target === id);

const sysName = (s: Sys | undefined, id?: string) =>
  (s && (s.temporary_name || s.name || s.system_static_info?.solar_system_name)) || (id ? `system ${id}` : 'a system');
const nameOf = (id: string, fallback?: Sys) => sysName(findSys(id) ?? fallback, id);
const connName = (a: string, b: string) => `connection ${nameOf(a)} – ${nameOf(b)}`;

const norm = (v: unknown) => (v === undefined || v === null || v === '' ? null : v);
const same = (a: unknown, b: unknown) => norm(a) === norm(b);
const samePos = (a: XY | undefined, b: XY | undefined) =>
  !!a && !!b && Math.abs(a.x - b.x) <= 1.5 && Math.abs(a.y - b.y) <= 1.5;

/** a command that never answers (e.g. the server choked on it) must not freeze Undo */
const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('no answer')), ms))]);

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const listWords = (w: string[]) => (w.length <= 1 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);

/** collects what a step did, then turns it into the result the buttons show */
class Report {
  done = 0;
  notes: string[] = [];
  ok(n = 1) {
    this.done += n;
  }
  skip(note: string) {
    this.notes.push(note);
  }
  result(): UndoResult {
    if (this.notes.length === 0) return { applied: true };
    return { applied: this.done > 0, skipped: true, message: this.notes.join(' ') };
  }
}

// a short log of what map undo did, readable in the browser (window.__alUndoLog) — to find problems
const dbg = (...args: unknown[]) => {
  try {
    const w = window as unknown as { __alUndoLog?: unknown[] };
    w.__alUndoLog = [...(w.__alUndoLog ?? []), [new Date().toISOString().slice(11, 23), ...args]].slice(-200);
  } catch {
    // ignore
  }
};
const connKeys = (list: Conn[]) => list.map(c => `${c.source}-${c.target}`);

// connections Undo is putting back: Wanderer's "select signature to link" window must not pop up for
// them (Undo links their signatures itself). Remembered for 15 seconds.
const restoredPairs = new Map<string, number>();
export const isUndoRestoredPair = (a: string | number, b: string | number) => {
  const t = restoredPairs.get(connKey(`${a}`, `${b}`));
  return t !== undefined && Date.now() - t < 15000;
};

const undoMovesOn = () => getAllianceAppearance().undoMoves !== 0;

// ── signature links between systems ──
const linkId = (s: Sig) => s.linked_system?.solar_system_id ?? s.linked_system_id ?? null;

const fetchLinks = async (raw: OutCommandHandler, conns: Conn[]): Promise<Link[]> => {
  const bySys = new Map<string, Sig[]>();
  const sigsOf = async (id: string) => {
    if (!bySys.has(id)) {
      try {
        const r = await raw<{ signatures?: Sig[] }>({ type: OutCommand.getSignatures, data: { system_id: id } });
        bySys.set(
          id,
          (r?.signatures ?? []).filter(s => !s.deleted),
        );
      } catch {
        bySys.set(id, []);
      }
    }
    return bySys.get(id)!;
  };
  const out: Link[] = [];
  for (const c of conns) {
    for (const [a, b] of [
      [c.source, c.target],
      [c.target, c.source],
    ]) {
      (await sigsOf(a)).forEach(s => {
        if (linkId(s) !== null && `${linkId(s)}` === `${b}`) out.push({ sig: s.eve_id, from: a, to: b });
      });
    }
  }
  return out;
};

// ── settings of a system / connection: which command changes which field ──
const SYS_CMD: Record<string, OutCommand> = {
  name: OutCommand.updateSystemName,
  temporary_name: OutCommand.updateSystemTemporaryName,
  description: OutCommand.updateSystemDescription,
  labels: OutCommand.updateSystemLabels,
  locked: OutCommand.updateSystemLocked,
  status: OutCommand.updateSystemStatus,
  tag: OutCommand.updateSystemTag,
};
const CONN_CMD: Record<string, OutCommand> = {
  time_status: OutCommand.updateConnectionTimeStatus,
  mass_status: OutCommand.updateConnectionMassStatus,
  ship_size_type: OutCommand.updateConnectionShipSizeType,
  type: OutCommand.updateConnectionType,
  custom_info: OutCommand.updateConnectionCustomInfo,
  locked: OutCommand.updateConnectionLocked, // last: a locked connection is set after its other settings
};
const SYS_FIELD_OF = Object.fromEntries(Object.entries(SYS_CMD).map(([f, c]) => [c, f])) as Record<string, string>;
const CONN_FIELD_OF = Object.fromEntries(
  Object.entries(CONN_CMD)
    .filter(([f]) => f !== 'custom_info') // bubbles / 'eyes' are not on the undo list
    .map(([f, c]) => [c, f]),
) as Record<string, string>;

const WORD: Record<string, string> = {
  name: 'name',
  temporary_name: 'temporary name',
  description: 'description',
  labels: 'labels',
  locked: 'lock',
  status: 'status',
  tag: 'tag',
  time_status: 'lifetime',
  mass_status: 'mass',
  ship_size_type: 'ship size',
  type: 'type',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const field = (o: any, f: string) => (o ? o[f] : undefined);

// a system's labels text also holds the structure bubbles / 'eyes', the rally target and a shared WH prediction
// search, which are NOT undoable:
// compare labels without them, and keep whatever is there now when putting labels back
const stripMarks = (labels: unknown) => {
  try {
    return setSharedSeeks(setRallyTarget(setStructMarks(labels as string | null, {}), null), []);
  } catch {
    return labels;
  }
};
const sameField = (f: string, a: unknown, b: unknown) =>
  f === 'labels' ? same(stripMarks(a), stripMarks(b)) : same(a, b);
const labelsKeepingMarks = (want: unknown, current: unknown) => {
  try {
    const cur = current as string | null;
    return setSharedSeeks(
      setRallyTarget(setStructMarks(want as string | null, parseStructMarks(cur)), parseRallyTarget(cur)),
      parseSharedSeeks(cur),
    );
  } catch {
    return want;
  }
};

const sendSysField = (raw: OutCommandHandler, id: string, f: string, v: unknown) =>
  raw({ type: SYS_CMD[f], data: { system_id: id, value: f === 'status' || f === 'locked' ? v : (v ?? '') } });
const sendConnField = (raw: OutCommandHandler, c: Conn, f: string, v: unknown) =>
  raw({ type: CONN_CMD[f], data: { source: c.source, target: c.target, value: v ?? null } });

// ════════════════════════════ putting things back / taking them away ════════════════════════════

/**
 * Make sure the map DRAWS these connections. The map's drawing keeps its own list of lines, separate from
 * the map data; when a system comes back, Wanderer can send some of its connections before the system box
 * is drawn, and those lines were lost from the drawing although the data had them (16 Oct 2026:
 * 5 connections, 3 drawn). Taking them out of the drawing and putting them back in fixes that.
 */
// set by AllianceUndoEdgeFixer (inside the map's drawing)
type EdgeFixer = (pairs: Set<string>, conns: Conn[]) => void;
let edgeFixer: EdgeFixer | null = null;
export const registerEdgeFixer = (fn: EdgeFixer | null) => {
  edgeFixer = fn;
};

const redrawConnections = (conns: Conn[]) => {
  const pairs = new Set(conns.map(c => connKey(c.source, c.target)));
  const list = mapState.connections.filter(c => pairs.has(connKey(c.source, c.target)));
  dbg('redraw', connKeys(list));
  if (edgeFixer) {
    // replaces every line between those systems (old, doubled or missing) with exactly one current line each
    edgeFixer(pairs, list);
    return;
  }
  if (list.length === 0) return;
  emitMapEvent({ name: Commands.removeConnections, data: list.map(c => c.id) });
  emitMapEvent({ name: Commands.addConnections, data: list });
};
const redrawSoon = (conns: Conn[]) => {
  redrawConnections(conns);
  setTimeout(() => redrawConnections(conns), 1500); // once more, after any late updates from the server
};

/** put connections back (with their lifetime / mass / size / bubbles / 'eyes' and signature links) */
const restoreConnections = async (raw: OutCommandHandler, conns: Conn[], links: Link[], rep: Report) => {
  const missing: Conn[] = [];
  conns.forEach(c => {
    if (findConn(c.source, c.target))
      rep.ok(); // already there
    else if (!findSys(c.source) || !findSys(c.target))
      rep.skip(`The ${connName(c.source, c.target)} could not come back: one end is no longer on the map.`);
    else missing.push(c);
  });
  dbg('restoreConnections', { want: connKeys(conns), missing: connKeys(missing), links });
  if (missing.length === 0) return;
  missing.forEach(c => restoredPairs.set(connKey(c.source, c.target), Date.now()));

  // one connection per message, so one that fails can't stop the others; then a second try for any
  // still missing (16 Oct 2026: a system with 5 connections came back with only 3)
  const pasteOne = (c: Conn) =>
    withTimeout(
      raw({
        type: OutCommand.manualPasteSystemsAndConnections,
        data: {
          systems: [],
          connections: [
            {
              source: c.source,
              target: c.target,
              type: c.type ?? undefined,
              time_status: c.time_status,
              mass_status: c.mass_status,
              ship_size_type: c.ship_size_type,
              // when its lifetime was last set, so "max time left" carries on where it was (17 Oct 2026)
              start_time: c.start_time ?? undefined,
              locked: false, // locked last, after the settings below
              al_quiet: true, // no "Select signature to link" pop-up in this pilot's other browsers
            },
          ],
        },
      }),
      5000,
    ).catch(e => console.warn('Alliance undo: putting back a connection failed', c.source, c.target, e));

  for (let attempt = 1; attempt <= 2; attempt++) {
    const todo = missing.filter(c => !findConn(c.source, c.target));
    if (todo.length === 0) break;
    if (attempt > 1)
      console.warn(
        'Alliance undo: connections still missing, trying again',
        todo.map(c => `${c.source}-${c.target}`),
      );
    for (const c of todo) await pasteOne(c);
    await waitFor(() => todo.every(c => findConn(c.source, c.target)), 4000);
    dbg('after paste try', attempt, { stillMissing: connKeys(todo.filter(c => !findConn(c.source, c.target))) });
  }

  // signature links (Wanderer's own "link signature to system")
  const keys = new Set(missing.map(c => connKey(c.source, c.target)));
  for (const l of links) {
    if (!keys.has(connKey(l.from, l.to))) continue;
    try {
      await raw({
        type: OutCommand.linkSignatureToSystem,
        data: { signature_eve_id: l.sig, solar_system_source: l.from, solar_system_target: l.to },
      });
    } catch {
      // the signature may have been deleted since — the connection still comes back
    }
  }

  // linking fills lifetime / mass / size in from the signature — put back exactly what it was
  for (const want of missing) {
    const cur = findConn(want.source, want.target);
    if (!cur) {
      rep.skip(`The ${connName(want.source, want.target)} could not be put back.`);
      continue;
    }
    rep.ok();
    for (const f of Object.keys(CONN_CMD)) {
      if (!same(field(cur, f), field(want, f))) await sendConnField(raw, cur, f, field(want, f));
    }
  }
  await waitFor(() =>
    missing.every(w => {
      const c = findConn(w.source, w.target);
      return !c || Object.keys(CONN_CMD).every(f => same(field(c, f), field(w, f)));
    }),
  );
};

/** put deleted systems back where they were, with their name / tag / status / labels, then their connections */
const restoreSystems = async (raw: OutCommandHandler, snap: Snap, rep: Report) => {
  const toAdd = snap.systems.filter(s => {
    if (!findSys(s.id)) return true;
    rep.skip(`${sysName(s)} was already back on the map — it was left as it is.`);
    return false;
  });

  if (toAdd.length > 0) {
    await raw({
      type: OutCommand.manualPasteSystemsAndConnections,
      data: {
        systems: toAdd.map(s => ({
          id: s.id,
          position: { x: Math.round(s.position.x), y: Math.round(s.position.y) },
          // Wanderer needs all six of these, even when empty
          name: s.name ?? null,
          description: s.description ?? null,
          labels: s.labels ?? null,
          status: s.status ?? null,
          tag: s.tag ?? null,
          temporary_name: s.temporary_name ?? null,
        })),
        connections: [],
      },
    });
    await waitFor(() => toAdd.every(s => findSys(s.id)));

    for (const want of toAdd) {
      const cur = findSys(want.id);
      if (!cur) {
        rep.skip(`${sysName(want)} could not be put back.`);
        continue;
      }
      rep.ok();
      // Wanderer clears some of these when a system comes back — set any that differ
      for (const f of ['name', 'temporary_name', 'description', 'labels', 'status', 'tag']) {
        if (f === 'name' && norm(want.name) === null) continue;
        if (!same(field(cur, f), field(want, f))) await sendSysField(raw, want.id, f, field(want, f));
      }
    }
  }

  await restoreConnections(raw, snap.conns, snap.links, rep);
  redrawSoon(snap.conns);
  const ids = new Set(snap.systems.map(s => s.id));
  setTimeout(
    () =>
      dbg('3 s after restore, map shows', {
        conns: connKeys(mapState.connections.filter(c => ids.has(c.source) || ids.has(c.target))),
      }),
    3000,
  );
};

/**
 * Take systems off the map, but only ones still as this person left them.
 * `expect.conns` = the connections each may have (any other connection = someone else's work, so leave it);
 * `expect.systems` = where each should be (if known).
 * Returns what was taken away, so it can be put back again.
 */
const removeSystems = async (
  raw: OutCommandHandler,
  ids: string[],
  expect: { conns: Conn[]; systems?: Sys[] },
  rep: Report,
): Promise<Snap> => {
  const allowed = new Set(expect.conns.map(c => connKey(c.source, c.target)));
  const del: Sys[] = [];
  ids.forEach(id => {
    const s = findSys(id);
    const was = expect.systems?.find(x => x.id === id);
    if (!s) return rep.ok(); // already gone
    if (s.locked) return rep.skip(`${sysName(s)} is locked now — it was left on the map.`);
    if (connsOf(id).some(c => !allowed.has(connKey(c.source, c.target))))
      return rep.skip(`${sysName(s)} has new connections since — it was left on the map.`);
    if (was && !samePos(s.position, was.position))
      return rep.skip(`Someone moved ${sysName(s)} since — it was left on the map.`);
    del.push(s);
  });
  if (del.length === 0) return { systems: [], conns: [], links: [] };

  const delIds = new Set(del.map(s => s.id));
  const conns = mapState.connections.filter(c => delIds.has(c.source) || delIds.has(c.target));
  const links = await fetchLinks(raw, conns);
  const snap: Snap = { systems: del.map(s => ({ ...s })), conns: conns.map(c => ({ ...c })), links };

  await raw({ type: OutCommand.deleteSystems, data: del.map(s => s.id) });
  await waitFor(() => del.every(s => !findSys(s.id)));
  del.forEach(s => (findSys(s.id) ? rep.skip(`${sysName(s)} could not be removed.`) : rep.ok()));
  return snap;
};

/** take one connection off the map (only if it isn't locked) */
const removeConnection = async (raw: OutCommandHandler, a: string, b: string, rep: Report): Promise<Snap> => {
  const cur = findConn(a, b);
  if (!cur) {
    rep.ok(); // already gone
    return { systems: [], conns: [], links: [] };
  }
  if (cur.locked) {
    rep.skip(`The ${connName(a, b)} is locked now — it was left on the map.`);
    return { systems: [], conns: [], links: [] };
  }
  const links = await fetchLinks(raw, [cur]);
  const snap: Snap = { systems: [], conns: [{ ...cur }], links };
  await raw({ type: OutCommand.manualDeleteConnection, data: { source: cur.source, target: cur.target } });
  await waitFor(() => !findConn(a, b));
  if (findConn(a, b)) rep.skip(`The ${connName(a, b)} could not be removed.`);
  else rep.ok();
  return snap;
};

// ════════════════════════════ recording this person's actions ════════════════════════════

type Send<T> = () => Promise<T>;

// ── moving systems ──
type Move = { id: string; before: XY; after: XY; name: string };

const applyMoves = async (raw: OutCommandHandler, moves: Move[], dir: 'undo' | 'redo'): Promise<UndoResult> => {
  const rep = new Report();
  const todo: { solar_system_id: string; position: XY }[] = [];
  const someoneElse: string[] = [];
  moves.forEach(m => {
    const from = dir === 'undo' ? m.after : m.before;
    const to = dir === 'undo' ? m.before : m.after;
    const cur = findSys(m.id);
    if (!cur) return rep.skip(`${m.name} is no longer on the map.`);
    if (samePos(cur.position, to)) return rep.ok();
    if (!samePos(cur.position, from)) return someoneElse.push(sysName(cur));
    todo.push({ solar_system_id: m.id, position: { x: Math.round(to.x), y: Math.round(to.y) } });
  });
  if (someoneElse.length)
    rep.skip(
      `Someone else moved ${listWords(someoneElse)} since — ${plural(someoneElse.length, 'it was', 'they were')} left where ${plural(someoneElse.length, 'it is', 'they are')}.`,
    );
  if (todo.length) {
    await raw({ type: OutCommand.updateSystemPositions, data: todo });
    await waitFor(() => todo.every(t => samePos(findSys(t.solar_system_id)?.position, t.position)));
    rep.ok(todo.length);
  }
  return rep.result();
};

const recordMoves = <T>(raw: OutCommandHandler, list: { solar_system_id: string; position: XY }[], send: Send<T>) => {
  if (!undoMovesOn()) return send();
  const moves: Move[] = [];
  (list ?? []).forEach(m => {
    const s = findSys(m.solar_system_id);
    if (s && m.position && !samePos(s.position, m.position))
      moves.push({
        id: s.id,
        before: { ...s.position },
        after: { x: m.position.x, y: m.position.y },
        name: sysName(s),
      });
  });
  const result = send();
  if (moves.length)
    pushUndo({
      label: moves.length === 1 ? `moved ${moves[0].name}` : `moved ${moves.length} systems`,
      undo: () => applyMoves(raw, moves, 'undo'),
      redo: () => applyMoves(raw, moves, 'redo'),
    });
  return result;
};

// ── adding a system ──
const recordAddSystem = <T>(raw: OutCommandHandler, data: { solar_system_id: number | string }, send: Send<T>) => {
  const id = `${data?.solar_system_id ?? ''}`;
  if (!id || findSys(id)) return send(); // already on the map: Wanderer does nothing
  const result = send();
  let snap: Snap | null = null;
  const entry = pushUndo({
    label: 'added a system',
    undo: async () => {
      const rep = new Report();
      if (!findSys(id)) await waitFor(() => !!findSys(id), 2000); // pressed very quickly after adding
      snap = await removeSystems(raw, [id], { conns: [] }, rep);
      return rep.result();
    },
    redo: async () => {
      const rep = new Report();
      if (snap) await restoreSystems(raw, snap, rep);
      return rep.result();
    },
  });
  // name the step once the new system shows on the map
  waitFor(() => !!findSys(id), 8000).then(ok => {
    if (!ok) return;
    entry.label = `added ${nameOf(id)}`;
    touchUndo();
  });
  return result;
};

// ── deleting systems ──
const recordDeleteSystems = async <T>(raw: OutCommandHandler, ids: string[], send: Send<T>): Promise<T> => {
  const systems = (ids ?? []).map(id => findSys(`${id}`)).filter((s): s is Sys => !!s && !s.locked); // locked ones aren't deleted
  if (systems.length === 0) return send();

  let snap: Snap | null = null;
  try {
    const delIds = new Set(systems.map(s => s.id));
    const conns = mapState.connections.filter(c => delIds.has(c.source) || delIds.has(c.target));
    snap = {
      systems: systems.map(s => ({ ...s })),
      conns: conns.map(c => ({ ...c })),
      links: await fetchLinks(raw, conns),
    };
  } catch {
    snap = null; // can't record — still do the person's action
  }

  const result = await send();
  if (!snap) return result;

  dbg('recorded delete', { systems: systems.map(s => s.id), conns: connKeys(snap.conns), links: snap.links });
  let cur: Snap = snap;
  pushUndo({
    label: systems.length === 1 ? `deleted ${sysName(systems[0])}` : `deleted ${systems.length} systems`,
    undo: async () => {
      const rep = new Report();
      await restoreSystems(raw, cur, rep);
      return rep.result();
    },
    redo: async () => {
      const rep = new Report();
      cur = await removeSystems(
        raw,
        cur.systems.map(s => s.id),
        { conns: cur.conns, systems: cur.systems },
        rep,
      );
      return rep.result();
    },
  });
  return result;
};

// ── adding a connection ──
const recordAddConnection = <T>(raw: OutCommandHandler, data: { source: string; target: string }, send: Send<T>) => {
  const a = `${data?.source ?? ''}`;
  const b = `${data?.target ?? ''}`;
  if (!a || !b || a === b || findConn(a, b)) return send();
  const label = `added ${connName(a, b)}`;
  const result = send();
  let snap: Snap | null = null;
  pushUndo({
    label,
    undo: async () => {
      const rep = new Report();
      if (!findConn(a, b)) await waitFor(() => !!findConn(a, b), 2000);
      snap = await removeConnection(raw, a, b, rep);
      return rep.result();
    },
    redo: async () => {
      const rep = new Report();
      if (snap) {
        await restoreConnections(raw, snap.conns, snap.links, rep);
        redrawSoon(snap.conns);
      }
      return rep.result();
    },
  });
  return result;
};

// ── deleting a connection ──
const recordDeleteConnection = async <T>(
  raw: OutCommandHandler,
  data: { source: string; target: string },
  send: Send<T>,
): Promise<T> => {
  const c = findConn(`${data?.source ?? ''}`, `${data?.target ?? ''}`);
  if (!c) return send();

  let snap: Snap | null = null;
  try {
    snap = { systems: [], conns: [{ ...c }], links: await fetchLinks(raw, [c]) };
  } catch {
    snap = null;
  }
  const label = `deleted ${connName(c.source, c.target)}`;
  const result = await send();
  if (!snap) return result;

  let cur: Snap = snap;
  pushUndo({
    label,
    undo: async () => {
      const rep = new Report();
      await restoreConnections(raw, cur.conns, cur.links, rep);
      redrawSoon(cur.conns);
      return rep.result();
    },
    redo: async () => {
      const rep = new Report();
      const got = await removeConnection(raw, c.source, c.target, rep);
      if (got.conns.length) cur = got;
      return rep.result();
    },
  });
  return result;
};

// ── changing a setting of a system or a connection ──
type FieldChange = { field: string; before: unknown; after: unknown };
type Target = { kind: 'sys'; id: string } | { kind: 'conn'; a: string; b: string };

const targetKey = (t: Target) => (t.kind === 'sys' ? `sys:${t.id}` : `conn:${connKey(t.a, t.b)}`);
const findTarget = (t: Target) => (t.kind === 'sys' ? findSys(t.id) : findConn(t.a, t.b));
const targetName = (t: Target) => (t.kind === 'sys' ? nameOf(t.id) : connName(t.a, t.b));

const fieldLabel = (t: Target, changes: FieldChange[]) => {
  if (changes.length === 1 && changes[0].field === 'locked')
    return `${changes[0].after ? 'locked' : 'unlocked'} ${targetName(t)}`;
  return `changed ${listWords(changes.map(c => WORD[c.field] ?? c.field))} of ${targetName(t)}`;
};

const applyFields = async (
  raw: OutCommandHandler,
  t: Target,
  changes: FieldChange[],
  dir: 'undo' | 'redo',
): Promise<UndoResult> => {
  const rep = new Report();
  const cur = findTarget(t);
  if (!cur) {
    rep.skip(
      `${t.kind === 'sys' ? nameOf(t.id) : `The ${connName(t.a, t.b)}`} is no longer on the map — nothing was changed.`,
    );
    return rep.result();
  }
  const sent: { field: string; to: unknown }[] = [];
  const someoneElse: string[] = [];
  // a locked connection / system: unlock first, lock last
  const ordered = [...changes].sort((x, y) => (x.field === 'locked' ? 1 : 0) - (y.field === 'locked' ? 1 : 0));
  for (const c of ordered) {
    const from = dir === 'undo' ? c.after : c.before;
    const to = dir === 'undo' ? c.before : c.after;
    const now = field(cur, c.field);
    if (sameField(c.field, now, to)) {
      rep.ok();
      continue;
    }
    if (!sameField(c.field, now, from)) {
      someoneElse.push(WORD[c.field] ?? c.field);
      continue;
    }
    const value = c.field === 'labels' ? labelsKeepingMarks(to, now) : to;
    if (t.kind === 'sys') await sendSysField(raw, t.id, c.field, value);
    else await sendConnField(raw, cur as Conn, c.field, value);
    sent.push({ field: c.field, to });
  }
  if (someoneElse.length)
    rep.skip(`Someone else changed the ${listWords(someoneElse)} of ${targetName(t)} since — left as it is.`);
  if (sent.length) {
    await waitFor(() => {
      const c = findTarget(t);
      return !!c && sent.every(s => sameField(s.field, field(c, s.field), s.to));
    });
    rep.ok(sent.length);
  }
  return rep.result();
};

// a quick run of changes to the same thing (e.g. the System settings window saves name, temporary name,
// description and labels one after another) becomes ONE undo step
let lastFields: { entry: UndoEntry; key: string; time: number; changes: FieldChange[]; t: Target } | null = null;
const MERGE_MS = 1500;

const recordField = <T>(raw: OutCommandHandler, t: Target, f: string, value: unknown, send: Send<T>) => {
  const cur = findTarget(t);
  if (!cur) return send();
  const before = norm(field(cur, f));
  const after = norm(value);
  if (sameField(f, before, after)) return send();
  const result = send();

  const key = targetKey(t);
  const now = Date.now();
  if (lastFields && lastFields.key === key && now - lastFields.time < MERGE_MS && getTopUndo() === lastFields.entry) {
    const had = lastFields.changes.find(c => c.field === f);
    if (had) had.after = after;
    else lastFields.changes.push({ field: f, before, after });
    lastFields.time = now;
    lastFields.entry.label = fieldLabel(t, lastFields.changes);
    touchUndo();
    return result;
  }

  const changes: FieldChange[] = [{ field: f, before, after }];
  const entry = pushUndo({
    label: fieldLabel(t, changes),
    undo: () => applyFields(raw, t, changes, 'undo'),
    redo: () => applyFields(raw, t, changes, 'redo'),
  });
  lastFields = { entry, key, time: now, changes, t };
  return result;
};

/**
 * If `event` is a map action that can be undone, record it and send it; otherwise return null
 * (the caller then just sends it).
 */
export const recordMapCommand = <T>(
  raw: OutCommandHandler,
  event: { type: OutCommand; data: unknown },
  send: Send<T>,
): Promise<T> | null => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = event.data as any;
  switch (event.type) {
    case OutCommand.updateSystemPosition:
      return recordMoves(raw, d ? [d] : [], send);
    case OutCommand.updateSystemPositions:
      return recordMoves(raw, Array.isArray(d) ? d : [], send);
    case OutCommand.manualAddSystem:
      return recordAddSystem(raw, d, send);
    case OutCommand.deleteSystems:
      return recordDeleteSystems(raw, Array.isArray(d) ? d.map((x: unknown) => `${x}`) : [], send);
    case OutCommand.manualAddConnection:
      return recordAddConnection(raw, d, send);
    case OutCommand.manualDeleteConnection:
      return recordDeleteConnection(raw, d, send);
  }
  if (SYS_FIELD_OF[event.type] && d?.system_id !== undefined)
    return recordField(raw, { kind: 'sys', id: `${d.system_id}` }, SYS_FIELD_OF[event.type], d.value, send);
  if (CONN_FIELD_OF[event.type] && d?.source !== undefined && d?.target !== undefined)
    return recordField(
      raw,
      { kind: 'conn', a: `${d.source}`, b: `${d.target}` },
      CONN_FIELD_OF[event.type],
      d.value,
      send,
    );
  return null;
};

// ── shared with the Map builder (17 Oct 2026): the same map view, waiting and redrawing Undo uses ──
export const getUndoMapState = () => mapState;
export const waitForMap = waitFor;
export const markRestoredPair = (a: string, b: string) => restoredPairs.set(connKey(`${a}`, `${b}`), Date.now());
export const redrawConnectionsSoon = redrawSoon;
