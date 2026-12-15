// Alliance Map theme - jump fatigue of the friends (13 Dec 2026), shown in the jump range window.
// The server reads, for the online characters whose login has the fatigue permission, how much jump fatigue is
// left and when the character last jumped (EVE keeps its own answer for 5 minutes). Only characters that HAVE
// fatigue are listed by name, wherever they are; one more row stands for a character without any.
// The rules (looked up 13 Dec 2026, EVE University wiki + EVE's static data, not checked in the game):
//   fatigue after a jump = the fatigue before it (at least 10 minutes) x (1 + light years), at most 5 hours
//   wait before the next jump = a tenth of the fatigue before the jump, at least (1 + light years) minutes,
//   at most 30 minutes
//   a Black Ops, and a covert ship taking its bridge, count a quarter of the light years
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { commsOf } from '../AllianceComms/allianceComms';
import { KspaceData, secKind, secShown } from './allianceKspaceData';
import clsx from 'clsx';
import classes from './AllianceJumpRange.module.scss';

const FAT_OPEN_KEY = 'alFatigueOpen'; // the Jump fatigue block unfolded ('1') or folded ('0'), per browser

export const FATIGUE_MAX = 300;
export const WAIT_MAX = 30;
export const FATIGUE_FLOOR = 10;
/** the share of the light years that counts for a Black Ops and for a covert ship taking its bridge */
export const COVERT_FACTOR = 0.25;

/** one jump. f = minutes of fatigue just before it, ly = the light years that count */
export const afterJump = (f: number, ly: number) => ({
  fatigue: Math.min(FATIGUE_MAX, Math.max(f, FATIGUE_FLOOR) * (1 + ly)),
  wait: Math.min(WAIT_MAX, Math.max(1 + ly, f / 10)),
});
/** jumps one after the other, each made the moment the wait ends: the fatigue and the wait after each one */
export const chainOf = (f0: number, lys: number[]) => {
  let f = Math.max(0, f0);
  return lys.map(ly => {
    const r = afterJump(f, ly);
    f = Math.max(0, r.fatigue - r.wait);
    return r;
  });
};
/** the fatigue left at the moment the wait after the last jump of the chain ends */
const endOf = (f0: number, lys: number[]) => {
  const c = chainOf(f0, lys);
  return c.length ? Math.max(0, c[c.length - 1].fatigue - c[c.length - 1].wait) : Math.max(0, f0);
};
export const minsText = (m: number) => {
  const n = Math.max(1, Math.ceil(m - 0.0001));
  if (n < 60) return `${n} ${n === 1 ? 'min' : 'mins'}`;
  const h = Math.floor(n / 60);
  const r = n % 60;
  return `${h}${h === 1 ? 'hr' : 'hrs'}` + (r ? ` ${r}${r === 1 ? 'min' : 'mins'}` : '');
};

// ---- what the server read ----
type Answer = { eve_id: string; left_s?: number; jumped_s?: number | null; state?: string };
// at = this browser's clock when the answer came, so the numbers can count on between two answers
type Read = { leftS: number; jumpedS: number | null; at: number };
type Snap = { reads: Record<string, Read>; noPermission: Record<string, true> };
let snap: Snap = { reads: {}, noPermission: {} };
const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const getSnap = () => snap;
const take = (rows: Answer[]) => {
  const reads = { ...snap.reads };
  const noPermission = { ...snap.noPermission };
  const at = Date.now();
  rows.forEach(r => {
    if (typeof r.left_s === 'number') {
      reads[r.eve_id] = { leftS: r.left_s, jumpedS: typeof r.jumped_s === 'number' ? r.jumped_s : null, at };
      delete noPermission[r.eve_id];
    } else if (r.state === 'no_permission') {
      noPermission[r.eve_id] = true;
      delete reads[r.eve_id];
    }
  });
  snap = { reads, noPermission };
  subs.forEach(f => f());
};

/** asks the server for the online characters' fatigue while `on` (a jump range is shown); once a minute, sooner
 *  while a read is on its way. Called once, by the jump range hook. */
export const useAllianceFatigueHost = (
  characters: CharacterTypeRaw[] | undefined,
  outCommand: OutCommandHandler,
  on: boolean,
) => {
  const key = useMemo(
    () =>
      on
        ? (characters ?? [])
            .filter(c => c.online)
            .map(c => c.eve_id)
            .sort()
            .slice(0, 300)
            .join(',')
        : '',
    [characters, on],
  );
  const outRef = useRef(outCommand);
  outRef.current = outCommand;
  useEffect(() => {
    if (!key) return;
    const ids = key.split(',');
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () => {
      // asked again by itself: an ask sent while the page loads gets no answer
      timer = setTimeout(ask, 15000);
      outRef
        .current({ type: OutCommand.getAllianceFatigue, data: { character_eve_ids: ids } })
        .then(r => {
          if (!alive) return;
          const rows = (r as { fatigue?: Answer[] } | null)?.fatigue ?? [];
          take(rows);
          clearTimeout(timer);
          timer = setTimeout(ask, rows.some(f => f.state === 'pending') ? 5000 : 60000);
        })
        .catch(() => undefined);
    };
    ask();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key]);
};

export type FatigueRow = {
  eveId: string;
  name: string;
  comms: string;
  sysId: string | null;
  /** minutes of fatigue left now */
  mins: number;
  /** minutes since the last jump, when EVE said */
  jumpedMins: number | null;
  /** the share of a jump's light years that counts for the ship this character flies */
  factor: number;
};
export type FatigueNow = { rows: FatigueRow[]; noPermission: number };

/** the online characters that have fatigue now (the most first), and how many online ones gave no permission.
 *  quarter = the ship types that count a quarter of the distance */
export const useFatigue = (
  characters: CharacterTypeRaw[] | undefined,
  quarter: Set<number> | null,
  on: boolean,
): FatigueNow => {
  const s = useSyncExternalStore(sub, getSnap);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setTick(x => x + 1), 20000);
    return () => clearInterval(t);
  }, [on]);
  return useMemo(() => {
    const rows: FatigueRow[] = [];
    let noPermission = 0;
    if (!on) return { rows, noPermission };
    const now = Date.now();
    (characters ?? []).forEach(c => {
      if (!c.online) return;
      const r = s.reads[c.eve_id];
      if (!r) {
        if (s.noPermission[c.eve_id]) noPermission++;
        return;
      }
      const gone = (now - r.at) / 1000;
      const mins = (r.leftS - gone) / 60;
      if (mins <= 0) return;
      const type = c.ship?.ship_type_id;
      rows.push({
        eveId: c.eve_id,
        name: c.name,
        comms: commsOf(c.eve_id),
        sysId: c.location?.solar_system_id != null ? String(c.location.solar_system_id) : null,
        mins,
        jumpedMins: r.jumpedS == null ? null : (r.jumpedS + gone) / 60,
        factor: type != null && quarter?.has(type) ? COVERT_FACTOR : 1,
      });
    });
    rows.sort((a, b) => b.mins - a.mins || a.name.localeCompare(b.name));
    return { rows, noPermission };
    // tick: the numbers count on between two answers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, characters, quarter, on, tick]);
};

/** two lines for the rollover of a system in range: what the friend with the most fatigue would have after
 *  jumping there (after the jumps already picked), or a character without fatigue when no friend has any */
export const fatigueTip = (f: FatigueNow, chainLys: number[], ly: number, freshFactor: number) => {
  let best: { fatigue: number; wait: number; name: string } | null = null;
  f.rows.forEach(r => {
    const a = afterJump(
      endOf(
        r.mins,
        chainLys.map(x => x * r.factor),
      ),
      ly * r.factor,
    );
    if (!best || a.fatigue > best.fatigue) best = { ...a, name: r.name };
  });
  const b: { fatigue: number; wait: number; name: string } = best ?? {
    ...afterJump(
      endOf(
        0,
        chainLys.map(x => x * freshFactor),
      ),
      ly * freshFactor,
    ),
    name: '',
  };
  return (
    `\n<y>Fatigue after jumping here:</y> ${minsText(b.fatigue)}` +
    (b.name ? ` (<b>${b.name}</b>)` : '') +
    `\n<y>Wait before the next jump:</y> ${minsText(b.wait)}`
  );
};

export type FatigueHop = { from: string; to: string; ly: number };

/** the block in the jump range window: who has fatigue now, and what each has after every picked jump */
export const AllianceFatigueBlock = ({
  fatigue,
  hops,
  data,
  freshFactor,
  freshLabel,
  onRemoveLast,
}: {
  fatigue: FatigueNow;
  hops: FatigueHop[];
  data: KspaceData | null;
  freshFactor: number;
  freshLabel: string;
  onRemoveLast: () => void;
}) => {
  const nameOf = (id: string) => data?.systems[id]?.[0] ?? id;
  const who = (r: FatigueRow) => (
    <span className={classes.FatName}>
      {r.name}
      {r.comms ? ` (${r.comms})` : ''}
    </span>
  );
  const chains = fatigue.rows.map(r =>
    chainOf(
      r.mins,
      hops.map(h => h.ly * r.factor),
    ),
  );
  const freshChain = chainOf(
    0,
    hops.map(h => h.ly * freshFactor),
  );
  // 14 Dec 2026: the block can be folded away (kept per browser); folded, the title still shows the longest
  // fatigue now (rows come most first)
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(FAT_OPEN_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const toggle = () =>
    setOpen(o => {
      try {
        localStorage.setItem(FAT_OPEN_KEY, o ? '0' : '1');
      } catch {
        // not kept
      }
      return !o;
    });
  const top = fatigue.rows[0];
  return (
    <div className={clsx(classes.Fatigue, !open && classes.FatClosed)}>
      <div className={classes.FatHead} onClick={toggle}>
        <span className={clsx(classes.FatArrow, open ? classes.FatArrowOpen : classes.FatArrowClosed)} /> Jump fatigue
        {!open && (
          <span className={classes.FatLongest}>
            {top ? (
              <>
                {'  '}longest now: <span className={classes.FatLongNum}>{minsText(top.mins)}</span> ({top.name})
              </>
            ) : (
              '  nobody has fatigue now'
            )}
          </span>
        )}
      </div>
      {open && (
        <>
          <div className={classes.FatGrid}>
            <span className={classes.FatCol}>Character</span>
            <span className={classes.FatCol}>In system</span>
            <span className={classes.FatColNum}>Fatigue now</span>
            <span className={classes.FatColNum}>Last jump</span>
            {fatigue.rows.map(r => {
              const sys = r.sysId ? data?.systems[r.sysId] : undefined;
              return (
                <Fragment key={r.eveId}>
                  {who(r)}
                  <span>
                    {sys ? (
                      <>
                        {sys[0]} <span className={classes[secKind(sys[1])]}>{secShown(sys[1]).toFixed(1)}</span>
                      </>
                    ) : (
                      'WH space'
                    )}
                  </span>
                  <span className={classes.FatNum}>{minsText(r.mins)}</span>
                  <span className={classes.FatNum}>{r.jumpedMins == null ? '' : `${minsText(r.jumpedMins)} ago`}</span>
                </Fragment>
              );
            })}
            <span style={{ gridColumn: 'span 2', whiteSpace: 'nowrap' }}>{freshLabel}</span>
            <span className={classes.FatNum}>none</span>
            <span />
          </div>
          {fatigue.noPermission > 0 && (
            <div className={classes.FatNote}>
              {fatigue.noPermission} online {fatigue.noPermission === 1 ? 'friend' : 'friends'}: no fatigue read (added
              before the fatigue permission)
            </div>
          )}
          {hops.map((h, i) => (
            <div key={i}>
              <div className={classes.FatHop}>
                <span>
                  Jump {i + 1}: {nameOf(h.from)} to {nameOf(h.to)}, {h.ly.toFixed(2)} light years
                </span>
                {i === hops.length - 1 && (
                  <span className={classes.FatRemove} onClick={onRemoveLast}>
                    Remove last jump
                  </span>
                )}
              </div>
              <div className={classes.FatGrid3}>
                <span className={classes.FatCol}>Character</span>
                <span className={classes.FatColNum}>Fatigue after jump {i + 1}</span>
                <span className={classes.FatColNum}>Wait before next jump</span>
                {fatigue.rows.map((r, k) => (
                  <Fragment key={r.eveId}>
                    {who(r)}
                    <span className={classes.FatNum}>{minsText(chains[k][i].fatigue)}</span>
                    <span className={classes.FatNum}>{minsText(chains[k][i].wait)}</span>
                  </Fragment>
                ))}
                <span>{freshLabel}</span>
                <span className={classes.FatNum}>{minsText(freshChain[i].fatigue)}</span>
                <span className={classes.FatNum}>{minsText(freshChain[i].wait)}</span>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
};
