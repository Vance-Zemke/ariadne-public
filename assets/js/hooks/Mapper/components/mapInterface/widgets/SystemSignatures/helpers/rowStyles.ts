import { ExtendedSystemSignature } from '@/hooks/Mapper/types';
import clsx from 'clsx';
import { getRowBackgroundColor } from './getRowBackgroundColor';
import classes from './rowStyles.module.scss';
import { GlowingRowInfo } from '../hooks/types';
import sigClasses from '../AllianceSigColours/AllianceSigColours.module.scss'; // Alliance Map theme
import { sigSlugOf } from '../AllianceSigColours/allianceSigColours'; // Alliance Map theme

const BASE_ROW_CLASSES = 'transition duration-200 my-2 hover:bg-purple-400/20';
const SELECTED_ROW_CLASSES = '!bg-white/20 hover:!bg-white/25';
const DELETED_ROW_CLASSES = 'bg-red-400/40 hover:bg-red-400/50';
const NEW_ROW_GLOW_CLASSES = 'duration-500 bg-lime-500/30 hover:bg-lime-500/50';
const EXISTING_ROW_GLOW_CLASSES = 'duration-500 bg-orange-200/10 hover:bg-orange-200/50';

// Alliance Map theme: colours come from CSS variables (Signatures window → cog → Appearance), set on the table's root div
const getColorByTypeClasses = (row: ExtendedSystemSignature): string =>
  sigClasses[`Sig-${sigSlugOf(row.group) ?? 'cosmic'}`];

export function getSignatureRowClass(
  row: ExtendedSystemSignature,
  selectedSignatures: ExtendedSystemSignature[],
  colorByType?: boolean,
  glowingRows?: Map<string, GlowingRowInfo>,
  systemId?: string,
): string {
  const isSelected = selectedSignatures.some(s => s.eve_id === row.eve_id);

  const baseCls = [
    classes.TableRowCompact,
    getRowBackgroundColor(row.inserted_at ? new Date(row.inserted_at) : undefined),
    BASE_ROW_CLASSES,
  ];
  const colorByTypeClasses = colorByType ? getColorByTypeClasses(row) : undefined;

  if (isSelected) {
    return clsx(baseCls, colorByTypeClasses, SELECTED_ROW_CLASSES);
  }

  if (row.deleted) {
    return clsx(baseCls, DELETED_ROW_CLASSES);
  }

  const glowInfo = glowingRows?.get(row.eve_id);
  let glowClasses: string | undefined;
  if (glowInfo && glowInfo.systemId === systemId) {
    glowClasses = glowInfo.isNew ? NEW_ROW_GLOW_CLASSES : EXISTING_ROW_GLOW_CLASSES;
  }

  return clsx(baseCls, colorByTypeClasses, glowClasses);
}
