// Alliance Map theme — lives inside the map's drawing (React Flow) and lets Undo put connection lines
// right: for each connection Undo touched, every old / doubled line between those two systems is taken out
// of the drawing and exactly one up-to-date line is drawn. Draws nothing itself.
import { useEffect } from 'react';
import { useReactFlow } from 'reactflow';
import { convertConnection2Edge } from '@/hooks/Mapper/components/map/helpers';
import { registerEdgeFixer } from './allianceUndoMap';

const pairKey = (a: string, b: string) => [`${a}`, `${b}`].sort().join('|');

export const AllianceUndoEdgeFixer = () => {
  const rf = useReactFlow();
  useEffect(() => {
    registerEdgeFixer((pairs, conns) =>
      rf.setEdges(edges => [
        ...edges.filter(e => !pairs.has(pairKey(e.source, e.target))),
        ...conns.map(convertConnection2Edge),
      ]),
    );
    return () => registerEdgeFixer(null);
  }, [rf]);
  return null;
};
