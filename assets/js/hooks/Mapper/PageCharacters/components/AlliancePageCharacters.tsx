// Alliance Map theme (bug 235): our own parts of the React Characters page, kept in one file so the page's
// own files only get one-line inserts.
//   - the comms name bar (one comms name per person, shown on the map with their characters)
//   - the "Access to character assets" tick row of the "Authorize character" window
//   - the "assets too" mark on a character that was added with that tick (cards, table and EVE view)
import { FormEvent, useEffect, useState } from 'react';
import { WdButton, WdInputText } from '@/hooks/Mapper/components/ui-kit';
import { EMPTY_VALUE } from '../constants';
import { usePageCharacters } from '../PageCharactersProvider';
import type { PageCharacter } from '../types';
import pageStyles from '../PageCharactersPage.module.scss';
import cardStyles from './CharacterCard.module.scss';
import styles from './AlliancePageCharacters.module.scss';

const ASSETS_LABEL = 'Access to character assets';
const ASSETS_TIP = 'This character was added with Access to character assets';
const ASSETS_SCOPES = ['esi-assets.read_assets.v1', 'esi-universe.read_structures.v1', 'esi-skills.read_skills.v1'];
const COMMS_MAX = 20;

export const AllianceCommsBar = () => {
  const { alCommsName, alCommsSave } = usePageCharacters();
  const [text, setText] = useState(alCommsName);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);

  // the saved name comes back tidied from the server (also when it was saved in another tab)
  useEffect(() => {
    setText(alCommsName);
  }, [alCommsName]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const reply = await alCommsSave(text);
      if (reply?.ok) {
        setFailed(false);
        setNote(reply.name ? 'Saved' : 'Removed');
        setText(reply.name ?? '');
        return;
      }
    } catch {
      // falls through to the message below
    }
    setFailed(true);
    setNote('Could not save - please try again');
  };

  return (
    <form className={styles.commsBar} onSubmit={save}>
      <div className={styles.commsRow}>
        <label htmlFor="al-comms-name" className={styles.commsLabel}>
          Comms name
        </label>
        <WdInputText
          id="al-comms-name"
          value={text}
          maxLength={COMMS_MAX}
          autoComplete="off"
          placeholder="e.g. Timmy"
          className="!h-9 w-48"
          onChange={event => setText(event.target.value)}
        />
        <WdButton type="submit" size="small" label="Save" />
        <span className={styles.commsNow}>Current comms name: {alCommsName === '' ? 'none' : alCommsName}</span>
        <span className={failed ? styles.commsNoteBad : styles.commsNote} role="status">
          {note}
        </span>
      </div>
      <p className={styles.commsHelp}>
        In game on comms... what are you known as? (This can be a short name, e.g. Timmy - short is good.) It&apos;s
        mainly for showing on alts, when they are set as &apos;eyes&apos; on something, to make asking for intel on
        comms quicker.
      </p>
    </form>
  );
};

export interface AllianceAssetsScopeProps {
  checked: boolean;
  onChange(checked: boolean): void;
}

export const AllianceAssetsScope = ({ checked, onChange }: AllianceAssetsScopeProps) => {
  const { alAssetsEnabled } = usePageCharacters();
  if (!alAssetsEnabled) return null;

  return (
    <label className={pageStyles.optionalScope}>
      <input
        type="checkbox"
        checked={checked}
        className="mt-0.5 h-4 w-4 flex-none accent-orange-400"
        onChange={event => onChange(event.target.checked)}
      />
      <span className="min-w-0">
        <span className="block text-xs text-stone-200">{ASSETS_LABEL}</span>
        {ASSETS_SCOPES.map(scope => (
          <code key={scope} className="mt-0.5 block text-[11px] text-stone-400">
            {scope}
          </code>
        ))}
        <span className="mt-1 block text-xs text-green-400">Optional. Needed for the asset search.</span>
      </span>
    </label>
  );
};

interface AllianceAssetsMarkProps {
  character: PageCharacter;
}

const AssetsToo = () => (
  <span className={styles.assetsToo} title={ASSETS_TIP}>
    assets too
  </span>
);

// card view: one more row of the details list
export const AllianceAssetsCardRow = ({ character }: AllianceAssetsMarkProps) => {
  const { alAssetsEnabled } = usePageCharacters();
  if (!alAssetsEnabled) return null;

  return (
    <>
      <dt className="flex h-6 items-center text-stone-600">Assets</dt>
      <dd className={cardStyles.detailValue}>{character.al_assets ? <AssetsToo /> : EMPTY_VALUE}</dd>
    </>
  );
};

// table view: one more column
export const AllianceAssetsTh = () => {
  const { alAssetsEnabled } = usePageCharacters();
  if (!alAssetsEnabled) return null;

  return <th className="px-3 py-2 font-medium">Assets</th>;
};

export const AllianceAssetsTd = ({ character }: AllianceAssetsMarkProps) => {
  const { alAssetsEnabled } = usePageCharacters();
  if (!alAssetsEnabled) return null;

  return <td className="whitespace-nowrap px-3 py-1 text-xs">{character.al_assets && <AssetsToo />}</td>;
};

// EVE view: the card has a fixed height, so the mark sits at the right end of the last details row
export const AllianceAssetsEveMark = ({ character }: AllianceAssetsMarkProps) => {
  const { alAssetsEnabled } = usePageCharacters();
  if (!alAssetsEnabled || !character.al_assets) return null;

  return (
    <span className="ml-auto flex-none pl-2">
      <AssetsToo />
    </span>
  );
};
