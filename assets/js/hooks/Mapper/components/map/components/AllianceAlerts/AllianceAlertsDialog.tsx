// Alliance Map theme — the "My system alerts" window (bug 160), opened from the right-click menu of empty space on
// the wormhole map. The person's Discord user number, their own alerts list, and the three kinds of new alert.
// This component is always mounted while the map is open: it also keeps the "WANTED" marks up to date.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Dropdown } from 'primereact/dropdown';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers.ts';
import {
  ALERT_HUB_START,
  ALERT_JUMPS_MAX,
  ALERT_JUMPS_START,
  AlertFound,
  AlertOption,
  AlertRow,
  AlertStatus,
  closeAlerts,
  countFits,
  destWord,
  readInfoColours,
  sortDests,
  tintParts,
  useAlertMarksHost,
  useAlertsOpen,
} from './allianceAlerts';
import classes from './AllianceAlertsDialog.module.scss';

// where the window was last dragged to (kept per browser); none yet = near the top middle
const POS_KEY = 'alAlertsWindowPos';
const readPos = (): { x: number; y: number } | null => {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null');
    if (!v || typeof v.x !== 'number' || typeof v.y !== 'number') return null;
    return {
      x: Math.max(0, Math.min(v.x, window.innerWidth - 120)),
      y: Math.max(0, Math.min(v.y, window.innerHeight - 60)),
    };
  } catch {
    return null;
  }
};

type Kind = 'system' | 'desc' | 'hub' | 'sig';
const KINDS: { label: string; value: Kind }[] = [
  { label: 'WH proximity (eg J123456 nearer than 4 connections from home)', value: 'system' },
  { label: 'K-Space proximity (eg Jita less than 5 jumps from chain)', value: 'hub' },
  { label: "Signature proximity (eg 'Rampant' in C5 WR within 3 connections from home)", value: 'sig' },
  { label: 'Wormhole Type (eg any C2 Pulsar with a HS and C3 static less than 3 from home)', value: 'desc' },
];
const ANY_CLASS = 'any';
const KSPACE_CLASS = 'kspace';
// a signature alert starts without the mark on the system, every other kind with it
const markStart = (k: Kind) => k !== 'sig';
const JUMPS = Array.from({ length: ALERT_JUMPS_MAX }, (_, i) => ({
  label: `${i + 1} ${i === 0 ? 'jump' : 'jumps'}`,
  value: i + 1,
}));
// The values of these drop-downs are texts on purpose: the drop-down shows nothing for a choice whose value is 0
// or '', and hands back the whole choice instead of its value.
// Wanderer's own ship sizes of a connection (1 medium … 4 capital); 0 = any, which a frigate-size connection passes too
const SIZES = [
  { label: 'Any size', value: '0' },
  { label: 'Medium (M)', value: '1' },
  { label: 'Normal (L)', value: '2' },
  { label: 'Huge (H)', value: '3' },
  { label: 'Capital (XL)', value: '4' },
];
// what every connection of the route from Home must still have (the map's own time states)
const LIFES = [
  { label: 'Any time left', value: '0' },
  { label: 'More than 1hr', value: '1' },
  { label: 'More than 4hrs', value: '2' },
];
// the mass status every connection of the route from Home must have
const MASSES = [
  { label: 'Any mass status', value: '0' },
  { label: 'Fresh or Massed (Half)', value: '1' },
  { label: 'Fresh only', value: '2' },
];
// how many connections from the Home the system may be
const HOPS = [
  { label: 'Any number', value: '0' },
  { label: '1', value: '1' },
  ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => ({ label: `Up to ${n}`, value: String(n) })),
];
const EVERY_HOME = 'any';
// The times of day an alert is active between: minutes from 00:00 in EVE time, as texts (see above).
const ANY_TIME = 'any';
const TO_START = '1380';
const two = (n: number) => String(n).padStart(2, '0');
const eveClock = (m: number) => `${two(Math.floor(m / 60))}:${two(m % 60)}`;
// the same moment on this computer's own clock (today's date, so the summer and winter clocks are followed)
const localClock = (m: number) => {
  const d = new Date();
  d.setUTCHours(Math.floor(m / 60), m % 60, 0, 0);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};
const TIMES = Array.from({ length: 48 }, (_, i) => ({
  label: `${eveClock(i * 30)} (${localClock(i * 30)} your time)`,
  value: String(i * 30),
}));
const FROMS = [{ label: 'Any time', value: ANY_TIME }, ...TIMES];
// what the alerts list says about when an alert is active ('' = always)
const activeWords = (d: AlertRow['data']) => {
  const timed = typeof d?.from === 'number' && typeof d?.to === 'number';
  const from = d?.from ?? 0;
  const to = d?.to ?? 0;
  if (timed)
    return `Active: ${eveClock(from)} to ${eveClock(to)} EVE time (${localClock(from)} to ${localClock(to)} your time)${d?.we ? ', only at the weekend' : ''}`;
  return d?.we ? 'Active: only at the weekend (Saturday and Sunday, EVE time)' : '';
};
const stopKeys = (e: React.KeyboardEvent) => e.stopPropagation();
// An opened drop-down list starts under the left end of its own box. The list is placed by its width before it is
// made as wide as the box, so near the right edge of the screen it landed too far right. A list wider than its box
// is moved left only as far as it takes to stay on the screen.
const alignPanel = () => {
  const box = document.activeElement?.closest('.p-dropdown');
  // the list of the drop-down that was open before can still be on the page while it closes: the newest is the last
  const panels = document.querySelectorAll<HTMLElement>(`.p-dropdown-panel.${classes.DropPanel}`);
  const panel = panels[panels.length - 1];
  if (!box || !panel) return;
  const rect = box.getBoundingClientRect();
  panel.style.minWidth = `${rect.width}px`;
  const room = document.documentElement.clientWidth - panel.offsetWidth - 4;
  panel.style.left = `${Math.max(0, Math.min(rect.left, room)) + window.scrollX}px`;
};
// A list is put in place on every frame for a third of a second after a click or key in the window, so it is
// already in the right place the first time it is drawn.
let alignFrames = 0;
const alignSoon = () => {
  const running = alignFrames > 0;
  alignFrames = 20;
  if (running) return;
  const step = () => {
    alignPanel();
    alignFrames -= 1;
    if (alignFrames > 0) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

// Takes the number as typed or as Discord pastes a mention ("<@123...>", "<@!123...>"); anything else is sent as typed.
const discordNumberOf = (text: string) => {
  const t = text.trim();
  const m = t.match(/^<@!?(\d+)>$/);
  return m ? m[1] : t;
};

export const AllianceAlertsDialog = () => {
  const isOpen = useAlertsOpen();
  const {
    data: { characters, userCharacters, mainCharacterEveId },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  useAlertMarksHost(outCommand);

  const [status, setStatus] = useState<AlertStatus | null>(null);
  const [options, setOptions] = useState<AlertOption[]>([]);
  const [discord, setDiscord] = useState('');
  const [discordNote, setDiscordNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [kind, setKind] = useState<Kind>('system');
  const [name, setName] = useState('');
  const [found, setFound] = useState<AlertFound[]>([]);
  const [foundFor, setFoundFor] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [note, setNote] = useState('');
  const [cls, setCls] = useState('C4');
  const [effect, setEffect] = useState('any');
  const [statics, setStatics] = useState<string[]>([]);
  const [hub, setHub] = useState(ALERT_HUB_START);
  const [jumps, setJumps] = useState(ALERT_JUMPS_START);
  const [size, setSize] = useState('0');
  const [life, setLife] = useState('0');
  const [hops, setHops] = useState('0');
  const [mass, setMass] = useState('0');
  const [from, setFrom] = useState(ANY_TIME);
  const [to, setTo] = useState(TO_START);
  const [weekend, setWeekend] = useState(false);
  // a signature alert: the part of the signature's name, the class and effect of the system it is in ('any' =
  // whatever); and for every kind whether the system found gets the mark
  const [sigText, setSigText] = useState('');
  const [sigCls, setSigCls] = useState(ANY_CLASS);
  const [sigEffect, setSigEffect] = useState('any');
  const [sigMark, setSigMark] = useState(true);
  // none picked yet = the first Home's chain (with one Home on the map the row is not shown: any home chain)
  const [homePick, setHome] = useState<string | null>(null);
  const [error, setError] = useState('');
  // the alert loaded back into the rows below to be changed (none = a new alert is being made)
  const [editing, setEditing] = useState<number | null>(null);
  // the named system already has an alert: the question whether to replace it
  const [ask, setAsk] = useState<{ id: number; name: string } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(readPos);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const takeStatus = useCallback((r?: AlertStatus | null) => {
    if (!r || !Array.isArray(r.alerts)) return false;
    setStatus(r);
    return true;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setDiscordNote(null);
    outCommand<AlertStatus>({ type: OutCommand.getAllianceAlerts, data: {} })
      .then(r => {
        if (takeStatus(r)) setDiscord(r?.discord_id ?? '');
      })
      .catch(() => setError('Your alerts could not be loaded.'));
    if (!options.length)
      outCommand<{ options?: AlertOption[] }>({ type: OutCommand.getAllianceAlertOptions, data: {} })
        .then(r => setOptions(Array.isArray(r?.options) ? r.options : []))
        .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // "System name:" and "System of interest:" — the systems whose name starts with what is typed, asked a moment
  // after the last key (wormhole systems only for the first, k-space systems only for the second)
  const findText = kind === 'system' ? name : kind === 'hub' ? hub : '';
  useEffect(() => {
    const text = findText.trim();
    if (!isOpen || text.length < 2) {
      setFound([]);
      setFoundFor('');
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      outCommand<{ found?: AlertFound[] }>({
        type: OutCommand.findAllianceAlertSystems,
        data: kind === 'hub' ? { text, k: true } : { text, wh: true },
      })
        .then(r => {
          if (!live) return;
          setFound(Array.isArray(r?.found) ? r.found : []);
          setFoundFor(text);
          setHi(-1);
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [findText, kind, isOpen, outCommand]);

  // only what exists: the classes, and for the picked class its effects and where its statics can lead
  const classOptions = useMemo(
    () => [...new Set(options.map(o => o[0]))].sort().map(c => ({ label: c, value: c })),
    [options],
  );
  const effectOptions = useMemo(() => {
    const names = [...new Set(options.filter(o => o[0] === cls).map(o => o[1]))].sort();
    return [
      { label: 'Any effect', value: 'any' },
      ...names
        .filter(e => countFits(options, cls, e, statics) > 0)
        .map(e => ({ label: e === 'none' ? 'No effect' : e, value: e })),
    ];
  }, [options, cls, statics]);
  const destOptions = useMemo(
    () => sortDests([...new Set(options.filter(o => o[0] === cls).flatMap(o => o[2]))]),
    [options, cls],
  );
  const fits = useMemo(() => countFits(options, cls, effect, statics), [options, cls, effect, statics]);
  const sigClassOptions = useMemo(
    () => [{ label: 'Any class', value: ANY_CLASS }, ...classOptions, { label: 'K-space', value: KSPACE_CLASS }],
    [classOptions],
  );
  const sigEffectOptions = useMemo(() => {
    const names =
      sigCls === KSPACE_CLASS
        ? []
        : [...new Set(options.filter(o => sigCls === ANY_CLASS || o[0] === sigCls).map(o => o[1]))].sort();
    return [
      { label: 'Any effect', value: 'any' },
      ...names.map(e => ({ label: e === 'none' ? 'No effect' : e, value: e })),
    ];
  }, [options, sigCls]);
  // the map's own colours for classes, effects and kinds of space
  const colours = useMemo(() => (isOpen ? readInfoColours(dark) : {}), [isOpen, dark]);

  if (!isOpen) return null;

  const pickClass = (c: string) => {
    setCls(c);
    setEffect('any');
    setStatics([]);
  };
  const pickSigClass = (c: string) => {
    setSigCls(c);
    if (
      sigEffect !== 'any' &&
      (c === KSPACE_CLASS || !options.some(o => (c === ANY_CLASS || o[0] === c) && o[1] === sigEffect))
    )
      setSigEffect('any');
  };
  const toggleStatic = (d: string) => setStatics(list => (list.includes(d) ? list.filter(x => x !== d) : [...list, d]));

  const saveDiscord = () => {
    setDiscordNote(null);
    outCommand<AlertStatus>({
      type: OutCommand.setAllianceAlertDiscord,
      data: { discord_id: discordNumberOf(discord) },
    })
      .then(r => {
        if (takeStatus(r)) {
          setDiscord(r?.discord_id ?? '');
          setDiscordNote({ bad: false, text: r?.discord_id ? 'Saved.' : 'Removed.' });
        } else setDiscordNote({ bad: true, text: r?.error ?? 'The number could not be saved.' });
      })
      .catch(() => setDiscordNote({ bad: true, text: 'The number could not be saved.' }));
  };
  const sendTest = () => {
    setDiscordNote(null);
    outCommand<AlertStatus>({ type: OutCommand.testAllianceAlert, data: {} })
      .then(r =>
        setDiscordNote(
          r?.ok
            ? { bad: false, text: 'Test message sent to Discord.' }
            : { bad: true, text: r?.error ?? 'The test message could not be sent.' },
        ),
      )
      .catch(() => setDiscordNote({ bad: true, text: 'The test message could not be sent.' }));
  };

  const tint = (text: string) =>
    tintParts(text, colours).map((p, i) => (
      <span key={i} style={p.colour ? { color: p.colour } : undefined}>
        {p.text}
      </span>
    ));
  const tintOption = (o?: { label?: string } | null) => <span>{o?.label ? tint(o.label) : '\u00a0'}</span>;
  // "Alert me about:": the name of the kind as it was, its example in brackets dimmer (the list is drawn outside the
  // window, so the colours are fixed per theme here)
  const kindOption = (o?: { label?: string } | null) => {
    const label = o?.label ?? '';
    const cut = label.indexOf(' (eg');
    if (cut < 0) return tintOption(o);
    return (
      <span>
        {label.slice(0, cut)}
        <span style={{ color: dark ? '#939ca7' : '#6b6b6b' }}>{tint(label.slice(cut))}</span>
      </span>
    );
  };

  // replace = the ids of the person's own alerts this one takes the place of
  const send = (replace: number[]) => {
    setError('');
    setAsk(null);
    const mine = (characters ?? []).filter(ch => (userCharacters ?? []).includes(ch.eve_id));
    const by = (mine.find(c => c.eve_id === mainCharacterEveId) ?? mine[0])?.name ?? '';
    const data =
      kind === 'system'
        ? { kind, name: picked?.name ?? name }
        : kind === 'desc'
          ? { kind, class: cls, effect, statics }
          : kind === 'sig'
            ? { kind, sig: sigText, class: sigCls, effect: sigEffect }
            : { kind, name: hub, jumps };
    outCommand<AlertStatus>({
      type: OutCommand.addAllianceAlert,
      data: {
        ...data,
        size: Number(size),
        life: Number(life),
        mass: Number(mass),
        hops: Number(hops),
        from: from === ANY_TIME ? null : Number(from),
        to: from === ANY_TIME ? null : Number(to),
        we: weekend,
        mark: sigMark,
        note,
        by,
        home: home === EVERY_HOME ? null : home,
        replace,
      },
    })
      .then(r => {
        if (r?.clash) setAsk(r.clash);
        else if (takeStatus(r)) {
          setName('');
          setNote('');
          setSigText('');
          setEditing(null);
        } else setError(r?.error ?? 'The alert could not be saved.');
      })
      .catch(() => setError('The alert could not be saved.'));
  };
  const add = () => send(editing !== null ? [editing] : []);
  const replaceIt = () => {
    if (ask) send([...(editing !== null ? [editing] : []), ask.id]);
  };
  const setActive = (id: number, on: boolean) =>
    outCommand<AlertStatus>({ type: OutCommand.setAllianceAlertActive, data: { id, on } })
      .then(r => {
        if (!takeStatus(r)) setError(r?.error ?? 'The alert could not be changed.');
      })
      .catch(() => setError('The alert could not be changed.'));
  const remove = (id: number) =>
    outCommand<AlertStatus>({ type: OutCommand.removeAllianceAlert, data: { id } })
      .then(r => {
        if (id === editing) setEditing(null);
        if (!takeStatus(r)) setError(r?.error ?? 'The alert could not be removed.');
      })
      .catch(() => setError('The alert could not be removed.'));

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

  const homes = status?.homes ?? [];
  const chainName = (id: string | null) => {
    const h = homes.find(x => x.id === id);
    return h ? (h.chain ?? h.name) : undefined;
  };
  const home = homes.length > 1 ? (homePick ?? homes[0].id) : EVERY_HOME;
  const alerts = status?.alerts ?? [];
  // the typed name is a whole system name (a wormhole system's number alone counts too)
  const typed = findText.trim().toLowerCase();
  const picked = typed
    ? found.find(f => f.name.toLowerCase() === typed || f.name.toLowerCase() === `j${typed}`)
    : undefined;
  const showList = listOpen && found.length > 0 && !(found.length === 1 && picked);
  const noMatch = typed.length >= 2 && foundFor === findText.trim() && found.length === 0;
  const pick = (f: AlertFound) => {
    if (kind === 'hub') setHub(f.name);
    else setName(f.name);
    setListOpen(false);
    setHi(-1);
  };
  // loads one of the person's alerts back into the rows of the window
  const edit = (a: AlertRow) => {
    const d = a.data ?? {};
    setError('');
    setAsk(null);
    setEditing(a.id);
    setKind(a.kind);
    setFound([]);
    setFoundFor('');
    if (a.kind === 'system') setName(d.name ?? '');
    if (a.kind === 'desc') {
      setCls(d.class ?? 'C4');
      setEffect(d.effect ?? 'any');
      setStatics(d.statics ?? []);
    }
    if (a.kind === 'sig') {
      setSigText(d.sig ?? '');
      setSigCls(d.class ?? ANY_CLASS);
      setSigEffect(d.effect ?? 'any');
    }
    setSigMark(typeof d.mark === 'boolean' ? d.mark : markStart(a.kind));
    if (a.kind === 'hub') {
      setHub(d.name ?? ALERT_HUB_START);
      setJumps(d.jumps ?? ALERT_JUMPS_START);
    }
    setSize(String(d.size ?? 0));
    setLife(String(d.life ?? 0));
    setMass(String(d.mass ?? 0));
    setHops(String(d.hops ?? 0));
    const timed = typeof d.from === 'number' && typeof d.to === 'number';
    setFrom(timed ? String(d.from) : ANY_TIME);
    setTo(timed ? String(d.to) : TO_START);
    setWeekend(d.we === true);
    setNote(d.note ?? '');
    const h = d.home != null ? String(d.home) : EVERY_HOME;
    setHome(h === EVERY_HOME || homes.some(x => x.id === h) ? h : null);
  };
  const cancelEdit = () => {
    setEditing(null);
    setAsk(null);
    setError('');
    setName('');
    setNote('');
    setSigText('');
  };
  const canAdd =
    kind === 'system'
      ? name.trim() !== ''
      : kind === 'desc'
        ? fits > 0
        : kind === 'sig'
          ? sigText.trim().length >= 3 && hops !== '0'
          : hub.trim() !== '';

  // a name box with the list of found systems hanging below it (so nothing in the window moves)
  const findBox = (value: string, setValue: (v: string) => void) => (
    <span className={classes.Find}>
      <input
        className={classes.Input}
        value={value}
        maxLength={30}
        onChange={e => {
          setValue(e.target.value);
          setListOpen(true);
          setAsk(null);
        }}
        onFocus={() => setListOpen(true)}
        onBlur={() => setListOpen(false)}
        onKeyDown={e => {
          stopKeys(e);
          if (e.key === 'ArrowDown' && showList) {
            e.preventDefault();
            setHi(i => Math.min(i + 1, found.length - 1));
          } else if (e.key === 'ArrowUp' && showList) {
            e.preventDefault();
            setHi(i => Math.max(i - 1, 0));
          } else if (e.key === 'Escape') setListOpen(false);
          else if (e.key === 'Enter') {
            if (showList && found[hi]) pick(found[hi]);
            else if (canAdd) add();
          }
        }}
      />
      {showList && (
        <div className={classes.FindList}>
          {found.map((f, i) => (
            <div
              key={f.name}
              className={clsx(classes.FindRow, { [classes.FindRowOn]: i === hi })}
              onMouseDown={e => e.preventDefault()}
              onMouseEnter={() => setHi(i)}
              onClick={() => pick(f)}
            >
              <span className={classes.FindName}>{f.name}</span>
              <span className={classes.FindDetail}>{tint(f.detail)}</span>
            </div>
          ))}
        </div>
      )}
    </span>
  );
  // the line under a name box: the picked system and what it is
  const pickedLine = (none: string) => (
    <div className={classes.Row}>
      <span className={classes.Label} />
      {picked ? (
        <span>
          <span className={classes.Strong}>{picked.name}</span>
          {picked.detail ? <>: {tint(picked.detail)}</> : ''}
        </span>
      ) : (
        <span className={classes.Dim}>{noMatch ? none : '\u00a0'}</span>
      )}
    </div>
  );

  return createPortal(
    <div
      className={clsx(classes.Box, dark ? classes.Dark : classes.Light)}
      style={pos ? { left: pos.x, top: pos.y } : { left: '50%', top: '8%', transform: 'translateX(-50%)' }}
    >
      <div className={classes.Head} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        <span>My system alerts</span>
        <button className={classes.Close} onPointerDown={e => e.stopPropagation()} onClick={closeAlerts}>
          ✕
        </button>
      </div>
      <div className={classes.Body} onMouseDownCapture={alignSoon} onKeyDownCapture={alignSoon}>
        <div className={classes.Row}>
          <span className={classes.Label}>Discord user number:</span>
          <input
            className={classes.Input}
            value={discord}
            maxLength={24}
            onChange={e => setDiscord(e.target.value)}
            onKeyDown={e => {
              stopKeys(e);
              if (e.key === 'Enter') saveDiscord();
            }}
          />
          <button type="button" className={classes.Btn} onClick={saveDiscord}>
            Save
          </button>
          <button type="button" className={classes.Btn} onClick={sendTest}>
            Send test message
          </button>
        </div>
        <div className={classes.Help}>
          To find your number: in Discord, right-click your own name in a server&apos;s member list, then &quot;Copy
          User ID&quot;.
          <br />
          No &quot;Copy User ID&quot; row? Discord settings (the cog), &quot;Developer&quot;, switch on &quot;Developer
          Mode&quot;.
        </div>
        {/* the line keeps its space, so nothing below it moves */}
        <div className={clsx(classes.Note, { [classes.Bad]: discordNote?.bad })}>{discordNote?.text ?? ' '}</div>
        {status?.sender === 'none' && (
          <div className={classes.Bad}>This map has no Discord webhook yet, so no message can be sent.</div>
        )}
        {status?.sender === 'off' && (
          <div className={classes.Bad}>Discord messages are switched off on this server.</div>
        )}

        <div className={classes.Section}>My alerts list</div>
        <div className={classes.ItemHead}>
          <span className={classes.ItemOn}>Alert Active</span>
          <span>Alert details</span>
        </div>
        <div className={classes.List}>
          {alerts.length === 0 && <div className={classes.Dim}>No alerts yet.</div>}
          {alerts.map(a => (
            <div
              key={a.id}
              className={clsx(classes.Item, {
                [classes.ItemOff]: a.on === false,
                [classes.ItemEdit]: a.id === editing,
              })}
            >
              <span className={classes.ItemOn}>
                <input
                  type="checkbox"
                  className={classes.Tick}
                  checked={a.on !== false}
                  onChange={e => setActive(a.id, e.target.checked)}
                />
              </span>
              <span className={classes.ItemMain}>
                <div className={classes.ItemText} data-al-tip={`<y>${a.text}</y>${a.note ? `\n${a.note}` : ''}`}>
                  {a.text}
                  {a.note && <span className={classes.ItemNote}> - {a.note}</span>}
                </div>
                {activeWords(a.data) && <div className={classes.Dim}>{activeWords(a.data)}</div>}
                {homes.length > 1 && (
                  <div className={classes.Dim}>Connected to: {(a.home && chainName(a.home)) || 'any home chain'}</div>
                )}
              </span>
              <button type="button" className={classes.Btn} onClick={() => edit(a)}>
                Edit
              </button>
              <button type="button" className={classes.Btn} onClick={() => remove(a.id)}>
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className={classes.Section}>{editing !== null ? 'Edit alert' : 'New alert'}</div>
        <div className={classes.Row}>
          <span className={classes.Label}>Alert me about:</span>
          <Dropdown
            className={classes.Drop}
            value={kind}
            options={KINDS}
            itemTemplate={kindOption}
            valueTemplate={kindOption}
            onChange={e => {
              setKind(e.value);
              if (editing === null) setSigMark(markStart(e.value));
              setError('');
              setAsk(null);
              setFound([]);
              setFoundFor('');
            }}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
        </div>

        {/* every kind's rows take the same space, so the rows below never move */}
        <div className={classes.Kind}>
          {kind === 'system' && (
            <>
              <div className={classes.Row}>
                <span className={classes.Label}>System name:</span>
                {findBox(name, setName)}
              </div>
              {pickedLine('No wormhole system name starts with that.')}
            </>
          )}
          {kind === 'desc' && (
            <>
              <div className={classes.Row}>
                <span className={classes.Label}>Class:</span>
                <Dropdown
                  className={classes.DropSmall}
                  value={cls}
                  options={classOptions}
                  itemTemplate={tintOption}
                  valueTemplate={tintOption}
                  onChange={e => pickClass(e.value)}
                  appendTo={document.body}
                  panelClassName={classes.DropPanel}
                  onShow={alignPanel}
                  scrollHeight="400px"
                />
                <span className={classes.Label2}>Effect:</span>
                <Dropdown
                  className={classes.Drop}
                  value={effect}
                  options={effectOptions}
                  itemTemplate={tintOption}
                  valueTemplate={tintOption}
                  onChange={e => setEffect(e.value)}
                  appendTo={document.body}
                  panelClassName={classes.DropPanel}
                  onShow={alignPanel}
                  scrollHeight="400px"
                />
              </div>
              <div className={classes.Row}>
                <span className={classes.Label}>Has a static to:</span>
                <span className={classes.Chips}>
                  {destOptions.map(d => {
                    const on = statics.includes(d);
                    const possible = on || countFits(options, cls, effect, [...statics, d]) > 0;
                    return (
                      <button
                        key={d}
                        type="button"
                        disabled={!possible}
                        className={clsx(classes.Chip, { [classes.ChipOn]: on })}
                        style={on ? undefined : { color: colours[destWord(d).toLowerCase()] }}
                        onClick={() => toggleStatic(d)}
                      >
                        {destWord(d)}
                      </button>
                    );
                  })}
                </span>
              </div>
              <div className={classes.Row}>
                <span className={classes.Label}>Systems that match:</span>
                <span className={classes.Strong}>
                  {fits} {fits === 1 ? 'system' : 'systems'}
                </span>
              </div>
            </>
          )}
          {kind === 'sig' && (
            <>
              <div className={classes.Row}>
                <span className={classes.Label}>Signature name contains:</span>
                <input
                  className={classes.Input}
                  value={sigText}
                  maxLength={40}
                  onChange={e => setSigText(e.target.value)}
                  onKeyDown={e => {
                    stopKeys(e);
                    if (e.key === 'Enter' && canAdd) add();
                  }}
                />
              </div>
              <div className={classes.Row}>
                <span className={classes.Label}>Class:</span>
                <Dropdown
                  className={classes.DropMid}
                  value={sigCls}
                  options={sigClassOptions}
                  itemTemplate={tintOption}
                  valueTemplate={tintOption}
                  onChange={e => pickSigClass(e.value)}
                  appendTo={document.body}
                  panelClassName={classes.DropPanel}
                  onShow={alignPanel}
                  scrollHeight="400px"
                />
                <span className={classes.Label2}>Effect:</span>
                <Dropdown
                  className={classes.Drop}
                  value={sigEffect}
                  options={sigEffectOptions}
                  itemTemplate={tintOption}
                  valueTemplate={tintOption}
                  onChange={e => setSigEffect(e.value)}
                  appendTo={document.body}
                  panelClassName={classes.DropPanel}
                  onShow={alignPanel}
                  scrollHeight="400px"
                />
              </div>
            </>
          )}
          {kind === 'hub' && (
            <>
              <div className={classes.Row}>
                <span className={classes.Label}>System of interest:</span>
                {findBox(hub, setHub)}
              </div>
              {pickedLine('No k-space system name starts with that.')}
              <div className={classes.Row}>
                <span className={classes.Label}>Max number of gate jumps from the WH chain:</span>
                <Dropdown
                  className={classes.Drop}
                  value={jumps}
                  options={JUMPS}
                  onChange={e => setJumps(e.value)}
                  appendTo={document.body}
                  panelClassName={classes.DropPanel}
                  onShow={alignPanel}
                  scrollHeight="400px"
                />
              </div>
            </>
          )}
        </div>

        {/* the same four rows for every kind of alert: the route from the Home to what is found */}
        {homes.length > 1 && (
          <div className={classes.Row}>
            <span className={classes.Label}>Home chain:</span>
            <Dropdown
              className={classes.Drop}
              value={home}
              options={[
                ...homes.map(h => ({ label: h.chain ?? h.name, value: h.id })),
                { label: 'Any home chain', value: EVERY_HOME },
              ]}
              onChange={e => setHome(e.value)}
              appendTo={document.body}
              panelClassName={classes.DropPanel}
              onShow={alignPanel}
              scrollHeight="400px"
            />
          </div>
        )}

        <div className={classes.Row}>
          <span className={classes.Label}>Wormhole connections from Home:</span>
          <Dropdown
            className={classes.Drop}
            value={hops}
            options={kind === 'sig' ? HOPS.slice(1) : HOPS}
            placeholder="Pick a number"
            onChange={e => setHops(e.value)}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
        </div>

        <div className={classes.Row}>
          <span className={classes.Label}>Minimum connection size:</span>
          <Dropdown
            className={classes.Drop}
            value={size}
            options={SIZES}
            onChange={e => setSize(e.value)}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
        </div>

        <div className={classes.Row}>
          <span className={classes.Label}>Minimum time left:</span>
          <Dropdown
            className={classes.Drop}
            value={life}
            options={LIFES}
            onChange={e => setLife(e.value)}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
        </div>

        <div className={classes.Row}>
          <span className={classes.Label}>Mass status:</span>
          <Dropdown
            className={classes.Drop}
            value={mass}
            options={MASSES}
            onChange={e => setMass(e.value)}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
        </div>

        <div className={classes.Row}>
          <span className={classes.Label}>Alert active between (EVE time):</span>
          <Dropdown
            className={classes.Drop}
            value={from}
            options={FROMS}
            onChange={e => setFrom(e.value)}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
          <span className={clsx(classes.And, { [classes.Hidden]: from === ANY_TIME })}>and</span>
          <Dropdown
            className={clsx(classes.Drop, { [classes.Hidden]: from === ANY_TIME })}
            value={to}
            options={TIMES}
            onChange={e => setTo(e.value)}
            appendTo={document.body}
            panelClassName={classes.DropPanel}
            onShow={alignPanel}
            scrollHeight="400px"
          />
        </div>

        <div className={classes.Row}>
          <span className={classes.Label} />
          <label className={classes.TickLabel}>
            <input
              type="checkbox"
              className={classes.Tick}
              checked={weekend}
              onChange={e => setWeekend(e.target.checked)}
            />
            Only at the weekend <span className={classes.Dim}>(Saturday and Sunday, EVE time)</span>
          </label>
        </div>
        <div className={classes.Note}>
          {
            "Adding an 'active time' filter helps cut down on adding 'wanteds' to systems when you're not online to take advantage of them :)"
          }
        </div>

        <div className={classes.Row}>
          <span className={classes.Label}>{"Show a 'Wanted' on the system?"}</span>
          <input
            type="checkbox"
            className={classes.Tick}
            checked={sigMark}
            onChange={e => setSigMark(e.target.checked)}
          />
        </div>

        <div className={classes.Row}>
          <span className={classes.Label}>
            Text to show on the WANTED system:
            <div className={classes.LabelSub}>(people will see this when the WH is found)</div>
          </span>
          <input
            className={classes.Input}
            value={note}
            maxLength={80}
            onChange={e => setNote(e.target.value)}
            onKeyDown={stopKeys}
          />
        </div>

        {/* the line keeps its height, so nothing below it moves */}
        <div className={classes.AskRow}>
          <span className={classes.Bad}>
            {ask ? `You already have an alert for ${ask.name}! Replace it?` : error || '\u00a0'}
          </span>
          {ask && (
            <>
              <button type="button" className={classes.Btn} onClick={replaceIt}>
                Replace
              </button>
              <button type="button" className={classes.Btn} onClick={() => setAsk(null)}>
                Don&apos;t replace
              </button>
            </>
          )}
        </div>
        {/* the two buttons of an alert being changed keep their space while hidden */}
        <div className={classes.Actions}>
          <span />
          <button type="button" className={classes.Add} disabled={!canAdd || editing !== null} onClick={add}>
            Add alert
          </button>
          <span className={clsx(classes.EditBtns, { [classes.Hidden]: editing === null })}>
            <button type="button" className={classes.Add} disabled={!canAdd} onClick={add}>
              Save changes
            </button>
            <button type="button" className={classes.Btn} onClick={cancelEdit}>
              Cancel
            </button>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
};
