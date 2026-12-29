// Alliance Map theme: WH prediction, the maths. No React and no map code in here, so it can be tested alone.
// A chain is a tree from a Home: each wormhole system is real (scanned, on the map), a guess (a static nobody
// has scanned yet: only its class is known) or an end (known space: a chain is not followed through it).
import { WH_EFFECTS, WH_POOL, WhGroup } from './allianceWhSearchData';

// what a person is looking for. c: class 1 to 6, 0 = any. e: effect name, '' = any. s: has a static to this
// class word ('hs', 'c3' ...), '' = any. sh: 0 = shattered or not, 1 = only shattered, 2 = not shattered.
// d: how many wormholes deep the chain gets scanned (1 to 4)
export type Seek = { c: number; e: string; s: string; sh: 0 | 1 | 2; d: number };
export const SEEK_START: Seek = { c: 0, e: '', s: '', sh: 0, d: 4 };
// false = every choice is "Don't care": nothing is looked for, so nothing is "found" and no chance is shown;
// the map and the lists then only say what is likely behind each static
export const hasGoal = (k: Seek) => !!(k.c || k.e || k.s || k.sh);
export const MAX_DEPTH = 4;
// how many systems deep the advice looks ("scan first", the highlighted lines): scanning 4 deep is a big ask
export const ADVICE_DEPTH = 2;

export type SysFacts = { cls: string; statics: string[]; effect: string; shat: boolean };
export type ChainNode =
  // parentId: the system it hangs off. unsure: nothing says whether the wormhole from the parent is the
  // parent's static or this system's own. byPerson: a person said which.
  | {
      kind: 'real';
      id: string;
      name: string;
      sys: SysFacts;
      kids: ChainNode[];
      parentId: string;
      unsure?: boolean;
      byPerson?: boolean;
      // the Home has more connections of this class than statics to it and nothing says which is the static:
      // 'static' = this one is counted as the static, 'other' = this one is not
      rival?: 'static' | 'other';
    }
  | { kind: 'guess'; cls: string }
  | { kind: 'end'; cls: string; id?: string; name?: string };

export const K_SPACE = ['hs', 'ls', 'ns'];
export const WH_CLASSES = Object.keys(WH_POOL).sort();
// every class word a static can lead to, known space first
export const STATIC_DESTS = [
  ...K_SPACE,
  ...WH_CLASSES.filter(c => WH_CLASSES.some(k => WH_POOL[k].some(g => g[0].includes(c)))),
].filter(d => WH_CLASSES.some(k => WH_POOL[k].some(g => g[0].includes(d))));
export { WH_EFFECTS };

const TOTAL: Record<string, number> = {};
WH_CLASSES.forEach(c => (TOTAL[c] = WH_POOL[c].reduce((t, g) => t + g[3], 0)));
export const inPool = (cls: string) => cls in TOTAL;

const classNo = (cls: string) => (/^c[1-6]$/.test(cls) ? Number(cls[1]) : 0);

const fits = (k: Seek, cls: string, statics: string[], effect: string, shat: boolean) =>
  (!k.c || k.c === classNo(cls)) &&
  (!k.e || k.e === effect) &&
  (!k.s || statics.includes(k.s)) &&
  (k.sh === 0 || (k.sh === 1) === shat);

export const fitsSys = (k: Seek, s: SysFacts) => inPool(s.cls) && fits(k, s.cls, s.statics, s.effect, s.shat);
const fitsGroup = (k: Seek, cls: string, g: WhGroup) => fits(k, cls, g[0], g[1], g[2] === 1);

const seekKey = (k: Seek) => `${k.c}|${k.e}|${k.s}|${k.sh}`;
const memo = new Map<string, number>();

// the chance that a wormhole nobody has scanned, leading to class `cls`, has what is looked for behind it,
// within n wormholes (n = 1: that system itself)
export function guessChance(k: Seek, cls: string, n: number): number {
  if (n <= 0 || !inPool(cls)) return 0;
  const key = `${seekKey(k)}|${cls}|${n}`;
  const had = memo.get(key);
  if (had !== undefined) return had;
  let sum = 0;
  for (const g of WH_POOL[cls]) {
    if (fitsGroup(k, cls, g)) {
      sum += g[3];
      continue;
    }
    let miss = 1;
    for (const d of g[0]) miss *= 1 - guessChance(k, d, n - 1);
    sum += g[3] * (1 - miss);
  }
  const v = sum / TOTAL[cls];
  memo.set(key, v);
  return v;
}

// how good a static is to scan or roll: its chance within ADVICE_DEPTH systems; the chance deeper down only
// decides between equals. 0 = never leads to it.
export const adviceScore = (k: Seek, cls: string) =>
  guessChance(k, cls, ADVICE_DEPTH) + guessChance(k, cls, MAX_DEPTH) * 1e-6;

// how often a system of this class has a static to each class (the share of its systems), most often first
export function staticShares(cls: string): { dest: string; share: number }[] {
  if (!inPool(cls)) return [];
  const n: Record<string, number> = {};
  for (const g of WH_POOL[cls]) new Set(g[0]).forEach(d => (n[d] = (n[d] ?? 0) + g[3]));
  return Object.entries(n)
    .map(([dest, count]) => ({ dest, share: count / TOTAL[cls] }))
    .sort((a, b) => b.share - a.share);
}

// the same for a chain that is partly scanned: the chance to find one in the systems nobody has scanned yet.
// A scanned system never counts itself, so a match that is no good (too far from Jita) changes no number.
export function nodeChance(k: Seek, node: ChainNode, n: number): number {
  if (n <= 0 || node.kind === 'end') return 0;
  if (node.kind === 'guess') return guessChance(k, node.cls, n);
  let miss = 1;
  for (const kid of node.kids) miss *= 1 - nodeChance(k, kid, n - 1);
  return 1 - miss;
}

// the scanned systems of a chain that are what is looked for, with how many wormholes from Home they are
export function foundIn(k: Seek, node: ChainNode, n: number, depth = 1): { id: string; name: string; wh: number }[] {
  if (n <= 0 || node.kind !== 'real') return [];
  const own = fitsSys(k, node.sys) ? [{ id: node.id, name: node.name, wh: depth }] : [];
  return [...own, ...node.kids.flatMap(x => foundIn(k, x, n - 1, depth + 1))];
}

// can a chain behind a static to this class go deeper than its first wormhole (by statics alone)?
export const goesDeeper = (cls: string) => inPool(cls) && WH_POOL[cls].some(g => g[0].some(inPool));

export const afterRolls = (perRoll: number, rolls: number) => 1 - Math.pow(1 - perRoll, rolls);

// ── the chain as it is on the map ──
export type MapFacts = {
  // the systems joined to this one by a wormhole connection
  next: (id: string) => string[];
  // null = nothing known about this system
  sys: (id: string) => (SysFacts & { name: string }) | null;
  // whose static the wormhole between a system and the next one out is, when a signature or a person says so:
  // 'parent', 'kid', 'other' (a wandering wormhole) or '' (not known). A '!' at the end = a person said it.
  link?: (parentId: string, kidId: string) => string;
};

const real = (id: string, f: SysFacts & { name: string }, parentId: string): ChainNode & { kind: 'real' } => ({
  kind: 'real',
  id,
  name: f.name,
  sys: { cls: f.cls, statics: f.statics, effect: f.effect, shat: f.shat },
  kids: [],
  parentId,
});

// Whose static is the wormhole from a system to the next one out? left = the parent's statics not used yet.
// Said by a signature or a person: that. Else worked out from the statics; when both systems have a static
// that fits, the parent's is assumed and the answer is marked unsure.
function whose(
  facts: MapFacts,
  parentId: string,
  parentCls: string,
  left: string[],
  kidId: string,
  kid: SysFacts,
): { who: 'parent' | 'kid' | 'other'; unsure: boolean; byPerson: boolean } {
  const said = facts.link?.(parentId, kidId) ?? '';
  const byPerson = said.endsWith('!');
  const word = byPerson ? said.slice(0, -1) : said;
  if (word === 'parent' || word === 'kid' || word === 'other') return { who: word, unsure: false, byPerson };
  const parentHas = left.includes(kid.cls);
  const kidHas = kid.statics.includes(parentCls);
  if (parentHas) return { who: 'parent', unsure: kidHas, byPerson: false };
  return { who: kidHas ? 'kid' : 'other', unsure: false, byPerson: false };
}

// One tree per static of the Home, then one per other wormhole of the Home (other: true; its dest is the class
// of the system there). A static is "scanned" when a system of its class is joined to the system it belongs
// to; other wormholes of a scanned system (wandering ones, other people's) are followed too.
// Every system is used once, at its smallest number of wormholes from Home.
export type ChainSide = { dest: string; root: ChainNode; other?: boolean };
export function chainsOf(homeId: string, facts: MapFacts): ChainSide[] {
  const home = facts.sys(homeId);
  if (!home) return [];
  const seen = new Set([homeId]);
  const sides: ChainSide[] = [];
  let ring: { node: ChainNode & { kind: 'real' }; who: 'parent' | 'kid' | 'other'; parentCls: string }[] = [];

  const free = facts.next(homeId).filter(id => !seen.has(id));
  const left = [...home.statics];
  const rivals = new Set<string>();
  for (const dest of home.statics) {
    left.splice(left.indexOf(dest), 1);
    // every connection that can be this static. First the one a person named, then the one a signature
    // names, then one that can only be the Home's static, last one that can also be the far system's own.
    const cands = free
      .map(id => {
        const f = facts.sys(id);
        if (seen.has(id) || !f || f.cls !== dest) return null;
        const w = whose(facts, homeId, home.cls, [dest], id, f);
        if (w.who !== 'parent') return null;
        const said = !!(facts.link?.(homeId, id) ?? '');
        return { id, unsure: w.unsure, byPerson: w.byPerson, rank: w.byPerson ? 0 : said ? 1 : w.unsure ? 3 : 2 };
      })
      .filter((c): c is NonNullable<typeof c> => !!c)
      .sort((a, b) => a.rank - b.rank);
    const found = cands[0] ?? null;
    // more connections than statics of this class, and nothing says which: every one of them gets a "?"
    const open = cands.filter(c => c.rank >= 2);
    const tied = !!found && found.rank >= 2 && open.length > 1 + left.filter(d => d === dest).length;
    if (tied) open.forEach(c => rivals.add(c.id));
    const f = found ? facts.sys(found.id) : null;
    if (!found || !f) {
      sides.push({ dest, root: inPool(dest) ? { kind: 'guess', cls: dest } : { kind: 'end', cls: dest } });
      continue;
    }
    seen.add(found.id);
    rivals.delete(found.id);
    if (!inPool(f.cls)) {
      sides.push({ dest, root: { kind: 'end', cls: f.cls, id: found.id, name: f.name } });
      continue;
    }
    const node = real(found.id, f, homeId);
    if (found.unsure || tied) node.unsure = true;
    if (tied) node.rival = 'static';
    if (found.byPerson) node.byPerson = true;
    sides.push({ dest, root: node });
    ring.push({ node, who: 'parent', parentCls: home.cls });
  }
  // the Home's other wormholes are no static of the Home (wandering ones, or the far system's own static):
  // each is a chain too. Rolling one of them brings no new one, so they are never in the rolling advice.
  for (const id of free) {
    if (seen.has(id)) continue;
    seen.add(id);
    const f = facts.sys(id);
    if (!f) continue;
    if (!inPool(f.cls)) {
      sides.push({ dest: f.cls, other: true, root: { kind: 'end', cls: f.cls, id, name: f.name } });
      continue;
    }
    const w = whose(facts, homeId, home.cls, [], id, f);
    const node = real(id, f, homeId);
    if (rivals.has(id)) {
      node.unsure = true;
      node.rival = 'other';
    }
    if (w.byPerson) node.byPerson = true;
    sides.push({ dest: f.cls, other: true, root: node });
    ring.push({ node, who: w.who, parentCls: home.cls });
  }

  while (ring.length) {
    const nextRing: typeof ring = [];
    for (const { node, who, parentCls } of ring) {
      const around = facts.next(node.id).filter(id => !seen.has(id));
      const mine = [...node.sys.statics];
      // reached through its own static (the other side saw a K162): that static is the way back
      if (who === 'kid') {
        const back = mine.indexOf(parentCls);
        if (back >= 0) mine.splice(back, 1);
      }
      for (const id of around) {
        const f = facts.sys(id);
        if (!f) continue;
        seen.add(id);
        const w = whose(facts, node.id, node.sys.cls, mine, id, f);
        if (w.who === 'parent') {
          const at = mine.indexOf(f.cls);
          if (at >= 0) mine.splice(at, 1);
        }
        if (!inPool(f.cls)) {
          node.kids.push({ kind: 'end', cls: f.cls, id, name: f.name });
          continue;
        }
        const kid = real(id, f, node.id);
        if (w.unsure) kid.unsure = true;
        if (w.byPerson) kid.byPerson = true;
        node.kids.push(kid);
        nextRing.push({ node: kid, who: w.who, parentCls: node.sys.cls });
      }
      for (const d of mine) node.kids.push(inPool(d) ? { kind: 'guess', cls: d } : { kind: 'end', cls: d });
    }
    ring = nextRing;
  }
  return sides;
}

// every static nobody has scanned, with the system it belongs to and its tier (wormholes from Home)
export type Unscanned = { parentId: string; cls: string; tier: number; end: boolean; side: string };
export function unscannedOf(homeId: string, sides: ChainSide[]): Unscanned[] {
  const out: Unscanned[] = [];
  const walk = (node: ChainNode, parentId: string, tier: number, side: string) => {
    if (node.kind === 'real') node.kids.forEach(k => walk(k, node.id, tier + 1, side));
    else if (!('id' in node && node.id)) out.push({ parentId, cls: node.cls, tier, end: node.kind === 'end', side });
  };
  sides.forEach(s => walk(s.root, homeId, 1, s.dest));
  return out;
}

// every scanned system of the chains, with its tier
export function realOf(sides: ChainSide[]) {
  const out: { node: ChainNode & { kind: 'real' }; tier: number; side: string }[] = [];
  const walk = (node: ChainNode, tier: number, side: string) => {
    if (node.kind !== 'real') return;
    out.push({ node, tier, side });
    node.kids.forEach(k => walk(k, tier + 1, side));
  };
  sides.forEach(s => walk(s.root, 1, s.dest));
  return out;
}

// ── words ──
export const CLASS_WORDS: Record<string, string> = { hs: 'High-sec', ls: 'Low-sec', ns: 'Null-sec' };
export const classWord = (cls: string) => CLASS_WORDS[cls] ?? cls.toUpperCase();

// "C3 Pulsar, shattered, with a static to high-sec"
export function seekWords(k: Seek): string {
  const first = [k.c ? `C${k.c}` : '', k.e].filter(Boolean).join(' ') || 'Any WH';
  const parts = [first];
  if (k.sh === 1) parts.push('shattered');
  if (k.sh === 2) parts.push('not shattered');
  if (k.s) parts.push(`with a static to ${K_SPACE.includes(k.s) ? classWord(k.s).toLowerCase() : classWord(k.s)}`);
  return parts.join(', ');
}

export function cleanSeek(raw: unknown): Seek | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const c = Number(o.c);
  const d = Number(o.d);
  const sh = Number(o.sh);
  const e = typeof o.e === 'string' ? o.e : '';
  const s = typeof o.s === 'string' ? o.s : '';
  if (!(c >= 0 && c <= 6) || !Number.isInteger(c)) return null;
  if (e && !WH_EFFECTS.includes(e)) return null;
  if (s && !STATIC_DESTS.includes(s)) return null;
  return {
    c,
    e,
    s,
    sh: sh === 1 ? 1 : sh === 2 ? 2 : 0,
    d: d >= 1 && d <= MAX_DEPTH && Number.isInteger(d) ? d : SEEK_START.d,
  };
}
