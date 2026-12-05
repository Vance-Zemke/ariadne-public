// @ts-nocheck
// Alliance Map theme — Rolling Assistant: the maths and everything drawn inside the window.
// Plain page code (no React), the same as the stand-alone calculator page, so the two stay in step:
// the parts between the CORE marks are copied from that page word for word.
const HOT = 300,
  COLD = 200,
  MAXSHIPS = 6;
let MARGIN = 50;
//CORE-START
// sizes are whole numbers of M; a state is every real size from lo to hi that still fits what was seen
function split(lo, hi, used) {
  const t = Math.floor(used * 10 / 9);
  const cuts = [['X', -Infinity, used], ['C', used + 1, t], ['R', t + 1, used * 2], ['F', used * 2 + 1, Infinity]];
  const out = [];
  for (const [look, a, b] of cuts) { const l = Math.max(lo, a), h = Math.min(hi, b); if (l <= h) out.push({ look, lo: l, hi: h }); }
  return out;
}
// a result counts sizes: x closed with everyone home, c crit with everyone home, s neither, r a pilot rolled out
function better(a, b, aim) {
  if (aim === 'crit') return a.c !== b.c ? a.c > b.c : a.x !== b.x ? a.x < b.x : a.left !== b.left ? a.left < b.left : a.waves !== b.waves ? a.waves < b.waves : a.jumps < b.jumps;
  return a.s !== b.s ? a.s < b.s : a.left !== b.left ? a.left < b.left : a.waves !== b.waves ? a.waves < b.waves : a.c !== b.c ? a.c < b.c : a.jumps < b.jumps;
}
function planner(aim) {
  const memo = new Map();
  const best = (lo, hi, used, far, fresh) => {
    const key = lo + '|' + hi + '|' + used + '|' + far + '|' + fresh;
    if (memo.has(key)) return memo.get(key);
    let res;
    if (far === 0) {
      let c0 = 0, left0 = 0;
      for (const p of split(lo, hi, used)) { const n = p.hi - p.lo + 1; if (p.look === 'C') c0 += n; else left0 += ((p.lo + p.hi) / 2 - used) * n; }
      res = { x: 0, c: c0, s: hi - lo + 1 - c0, r: 0, x2: 0, c2: c0, s2: hi - lo + 1 - c0, r2: 0, left: left0, waves: 0, jumps: 0, move: null };
      for (let k = 1; k <= fresh; k++) for (let h = 0; h <= k; h++) {
        const mass = COLD * k + (HOT - COLD) * h;
        if (mass + Math.max(MARGIN, 1) > lo - used) continue;
        const c = { x: 0, c: 0, s: 0, r: 0, x2: 0, c2: 0, s2: 0, r2: 0, left: 0, waves: 0, jumps: 0, move: { dir: 'out', ships: k, hot: h, mass, risk: 0, thin: 0 } };
        let dead = false;
        for (const p of split(lo, hi, used + mass)) {
          const n = best(p.lo, p.hi, used + mass, k, fresh - k);
          if (n.dead) { dead = true; break; }
          c.x += n.x; c.c += n.c; c.s += n.s; c.left += n.left; c.waves = Math.max(c.waves, 1 + n.waves); c.jumps = Math.max(c.jumps, k + n.jumps);
          const f = n.alt || n; c.x2 += f.x2; c.c2 += f.c2; c.s2 += f.s2; c.r2 += f.r2;
        }
        if (!dead && better(c, res, aim)) res = c;
      }
    } else {
      const k = far, total = hi - lo + 1;
      // everyone comes back; the lowest `risk` sizes close before the last ship is through
      const back = (h, risk, thin) => {
        const mass = COLD * k + (HOT - COLD) * h;
        const c = { x: 0, c: 0, s: 0, r: risk, x2: 0, c2: 0, s2: 0, r2: risk, left: 0, waves: 0, jumps: 0, move: { dir: 'back', ships: k, hot: h, mass, risk, thin } };
        for (const p of split(lo + risk, hi, used + mass)) {
          if (p.look === 'X') { c.x += p.hi - p.lo + 1; c.x2 += p.hi - p.lo + 1; c.waves = Math.max(c.waves, 1); c.jumps = Math.max(c.jumps, k); continue; }
          const n = best(p.lo, p.hi, used + mass, 0, fresh);
          c.x += n.x; c.c += n.c; c.s += n.s; c.left += n.left; c.waves = Math.max(c.waves, 1 + n.waves); c.jumps = Math.max(c.jumps, k + n.jumps);
          const f = n.alt || n; c.x2 += f.x2; c.c2 += f.c2; c.s2 += f.s2; c.r2 += f.r2;
        }
        return c;
      };
      res = null; let alt = null;
      for (let h = 0; h <= k; h++) {
        const mass = COLD * k + (HOT - COLD) * h, last = h ? HOT : COLD;
        const risk = Math.max(0, Math.min(hi, used + mass - last) - lo + 1);
        if (risk >= total) continue;
        // thin: sizes where less than MARGIN is spare before the last ship
        const thin = Math.max(0, Math.min(hi, used + mass - last + Math.max(MARGIN, 1) - 1) - lo + 1);
        const c = back(h, risk, thin);
        if (thin === 0) { if (!res || better(c, res, aim)) res = c; }
        else {
          const g = aim === 'crit' ? c.c : c.x, ga = alt ? (aim === 'crit' ? alt.c : alt.x) : -1;
          if (g > ga || (g === ga && (c.r < alt.r || (c.r === alt.r && thin < alt.move.thin)))) alt = c;
        }
      }
      if (!res) res = { dead: true };
      else if (alt && (aim === 'crit' ? alt.c > res.c : alt.x > res.x)) res = Object.assign({}, res, { alt });
    }
    memo.set(key, res); return res;
  };
  return best;
}
//CORE-END
//CORE2-START
// the same game with unknown mass from other players: a state is, for each real size, every mass that can be left
function engineUnknown(aim, lo, hi, known, state) {
  const G = 10, sizes = []; for (let s = lo; s < hi; s += G) sizes.push(s); sizes.push(hi);
  const n = sizes.length, H = sizes.map(s => Math.floor(s / 2)), T = sizes.map(s => Math.floor(s / 10));
  const mk = () => ({ a: new Int32Array(n).fill(1), b: new Int32Array(n), w: 0 });
  const put = (p, i, l, h) => { if (l <= h) { p.a[i] = l; p.b[i] = h; p.w += h - l + 1; } };
  // what is left after `mass` more goes through, cut into the states; cells under `floor` are left out
  const cut = (reg, mass, floor) => {
    const o = { X: 0, F: mk(), R: mk(), C: mk() };
    for (let i = 0; i < n; i++) {
      if (reg.a[i] > reg.b[i]) continue;
      let a = Math.max(reg.a[i], floor) - mass; const b = reg.b[i] - mass; if (a > b) continue;
      if (a <= 0) { o.X += Math.min(b, 0) - a + 1; a = 1; if (a > b) continue; }
      put(o.C, i, a, Math.min(b, T[i])); put(o.R, i, Math.max(a, T[i] + 1), Math.min(b, H[i])); put(o.F, i, Math.max(a, H[i] + 1), b);
    }
    for (const k of ['F', 'R', 'C']) if (!o[k].w) o[k] = null;
    return o;
  };
  const count = (reg, max) => { let c = 0; for (let i = 0; i < n; i++) if (reg.a[i] <= reg.b[i] && reg.a[i] <= max) c += Math.min(reg.b[i], max) - reg.a[i] + 1; return c; };
  const sumR = reg => { let t = 0; for (let i = 0; i < n; i++) if (reg.a[i] <= reg.b[i]) t += (reg.a[i] + reg.b[i]) / 2 * (reg.b[i] - reg.a[i] + 1); return t; };
  const goal = c => aim === 'crit' ? c.c : c.x, score = c => goal(c) - 3 * c.r;
  const memo = new Map();
  // one plan is one trip out and one trip back; `more` is false once that trip back is done
  const best = (reg, far, fresh, more) => {
    const key = far + '|' + fresh + '|' + more + '|' + reg.a.join() + '|' + reg.b.join();
    if (memo.has(key)) return memo.get(key);
    const total = reg.w, risky = []; let main;
    const add = (c, parts, k, nFar, nFresh) => { for (const st of ['F', 'R', 'C']) { const p = parts[st]; if (!p) continue; const m = best(p, nFar, nFresh, false); c.x += m.x; c.c += m.c; c.s += m.s; c.r += m.r; c.left += m.left; if (m.unsure) c.unsure = true; const f = m.alt || m; c.x2 += f.x2; c.c2 += f.c2; c.s2 += f.s2; c.r2 += f.r2; c.waves = Math.max(c.waves, 1 + m.waves); c.jumps = Math.max(c.jumps, k + m.jumps); } };
    if (far === 0) {
      const p0 = cut(reg, 0, -Infinity), c0 = p0.C ? p0.C.w : 0;
      main = { x: 0, c: c0, s: total - c0, r: 0, x2: 0, c2: c0, s2: total - c0, r2: 0, unsure: false, left: (p0.F ? sumR(p0.F) : 0) + (p0.R ? sumR(p0.R) : 0), waves: 0, jumps: 0, move: null };
      if (more && c0 < total) for (let k = 1; k <= fresh; k++) for (let h = 0; h <= k; h++) {
        const mass = COLD * k + (HOT - COLD) * h, p = cut(reg, mass, -Infinity);
        if (p.X >= total) continue;
        const thin = count(reg, mass + Math.max(MARGIN, 1) - 1);
        const c = { x: 0, c: 0, s: 0, r: p.X, x2: 0, c2: 0, s2: 0, r2: p.X, unsure: thin > 0, left: 0, waves: 1, jumps: k, move: { dir: 'out', ships: k, hot: h, mass, risk: p.X, thin } };
        add(c, p, k, k, fresh - k);
        if (!c.unsure) { if (better(c, main, aim)) main = c; } else risky.push(c);
      }
    } else {
      const k = far; main = null;
      for (let h = 0; h <= k; h++) {
        const mass = COLD * k + (HOT - COLD) * h, last = h ? HOT : COLD, rW = count(reg, mass - last);
        if (rW >= total) continue;
        const p = cut(reg, mass, mass - last + 1);
        const thin = count(reg, mass - last + Math.max(MARGIN, 1) - 1);
        const c = { x: p.X, c: 0, s: 0, r: rW, x2: p.X, c2: 0, s2: 0, r2: rW, unsure: thin > 0, left: 0, waves: 1, jumps: k, move: { dir: 'back', ships: k, hot: h, mass, risk: rW, thin } };
        add(c, p, k, 0, fresh);
        if (!c.unsure) { if (!main || better(c, main, aim)) main = c; } else risky.push(c);
      }
      // every way back could leave a pilot behind: the first way is the one with the least risk
      if (!main && risky.length) { risky.sort((p, q) => p.r - q.r || p.move.thin - q.move.thin || (better(p, q, aim) ? -1 : 1)); main = risky.shift(); }
      if (!main) main = { x: 0, c: 0, s: 0, r: total, x2: 0, c2: 0, s2: 0, r2: total, unsure: true, left: 0, waves: 0, jumps: 0, move: null };
    }
    let alt = null;
    for (const c of risky) if (goal(c) > goal(main) && (!alt || score(c) > score(alt))) alt = c;
    const res = Object.assign({}, main, { total, alt });
    memo.set(key, res); return res;
  };
  const start = mk();
  for (let i = 0; i < n; i++) { const top = sizes[i] - known; if (state === 'F') put(start, i, H[i] + 1, top); else if (state === 'R') put(start, i, T[i] + 1, Math.min(H[i], top)); else put(start, i, 1, Math.min(T[i], top)); }
  const wrap = (c, total) => c && c.move ? Object.assign({}, c.move, { x: c.x, c: c.c, s: c.s, r: c.r, x2: c.x2, c2: c.c2, s2: c.s2, r2: c.r2, unsure: c.unsure, total }) : null;
  return {
    ok: start.w > 0, memo, round: true,
    root: fresh => ({ reg: start, far: 0, fresh }),
    plan: st => { const r = best(st.reg, st.far, st.fresh, true); return Object.assign({}, r, { move: wrap(r, r.total), alt: wrap(r.alt, r.total) }); },
    next: (st, mv) => {
      const last = mv.hot ? HOT : COLD, o = cut(st.reg, mv.mass, mv.dir === 'back' ? mv.mass - last + 1 : -Infinity), out = { X: o.X > 0 };
      out.w = { F: o.F ? o.F.w : 0, R: o.R ? o.R.w : 0, C: o.C ? o.C.w : 0, X: o.X, O: mv.dir === 'back' ? count(st.reg, mv.mass - last) : 0, total: st.reg.w };
      for (const k of ['F', 'R', 'C']) if (o[k]) out[k] = { reg: o[k], far: mv.dir === 'out' ? mv.ships : 0, fresh: mv.dir === 'out' ? st.fresh - mv.ships : st.fresh, sent: (st.sent || 0) + mv.mass };
      return out;
    },
    left: st => { let l = Infinity, h = 0; for (let i = 0; i < n; i++) if (st.reg.a[i] <= st.reg.b[i]) { l = Math.min(l, st.reg.a[i]); h = Math.max(h, st.reg.b[i]); } return [l, h]; },
    allCrit: st => { for (let i = 0; i < n; i++) if (st.reg.a[i] <= st.reg.b[i] && st.reg.b[i] > T[i]) return false; return true; },
    sizes, cells: st => st.reg,
  };
}
// no unknown mass: the exact maths above behind the same doors
function engineExact(aim, lo, hi, used) {
  const best = planner(aim);
  const wrap = (c, total) => c && c.move ? Object.assign({}, c.move, { x: c.x, c: c.c, s: c.s, r: c.r, x2: c.x2, c2: c.c2, s2: c.s2, r2: c.r2, unsure: c.move.thin > 0, total }) : null;
  return {
    ok: lo <= hi,
    root: fresh => ({ lo, hi, used, far: 0, fresh }),
    plan: st => { const r = best(st.lo, st.hi, st.used, st.far, st.fresh), total = st.hi - st.lo + 1; return Object.assign({}, r, { total, move: wrap(r, total), alt: wrap(r.alt, total) }); },
    next: (st, mv) => {
      const used2 = st.used + mv.mass, out = { X: false };
      out.w = { F: 0, R: 0, C: 0, X: 0, O: mv.risk || 0, total: st.hi - st.lo + 1 };
      for (const p of split(st.lo + (mv.risk || 0), st.hi, used2)) { out.w[p.look] = p.hi - p.lo + 1; if (p.look === 'X') out.X = true; else out[p.look] = { lo: p.lo, hi: p.hi, used: used2, far: mv.dir === 'out' ? mv.ships : 0, fresh: mv.dir === 'out' ? st.fresh - mv.ships : st.fresh, sent: (st.sent || 0) + mv.mass }; }
      return out;
    },
    left: st => [Math.max(0, st.lo - st.used), st.hi - st.used],
    allCrit: st => split(st.lo, st.hi, st.used).every(p => p.look === 'C'),
  };
}
//CORE2-END
// for trying the maths by program
export const rollMaths = { split, better, engineExact, engineUnknown, setMargin: v => { MARGIN = v; } };

const NOW = { F: 'Fresh', R: 'Massed (Half)', C: 'Crit' };
const AFTER = { F: 'Still fresh', R: 'Massed (Half)', C: 'Crit', X: 'Closed' };
const AIMS = { close: 'Close it', crit: 'Crit it' };
const SAFE = { off: 'None', on: '50M to spare' };
const UNK = { none: 'None, the hole is new', possible: 'Possible' };
const CLS = { hs: 'high-sec', ls: 'low-sec', ns: 'null-sec', thera: 'Thera' };
const m = n => n.toLocaleString('en-US') + 'M';
// every class name of the page gets this in front, so nothing of the map's own styles can reach in
const P = 'rl-';
const pre = cls => cls.split(' ').filter(Boolean).map(c => P + c).join(' ');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = pre(cls); if (text != null) e.textContent = text; return e; };
// one chance: never "0%" for something that can happen, never "100%" for something that can fail
function pct(n, t) {
  if (n <= 0) return '0%'; if (n >= t) return '100%';
  const p = 100 * n / t;
  if (p < 1) return Math.max(0.1, Math.floor(p * 10) / 10).toFixed(1) + '%';
  if (p > 99) return Math.min(99.9, Math.ceil(p * 10) / 10).toFixed(1) + '%';
  return Math.floor(p) + '%';
}
// several chances that must add up to 100
function pcts(parts, t) {
  const fine = parts.some(n => n > 0 && n < t && (n * 100 < t || (t - n) * 100 < t)), k = fine ? 10 : 1;
  const raw = parts.map(n => n * 100 * k / t), fl = raw.map(Math.floor);
  const rest = 100 * k - fl.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).slice(0, rest).forEach(o => fl[o[1]]++);
  parts.forEach((n, i) => { if (n > 0 && fl[i] === 0) { fl[i] = 1; fl[fl.indexOf(Math.max(...fl))]--; } });
  return fl.map(v => v === 0 ? '0%' : v === 100 * k ? '100%' : (fine ? (v / 10).toFixed(1) : v) + '%');
}
function who(mv) { return mv.ships === 1 ? '1 battleship jumps' : mv.ships + ' battleships jump'; }
function mix(mv) { return mv.hot === mv.ships ? (mv.ships === 1 ? 'HOT' : 'all HOT') : mv.hot === 0 ? (mv.ships === 1 ? 'COLD' : 'all COLD') : mv.hot + ' HOT, ' + (mv.ships - mv.hot) + ' COLD'; }
// the same words with HOT in red and COLD in blue
function mixEl(mv) { const f = document.createDocumentFragment(); mix(mv).split(/(all HOT|all COLD|\d+ HOT|\d+ COLD|HOT|COLD)/).forEach(t => f.append(/HOT$|COLD$/.test(t) ? el('span', /HOT$/.test(t) ? 'hot' : 'cold', t) : t)); return f; }
function order(mv) { return mv.dir === 'back' && mv.hot > 0 && mv.hot < mv.ships ? 'Cold ships first, a hot ship last.' : ''; }
function span(lr) { return lr[0] === lr[1] ? m(lr[0]) : m(lr[0]) + ' to ' + m(lr[1]); }
// the chances at the end of the roll when this way is taken now
function chanceRows(w, plain) {
  // x, c, r, s count the first way on every later trip; x2 … the riskier way wherever one is offered: a span when they differ
  const span2 = !plain && w.x2 != null && (w.x2 !== w.x || w.c2 !== w.c || w.r2 !== w.r || w.s2 !== w.s);
  const rows = [['Chance: closed', w.x, w.x2], ['Chance: crit', w.c, w.c2], ['Chance: a pilot is rolled out', w.r, w.r2]];
  if (w.s > 0 || (span2 && w.s2 > 0)) rows.push(['Chance: not closed, not crit', w.s, w.s2]);
  const p = pcts(rows.map(r => r[1]), w.total), q = span2 ? pcts(rows.map(r => r[2]), w.total) : p;
  return rows.map((r, i) => [r[0], p[i] === q[i] ? p[i] : (r[1] <= r[2] ? p[i] + ' to ' + q[i] : q[i] + ' to ' + p[i]), i === 2 && (r[1] > 0 || (span2 && r[2] > 0))]);
}
function picture(mv, code, least) {
  const out = mv.dir === 'out', hots = [], colds = [];
  for (let i = 0; i < mv.hot; i++) hots.push(true);
  for (let i = 0; i < mv.ships - mv.hot; i++) colds.push(false);
  const rows = out ? hots.concat(colds) : colds.concat(hots);
  const top = 34, gap = 24, h = top + Math.max(rows.length, least || 0) * gap + 16, s = out ? 1 : -1, tail = out ? 64 : 246, tip = out ? 250 : 60;
  const a = 16, b = 26, c = h - 14, d = h - 6;
  const hole = 'M108,' + a + ' C130,' + a + ' 135,' + b + ' 155,' + b + ' C175,' + b + ' 180,' + a + ' 202,' + a + ' L202,' + d + ' C180,' + d + ' 175,' + c + ' 155,' + c + ' C135,' + c + ' 130,' + d + ' 108,' + d + ' Z';
  let g = '';
  rows.forEach((hot, i) => {
    const y = top + i * gap + 8, head = hot ? 9 : 7, col = hot ? '#ef4444' : '#60a5fa';
    g += '<text class="rl-ship" x="' + (out ? 9 : 301) + '" y="' + (y + 4) + '" text-anchor="' + (out ? 'start' : 'end') + '">BS <tspan fill="' + col + '" font-weight="700">' + (hot ? 'HOT' : 'COLD') + '</tspan></text>'
      + '<line x1="' + tail + '" y1="' + y + '" x2="' + (tip - s * head) + '" y2="' + y + '" stroke="' + col + '" stroke-width="' + (hot ? 5 : 1.8) + '" stroke-linecap="round"/>'
      + '<polygon fill="' + col + '" points="' + tip + ',' + y + ' ' + (tip - s * (head + 3)) + ',' + (y - head * 0.7) + ' ' + (tip - s * (head + 3)) + ',' + (y + head * 0.7) + '"/>';
  });
  const box = document.createElement('div');
  box.innerHTML = '<svg class="rl-pic" viewBox="0 0 310 ' + h + '" role="img" aria-label="Battleships jumping ' + mv.dir + '">'
    + '<rect class="rl-sys" x="1" y="2" width="107" height="' + (h - 4) + '" rx="12"/><rect class="rl-sys" x="202" y="2" width="107" height="' + (h - 4) + '" rx="12"/>'
    + '<path class="rl-hole" d="' + hole + '"/><text class="rl-code" x="155" y="20" text-anchor="middle">' + code + '</text>'
    + '<text class="rl-side" x="54" y="15" text-anchor="middle">HOME SIDE</text><text class="rl-side" x="256" y="15" text-anchor="middle">OTHER SIDE</text>' + g + '</svg>';
  return box.firstChild;
}
// an arrow from x (0 to 400 across the panel) down to the question that comes next
function arrow(x) {
  const d = document.createElement('div');
  d.innerHTML = '<svg class="rl-next" viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden="true"><path d="M' + x + ',0 L200,50" /><polygon points="192,48 208,48 200,64" /></svg>';
  return d.firstChild;
}

const FRAME =
  '<div class="rl-top rl-id-top"></div>'
  + '<section class="rl-panel">'
  + '<div class="rl-row"><span class="rl-lab">Aim</span><span class="rl-btns rl-id-aims"></span><span class="rl-lab rl-gap rl-id-typeLab">Wormhole type</span><div class="rl-dd rl-id-code"><button type="button" class="rl-ddbtn rl-id-codeBtn" aria-haspopup="listbox" aria-expanded="false"></button><div class="rl-ddlist rl-id-codeList" role="listbox" hidden></div></div></div>'
  + '<div class="rl-id-typeMsg"></div>'
  + '<div class="rl-row"><span class="rl-lab">Current mass status:</span><span class="rl-btns rl-id-looks"></span><span class="rl-auto rl-id-autoNote"></span></div>'
  + '<div class="rl-row"><span class="rl-lab">Known mass through hole:</span><input class="rl-id-through" type="range" min="0" max="2190" step="10" value="0"><span class="rl-num rl-id-throughNum">0M</span></div>'
  + '<div class="rl-row rl-last"><span class="rl-lab">Unknown mass from other players?</span><span class="rl-btns rl-id-unks"></span><span class="rl-lab rl-gap">Add a safety margin?</span><span class="rl-btns rl-id-safes"></span></div>'
  + '<div class="rl-id-setupMsg"></div>'
  + '</section>'
  + '<section class="rl-panel rl-live rl-id-liveBox">'
  + '<div class="rl-livehead"><h2>The roll, one trip at a time</h2><span class="rl-id-holehead"></span></div>'
  + '<div class="rl-row"><span class="rl-lab rl-wide">Number of battleships available to you:</span><span class="rl-btns rl-id-ships"></span></div>'
  + '<div class="rl-key rl-id-key"></div>'
  + '<div class="rl-id-live"></div>'
  + '</section>'
  + '<details class="rl-panel rl-id-allBox">'
  + '<summary>Every choice for the first trip, with its *final outcome percentages</summary>'
  + '<div class="rl-allwrap"><table class="rl-id-all"></table></div>'
  + '</details>'
  + '<details class="rl-panel rl-id-treeBox">'
  + '<summary>The whole plan, every branch</summary>'
  + '<p class="rl-small" style="margin-bottom:10px">Each line is one trip. The coloured tag is what the wormhole looks like after the trip above it. The numbers are the mass that can be left before that trip.</p>'
  + '<div class="rl-tree rl-id-tree"></div>'
  + '</details>'
  + '<details class="rl-panel">'
  + '<summary>What the maths assumes</summary>'
  + '<ol class="rl-rules">'
  + '<li>Every rolling battleship is 300M hot (prop mod on) and 200M cold (prop mod off).</li>'
  + "<li>A wormhole's real mass is anywhere from 10% under to 10% over its listed mass.</li>"
  + '<li>It shows Massed (Half) when half or less of its real mass is left, and crit when a tenth or less is left.</li>'
  + '<li>It closes when the mass left reaches zero. A ship can always jump while the wormhole exists, whatever is left.</li>'
  + '<li>A trip is all the named battleships going through in the same direction, one after another. Everyone who went out comes back on the next trip.</li>'
  + '<li>You check the state of the wormhole (Fresh, Massed (Half) or Crit) once after each trip. Each check narrows down its real mass and the unknown mass.</li>'
  + '<li>"Known mass through hole" is the least that has gone through. With "Unknown mass from other players: Possible", other players may have put more through, up to the most the state allows. Every amount of unknown mass that matches the state counts as equally likely, so with "Possible" every chance is an estimate. Nobody else is taken to jump while you roll.</li>'
  + '<li>The first way shown for a trip can never close the wormhole with a pilot on the other side, whenever such a way exists. With "Add a safety margin? 50M to spare" it also keeps at least 50M spare in the worst case, because a ship can be a little heavier than planned. When a second way is better for your aim but could leave a pilot on the other side, it is shown beside the first with its chances, and you choose.</li>'
  + '<li>Every pilot jumps out once and back once. After that the pilot is polarised, so nobody is planned for a third jump.</li>'
  + '<li>Aim "Close it": the plan picked is the one that most often leaves the wormhole closed or crit with everyone home. A crit wormhole is finished with a needler or another small ship.</li>'
  + '<li>Aim "Crit it": the plan picked is the one that most often leaves the wormhole crit with everyone home. A closed wormhole counts as a miss.</li>'
  + '</ol>'
  + '</details>';

// Draws the Rolling Assistant inside `root` and keeps it going until the function it gives back is called.
// opts: names = the two systems' names as one text; known = the mass (in M) the map has seen go through;
// types = the wormhole types that can be picked ({ name, mass (in M), src, dest, isStatic }, in the order to list them);
// code = the type the map knows (then it cannot be changed) or ''; look = the connection's mass status now ('F' / 'R' / 'C');
// colour(word) = the map's colour for a class of system; check(name) = a warning line for a picked type, or '';
// onState(k) = called with 'R' or 'C' when that state is clicked after a trip;
// free = opened without a connection, so the known mass is not filled in
export function mountRoll(root, opts) {
  root.innerHTML = FRAME;
  const $ = id => root.querySelector('.' + P + 'id-' + id);
  const usable = opts.types;
  const look0 = opts.look || 'F';
  // the questions start without an answer; the mass status and the known mass come from the map
  const S = { aim: null, safe: null, unknown: null, unknownPick: null, code: opts.code || '', through: Math.max(0, Math.floor((opts.known || 0) / 10) * 10), look: look0, lookPick: look0, fleet: 0, steps: [], end: null, pick: null };

  const side = list => { const f = document.createDocumentFragment(); list.forEach((c, i) => { if (i) f.append(' / '); const b = el('b', null, CLS[c] || c.toUpperCase()); const col = opts.colour ? opts.colour(c) : ''; if (col) b.style.color = col; f.append(b); }); return f; };
  // the line above the set-up: the two systems, the wormhole type and the known mass
  function drawTop() {
    const top = $('top'); top.replaceChildren(el('span', 'tn', opts.names || ''));
    const w = usable.find(x => x.name === S.code);
    if (w) {
      const code = el('b', null, w.name), col = opts.colour ? opts.colour(w.dest[0] || '') : ''; if (col) code.style.color = col;
      const cls = el('span'); cls.append(side(w.src), ' to ', side(w.dest));
      top.append(code, cls, el('b', null, m(w.mass)));
      if (w.isStatic) top.append(el('span', null, 'static'));
    }
    const k = el('span'); k.append('Known mass: ', el('b', 'id-topKnown', m(S.through))); top.append(k);
  }
  function whRow(w) {
    const row = el('span', 'whrow');
    const side = list => { const f = document.createDocumentFragment(); list.forEach((c, i) => { if (i) f.append(' / '); const b = el('b', null, CLS[c] || c.toUpperCase()); const col = opts.colour ? opts.colour(c) : ''; if (col) b.style.color = col; f.append(b); }); return f; };
    row.append(el('b', 'c', w.name), side(w.src), ' to ', side(w.dest), el('span', 'm', ', ' + m(w.mass) + (w.isStatic ? ' (static)' : '')));
    return row;
  }

  // the set-up as an engine, or the red message that says why it cannot be true
  function first() {
    const w = usable.find(x => x.name === S.code); const lo = Math.round(w.mass * 0.9), hi = Math.round(w.mass * 1.1);
    const f = { listed: w.mass, lo, hi, E: null, err: '' };
    const d = n => Math.floor(n / 10) * 10, u = n => Math.ceil(n / 10) * 10, name = S.look === 'R' ? NOW.R : NOW[S.look];
    if (S.unknown === 'none') {
      const part = split(lo, hi, S.through).find(p => p.look === S.look);
      if (part) f.E = engineExact(S.aim, part.lo, part.hi, S.through);
      else { const r = S.look === 'F' ? [0, d((hi - 1) / 2)] : S.look === 'R' ? [u(lo / 2), d(Math.ceil(hi * 0.9) - 1)] : [u(lo * 0.9), d(hi - 1)]; f.err = 'A brand new ' + m(w.mass) + ' wormhole that is ' + name + ' now has had ' + m(r[0]) + ' to ' + m(r[1]) + ' through it. You entered ' + m(S.through) + '.'; }
    } else {
      const E = engineUnknown(S.aim, lo, hi, S.through, S.look);
      if (E.ok) f.E = E;
      else { const most = S.look === 'F' ? d((hi - 1) / 2) : S.look === 'R' ? d(Math.ceil(hi * 0.9) - 1) : d(hi - 1); f.err = 'A ' + m(w.mass) + ' wormhole that is ' + name + ' now has had at most ' + m(most) + ' through it. You entered ' + m(S.through) + '.'; }
    }
    return f;
  }

  const row = (id, map, cur, set) => { const box = $(id); box.replaceChildren(); for (const k of Object.keys(map)) { const b = el('button', 'btn' + (cur === k ? ' on' : ''), map[k]); b.onclick = () => { set(k); reset(); }; box.append(b); } };
  const setRows = () => { row('aims', AIMS, S.aim, k => { S.aim = k; }); row('unks', UNK, S.unknown, k => { S.unknownPick = k; }); row('safes', SAFE, S.safe, k => { S.safe = k; }); row('looks', NOW, S.look, k => { S.lookPick = k; }); };

  function render() {
    MARGIN = S.safe === 'on' ? 50 : 0;
    S.look = S.lookPick; S.unknown = S.unknownPick;
    const typeMsg = $('typeMsg'); typeMsg.replaceChildren();
    if (!S.code) typeMsg.append(el('div', 'msg warn', "The map does not know this wormhole's type. Pick its code." + (opts.free ? " Don't forget to add any known mass through the hole :)" : '')));
    else { const warn = opts.check ? opts.check(S.code) : ''; if (warn) typeMsg.append(el('div', 'msg bad', warn)); }
    if (S.code) { const top0 = Math.round(usable.find(x => x.name === S.code).mass * 1.1) - 10; $('through').max = top0; if (S.through > top0) S.through = top0; }
    $('through').value = S.through; $('throughNum').textContent = m(S.through);
    drawTop();
    // nothing is worked out until every question of the set-up has an answer
    if (!S.code || !S.aim || !S.unknownPick || !S.safe) {
      setRows(); $('autoNote').textContent = ''; $('setupMsg').replaceChildren();
      $('liveBox').style.display = 'none'; $('allBox').style.display = 'none'; $('treeBox').style.display = 'none';
      return;
    }
    $('liveBox').style.display = ''; $('treeBox').style.display = S.fleet ? '' : 'none';
    const f0 = first();
    $('through').max = f0.hi - 10; if (S.through > f0.hi - 10) S.through = f0.hi - 10;
    // the status he picked when it can be true with this known mass, else the first status that can
    let f = first(), note = '';
    // the status he sees counts for more than "the hole is new": more mass than he knows of means other players used it
    if (!f.E && S.unknown === 'none') { S.unknown = 'possible'; f = first(); if (f.E) note = 'Set to Possible by the map: a hole that is ' + NOW[S.look] + ' with ' + m(S.through) + ' known has unknown mass through it.'; else { S.unknown = 'none'; f = first(); } }
    for (const k of ['F', 'R', 'C']) { if (f.E) break; S.look = k; f = first(); }
    if (S.look !== S.lookPick && f.E) note = 'Set to ' + NOW[S.look] + ' by the map: with ' + m(S.through) + ' known the hole cannot be ' + NOW[S.lookPick] + '.';
    $('autoNote').textContent = note;
    $('through').value = S.through; $('throughNum').textContent = m(S.through); drawTop();
    const plans = []; if (f.E) for (let n = 1; n <= MAXSHIPS; n++) plans.push(f.E.plan(f.E.root(n)));
    // the rows count the first way; where no trip is sure to leave the wormhole open, the one trip that is offered
    const stat = p => p.move || !p.alt ? p : p.alt, goalOf = p => S.aim === 'crit' ? p.c : p.x + p.c, scoreOf = p => (goalOf(p) - 3 * p.r) / p.total;
    const rows = plans.length > 0 && S.look !== 'C';
    let bestAt = -1;
    if (rows) { bestAt = 0; plans.forEach((p, i) => { const a = stat(p), b = stat(plans[bestAt]); if (scoreOf(a) > scoreOf(b) + 1e-9 || (Math.abs(scoreOf(a) - scoreOf(b)) <= 1e-9 && p.move && plans[bestAt].move && better(p, plans[bestAt], S.aim))) bestAt = i; }); if (goalOf(stat(plans[bestAt])) <= 0 && !plans[bestAt].move) bestAt = -1; }
    setRows();
    let alsoAt = -1;
    if (rows && bestAt >= 0) { const top = stat(plans[bestAt]); plans.forEach((p, i) => { if (p.move && p.alt && goalOf(p.alt) / p.alt.total > goalOf(top) / top.total + 1e-9 && (alsoAt < 0 || scoreOf(p.alt) > scoreOf(plans[alsoAt].alt) + 1e-9)) alsoAt = i; }); if (alsoAt === bestAt) alsoAt = -1; }
    const ships = $('ships'); ships.replaceChildren();
    for (let n = 1; n <= MAXSHIPS; n++) {
      const b = el('button', 'btn sq' + (S.fleet === n ? ' on' : '') + (bestAt === n - 1 ? ' best' : alsoAt === n - 1 ? ' also' : ''), n); b.onclick = () => { S.fleet = n; reset(); }; ships.append(b);
    }
    // what the outlines mean, with the numbers of the riskier number against the safest
    const key = $('key'); key.replaceChildren();
    if (rows) {
      const ln = (cls, name, rest) => { const d = el('div'); d.append(el('span', cls, name), ...rest); key.append(d); };
      if (bestAt >= 0) ln('g', 'Green outline', [' = safest (no chance of a pilot rolled out)']);
      if (alsoAt >= 0) {
        const base = stat(plans[bestAt]), a = plans[alsoAt].alt, was = chanceRows(base, true), now = chanceRows(a, true);
        const up = [a.x / a.total - base.x / base.total, a.c / a.total - base.c / base.total, a.r / a.total - base.r / base.total], good = [S.aim === 'crit' ? -1 : 1, 1, -1];
        const tone = i => { const v = up[i] * good[i]; return 'n' + (v > 1e-9 ? ' up' : v < -1e-9 ? ' down' : ''); };
        const bits = [' = riskier (chance a pilot is rolled out ', el('span', tone(2), now[2][1]), ', closed ', el('span', tone(0), was[0][1] + ' → ' + now[0][1]), ', crit ', el('span', tone(1), was[1][1] + ' → ' + now[1][1]), ')'];
        ln('y', 'Yellow outline', bits);
      }
      ln('b', 'Blue', [' = the number of battleships you picked.']);
    }
    // every number of battleships, each way for its first trip, with the outcome chances
    const all = $('all'); all.replaceChildren(); $('allBox').style.display = rows ? '' : 'none';
    const hh = $('holehead'); hh.replaceChildren(el('span', null, S.code), el('span', null, m(f.listed)), el('span', null, 'Aim: ' + AIMS[S.aim]));
    if (rows) {
      const hr = el('tr'); for (const [t, c] of [['Battleships', ''], ['First trip', ''], ['Chance: closed', 'p'], ['Chance: crit', 'p'], ['Chance: a pilot is rolled out', 'p'], ['Chance: not closed, not crit', 'p']]) hr.append(el('th', c, t)); all.append(hr);
      plans.forEach((p, i) => {
        const n = i + 1, list = [p.move, p.alt].filter(Boolean);
        const mk = (w, label, vals, risk) => { const tr = el('tr', 'pick' + (S.fleet === n ? ' on' : '') + (bestAt === i ? ' best' : '')); const bs = el('td', 'bs'); bs.append(el('b', null, n)); tr.append(bs, el('td', null, label)); vals.forEach((v, j) => tr.append(el('td', 'p' + (j === 2 && risk ? ' risk' : ''), v))); tr.onclick = () => { S.fleet = n; reset(); }; all.append(tr); };
        if (!list.length) mk(null, 'No trip helps', pcts([p.x, p.c, p.r, p.s], p.total), false);
        list.forEach(w => mk(w, who(w) + ' ' + (w.dir === 'out' ? 'OUT' : 'BACK') + ': ' + mix(w), pcts([w.x, w.c, w.r, w.s], w.total), w.r > 0));
      });
    }
    const msg = $('setupMsg'); msg.replaceChildren();
    if (!f.E) msg.append(el('div', 'msg bad', f.err));
    else if (S.look === 'C') msg.append(S.aim === 'crit' ? el('div', 'msg good', 'The wormhole is crit already.') : el('div', 'msg bad', 'The wormhole is crit. Finish it with a smaller ship.'));
    renderLive(f); renderTree(f);
  }
  function reset() { S.steps = []; S.end = null; S.pick = null; render(); }
  // the words for a place where the plan stops with everyone home
  function stopText(E, st, left) {
    if (st.far > 0) return ['bad', 'STOP. ' + left + ' left. The wormhole will close before everyone is back.'];
    if (E.allCrit(st)) return ['good', 'The wormhole is crit. Everyone is home. ' + left + ' left.' + (S.aim === 'crit' ? '' : ' Finish it with a needler or another small ship.')];
    if (st.fresh === 0) return ['bad', 'Everyone is home and has jumped out and back. ' + left + ' left.'];
    if (E.left(st)[0] <= COLD) return ['bad', 'STOP. Everyone is home. ' + left + ' left: even one cold jump out could close the wormhole. Finish with a lighter ship.'];
    return ['bad', 'STOP. Everyone is home. ' + left + ' left. No further trip makes your aim more likely.'];
  }

  function renderLive(f) {
    const box = $('live'); box.replaceChildren();
    if (!f.E || S.look === 'C') { box.append(el('p', 'small', 'Nothing to roll with this set-up.')); return; }
    if (!S.fleet) return;
    const E = f.E, last = S.steps[S.steps.length - 1];
    // every trip already answered stays on the page, the trip to do now comes under them
    S.steps.forEach((rec, i) => { drawStep(box, E, rec.st, i, rec); if (rec.next) box.append(arrow(200)); });
    if (last && last.end) {
      const t = { closed: [S.aim === 'crit' ? 'warn' : 'good', 'The wormhole is closed. Everyone is home.'], rolled: ['bad', 'The wormhole is closed. A pilot is rolled out.'], rolledOut: ['bad', 'The wormhole is closed. The pilots who jumped are rolled out.'], odd: ['bad', 'STOP. That status does not match the set-up. The mass left is unknown now.'] }[last.end];
      box.append(el('div', 'msg ' + t[0], t[1]));
    } else drawStep(box, E, last ? last.next : E.root(S.fleet), S.steps.length, null);
    const r = el('div', 'row'); r.style.marginTop = '12px';
    const u = el('button', 'plain', 'Undo last click'); u.disabled = !S.steps.length && S.pick == null;
    u.onclick = () => { if (S.pick != null && !(last && last.end)) S.pick = null; else { const rec = S.steps.pop(); S.pick = rec ? rec.pick : null; } render(); };
    const a = el('button', 'plain', 'Start again'); a.onclick = reset; r.append(u, a); box.append(r);
  }
  // one trip: the way or the two ways, and once a way is picked the question about the wormhole's mass.
  // rec is set for a trip that is already answered: it is shown as it was, and a click on it goes back to it
  function drawStep(box, E, cur, no, rec) {
    // everyone has jumped and the hole is still open: carry on with the same number of battleships, the mass sent is known now
    if (cur.far === 0 && cur.fresh === 0 && !E.allCrit(cur)) cur = Object.assign({}, cur, { fresh: S.fleet, again: m(S.through + (cur.sent || 0)) });
    if (cur.again) box.append(el('div', 'roundline', (S.fleet === 1 ? 'The battleship has' : 'All ' + S.fleet + ' battleships have') + ' jumped out and back. Known mass through hole is now ' + cur.again + '.'));
    const plan = E.plan(cur), left = span(E.left(cur)), pick = rec ? rec.pick : S.pick;
    if (!plan.move && !plan.alt) { const t = stopText(E, cur, left); box.append(el('div', 'msg ' + t[0], t[1])); return; }
    const ways = plan.alt ? (plan.move ? [plan.move, plan.alt] : [plan.alt]) : null;
    let mv = plan.move;
    if (ways) {
      const dir = ways[0].dir === 'out' ? 'OUT' : 'BACK';
      if (ways.length === 2) {
        const fk = el('div', 'fork'); fk.append(el('div', 'forkt', 'Step ' + (no + 1) + ': There are two ways ' + (dir === 'OUT' ? '' : 'back ') + 'with different outcomes, pick one.'));
        const art = document.createElement('div');
        art.innerHTML = '<svg viewBox="0 0 400 56" preserveAspectRatio="none" aria-hidden="true"><path d="M200,0 L200,20 M200,20 L106,46 M200,20 L294,46" /><polygon points="96,50 108,38 111,52" /><polygon points="304,50 292,38 289,52" /></svg>';
        fk.append(art.firstChild); box.append(fk);
      }
      else { box.append(el('div', 'forkt', 'Step ' + (no + 1) + ':'), el('div', 'msg warn', 'No trip out is sure to leave the wormhole open. This trip is the best for your aim.')); }
      const wr = el('div', 'ways');
      ways.forEach((w, i) => {
        const safe = !(w.r > 0 || w.unsure);
        const b = el('button', 'way ' + (safe ? 'safe' : 'risky') + (pick === i ? ' on' : pick != null ? ' off' : '') + (rec ? ' past' : '')); b.type = 'button';
        b.append(el('div', 'opt', (w.ships === 1 ? '1 Battleship option' : w.ships + ' Battleships option') + (safe ? ', safest:' : ', riskier:')));
        const t = el('div', 't'); t.append('Jump ', el('b', null, dir), ': ', mixEl(w)); b.append(t);
        if (order(w)) b.append(el('div', 'ord', order(w)));
        if (MARGIN > 0 && w.thin > 0 && w.risk === 0) b.append(el('div', 'ord', 'Less than ' + MARGIN + 'M to spare in the worst case.'));
        else if (MARGIN > 0 && w.unsure && w.r === 0) b.append(el('div', 'ord', 'The trip back may have less than ' + MARGIN + 'M to spare.'));
        b.append(picture(w, S.code, Math.max(...ways.map(v => v.ships))), el('div', 'fin', '*Final outcome percentages'));
        const ch = el('div', 'ch');
        // against the other option: green = the better outcome, red = the worse one
        const other = ways.length === 2 ? ways[1 - i] : null, keys = ['x', 'c', 'r', 's'], dirs = [S.aim === 'crit' ? -1 : 1, 1, -1, -1];
        chanceRows(w).forEach(([name, val, risk], j) => {
          const d = other ? (w[keys[j]] / w.total - other[keys[j]] / other.total) * dirs[j] : 0;
          ch.append(el('span', null, name), el('b', other ? (d > 1e-9 ? 'up' : d < -1e-9 ? 'down' : null) : risk ? 'risk' : null, val));
        });
        b.append(ch);
        // a click on an answered trip goes back to it: everything under it is worked out again
        b.onclick = () => { if (rec) S.steps.length = no; S.pick = i; render(); };
        wr.append(b);
      });
      box.append(wr);
      if (pick == null) return;
      mv = ways[pick];
      if (mv.dir === 'out' && cur.fresh < S.fleet) box.append(el('div', 'msg warn', 'Only pilots who have not jumped yet.'));
      box.append(arrow(ways.length === 2 ? (pick === 0 ? 100 : 300) : 200));
    } else {
      const st = el('div', 'step'); st.append(el('div', 'stepno', 'STEP ' + (no + 1)), who(mv) + ' ', el('b', null, mv.dir === 'out' ? 'OUT' : 'BACK'), ': ', mixEl(mv)); box.append(st);
      if (mv.dir === 'out' && cur.fresh < S.fleet) box.append(el('div', 'msg warn', 'Only pilots who have not jumped yet.'));
      if (order(mv)) box.append(el('div', 'msg warn', order(mv)));
      if (mv.risk > 0) box.append(el('div', 'msg bad', 'Every way back could leave a pilot on the other side. This way has the lowest chance of that: ' + pct(mv.risk, mv.total) + '.'));
      else if (mv.thin > 0) box.append(el('div', 'msg warn', 'Every way back has less than ' + MARGIN + 'M to spare in the worst case. This way has the most.'));
      const one = el('div', 'onech'); one.append(el('div', 'fin', '*Final outcome percentages'));
      const ch = el('div', 'ch'); for (const [name, val, risk] of chanceRows(mv)) ch.append(el('span', null, name), el('b', risk ? 'risk' : null, val)); one.append(ch);
      const pair = el('div', 'onerow'); pair.append(picture(mv, S.code), one); box.append(pair, arrow(200));
    }
    box.append(el('div', 'ask', 'WH mass now?'));
    const r = el('div', 'states');
    const nx = E.next(cur, mv), odds = mv.dir === 'back' && (mv.risk > 0 || mv.thin > 0) ? ['F', 'R', 'C', 'X', 'O'] : ['F', 'R', 'C', 'X'];
    const share = pcts(odds.map(k => nx.w[k]), nx.w.total);
    const click = k => {
      const end = k === 'O' ? 'rolled' : k === 'X' ? (!nx.X ? 'odd' : mv.dir === 'back' ? 'closed' : 'rolledOut') : !nx[k] ? 'odd' : null;
      const way = rec ? rec.pick : S.pick; if (rec) S.steps.length = no;
      S.steps.push({ st: cur, pick: way, k, next: end ? null : nx[k], end }); S.pick = null;
      // Massed (Half) and Crit are also set on the connection, for everyone on the map
      if ((k === 'R' || k === 'C') && opts.onState) opts.onState(k);
      render();
    };
    for (const k of odds) {
      const b = el('button', 'look ' + k + (rec ? (rec.k === k ? ' chosen' : ' faded') : ''), k === 'O' ? 'Closed, a pilot is rolled out' : AFTER[k]);
      b.onclick = () => click(k);
      const c = el('div', 'state'); c.append(b, el('div', 'odds', 'Chance: ' + share[odds.indexOf(k)])); r.append(c);
    }
    box.append(r);
    if (!rec) {
      const lr = E.left(cur), lo2 = lr[0] - mv.mass, hi2 = lr[1] - mv.mass;
      const aft = hi2 <= 0 ? 'closed' : lo2 <= 0 ? 'closed, or up to ' + m(hi2) : span([lo2, hi2]);
      const ms = el('div', 'masses'); ms.append(el('span', null, 'Mass left before this trip'), el('b', null, left), el('span', null, 'Mass left after this trip'), el('b', null, aft));
      box.append(ms);
    }
  }

  function renderTree(f) {
    const box = $('tree'); box.replaceChildren();
    if (!f.E || S.look === 'C') { box.append(el('p', 'small', 'Nothing to roll with this set-up.')); return; }
    if (!S.fleet) return;
    const E = f.E;
    const way = w => who(w) + ' ' + (w.dir === 'out' ? 'OUT' : 'BACK') + ': ' + mix(w) + '. ' + chanceRows(w).map(r => r[0] + ' ' + r[1]).join(', ') + '.';
    const node = (st, tag) => {
      const li = el('li'); if (tag) li.append(el('span', 'tag ' + tag, AFTER[tag]));
      const plan = E.plan(st), mv = plan.move, left = span(E.left(st));
      if (!mv) {
        const t = stopText(E, st, left); li.append(el('span', t[0] === 'good' ? 'closed' : 'stop', t[1]));
        if (plan.alt) li.append(el('div', 'other', 'With a risk: ' + way(plan.alt)));
        return li;
      }
      const s = el('span', 'mv'); s.append(who(mv) + ' ', el('b', null, mv.dir === 'out' ? 'OUT' : 'BACK'), ': ' + mix(mv) + (order(mv) ? ' (cold first, a hot last)' : '') + '  '); li.append(s, el('span', 'left', left + ' left'));
      if (plan.alt) li.append(el('div', 'other', 'Second way: ' + way(plan.alt)));
      const ul = el('ul'), nx = E.next(st, mv);
      if (mv.dir === 'back' && mv.risk > 0) { const c = el('li'); c.append(el('span', 'tag X', 'Closed'), el('span', 'stop', 'A pilot is rolled out. Chance: ' + pct(mv.risk, mv.total) + '.')); ul.append(c); }
      if (nx.X) { const c = el('li'); c.append(el('span', 'tag X', 'Closed'), mv.dir === 'back' ? el('span', S.aim === 'crit' ? 'miss' : 'closed', 'Everyone is home.') : el('span', 'stop', 'The pilots who jumped are rolled out.')); ul.append(c); }
      for (const k of ['C', 'R', 'F']) if (nx[k]) ul.append(node(nx[k], k));
      li.append(ul); return li;
    };
    const ul = el('ul'); ul.append(node(E.root(S.fleet), null)); box.append(ul);
  }

  const codeBtn = $('codeBtn'), codeList = $('codeList'), fixed = !!opts.code;
  function closeCodes() { codeList.hidden = true; codeBtn.setAttribute('aria-expanded', 'false'); }
  function drawCodes() {
    const cur = usable.find(x => x.name === S.code);
    codeBtn.replaceChildren(cur ? whRow(cur) : 'Pick its code…');
    codeList.replaceChildren();
    if (fixed) { $('typeLab').style.display = 'none'; $('code').style.display = 'none'; return; }
    for (const w of usable) {
      const o = el('button', 'ddopt' + (w.name === S.code ? ' on' : '')); o.type = 'button'; o.setAttribute('role', 'option'); o.append(whRow(w));
      o.onclick = () => { S.code = w.name; S.lookPick = look0; closeCodes(); drawCodes(); reset(); codeBtn.focus(); };
      codeList.append(o);
    }
  }
  codeBtn.onclick = () => { if (fixed) return; const open = codeList.hidden; codeList.hidden = !open; codeBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) { const on = codeList.querySelector('.' + P + 'on'); if (on) on.scrollIntoView({ block: 'nearest' }); } };
  const onDocClick = e => { if (!$('code').contains(e.target)) closeCodes(); };
  const onDocKey = e => { if (e.key === 'Escape') closeCodes(); };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);
  drawCodes();
  let slideT = 0;
  $('through').oninput = e => { S.through = Number(e.target.value); $('throughNum').textContent = m(S.through); const tk = $('topKnown'); if (tk) tk.textContent = m(S.through); clearTimeout(slideT); slideT = setTimeout(reset, 120); };
  render();
  return () => { clearTimeout(slideT); document.removeEventListener('click', onDocClick); document.removeEventListener('keydown', onDocKey); root.replaceChildren(); };
}
