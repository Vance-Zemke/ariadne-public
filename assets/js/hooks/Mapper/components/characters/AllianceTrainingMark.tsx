// Alliance Map theme - the "T" on a top bar portrait (14 Dec 2026): white = training, green = training in the
// clone picked as its training clone on the Characters page.
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { TrainingMark, useAllianceTrainingHost, useTrainingMark } from './allianceTraining';

const WORDS: Record<TrainingMark, string> = {
  '': '',
  in: 'Training. In training clone.',
  out: 'Training. Not in training clone.',
  none: 'Training. No training clone picked.',
};

/** mounted once, beside the portraits */
export const AllianceTrainingHost = () => {
  const {
    outCommand,
    data: { userCharacters },
  } = useMapRootState();
  useAllianceTrainingHost(outCommand, userCharacters.length > 0);
  return null;
};

export const AllianceTrainingMark = ({ eveId }: { eveId: string }) => {
  const mark = useTrainingMark(eveId);
  if (!mark) return null;
  return (
    <span
      className="absolute top-0 left-0 z-20 flex h-[12px] w-[10px] items-center justify-center rounded-br-[3px] pointer-events-none select-none"
      style={{
        background: 'rgba(0, 0, 0, 0.72)',
        userSelect: 'none',
        color: mark === 'in' ? '#4ade80' : '#f2f2f2',
        fontSize: 11,
        lineHeight: 1,
        fontWeight: 600,
        fontFamily: 'Arial, Helvetica, sans-serif',
      }}
    >
      T
    </span>
  );
};

/** the portrait's rollover: the name, and under it "Training. Not in training clone." */
export const AllianceTrainingTip = ({ eveId, name }: { eveId: string; name: string }) => {
  const mark = useTrainingMark(eveId);
  if (!mark) return <>{name}</>;
  return (
    <>
      {name}
      <div style={{ color: mark === 'in' ? '#4ade80' : '#d1d5db' }}>{WORDS[mark]}</div>
    </>
  );
};
