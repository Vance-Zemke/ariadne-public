// Alliance Map theme: when a hand-written text on a system (its custom name, its custom label) was written, and by
// whom, for the hover on that text.
// Saved on the SYSTEM inside its existing `labels` JSON text (like the home marker, allianceHome.ts), under "alNote":
//   { "n": { "v": "<the custom name>", "t": "<ISO time>", "by": "<character name>" }, "l": { same for the custom label } }
// `v` is the text the note belongs to. A text changed some other way (Undo, another theme, a tool) no longer
// matches it, and then no age is shown rather than a wrong one.
import { commsOrName } from '@/hooks/Mapper/components/map/components/AllianceComms/allianceComms';
import { bubblerName } from '@/hooks/Mapper/components/map/components/AllianceEnds/allianceEnds';

const NOTE_KEY = 'alNote';
export type NoteKind = 'n' | 'l'; // n = custom name, l = custom label
type Note = { v?: unknown; t?: unknown; by?: unknown };

// "25 mins", then "3 hrs 12 mins", then "2 days 5 hrs"
export const fmtAge = (iso?: string) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (isNaN(t)) return '';
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  const p = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (m < 60) return p(m, 'min');
  if (m < 1440) return `${p(Math.floor(m / 60), 'hr')} ${p(m % 60, 'min')}`;
  return `${p(Math.floor(m / 1440), 'day')} ${p(Math.floor((m % 1440) / 60), 'hr')}`;
};

type Char = { eve_id: string; name: string; online: boolean; location: { solar_system_id: number | null } | null };

// who is writing: this person's character in that system, else their main character, else their first one
export function noteWriter(
  characters: Char[] | null | undefined,
  mine: string[] | null | undefined,
  mainEveId: string | null | undefined,
  systemId: string,
): string {
  const all = characters ?? [];
  const my = all.filter(c => (mine ?? []).includes(c.eve_id)).sort((a, b) => a.name.localeCompare(b.name));
  return bubblerName(my, systemId, mainEveId, all.find(c => c.eve_id === mainEveId)?.name ?? '');
}

// the labels JSON text with the notes brought up to date: a text that changed gets a new time and writer, an
// emptied text loses its note, an unchanged text keeps what it had. Anything else in the labels is kept.
export function withNotes(
  labelsJson: string,
  texts: Partial<Record<NoteKind, { old: string; now: string }>>,
  by: string,
): string {
  try {
    const o = JSON.parse(labelsJson);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return labelsJson;
    const notes: Record<string, Note> = o[NOTE_KEY] && typeof o[NOTE_KEY] === 'object' ? { ...o[NOTE_KEY] } : {};
    for (const [kind, x] of Object.entries(texts)) {
      if (!x) continue;
      if (!x.now) delete notes[kind];
      else if (x.now !== x.old) notes[kind] = { v: x.now, t: new Date().toISOString(), ...(by ? { by } : {}) };
    }
    if (Object.keys(notes).length) o[NOTE_KEY] = notes;
    else delete o[NOTE_KEY];
    return JSON.stringify(o);
  } catch {
    return labelsJson;
  }
}

// the hover for a hand-written text, or undefined when nothing is known about it.
// text: what the system shows now (left out for the custom label: the labels' own one is used)
export function noteTip(labels: string | null | undefined, kind: NoteKind, text?: string | null): string | undefined {
  if (!labels || !labels.includes(NOTE_KEY)) return undefined;
  try {
    const o = JSON.parse(labels);
    const n: Note | undefined = o?.[NOTE_KEY]?.[kind];
    const shown = kind === 'l' ? o?.customLabel : text;
    if (!n || typeof n.t !== 'string' || !n.v || n.v !== shown) return undefined;
    const by = typeof n.by === 'string' && n.by ? `\nBy: <b>${commsOrName(n.by)}</b>` : '';
    const full = kind === 'n' ? `${shown}\n` : ''; // the whole name: the system cuts a long one off
    return `${full}Written: {age:${n.t}} ago${by}`;
  } catch {
    return undefined;
  }
}
