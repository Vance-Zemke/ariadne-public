// Alliance Map theme — the small "Flag connection" window, opened from a connection's right-click menu (the
// middle of the line or either end) or from the flag icon. A message, how long the flag stays, and the flags
// already on the connection with a way to take each off.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Dropdown } from 'primereact/dropdown';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic.ts';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers.ts';
import { syncComms } from '@/hooks/Mapper/components/map/components/AllianceComms/allianceComms';
import { Flag, parseEnds, serializeEnds } from '@/hooks/Mapper/components/map/components/AllianceEnds/allianceEnds';
import {
  cleanFlagText,
  closeFlag,
  FLAG_MINS,
  FLAG_MINS_START,
  FLAG_TEXT_MAX,
  flagAgo,
  flagAuthor,
  flagLeft,
  flagWho,
  liveFlags,
  useFlagClock,
  useFlagTarget,
} from './allianceFlags';
import box from '@/hooks/Mapper/components/map/components/AllianceRoll/AllianceRollAssistant.module.scss';
import classes from './AllianceFlagDialog.module.scss';

// where the window was last dragged to (kept per browser); none yet = its middle is centred, a quarter of the
// way down the screen
const POS_KEY = 'alFlagWindowPos2';
const readPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null');
    if (!v || typeof v.x !== 'number' || typeof v.y !== 'number') return null;
    // never off the screen (a smaller window than last time)
    return {
      x: Math.max(0, Math.min(v.x, window.innerWidth - 120)),
      y: Math.max(0, Math.min(v.y, window.innerHeight - 60)),
    };
  } catch {
    return null;
  }
};

const MINS_OPTIONS = FLAG_MINS.map(m => ({ label: `${m} mins`, value: m }));

export const AllianceFlagDialog = () => {
  const target = useFlagTarget();
  const {
    data: { connections, systems, characters, userCharacters, mainCharacterEveId },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  syncComms(characters);

  const [text, setText] = useState('');
  const [mins, setMins] = useState(FLAG_MINS_START);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(readPos);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const key = target ? `${target.source}|${target.target}` : '';
  useEffect(() => {
    setText('');
    setMins(FLAG_MINS_START);
  }, [key]);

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
  const parsed = useMemo(() => parseEnds(conn?.custom_info), [conn?.custom_info]);
  const tick = useFlagClock(!!target, 1000);
  const flags = useMemo(() => liveFlags(parsed.ends.flags), [parsed, tick]);

  if (!target) return null;

  const nameOf = (id: string) =>
    systems.find(s => s.id === id)?.temporary_name || getSystemStaticInfo(id)?.solar_system_name || `#${id}`;

  const save = (list: Flag[]) => {
    if (!conn) return;
    outCommand({
      type: OutCommand.updateConnectionCustomInfo,
      data: {
        source: conn.source,
        target: conn.target,
        value: serializeEnds({ rest: parsed.rest, ends: { ...parsed.ends, flags: list } }),
      },
    });
  };

  const setFlag = () => {
    const mine = (characters ?? []).filter(ch => (userCharacters ?? []).includes(ch.eve_id));
    const who = flagAuthor(mine, target, mainCharacterEveId);
    if (!conn || !who) return;
    const now = Date.now();
    save([
      ...flags,
      {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        by: who.name,
        byId: who.eve_id,
        text: cleanFlagText(text),
        at: new Date(now).toISOString(),
        until: new Date(now + mins * 60000).toISOString(),
      },
    ]);
    closeFlag();
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!r) return;
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(0, e.clientY - drag.current.dy) });
  };
  const onUp = () => {
    if (drag.current && pos) {
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(pos));
      } catch {
        /* no storage: the place is kept until the page is refreshed */
      }
    }
    drag.current = null;
  };

  return createPortal(
    <div
      className={clsx(box.Box, dark ? box.Dark : box.Light)}
      style={
        pos
          ? { left: pos.x, top: pos.y, right: 'auto' }
          : { left: '50%', top: '25%', right: 'auto', transform: 'translate(-50%, -50%)' }
      }
    >
      <div className={box.Head} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <span>Flag connection</span>
        <button className={box.Close} onPointerDown={e => e.stopPropagation()} onClick={closeFlag}>
          ✕
        </button>
      </div>
      <div className={box.Body}>
        <div className={box.Names}>
          <span>
            {nameOf(target.source)} to {nameOf(target.target)}
          </span>
        </div>
        {!conn ? (
          <div className={box.Stop}>This connection is no longer on the map.</div>
        ) : (
          <>
            <div className={box.Row}>
              <span className={box.Label}>Message:</span>
              <input
                className={classes.Input}
                value={text}
                maxLength={FLAG_TEXT_MAX}
                autoFocus
                onChange={e => setText(e.target.value)}
                onKeyDown={e => {
                  e.stopPropagation();
                  if (e.key === 'Enter') setFlag();
                  if (e.key === 'Escape') closeFlag();
                }}
              />
            </div>
            <div className={box.Row}>
              <span className={box.Label}>Flag stays for:</span>
              <Dropdown
                className={classes.Drop}
                value={mins}
                options={MINS_OPTIONS}
                onChange={e => setMins(e.value)}
                appendTo={document.body}
              />
            </div>
            <button type="button" className={classes.Set} onClick={setFlag}>
              Set flag
            </button>
            {flags.length > 0 && (
              <div className={classes.List}>
                <span className={box.Label} style={{ width: 'auto' }}>
                  Flags on this connection:
                </span>
                {flags.map(f => (
                  <div key={f.id} className={classes.Item}>
                    <span>
                      <div className={classes.ItemText}>{f.text || 'Flag'}</div>
                      <div className={classes.ItemWho}>
                        {flagWho(f)}, {flagAgo(f.at)}, expires in {flagLeft(f.until)}
                      </div>
                    </span>
                    <button
                      type="button"
                      className={classes.Remove}
                      onClick={() => save(flags.filter(x => x.id !== f.id))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};
