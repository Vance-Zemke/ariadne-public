// Alliance Map theme — job R (29 Oct 2026): quick "blips". Hold Shift and click a system (region map, and
// since job S the wormhole map too) → everyone on the same map sees a short purple splash on it, the pilot's name
// and a number. An FC can show a plan: "we arrive here (1), go through here (2), wait here (3)".
// 29 Oct afternoon: each blip lasts BLIP_MS (5 s); Shift + click a system you are still blipping adds 5 s
// more (no new number) — 6 clicks ≈ 30 s — and its total seconds show next to the number ("30s"). Each system goes
// when its own time runs out. The server does the numbering and the time; the browser just shows it.
// Nothing is kept — no list, gone on a page refresh.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand, OutCommandHandler } from '@/hooks/Mapper/types/mapHandlers';
import { commsOrName } from '../AllianceComms/allianceComms';

export const BLIP_MS = 5000; // same as @blip_ms on the server (29 Oct 2026: "make each blip only 5secs")
export const BLIP_FADE_MS = 600; // the last part of a blip: it fades out
const MIN_GAP_MS = 300; // flood guard, same as the server

type BlipEvent = {
  solar_system_id: string;
  character_eve_id: string;
  character_name: string;
  n: number;
  at: number;
  left_ms?: number;
  total_ms?: number;
};
// key changes on every extra click, so the splash plays again (the browser redraws it as a new one)
// num: show the number — only once that pilot has blipped a SECOND system in the series; then the first one gets
// its "1" too (29 Oct 2026: "of I've seen a target here … no need for a number 1")
export type Blip = {
  key: string;
  sys: string;
  n: number;
  eve: string;
  name: string;
  total: number;
  until: number;
  num: boolean;
};

// the small seconds label next to the number — only once a blip has been made longer than the normal 5 s. It counts
// DOWN the time left in 5 s steps (30s, 25s, 20s … 5s) once the pilot stops clicking (29 Oct 2026)
export const blipSecsText = (b: Blip) => {
  if (b.total <= BLIP_MS + 100) return null;
  const left = Math.max(0, b.until - Date.now());
  return `${Math.max(5, Math.ceil(left / 5000) * 5)}s`;
};

export const useRegionBlips = (outCommand: OutCommandHandler, onNoMain: () => void) => {
  const [list, setList] = useState<Blip[]>([]);
  const [tick, setTick] = useState(0);
  const lastSent = useRef(0);
  const onNoMainRef = useRef(onNoMain);
  onNoMainRef.current = onNoMain;

  useMapEventListener(ev => {
    if (ev.name !== Commands.allianceRegionBlip) return;
    const b = ev.data as BlipEvent;
    if (!b || !b.solar_system_id) return;
    const item: Blip = {
      key: `${b.character_eve_id}-${b.solar_system_id}-${b.at}`,
      sys: String(b.solar_system_id),
      n: b.n || 1,
      eve: String(b.character_eve_id),
      name: b.character_name || '',
      total: b.total_ms ?? BLIP_MS,
      until: Date.now() + (b.left_ms ?? BLIP_MS), // browser clock: no clock difference to worry about
      num: (b.n || 1) > 1,
    };
    setList(old => {
      const now = Date.now();
      const live = old.filter(x => x.until > now);
      const same = live.find(x => x.eve === item.eve && x.sys === item.sys);
      if (same?.num) item.num = true; // made longer: keeps its number
      // the same pilot on the same system = the same blip, now longer
      const rest = live
        .filter(x => x !== same)
        .map(x => (item.num && x.eve === item.eve && !x.num ? { ...x, num: true } : x)); // 2nd system: the 1st gets its "1"
      return [...rest, item];
    });
  });

  // redraw only when something changes: a blip starts to fade, a blip ends, or (only while a "30s" label shows)
  // once a second for its count down. Was every 0.15 s, which redrew the whole region map 7 times a second (26 Dec 2026)
  useEffect(() => {
    if (list.length === 0) return;
    const now = Date.now();
    let next = Infinity;
    for (const x of list) {
      if (x.until - BLIP_FADE_MS > now) next = Math.min(next, x.until - BLIP_FADE_MS);
      next = Math.min(next, x.until);
      if (x.total > BLIP_MS + 100) next = Math.min(next, now + 1000);
    }
    const t = setTimeout(
      () => {
        const at = Date.now();
        setList(l => (l.some(x => x.until <= at) ? l.filter(x => x.until > at) : l));
        setTick(x => x + 1);
      },
      Math.max(20, next - now + 10),
    );
    return () => clearTimeout(t);
  }, [list, tick]);

  const send = useCallback(
    async (systemId: string) => {
      const now = Date.now();
      if (now - lastSent.current < MIN_GAP_MS) return;
      lastSent.current = now;
      try {
        const r = await outCommand<{ ok?: boolean; reason?: string }>({
          type: OutCommand.allianceRegionBlip,
          data: { solar_system_id: systemId },
        });
        if (r && !r.ok && r.reason === 'no_main_character') onNoMainRef.current();
      } catch (e) {
        console.warn('[AllianceRegionBlips] could not send blip', e);
      }
    },
    [outCommand],
  );

  const now = Date.now();
  // per system: its blips (several pilots) and whether they are all fading out
  const bySystem = new Map<string, { items: Blip[]; fading: boolean }>();
  for (const raw of list) {
    if (raw.until <= now) continue;
    // 21 Dec 2026: the label is the person's comms name; the character's name only when there is none
    const it = { ...raw, name: commsOrName(raw.name) };
    const fading = it.until - now < BLIP_FADE_MS;
    const e = bySystem.get(it.sys);
    if (e) {
      e.items.push(it);
      e.fading = e.fading && fading;
    } else bySystem.set(it.sys, { items: [it], fading });
  }
  for (const e of bySystem.values()) e.items.sort((a, b) => a.n - b.n || a.eve.localeCompare(b.eve));
  return { bySystem, send };
};
