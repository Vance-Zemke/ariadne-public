import { createContext, useContext } from 'react';
import type {
  AlCommsSaveReply,
  AlTrainingClonesReply,
  PageCharactersContextValue,
  PageCharactersProviderProps,
} from './types';
import { PageCharactersOutCommand } from './types';
import { useCharacterAuthorization } from './hooks/useCharacterAuthorization';
import { useCharacterDeletion } from './hooks/useCharacterDeletion';
import { usePageCharactersData } from './hooks/usePageCharactersData';
import { usePageCharactersSettings } from './hooks/usePageCharactersSettings';

const PageCharactersContext = createContext<PageCharactersContextValue | null>(null);

export const PageCharactersProvider = ({ fwdRef, outCommand, children }: PageCharactersProviderProps) => {
  const data = usePageCharactersData(fwdRef, outCommand);
  const { settings, setViewMode, setShowBalances, setPromoHidden } = usePageCharactersSettings();
  const authorizeCharacter = useCharacterAuthorization(outCommand, data.setError);
  const deletion = useCharacterDeletion(data.characters, outCommand, data.setError);

  const value: PageCharactersContextValue = {
    status: data.status,
    error: data.error,
    characters: data.characters,
    filteredCharacters: data.filteredCharacters,
    walletTrackingEnabled: data.walletTrackingEnabled,
    query: data.query,
    viewMode: settings.viewMode,
    showBalances: settings.showBalances,
    promoHidden: settings.promoHidden,
    deletingCharacterId: deletion.deletingCharacterId,
    setQuery: data.setQuery,
    setViewMode,
    setShowBalances,
    setPromoHidden,
    authorizeCharacter,
    deleteCharacter: deletion.deleteCharacter,
    refresh: data.refresh,
    // Alliance Map theme (bug 235)
    alAssetsEnabled: data.alAssetsEnabled,
    alCommsName: data.alCommsName,
    alCommsSave: (text: string) =>
      outCommand<AlCommsSaveReply>({ type: PageCharactersOutCommand.alCommsSave, data: { comms_name: text } }),
    // Alliance Map theme (14 Dec 2026): the "Training clones" window
    alTrainingClones: () =>
      outCommand<AlTrainingClonesReply>({ type: PageCharactersOutCommand.alTrainingClones, data: {} }),
    alTrainingCloneSave: (characterId: string, key: string) =>
      outCommand<{ ok: boolean }>({
        type: PageCharactersOutCommand.alTrainingCloneSave,
        data: { character_id: characterId, key },
      }),
  };

  return <PageCharactersContext.Provider value={value}>{children}</PageCharactersContext.Provider>;
};

export const usePageCharacters = (): PageCharactersContextValue => {
  const context = useContext(PageCharactersContext);
  if (!context) {
    throw new Error('usePageCharacters must be used within PageCharactersProvider');
  }

  return context;
};
