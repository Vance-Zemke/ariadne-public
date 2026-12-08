// Alliance Map theme - the tick boxes of the "Routes settings" box (region map and wormhole map)
import { RoutesType } from '@/hooks/Mapper/mapRootProvider/types.ts';

// the same tick boxes, labels and order as Wanderer's RoutesSettingsDialog.tsx
// 28 Nov 2026: "Avoid <1Hr" and "Avoid IMM and IMM?" replace "Include EOL"
export const ROUTE_TICKS: { label: string; prop: keyof Omit<RoutesType, 'path_type' | 'avoid'>; tip?: string }[] = [
  { label: 'Include Mass Crit', prop: 'include_mass_crit' },
  {
    label: 'Include Frigate',
    prop: 'include_frig',
    tip: "Routes may use frigate-size wormholes\n<g>That is the wormhole's size, not your ship's</g>",
  },
  { label: 'Include Cruise', prop: 'include_cruise' },
  {
    label: 'Include Thera connections',
    prop: 'include_thera',
    tip: 'Routes may use the public Thera wormholes from EVE Scout',
  },
  {
    label: 'Include Turnur connections',
    prop: 'include_turnur',
    tip: 'Routes may use the public Turnur wormholes from EVE Scout',
  },
  { label: 'Avoid <1Hr', prop: 'avoid_1h', tip: 'Routes skip connections with under 1 hour left' },
  {
    label: 'Avoid IMM and IMM?',
    prop: 'avoid_imm',
    tip: 'IMM is user set\nIMM? is server calculated (not exact) and can never be more than 15 mins early',
  },
  { label: 'Avoid Wormholes', prop: 'avoid_wormholes' },
  { label: 'Avoid Pochven', prop: 'avoid_pochven' },
  { label: 'Avoid Edencom systems', prop: 'avoid_edencom' },
  { label: 'Avoid Triglavian systems', prop: 'avoid_triglavian' },
  {
    label: 'End at trade hub station',
    prop: 'dock_at_hub',
    tip: 'A route ending in Jita, Amarr, Dodixie, Rens or Hek takes you to its main trade station',
  },
];
export const RS_TIP = "Changes the route straight away\n<g>Shared with Wanderer's Routes settings window</g>";

// 28 Nov 2026: settings saved before the two "Avoid" tick boxes existed still hold include_eol. Someone who had
// it unticked gets both new ones ticked; everyone else gets the start values (the server reads it the same way)
export const normalizeRoutesSettings = (raw: RoutesType): RoutesType => {
  const rest = { ...raw } as RoutesType & { include_eol?: boolean };
  const eol = rest.include_eol;
  delete rest.include_eol;
  return {
    ...rest,
    avoid_1h: typeof raw.avoid_1h === 'boolean' ? raw.avoid_1h : eol === false,
    avoid_imm: typeof raw.avoid_imm === 'boolean' ? raw.avoid_imm : true,
    // 3 Dec 2026: settings saved before "Include Turnur connections" existed start with it ticked
    include_turnur: typeof raw.include_turnur === 'boolean' ? raw.include_turnur : true,
    // 7 Dec 2026: settings saved before "End at trade hub station" existed start with it ticked
    dock_at_hub: typeof raw.dock_at_hub === 'boolean' ? raw.dock_at_hub : true,
  };
};
