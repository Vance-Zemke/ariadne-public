// Alliance Map theme — Rolling Assistant: the window opened from a wormhole connection's right-click menu.
// This file finds the connection, its wormhole type and its mass status; everything inside the window is drawn
// by allianceRollPage.ts, the same code as the stand-alone calculator page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic.ts';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers.ts';
import { ConnectionOutput, MassState } from '@/hooks/Mapper/types';
import { SOLAR_SYSTEM_CLASS_IDS } from '@/hooks/Mapper/components/map/constants.ts';
import { getWhType } from '@/hooks/Mapper/components/map/components/AllianceWhArrows/allianceWhArrows';
import { closeRoll, useRollTarget } from './allianceRoll';
import { mountRoll } from './allianceRollPage';
import classes from './AllianceRollAssistant.module.scss';
import './AllianceRollPage.scss';

const M = 1_000_000;
const ROLL_HOT = 300;
const mass = (n: number) => `${n.toLocaleString('en-US')}M`;
const lookOfStatus = (m?: MassState) => (m === MassState.verge ? 'C' : m === MassState.half ? 'R' : 'F');

// the class words Wanderer's wormhole list uses for a system ('c2', 'hs', 'thera' ...)
const classWords = (id: string): string[] => {
  const info = getSystemStaticInfo(id);
  const word = info ? SOLAR_SYSTEM_CLASS_IDS[info.system_class] : undefined;
  if (!info || !word) return [];
  return info.is_shattered ? [word, `${word}-shattered`] : [word];
};

const CLASS_WORD: Record<string, string> = { hs: 'high-sec', ls: 'low-sec', ns: 'null-sec', thera: 'Thera' };
// 'c4' -> 'a C4', 'hs' -> 'high-sec'
const classPhrase = (w: string) => CLASS_WORD[w] ?? `a ${w.toUpperCase()}`;
// Wanderer's own colour for a class of system, read from the theme (the window sits outside the theme box)
const CLASS_VAR: Record<string, string> = { hs: 'high', ls: 'low', ns: 'null' };
const DRIFTERS = ['sentinel', 'barbican', 'vidette', 'conflux', 'redoubt'];
const classColour = (word: string) => {
  const base = word.replace('-shattered', '');
  const key = DRIFTERS.includes(base) ? 'drifter' : (CLASS_VAR[base] ?? base);
  const root = document.querySelector('.alliance-dark-theme, .alliance-theme') ?? document.documentElement;
  return getComputedStyle(root).getPropertyValue(`--eve-wh-type-color-${key}`).trim();
};

const nameOf = (id: string) => getSystemStaticInfo(id)?.solar_system_name ?? id;

// one wormhole type as the window lists it; warn = the line shown when it does not join these two systems
type TypeRow = { name: string; mass: number; src: string[]; dest: string[]; isStatic: boolean; warn: string };

export const AllianceRollAssistant = () => {
  const target = useRollTarget();
  const {
    data: { connections, wormholesData },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;

  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const holder = useRef<HTMLDivElement>(null);

  const key = target ? `${target.source}|${target.target}` : '';

  const conn = useMemo(
    () =>
      target
        ? connections.find(
            c =>
              (c.source === target.source && c.target === target.target) ||
              (c.source === target.target && c.target === target.source),
          )
        : undefined,
    [connections, target],
  );

  // the wormhole's type: from a signature on the map when one says it, else the person picks it in the window
  const found = target ? getWhType(target.source, target.target) : '';
  const mapType = found && Number(wormholesData[found]?.total_mass) > 0 ? found : '';
  const info = mapType ? wormholesData[mapType] : undefined;
  const tooSmall = !!info && Number(info.max_mass_per_jump) > 0 && Number(info.max_mass_per_jump) < ROLL_HOT * M;
  const regen = !!info && Number(info.mass_regen) > 0;

  // the types the window offers: the one the map knows, else every type a rolling battleship fits through,
  // the ones that join these two systems first (their own statics at the top)
  const types = useMemo((): TypeRow[] => {
    if (!target) return [];
    const a = classWords(target.source);
    const b = classWords(target.target);
    const statics = new Set([
      ...(getSystemStaticInfo(target.source)?.statics ?? []),
      ...(getSystemStaticInfo(target.target)?.statics ?? []),
    ]);
    const rows = Object.values(wormholesData)
      .filter(w => {
        if (mapType) return w.name === mapType;
        if (w.name === 'K162' || !(Number(w.total_mass) > 0) || !w.src || !w.dest) return false;
        const jump = Number(w.max_mass_per_jump);
        return !(jump > 0 && jump < ROLL_HOT * M) && !(Number(w.mass_regen) > 0);
      })
      .map(w => {
        const src = w.src ?? [];
        const dest = w.dest ?? [];
        const hit = (x: string[], y: string[]) => src.some(c => x.includes(c)) && dest.some(c => y.includes(c));
        const fits = !a.length || !b.length || !src.length || !dest.length || hit(a, b) || hit(b, a);
        const warn = fits
          ? ''
          : `${w.name} only joins ${src.map(classPhrase).join(' or ')} to ${dest.map(classPhrase).join(' or ')}. ` +
            `On the map this connection is ${classPhrase(a[0])} to ${classPhrase(b[0])}. ` +
            'Something has been inputted incorrectly. PLEASE CHECK!';
        return {
          name: w.name,
          mass: Math.round(Number(w.total_mass) / M),
          src,
          dest,
          isStatic: statics.has(w.name),
          warn,
        };
      });
    return rows.sort(
      (x, y) =>
        Number(!!x.warn) - Number(!!y.warn) || Number(y.isStatic) - Number(x.isStatic) || x.name.localeCompare(y.name),
    );
  }, [target, mapType, wormholesData]);

  // what the window needs from the map at the moment it is opened or a state is clicked
  const live = useRef({ look: 'F', setMass: (value: MassState) => void value });
  live.current = {
    look: lookOfStatus(conn?.mass_status),
    setMass: (value: MassState) => {
      if (!target || target.free) return;
      outCommand({
        type: OutCommand.updateConnectionMassStatus,
        data: { source: conn?.source ?? target.source, target: conn?.target ?? target.target, value },
      });
    },
  };

  // the mass the map has seen go through this connection (Wanderer's own list of jumps), in M; null = not read yet
  const [known, setKnown] = useState<number | null>(null);
  useEffect(() => {
    setKnown(null);
    if (!target) return;
    if (target.free) {
      setKnown(0);
      return;
    }
    let gone = false;
    outCommand<ConnectionOutput>({
      type: OutCommand.getPassages,
      data: { from: conn?.source ?? target.source, to: conn?.target ?? target.target },
    })
      .then(r => {
        if (gone) return;
        const kg = (r?.passages ?? []).reduce(
          (n, p) => n + (p.mass ?? (parseInt(`${p.ship?.ship_type_info?.mass ?? 0}`) || 0)),
          0,
        );
        setKnown(Math.floor(kg / M));
      })
      .catch(() => {
        if (!gone) setKnown(0);
      });
    return () => {
      gone = true;
    };
  }, [key]);

  const blocked = tooSmall || regen;
  useEffect(() => {
    const box = holder.current;
    if (!box || !key || !target || blocked || !types.length || known === null) return;
    return mountRoll(box, {
      types,
      names: target.free ? '' : `${nameOf(target.source)} to ${nameOf(target.target)}`,
      known,
      free: !!target.free,
      code: mapType,
      look: live.current.look,
      colour: classColour,
      check: (name: string) => types.find(t => t.name === name)?.warn ?? '',
      onState: (k: string) => live.current.setMass(k === 'C' ? MassState.verge : MassState.half),
    });
  }, [key, blocked, types, mapType, known]);

  if (!target) return null;

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!box) return;
    drag.current = { dx: e.clientX - box.left, dy: e.clientY - box.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(0, e.clientY - drag.current.dy) });
  };
  const onUp = () => {
    drag.current = null;
  };

  return createPortal(
    <div
      className={clsx(classes.Box, dark ? classes.Dark : classes.Light)}
      style={{
        width: 'min(calc(920px * var(--al-ui-zoom, 1)), calc(100vw - 40px))',
        display: 'flex',
        flexDirection: 'column',
        maxHeight: `calc(100vh - ${(pos?.y ?? 96) + 12}px)`,
        ...(pos ? { left: pos.x, top: pos.y, right: 'auto' } : {}),
      }}
    >
      <div className={classes.Head} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <span>
          Ariadne Rolling Assistant <span className={classes.Trial}>- Experimental and still under test!</span>
        </span>
        <button className={classes.Close} onPointerDown={e => e.stopPropagation()} onClick={closeRoll}>
          ✕
        </button>
      </div>
      <div className={classes.Body} style={{ overflowY: 'auto', minHeight: 0 }}>
        {!conn && !target.free && <div className={classes.Stop}>This connection is no longer on the map.</div>}
        {tooSmall && (
          <div className={classes.Stop}>
            A {mass(ROLL_HOT)} battleship does not fit through a {mapType} wormhole.
          </div>
        )}
        {regen && (
          <div className={classes.Stop}>
            A {mapType} wormhole gets mass back over time, so no safe roll can be worked out for it.
          </div>
        )}
        {!blocked && <div ref={holder} className="rl-root" />}
      </div>
    </div>,
    document.body,
  );
};
