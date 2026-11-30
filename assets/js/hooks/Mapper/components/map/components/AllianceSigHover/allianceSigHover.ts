// Alliance Map theme — bug 188 (17 Nov 2026): which system the mouse is over on the wormhole map (per tab, not saved).
// The Signatures window reads it to highlight the signature that leads to that system.
import { useSyncExternalStore } from 'react';

let hoverId: string | null = null;
const subs = new Set<() => void>();

export const setAllianceHoverSystem = (systemId: string | null) => {
  if (hoverId === systemId) return;
  hoverId = systemId;
  subs.forEach(f => f());
};

export const useAllianceHoverSystem = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => hoverId,
  );

// bug 222: the other way round — which system the signature row under the mouse (Signatures window) leads to.
let rowSysId: string | null = null;
const rowSubs = new Set<() => void>();

export const setAllianceSigRowSystem = (systemId: string | null) => {
  if (rowSysId === systemId) return;
  rowSysId = systemId;
  rowSubs.forEach(f => f());
};

/** true only for the system that row leads to, so only that system redraws */
export const useAllianceSigRowIs = (systemId: string) =>
  useSyncExternalStore(
    f => {
      rowSubs.add(f);
      return () => {
        rowSubs.delete(f);
      };
    },
    () => rowSysId === systemId,
  );
