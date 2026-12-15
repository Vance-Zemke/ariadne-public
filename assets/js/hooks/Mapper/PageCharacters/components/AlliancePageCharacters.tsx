// Alliance Map theme (bug 235): our own parts of the React Characters page, kept in one file so the page's
// own files only get one-line inserts.
//   - the comms name bar (one comms name per person, shown on the map with their characters)
//   - the "Permission to read character assets" tick row of the "Authorize character" window
//   - the "assets too" mark on a character that was added with that tick (cards, table and EVE view)
//   - the "Training clones" button and window (which clone of each character is its training clone)
import { FormEvent, useEffect, useState } from 'react';
import { Dropdown } from 'primereact/dropdown';
import { WdButton, WdDialog, WdInputText } from '@/hooks/Mapper/components/ui-kit';
import { EMPTY_VALUE } from '../constants';
import { usePageCharacters } from '../PageCharactersProvider';
import type { AlTrainingCloneOption, AlTrainingCloneRow, PageCharacter } from '../types';
import pageStyles from '../PageCharactersPage.module.scss';
import cardStyles from './CharacterCard.module.scss';
import styles from './AlliancePageCharacters.module.scss';

const ASSETS_LABEL = 'Permission to read character assets';
const ASSETS_TIP = 'This character was added with Permission to read character assets';
// each permission of the tick, with what it is used for ("(planned)" = asked for now, so no second login later)
const ASSETS_SCOPES: [string, string][] = [
  [
    'esi-assets.read_assets.v1',
    'Asset search, and ship fits for Black Ops fleets (a ship with a cyno fitted gets its own icon on the region map)',
  ],
  ['esi-universe.read_structures.v1', 'Names of the structures your assets are in'],
  ['esi-skills.read_skills.v1', 'Your freighter skill levels (Fetch skill level)'],
  ['esi-characters.read_fatigue.v1', 'Black Ops fleet: your jump fatigue'],
  ['esi-skills.read_skillqueue.v1', 'Shows a T on your portrait on the map while your character is training'],
  ['esi-clones.read_implants.v1', 'Makes the T green while your character is in its training clone'],
  ['esi-clones.read_clones.v1', 'Lists your jump clones, so you can pick your training clone'],
];
const COMMS_MAX = 20;
const TRAINING_LABEL = "Assign 'Training' clones";
// the drop-down's own value for "None picked" (an empty value shows as an empty box)
const NONE_PICKED = 'none';

export const AllianceCommsBar = () => {
  const { alCommsName, alCommsSave, alAssetsEnabled } = usePageCharacters();
  // the window opens level with its button: the button's distance from the top of the page, null = closed
  const [trainingTop, setTrainingTop] = useState<number | null>(null);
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
    <>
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
          {alAssetsEnabled && (
            <span className="ml-auto">
              <WdButton
                type="button"
                size="small"
                outlined
                label={TRAINING_LABEL}
                onClick={event =>
                  setTrainingTop(Math.max(8, Math.round(event.currentTarget.getBoundingClientRect().top)))
                }
              />
            </span>
          )}
        </div>
        <p className={styles.commsHelp}>
          In game on comms... what are you known as? (This can be a short name, e.g. Timmy - short is good.) It&apos;s
          mainly for showing on alts, when they are set as &apos;eyes&apos; on something, to make asking for intel on
          comms quicker.
        </p>
      </form>
      {trainingTop !== null && <AllianceTrainingClones top={trainingTop} onHide={() => setTrainingTop(null)} />}
    </>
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
        <span className="mt-0.5 grid grid-cols-[max-content_1fr] gap-x-3">
          {ASSETS_SCOPES.map(([scope, use]) => (
            <span key={scope} className="contents">
              <code className="text-[11px] text-stone-400">{scope}</code>
              <span className="text-[11px] text-stone-300">{use}</span>
            </span>
          ))}
        </span>
        <span className="mt-1 block text-xs text-green-400">Optional.</span>
      </span>
    </label>
  );
};

// the "Training clones" window: one line per character that can be read, with the clones EVE lists for it. The
// pick is saved at once; the map then shows a green T on that character's portrait while it trains in that clone.
const AllianceTrainingClones = ({ top, onHide }: { top: number; onHide: () => void }) => {
  const { alTrainingClones, alTrainingCloneSave } = usePageCharacters();
  const [rows, setRows] = useState<AlTrainingCloneRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notes, setNotes] = useState<Record<string, 'saved' | 'bad'>>({});
  // the character whose drop-down is in use (its name stands out), until another one is used
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    alTrainingClones()
      .then(reply => {
        if (!alive) return;
        if (reply?.ok) setRows(reply.characters ?? []);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // read once, when the window opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async (row: AlTrainingCloneRow, key: string) => {
    let ok = false;
    try {
      ok = (await alTrainingCloneSave(row.id, key))?.ok === true;
    } catch {
      ok = false;
    }
    if (ok) setRows(now => (now ?? []).map(r => (r.id === row.id ? { ...r, picked: key } : r)));
    setNotes(now => ({ ...now, [row.id]: ok ? 'saved' : 'bad' }));
  };

  return (
    <WdDialog
      header={TRAINING_LABEL}
      visible
      position="top"
      className={styles.trainingDialog}
      style={{ margin: 0 }}
      maskStyle={{ paddingTop: top }}
      onHide={onHide}
    >
      <div className={styles.trainingBody}>
        {failed && <p className={styles.commsNoteBad}>Could not read your clones - please try again</p>}
        {!failed && rows === null && <p className={styles.trainingHelp}>Reading your clones from EVE...</p>}
        {rows !== null && rows.length === 0 && (
          <p className={styles.trainingHelp}>
            None of your characters can be read yet. Add a character again with &quot;{ASSETS_LABEL}&quot; ticked.
          </p>
        )}
        {rows !== null && rows.length > 0 && (
          <>
            <div className={styles.trainingGrid}>
              {rows.map(row => (
                <div key={row.id} className={styles.trainingRow}>
                  <span className={row.id === activeId ? styles.trainingNameActive : styles.trainingName}>
                    {row.name}
                  </span>
                  <label htmlFor={`al-training-${row.id}`} className={styles.commsLabel}>
                    Training clone:
                  </label>
                  <Dropdown
                    inputId={`al-training-${row.id}`}
                    className={row.picked === '' ? styles.trainingDrop : styles.trainingDropPicked}
                    panelClassName={styles.trainingPanel}
                    value={row.picked === '' ? NONE_PICKED : row.picked}
                    options={[{ key: NONE_PICKED, label: 'None picked' }, ...row.options]}
                    optionValue="key"
                    optionLabel="label"
                    itemTemplate={(option: AlTrainingCloneOption) => (
                      <div
                        className={
                          !option.training
                            ? styles.trainingItem
                            : option.home
                              ? styles.trainingItemGreen
                              : styles.trainingItemGreenDim
                        }
                      >
                        {option.label}
                      </div>
                    )}
                    scrollHeight="80vh"
                    appendTo={document.body}
                    onFocus={() => setActiveId(row.id)}
                    onShow={() => setActiveId(row.id)}
                    onChange={event => pick(row, event.value === NONE_PICKED ? '' : String(event.value))}
                  />
                  <span className={notes[row.id] === 'bad' ? styles.commsNoteBad : styles.commsNote} role="status">
                    {notes[row.id] === 'saved' && 'Saved'}
                    {notes[row.id] === 'bad' && 'Could not save - please try again'}
                    {!notes[row.id] && row.state === 'error' && 'Clones not read from EVE'}
                  </span>
                </div>
              ))}
            </div>
            <p className={styles.trainingHelp}>
              On the map, a character that is training has a T on their portrait: green in the clone picked here, white
              in any other clone.
            </p>
          </>
        )}
      </div>
    </WdDialog>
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
