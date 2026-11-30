// Alliance Map theme — personal undo / redo lists.
// Per browser tab, forgotten on reload, only this person's own actions, up to MAX_STEPS.
import { useSyncExternalStore } from 'react';

export type UndoResult = {
  /** true when at least part of the step was carried out (or was already in place) */
  applied: boolean;
  /** shown to the person when some or all of the step was skipped */
  message?: string;
  /** true when some or all of it was skipped because someone else changed it since */
  skipped?: boolean;
};

export type UndoEntry = {
  id: number;
  /** what the step was, in plain words, e.g. "deleted signature ABC-123" */
  label: string;
  /** map system id (= solar system id) the action happened in, if any — used to name the system */
  systemId?: string;
  undo: () => Promise<UndoResult>;
  redo: () => Promise<UndoResult>;
};

type Lists = { undo: UndoEntry[]; redo: UndoEntry[] };

const MAX_STEPS = 30;

let lists: Lists = { undo: [], redo: [] };
let nextId = 1;
const listeners = new Set<() => void>();
let chain: Promise<unknown> = Promise.resolve();

const emit = () => listeners.forEach(l => l());

/** A new action by this person: goes on the undo list and clears the redo list (like Word). */
export const pushUndo = (entry: Omit<UndoEntry, 'id'>): UndoEntry => {
  const stored: UndoEntry = { ...entry, id: nextId++ };
  lists = { undo: [...lists.undo, stored].slice(-MAX_STEPS), redo: [] };
  emit();
  return stored;
};

/** the newest step on the undo list (used to merge a quick run of changes to one thing into one step) */
export const getTopUndo = (): UndoEntry | undefined => lists.undo[lists.undo.length - 1];

/** a step's label was changed in place — redraw the buttons */
export const touchUndo = () => {
  lists = { ...lists };
  emit();
};

// changes the map makes by itself (e.g. taking off 'eyes' of someone who logged off) are not this person's
// own actions, so they must not go on the undo list
let suppress = 0;
export const skipUndo = <T>(fn: () => T): T => {
  suppress++;
  try {
    return fn();
  } finally {
    suppress--;
  }
};
export const isUndoSuppressed = () => suppress > 0;

export type StepDone = { kind: 'undo' | 'redo'; entry: UndoEntry; result: UndoResult };

const runStep = (kind: 'undo' | 'redo'): Promise<StepDone | null> => {
  const run = chain.then(async (): Promise<StepDone | null> => {
    const from = kind === 'undo' ? lists.undo : lists.redo;
    const entry = from[from.length - 1];
    if (!entry) return null;

    let result: UndoResult;
    try {
      result = await (kind === 'undo' ? entry.undo() : entry.redo());
    } catch (e) {
      console.error(`Alliance ${kind} failed`, e);
      result = { applied: false, skipped: true, message: `Could not ${kind} this — nothing was changed.` };
    }

    // take it off the list it came from; if it (partly) worked, it moves to the other list
    const rest = from.slice(0, -1);
    if (kind === 'undo') {
      lists = { undo: rest, redo: result.applied ? [...lists.redo, entry].slice(-MAX_STEPS) : lists.redo };
    } else {
      lists = { redo: rest, undo: result.applied ? [...lists.undo, entry].slice(-MAX_STEPS) : lists.undo };
    }
    emit();
    return { kind, entry, result };
  });
  chain = run.catch(() => undefined);
  return run;
};

/** Steps run one at a time, never two at once. */
export const runUndo = () => runStep('undo');
export const runRedo = () => runStep('redo');

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => lists;

export const useUndoLists = () => useSyncExternalStore(subscribe, getSnapshot);
