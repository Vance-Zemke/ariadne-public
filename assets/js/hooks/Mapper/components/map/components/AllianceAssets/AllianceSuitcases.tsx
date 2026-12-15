// Alliance Map theme — bug 113 (7 Nov 2026): the "Suitcases" section at the top of the assets Details window.
// Every assembled freighter here is a suitcase (tick box "use as suitcase"), with its owner, a skill drop-down
// (1–5, starts at 5) and a "Fetch skill level" button: a small list of your characters with skill permission (the
// owner first) - click one and its skill for that freighter type is read from EVE (bug 113 part 2, 7 Nov 2026).
// "Add a freighter" adds a borrowed one that is in nobody's assets. The ticked rows below are packed into them
// (allianceSuitcasePack.ts); what doesn't fit is shown in red with its value.
import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Menu } from 'primereact/menu';
import { MenuItem } from 'primereact/menuitem';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { AssetChar, iskMark, iskTier } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceAssets';
import { AssetsDetail, m3 } from './allianceAssetsDetailStore';
import { Bag, BagResult, Line, pack } from './allianceSuitcasePack';
import classes from './AllianceAssetsDetail.module.scss';

const LEVELS = [1, 2, 3, 4, 5];

// bug 113 part 2: the skill that makes each freighter type's hold bigger (a Bowhead's ship bay) - EVE type ids
type Skill = { id: number; name: string };
const AMARR = { id: 20524, name: 'Amarr Freighter' };
const CALDARI = { id: 20526, name: 'Caldari Freighter' };
const GALLENTE = { id: 20527, name: 'Gallente Freighter' };
const MINMATAR = { id: 20528, name: 'Minmatar Freighter' };
const SKILLS: Record<number, Skill> = {
  20183: AMARR, // Providence
  28850: AMARR, // Ark
  20185: CALDARI, // Charon
  28844: CALDARI, // Rhea
  20187: GALLENTE, // Obelisk
  28848: GALLENTE, // Anshar
  20189: MINMATAR, // Fenrir
  28846: MINMATAR, // Nomad
  34328: { id: 34327, name: 'ORE Freighter' }, // Bowhead
};

const PERM_TIP =
  'Needs skill permission\n<g>On the Characters page, add the character again ' +
  'with "Permission to read character assets" ticked</g>';

type Got = { name: string; level: number; trained: number };

const noteRow = (text: string, tip: string): MenuItem => ({
  className: classes.MenuNote,
  template: () => (
    <div className={classes.MenuNoteText} data-al-tip={tip}>
      {text}
    </div>
  ),
});

const flip = (set: Set<string>, k: string) => {
  const n = new Set(set);
  if (n.has(k)) n.delete(k);
  else n.add(k);
  return n;
};

const valueTip = (v: number) => `Value: ${iskMark(v)} ISK`;
const isk = (v: number) => Math.round(v).toLocaleString('en-US');
const pct = (used: number, cap: number) => (cap > 0 ? ` (${Math.round((100 * used) / cap)}%)` : '');

const CARGO_TIP =
  "<r>!</r> Cargo inside this ship can't go into a Bowhead's bay - move it out first\n" +
  '<g>Ammunition and charges may stay inside</g>';

const Lines = ({ title, lines }: { title: string; lines: Line[] }) =>
  lines.length ? (
    <>
      <tr>
        <td colSpan={3} className={classes.Note}>
          {title}
        </td>
      </tr>
      {lines.map(l => (
        <tr key={title + l.name} data-al-tip={l.warn ? `${valueTip(l.value)}\n${CARGO_TIP}` : valueTip(l.value)}>
          <td>
            {l.name}
            {l.warn && <span className={classes.Warn}> !</span>}
          </td>
          <td className={classes.Num}>{l.qty.toLocaleString('en-US')}</td>
          <td className={classes.Num}>{m3(l.volume)}</td>
        </tr>
      ))}
    </>
  ) : null;

type Props = { d: AssetsDetail; off: Set<string>; chars?: AssetChar[] };

export const AllianceSuitcases = ({ d, off, chars = [] }: Props) => {
  const {
    outCommand,
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  // the window sits outside the map's theme box, so the drop-downs pick their colours from the theme setting
  const selectClass = clsx(
    classes.Select,
    interfaceSettings.theme === AvailableThemes.allianceDark ? classes.SelectDark : classes.SelectLight,
  );
  const [open, setOpen] = useState(true);
  const [level, setLevel] = useState<Record<string, number>>({});
  const [unused, setUnused] = useState<Set<string>>(new Set());
  const [borrowed, setBorrowed] = useState<{ key: string; type_id: number }[]>([]);
  const [openBags, setOpenBags] = useState<Set<string>>(new Set());
  const [leftOpen, setLeftOpen] = useState(false);
  const [count, setCount] = useState(0);
  // bug 113 part 2 "Fetch skill level"
  const menuRef = useRef<Menu>(null);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [from, setFrom] = useState<Record<string, Got>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});

  const types = useMemo(() => d.freighter_types ?? [], [d]);

  const bags: Bag[] = useMemo(
    () => [
      ...(d.suitcases ?? []).map(s => ({
        key: s.id,
        name: s.name,
        owner: s.owner,
        typeId: s.type_id,
        cap: s.cap,
        smb: s.smb,
        mult: s.mult,
        loadedCargo: s.loaded_cargo,
        loadedBay: s.loaded_bay,
        loadedValue: s.loaded_value,
      })),
      ...borrowed.flatMap(b => {
        const t = types.find(x => x.type_id === b.type_id);
        return t
          ? [
              {
                key: b.key,
                name: t.name,
                owner: null,
                typeId: b.type_id,
                cap: t.cap,
                smb: t.smb,
                mult: 1,
                loadedCargo: 0,
                loadedBay: 0,
                loadedValue: 0,
              },
            ]
          : [];
      }),
    ],
    [d, borrowed, types],
  );

  const lv = (k: string) => level[k] ?? 5;
  const result = useMemo(
    () =>
      pack(
        d,
        off,
        bags.filter(b => !unused.has(b.key)),
        k => level[k] ?? 5,
        bags.filter(b => unused.has(b.key)),
      ),
    [d, off, bags, unused, level],
  );

  // bug 113 part 2: read one character's skill for this freighter from EVE
  const say = (key: string, text: string) => {
    setMsg(m => ({ ...m, [key]: text }));
    setTimeout(() => setMsg(m => (m[key] === text ? { ...m, [key]: '' } : m)), 8000);
  };
  const fetchFor = async (key: string, skill: Skill, c: AssetChar) => {
    setBusy(key);
    setMsg(m => ({ ...m, [key]: '' }));
    try {
      const r = (await outCommand({
        type: OutCommand.getAllianceSkill,
        data: { character_eve_id: c.eve_id, skill_id: skill.id },
      })) as { level?: number; trained?: number; error?: string };
      if (r?.error === 'no_permission') say(key, `${c.name} has no skill permission - add the character again`);
      else if (r?.error || typeof r?.level !== 'number') say(key, 'Could not read the skill from EVE - try again');
      else if (r.level < 1) say(key, `${c.name} cannot fly it yet (${skill.name} not trained)`);
      else {
        const lvl = Math.min(5, r.level);
        setLevel(m => ({ ...m, [key]: lvl }));
        setFrom(m => ({ ...m, [key]: { name: c.name, level: lvl, trained: r.trained ?? lvl } }));
      }
    } catch {
      say(key, 'Could not read the skill from EVE - try again');
    } finally {
      setBusy(null);
    }
  };

  const menuBag = bags.find(b => b.key === menuKey);
  const menuSkill = menuBag?.typeId ? SKILLS[menuBag.typeId] : undefined;
  const withSkills = chars
    .filter(c => c.permission && c.skills)
    .sort((a, b) => (a.name === menuBag?.owner ? -1 : b.name === menuBag?.owner ? 1 : a.name.localeCompare(b.name)));
  const without = chars.filter(c => !(c.permission && c.skills)).map(c => c.name);
  const model: MenuItem[] =
    !menuBag || !menuSkill
      ? []
      : [
          noteRow(
            `Read ${menuSkill.name} from:`,
            'Reads the skill level from EVE\n<g>The level the character can use now</g>',
          ),
          ...withSkills.map(c => ({
            label: c.name === menuBag.owner ? `${c.name} (owner)` : c.name,
            // 7 Nov 2026: the owner in orange, the same colour as the Owner column
            className:
              c.name === menuBag.owner
                ? interfaceSettings.theme === AvailableThemes.allianceDark
                  ? classes.MenuOwnerDark
                  : classes.MenuOwnerLight
                : undefined,
            command: () => fetchFor(menuBag.key, menuSkill, c),
          })),
          ...(withSkills.length === 0
            ? [noteRow('None of your characters has skill permission yet', PERM_TIP)]
            : without.length
              ? [
                  noteRow(
                    `${without.length} character${without.length === 1 ? '' : 's'} without skill permission`,
                    `${PERM_TIP}\n<b>${without.join(', ')}</b>`,
                  ),
                ]
              : []),
        ];

  const skillTip = (b: Bag) => (b.smb > 0 ? 'ORE Freighter skill level' : 'Freighter skill level');
  // 7 Nov 2026: a green tick + the level next to the button once it is read (hover = whose skill)
  const fetchedTip = (got: Got) =>
    `Read from EVE: <b>${got.name}</b> has level ${got.level}` +
    (got.trained > got.level ? `\n<g>Trained to ${got.trained}, but only ${got.level} can be used now</g>` : '');

  const sizeText = (r: BagResult | undefined, b: Bag) => {
    if (!r) return <span className={classes.Note}>not used</span>;
    return (
      <span className={classes.SuitSpace}>
        {b.smb > 0 && (
          <span>
            Ship bay: {m3(r.bayUsed).replace(' m³', '')} / {m3(r.bayCap)}
            {pct(r.bayUsed, r.bayCap)}
          </span>
        )}
        <span>
          {b.smb > 0 ? 'Hold: ' : ''}
          {m3(r.cargoUsed).replace(' m³', '')} / {m3(r.cargoCap)}
          {pct(r.cargoUsed, r.cargoCap)}
        </span>
      </span>
    );
  };

  return (
    <div className={classes.Suitcases}>
      <div className={clsx(classes.GroupHead, classes.Clickable)} onClick={() => setOpen(o => !o)}>
        <span className={clsx('pi', open ? 'pi-angle-down' : 'pi-angle-right', classes.Chevron)} />
        <span className={classes.GroupName}>Suitcases (freighters)</span>
        <span className={classes.Note}>{open ? 'click to hide' : 'click to show'}</span>
      </div>
      {open && (
        <div className={classes.SuitBody}>
          <div className={classes.Note}>
            The BLUE ticked rows below are packed into the ticked freighters, most valuable per m³ first, so what does
            not fit is the cheapest stuff
          </div>
          <div className={classes.Note}>
            {"Hold size = the freighter's own hold, its owner's freighter skill and the cargo expanders fitted to it " +
              "(for a Bowhead the skill makes its ship bay bigger). Assembled ships only go into a Bowhead's ship bay"}
          </div>

          {bags.length === 0 ? (
            <div className={classes.Note} style={{ margin: '6px 0' }}>
              No assembled freighters here - add one below
            </div>
          ) : (
            <table className={classes.Table}>
              <thead>
                <tr>
                  <th className={classes.SuitHead}>Suitcase?</th>
                  <th>Freighter</th>
                  <th>Owner</th>
                  <th>Skill</th>
                  <th className={clsx(classes.Num, classes.SpaceCol)}>Space used</th>
                </tr>
              </thead>
              <tbody>
                {bags.map(b => {
                  const r = result.bags.get(b.key);
                  const bagOpen = openBags.has(b.key);
                  return [
                    <tr key={b.key} className={clsx({ [classes.Off]: unused.has(b.key) })}>
                      <td className={classes.SuitHead}>
                        <input
                          type="checkbox"
                          className={clsx(classes.Tick, classes.SuitTick)}
                          checked={!unused.has(b.key)}
                          onChange={() => setUnused(s => flip(s, b.key))}
                          data-al-tip="Use as suitcase"
                        />
                      </td>
                      <td>
                        <span className={classes.HullCell}>
                          <span
                            className={clsx(
                              'pi',
                              bagOpen ? 'pi-angle-down' : 'pi-angle-right',
                              classes.Chevron,
                              classes.Clickable,
                            )}
                            onClick={() => setOpenBags(s => flip(s, b.key))}
                            data-al-tip="Show what goes into this freighter"
                          />
                          <span className={classes.Freighter}>{b.name}</span>
                        </span>
                      </td>
                      <td>
                        {b.owner ? (
                          <span className={classes.Owner}>{b.owner}</span>
                        ) : (
                          <span className={classes.HullCell}>
                            <span className={classes.Note}>added</span>
                            <span
                              className={clsx('pi pi-times', classes.Clickable, classes.Remove)}
                              onClick={() => setBorrowed(l => l.filter(x => x.key !== b.key))}
                              data-al-tip="Remove this freighter"
                            />
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={classes.HullCell}>
                          <select
                            className={selectClass}
                            value={lv(b.key)}
                            onChange={e => {
                              setLevel(m => ({ ...m, [b.key]: Number(e.target.value) }));
                              setFrom(m => {
                                const n = { ...m };
                                delete n[b.key];
                                return n;
                              });
                            }}
                            data-al-tip={skillTip(b)}
                          >
                            {LEVELS.map(n => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            className={clsx(classes.FetchBtn, { [classes.FetchOff]: !(b.typeId && SKILLS[b.typeId]) })}
                            onClick={e => {
                              if (!(b.typeId && SKILLS[b.typeId]) || busy) return;
                              setMenuKey(b.key);
                              menuRef.current?.toggle(e);
                            }}
                            data-al-tip={
                              b.typeId && SKILLS[b.typeId]
                                ? 'Reads this skill level from one of your characters in EVE'
                                : 'This freighter type is not known'
                            }
                          >
                            {busy === b.key ? 'Reading…' : 'Fetch skill level'}
                          </button>
                          {from[b.key] && (
                            <span className={classes.Fetched} data-al-tip={fetchedTip(from[b.key])}>
                              ✓ L{from[b.key].level}
                            </span>
                          )}
                        </span>
                        {msg[b.key] && <span className={classes.SkillMsg}>{msg[b.key]}</span>}
                      </td>
                      <td className={classes.Num}>{sizeText(r, b)}</td>
                    </tr>,
                    bagOpen && (
                      <tr key={b.key + '-list'}>
                        <td colSpan={5}>
                          {!r ? (
                            <span className={classes.Note}>Not used as a suitcase</span>
                          ) : (
                            <table className={clsx(classes.Table, classes.Items)}>
                              <tbody>
                                {b.loadedCargo + b.loadedBay > 0 && (
                                  <tr data-al-tip={valueTip(b.loadedValue)}>
                                    <td className={classes.Note}>Already inside</td>
                                    <td />
                                    <td className={classes.Num}>{m3(b.loadedCargo + b.loadedBay)}</td>
                                  </tr>
                                )}
                                <Lines title="Ship bay" lines={r.bay} />
                                <Lines title="Cargo hold" lines={r.cargo} />
                                {!r.bay.length && !r.cargo.length && (
                                  <tr>
                                    <td className={classes.Note}>Nothing packed into it</td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
            </table>
          )}

          <div className={classes.AddRow}>
            <select
              className={selectClass}
              value=""
              onChange={e => {
                const t = Number(e.target.value);
                if (!t) return;
                setBorrowed(l => [...l, { key: `added-${count}`, type_id: t }]);
                setCount(c => c + 1);
              }}
              data-al-tip={
                'Adds a freighter that is not in these assets, for example a borrowed one\n<g>It has no fitted modules</g>'
              }
            >
              <option value="">Add a freighter…</option>
              {types.map(t => (
                <option key={t.type_id} value={t.type_id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {result.left.length === 0 ? (
            <div
              className={clsx(
                classes.Fits,
                interfaceSettings.theme === AvailableThemes.allianceDark ? classes.FitsDark : classes.FitsLight,
              )}
            >
              Everything ticked fits
            </div>
          ) : (
            <>
              <div className={clsx(classes.NoFit, classes.Clickable)} onClick={() => setLeftOpen(o => !o)}>
                <span className={clsx('pi', leftOpen ? 'pi-angle-down' : 'pi-angle-right', classes.Chevron)} />
                <span>{`Doesn't fit: ${m3(result.leftVolume)}, worth`}</span>
                <span
                  className={
                    iskTier(result.leftValue) === 'b'
                      ? classes.ValB
                      : iskTier(result.leftValue) === 'm'
                        ? classes.ValM
                        : ''
                  }
                >
                  {isk(result.leftValue)} ISK
                </span>
              </div>
              {result.repackVolume > 0 && (
                <div className={classes.Note}>
                  {`The assembled ships that don't fit would take ${m3(result.repackVolume)} if repackaged`}
                </div>
              )}
              {leftOpen && (
                <table className={clsx(classes.Table, classes.Items)}>
                  <tbody>
                    <Lines title="Doesn't fit" lines={result.left} />
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      )}
      {/* bug 113 part 2: the "Fetch skill level" list of your characters */}
      <Menu model={model} popup ref={menuRef} appendTo={document.body} />
    </div>
  );
};
