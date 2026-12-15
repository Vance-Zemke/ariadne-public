// Alliance Map theme — bug 112 (6 Nov 2026): the "Details" window behind "Show assets info" → "Volume info".
// Assembled ships by hull type + everything else in groups (gas, P0–P4, modules, implants, ammunition…), all your
// characters with asset permission together. A tick box on every heading: the totals only count ticked ones
// (to work out what fits in "suitcase" freighters when moving out). Hover = ISK value.
// Save to file (.csv for Excel / Google Sheets) or Print.
import { Fragment, MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { Dialog } from 'primereact/dialog';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { WdButton } from '@/hooks/Mapper/components/ui-kit';
import { getSystemStaticInfo, loadSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { AssetChar, iskMark, iskTier } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceAssets';
import {
  AssetsDetail,
  closeAssetsDetail,
  detailCsv,
  detailTotals,
  groupCounted,
  hullKey,
  hullLabel,
  itemKey,
  m3,
  orderGroups,
  SHIPS_KEY,
  useAssetsDetailMode,
  useAssetsDetailSystem,
} from './allianceAssetsDetailStore';
import classes from './AllianceAssetsDetail.module.scss';
import { isk, useFitWindows } from './AllianceFitWindows';
import { AllianceSuitcases } from './AllianceSuitcases';
import { pinDialog } from './alliancePinDialog';
import { useStationRouteMenu } from './allianceStationMenu';

const NOTES = [
  'Shuttles not included in volume calculation',
  'Freighters are shown in orange',
  'Containers themselves are not counted, what is inside them is',
  'Things fitted to or inside an assembled ship are not counted for volume calculation',
  'Untick a heading to leave it out of the totals',
];

const valueTip = (v: number) =>
  `Value: ${iskMark(v)} ISK\n<g>EVE's average price, ships with their fittings and cargo</g>`;

type TablesProps = {
  d: AssetsDetail;
  off: Set<string>;
  toggleOff?: (k: string) => void; // no tick boxes when printing
  opened: Set<string> | 'all';
  toggleOpen?: (k: string) => void;
  wh?: boolean; // 13 Nov 2026: a wormhole system (freighters = suitcases only there)
  full?: boolean; // 5 Dec 2026 "Full Asset Details": nothing to tick, freighters are ships like any other
  systemId?: string; // 7 Dec 2026: the system shown, for the station's right-click route menu
};

// the tables (the window and the printed copy)
const Tables = ({ d, off, toggleOff, opened, toggleOpen, wh, full, systemId }: TablesProps) => {
  const t = detailTotals(d, off);
  const tick = (k: string) =>
    full ? null : toggleOff ? (
      <input
        type="checkbox"
        className={classes.Tick}
        checked={!off.has(k)}
        onClick={(e: MouseEvent) => e.stopPropagation()}
        onChange={() => toggleOff(k)}
      />
    ) : off.has(k) ? (
      <span className={classes.Note}>(not counted)</span>
    ) : null;
  const shipsValue = d.hulls.reduce((a, h) => a + h.value, 0);
  const { seeFit, windows: fitWindows } = useFitWindows();
  const stationMenu = useStationRouteMenu();

  return (
    <>
      <div className={classes.Totals}>
        <span>Total volume</span>
        <span className={classes.Num}>{m3(t.total)}</span>
        <span>Assembled/Unpackaged ships</span>
        <span className={classes.Num}>{m3(t.ships)}</span>
        <span>Everything else (packaged ships + all other items)</span>
        <span className={classes.Num}>{m3(t.other)}</span>
      </div>
      {NOTES.filter(n => ((wh && !full) || !n.startsWith('Freighters')) && (!full || !n.startsWith('Untick'))).map(
        n => (
          <div key={n} className={classes.Note}>
            {n}
          </div>
        ),
      )}
      {/* pods line removed (7 Nov 2026: confusing - "dont even mention them") */}

      <div className={clsx(classes.Head, { [classes.Off]: off.has(SHIPS_KEY) })} data-al-tip={valueTip(shipsValue)}>
        {tick(SHIPS_KEY)}
        <span>Assembled/Unpackaged ships</span>
        {/* running total of the ticked hulls, like the groups below (7 Nov 2026) */}
        <span className={classes.Num} style={{ marginLeft: 'auto' }}>
          {m3(t.ships)}
        </span>
        <span className={classes.Num} style={{ minWidth: 56 }}>
          {isk(shipsValue)}
        </span>
      </div>
      {d.hulls.length ? (
        <table className={clsx(classes.Table, { [classes.Off]: off.has(SHIPS_KEY) })}>
          <thead>
            <tr>
              <th>Ship</th>
              {toggleOff && <th />}
              <th className={classes.Num}>Volume</th>
              <th className={classes.Num}>Value</th>
            </tr>
          </thead>
          <tbody>
            {d.hulls.map(h => (
              <Fragment key={h.id}>
                <tr
                  data-al-tip={
                    h.freighter && !full
                      ? `${valueTip(h.value)}\n<o>Untick freighters you use as suitcases, so they are left out of the volume calculation.</o>`
                      : valueTip(h.value)
                  }
                  className={clsx({ [classes.Off]: !off.has(SHIPS_KEY) && off.has(hullKey(h.id)) })}
                >
                  <td>
                    <span className={classes.HullCell}>
                      {tick(hullKey(h.id))}
                      <span className={clsx({ [classes.Freighter]: h.freighter && !full })}>{hullLabel(h)}</span>
                      {h.owner && (
                        <span className={classes.Owner}>
                          {h.owner}
                          {h.place && ', '}
                          {h.place &&
                            (systemId && h.place_id ? (
                              <span
                                onContextMenu={e =>
                                  stationMenu.open(e, { sys: systemId, id: h.place_id!, name: h.place! })
                                }
                                data-al-tip="<g>R click for Route options</g>"
                              >
                                {h.place}
                              </span>
                            ) : (
                              h.place
                            ))}
                        </span>
                      )}
                      {(h.cargo_units ?? 0) > 0 && (
                        <span
                          className={classes.Warn}
                          data-al-tip={`This ship has cargo inside\n<r>!</r> Cargo inside a ship can't go into a Bowhead's bay - move it out first\n<g>Ammunition and charges may stay inside</g>`}
                        >
                          !
                        </span>
                      )}
                    </span>
                  </td>
                  {toggleOff && (
                    <td className={classes.Num}>
                      <button
                        type="button"
                        className={classes.CopyFit}
                        disabled={!h.fit}
                        data-al-tip={h.fit}
                        onClick={() => seeFit(h)}
                      >
                        See fit
                      </button>
                    </td>
                  )}
                  <td className={classes.Num}>{m3(h.volume)}</td>
                  <td className={classes.Num}>{isk(h.value)}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      ) : (
        <div className={classes.Note}>None</div>
      )}

      {fitWindows}
      {stationMenu.menu}

      <div className={classes.Head}>Everything else</div>
      {d.groups.length === 0 && <div className={classes.Note}>None</div>}
      {orderGroups(d.groups).map(g => {
        const open = opened === 'all' || opened.has(g.name);
        return (
          <div key={g.name} className={clsx(classes.Group, { [classes.Off]: off.has(g.name) })}>
            <div
              className={clsx(classes.GroupHead, { [classes.Clickable]: !!toggleOpen })}
              onClick={() => toggleOpen?.(g.name)}
              data-al-tip={valueTip(g.value)}
            >
              {tick(g.name)}
              {toggleOpen && (
                <span className={clsx('pi', open ? 'pi-angle-down' : 'pi-angle-right', classes.Chevron)} />
              )}
              <span className={classes.GroupName}>{g.name}</span>
              <span className={classes.Note}>
                {g.items.length} item type{g.items.length === 1 ? '' : 's'}
                {toggleOpen && (open ? ' - click to hide' : ' - click to show items')}
              </span>
              <span className={classes.Num} style={{ marginLeft: 'auto' }}>
                {m3(groupCounted(off, g))}
                {!off.has(g.name) && groupCounted(off, g) !== g.volume && (
                  <span className={classes.Note}> of {m3(g.volume)}</span>
                )}
              </span>
              <span className={classes.Num} style={{ minWidth: 56 }}>
                {isk(g.value)}
              </span>
            </div>
            {open && (
              <table className={clsx(classes.Table, classes.Items)}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className={classes.Num}>Quantity</th>
                    <th className={classes.Num}>Volume</th>
                    <th className={classes.Num}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {g.items.map(i => (
                    <tr
                      key={i.name}
                      data-al-tip={valueTip(i.value)}
                      className={clsx({ [classes.Off]: !off.has(g.name) && off.has(itemKey(g.name, i.name)) })}
                    >
                      <td>
                        <span className={classes.HullCell}>
                          {tick(itemKey(g.name, i.name))}
                          <span>{i.name}</span>
                        </span>
                      </td>
                      <td className={classes.Num}>{i.qty.toLocaleString('en-US')}</td>
                      <td className={classes.Num}>{m3(i.volume)}</td>
                      <td className={classes.Num}>{isk(i.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </>
  );
};

const flip = (set: Set<string>, k: string) => {
  const n = new Set(set);
  if (n.has(k)) n.delete(k);
  else n.add(k);
  return n;
};

export const AllianceAssetsDetail = () => {
  const systemId = useAssetsDetailSystem();
  // "Suitcasing" only exists for wormhole systems (ids from 31000000); everything else is "Full Asset Details"
  const suit = useAssetsDetailMode() === 'suitcase' && Number(systemId) >= 31000000;
  const suitRef = useRef(suit);
  suitRef.current = suit;
  const { outCommand } = useMapRootState();
  const [detail, setDetail] = useState<AssetsDetail | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set()); // unticked headings (all ticked when the window opens)
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [printing, setPrinting] = useState(false);
  const [chars, setChars] = useState<AssetChar[]>([]); // your characters (bug 113 part 2 "Fetch skill level")

  // bug 114 (7 Nov 2026): first make sure every character is read (a character added since the page opened
  // is read now; the others keep their 1-hour limit), wait while EVE is being read, then get the breakdown.
  // Used when the window opens and by the "Fetch new characters" button (the ticks are kept).
  const [fetching, setFetching] = useState(false);
  const run = useRef(0);
  const [fetchMsg, setFetchMsg] = useState<string | null>(null); // stays a few seconds, so it can be read
  useEffect(() => {
    if (!fetchMsg) return;
    const t = setTimeout(() => setFetchMsg(null), 6000);
    return () => clearTimeout(t);
  }, [fetchMsg]);
  const fresh = useRef(false); // 13 Nov 2026: the window was just opened - freighters start unticked
  const [loadedName, setLoadedName] = useState<string | null>(null); // opened from the region map
  const load = useCallback(
    async (id: string, byButton = false) => {
      const me = ++run.current;
      setFetching(true);
      setFetchMsg(null);
      let read = 0; // characters with assets access, for the message after "Fetch new characters"
      try {
        for (let n = 0; n < 40; n++) {
          const r = (await outCommand({ type: OutCommand.getAllianceAssets, data: { character_eve_ids: [] } })) as {
            characters?: AssetChar[];
          };
          if (me !== run.current) return;
          if (r?.characters) setChars(r.characters);
          read = (r?.characters ?? []).filter(c => c.permission).length;
          if (!r?.characters?.some(c => c.pending)) break;
          await new Promise(res => setTimeout(res, 4000));
          if (me !== run.current) return;
        }
        const d = (await outCommand({
          type: OutCommand.getAllianceAssetsDetail,
          data: { system_id: id },
        })) as AssetsDetail;
        if (me === run.current) {
          setDetail(d);
          if (byButton && d && !d.error)
            setFetchMsg(`Done: all ${read} character${read === 1 ? '' : 's'} with assets access are read`);
          // freighters start unticked only in "Suitcasing" (they are the suitcases there)
          if (fresh.current && d && !d.error && suitRef.current) {
            fresh.current = false;
            setOff(new Set((d.hulls ?? []).filter(h => h.freighter).map(h => hullKey(h.id))));
          }
        }
      } catch {
        if (me === run.current) setDetail(old => old ?? { hulls: [], groups: [], error: true });
      } finally {
        if (me === run.current) setFetching(false);
      }
    },
    [outCommand],
  );

  useEffect(() => {
    if (!systemId) return;
    setDetail(null);
    setLoadedName(null);
    setOff(new Set());
    setOpened(new Set());
    fresh.current = true;
    load(systemId);
    // opened from the region map: Wanderer may not know this system's name yet
    if (!getSystemStaticInfo(systemId))
      loadSystemStaticInfo(outCommand, [Number(systemId)])
        .then(r => setLoadedName(r?.[0]?.solar_system_name ?? null))
        .catch(() => {});
    return () => {
      run.current++;
    };
  }, [systemId, suit, load, outCommand]);

  // print: show only the printable copy (all groups unfolded), then tidy up
  useEffect(() => {
    if (!printing) return;
    document.body.classList.add('alAssetsPrinting');
    const done = () => {
      document.body.classList.remove('alAssetsPrinting');
      setPrinting(false);
    };
    window.addEventListener('afterprint', done, { once: true });
    const t = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('alAssetsPrinting');
    };
  }, [printing]);

  if (!systemId) return null;
  // the system's EVE name (a wormhole = its J-number; 6 Nov 2026)
  const name = getSystemStaticInfo(systemId)?.solar_system_name ?? loadedName ?? systemId;
  const title = suit ? `Suitcasing in ${name}` : `Assets in ${name}`;
  // repeated in the title bar so it stays in view while scrolling (6 Nov 2026)
  const selected = detail && !detail.error ? detailTotals(detail, off) : null;
  const header = (
    <span className={classes.Title}>
      <span>{title}</span>
      {selected && (
        <span className={classes.TitleTotal}>
          {suit ? 'Selected total' : 'Total volume'}: {m3(selected.total)}
        </span>
      )}
      {selected && (
        <span
          className={clsx(
            classes.TitleValue,
            iskTier(selected.value) === 'b' ? classes.ValB : iskTier(selected.value) === 'm' ? classes.ValM : '',
          )}
        >
          {Math.round(selected.value).toLocaleString('en-US')} ISK
        </span>
      )}
    </span>
  );

  const save = () => {
    if (!detail) return;
    const blob = new Blob([detailCsv(name, detail, off)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `assets-${name}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <>
      <Dialog
        header={header}
        visible
        onHide={closeAssetsDetail}
        modal={false}
        draggable
        resizable
        onResizeStart={pinDialog}
        appendTo={document.body}
        className={clsx(classes.DetailWin, classes.GrowWin, {
          [classes.DetailDark]: !!document.querySelector('.alliance-dark-theme'),
        })}
        style={{ width: 'calc(820px * var(--al-ui-zoom, 1))', maxWidth: '96vw' }}
        contentStyle={{
          maxHeight: 'calc(70vh / var(--al-ui-zoom, 1))',
          overflowY: 'auto',
          zoom: 'var(--al-ui-zoom, 1)',
          fontSize: '16px',
        }}
      >
        <div className={classes.Body}>
          {!detail && <div className={classes.Note}>Reading…</div>}
          {detail?.error && <div style={{ color: '#dc2626' }}>Could not read the details - please try again</div>}
          {/* 13 Nov 2026: suitcases only in wormhole systems; 5 Dec 2026: only in the "Suitcasing" form */}
          {detail && !detail.error && suit && <AllianceSuitcases key={systemId} d={detail} off={off} chars={chars} />}
          {detail && !detail.error && (
            <Tables
              d={detail}
              off={off}
              toggleOff={k => setOff(s => flip(s, k))}
              opened={opened}
              toggleOpen={k => setOpened(s => flip(s, k))}
              wh={Number(systemId) >= 31000000}
              full={!suit}
              systemId={systemId}
            />
          )}
          <div className={classes.Buttons}>
            <span
              data-al-tip={
                'Reads characters added since you opened this page\n<g>The others refresh once an hour at most: use Refresh assets in the right-click menu</g>'
              }
            >
              <WdButton
                size="small"
                outlined
                label="Fetch new characters"
                onClick={() => systemId && load(systemId, true)}
                disabled={fetching}
              />
            </span>
            {fetching && detail && <span className={classes.Reading}>Reading from EVE…</span>}
            {!fetching && fetchMsg && <span className={classes.Note}>{fetchMsg}</span>}
            <WdButton size="small" outlined label="Save to file" onClick={save} disabled={!detail || detail.error} />
            <WdButton
              size="small"
              outlined
              label="Print"
              onClick={() => setPrinting(true)}
              disabled={!detail || detail.error}
            />
          </div>
        </div>
      </Dialog>
      {printing &&
        detail &&
        createPortal(
          <div className={classes.Print}>
            <h2 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>{title}</h2>
            <Tables d={detail} off={off} opened="all" wh={Number(systemId) >= 31000000} full={!suit} />
          </div>,
          document.body,
        )}
    </>
  );
};
