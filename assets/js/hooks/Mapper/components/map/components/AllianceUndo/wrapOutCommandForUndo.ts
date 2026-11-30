// Alliance Map theme — every command the map sends goes through here, so this person's own
// changes can be put on their personal undo list. Undo's own commands use the raw sender
// and are never recorded; nor are changes the map makes by itself (see skipUndo).
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { recordSignatureUpdate } from './allianceUndoSignatures';
import { recordStructureUpdate } from './allianceUndoStructures';
import { recordMapCommand } from './allianceUndoMap';
import { isUndoSuppressed } from './allianceUndoStore';

export const wrapOutCommandForUndo = (raw: OutCommandHandler): OutCommandHandler => {
  // signature updates are recorded one at a time, so each one sees the result of the one before
  let sigChain: Promise<unknown> = Promise.resolve();
  // structure updates too (17 Oct 2026)
  let structChain: Promise<unknown> = Promise.resolve();

  const wrapped = (event: { type: OutCommand; data: unknown }) => {
    if (isUndoSuppressed()) return raw(event);

    if (event.type === OutCommand.updateSignatures) {
      const run = sigChain.then(() =>
        recordSignatureUpdate(raw, event.data as Parameters<typeof recordSignatureUpdate>[1], () => raw(event)),
      );
      sigChain = run.catch(() => undefined);
      return run;
    }

    if (event.type === OutCommand.updateStructures) {
      const run = structChain.then(() =>
        recordStructureUpdate(raw, event.data as Parameters<typeof recordStructureUpdate>[1], () => raw(event)),
      );
      structChain = run.catch(() => undefined);
      return run;
    }

    // systems and connections: moved, added, deleted, settings changed
    try {
      const recorded = recordMapCommand(raw, event, () => raw(event));
      if (recorded) return recorded;
    } catch (e) {
      console.error('Alliance undo: could not record', e);
    }
    return raw(event);
  };

  return wrapped as OutCommandHandler;
};
