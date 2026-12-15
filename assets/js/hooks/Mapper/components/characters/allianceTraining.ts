// Alliance Map theme - training marks on the top bar portraits (14 Dec 2026).
// The server reads, for your own characters whose login has the permissions, the end of the skill queue and
// whether the clone the character is in now has the implants picked as its training clone (Characters page,
// "Training clones"). Asked once a minute; EVE keeps its own answers for 2 minutes.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

type Answer = { eve_id: string; state?: string; ends_s?: number | null; in_clone?: boolean; picked?: boolean };
type Read = { endsAt: number | null; inClone: boolean; picked: boolean };

/** '' = not training (or not known); 'in' = training in its training clone; 'out' = training in another clone;
 *  'none' = training, no training clone picked */
export type TrainingMark = '' | 'in' | 'out' | 'none';

let reads: Record<string, Read> = {};
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const tell = () => subs.forEach(f => f());

const take = (rows: Answer[]) => {
  const next: Record<string, Read> = {};
  const at = Date.now();
  rows.forEach(r => {
    if (r.state === 'pending' && reads[r.eve_id]) {
      next[r.eve_id] = reads[r.eve_id];
    } else if (!r.state) {
      next[r.eve_id] = {
        endsAt: typeof r.ends_s === 'number' ? at + r.ends_s * 1000 : null,
        inClone: r.in_clone === true,
        picked: r.picked === true,
      };
    }
  });
  reads = next;
  tell();
};

export const trainingMarkOf = (eveId: string): TrainingMark => {
  const r = reads[eveId];
  if (!r || r.endsAt === null || r.endsAt <= Date.now()) return '';
  if (r.inClone) return 'in';
  return r.picked ? 'out' : 'none';
};

/** the mark of one character; only that portrait is drawn again when it changes */
export const useTrainingMark = (eveId: string): TrainingMark =>
  useSyncExternalStore(
    sub,
    () => trainingMarkOf(eveId),
    () => '' as TrainingMark,
  );

/** asks the server about your own characters, once a minute (sooner while a read is on its way). Called once. */
export const useAllianceTrainingHost = (outCommand: OutCommandHandler, on: boolean) => {
  const outRef = useRef(outCommand);
  outRef.current = outCommand;
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      // asked again by itself: an ask sent while the page loads gets no answer
      timer = setTimeout(ask, 15000);
      outRef
        .current({ type: OutCommand.getAllianceTraining, data: {} })
        .then(r => {
          if (!alive) return;
          const rows = (r as { training?: Answer[] } | null)?.training ?? [];
          take(rows);
          clearTimeout(timer);
          timer = setTimeout(ask, rows.some(f => f.state === 'pending') ? 5000 : 60000);
        })
        .catch(() => undefined);
    };
    ask();
    // a skill queue that ends takes its mark away without a new answer
    const tick = setInterval(tell, 30000);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearInterval(tick);
    };
  }, [on]);
};
