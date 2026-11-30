// Alliance Map theme — bug 89 (4 Nov 2026): metaliminal storms on the region map boxes and the wormhole map's
// k-space cards — "its important to us wormholers as some effects stop you cloaking!".
// Data: EVE Scout's public storm list, read by our server (alliance_region_pings_event_handler.ex, the
// "get_alliance_storms" request) at most every 10 minutes and only while someone has the map open. The server also
// works out where each storm reaches: the centre + every system 1 gate jump away = strong, 2 and 3 jumps = weak
// (EVE University wiki "Metaliminal Storms"). One shared store for both maps and every card.
// Tick box "Show storms" (region map, under "Show Thera + Turnur holes"), ON by default (feedback: "why wouldnt we?"),
// one setting for both maps, remembered per browser (key alStormsOn).
import { useEffect, useSyncExternalStore } from 'react';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';

export type StormType = 'electric' | 'gamma' | 'plasma' | 'exotic';
export type Storm = {
  type: StormType;
  centre: string;
  name?: string | null;
  region?: string | null;
  hours?: number | null;
  at?: number | null;
};
export type StormHit = { storm: Storm; jumps: number; strong: boolean };

const ON_KEY = 'alStormsOn';
const REFRESH_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const PENDING_MS = 5000;
const NONE: StormHit[] = [];

const readOn = () => {
  try {
    return localStorage.getItem(ON_KEY) !== '0';
  } catch {
    return true;
  }
};

let on = readOn();
let storms: Storm[] = [];
let reach: Record<string, [number, number][]> = {};
let hitCache = new Map<string, StormHit[]>();
let lastAt = 0;
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getVersion = () => version;
const bump = () => {
  version++;
  hitCache = new Map();
  listeners.forEach(l => l());
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OutFn = (payload: any) => Promise<any>;
let out: OutFn | null = null;
let users = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

const schedule = (ms: number) => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(load, ms);
};

const load = async () => {
  timer = null;
  if (!out || users === 0 || !on) return;
  let next = REFRESH_MS;
  try {
    const res = await out({ type: OutCommand.getAllianceStorms, data: {} });
    if (res && Array.isArray(res.storms)) {
      storms = (res.storms as Storm[]).map(s => ({ ...s, centre: String(s.centre) }));
      reach = (res.reach ?? {}) as Record<string, [number, number][]>;
      lastAt = Date.now();
      bump();
    }
    if (res?.pending) next = PENDING_MS; // the server's first read is still on its way
  } catch (e) {
    next = RETRY_MS;
    console.warn('[AllianceStorms] could not load the storms', e);
  }
  if (users > 0) schedule(next);
};

const join = (o: OutFn) => {
  users++;
  out = o;
  if (!timer) schedule(Date.now() - lastAt >= REFRESH_MS ? 0 : REFRESH_MS - (Date.now() - lastAt));
  return () => {
    users--;
    if (users <= 0 && timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
};

export const getStormsOn = () => on;
export const setStormsOn = (v: boolean) => {
  on = v;
  try {
    localStorage.setItem(ON_KEY, v ? '1' : '0');
  } catch {
    // browser storage not available: the tick box just isn't remembered
  }
  bump();
  if (v && users > 0) schedule(0);
};

/** Every storm reaching this system, strongest first (empty when "Show storms" is off). */
const hitsFor = (id: string): StormHit[] => {
  if (!on) return NONE;
  const c = hitCache.get(id);
  if (c) return c;
  const list = (reach[id] ?? [])
    .map(([i, d]) => ({ storm: storms[i], jumps: d, strong: d <= 1 }))
    .filter(h => !!h.storm)
    .sort((a, b) => a.jumps - b.jumps);
  const r = list.length ? list : NONE;
  hitCache.set(id, r);
  return r;
};

/** For the region map (wanted = true) and each wormhole-map k-space card (wanted = it's k-space). */
export const useStorms = (outCommand: unknown, wanted = true) => {
  useSyncExternalStore(subscribe, getVersion);
  useEffect(() => {
    if (!wanted) return;
    return join(outCommand as OutFn);
  }, [wanted, outCommand]);
  return { on, hitsFor: wanted ? hitsFor : () => NONE };
};

// ---- looks ----

/** One colour per storm type (none of them used for anything else on the maps). */
export const STORM_COLOUR: Record<StormType, string> = {
  electric: '#3b82f6',
  gamma: '#65a30d',
  plasma: '#ea580c',
  exotic: '#c026d3',
};

const STORM_NAME: Record<StormType, string> = {
  electric: 'Electrical',
  gamma: 'Gamma Ray',
  plasma: 'Plasma',
  exotic: 'Exotic Matter',
};

const STORM_SHORT: Record<StormType, string> = {
  electric: 'Electric',
  gamma: 'Gamma',
  plasma: 'Plasma',
  exotic: 'Exotic',
};

/** The words above the storm icon, one per storm type (bug 90, 4 Nov 2026: one cloud, a word for each storm):
 *  Electrical storms say "No cloak" in red, the others their type in their own colour. Strongest first. */
export const stormPills = (hits: StormHit[]): { text: string; bg: string; weak: boolean }[] => {
  const seen = new Set<StormType>();
  const out: { text: string; bg: string; weak: boolean }[] = [];
  hits.forEach(h => {
    const t = h.storm.type;
    if (seen.has(t)) return;
    seen.add(t);
    out.push(
      t === 'electric'
        ? { text: 'No cloak', bg: '#dc2626', weak: !h.strong }
        : { text: STORM_SHORT[t], bg: STORM_COLOUR[t], weak: !h.strong },
    );
  });
  return out;
};

/** A short line for the box's own hover. */
export const stormLine = (h: StormHit) =>
  `${h.strong ? 'Strong' : 'Weak'} ${STORM_SHORT[h.storm.type]} storm` +
  (h.storm.type === 'electric' ? ', <r>no cloaking</r>' : '');

// strong, weak — game data (everef.net "Strong/Weak Metaliminal … Storm" types) where checked, else EVE University
const EFFECTS: Record<StormType, { rows: [string, string, string][]; sites: string }> = {
  electric: {
    rows: [
      ['EM resists', '-25%', '-10%'],
      ['Capacitor recharge time', '-25%', '-10%'],
      ['Relic + data site virus coherence', '+25', '+10'],
      ['Scan probe strength', '+50%', '+20%'],
    ],
    sites: 'Extra relic sites',
  },
  gamma: {
    rows: [
      ['Explosive resists', '-25%', '-10%'],
      ['Shield HP', '+25%', '+10%'],
      ['Capacitor capacity', '+25%', '+10%'],
      ['Signature radius', '-25%', '-10%'],
      ['Remote shield + armor repair', '-90%', '-50%'],
    ],
    sites: 'Extra rogue drone sites',
  },
  plasma: {
    rows: [
      ['Thermal resists', '-25%', '-10%'],
      ['Armor HP', '+25%', '+10%'],
      ['Weapon damage', '+50%', '+20%'],
      ['Turret + drone tracking', '-50%', '-20%'],
      ['Missile + fighter explosion radius', '+50%', '+20%'],
    ],
    sites: 'Extra Triglavian sites',
  },
  exotic: {
    rows: [
      ['Kinetic resists', '-25%', '-10%'],
      ['Scan resolution', '+50%', '+20%'],
      ['Mining laser cycle time', '-25%', '-10%'],
      ['Warp speed', '+100%', '+40%'],
      ['Local shield + armor repair cycle time', '-25%', '-10%'],
    ],
    sites: 'Extra ore anomalies',
  },
};

const agoWords = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m} min${m === 1 ? '' : 's'}`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} hr${h === 1 ? '' : 's'}` : `${Math.floor(h / 24)} days`;
};

/** Hover on the storm icon: every effect at this strength, centre, how old the report is. */
export const stormTip = (hits: StormHit[], now = Date.now()) =>
  hits
    .map(h => {
      const s = h.storm;
      const e = EFFECTS[s.type];
      const lines = [
        ...(s.type === 'electric' ? ['<r>Nobody can cloak in this system</r>'] : []),
        `${h.strong ? 'Strong' : 'Weak'} Metaliminal ${STORM_NAME[s.type]} Storm`,
        ...e.rows.map(r => `${r[0]} ${h.strong ? r[1] : r[2]}`),
        ...(h.strong ? [e.sites] : []),
        `Centre: ${s.name ?? s.centre}${s.region ? ` (${s.region})` : ''}, ` +
          (h.jumps === 0 ? 'this system' : `${h.jumps} jump${h.jumps === 1 ? '' : 's'} away`),
        ...(s.at ? [`<g>Reported to EVE Scout ${agoWords(now - s.at)} ago, may be out of date</g>`] : []),
        '<g>Strong = the centre and 1 jump round it, weak = 2 to 3 jumps</g>',
        '<g>The centre moves 1 jump every 24 to 48 hours</g>',
      ];
      return lines.join('\n');
    })
    // 4 Nov 2026: a red AND between two storms' blocks
    .join('\n<r>AND</r>\n');

// the faint swirl behind a box / card in a storm: three arms winding out from an eye near the top-right corner,
// fading out towards the left. Same picture for both maps (drawn for a 166 × 60 box, stretched to fit).
const swirlCache = new Map<string, string>();
export const stormSwirlUrl = (type: StormType, strong: boolean) => {
  const key = `${type}${strong ? 1 : 0}`;
  const hit = swirlCache.get(key);
  if (hit) return hit;
  const c = STORM_COLOUR[type];
  const cx = 146;
  const cy = 14;
  const arms = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map(off => {
    const pts: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const th = i * 0.1;
      const r = 4 * Math.exp(0.66 * th);
      const a = th + off;
      pts.push(`${(cx - r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a) * 0.5).toFixed(1)}`);
    }
    return `<polyline points="${pts.join(' ')}" fill="none" stroke="url(#f)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 166 60" preserveAspectRatio="none">` +
    `<defs><radialGradient id="f" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="140">` +
    `<stop offset="0" stop-color="${c}" stop-opacity="1"/><stop offset="0.45" stop-color="${c}" stop-opacity="0.55"/>` +
    `<stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>` +
    `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>` +
    `<g opacity="${strong ? 0.55 : 0.28}" filter="url(#b)">` +
    `<ellipse cx="${cx}" cy="${cy}" rx="22" ry="12" fill="url(#f)" opacity="0.6"/>${arms.join('')}</g></svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  swirlCache.set(key, url);
  return url;
};

// bug 92 (4 Nov 2026: "a fade behind the cards like swirling storms"): a bigger soft swirl round the OUTSIDE
// of the box / card — four arms winding out from behind it, fading away. Drawn behind the box (306 × 180 picture,
// the box sits in its middle).
const haloCache = new Map<string, string>();
export const stormHaloUrl = (type: StormType, strong: boolean) => {
  const key = `${type}${strong ? 1 : 0}`;
  const hit = haloCache.get(key);
  if (hit) return hit;
  const c = STORM_COLOUR[type];
  const cx = 153;
  const cy = 90;
  const arms = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map(off => {
    const pts: string[] = [];
    for (let i = 0; i <= 48; i++) {
      const th = i * 0.1;
      const r = 34 * Math.exp(0.32 * th);
      const a = th + off;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a) * 0.58).toFixed(1)}`);
    }
    return `<polyline points="${pts.join(' ')}" fill="none" stroke="url(#h)" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 306 180" preserveAspectRatio="none">` +
    `<defs><radialGradient id="h" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="150">` +
    `<stop offset="0.25" stop-color="${c}" stop-opacity="0.9"/><stop offset="0.6" stop-color="${c}" stop-opacity="0.45"/>` +
    `<stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>` +
    `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4"/></filter></defs>` +
    `<g opacity="${strong ? 0.6 : 0.3}" filter="url(#b)">` +
    `<ellipse cx="${cx}" cy="${cy}" rx="105" ry="58" fill="url(#h)" opacity="0.5"/>${arms.join('')}</g></svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  haloCache.set(key, url);
  return url;
};

/** The storm colour mixed with white (the cloud's fill). */
export const lightOf = (hex: string, f = 0.55) => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(v + (255 - v) * f);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `rgb(${r}, ${g}, ${b})`;
};
