// Alliance Map theme — undo / redo for signatures (added / deleted / changed by this person).
// Each step remembers, for every signature it touched, how it was BEFORE and AFTER.
// Undo puts "before" back, redo puts "after" back — but only where the signature is still
// exactly as this person left it; anything someone else changed since is left alone.
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { pushUndo, UndoResult } from './allianceUndoStore';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sig = Record<string, any>;

type SigPayload = {
  system_id: string;
  added?: Sig[];
  updated?: Sig[];
  removed?: Sig[];
  deleteTimeout?: number;
};

/** one signature's change: null = the signature did not exist */
type SigChange = { eve_id: string; before: Sig | null; after: Sig | null };

const CONTENT_KEYS = ['kind', 'group', 'name', 'type', 'description', 'custom_info', 'temporary_name'];
const SEND_KEYS = [...CONTENT_KEYS, 'eve_id', 'character_eve_id'];

const norm = (v: unknown) => (v === undefined || v === null || v === '' ? null : v);
const sameContent = (a: Sig, b: Sig) => CONTENT_KEYS.every(k => norm(a[k]) === norm(b[k]));
const linkId = (s: Sig | null) => (s ? (s.linked_system?.solar_system_id ?? s.linked_system_id ?? null) : null);
/** is the signature (or its absence) in this state? */
const matches = (cur: Sig | undefined, state: Sig | null) => (state === null ? !cur : !!cur && sameContent(cur, state));

const toSend = (s: Sig) => {
  const out: Sig = {};
  SEND_KEYS.forEach(k => {
    if (s[k] !== undefined) out[k] = s[k];
  });
  return out;
};

const fetchSigs = async (raw: OutCommandHandler, systemId: string) => {
  const resp = await raw<{ signatures?: Sig[] }>({ type: OutCommand.getSignatures, data: { system_id: systemId } });
  const map = new Map<string, Sig>();
  (resp?.signatures ?? []).filter(s => !s.deleted).forEach(s => map.set(s.eve_id, s));
  return map;
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const makeLabel = (changes: SigChange[]) => {
  const added = changes.filter(c => !c.before);
  const removed = changes.filter(c => !c.after);
  const changed = changes.filter(c => c.before && c.after);
  const kinds = [added, removed, changed].filter(l => l.length > 0).length;
  if (kinds > 1) return 'pasted signatures';
  const list = added.length ? added : removed.length ? removed : changed;
  const verb = added.length ? 'added' : removed.length ? 'deleted' : 'changed';
  if (list.length === 1) return `${verb} signature ${list[0].eve_id}`;
  return `${verb} ${list.length} signatures`;
};

/** Move every signature in `changes` from its `from` state to its `to` state, where still possible. */
const applyChanges = async (
  raw: OutCommandHandler,
  systemId: string,
  changes: SigChange[],
  direction: 'undo' | 'redo',
): Promise<UndoResult> => {
  const current = await fetchSigs(raw, systemId);
  const toRemove: Sig[] = [];
  const toAdd: Sig[] = [];
  const toUpdate: Sig[] = [];
  const skippedIds: string[] = [];
  // links to other systems are put back with Wanderer's own "link signature to system",
  // which also refills the connection's ship size / lifetime / mass
  const relink: { eve_id: string; target: number | string }[] = [];
  let doneOrInPlace = 0;

  changes.forEach(c => {
    const from = direction === 'undo' ? c.after : c.before;
    const to = direction === 'undo' ? c.before : c.after;
    const cur = current.get(c.eve_id);

    if (matches(cur, to)) {
      doneOrInPlace++; // already as wanted (e.g. Wanderer's own 10-second undo brought it back)
      return;
    }
    if (!matches(cur, from)) {
      skippedIds.push(c.eve_id); // someone else changed it since
      return;
    }

    doneOrInPlace++;
    if (to === null) {
      toRemove.push(toSend(cur!));
    } else if (!cur) {
      // al_restore: a signature that is put back is not counted as scanned again
      toAdd.push({ ...toSend(to), al_restore: true });
      if (linkId(to) !== null) relink.push({ eve_id: c.eve_id, target: linkId(to) });
    } else {
      const back = toSend(to);
      if (linkId(to) !== linkId(cur)) {
        if (linkId(to) !== null) relink.push({ eve_id: c.eve_id, target: linkId(to) });
        else back.linked_system_id = null;
      }
      toUpdate.push(back);
    }
  });

  if (toRemove.length + toAdd.length + toUpdate.length > 0) {
    await raw({
      type: OutCommand.updateSignatures,
      data: { system_id: systemId, added: toAdd, updated: toUpdate, removed: toRemove, deleteTimeout: 0 },
    });
  }

  for (const r of relink) {
    try {
      await raw({
        type: OutCommand.linkSignatureToSystem,
        data: { signature_eve_id: r.eve_id, solar_system_source: systemId, solar_system_target: `${r.target}` },
      });
    } catch {
      // the system it led to may have been removed from the map since — the signature itself still changes
    }
  }

  if (skippedIds.length > 0) {
    return {
      applied: doneOrInPlace > 0,
      skipped: true,
      message:
        `Someone else changed ${plural(skippedIds.length, 'signature', 'signatures')} ${skippedIds.join(', ')} ` +
        `since — ${plural(skippedIds.length, 'it was', 'they were')} left as ${plural(skippedIds.length, 'it is', 'they are')}.`,
    };
  }
  return { applied: true };
};

/**
 * Sends a signature update and, if this person's update really changed something,
 * puts a step on their undo list. `raw` is the un-recorded command sender
 * (undo's and redo's own commands must never be recorded).
 */
export const recordSignatureUpdate = async <T>(
  raw: OutCommandHandler,
  data: SigPayload,
  send: () => Promise<T>,
): Promise<T> => {
  const systemId = data?.system_id;
  if (!systemId) return send();

  let before: Map<string, Sig> | null = null;
  try {
    before = await fetchSigs(raw, systemId);
  } catch {
    before = null; // can't record — still do the person's action
  }

  const result = await send();
  if (!before) return result;
  const b = before;

  const changes: SigChange[] = [];
  [...(data.added ?? []), ...(data.updated ?? [])].forEach(s => {
    const old = b.get(s.eve_id) ?? null;
    if (!old || !sameContent(old, s)) changes.push({ eve_id: s.eve_id, before: old, after: s });
  });
  (data.removed ?? []).forEach(s => {
    const old = b.get(s.eve_id);
    if (old) changes.push({ eve_id: s.eve_id, before: old, after: null });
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
