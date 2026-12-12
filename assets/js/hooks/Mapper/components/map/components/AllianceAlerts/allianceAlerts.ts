// Alliance Map theme — "My system alerts" (bug 160): a person's own list of alerts (a named system, a kind of
// wormhole system, a k-space system close to a hub). The server watches the chain and sends that person a Discord
// message when something fitting joins it; everyone on the map then sees a "WANTED" mark on that system for as long
// as it stays in the chain. This file: is the window open, the marks, and the small helpers of the window.
import { useEffect, useSyncExternalStore } from 'react';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers.ts';
import { commsOrName } from '@/hooks/Mapper/components/map/components/AllianceComms/allianceComms';

const makeStore = <T>(start: T) => {
  let value = start;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (v: T) => {
      if (v === value) return;
      value = v;
      subs.forEach(f => f());
    },
    sub: (f: () => void) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
};

// ---- the window --------------------------------------------------------------------------------------------
const open = makeStore(false);
export const openAlerts = () => open.set(true);
export const closeAlerts = () => open.set(false);
export const useAlertsOpen = () => useSyncExternalStore(open.sub, open.get);

// ---- the marks ---------------------------------------------------------------------------------------------
export type Want = { by: string; text: string; note?: string; kind?: 'system' | 'desc' | 'hub' | 'sig' };
type Mark = { sys: string; wants: Want[] };
type MarksPayload = { wanted?: Mark[] };

// system id → the hover text of its mark (a plain text, so a system redraws only when its own text changes)
const tips = makeStore<Map<string, string>>(new Map());
let loaded = false;

const KIND_WORDS: Record<string, string> = {
  system: 'WH proximity',
  hub: 'K-Space proximity',
  sig: 'Signature proximity',
  desc: 'Wormhole Type',
};
const KIND_ORDER = ['system', 'hub', 'sig', 'desc'];

// the first letter says how the mark looks: 'q' = quiet (only "k-space system is near the chain" alerts), 'l' = loud.
// Then the hover text: how many people want it, then per type and alert text who wants it.
const tipOf = (wants: Want[]) => {
  const people = new Set(wants.map(w => w.by)).size;
  const groups = new Map<string, Want[]>();
  [...wants]
    .sort((a, b) => KIND_ORDER.indexOf(a.kind ?? 'system') - KIND_ORDER.indexOf(b.kind ?? 'system'))
    .forEach(w => {
      const k = `${w.kind ?? ''}|${w.text}`;
      groups.set(k, [...(groups.get(k) ?? []), w]);
    });
  const lines = [`Wanted by ${people} ${people === 1 ? 'person' : 'people'}`];
  groups.forEach(ws => {
    const kind = ws[0].kind;
    if (kind && KIND_WORDS[kind]) lines.push(`<g>Type: ${KIND_WORDS[kind]}</g>`);
    lines.push(`<y>${ws[0].text}</y>`);
    lines.push(`Wanted by: ${ws.map(w => `<b>${commsOrName(w.by) || 'someone'}</b>`).join(', ')}`);
    ws.forEach(w => w.note && lines.push(`Info: ${w.note}`));
  });
  const quiet = wants.every(w => w.kind === 'hub');
  return (quiet ? 'q' : 'l') + lines.join('\n');
};

const take = (p?: MarksPayload | null) => {
  if (!p || !Array.isArray(p.wanted)) return false;
  tips.set(new Map(p.wanted.filter(m => m.wants?.length).map(m => [String(m.sys), tipOf(m.wants)])));
  return true;
};

/** the hover text of this system's "WANTED" mark, '' = no mark */
export const useWantedTip = (systemId: string) =>
  useSyncExternalStore(tips.sub, () => (tips.get().get(String(systemId)) ?? '').slice(1));

/** true = every alert that found this system is a "k-space system is near the chain" one: the mark is drawn quieter */
export const useWantedQuiet = (systemId: string) =>
  useSyncExternalStore(tips.sub, () => (tips.get().get(String(systemId)) ?? '')[0] === 'q');

// Runs all the time the map is open: loads the marks and takes every change. An ask sent while the map page is
// still starting gets no answer at all, so the first ask is repeated until one is answered.
export const useAlertMarksHost = (outCommand: OutCommandHandler) => {
  useEffect(() => {
    let tries = 0;
    const ask = () =>
      outCommand<MarksPayload>({ type: OutCommand.getAllianceAlertMarks, data: {} })
        .then(r => {
          if (take(r)) loaded = true;
        })
        .catch(e => console.warn('[AllianceAlerts] could not load the marks', e));
    ask();
    const t = setInterval(() => {
      tries += 1;
      if (loaded || tries > 24) clearInterval(t);
      else ask();
    }, 5000);
    return () => clearInterval(t);
  }, [outCommand]);

  useMapEventListener(ev => {
    if (ev.name === Commands.allianceRegionPings) take(ev.data as MarksPayload);
  });
};

// ---- the window's helpers ----------------------------------------------------------------------------------
export type AlertRow = {
  id: number;
  kind: 'system' | 'desc' | 'hub' | 'sig';
  text: string;
  note?: string;
  on?: boolean;
  home: string | null;
  /** what the alert was made from, so the window can load it back in to be changed */
  data?: {
    name?: string;
    class?: string;
    effect?: string;
    statics?: string[];
    jumps?: number;
    size?: number;
    life?: number;
    mass?: number;
    hops?: number;
    from?: number;
    to?: number;
    we?: boolean;
    home?: number | null;
    note?: string;
    /** a signature alert: the part of the signature's name */
    sig?: string;
    /** whether the system found gets the mark (not said: a signature alert does not, every other kind does) */
    mark?: boolean;
  };
};
/** a system found by the start of its name, and what kind of system it is */
export type AlertFound = { name: string; detail: string };
export type AlertHome = { id: string; name: string; chain?: string };
export type AlertStatus = {
  ok?: boolean;
  error?: string;
  /** the person already has an alert for this named system: the window asks whether to replace it */
  clash?: { id: number; name: string };
  alerts?: AlertRow[];
  discord_id?: string;
  sender?: 'ok' | 'off' | 'none';
  homes?: AlertHome[];
  max?: number;
};
/** one kind of wormhole system that exists: [class, effect ("none" = no effect), where its statics lead, how many] */
export type AlertOption = [string, string, string[], number];

export const ALERT_JUMPS_START = 5;
export const ALERT_JUMPS_MAX = 20;
export const ALERT_HUB_START = 'Jita';

const DEST_ORDER = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'hs', 'ls', 'ns'];
export const destWord = (d: string) =>
  d === 'hs' ? 'High-sec' : d === 'ls' ? 'Low-sec' : d === 'ns' ? 'Null-sec' : d.charAt(0).toUpperCase() + d.slice(1);
export const sortDests = (list: string[]) =>
  [...list].sort((a, b) => {
    const ia = DEST_ORDER.indexOf(a);
    const ib = DEST_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });

// ---- the map's own colours for a class, an effect and a kind of space -----------------------------------------
// The window and the lists of its drop-downs sit outside the theme box, so the colours are read from the theme.
const EFFECT_VARS: Record<string, string> = {
  pulsar: 'pulsar',
  magnetar: 'magnetar',
  'wolf-rayet star': 'wolfRayet',
  'wolf-rayet': 'wolfRayet',
  'cataclysmic variable': 'cataclysmicVariable',
  'red giant': 'redGiant',
  'black hole': 'blackHole',
};
const SEC_VARS: Record<string, string[]> = {
  'high-sec': ['--al-h', '--eve-wh-type-color-high'],
  'low-sec': ['--al-l', '--eve-wh-type-color-low'],
  'null-sec': ['--al-n', '--eve-wh-type-color-null'],
};
/** word in small letters ('c4', 'pulsar', 'high-sec') => its colour on the map */
export const readInfoColours = (dark: boolean): Record<string, string> => {
  const root = document.querySelector('.alliance-dark-theme, .alliance-theme') ?? document.documentElement;
  const cs = getComputedStyle(root);
  const out: Record<string, string> = {};
  const put = (word: string, vars: string[]) => {
    const v = vars.map(n => cs.getPropertyValue(n).trim()).find(x => x);
    if (v) out[word] = v;
  };
  ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c13'].forEach(c => put(c, [`--eve-wh-type-color-${c}`]));
  Object.entries(SEC_VARS).forEach(([word, vars]) => put(word, vars));
  Object.entries(EFFECT_VARS).forEach(([word, v]) => {
    // the map's Black Hole colour is near black: it cannot be read on the dark window
    if (!(dark && word === 'black hole')) put(word, [`--eve-effect-${v}`]);
  });
  return out;
};
const INFO_WORD =
  /(\bC(?:1[0-3]|[1-9])\b|\b[A-Z][0-9]{3}\b|\b(?:high|low|null)-sec\b(?: -?[0-9]\.[0-9])?|Wolf-Rayet Star|Wolf-Rayet|Cataclysmic Variable|Black Hole|Red Giant|Pulsar|Magnetar)/i;
const SEC_WORD = /^(high|low|null)-sec/i;
const CODE_WORD = /^[A-Z][0-9]{3}$/;
/** a text cut into pieces, each with the map's colour for what it names (none = plain text) */
export const tintParts = (text: string, colours: Record<string, string>): { text: string; colour?: string }[] => {
  const parts = text.split(INFO_WORD);
  const colourOf = (word?: string) => {
    if (!word) return undefined;
    const sec = word.match(SEC_WORD);
    return colours[(sec ? sec[0] : word).toLowerCase()];
  };
  return parts
    .map((p, i) => {
      if (i % 2 === 0) return { text: p };
      // a wormhole code takes the colour of where it leads ("N766 to C2")
      if (CODE_WORD.test(p) && !/^C(1[0-3]|[1-9])$/.test(p))
        return { text: p, colour: parts[i + 1] === ' to ' ? colourOf(parts[i + 2]) : undefined };
      return { text: p, colour: colourOf(p) };
    })
    .filter(p => p.text !== '');
};

/** how many systems are of this class, have this effect ('any' = whatever) and a static to every one of `statics` */
export const countFits = (options: AlertOption[], cls: string, effect: string, statics: string[]) =>
  options.reduce(
    (n, [c, e, dests, count]) =>
      c === cls && (effect === 'any' || e === effect) && statics.every(s => dests.includes(s)) ? n + count : n,
    0,
  );
