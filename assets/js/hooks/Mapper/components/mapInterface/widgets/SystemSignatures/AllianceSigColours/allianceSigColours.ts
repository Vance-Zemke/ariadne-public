// Alliance Map theme: user-chosen colours for the signature groups in the Signatures window.
// Saved inside the Signatures window's own settings (key SETTINGS_KEYS.ALLIANCE_SIG_COLOURS) — per browser,
// included in Map settings → Import/Export. Only used while "Color Signatures by Type" is on.
import { CSSProperties } from 'react';
import { SignatureGroup } from '@/hooks/Mapper/types';

export type SigColours = Partial<Record<SignatureGroup, string>>;

// one row per group in the Appearance tab; `def` = Wanderer's own colour (gas = our purple)
export const SIG_COLOUR_GROUPS: { group: SignatureGroup; slug: string; def: string }[] = [
  { group: SignatureGroup.Wormhole, slug: 'wormhole', def: '#7dd3fc' },
  { group: SignatureGroup.CosmicSignature, slug: 'cosmic', def: '#fb7185' },
  { group: SignatureGroup.GasSite, slug: 'gas', def: '#d8b4fe' },
  { group: SignatureGroup.DataSite, slug: 'data', def: '#a3e635' },
  { group: SignatureGroup.RelicSite, slug: 'relic', def: '#a3e635' },
  { group: SignatureGroup.CombatSite, slug: 'combat', def: '#a3e635' },
  { group: SignatureGroup.OreSite, slug: 'ore', def: '#a3e635' },
];

// colours that read well on the dark Signatures window
export const SIG_PALETTE: { n: string; c: string }[] = [
  { n: 'Rose', c: '#fb7185' },
  { n: 'Red', c: '#f87171' },
  { n: 'Orange', c: '#fb923c' },
  { n: 'Amber', c: '#fbbf24' },
  { n: 'Yellow', c: '#fde047' },
  { n: 'Lime', c: '#a3e635' },
  { n: 'Green', c: '#4ade80' },
  { n: 'Emerald', c: '#34d399' },
  { n: 'Teal', c: '#2dd4bf' },
  { n: 'Cyan', c: '#22d3ee' },
  { n: 'Sky', c: '#7dd3fc' },
  { n: 'Blue', c: '#60a5fa' },
  { n: 'Indigo', c: '#818cf8' },
  { n: 'Violet', c: '#a78bfa' },
  { n: 'Purple', c: '#d8b4fe' },
  { n: 'Pink', c: '#f472b6' },
  { n: 'Sand', c: '#e7d3a8' },
  { n: 'White', c: '#f5f5f4' },
];

const HEX = /^#[0-9a-f]{6}$/i;

export const sigColourOf = (colours: unknown, group: SignatureGroup): string => {
  const row = SIG_COLOUR_GROUPS.find(g => g.group === group);
  const v = colours && typeof colours === 'object' ? (colours as Record<string, unknown>)[group] : undefined;
  return typeof v === 'string' && HEX.test(v) ? v : row?.def ?? '#fb7185';
};

export const isSigColourDefault = (colours: unknown, group: SignatureGroup) =>
  sigColourOf(colours, group).toLowerCase() === (SIG_COLOUR_GROUPS.find(g => g.group === group)?.def ?? '');

export const sigPaletteName = (c: string) => SIG_PALETTE.find(p => p.c.toLowerCase() === c.toLowerCase())?.n ?? c;

// CSS variables for the Signatures table (set on its root div)
export const sigColourVars = (colours: unknown): CSSProperties => {
  const vars: Record<string, string> = {};
  SIG_COLOUR_GROUPS.forEach(g => (vars[`--al-sig-${g.slug}`] = sigColourOf(colours, g.group)));
  return vars as CSSProperties;
};

export const sigSlugOf = (group: SignatureGroup) => SIG_COLOUR_GROUPS.find(g => g.group === group)?.slug;
