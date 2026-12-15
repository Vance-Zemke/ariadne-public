// Alliance Map — themed hover tips (14 Oct 2026).
// While an Alliance theme is on, this replaces the browser's own plain grey hover tips with one that
// matches the page: light tip on Alliance Light, dark tip on Alliance Dark. Works for the whole page.
// An element gets a tip from (first found, walking up from the mouse):
//   data-al-tip-rows = JSON AllianceTipRows → name / value rows, value green (good) or red (bad)
//   data-al-tip      = plain text (new lines allowed); <r>red</r> <b>blue</b> <g>grey</g>; {since:<ISO>} = time ago;
//                      {until:<ISO>} = time left (a flag's countdown; the tip then redraws every second)
//   data-al-since    = a time; "{since}" in the text becomes how long ago that was, worked out on hover
//   title            = normal HTML hover text (taken over so the browser's own tip doesn't show too)
// Wanderer's own richer tips (PrimeReact / WdTooltip) are recoloured in styles/alliance-theme.scss.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import classes from './AllianceTips.module.scss';
import { fmtSince } from '../AllianceEnds/AllianceConnectionEnds';
import { fmtAge } from '@/hooks/Mapper/components/map/allianceNoteAge';
import { flagLeft } from '@/hooks/Mapper/components/map/components/AllianceFlags/allianceFlags';

// tone = the value in an ISK colour ('im' millions green, 'ib' billions cyan) in place of good / bad;
// mid = middle cells between name and value, split by a tab (colour marks allowed): label, number, label, number ...
// each cell is a column of its own, so the labels' colons and the numbers line up down the rows
// key = what each colour means (a small square + words), shown under the head; swatch = a colour square before a name
export type AllianceTipRows = {
  head?: string;
  key?: { colour: string; text: string }[];
  compact?: boolean; // a tight list of names: rows close together, every cell starts at the left
  rows: { name: string; value: string; good: boolean; tone?: 'im' | 'ib' | 'g'; mid?: string; swatch?: string }[];
};

type TipContent = { text?: string; rows?: AllianceTipRows };
// how many middle cells the fullest row has
const midCells = (rows: AllianceTipRows) => Math.max(0, ...rows.rows.map(r => (r.mid ? r.mid.split('\t').length : 0)));
type Tip = TipContent & { x: number; y: number; dark: boolean };

const STASH = 'data-al-title';
const DELAY = 350; // ms before the tip shows

// the element that carries a tip, starting at the hovered element and walking up
const tipOwner = (start: EventTarget | null): Element | null => {
  let el = start instanceof Element ? start : null;
  while (el && el !== document.body) {
    if (
      el.hasAttribute('data-al-tip-rows') ||
      el.getAttribute('data-al-tip') ||
      el.getAttribute('title') ||
      el.getAttribute(STASH)
    )
      return el;
    el = el.parentElement;
  }
  return null;
};

// read the tip; a normal `title` is moved aside so the browser doesn't show its own tip as well
const readTip = (el: Element): TipContent | null => {
  const rows = el.getAttribute('data-al-tip-rows');
  if (rows) {
    try {
      return { rows: JSON.parse(rows) as AllianceTipRows };
    } catch {
      /* fall through */
    }
  }
  const t = el.getAttribute('data-al-tip');
  if (t)
    return {
      text: t
        .replace(/\{since:([^}]+)\}/g, (_m, iso: string) => fmtSince(iso))
        .replace(/\{age:([^}]+)\}/g, (_m, iso: string) => fmtAge(iso))
        .replace(/\{until:([^}]+)\}/g, (_m, iso: string) => flagLeft(iso))
        .replace('{since}', fmtSince(el.getAttribute('data-al-since') ?? undefined)),
    };
  const title = el.getAttribute('title');
  if (title) {
    el.setAttribute(STASH, title);
    el.removeAttribute('title');
    return { text: title };
  }
  const stashed = el.getAttribute(STASH);
  return stashed ? { text: stashed } : null;
};

// put a moved-aside `title` back, so the page is exactly as React left it
const restore = (el: Element | null) => {
  if (!el) return;
  const s = el.getAttribute(STASH);
  if (s != null) {
    if (!el.hasAttribute('title')) el.setAttribute('title', s);
    el.removeAttribute(STASH);
  }
};

// 28 Nov 2026: a `title` further up (e.g. on the row a button sits in) is moved aside too while our tip is in
// charge, or the browser shows that one as its own white tip a moment later
const STASH_UP = 'data-al-title-up';
const hideTitlesAbove = (el: Element): Element[] => {
  const moved: Element[] = [];
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const t = p.getAttribute('title');
    if (t) {
      p.setAttribute(STASH_UP, t);
      p.removeAttribute('title');
      moved.push(p);
    }
  }
  return moved;
};
const restoreTitlesAbove = (moved: Element[]) => {
  for (const p of moved) {
    const s = p.getAttribute(STASH_UP);
    if (s != null) {
      if (!p.hasAttribute('title')) p.setAttribute('title', s);
      p.removeAttribute(STASH_UP);
    }
  }
};

// colour marks in data-al-tip text: <r>red</r>, <b>blue (alliance mates)</b>, <g>light grey</g>,
// security colours <hs>high-sec</hs> <ls>low-sec</ls> <ns>null-sec</ns> (region map route kills, 18 Oct 2026)
const MARK = /<(r|b|g|o|hs|ls|ns|ib|im|y|ch|pk|w)>([\s\S]*?)<\/\1>/g; // o = orange (route strip note, 19 Oct 2026)
const MARK_CLASS: Record<string, string> = {
  r: classes.Red,
  b: classes.Mate,
  g: classes.Hint,
  o: classes.Orange,
  hs: classes.SecHs,
  ls: classes.SecLs,
  ns: classes.SecNs,
  ib: classes.IskB, // bug 99: billions cyan
  im: classes.IskM, // bug 99: millions green
  ch: classes.CharBrown, // bug 99: character names in the assets hover (orange-brown)
  y: classes.Yellow, // bug 99: place names in the assets hover
  w: classes.Bright, // the brightest text (the Target Likelihood Score's three words, 14 Dec 2026)
  pk: classes.Pink, // a wormhole with 1 hour or less left: the 1H pink
};
const colourText = (text: string) => {
  const out: (string | JSX.Element)[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push(
      <span key={m.index} className={MARK_CLASS[m[1]]}>
        {m[2]}
      </span>,
    );
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

const isDark = () => !!document.querySelector('.alliance-dark-theme');

export const AllianceTips = () => {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    let cur: Element | null = null;
    let shown = false;
    let blocked = false; // after a click: no tip until the mouse moves to another element
    let timer: number | undefined;
    let mx = 0;
    let my = 0;

    const hide = () => {
      window.clearTimeout(timer);
      shown = false;
      setTip(null);
    };
    const show = () => {
      if (!cur || blocked || !cur.isConnected) return;
      const c = readTip(cur);
      if (!c) return hide();
      shown = true;
      setTip({ ...c, x: mx, y: my, dark: isDark() });
    };

    let above: Element[] = []; // the titles further up that are moved aside for `cur`
    const onOver = (e: MouseEvent) => {
      restoreTitlesAbove(above); // first, so a row with a title of its own can be found as the next owner
      above = [];
      const owner = tipOwner(e.target);
      if (owner === cur) {
        if (cur) above = hideTitlesAbove(cur);
        return;
      }
      restore(cur);
      hide();
      blocked = false;
      cur = owner;
      if (cur) {
        readTip(cur); // takes the `title` aside straight away, before the browser's own tip can appear
        above = hideTitlesAbove(cur);
        timer = window.setTimeout(show, DELAY);
      }
    };
    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (shown) show(); // follow the mouse, and pick up text that changed meanwhile
    };
    const onDown = () => {
      blocked = true;
      hide();
    };
    const onLeaveWindow = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        restore(cur);
        restoreTitlesAbove(above);
        above = [];
        cur = null;
        hide();
      }
    };

    // a tip with a countdown counts down while the mouse rests on it
    const tick = window.setInterval(() => {
      if (shown && cur?.getAttribute('data-al-tip')?.includes('{until:')) show();
    }, 1000);

    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('wheel', onDown, true);
    document.addEventListener('mouseout', onLeaveWindow, true);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('mouseover', onOver, true);
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('wheel', onDown, true);
      document.removeEventListener('mouseout', onLeaveWindow, true);
      window.clearTimeout(timer);
      restore(cur);
      restoreTitlesAbove(above);
    };
  }, []);

  if (!tip) return null;

  // keep it on screen: flip to the left / above the mouse near the right / bottom edge
  const flipX = tip.x > window.innerWidth * 0.62;
  const flipY = tip.y > window.innerHeight * 0.7;
  const style = {
    left: flipX ? tip.x - 12 : tip.x + 14,
    top: flipY ? tip.y - 10 : tip.y + 18,
    transform: `translate(${flipX ? '-100%' : '0'}, ${flipY ? '-100%' : '0'})`,
  };

  return createPortal(
    <div
      className={clsx(
        classes.Tip,
        tip.dark && classes.Dark,
        // bug 99: the assets hover (yellow place names) is wider, so a station name + value fits on one line
        tip.text?.includes('<y>') && classes.Wide,
        tip.rows?.rows.some(r => r.mid) && classes.WideRows,
      )}
      style={style}
    >
      {tip.rows ? (
        <>
          {tip.rows.head && <div className={classes.Head}>{tip.rows.head}</div>}
          {tip.rows.key && (
            <div className={classes.Key}>
              {tip.rows.key.map(k => (
                <span key={k.text}>
                  <span className={classes.Swatch} style={{ background: k.colour }} />
                  {k.text}
                </span>
              ))}
            </div>
          )}
          <div
            className={clsx(classes.Rows, midCells(tip.rows) > 0 && classes.Rows3, tip.rows.compact && classes.Compact)}
            style={
              midCells(tip.rows) > 0
                ? { gridTemplateColumns: `auto repeat(${midCells(tip.rows)}, auto) auto` }
                : undefined
            }
          >
            {tip.rows.rows.map((r, ri) => (
              <div key={ri} className={classes.Row}>
                <span>
                  {r.swatch && <span className={classes.Swatch} style={{ background: r.swatch }} />}
                  {r.name}
                </span>
                {Array.from({ length: midCells(tip.rows!) }, (_, i) => (
                  <span key={i} className={clsx(classes.Mid, i % 2 === 0 ? classes.MidLabel : classes.MidValue)}>
                    {colourText((r.mid ?? '').split('\t')[i] ?? '')}
                  </span>
                ))}
                <span className={clsx(classes.Val, r.tone ? MARK_CLASS[r.tone] : r.good ? classes.Good : classes.Bad)}>
                  {r.value}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        colourText(tip.text ?? '')
      )}
    </div>,
    document.body,
  );
};
