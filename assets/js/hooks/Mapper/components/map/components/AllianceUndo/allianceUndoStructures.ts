// Alliance Map theme — undo / redo for structures (added / edited / deleted by this person in the Structures window).
// Each step remembers, for every structure it touched, how it was BEFORE and AFTER.
// Undo puts "before" back, redo puts "after" back — but only where the structure is still exactly as
// this person left it; anything someone else changed since is left alone.
// The server gives a structure a NEW id every time it is added, so a structure put back by undo/redo
// gets a new id: `alias` remembers old id -> new id, so later steps still find it, and its bubble /
// 'eyes' / rally (saved on the system's labels under the old id) are moved over to the new id.
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import {
  mapServerStructure,
  statusesRequiringTimer,
  StructureStatus,
} from '@/hooks/Mapper/components/mapInterface/widgets/SystemStructures/helpers';
import { pushUndo, UndoResult } from './allianceUndoStore';
import { getUndoMapState } from './allianceUndoMap';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Struct = Record<string, any>;

type StructPayload = { system_id: string | number };

/** one structure's change: null = the structure did not exist. `id` = its id when the step was recorded */
type StructChange = { id: string; before: Struct | null; after: Struct | null };

const CONTENT_KEYS = [
  'structureTypeId',
  'structureType',
  'name',
  'notes',
  'ownerName',
  'ownerTicker',
  'ownerId',
  'status',
  'endTime',
];

/** old id -> new id, for structures put back by undo/redo (shared by every step) */
const alias = new Map<string, string>();
const resolve = (id: string) => {
  let cur = id;
  for (let i = 0; i < 50 && alias.has(cur); i++) cur = alias.get(cur)!;
  return cur;
};

const norm = (v: unknown) => (v === undefined || v === null || v === '' ? null : v);
const sameContent = (a: Struct, b: Struct) => CONTENT_KEYS.every(k => norm(a[k]) === norm(b[k]));
const matches = (cur: Struct | undefined, state: Struct | null) =>
  state === null ? !cur : !!cur && sameContent(cur, state);
const structKey = (s: Struct) => [s.structureTypeId ?? '', s.name ?? '', s.ownerName ?? ''].join('|');

/** what the server wants (camelCase, like the Structures window sends) */
const toSend = (s: Struct) => {
  const out: Struct = {};
  CONTENT_KEYS.forEach(k => {
    if (s[k] !== undefined && s[k] !== null) out[k] = s[k];
  });
  if (!statusesRequiringTimer.includes(s.status as StructureStatus)) out.endTime = '';
  if (out.endTime === undefined) out.endTime = '';
  return out;
};

/** a command that never answers (e.g. no tracked character) must not freeze Undo */
const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('no answer')), ms))]);

const toMap = (list: unknown) => {
  const map = new Map<string, Struct>();
  (Array.isArray(list) ? list : []).forEach(s => {
    const m = mapServerStructure(s) as Struct;
    map.set(`${m.id}`, m);
  });
  return map;
};

const fetchStructs = async (raw: OutCommandHandler, systemId: string) => {
  const resp = await withTimeout(
    raw<{ structures?: Struct[] }>({ type: OutCommand.getStructures, data: { system_id: systemId } }),
    10000,
  );
  return toMap(resp?.structures);
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const structName = (s: Struct | null) => {
  if (!s) return 'structure';
  const type = s.structureType || 'structure';
  return s.name ? `${type} "${s.name}"` : type;
};

const makeLabel = (changes: StructChange[]) => {
  const added = changes.filter(c => !c.before);
  const removed = changes.filter(c => !c.after);
  const changed = changes.filter(c => c.before && c.after);
  const kinds = [added, removed, changed].filter(l => l.length > 0).length;
  if (kinds > 1) return `changed ${changes.length} structures`;
  const list = added.length ? added : removed.length ? removed : changed;
  const verb = added.length ? 'added' : removed.length ? 'deleted' : 'changed';
  if (list.length === 1) return `${verb} structure ${structName(list[0].after ?? list[0].before)}`;
  return `${verb} ${list.length} structures`;
};

/** move bubbles / 'eyes' / rally saved on the system's labels from old structure ids to new ones */
const rekeyMarks = async (raw: OutCommandHandler, systemId: string, idMap: Map<string, string>) => {
  if (idMap.size === 0) return;
  const sys = getUndoMapState().systems.find(s => `${s.id}` === systemId);
  if (!sys?.labels) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let o: Record<string, any>;
  try {
    o = JSON.parse(sys.labels);
  } catch {
    return; // old plain-text labels: nothing saved per structure there
  }
  if (!o || typeof o !== 'object') return;
  let changed = false;
  if (o.alStruct && typeof o.alStruct === 'object') {
    o.alStruct = Object.fromEntries(
      Object.entries(o.alStruct as Record<string, unknown>).map(([k, v]) => {
        const nk = idMap.get(k) ?? k;
        if (nk !== k) changed = true;
        return [nk, v];
      }),
    );
  }
  const rally = o.alRally as { k?: string; id?: string } | undefined;
  if (rally && rally.k === 's' && rally.id && idMap.has(rally.id)) {
    o.alRally = { ...rally, id: idMap.get(rally.id) };
    changed = true;
  }
  if (!changed) return;
  if (!Array.isArray(o.labels)) o.labels = [];
  if (typeof o.customLabel !== 'string') o.customLabel = '';
  try {
    await withTimeout(
      raw({ type: OutCommand.updateSystemLabels, data: { system_id: systemId, value: JSON.stringify(o) } }),
      10000,
    );
  } catch {
    // the structure itself is back; only its bubble / 'eyes' could not be moved over
  }
};

/** Move every structure in `changes` from its `from` state to its `to` state, where still possible. */
const applyChanges = async (
  raw: OutCommandHandler,
  systemId: string,
  changes: StructChange[],
  direction: 'undo' | 'redo',
): Promise<UndoResult> => {
  let current: Map<string, Struct>;
  try {
    current = await fetchStructs(raw, systemId);
  } catch {
    return { applied: false, message: 'Could not read the structures of this system — nothing was changed.' };
  }

  const added: Struct[] = [];
  const addedFor: StructChange[] = [];
  const updated: Struct[] = [];
  const updatedFor: StructChange[] = [];
  const removed: Struct[] = [];
  const skipped: StructChange[] = [];
  let doneOrInPlace = 0;

  changes.forEach(c => {
    const from = direction === 'undo' ? c.after : c.before;
    const to = direction === 'undo' ? c.before : c.after;
    const cur = current.get(resolve(c.id));

    if (matches(cur, to)) {
      doneOrInPlace++; // already as wanted
      return;
    }
    if (!matches(cur, from)) {
      skipped.push(c); // someone else changed it since
      return;
    }

    doneOrInPlace++;
    if (to === null) {
      removed.push({ id: cur!.id });
    } else if (!cur) {
      added.push(toSend(to));
      addedFor.push(c);
    } else {
      updated.push({ ...toSend(to), id: cur.id });
      updatedFor.push(c);
    }
  });

  if (added.length + updated.length + removed.length > 0) {
    let reply: { structures?: Struct[] } | null = null;
    try {
      reply = await withTimeout(
        raw<{ structures?: Struct[] }>({
          type: OutCommand.updateStructures,
          data: { system_id: systemId, added, updated, removed },
        }),
        10000,
      );
    } catch {
      reply = null;
    }
    if (!reply?.structures) {
      return {
        applied: false,
        message: 'The structures could not be changed (are you logged in with a tracked character?).',
      };
    }
    const after = toMap(reply.structures);

    // structures put back get a NEW id from the server: find them by type + name + owner
    const fresh = [...after.values()].filter(n => !current.has(`${n.id}`));
    const idMap = new Map<string, string>();
    addedFor.forEach((c, i) => {
      const at = fresh.findIndex(n => structKey(n) === structKey(added[i]));
      if (at < 0) return;
      const n = fresh.splice(at, 1)[0];
      const oldId = resolve(c.id);
      const newId = `${n.id}`;
      if (oldId !== newId) {
        alias.set(oldId, newId);
        idMap.set(oldId, newId);
      }
      // remember the server's own version (e.g. its time format) so the next undo/redo recognises it
      if (direction === 'undo') c.before = n;
      else c.after = n;
    });
    updatedFor.forEach(c => {
      const n = after.get(resolve(c.id));
      if (!n) return;
      if (direction === 'undo') c.before = n;
      else c.after = n;
    });

    await rekeyMarks(raw, systemId, idMap);
  }

  if (skipped.length > 0) {
    const names = skipped.map(c => structName(c.after ?? c.before)).join(', ');
    return {
      applied: doneOrInPlace > 0,
      skipped: true,
      message:
        `Someone else changed ${plural(skipped.length, 'structure', 'structures')} ${names} since — ` +
        `${plural(skipped.length, 'it was', 'they were')} left as ${plural(skipped.length, 'it is', 'they are')}.`,
    };
  }
  return { applied: true };
};

/**
 * Sends a structure update (from the Structures window) and, if it really changed something,
 * puts a step on this person's undo list. `raw` is the un-recorded command sender
 * (undo's and redo's own commands must never be recorded).
 * The step is worked out by comparing the system's structures before and after (from the server's reply),
 * because the server gives added structures their own new ids.
 */
export const recordStructureUpdate = async <T>(
  raw: OutCommandHandler,
  data: StructPayload,
  send: () => Promise<T>,
): Promise<T> => {
  const systemId = data?.system_id !== undefined && data?.system_id !== null ? `${data.system_id}` : '';
  if (!systemId) return send();

  let before: Map<string, Struct> | null = null;
  try {
    before = await fetchStructs(raw, systemId);
  } catch {
    before = null; // can't record — still do the person's action
  }

  const result = await send();
  if (!before) return result;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const replyList = (result as any)?.structures;
  if (!Array.isArray(replyList)) return result;
  const after = toMap(replyList);

  const changes: StructChange[] = [];
  before.forEach((b, id) => {
    const a = after.get(id);
    if (!a) changes.push({ id, before: b, after: null });
    else if (!sameContent(a, b)) changes.push({ id, before: b, after: a });
  });
  after.forEach((a, id) => {
    if (!before!.has(id)) changes.push({ id, before: null, after: a });
  });

  if (changes.length === 0) return result;

  pushUndo({
    label: makeLabel(changes),
    systemId,
    undo: () => applyChanges(raw, systemId, changes, 'undo'),
    redo: () => applyChanges(raw, systemId, changes, 'redo'),
  });

  return result;
};
