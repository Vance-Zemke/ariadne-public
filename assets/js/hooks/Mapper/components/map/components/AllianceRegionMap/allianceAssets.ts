// Alliance Map theme — bug 99 part 2 (5 Nov 2026): your own characters' assets on the region map.
// The server reads them from EVE (alliance_assets.ex) only for characters with "Access to character assets"
// ticked, keeps a summary per character in memory, and only the owner ever gets them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';

export type AssetPlace = {
  id: string;
  kind: 'station' | 'structure' | 'space' | 'other';
  name: string;
  system_id: string | null;
  total: number;
  ships_count: number;
  ships_value: number;
  ships: string[];
  items_count: number;
  items_value: number;
  // bug 112 (6 Nov 2026): m³ to haul / fly out; volume_missing = stacks whose volume EVE didn't give
  ships_volume?: number;
  other_volume?: number;
  volume_missing?: number;
};
export type AssetChar = {
  eve_id: string;
  name: string;
  permission: boolean;
  skills?: boolean; // added with the skills permission too (bug 113 part 2 "Fetch skill level")
  pending?: boolean;
  error?: string;
  too_soon?: boolean;
  read_at?: string;
  next_refresh_at?: string;
  total?: number;
  locations?: AssetPlace[];
};
export type AssetsReply = { enabled: boolean; characters: AssetChar[]; error?: boolean };

// one place on the map, all chosen characters together (the same station for two characters = one row)
// per = each character's part of that place, richest first (5 Nov 2026: who owns what)
export type AssetSpot = AssetPlace & { chars: string[]; per: (AssetPlace & { who: string })[] };
export type AssetSystem = {
  total: number;
  ships_count: number;
  ships_value: number;
  items_count: number;
  items_value: number;
  ships_volume: number;
  other_volume: number;
  volume_missing: number;
  places: AssetSpot[];
};

const POLL_MS = 4000; // while EVE is still being read: ask again every few seconds

// a new reply row replaces the old one, except "too soon" rows, which bring no assets: keep the old ones
const merge = (old: AssetChar[], fresh: AssetChar[]) => {
  const byId = new Map(old.map(c => [c.eve_id, c]));
  for (const c of fresh) {
    const was = byId.get(c.eve_id);
    byId.set(c.eve_id, c.too_soon && was ? { ...was, next_refresh_at: c.next_refresh_at, pending: false } : c);
  }
  // keep the order the server sends (your characters list)
  const order = fresh.map(c => c.eve_id);
  return [...byId.values()].sort((a, b) => {
    const i = order.indexOf(a.eve_id);
    const j = order.indexOf(b.eve_id);
    return (i < 0 ? 999 : i) - (j < 0 ? 999 : j);
  });
};

// read only while the Assets tick box is ticked (5 Nov 2026: nothing is read when nobody uses it)
export const useAllianceAssets = (outCommand: OutCommandHandler, on: boolean) => {
  const [reply, setReply] = useState<AssetsReply | null>(null);
  const [busy, setBusy] = useState(false); // the Refresh button was just pressed
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const ask = useCallback(
    async (type: OutCommand, ids: string[] = []) => {
      try {
        const res = (await outCommand({ type, data: { character_eve_ids: ids } })) as AssetsReply | undefined;
        if (!alive.current || !res) return;
        setReply(r => ({
          enabled: !!res.enabled,
          characters: merge(r?.characters ?? [], res.characters ?? []),
          error: res.error,
        }));
      } catch (e) {
        console.error('Ariadne: could not load assets', e);
      }
    },
    [outCommand],
  );

  useEffect(() => {
    if (on) ask(OutCommand.getAllianceAssets);
  }, [on, ask]);

  const pending = !!reply?.characters.some(c => c.pending);
  useEffect(() => {
    if (!on || !pending) return;
    const t = setInterval(() => ask(OutCommand.getAllianceAssets), POLL_MS);
    return () => clearInterval(t);
  }, [on, pending, ask]);

  const refresh = useCallback(
    async (ids: string[]) => {
      setBusy(true);
      await ask(OutCommand.refreshAllianceAssets, ids);
      if (alive.current) setBusy(false);
    },
    [ask],
  );

  return { reply, pending: pending || busy, refresh };
};

// the characters the map shows: one picked ('' = all characters with asset permission)
export const chosenChars = (reply: AssetsReply | null, who: string) =>
  (reply?.characters ?? []).filter(c => c.permission && (!who || c.eve_id === who));

// adds up the chosen characters' assets per solar system (places without a known system can't be shown)
export const assetsPerSystem = (chars: AssetChar[]) => {
  const m = new Map<string, AssetSystem>();
  for (const c of chars) {
    for (const p of c.locations ?? []) {
      // ships you are flying in space right now are left off the map (5 Nov 2026: else you always see
      // assets where you are) — they still count in the grand total
      if (!p.system_id || p.kind === 'space') continue;
      const sys = String(p.system_id);
      let s = m.get(sys);
      if (!s)
        m.set(
          sys,
          (s = {
            total: 0,
            ships_count: 0,
            ships_value: 0,
            items_count: 0,
            items_value: 0,
            ships_volume: 0,
            other_volume: 0,
            volume_missing: 0,
            places: [],
          }),
        );
      s.total += p.total;
      s.ships_count += p.ships_count;
      s.ships_value += p.ships_value;
      s.items_count += p.items_count;
      s.items_value += p.items_value;
      s.ships_volume += p.ships_volume ?? 0;
      s.other_volume += p.other_volume ?? 0;
      s.volume_missing += p.volume_missing ?? 0;
      const mine = { ...p, ships: [...p.ships], who: c.name };
      const was = s.places.find(x => x.id === p.id);
      if (was) {
        was.total += p.total;
        was.ships_count += p.ships_count;
        was.ships_value += p.ships_value;
        was.ships = [...was.ships, ...p.ships];
        was.items_count += p.items_count;
        was.items_value += p.items_value;
        was.ships_volume = (was.ships_volume ?? 0) + (p.ships_volume ?? 0);
        was.other_volume = (was.other_volume ?? 0) + (p.other_volume ?? 0);
        was.volume_missing = (was.volume_missing ?? 0) + (p.volume_missing ?? 0);
        was.chars.push(c.name);
        was.per.push(mine);
      } else s.places.push({ ...p, ships: [...p.ships], chars: [c.name], per: [mine] });
    }
  }
  for (const s of m.values()) {
    s.places.sort((a, b) => b.total - a.total);
    for (const p of s.places) p.per.sort((a, b) => b.total - a.total);
  }
  return m;
};

// "155m", "1.2b", "450k" (5 Nov 2026)
export const iskShort = (v: number) => {
  const r1 = (x: number) => (x < 10 ? String(Math.round(x * 10) / 10) : String(Math.round(x)));
  if (v >= 1e9) return `${r1(v / 1e9)}b`;
  if (v >= 1e6) return `${r1(v / 1e6)}m`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(Math.round(v));
};
// billions cyan (Minecraft diamonds), millions green (emeralds) — 5 Nov 2026; under a million: normal text
export const iskTier = (v: number): 'b' | 'm' | '' => (v >= 1e9 ? 'b' : v >= 1e6 ? 'm' : '');

// the CSS class for an ISK number in the controls: cyan billions, green millions
export const iskMarkClass = (v: number, c: Record<string, string>) =>
  ({ b: c.IskText, m: c.IskTextM, '': undefined })[iskTier(v)];

const hhmm = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN;
  if (isNaN(t)) return '';
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// a number in the hover box, coloured like on the box: <ib> cyan billions, <im> green millions (AllianceTips)
export const iskMark = (v: number) => {
  const t = iskTier(v);
  return t ? `<i${t}>${iskShort(v)}</i${t}>` : iskShort(v);
};

const count = (n: number, word: string) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`;
// "31 ships: 1.5b, 3,282 items: 44b"
const shipsItems = (x: { ships_count: number; ships_value: number; items_count: number; items_value: number }) =>
  [
    x.ships_count ? `${count(x.ships_count, 'ship')}: ${iskMark(x.ships_value)}` : '',
    x.items_count ? `${count(x.items_count, 'item')}: ${iskMark(x.items_value)}` : '',
  ]
    .filter(Boolean)
    .join(', ');

// the hover lines for one system while Assets is ticked (5 Nov 2026): the total for "All characters" (or
// the one character picked), ships + items for the whole system, then each place (yellow, richest first) with each
// character's part (richest first): "49b Some Pilot: 31 ships: 1.5b, 3,282 items: 44b. Phantasm, …"
// allShips: one character picked = every ship type; All characters = the 6 dearest per character (5 Nov 2026)
export const assetTipLines = (s: AssetSystem | undefined, title: string, allShips = false): string[] => {
  const out: string[] = [`${title} — Total assets: ${iskMark(s?.total ?? 0)}`];
  if (!s) return out;
  const all = shipsItems(s);
  if (all) out.push(all);
  for (const p of s.places.slice(0, 5)) {
    out.push(`<y>${p.name}</y>: ${iskMark(p.total)}`);
    for (const c of p.per) {
      const max = allShips ? c.ships.length : 6; // the server lists them dearest first
      const names = c.ships.length ? `. ${c.ships.slice(0, max).join(', ')}${c.ships.length > max ? ', …' : ''}` : '';
      out.push(`  ${iskMark(c.total)} <ch>${c.who}</ch>: ${shipsItems(c)}${names}`);
    }
  }
  if (s.places.length > 5) out.push(`<g>Right-click to see ${s.places.length - 5} more places</g>`);
  return out;
};

// "Show total" (5 Nov 2026): every chosen character's assets, ships in space and unknown places included
export const grandTotal = (chars: AssetChar[]) => chars.reduce((t, c) => t + (c.total ?? 0), 0);
export const grandTotalTip = (chars: AssetChar[]) =>
  [
    'Total of your assets' + (chars.length > 1 ? ` (${chars.length} characters)` : ''),
    ...[...chars]
      .filter(c => c.total)
      .sort((a, b) => (b.total ?? 0) - (a.total ?? 0))
      .map(c => `${iskMark(c.total ?? 0)} <ch>${c.name}</ch>`),
    "<g>EVE's average price, read once an hour</g>",
    "<g>Includes ships you are flying and structures you can't dock in</g>",
    '<g>Blueprint copies count as 0</g>',
  ].join('\n');
export const assetsReading = (reply: AssetsReply | null, who: string, pending: boolean) =>
  pending || chosenChars(reply, who).some(c => c.pending);

// the small "how old" text under the Additional Info box
export const assetsAgeText = (reply: AssetsReply | null, who: string, pending: boolean) => {
  if (!reply) return 'Assets: loading…';
  if (!reply.enabled) return 'Assets: not set up on this server';
  const chars = chosenChars(reply, who);
  if (!chars.length) return 'Assets: no character with asset permission (tick it on the Characters page)';
  if (pending || chars.some(c => c.pending)) return 'Assets: reading from EVE…';
  const times = chars.map(c => c.read_at).filter(Boolean) as string[];
  const oldest = times.sort()[0];
  const errors = chars.filter(c => c.error).length;
  return (
    (oldest ? `Assets from EVE: ${hhmm(oldest)}` : 'Assets: not read yet') +
    (errors ? ` — ${errors} character${errors === 1 ? '' : 's'} could not be read` : '')
  );
};

// "Refresh assets": which chosen characters may be read again now, and when the next one may
export const refreshState = (reply: AssetsReply | null, who: string, now = Date.now()) => {
  const chars = chosenChars(reply, who);
  const ready = chars.filter(c => !c.pending && (!c.next_refresh_at || Date.parse(c.next_refresh_at) <= now));
  const nexts = chars.map(c => (c.next_refresh_at ? Date.parse(c.next_refresh_at) : NaN)).filter(t => !isNaN(t));
  const next = nexts.length ? new Date(Math.min(...nexts)).toISOString() : undefined;
  return { ready: ready.map(c => c.eve_id), nextText: next ? hhmm(next) : '' };
};
