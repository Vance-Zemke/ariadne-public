// Alliance Map theme — Appearance settings (Map settings → Appearance).
// Modelled on the earlier EVE Dash Map Settings window (DASH_SETTINGS in its index.html).
// Saved per browser with the rest of the interface settings (interfaceSettings.allianceAppearance),
// so each person sets their own and nobody else's map changes.
//
// To add a setting: add a line to ALLIANCE_APPEARANCE_FIELDS, then use it in
// allianceAppearanceVars() (for CSS) or makeAllianceEdge() in SolarSystemEdge/allianceEdgeGeometry.ts (for lines).
import { installMenuFit } from './allianceMenuFit';
import { CSSProperties, useLayoutEffect, useMemo, useSyncExternalStore } from 'react';

export type AllianceAppearance = {
  uxLevel: number;
  boxSize: number;
  boxW: number;
  boxH: number;
  boxText: number;
  boxLine: number;
  secBorderColor: number;
  simpleSec: number;
  nebula: number;
  statusFill: number;
  selCol: number;
  selBorder: number;
  selGlow: number;
  hereBorder: number;
  homeSize: number;
  homeRound: number;
  homeLine: number;
  homeCol: number;
  whLine: number;
  gateLine: number;
  footW: number;
  connLabelSize: number;
  massLabelSize: number;
  shipLabelSize: number;
  lockLabelSize: number;
  showLifetimeLabel: number;
  showLifeTimer: number;
  showMassLabel: number;
  hideMassCol: number;
  flashImm: number;
  flash1h: number;
  flashBubble: number;
  hoverInfoSize: number;
  uiSize: number;
  msgSound: number;
  msgSoundVol: number;
  regionFitMax: number;
  msgVoice: number;
  showWhArrows: number;
  whArrowSize: number;
  whArrowThick: number;
  whArrowPlace: number;
  whArrowClear: number;
  whArrowDouble: number;
  whCol: number;
  whDim: number;
  whDimAll: number;
  whOutline: number;
  whOutlineThick: number;
  immQBars: number;
  commsEverywhere: number;
  glideOn: number;
  sweepStep: number;
  sweepRound: number;
  sweepMid: number;
  sigText: number;
  bubbleSize: number;
  bubbleLine: number;
  bubbleSeeThru: number;
  structBubbleSize: number;
  eyeCol: number;
  eyeSize: number;
  eyeNameSize: number;
  eyeNameBright: number;
  eyeSeeThru: number;
  eyeIconOnly: number;
  followAlways: number;
  followThick: number;
  followCol: number;
  followSeeThru: number;
  followGap: number;
  followLegs: number;
  undoMoves: number;
  tsRats: number;
  tsKills: number;
  tsJumpsZero: number;
  tsBend: number;
};
export type AllianceAppearanceKey = keyof AllianceAppearance;

export type AllianceAppearanceField = {
  key: AllianceAppearanceKey;
  group: string;
  label: string;
  help: string;
  min: number;
  max: number;
  step: number;
  def: number;
  unit: string;
  options?: string[]; // shown as a drop-down at the very top of the Appearance tab; the value = position in the list
  after?: string; // small grey words after that drop-down
  warn?: string; // a short warning shown with the row
  swatches?: Swatch[]; // shown as colour squares (this list) instead of a slider; the value = position in the list
  checkbox?: boolean; // shown as a tick box instead of a slider (0 = off, 1 = on)
  trial?: boolean; // a trial setting for the shape / route of connection lines: its name is shown in another colour
  needs?: AllianceAppearanceKey; // shown pale and switched off while that tick box is not ticked
  joinTo?: AllianceAppearanceKey; // a tick box shown on the same line as that setting, after its control (27 Nov 2026)
  short?: string; // the shorter words shown beside the tick box when it shares a line
  choices?: string[]; // on a shared line: a small drop-down instead of a tick box; the value = position in the list
  fixed?: boolean; // the same for everyone on the shared map: NOT shown in the Appearance tab, saved values ignored, always `def`
};

export type Swatch = { n: string; c: string };

// the colours you can pick for the watching eye — real eye colours first (same list as the EVE Dash Map)
export const EYE_COLOURS = [
  { n: 'Brown', c: '#7a4a24' },
  { n: 'Dark brown', c: '#4a2c17' },
  { n: 'Hazel', c: '#8e7330' },
  { n: 'Amber', c: '#c08a1e' },
  { n: 'Green', c: '#4f8a3c' },
  { n: 'Blue', c: '#3d7fd0' },
  { n: 'Light blue', c: '#6fb1e0' },
  { n: 'Dark blue', c: '#2a4f9a' },
  { n: 'Grey', c: '#7d8a96' },
  { n: 'Teal', c: '#2f9a95' },
  { n: 'Violet', c: '#7b55c2' },
  { n: 'Red', c: '#c94a4a' },
  { n: 'Pink', c: '#d86fa6' },
  { n: 'Orange', c: '#d9772b' },
  { n: 'Yellow', c: '#d4b52a' },
];
export const eyeColour = (i: number) => EYE_COLOURS[Math.round(i)] ?? EYE_COLOURS[5];

// 20 Nov 2026: the colours for the Follow character crosshair on the wormhole map; the first (Purple) is the
// region map's own purple, lighter on the dark theme
export const FOLLOW_COLOURS = [
  { n: 'Purple', c: '#8b5cf6' },
  { n: 'Light purple', c: '#c4b5fd' },
  { n: 'Pink', c: '#ec4899' },
  { n: 'Magenta', c: '#d946ef' },
  { n: 'Blue', c: '#3b82f6' },
  { n: 'Light blue', c: '#38bdf8' },
  { n: 'Cyan', c: '#22d3ee' },
  { n: 'Green', c: '#22c55e' },
  { n: 'Yellow', c: '#facc15' },
  { n: 'White', c: '#f1f5f9' },
  { n: 'Grey', c: '#94a3b8' },
];

// 30 Nov 2026: the colours for a wormhole connection with a long lifetime left. The first is the theme's own grey
// (nothing is overridden); h = the colour while the mouse is on the line
export const WH_LINE_COLOURS: (Swatch & { h: string })[] = [
  { n: 'Grey', c: '#9aa0a6', h: '#d0d4d8' },
  { n: 'Blue grey', c: '#8da3b6', h: '#c3ced8' },
  { n: 'Wanderer blue', c: '#80a5c5', h: '#b5c8d9' },
];

// the colours you can pick for the home system. h = hue, s = 1 colour / 0 grey.
// Green (first) = the theme's own home colours, so nothing is overridden.
// Others are made with the same lightness/saturation as the green, for light and dark theme.
export const HOME_COLOURS: (Swatch & { h: number; s: number })[] = [
  { n: 'Green', c: '#1f9d4a', h: 140, s: 1 },
  { n: 'Teal', c: '#1c9a92', h: 175, s: 1 },
  { n: 'Blue', c: '#2b6fc4', h: 212, s: 1 },
  { n: 'Purple', c: '#7346c2', h: 265, s: 1 },
  { n: 'Pink', c: '#c23f8c', h: 325, s: 1 },
  { n: 'Red', c: '#c23838', h: 0, s: 1 },
  { n: 'Orange', c: '#c7681c', h: 26, s: 1 },
  { n: 'Gold', c: '#b08f14', h: 47, s: 1 },
  { n: 'Grey', c: '#7d8a96', h: 210, s: 0 },
];
function homeColourVars(i: number): Record<string, string> {
  const k = Math.round(i);
  const col = HOME_COLOURS[k];
  if (!col || k === 0) return {};
  const hsl = (sat: number, light: number) => `hsl(${col.h}, ${sat * col.s}%, ${light}%)`;
  return {
    '--al-home-color-l': hsl(73, 28),
    '--al-home-fill-l': hsl(52, 93),
    '--al-home-fill-here-l': hsl(51, 87),
    '--al-home-color-d': hsl(72, 56),
    '--al-home-fill-d': hsl(20, 22),
    '--al-home-fill-here-d': hsl(26, 28),
  };
}

// the colours you can pick for the selected system's outline + glow (20 Oct 2026).
// Purple first = Wanderer's own selected glow colour. Blue left out (looks like high-sec),
// orange left out (looks like a rally point / "you are here").
export const SELECTED_COLOURS: Swatch[] = [
  { n: 'Purple', c: '#9a1af1' },
  { n: 'Light purple', c: '#b77cff' },
  { n: 'Pink', c: '#ff4fb0' },
  { n: 'Red', c: '#ef4444' },
  { n: 'Yellow', c: '#facc15' },
  { n: 'Green', c: '#34d399' },
  { n: 'Cyan', c: '#22d3ee' },
  { n: 'White', c: '#f2f2f2' },
];
// glow strength: 50% = the old glow (0 0 10px, 76% see-through colour), 100% = 0 0 20px 4px full colour (default), 140% = a bit more
function selectedVars(colIdx: number, glow: number): Record<string, string> {
  const hex = (SELECTED_COLOURS[Math.round(colIdx)] ?? SELECTED_COLOURS[0]).c;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const s = glow / 100;
  const blur = 20 * s;
  const spread = Math.max(0, 8 * (s - 0.5));
  const alpha = s >= 1 ? 1 : 0.76 + 0.48 * (s - 0.5);
  return {
    '--al-sel-col': hex,
    '--al-sel-glow': `0 0 ${blur}px ${spread}px rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`,
  };
}

// home corner radius in px (before the overall size): 0% = normal box corners (7px), 100% = fully round ends
export function homeRadiusPx(a: AllianceAppearance): number {
  const half = (a.boxH * a.homeSize) / 100 / 2;
  return 7 + (Math.max(7, half) - 7) * (a.homeRound / 100);
}

export const ALLIANCE_APPEARANCE_FIELDS: AllianceAppearanceField[] = [
  // ── User experience level (bug 211) ── 0 = GRUNT (less on the map), 1 = FC (everything)
  {
    key: 'uxLevel',
    group: '',
    label: 'User Information level:',
    help: 'How much the map shows. GRUNT shows less, FC shows everything.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    options: ['GRUNT', 'FC'],
    after: "Grunts see a less 'busy' system info. FC's see more information on a system",
  },
  // ── System boxes ──
  // Box size is FIXED for everyone since 15 Oct 2026 (chosen), so new systems are placed with the same
  // spacing on everyone's map and nobody has to drag systems apart for someone else. Real box on the map = 110 x 40.
  // To go back to per-person sliders: remove `fixed: true` from these three lines and from homeSize below, and put the
  // old defaults back (Overall size 60, Width 232, Height 80). Old ranges: 30-100%, 150-420px, 56-170px (kept below).
  {
    key: 'boxSize',
    group: 'System boxes',
    label: 'Overall size',
    help: 'Shrinks or grows the whole system box: outline, text, icons and the connection lines with it.',
    min: 30,
    max: 100,
    step: 5,
    def: 50,
    unit: '%',
    fixed: true,
  },
  {
    key: 'boxW',
    group: 'System boxes',
    label: 'Width',
    help: 'Width of each system box (before the overall size is applied).',
    min: 150,
    max: 420,
    step: 2,
    def: 220,
    unit: 'px',
    fixed: true,
  },
  {
    key: 'boxH',
    group: 'System boxes',
    label: 'Height',
    help: 'Height of each system box (before the overall size is applied). Make it taller if bigger text runs out of room.',
    min: 56,
    max: 170,
    step: 2,
    def: 80,
    unit: 'px',
    fixed: true,
  },
  {
    key: 'boxText',
    group: 'System boxes',
    label: 'Text size',
    help: 'Size of the writing inside the system boxes.',
    min: 70,
    max: 170,
    step: 5,
    def: 100,
    unit: '%',
  },
  {
    key: 'boxLine',
    group: 'System boxes',
    label: 'Outline thickness',
    help: 'Thickness of the outline round each system box (home, "you are here" and picked systems keep their stronger outlines).',
    min: 1,
    max: 8,
    step: 1,
    def: 1,
    unit: 'px',
    fixed: true,
  }, // whole on-screen steps: see --al-box-line below
  {
    key: 'secBorderColor',
    group: 'System boxes',
    label: 'Colour border by security status',
    help: 'K-space systems get a border in their security colour. Home, selected and rally systems keep their own.',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
  },
  {
    key: 'simpleSec',
    group: 'System boxes',
    label: 'Simpler k-space colours',
    help: 'Three colours for k-space: high-sec, low-sec, null-sec. On both maps.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'nebula',
    group: 'System boxes',
    label: 'Nebula background strength',
    help: 'How strongly the faction nebula shows behind k-space systems.',
    min: 0,
    max: 100,
    step: 5,
    def: 50,
    unit: '%',
  },
  {
    key: 'statusFill',
    group: 'System boxes',
    label: 'Status colour strength',
    help: 'How strong the fill colour is on systems with a status, like Dangerous or Friendly.',
    min: 10,
    max: 100,
    step: 5,
    def: 60,
    unit: '%',
  },
  {
    key: 'selCol',
    group: 'System boxes',
    label: 'Selected system: colour',
    help: 'Colour of the outline and glow round the selected system.',
    min: 0,
    max: SELECTED_COLOURS.length - 1,
    step: 1,
    def: 1,
    unit: '',
    swatches: SELECTED_COLOURS,
  },
  {
    key: 'selBorder',
    group: 'System boxes',
    label: 'Selected system: coloured outline',
    help: 'The selected system gets a coloured outline as well as the glow.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
    joinTo: 'selCol',
    short: 'coloured outline',
  },
  {
    key: 'selGlow',
    group: 'System boxes',
    label: 'Selected system: glow strength',
    help: 'Size and strength of the glow round the selected system.',
    min: 50,
    max: 140,
    step: 5,
    def: 70,
    unit: '%',
  },
  {
    key: 'hereBorder',
    group: 'System boxes',
    label: "Your pilots' locations: gold outline",
    help: 'Systems with one of your characters get a thick gold outline and a warm fill.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  // ── Home system ──
  {
    key: 'homeSize',
    group: 'Home system',
    label: 'Size',
    help: 'How much bigger the home system is than other systems. 120% = 20% bigger. It grows evenly round its grid spot, and the connection lines follow.',
    min: 100,
    max: 160,
    step: 5,
    def: 120,
    unit: '%',
    fixed: true,
  }, // fixed since 15 Oct 2026 (old range 100-160%)
  {
    key: 'homeCol',
    group: 'Home system',
    label: 'Colour',
    help: 'Colour of the Home outline and background.',
    min: 0,
    max: HOME_COLOURS.length - 1,
    step: 1,
    def: 8,
    unit: '',
    swatches: HOME_COLOURS,
  },
  {
    key: 'homeRound',
    group: 'Home system',
    label: 'Rounded ends',
    help: 'How round the ends of the Home wormhole box are.',
    min: 0,
    max: 100,
    step: 1,
    def: 0,
    unit: '%',
  },
  {
    key: 'homeLine',
    group: 'Home system',
    label: 'Outline thickness',
    help: 'Thickness of the home outline. When you are in home it is twice as thick.',
    min: 1,
    max: 10,
    step: 0.5,
    def: 2, // bug 94: was 3, but that showed as ~1 px before the zoom fix
    unit: 'px',
    fixed: true,
  },
  // ── Connection lines ──
  {
    key: 'whLine',
    group: 'Wormhole Connection lines',
    label: 'Wormhole line thickness',
    help: 'Thickness of the wormhole connection lines.',
    min: 1,
    max: 12,
    step: 0.5,
    def: 7.5,
    unit: 'px',
    fixed: true,
  },
  {
    key: 'gateLine',
    group: 'Wormhole Connection lines',
    label: 'Stargate line thickness',
    help: 'Thickness of the stargate and jump bridge lines on the wormhole map, and of the gate lines on the region map.',
    min: 0.5,
    max: 10,
    step: 0.5,
    def: 4.5,
    unit: 'px',
    fixed: true,
  },
  {
    key: 'footW',
    group: 'Wormhole Connection lines',
    label: 'Foot size',
    help: 'How wide the flared foot is where a connection line meets a system. Also the size of the dotted click circle at each connection end (bubbles / who is watching) — all of them show on the map while you move this slider.',
    min: 10,
    max: 50,
    step: 1,
    def: 27,
    unit: 'px',
    fixed: true,
  },
  // connLabelSize was one slider for both words until 15 Oct 2026; it is now the lifetime one (key kept so saved values carry over)
  {
    key: 'connLabelSize',
    group: 'Wormhole Connection lines',
    label: 'Lifetime word size',
    help: 'Size of the lifetime word (1H, 16H, IMM…) shown near each connection — and in the box next to the mouse when you hover a connection with the word switched off.',
    min: 50,
    max: 200,
    step: 5,
    def: 85,
    unit: '%',
    fixed: true,
  },
  {
    key: 'massLabelSize',
    group: 'Wormhole Connection lines',
    label: 'Mass word size',
    help: 'Size of the mass status word (CRIT, HALF) shown near each connection — and in the box next to the mouse when you hover a connection with the word switched off.',
    min: 50,
    max: 200,
    step: 5,
    def: 75,
    unit: '%',
    fixed: true,
  },
  {
    key: 'shipLabelSize',
    group: 'Wormhole Connection lines',
    label: 'Ship size box size',
    help: 'Size of the little coloured box on a connection line that shows which ships fit (S, M, XL…).',
    min: 40,
    max: 150,
    step: 5,
    def: 70,
    unit: '%',
    fixed: true,
  },
  {
    key: 'lockLabelSize',
    group: 'Wormhole Connection lines',
    label: 'Save mass icon size',
    help: 'Size of the little yellow padlock on a connection line that shows "Save mass" is on.',
    min: 40,
    max: 200,
    step: 5,
    def: 80,
    unit: '%',
    fixed: true,
  },
  {
    key: 'showLifetimeLabel',
    group: 'Wormhole Connection lines',
    label: 'Show lifetime words',
    help: 'Writes the lifetime on each connection. Not ticked: it shows on rollover.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'showLifeTimer',
    group: 'Wormhole Connection lines',
    label: 'Lifetime style:',
    help: "How the time left on a wormhole is shown.\n\nWanderer's words: 1H, 4H, 16H.\n\nMax time left: the most time the hole should still have, for example 3h15. A minus time, for example −0h12, means it is over its time and has probably gone.",
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
    choices: ["Wanderer's words (4H)", 'Max time left (3h15)'],
  },
  {
    key: 'showMassLabel',
    group: 'Wormhole Connection lines',
    label: 'Show mass words',
    help: 'Writes the mass status (Half, Crit) on each connection. Not ticked: it shows on rollover.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  // on the same line as "Show mass words", pale and switched off while that is not ticked: leave the mass colour
  // out of the line, so only the word shows (replaces showMassCol of 30 Nov, the other way round)
  {
    key: 'hideMassCol',
    group: 'Wormhole Connection lines',
    label: 'Remove mass colour from connection lines',
    help: 'Leaves the Half or Crit colour out of the line, so only the word shows. A cleaner map.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
    joinTo: 'showMassLabel',
    needs: 'showMassLabel',
  },
  {
    key: 'flashImm',
    group: 'Wormhole Connection lines',
    label: 'Flash on IMM (collapsing soon)',
    help: 'IMM and IMM? connections flash. Not ticked: they stay still.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'flash1h',
    group: 'Wormhole Connection lines',
    label: 'Flash on 1 hour left',
    help: 'A connection with about 1 hour left flashes slowly. So does the time box of a hole that is over its time.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'flashBubble',
    group: 'Wormhole Connection lines',
    label: 'Flash bubbled connections',
    help: 'A bubbled connection is always red. Ticked: it flashes too.',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
  },
  // 28 Nov 2026: the words next to the mouse on a connection can be made bigger; 100% = the size they had before
  {
    key: 'hoverInfoSize',
    group: 'Wormhole Connection lines',
    label: 'Rollover information size',
    help: 'Size of the information that appears when the mouse is on a connection.',
    min: 100,
    max: 250,
    step: 10,
    def: 120,
    unit: '%',
  },
  {
    key: 'showWhArrows',
    group: 'Wormhole Connection lines',
    label: 'Show wormhole direction arrows',
    help: 'Small arrows that point at the K162 end of a wormhole. Needs a signature with its type and "Leads to" set.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'whArrowSize',
    group: 'Wormhole Connection lines',
    label: 'Direction arrows: size',
    help: 'Size of the direction arrows.',
    min: 50,
    max: 300,
    step: 5,
    def: 100,
    unit: '%',
    needs: 'showWhArrows',
  },
  {
    key: 'whArrowThick',
    group: 'Wormhole Connection lines',
    label: 'Direction arrows: thickness',
    help: 'Thickness of the direction arrows.',
    min: 10,
    max: 200,
    step: 5,
    def: 30,
    unit: '%',
    needs: 'showWhArrows',
  },
  {
    key: 'whArrowDouble',
    group: 'Wormhole Connection lines',
    label: 'Direction arrows: double',
    help: 'Double arrow heads instead of single ones.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
    needs: 'showWhArrows',
  },
  // the same for everyone (17 Nov 2026): about two thirds of the way from the middle
  // of the line to each end, never nearer than 16 to the middle
  {
    key: 'whArrowPlace',
    group: 'Wormhole Connection lines',
    label: 'Direction arrows: place on the line',
    help: '0 = both marks in the middle of the line, 100 = at the very ends of the line.',
    min: 0,
    max: 100,
    step: 1,
    def: 68,
    unit: '%',
    fixed: true,
  },
  {
    key: 'whArrowClear',
    group: 'Wormhole Connection lines',
    label: 'Direction arrows: keep clear of the middle',
    help: 'The marks never come nearer than this to the middle of the line, where the lifetime and mass words sit.',
    min: 0,
    max: 80,
    step: 1,
    def: 16,
    unit: '',
    fixed: true,
  },
  {
    key: 'whCol',
    group: 'Wormhole Connection lines',
    label: 'Wormhole connection colour',
    help: 'The colour of wormhole connections with a long lifetime left. Shorter lifetimes keep their purple and pink.',
    min: 0,
    max: 2,
    step: 1,
    def: 1,
    unit: '',
    swatches: WH_LINE_COLOURS,
    fixed: true,
  },
  // 30 Nov 2026: the colour above mixed toward the map's background, to make the lines less bright.
  // Fixed for everyone the same day: colour Blue grey, dimness 30 %, not on the purple and pink lines,
  // line thickness 7.5, hollow edge thickness 1. To try other values again, remove `fixed: true` from these.
  {
    key: 'whDim',
    group: 'Wormhole Connection lines',
    label: 'Wormhole connection dimness',
    help: 'Makes wormhole connections with a long lifetime left less bright. 0% = the full colour.',
    min: 0,
    max: 80,
    step: 5,
    def: 30,
    unit: '%',
    fixed: true,
  },
  {
    key: 'whDimAll',
    group: 'Wormhole Connection lines',
    label: 'Dimness on all lifetime colours',
    help: 'Ticked = the purple and pink connections are dimmed by the same amount too.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
    fixed: true,
  },
  // 30 Nov 2026: wormhole lines drawn as two thin edges with a dark middle, like Wanderer's own lines.
  // Unticked = solid lines. The edge thickness is fixed at 1 px.
  {
    key: 'whOutline',
    group: 'Wormhole Connection lines',
    label: 'Hollow connections',
    help: 'Draws wormhole connections as two thin edges with a dark middle, similar to Wanderer. Untick for solid lines.',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
  },
  {
    key: 'whOutlineThick',
    group: 'Wormhole Connection lines',
    label: 'Hollow connections: edge thickness',
    help: 'Thickness of each edge of a hollow wormhole connection.',
    min: 0.5,
    max: 3.5,
    step: 0.25,
    def: 1,
    unit: 'px',
    fixed: true,
  },
  // how see-through the pale stripes of a probably IMM (IMM?) connection are. Fixed for everyone at 65 (found with
  // a trial slider; it was 50). To try other values again, remove `fixed: true` and add `trial: true`.
  {
    key: 'immQBars',
    group: 'Wormhole Connection lines',
    label: 'IMM? stripes: see-through',
    help: 'How see-through the pale stripes on an IMM? connection are. Further right, they fade more.',
    min: 30,
    max: 100,
    step: 5,
    def: 65,
    unit: '%',
    fixed: true,
  },
  // bug 170 trial (14 Nov 2026): lines whose joining point has run round the corner (e.g. onto the bottom while their
  // other system is to the left) sweep round: out of the edge, a gentle curve sideways, then towards their system
  // Fixed for everyone since 15 Nov 2026 (tested): smooth version on; the sweep (used only where the smooth version
  // has no room) keeps step 27, roundness 140, turn point 80. To try other values again, remove `fixed: true` from
  // these four - they then show in the Appearance tab, names in orange.
  // 15 Nov 2026 trial: the smooth version - each line passes just outside the corner of the system in its way in one
  // smooth run, and lines already clear of it are left alone. Unticked = the sweep below (the three Sweep sliders).
  {
    key: 'glideOn',
    group: 'Wormhole Connection lines',
    label: 'Smooth corner lines (trial)',
    help: 'When many lines leave one side of a system, some of them start round the corner (on the top or bottom). When another system is in their way: ticked = each line passes just outside the corner of that system in one smooth curve, and lines with enough room are left alone. Unticked = the older sweep, set by the three Sweep sliders below.',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
    trial: true,
    fixed: true,
  },
  {
    key: 'sweepStep',
    group: 'Wormhole Connection lines',
    label: 'Sweep step (most)',
    help: 'When many lines leave one side of a system, some of them start round the corner (on the top or bottom). When another system is in their way, those lines sweep round, sitting inside each other. They share the real gap to that system evenly; this is the most that each next line may sweep wider than the one before it when there is plenty of room.',
    min: 0,
    max: 60,
    step: 1,
    def: 27,
    unit: 'px',
    trial: true,
    fixed: true,
  },
  {
    key: 'sweepRound',
    group: 'Wormhole Connection lines',
    label: 'Sweep roundness',
    help: 'For the same lines as "Sweep step": how gentle the first curve is, from straight out of the edge to sideways. Low = a tight turn, high = a long, gentle one.',
    min: 50,
    max: 500,
    step: 10,
    def: 140,
    unit: '%',
    trial: true,
    fixed: true,
  },
  {
    key: 'sweepMid',
    group: 'Wormhole Connection lines',
    label: 'Sweep turn point',
    help: 'For the same lines as "Sweep step": how far across the gap, towards the system it goes to, the line travels before it turns up or down. 50 = half way, higher = closer to that system.',
    min: 30,
    max: 95,
    step: 5,
    def: 80,
    unit: '%',
    trial: true,
    fixed: true,
  },
  // ── Bubbles ──
  {
    key: 'bubbleSize',
    group: 'Bubbles',
    label: 'Bubble size',
    help: 'Size of the red bubble circle at a connection end.',
    min: 8,
    max: 60,
    step: 1,
    def: 23,
    unit: 'px',
  },
  {
    key: 'bubbleLine',
    group: 'Bubbles',
    label: 'Outline thickness',
    help: 'Thickness of the red outline round a bubble.',
    min: 0.5,
    max: 8,
    step: 0.5,
    def: 3.5,
    unit: 'px',
    fixed: true,
  },
  {
    key: 'bubbleSeeThru',
    group: 'Bubbles',
    label: 'Outline see-through',
    help: 'How see-through the red outline round a bubble is. 0 = solid, 40 = the look it always had.',
    min: 0,
    max: 90,
    step: 5,
    def: 40,
    unit: '%',
    fixed: true, // 28 Nov 2026: fixed at 40 %
  },
  {
    key: 'structBubbleSize',
    group: 'Bubbles',
    label: 'Structure bubble size',
    help: 'Size of the red bubble circle round a structure icon.',
    min: 8,
    max: 60,
    step: 1,
    def: 20,
    unit: 'px',
  },
  // ── Watching eyes ──
  {
    key: 'eyeCol',
    group: 'Watching eyes',
    label: 'Eye colour',
    help: "Colour of the 'eyes' icon.",
    min: 0,
    max: 14,
    step: 1,
    def: 8,
    unit: '',
    swatches: EYE_COLOURS,
  },
  {
    key: 'eyeIconOnly',
    group: 'Watching eyes',
    label: 'Just show eyes icon',
    help: 'Shows only the eye. The names appear on rollover.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'eyeSize',
    group: 'Watching eyes',
    label: 'Eye size',
    help: 'Size of the eyeball and the names under it when someone is watching a connection end.',
    min: 50,
    max: 250,
    step: 5,
    def: 100,
    unit: '%',
    fixed: true,
  },
  {
    key: 'eyeNameSize',
    group: 'Watching eyes',
    label: 'Names: size',
    help: 'Size of the names next to the eye.',
    min: 10,
    max: 24,
    step: 1,
    def: 14,
    unit: 'px',
    fixed: true,
  },
  {
    key: 'eyeNameBright',
    group: 'Watching eyes',
    label: 'Names: brightness',
    help: 'Brightness of the names: 100% is pure white (dark theme) or pure black (light theme); lower is greyer.',
    min: 0,
    max: 100,
    step: 5,
    def: 70,
    unit: '%',
    fixed: true,
  },
  {
    key: 'eyeSeeThru',
    group: 'Watching eyes',
    label: 'Names: background see-through',
    help: "How see-through the background behind the eye's names is. Higher = more see-through, so lines passing behind still show.",
    min: 0,
    max: 100,
    step: 5,
    def: 100,
    unit: '%',
    fixed: true, // 17 Oct 2026: always 100% (no background behind the names), slider removed
  },
  // bug 71 comms name (6 Nov 2026): 'eyes' always show it; this tick box shows it in the other places too
  {
    key: 'commsEverywhere',
    group: 'Watching eyes',
    label: 'Show comms name everywhere',
    help: "Each person can set their comms name (e.g. Timmy) on the Characters page. 'eyes' always show it in brackets after the character's name. Tick this to also show it in: the Friends hover on the region map, rally hovers, and the character hovers on the wormhole map.",
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
    fixed: true,
  },
  // ── Region map ── (bug 132, 10 Nov 2026)
  // ── Follow character (20 Nov 2026): follow on every jump + the purple crosshair on the wormhole map (trial) ──
  {
    key: 'followThick',
    group: 'Follow character',
    label: 'Crosshair line thickness (trial)',
    help: "Both maps. How thick the lines of the crosshair on the followed character's system are.",
    min: 0.5,
    max: 4,
    step: 0.25,
    def: 1.25,
    unit: 'px',
    trial: true,
    fixed: true,
  },
  {
    key: 'followCol',
    group: 'Follow character',
    label: 'Crosshair colour',
    help: "The colour of the crosshair on the followed character's system, on both maps.",
    min: 0,
    max: 10,
    step: 1,
    def: 8,
    unit: '',
    swatches: FOLLOW_COLOURS,
  },
  {
    key: 'followSeeThru',
    group: 'Follow character',
    label: 'Crosshair see-through (trial)',
    help: 'Both maps. How much you can see through the crosshair. 0 = solid, higher = fainter.',
    min: 0,
    max: 90,
    step: 5,
    def: 40,
    unit: '%',
    trial: true,
    fixed: true,
  },
  {
    key: 'followGap',
    group: 'Follow character',
    label: 'Crosshair gap round the system (trial)',
    help: "Both maps. How far the crosshair's box sits outside the system's own edge (on the region map: outside the widest Extra info band). 0 = right on the edge.",
    min: 0,
    max: 20,
    step: 1,
    def: 9,
    unit: '',
    trial: true,
    fixed: true,
  },
  {
    key: 'followLegs',
    group: 'Follow character',
    label: 'Crosshair leg length (trial)',
    help: 'Both maps. How long the four legs at the corners of the crosshair are. 0 = no legs, only the box.',
    min: 0,
    max: 40,
    step: 1,
    def: 10,
    unit: '',
    trial: true,
    fixed: true,
  },
  {
    key: 'followAlways',
    group: 'Follow character',
    label: 'Always refocus on the followed character when they change system',
    help: 'The map goes to the followed character on every jump. Not ticked: once you go to the wormhole map yourself, k-space jumps leave you there.',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
  },
  // ── Region map: the target score, version 2 (12 Dec 2026). These four are the numbers at the MIDDLE of the
  // mixer triangle on the region map (AllianceTargetMix.tsx), which replaced them as controls the same day.
  // To try them as sliders again: remove `fixed: true`, add `trial: true` ──
  {
    key: 'tsRats',
    group: 'Region map: trial',
    label: 'Target score: rats for a full score',
    help: 'Region map, Target score. A system with this many rats killed in the last hour starts at 100.',
    min: 200,
    max: 3000,
    step: 100,
    def: 1000,
    unit: '',
    fixed: true,
  },
  {
    key: 'tsKills',
    group: 'Region map: trial',
    label: 'Target score: how much kills count',
    help: 'Region map, Target score. 100% = a ship killed just now takes 30 off, a podded pilot 25. Older kills count less.',
    min: 0,
    max: 300,
    step: 10,
    def: 100,
    unit: '%',
    fixed: true,
  },
  {
    key: 'tsJumpsZero',
    group: 'Region map: trial',
    label: 'Target score: jumps for a score of 0',
    help: 'Region map, Target score. A system with this many jumps in the last hour scores 0.',
    min: 50,
    max: 1000,
    step: 10,
    def: 320,
    unit: '',
    fixed: true,
  },
  {
    key: 'tsBend',
    group: 'Region map: trial',
    label: 'Target score: jumps curve',
    help: 'Region map, Target score. 100% = every jump costs the same. Higher = the first jumps cost little and later ones more.',
    min: 100,
    max: 300,
    step: 10,
    def: 150,
    unit: '%',
    fixed: true,
  },
  // ── Region map ──
  // 10 Dec 2026: "Show whole region" zoomed small regions in too far (its only limit was 100%). Trial slider so
  // the largest zoom was picked by hand; a small region then gets an empty dark border round it. Huge regions never
  // reach the limit, so they don't change. He picked 65 % (fixed for everyone; to try again: remove `fixed`, add `trial`).
  {
    key: 'regionFitMax',
    group: 'Region map: trial',
    label: 'Show whole region: largest zoom',
    help: 'How far "Show whole region" may zoom in. Lower leaves an empty border round small regions. Big regions are not changed.',
    min: 40,
    max: 100,
    step: 5,
    def: 65,
    unit: '%',
    fixed: true, // 10 Dec 2026: his number, "i like 65%"
  },
  // ── Windows ──
  // 5 Dec 2026: our own controls and windows can be made smaller or bigger (a browser at 100% zoom shows them a
  // quarter bigger than one at 80%); 100% = the size they had before
  {
    key: 'uiSize',
    group: 'Windows',
    label: 'Interface size',
    help: 'Size of the bars, menus, windows and controls around the maps. The maps have their own zoom.',
    warn: 'Can cause serious sizing issues if moved too much',
    min: 60,
    max: 120,
    step: 5,
    def: 80,
    unit: '%',
  },
  // 8 Dec 2026: a soft ping with every message that appears on a map; off until ticked
  {
    key: 'msgSound',
    group: 'Windows',
    label: 'Play a sound with on-screen messages',
    help: 'A short chime when a waypoint or the destination is reached, or the next part of a route begins.',
    min: 0,
    max: 1,
    step: 1,
    def: 0,
    unit: '',
    checkbox: true,
  },
  {
    key: 'msgSoundVol',
    group: 'Windows',
    label: 'Message sound volume',
    help: 'How loud the sound is.',
    min: 5,
    max: 100,
    step: 5,
    def: 40,
    unit: '%',
    needs: 'msgSound',
  },
  {
    key: 'msgVoice',
    group: 'Windows',
    label: 'Add the spoken words',
    help: 'After the sound a voice says "Waypoint reached". At the destination: "Autopilot disabled, waypoint reached".',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
    needs: 'msgSound',
  },
  {
    key: 'sigText',
    group: 'Windows',
    label: 'Signatures window text size',
    help: 'Size of the writing in the Signatures window.',
    min: 70,
    max: 170,
    step: 5,
    def: 100,
    unit: '%',
  },
  // ── Undo / Redo ── (16 Oct 2026)
  {
    key: 'undoMoves',
    group: 'Undo / Redo',
    label: 'Undo includes moving systems',
    help: 'Undo and Ctrl+Z also take back moving a system. Not ticked: moves are left off your Undo list.',
    min: 0,
    max: 1,
    step: 1,
    def: 1,
    unit: '',
    checkbox: true,
  },
];

export const ALLIANCE_APPEARANCE_DEFAULTS = Object.fromEntries(
  ALLIANCE_APPEARANCE_FIELDS.map(f => [f.key, f.def]),
) as AllianceAppearance;

// saved values → full set, each kept inside its slider's min/max (anything missing = default)
export function resolveAllianceAppearance(saved?: Partial<AllianceAppearance> | null): AllianceAppearance {
  const out = { ...ALLIANCE_APPEARANCE_DEFAULTS };
  for (const f of ALLIANCE_APPEARANCE_FIELDS) {
    if (f.fixed) continue; // same for everyone — ignore any old saved value
    const v = saved?.[f.key];
    if (typeof v === 'number' && Number.isFinite(v)) out[f.key] = Math.min(f.max, Math.max(f.min, v));
  }
  return out;
}

// the CSS variables the box / signature styles read (set on the theme's root element)
export function allianceAppearanceVars(a: AllianceAppearance): CSSProperties {
  return {
    '--al-box-zoom': a.boxSize / 100,
    '--al-box-w': a.boxW,
    '--al-box-h': a.boxH,
    '--al-box-text': a.boxText / 100,
    // the box is shrunk with CSS zoom, and Chrome rounds a shrunk border DOWN to whole pixels — so 1, 2 and 3 all
    // looked the same (15 Oct 2026). Undo the zoom here so each slider step is one whole pixel after zoom.
    '--al-box-line': `${a.boxLine / (a.boxSize / 100)}px`,
    '--al-nebula': a.nebula / 100,
    '--al-st-tint': `${a.statusFill}%`,
    '--al-home-scale': a.homeSize / 100,
    '--al-home-radius': homeRadiusPx(a),
    // bug 94 (4 Nov 2026): undo the box zoom like --al-box-line, so a Home outline of 2 px is as thick as a
    // normal card's 2 px (it was half as thick)
    '--al-home-line': `${a.homeLine / (a.boxSize / 100)}px`,
    ...homeColourVars(a.homeCol),
    ...selectedVars(a.selCol, a.selGlow),
    ...(Math.round(a.whCol) > 0 && WH_LINE_COLOURS[Math.round(a.whCol)]
      ? {
          '--al-line': WH_LINE_COLOURS[Math.round(a.whCol)].c,
          '--al-line-hover': WH_LINE_COLOURS[Math.round(a.whCol)].h,
        }
      : {}),
    '--al-line-keep': `${100 - a.whDim}%`,
    '--al-immq-op': 1 - a.immQBars / 100,
    '--al-life-keep': `${a.whDimAll !== 0 ? 100 - a.whDim : 100}%`,
    '--al-conn-label-size': a.connLabelSize / 100,
    '--al-mass-label-size': a.massLabelSize / 100,
    '--al-ship-label-size': a.shipLabelSize / 100,
    '--al-lock-label-size': a.lockLabelSize / 100,
    '--al-sig-zoom': a.sigText / 100,
    '--al-bub-w': a.bubbleLine,
    '--al-eye-iris': eyeColour(a.eyeCol).c,
    '--al-eye-bg': 1 - a.eyeSeeThru / 100,
    '--al-eye-name-dark': `hsl(210, 12%, ${50 + (50 * a.eyeNameBright) / 100}%)`,
    '--al-eye-name-light': `hsl(210, 15%, ${50 - (50 * a.eyeNameBright) / 100}%)`,
  } as CSSProperties;
}

// ── tiny shared store, so the connection lines (inside the map) get the same values ──
let current: AllianceAppearance = ALLIANCE_APPEARANCE_DEFAULTS;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const sameAs = (a: AllianceAppearance, b: AllianceAppearance) =>
  ALLIANCE_APPEARANCE_FIELDS.every(f => a[f.key] === b[f.key]);

// used outside React (e.g. Undo checks "Undo includes moving systems")
export const getAllianceAppearance = () => current;

// used by the connection lines
export const useAllianceAppearance = () => useSyncExternalStore(subscribe, () => current);

// used once, on the theme's root element: returns the CSS variables and shares the values with the lines
export function useAllianceAppearanceVars(saved?: Partial<AllianceAppearance> | null): CSSProperties {
  const a = useMemo(() => resolveAllianceAppearance(saved), [saved]);
  useLayoutEffect(() => {
    if (sameAs(a, current)) return;
    current = a;
    listeners.forEach(fn => fn());
  }, [a]);
  // "Interface size": our windows are drawn outside the theme's root element, so the value goes on the page itself
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--al-ui-zoom', String(a.uiSize / 100));
    // Wanderer's own bars, windows and menus are sized from the page's base text size, so that is changed too
    // (the maps are not: they have their own zoom)
    document.documentElement.style.fontSize = a.uiSize === 100 ? '' : `${a.uiSize}%`;
    return () => {
      document.documentElement.style.fontSize = '';
    };
  }, [a.uiSize]);
  // right-click menus stay on the screen and follow "Interface size" (allianceMenuFit.ts)
  useLayoutEffect(() => installMenuFit(), []);
  return useMemo(() => allianceAppearanceVars(a), [a]);
}
