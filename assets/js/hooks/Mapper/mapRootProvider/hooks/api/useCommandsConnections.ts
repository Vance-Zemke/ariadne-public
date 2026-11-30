import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useCallback, useRef } from 'react';
import { CommandAddConnections, CommandRemoveConnections, CommandUpdateConnection } from '@/hooks/Mapper/types';

export const useCommandsConnections = () => {
  const {
    update,
    data: { connections },
  } = useMapRootState();

  const ref = useRef({ update, connections });
  ref.current = { update, connections };

  // Alliance Map theme (16 Oct 2026): each change works on the LATEST list (update(state => …)).
  // Before, several messages arriving together (e.g. a deleted system's 5 connections, each removed in its
  // own message) all started from the same old list, so only the last one counted: the others stayed in the
  // map's data although the server had removed them — and Undo then thought they were still there.
  const addConnections = useCallback((toAdd: CommandAddConnections) => {
    const { update } = ref.current;
    update(state => ({
      connections: [...state.connections.filter(x => !toAdd.some(a => a.id === x.id)), ...toAdd],
    }));
  }, []);

  const removeConnections = useCallback((toRemove: CommandRemoveConnections) => {
    const { update } = ref.current;
    update(state => ({
      connections: state.connections.filter(x => !toRemove.includes(x.id)),
    }));
  }, []);

  const updateConnection = useCallback((newConn: CommandUpdateConnection) => {
    const { update } = ref.current;

    update(state => ({
      connections: [...state.connections.filter(x => x.id !== newConn.id), newConn],
    }));
  }, []);

  return { addConnections, removeConnections, updateConnection };
};
