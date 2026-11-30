// Alliance Map theme — what is saved on each END of a connection: bubbles and who is watching it.
// Like the earlier EVE Dash Map (wormholes.json: bubbles { systemId: time }, props.watch { systemId: [..] }),
// but kept in Wanderer's own connection field `custom_info` (JSON text), so it is saved on the server
// and everyone on the map sees the same thing. Anything else already in custom_info is kept.
import { SOLAR_SYSTEM_CLASS_IDS } from '@/hooks/Mapper/components/map/constants';
import { isWormholeSpace } from '@/hooks/Mapper/components/map/helpers/isWormholeSpace';
import { commsOf, commsOrName } from '@/hooks/Mapper/components/map/components/AllianceComms/allianceComms';

export type Watcher = {
  id: string; // character eve_id
  name: string; // character name
  main?: string; // the owner's main character name (shown in brackets), empty when this IS the main
  at?: string; // since when (ISO time)
  anim?: 'new' | 'gone'; // ONLY while drawing (allianceMarkAnim.ts) — never saved
};

// a flag on a connection (allianceFlags.ts): a short message for a time its writer picks
export type Flag = {
  id: string;
  by: string; // character name of who set it
  byId?: string; // that character's eve_id (the comms name is looked up live from it)
  text: string;
  at: string; // when it was set (ISO time)
  until: string; // when it runs out (ISO time)
};

export type EndsInfo = {
  bubbles: Record<string, string>; // solar system id → since when
  bubbledBy?: Record<string, string>; // solar system id → who marked it bubbled (14 Oct 2026)
  watch: Record<string, Watcher[]>; // solar system id → who's watching that end
  flags?: Flag[]; // on the connection as a whole
};

type Parsed = { rest: Record<string, unknown>; ends: EndsInfo };

const KEY = 'alliance';

export function parseEnds(customInfo?: string | null): Parsed {
  const ends: EndsInfo = { bubbles: {}, watch: {} };
  if (!customInfo) return { rest: {}, ends };
  let obj: unknown;
  try {
    obj = JSON.parse(customInfo);
  } catch {
    return { rest: { text: customInfo }, ends }; // not ours (plain text from another tool): keep it
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { rest: { text: customInfo }, ends };
  const { [KEY]: mine, ...rest } = obj as Record<string, unknown>;
  const m = (mine && typeof mine === 'object' ? mine : {}) as Partial<EndsInfo>;
  if (m.bubbles && typeof m.bubbles === 'object') {
    for (const [s, v] of Object.entries(m.bubbles)) if (v) ends.bubbles[s] = String(v);
  }
  if (m.bubbledBy && typeof m.bubbledBy === 'object') {
    const by: Record<string, string> = {};
    for (const [s, v] of Object.entries(m.bubbledBy)) if (v && ends.bubbles[s]) by[s] = String(v);
    if (Object.keys(by).length) ends.bubbledBy = by;
  }
  if (m.watch && typeof m.watch === 'object') {
    for (const [s, l] of Object.entries(m.watch)) {
      const list = Array.isArray(l) ? l.filter(w => w && w.id && w.name) : [];
      if (list.length) ends.watch[s] = list;
    }
  }
  if (Array.isArray(m.flags)) {
    const list = m.flags.filter(f => f && f.id && f.by && f.at && f.until);
    if (list.length) ends.flags = list.map(f => ({ ...f, text: String(f.text ?? '') }));
  }
  return { rest, ends };
}

// back to the text saved on the server (null = nothing left at all)
export function serializeEnds({ rest, ends }: Parsed): string | null {
  const mine: Partial<EndsInfo> = {};
  if (Object.keys(ends.bubbles).length) mine.bubbles = ends.bubbles;
  const by = Object.fromEntries(Object.entries(ends.bubbledBy ?? {}).filter(([k, v]) => v && ends.bubbles[k]));
  if (Object.keys(by).length) mine.bubbledBy = by;
  const watch = Object.fromEntries(Object.entries(ends.watch).filter(([, l]) => l.length));
  if (Object.keys(watch).length) mine.watch = watch;
  // a flag past its time is not saved again
  const flags = (ends.flags ?? []).filter(f => new Date(f.until).getTime() > Date.now());
  if (flags.length) mine.flags = flags;
  const out: Record<string, unknown> = { ...rest };
  if (Object.keys(mine).length) out[KEY] = mine;
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

// Should this watcher come off the end in system `sys`? Yes when the map knows the character and it is
// logged off, or it is seen in a different system. Unknown character / no location = leave it alone.
// Same rule will be used for watchers on structures (keyed by their system too).
export function watcherGone(
  sys: string,
  ch: { online: boolean; location: { solar_system_id: number | null } | null } | undefined,
): boolean {
  if (!ch) return false;
  if (!ch.online) return true;
  const now = ch.location?.solar_system_id;
  return now != null && String(now) !== sys;
}

// "Some Alt (Timmy)"
// bug 71 (6 Nov 2026): ONLY the owner's comms name (live from the map's characters) goes in brackets.
// Wanderer's "Main character" is never shown as a label (people often use it for their main scanner); an old saved
// `main` in 'eyes' is ignored. No comms name = no brackets.
export const watchMain = (w: Watcher) => commsOf(w.id);
export const watchLabel = (w: Watcher) => {
  const m = watchMain(w);
  return m ? `${w.name} (${m})` : w.name;
};

// The words next to an eye: each watcher's name on its own line, then their main in brackets — watchers
// with the same main share one "(Main)" line. A line keeps the watcher's `anim` (a "(Main)" line only
// when every name above it has the same one), so a name that just came / went can blink on its own.
export type EyeLine = { t: string; main: boolean; anim?: 'new' | 'gone' };
export function eyeLines(list: Watcher[]): EyeLine[] {
  const lines: EyeLine[] = [];
  const groups: { h: string; n: Watcher[] }[] = [];
  for (const v of list) {
    const h = watchMain(v);
    const g = groups.find(x => x.h === h);
    if (g) g.n.push(v);
    else groups.push({ h, n: [v] });
  }
  for (const g of groups) {
    for (const v of g.n) lines.push({ t: v.name, main: false, anim: v.anim });
    if (g.h) {
      const a = g.n[0].anim;
      lines.push({ t: `(${g.h})`, main: true, anim: g.n.every(v => v.anim === a) ? a : undefined });
    }
  }
  return lines;
}

// hover text for 'eyes' that are fading out (17 Oct 2026)
export const goneEyesTip = (gone: Watcher[]) =>
  `<r>'eyes' just gone</r>\nWas watching: ${gone.map(x => `<b>${watchLabel(x)}</b>`).join(', ')}`;

// Bubbles can only be used in wormhole space and null-sec (not high-sec, low-sec, Pochven or Zarzakh)
export const bubbleOk = (systemClass: number | undefined) =>
  systemClass != null && (isWormholeSpace(systemClass) || systemClass === SOLAR_SYSTEM_CLASS_IDS.ns);

// A character watches EITHER one connection end OR structures (several are fine, all in one system) OR one end of
// a gate line on the region map (bug 189).
// Each layer registers how to take a character off its things, so the other layers can call it.
type Dropper = (charId: string) => void;
type WatchKind = 'ends' | 'structs' | 'gates';
const droppers: Record<WatchKind, Dropper | null> = { ends: null, structs: null, gates: null };
export const registerWatchDropper = (kind: WatchKind, fn: Dropper | null) => {
  droppers[kind] = fn;
};
export const dropWatcherFrom = (kind: WatchKind, charId: string) => droppers[kind]?.(charId);

// Who is marking something bubbled in system `sys`: one of your characters that is in that system
// (bug 71, 6 Nov 2026: no main in brackets any more), otherwise your main (14 Oct 2026).
export function bubblerName(
  mine: { eve_id: string; name: string; online: boolean; location: { solar_system_id: number | null } | null }[],
  sys: string,
  _mainId: string | null | undefined, // no longer used (bug 71) — kept so the callers stay unchanged
  mainName: string,
): string {
  const here = mine.find(
    c => c.online && c.location?.solar_system_id != null && String(c.location.solar_system_id) === sys,
  );
  if (here) return here.name; // bug 71: no main name in brackets any more
  return mainName || mine[0]?.name || '';
}

// Hover text for a bubbled / watched thing (connection end or structure) — 14 Oct 2026.
// Colour marks read by AllianceTips: <r>red</r>, <b>blue = alliance mates</b>, <g>light grey</g>;
// {since:<ISO time>} becomes "25 mins" etc. at hover time.
// Order: title, bubbled since (red), reported by (blue), watching since, watching (blue), right-click help (grey).
// justGone: extra red lines while something fades out ("Bubble just removed", "'eyes' just gone: …")
// noBubble: bubbles can't be used there, so the help doesn't offer it
export function markTip(
  title: string,
  bubAt?: string,
  bubBy?: string,
  watchers?: Watcher[],
  justGone?: string[],
  noBubble?: boolean,
  flagLines?: string[], // flags on the connection (flagTipLines)
): string {
  const w = watchers ?? [];
  const firstAt = w
    .map(x => x.at)
    .filter((x): x is string => !!x)
    .sort()[0];
  return [
    title,
    ...(flagLines ?? []),
    bubAt ? `<r>Bubbled since: {since:${bubAt}}</r>` : '',
    bubAt && bubBy ? `Reported by: <b>${commsOrName(bubBy)}</b>` : '',
    firstAt ? `Watching since: {since:${firstAt}}` : '',
    w.length ? `Watching: ${w.map(x => `<b>${watchLabel(x)}</b>`).join(', ')}` : '',
    ...(justGone ?? []),
    noBubble
      ? `<g>Right-click to add 'eyes'</g>`
      : `<g>${bubAt ? 'Right-click to remove bubble' : 'Right-click to report bubble'}\nRight-click to add 'eyes'</g>`,
  ]
    .filter(Boolean)
    .join('\n');
}
