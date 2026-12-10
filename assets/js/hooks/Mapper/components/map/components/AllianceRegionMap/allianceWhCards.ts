// Alliance Map theme — half wormhole cards on the k-space region map (18 Oct 2026, step 3).
// Every wormhole connection on our map that starts from a k-space system in this region gets a half card
// next to that system's box: the wormhole's class + J-number (or, for a k-space → k-space wormhole, the
// other system's name + security). Cards for one box stack in a column on the side with the most free
// space; nearby boxes are pushed out of the way only when that side isn't free. Pure logic, no React.
// 19 Oct 2026 (feedback: a card on Otou covered the gate line to Hek): gate lines count as "in the way" too, and
// the column may slide a little off the middle (up/down, or left/right) so a line runs beside it, not under it.
// A box is pushed only if no free spot is left; a line is covered only if nothing else works.

export type CardSide = 'right' | 'left' | 'down' | 'up';

export const CARD_W = 83; // half a region-map box (166 × 60)
// bug 15 (30 Oct 2026, "try C"): 60 tall, was 50 — the same shape as a wormhole map box (110 × 40)
export const CARD_H = 60;
const LABEL = 26; // room above each card for its "To Home" label (24 px text, doubled 18 Oct 2026)
const GAP = 68; // between the k-space box and its cards (twice as long 17 Nov 2026: room for bubbles and 'eyes')
const STACK = 4; // between stacked cards (plus the label room)
const MARGIN = 6; // boxes closer than this count as in the way
const CLEAR = 10; // a column slid off the middle keeps this far from the box's middle line (so from its gate line)
const SLIDE_COST = 40; // slight preference for a column in the middle of its side
// 10 Dec 2026, his words: half systems "can be on the outside edge but preferably within the current bounds of the
// region" (the bounds = the rectangle round EVERY system shown, the neighbour regions' too). Each px² of a column
// outside that rectangle costs this much (a system's px² under a column costs 1), at most OUT_MAX in all: a free
// spot inside wins, a spot outside still beats covering most of a system or any gate line
const OUT_COST = 0.5;
const OUT_MAX = 6000;
const LINE_COST = 8000; // covering a gate line is worse than pushing a box aside (a whole box overlap is ~6,300)
export const MAX_STUBS = 5;
// a box with this many cards or more gets two columns side by side (near and far), on its left or right
const TWO_COL_FROM = 7;
const GAP2 = 150; // between the box and the near column: room for the lines to fan out without crossing
const COL_GAP = 100; // between the near and the far column
const STACK2 = 44; // between stacked cards of a two-column block: room for a far card's line to pass
const PASS = 12; // that line runs this far below the near card above it
// a third column, further out still, once the near and the far column both hold MAX_ROWS cards
const MAX_ROWS = 8;
const PASS3 = 30; // a third-column card's line runs this far below the near card above it, under the far card's line
const DROP3 = 26; // and between the near and the far column it drops this much more, to pass under the far card
const LEAD = 36; // the line turns level over this last stretch before the near column
const VIA = 20; // and is level from this far before the near column to this far past it
const STUB_LEN = 20; // how long the short dotted lines out of a card's far side are drawn (AllianceRegionMap.tsx)
// clear space kept past the ends of those dotted lines, so they never look like a line to another box
const STUB_CLEAR = 36;

export type CardBase = { id: string; x: number; y: number; outside: boolean };
// public: a public Thera / Turnur hole (bug 18) — source = the system it leads from, target = Thera / Turnur;
// it only gets a card beside the source, and never counts for the chain stubs or the way Home
export type CardConn = { source: string; target: string; type?: number; public?: boolean };
export type CardLine = { a: { x: number; y: number }; b: { x: number; y: number } }; // a gate line on the map

export type WhCard = {
  key: string; // `${kId}>${otherId}`
  kId: string; // the k-space system on this region map the card sits next to
  otherId: string; // the system at the other end of the wormhole
  stubs: number; // how many OTHER connections the far system has on our map (the chain going on)
  toHome: boolean; // the chain behind the wormhole reaches our Home system
  homes: string[]; // bug 234: which Home systems that chain reaches, the nearest first
  homeSplashes: number[]; // for each of `homes`: wormhole jumps from the k-space system to that Home (this one counts)
  public: boolean; // a public Thera / Turnur hole, not a connection on our map (bug 18)
  side: CardSide;
  x: number; // card centre
  y: number;
  via?: { x: number; y: number }[]; // a card of a two-column block: its line from the box goes through these
};

type Rect = { x0: number; y0: number; x1: number; y1: number };
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
// does the line from a to b pass through the rectangle? (Liang-Barsky clipping)
const lineHits = (l: CardLine, r: Rect) => {
  const dx = l.b.x - l.a.x;
  const dy = l.b.y - l.a.y;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, l.a.x - r.x0],
    [dx, r.x1 - l.a.x],
    [-dy, l.a.y - r.y0],
    [dy, r.y1 - l.a.y],
  ];
  for (const [pp, q] of edges) {
    if (pp === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
};

// the whole column of `n` cards on one side of a box centred at (x, y), plus each card's centre.
// slide 0 = column in the middle of that side; -1 / 1 = slid up / down (right, left sides) or left / right
// (up, down sides) until it is CLEAR px off the box's middle line
type Slide = -1 | 0 | 1;
const stackOn = (side: CardSide, x: number, y: number, n: number, W: number, H: number, slide: Slide = 0) => {
  const cellH = LABEL + CARD_H;
  const total = n * cellH + (n - 1) * STACK;
  const centres: { x: number; y: number }[] = [];
  let rect: Rect;
  if (side === 'right' || side === 'left') {
    const x0 = side === 'right' ? x + W / 2 + GAP : x - W / 2 - GAP - CARD_W;
    const y0 = slide < 0 ? y - CLEAR - total : slide > 0 ? y + CLEAR : y - total / 2 - LABEL / 2;
    rect = { x0, y0, x1: x0 + CARD_W, y1: y0 + total };
    for (let i = 0; i < n; i++)
      centres.push({ x: x0 + CARD_W / 2, y: rect.y0 + i * (cellH + STACK) + LABEL + CARD_H / 2 });
  } else {
    const down = side === 'down';
    const y0 = down ? y + H / 2 + GAP : y - H / 2 - GAP - total;
    const x0 = slide < 0 ? x - CLEAR - CARD_W : slide > 0 ? x + CLEAR : x - CARD_W / 2;
    rect = { x0, y0, x1: x0 + CARD_W, y1: y0 + total };
    for (let i = 0; i < n; i++) {
      // the first card is the one nearest the box
      const j = down ? i : n - 1 - i;
      centres.push({ x: x0 + CARD_W / 2, y: y0 + j * (cellH + STACK) + LABEL + CARD_H / 2 });
    }
  }
  return { rect, centres };
};

// two columns on the right or left of a box: the first half of the cards in the near column, the rest in the far
// column half a step lower, so the line to each far card runs level through the gap under a near card
const stackTwo = (side: CardSide, x: number, y: number, n: number, W: number, slide: Slide = 0) => {
  const three = n > 2 * MAX_ROWS;
  const m = three ? Math.max(MAX_ROWS, Math.ceil(n / 3)) : Math.ceil(n / 2);
  const f = three ? m : n - m;
  const t = n - m - f; // cards in the third column, in the middle rows
  const t0 = Math.floor((m - t) / 2);
  const pitch = LABEL + CARD_H + STACK2;
  const nearY = (i: number) => i * pitch + LABEL + CARD_H / 2;
  const farY = (j: number) => j * pitch + LABEL + CARD_H + PASS;
  const passY = (j: number) => j * pitch + LABEL + CARD_H + PASS3;
  const total = Math.max(nearY(m - 1), f ? farY(f - 1) : 0, t ? passY(t0 + t - 1) + DROP3 : 0) + CARD_H / 2;
  const y0 = slide < 0 ? y - CLEAR - total : slide > 0 ? y + CLEAR : y - total / 2 - LABEL / 2;
  const right = side === 'right';
  const nx0 = right ? x + W / 2 + GAP2 : x - W / 2 - GAP2 - CARD_W;
  const fx0 = right ? nx0 + CARD_W + COL_GAP : nx0 - COL_GAP - CARD_W;
  const tx0 = right ? fx0 + CARD_W + COL_GAP : fx0 - COL_GAP - CARD_W;
  const ox0 = t ? tx0 : fx0; // the outermost column
  const rect: Rect = { x0: Math.min(nx0, ox0), y0, x1: Math.max(nx0, ox0) + CARD_W, y1: y0 + total };
  const centres: { x: number; y: number }[] = [];
  const vias: ({ x: number; y: number }[] | undefined)[] = [];
  // every line runs straight from the box to a point just before the near column, then level: to its near card,
  // or on through the gap to its far card. All those points are on one upright line, so the fan never crosses
  // itself. `lead` = a point on the straight part, where the line starts to turn level
  const fan = (yy: number) => {
    const before = { x: right ? nx0 - VIA : nx0 + CARD_W + VIA, y: yy };
    const d = Math.hypot(before.x - x, before.y - y) || 1;
    const lead = { x: before.x - ((before.x - x) / d) * LEAD, y: before.y - ((before.y - y) / d) * LEAD };
    return [lead, before];
  };
  for (let i = 0; i < m; i++) {
    centres.push({ x: nx0 + CARD_W / 2, y: y0 + nearY(i) });
    vias.push(fan(y0 + nearY(i)));
  }
  const pastNear = (yy: number) => ({ x: right ? nx0 + CARD_W + VIA : nx0 - VIA, y: yy });
  for (let j = 0; j < f; j++) {
    const yy = y0 + farY(j);
    centres.push({ x: fx0 + CARD_W / 2, y: yy });
    vias.push([...fan(yy), pastNear(yy)]);
  }
  // a third-column card's line: through the same gap of the near column, under the far card's line, then a little
  // lower to pass under that far card, then level to its own card
  for (let j = t0; j < t0 + t; j++) {
    const py = y0 + passY(j);
    const yy = py + DROP3;
    centres.push({ x: tx0 + CARD_W / 2, y: yy });
    vias.push([
      ...fan(py),
      pastNear(py),
      { x: right ? fx0 - VIA : fx0 + CARD_W + VIA, y: yy },
      { x: right ? fx0 + CARD_W + VIA : fx0 - VIA, y: yy },
    ]);
  }
  return { rect, centres, vias };
};
const TWO_SIDES: CardSide[] = ['right', 'left'];

// the column's rectangle made longer on its far side: the dotted lines and the clear space past them
const withStubRoom = (r: Rect, side: CardSide): Rect => {
  const d = STUB_LEN + STUB_CLEAR;
  return {
    x0: side === 'left' ? r.x0 - d : r.x0,
    y0: side === 'up' ? r.y0 - d : r.y0,
    x1: side === 'right' ? r.x1 + d : r.x1,
    y1: side === 'down' ? r.y1 + d : r.y1,
  };
};

const SIDES: CardSide[] = ['right', 'left', 'down', 'up'];
const SLIDES: Slide[] = [0, -1, 1];

export const placeWhCards = (
  base: CardBase[],
  conns: CardConn[],
  homeIds: Set<string>,
  W: number,
  H: number,
  lines: CardLine[] = [],
): { cards: WhCard[]; shift: Map<string, { dx: number; dy: number }> } => {
  const cards: WhCard[] = [];
  const shift = new Map<string, { dx: number; dy: number }>();
  const byId = new Map(base.map(n => [n.id, n]));

  // every connection on our map, by system (for the chain stubs and the way Home)
  const nbrs = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    if (!nbrs.has(a)) nbrs.set(a, new Set());
    nbrs.get(a)!.add(b);
  };
  for (const c of conns) {
    if (c.public) continue;
    add(String(c.source), String(c.target));
    add(String(c.target), String(c.source));
  }
  // which Homes does the chain behind `start` reach without going back through `from`? (bug 234: the nearest first)
  const homesBehind = (start: string, from: string) => {
    const seen = new Set([from, start]);
    const todo: [string, number][] = [[start, 1]];
    const found: [string, number][] = [];
    while (todo.length) {
      const [s, n] = todo.shift()!;
      if (homeIds.has(s)) found.push([s, n]);
      for (const t of nbrs.get(s) ?? [])
        if (!seen.has(t)) {
          seen.add(t);
          todo.push([t, n + 1]);
        }
    }
    return found;
  };

  // which wormholes each k-space box in this region has
  const perBox = new Map<string, string[]>();
  const real = new Set<string>(); // `${k}>${o}` of wormholes on our map (they win over a public hole)
  const pub = new Set<string>();
  for (const c of conns) {
    if ((c.type ?? 0) !== 0) continue; // wormholes only (not gates / bridges)
    const a = String(c.source);
    const b = String(c.target);
    const ends = c.public
      ? [[a, b]]
      : [
          [a, b],
          [b, a],
        ];
    for (const [k, o] of ends) {
      (c.public ? pub : real).add(`${k}>${o}`);
      const n = byId.get(k);
      if (!n || n.outside || k === o) continue;
      const list = perBox.get(k) ?? [];
      if (!list.includes(o)) list.push(o);
      perBox.set(k, list);
    }
  }

  const boxRect = (n: CardBase): Rect => ({
    x0: n.x - W / 2 - MARGIN,
    y0: n.y - H / 2 - MARGIN,
    x1: n.x + W / 2 + MARGIN,
    y1: n.y + H / 2 + MARGIN,
  });
  const placed: Rect[] = []; // card columns already placed (other boxes' cards)
  // the region's bounds: the rectangle round every box shown
  const bounds: Rect = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const n of base) {
    bounds.x0 = Math.min(bounds.x0, n.x - W / 2);
    bounds.y0 = Math.min(bounds.y0, n.y - H / 2);
    bounds.x1 = Math.max(bounds.x1, n.x + W / 2);
    bounds.y1 = Math.max(bounds.y1, n.y + H / 2);
  }
  const outside = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0) - overlap(r, bounds);

  for (const kId of [...perBox.keys()].sort()) {
    const k = byId.get(kId)!;
    const others = perBox.get(kId)!.sort();
    const isPublic = (o: string) => pub.has(`${kId}>${o}`) && !real.has(`${kId}>${o}`);
    const stubsOf = (o: string) =>
      isPublic(o) ? 0 : Math.max(0, (nbrs.get(o)?.size ?? 1) - (nbrs.get(o)?.has(kId) ? 1 : 0));
    // a column stacked sideways shows every card's dotted lines; one stacked up / down only the last card's
    const stubbed = (side: CardSide) =>
      side === 'right' || side === 'left' ? others.some(o => stubsOf(o) > 0) : stubsOf(others[others.length - 1]) > 0;
    // the free spot: least overlap with other boxes and with cards already placed, no gate line under it
    let best: {
      side: CardSide;
      score: number;
      rect: Rect;
      centres: { x: number; y: number }[];
      vias?: ({ x: number; y: number }[] | undefined)[];
    } | null = null;
    const two = others.length >= TWO_COL_FROM;
    for (const side of two ? TWO_SIDES : SIDES)
      for (const slide of SLIDES) {
        const {
          rect: column,
          centres,
          vias,
        } = two
          ? stackTwo(side, k.x, k.y, others.length, W, slide)
          : { ...stackOn(side, k.x, k.y, others.length, W, H, slide), vias: undefined };
        const rect = stubbed(side) ? withStubRoom(column, side) : column;
        let score = slide ? SLIDE_COST : 0;
        score += Math.min(OUT_MAX, outside(column) * OUT_COST);
        for (const n of base) if (n.id !== kId) score += overlap(rect, boxRect(n));
        for (const r of placed) score += overlap(rect, r) * 2;
        for (const l of lines) if (lineHits(l, rect)) score += LINE_COST;
        if (!best || score < best.score - 0.5) best = { side, score, rect, centres, vias };
      }
    const { side, rect, centres, vias } = best!;
    placed.push(rect);
    others.forEach((o, i) => {
      const homes = isPublic(o) ? [] : homesBehind(o, kId);
      cards.push({
        key: `${kId}>${o}`,
        kId,
        otherId: o,
        stubs: stubsOf(o),
        toHome: homes.length > 0,
        homes: homes.map(h => h[0]),
        homeSplashes: homes.map(h => h[1]),
        public: isPublic(o),
        side,
        x: centres[i].x,
        y: centres[i].y,
        via: vias?.[i],
      });
    });
    // nearby boxes still in the way are pushed outward, just far enough (only those)
    if (best!.score <= 0) continue;
    for (const n of base) {
      if (n.id === kId) continue;
      const b = boxRect(n);
      if (overlap(rect, b) <= 0) continue;
      const s = shift.get(n.id) ?? { dx: 0, dy: 0 };
      if (side === 'right') s.dx = Math.max(s.dx, rect.x1 - b.x0);
      if (side === 'left') s.dx = Math.min(s.dx, rect.x0 - b.x1);
      if (side === 'down') s.dy = Math.max(s.dy, rect.y1 - b.y0);
      if (side === 'up') s.dy = Math.min(s.dy, rect.y0 - b.y1);
      shift.set(n.id, s);
    }
  }
  settlePushed(base, shift, W, H);
  return { cards, shift };
};

// bug 73 (6 Nov 2026): a pushed box must not land on another box. A box a pushed box now sits on is
// pushed along too, the same way, just far enough (and so on down the chain); boxes that already touched
// before any push are left alone.
const SETTLE_GAP = 12; // room left between a pushed box and the box it moved along
const settlePushed = (base: CardBase[], shift: Map<string, { dx: number; dy: number }>, W: number, H: number) => {
  if (!shift.size) return;
  const hit = (ax: number, ay: number, bx: number, by: number) => Math.abs(ax - bx) < W && Math.abs(ay - by) < H;
  const at = (n: CardBase) => {
    const s = shift.get(n.id);
    return { x: n.x + (s?.dx ?? 0), y: n.y + (s?.dy ?? 0), s };
  };
  for (let round = 0; round < 60; round++) {
    let changed = false;
    for (let i = 0; i < base.length; i++)
      for (let j = i + 1; j < base.length; j++) {
        const a = base[i];
        const b = base[j];
        const pa = at(a);
        const pb = at(b);
        if (!pa.s && !pb.s) continue;
        if (!hit(pa.x, pa.y, pb.x, pb.y) || hit(a.x, a.y, b.x, b.y)) continue;
        // the pusher = the box pushed further; the other one moves on in the pusher's direction
        const size = (v?: { dx: number; dy: number }) => (v ? Math.abs(v.dx) + Math.abs(v.dy) : 0);
        const aLeads = size(pa.s) >= size(pb.s);
        const pp = aLeads ? pa : pb;
        const m = aLeads ? b : a;
        const pm = aLeads ? pb : pa;
        const d = pp.s!;
        const s = shift.get(m.id) ?? { dx: 0, dy: 0 };
        if (Math.abs(d.dx) >= Math.abs(d.dy)) {
          if (d.dx >= 0) s.dx += pp.x + W + SETTLE_GAP - pm.x;
          else s.dx -= pm.x - (pp.x - W - SETTLE_GAP);
        } else if (d.dy >= 0) s.dy += pp.y + H + SETTLE_GAP - pm.y;
        else s.dy -= pm.y - (pp.y - H - SETTLE_GAP);
        shift.set(m.id, s);
        changed = true;
      }
    if (!changed) return;
  }
};
