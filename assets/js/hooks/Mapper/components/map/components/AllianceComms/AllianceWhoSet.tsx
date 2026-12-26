// Alliance Map theme (26 Dec 2026): who set a ping or rally, in Wanderer's "Rally Point" panel.
// The person's comms name ONLY; with no comms name, Wanderer's own character card as before.
import { CharacterCardById } from '@/hooks/Mapper/components/ui-kit';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { commsOf, syncComms } from './allianceComms';

export const AllianceWhoSet = ({ characterId }: { characterId: string }) => {
  const {
    data: { characters },
  } = useMapRootState();
  syncComms(characters);
  const comms = characters.find(c => c.eve_id === characterId)?.al_comms || commsOf(characterId);
  if (!comms) return <CharacterCardById className="" characterId={characterId} simpleMode />;
  return <span className="text-[12px] font-bold text-sky-400 whitespace-nowrap">{comms}</span>;
};
