// Alliance Map theme — rally on a WORMHOLE (connection end) or a STRUCTURE, not just a whole system
// (14 Oct 2026). Wanderer's own rally ping only knows the system, so the chosen target is saved on the
// SYSTEM, inside its existing `labels` JSON text (same place as the home marker and structure bubbles), under
// the key "alRally":  { ..., "alRally": { "k": "c" | "s" | "g", "id": "<connection id | structure id | signature id e.g. ABC-123>", "at": "<time>" } }
// "at" = when it was chosen. It only counts while a rally ping in that system was made at (about) the same
// time, so an old choice can never stick to a newer rally (e.g. one pinged on "Whole system" later).
import { useMemo } from 'react';
import { skipUndo } from '../AllianceUndo/allianceUndoStore';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { PingData, PingType } from '@/hooks/Mapper/types/ping';
import { labelsObject } from '../AllianceStructures/allianceStructMarks';
import { structureKind } from '../AllianceStructures/allianceStructures';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
// Wanderer's own "has this signature been scanned down yet" check (state 2 = fully identified,
// i.e. warpable) — reused so a rally can't be put on a signature nobody can warp to yet (15 Oct 2026)
import { getState as sigGetState } from '@/hooks/Mapper/components/mapInterface/widgets/SystemSignatures/helpers/getState';
import { ConnectionType } from '@/hooks/Mapper/types/connection';
import { SystemSignature } from '@/hooks/Mapper/types/signatures';

export type RallyKind = 'c' | 's' | 'g'; // c = connection (wormhole end), s = structure, g = signature
// t / ln (signatures only): its name and the system its wormhole leads to, saved with it so the map label
// never has to ask the server for the signature list
export type RallyTarget = { k: RallyKind; id: string; at: string; t?: string; ln?: string };
export type RallyChoice = { k: RallyKind; id: string; t?: string; ln?: string } | null; // null = whole system

const KEY = 'alRally';
const MATCH_MS = 10 * 60 * 1000; // chosen within 10 minutes of the ping (allows for clocks being a bit apart)

export function parseRallyTarget(labels: string | null | undefined): RallyTarget | null {
  if (!labels || !labels.includes(KEY)) return null;
  const raw = labelsObject(labels)[KEY] as Partial<RallyTarget> | undefined;
  if (!raw || (raw.k !== 'c' && raw.k !== 's' && raw.k !== 'g') || !raw.id || !raw.at) return null;
  return {
    k: raw.k,
    id: String(raw.id),
    at: String(raw.at),
    ...(raw.t ? { t: String(raw.t) } : {}),
    ...(raw.ln ? { ln: String(raw.ln) } : {}),
  };
}

// the labels text with the new target (null = take it off), everything else kept
export function setRallyTarget(labels: string | null | undefined, t: RallyTarget | null): string {
  const o = labelsObject(labels);
  if (t) o[KEY] = t;
  else delete o[KEY];
  if (!Array.isArray(o.labels)) o.labels = [];
  if (typeof o.customLabel !== 'string') o.customLabel = '';
  return JSON.stringify(o);
}

const timeOf = (v: unknown) => {
  const n = Number(v);
  if (!isNaN(n) && n > 0) return n < 1e12 ? n * 1000 : n; // seconds or milliseconds
  return Date.parse(String(v));
};

// the target that belongs to this rally ping (null = whole system)
export function rallyTargetFor(labels: string | null | undefined, ping: PingData | undefined): RallyTarget | null {
  if (!ping) return null;
  const t = parseRallyTarget(labels);
  if (!t) return null;
  const a = timeOf(ping.inserted_at);
  const b = Date.parse(t.at);
  if (isNaN(a) || isNaN(b) || Math.abs(a - b) > MATCH_MS) return null;
  return t;
}

// the rally ping on this map (Wanderer allows only one)
export function useRallyPing(): PingData | undefined {
  const {
    data: { pings },
  } = useMapRootState();
  return useMemo(() => pings.find(p => p.type === PingType.Rally), [pings]);
}

// saved straight before the ping itself (SystemPingDialog.tsx). "Whole system" takes an old choice off.
export function saveRallyTarget(
  outCommand: OutCommandHandler,
  systemId: string,
  labels: string | null | undefined,
  target: RallyChoice,
) {
  if (!target && !parseRallyTarget(labels)) return; // nothing to change
  // rally pings are never on the Undo list (16 Oct 2026)
  skipUndo(() =>
    outCommand({
      type: OutCommand.updateSystemLabels,
      data: {
        system_id: systemId,
        value: setRallyTarget(labels, target ? { ...target, at: new Date().toISOString() } : null),
      },
    }),
  );
}

// ── the connections of one system, as rally choices: "C3 J123456 Wormhole" (agreed wording, 14 Oct 2026) ──
export type RallyConnChoice = {
  id: string; // connection id
  otherId: string; // the system at the other end
  classTitle: string; // "C3", "0.9"…
  systemClass?: number;
  security?: string;
  name: string; // other system's name
  kind: string; // Wormhole / Stargate / Jump Bridge
};

type ConnLike = { id: string; source: string; target: string; type?: number };

export function rallyConnChoices(systemId: string, connections: ConnLike[]): RallyConnChoice[] {
  const out: RallyConnChoice[] = [];
  for (const c of connections) {
    if (c.source !== systemId && c.target !== systemId) continue;
    const otherId = c.source === systemId ? c.target : c.source;
    const st = getSystemStaticInfo(otherId);
    out.push({
      id: c.id,
      otherId,
      classTitle: st?.class_title ?? '?',
      systemClass: st?.system_class,
      security: st?.security,
      name: st?.solar_system_name ?? otherId,
      kind: c.type === ConnectionType.gate ? 'Stargate' : c.type === ConnectionType.bridge ? 'Jump Bridge' : 'Wormhole',
    });
  }
  // wormholes first, then by class and name
  const rank = (x: RallyConnChoice) => (x.kind === 'Wormhole' ? 0 : 1);
  return out.sort(
    (a, b) => rank(a) - rank(b) || a.classTitle.localeCompare(b.classTitle) || a.name.localeCompare(b.name),
  );
}

// ── bug 12 (30 Oct 2026): a wormhole system's name on a rally label = class in its class colour + the
// J number in grey ("C3 J123456"). Same colours as the class on the system boxes; the fallback (Wanderer's own
// dark themes, where our colour variables don't exist) = Alliance Dark's colours. null = not a wormhole system.
const WH_CLASS_FALLBACK: Record<string, string> = {
  C1: '#4cc3e6',
  C2: '#5f9ce8',
  C3: '#a9c94a',
  C4: '#e8945a',
  C5: '#f06b6b',
  C6: '#e55353',
  C13: '#c8c8c8',
};
export function whClassOf(systemId: string): { cls: string; colour: string; name: string } | null {
  const st = getSystemStaticInfo(systemId);
  const cls = st?.class_title;
  if (!st || !cls || !/^(C\d+|Thera|D)/.test(cls)) return null;
  const key = cls in WH_CLASS_FALLBACK ? cls : cls.startsWith('C13') ? 'C13' : '';
  const colour = key ? `var(--al-${key.toLowerCase()}, ${WH_CLASS_FALLBACK[key]})` : 'inherit';
  return { cls, colour, name: st.solar_system_name ?? systemId };
}

// bug 12 (30 Oct 2026): the "at the 0.4 Baratar WH" / "at the C4 J654321 WH" line in parts — the
// security number / wormhole class in its colour, the system name in light grey (like line 1). Other spots
// (signature, structure) stay one plain part. num = the light grey name.
export type SpotPart = { t: string; col?: string; num?: boolean };
export function spotParts(words: string): SpotPart[] {
  const m = /^(at the )(\S+) (\S+)( (?:WH|Stargate|Jump Bridge))$/.exec(words);
  if (!m) return [{ t: words }];
  const [, pre, cls, name, kind] = m;
  const n = parseFloat(cls);
  let col: string | undefined;
  if (!isNaN(n) && /^-?\d/.test(cls))
    col = n >= 0.45 ? 'var(--al-h, #35d0a5)' : n > 0 ? 'var(--al-l, #f0923a)' : 'var(--al-n, #f0473c)';
  else {
    const key = cls in WH_CLASS_FALLBACK ? cls : cls.startsWith('C13') ? 'C13' : '';
    if (key) col = `var(--al-${key.toLowerCase()}, ${WH_CLASS_FALLBACK[key]})`;
  }
  // "Baratar WH" both light grey (30 Oct 2026); "at the" stays the label colour
  return [{ t: pre }, { t: `${cls} `, col }, { t: name + kind, num: true }];
}

// ── where a rally is, in plain words: "at the C3 J654321 WH" / "at the ABC-123 Frontier Barracks" /
// "at the [F] Home Fort" — the wormhole map label's second line as text, for the region map label
// (29 Oct 2026 bug 10). null = whole system (or the target can't be found any more).
export function rallySpotText(
  sys: string,
  target: RallyTarget | null,
  connections: ConnLike[],
  structs: { id: string; name?: string | null; structure_type?: string | null }[],
): string | null {
  if (!sys || !target) return null;
  if (target.k === 'c') {
    const c = rallyConnChoices(sys, connections).find(x => x.id === target.id);
    if (!c) return null;
    return `at the ${c.classTitle} ${c.name} ${c.kind === 'Wormhole' ? 'WH' : c.kind}`;
  }
  if (target.k === 'g') return `at the ${target.id} ${target.t || 'Signature'}`;
  const st = structs.find(x => x.id === target.id);
  if (!st) return null;
  return `at the [${structureKind(st.structure_type)[1]}] ${st.name || st.structure_type || 'Structure'}`;
}

// ── the Ping: RALLY window opens beside the system, not on top of it (14 Oct 2026) ──
// Keeps clear a zone round the system box big enough to see its holes, structures, the rally rings and the
// systems close by, and never goes off screen. If no side fits, it goes where it covers the least.
export function placeDialogAwayFromSystem(dialogEl: HTMLElement | null | undefined, systemId: string) {
  if (!dialogEl) return;
  const node = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(systemId)}"]`);
  if (!node) return;
  const n = node.getBoundingClientRect();
  const d = dialogEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const EDGE = 8; // gap to the screen edge
  const M = 200; // clear zone round the system box (px on screen)
  const clear = { x0: n.left - M, y0: n.top - M, x1: n.right + M, y1: n.bottom + M };
  const cx = (n.left + n.right) / 2;
  const cy = (n.top + n.bottom) / 2;
  const clampX = (x: number) => Math.min(Math.max(x, EDGE), Math.max(vw - d.width - EDGE, EDGE));
  const clampY = (y: number) => Math.min(Math.max(y, Math.max(EDGE, 1)), Math.max(vh - d.height - EDGE, 1));
  const candidates = [
    { left: clear.x1, top: cy - d.height / 2 }, // right
    { left: clear.x0 - d.width, top: cy - d.height / 2 }, // left
    { left: cx - d.width / 2, top: clear.y1 }, // below
    { left: cx - d.width / 2, top: clear.y0 - d.height }, // above
  ].map(c => ({ left: clampX(c.left), top: clampY(c.top) }));
  // how much of the clear zone (and, much worse, of the system box itself) each place would cover
  const overlap = (a: { x0: number; y0: number; x1: number; y1: number }, l: number, t: number) =>
    Math.max(0, Math.min(a.x1, l + d.width) - Math.max(a.x0, l)) *
    Math.max(0, Math.min(a.y1, t + d.height) - Math.max(a.y0, t));
  const box = { x0: n.left - 20, y0: n.top - 20, x1: n.right + 20, y1: n.bottom + 20 };
  let best = candidates[0];
  let bestScore = Infinity;
  for (const c of candidates) {
    const score = overlap(clear, c.left, c.top) + overlap(box, c.left, c.top) * 100;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  Object.assign(dialogEl.style, { position: 'fixed', left: `${best.left}px`, top: `${best.top}px`, margin: '0' });
}

// ── the signatures of one system, as rally choices: "ABC-123 Frontier Barracks" / "ABC-123 Cosmic Signature" ──
export type RallySigChoice = { id: string; text: string; group: string; linkedId?: string; warpable: boolean };

export function rallySigChoices(sigs: SystemSignature[] | undefined): RallySigChoice[] {
  return (sigs ?? [])
    .filter(s => s && s.eve_id && !s.deleted)
    .map(s => ({
      id: s.eve_id,
      text: s.name || s.group || s.kind || 'Signature',
      group: s.group || '',
      linkedId: s.linked_system?.solar_system_id != null ? String(s.linked_system.solar_system_id) : undefined,
      // not scanned down yet (still just "Cosmic Signature" or "Unknown") → nobody can warp to it yet
      warpable: sigGetState([], s) === 2,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
