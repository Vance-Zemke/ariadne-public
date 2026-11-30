// Alliance Map theme — keeps the shared structure list (allianceStructures.ts) up to date.
// Draws nothing. Loads every structure on the map when the map opens, and again when anyone changes structures.
import { useCallback, useEffect, useRef } from 'react';
import { useMapState } from '@/hooks/Mapper/components/map/MapProvider';
import { useMapEventListener } from '@/hooks/Mapper/events';
import { Commands, OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { setAllStructures } from './allianceStructures';
import { useWhEndsLoader } from '@/hooks/Mapper/components/map/components/AllianceWhArrows/allianceWhArrows';

export const AllianceStructuresLoader = () => {
  const { outCommand } = useMapState();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useWhEndsLoader(); // bug 187: also keeps the list for the arrow heads on wormhole lines up to date

  const load = useCallback(async () => {
    try {
      const res = (await outCommand({ type: OutCommand.getAllStructures, data: {} })) as {
        structures?: Parameters<typeof setAllStructures>[0];
      };
      setAllStructures(res?.structures);
    } catch (err) {
      console.error('Ariadne: could not load structures for the map icons', err);
    }
  }, [outCommand]);

  useEffect(() => {
    load();
    const again = [setTimeout(load, 2000), setTimeout(load, 6000)]; // in case the map wasn't loaded on the server yet
    return () => {
      clearTimeout(timer.current);
      again.forEach(clearTimeout);
    };
  }, [load]);

  // several changes close together → one reload
  // also when the map has finished loading (Commands.init): a request sent before that gets an empty answer
  // also when systems are added (17 Oct 2026): the server only sends structures of systems on the map, so a
  // system added later (Map builder, or someone re-adding a system that had structures) showed no icons
  useMapEventListener(event => {
    if (event.name !== Commands.structuresUpdated && event.name !== Commands.init && event.name !== Commands.addSystems)
      return;
    clearTimeout(timer.current);
    timer.current = setTimeout(load, 300);
  });

  return null;
};
