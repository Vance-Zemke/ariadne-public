// Alliance Map theme — "home" as its own marker, separate from Wanderer's Status.
// Stored as an invisible label ("al-home") in the system's existing `labels` field, so it is
// shared with everyone on the map through the server and a home can ALSO have a status
// (Dangerous, Friendly…). Wanderer only shows labels it knows, so this one is never drawn as a label.
// A system whose Status is Wanderer's old "Home" also counts as home (systems set before this change).
import { LabelsManager } from '@/hooks/Mapper/utils/labelsManager';
import { STATUSES } from '@/hooks/Mapper/components/map/constants';

export const HOME_LABEL = 'al-home';

export function hasHomeLabel(labels: string | null | undefined): boolean {
  if (!labels) return false;
  return new LabelsManager(labels).list.includes(HOME_LABEL);
}

export const isOldHomeStatus = (status: number | null | undefined) => status === STATUSES.home;

export function isAllianceHome(labels: string | null | undefined, status: number | null | undefined): boolean {
  return hasHomeLabel(labels) || isOldHomeStatus(status);
}

// the labels text with the home marker switched on/off (everything else kept)
export function setHomeLabel(labels: string | null | undefined, on: boolean): string {
  const m = new LabelsManager(labels ?? '');
  m.delLabels(['', HOME_LABEL]);
  if (on) m.addLabels([HOME_LABEL]);
  return m.toString();
}

// bug 104 (7 Nov 2026): a custom word shown on a Home card instead of "Home" (empty = "Home"). Set in the
// system settings window, in the text box after the "Home system" tick box. Kept in the same labels JSON under its
// own key, so it's shared with everyone on the map and comes back with Undo like any other label change.
export const HOME_NAME_KEY = 'alHomeName';
export const HOME_NAME_MAX = 16;

export function homeNameOf(labels: string | null | undefined): string {
  if (!labels) return '';
  try {
    const o = JSON.parse(labels);
    return o && typeof o[HOME_NAME_KEY] === 'string' ? o[HOME_NAME_KEY] : '';
  } catch {
    return '';
  }
}

// the labels JSON text with the home word set (empty = removed); anything else in it is kept
export function withHomeName(labelsJson: string, name: string): string {
  try {
    const o = JSON.parse(labelsJson);
    const t = name.replace(/\s+/g, ' ').trim().slice(0, HOME_NAME_MAX);
    if (t) o[HOME_NAME_KEY] = t;
    else delete o[HOME_NAME_KEY];
    return JSON.stringify(o);
  } catch {
    return labelsJson;
  }
}
