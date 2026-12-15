// Alliance Map theme — bug 150 (13 Nov 2026): the "Search assets" window. Part of an item name, searched in your OWN
// characters' assets only (also what is fitted to a ship, in a cargo hold or in a container). Opened from a system's
// right-click menu on either map. One row per item, grouped by system, then by character. Click a row = that system
// on the region map, like its own search box.
// bug 163 (16 Nov 2026): a second box with AND / OR / NOT between the two. Both boxes look in everything a row
// shows. Opened from a system, the second box starts as "in <that system>" = only that system itself (not the
// word); typing anything else there makes it a normal word search, and its drop-down offers the system again.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import clsx from 'clsx';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types';
import { iskShort, iskTier } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceAssets';
import { openRegionMapPicked } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceRegionStore';
import { homeNameOf, isAllianceHome } from '@/hooks/Mapper/components/map/allianceHome';
import classes from './AllianceAssetsDetail.module.scss';
import { DetailHull } from './allianceAssetsDetailStore';
import { useFitWindows } from './AllianceFitWindows';
import { pinDialog } from './alliancePinDialog';
import { useStationRouteMenu } from './allianceStationMenu';

// an open search (null = closed): the first box's words + the system it was opened from; per tab, outside React so
// it survives the region map being rebuilt. A new object each time, so opening it again starts afresh.
type SearchSystem = { id: string; name: string };
type OpenSearch = { q: string; sys: SearchSystem | null };
let openQuery: OpenSearch | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach(f => f());
export const openAssetsSearch = (query: string, sys: SearchSystem | null = null) => {
  openQuery = { q: query, sys };
  tell();
};
const closeAssetsSearch = () => {
  openQuery = null;
  tell();
};
const useOpenQuery = () =>
  useSyncExternalStore(
    f => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => openQuery,
  );

// what the server sends back (search_alliance_assets); value = ISK (EVE's average price)
export type AssetHit = {
  item: string;
  qty: number;
  value: number;
  character: string;
  place: string | null;
  kind: 'station' | 'structure' | 'space' | 'other';
  // 7 Dec 2026: the station's or structure's own number (right-click it for routes)
  place_id?: string | null;
  system_id: string | null;
  system: string | null;
  inside: string | null;
  // 6 Dec 2026: an assembled ship's row: the ship with its full value (hull, fit and cargo) and its fit
  ship?: DetailHull | null;
};
type SearchReply = {
  rows: AssetHit[];
  more: number;
  pending?: number;
  characters?: number;
  error?: boolean;
  // 16 Nov 2026: of EVERY row found, also those over the 500 shown ("none" = no system)
  total?: number;
  sys_totals?: Record<string, number>;
  // how many items (the "How many" column added up), of every row found
  total_qty?: number;
  sys_qty?: Record<string, number>;
};

const placeText = (h: AssetHit) =>
  h.kind === 'space'
    ? 'In space'
    : h.kind === 'other'
      ? 'Elsewhere (asset safety, deliveries…)'
      : (h.place ?? 'Unknown place');
// 7 Dec 2026: a station or structure with a known system can be the end of a route
const routable = (h: AssetHit) =>
  (h.kind === 'station' || h.kind === 'structure') && !!h.place_id && !!h.system_id && !!h.place;
// only k-space systems have a region map
const onRegionMap = (id: string | null) => !!id && Number(id) < 31000000;
const valClass = (v: number) => (iskTier(v) === 'b' ? classes.ValB : iskTier(v) === 'm' ? classes.ValM : '');
type Op = 'and' | 'or' | 'not';
const OPS: { label: string; value: Op }[] = [
  { label: 'AND', value: 'and' },
  { label: 'OR', value: 'or' },
  { label: 'NOT', value: 'not' },
];
// what the second box shows for "only this system itself"
const inSystem = (sys: SearchSystem) => `in ${sys.name}`;
// 6 Dec 2026: kinds of thing the second box's drop-down offers; they work typed in either box too, also beside words
// any of EVE's own category names works when typed (<subsystem>, <drone>, <charge>...)
const KINDS = ['<ship>', '<module>', '<implant>', '<blueprint>'];
// the drop-down's last row: puts <> into the box with the typing mark between the two, to be filled in
const ANY_KIND = '<any category here>';

export const AllianceAssetsSearch = () => {
  const opened = useOpenQuery();
  const {
    outCommand,
    data: { systems },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const dark = interfaceSettings.theme === AvailableThemes.allianceDark;
  const [q, setQ] = useState('');
  const [op, setOp] = useState<Op>('and');
  const [q2, setQ2] = useState('');
  const [pickOpen, setPickOpen] = useState(false); // the second box's own small drop-down
  const [reply, setReply] = useState<SearchReply | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const box2 = useRef<HTMLInputElement>(null);
  // 6 Dec 2026 "See fit" on a ship's row: the same small fit windows as "Full Asset Details"
  const { seeFit, windows: fitWindows, closeAll: closeFits } = useFitWindows();
  const stationMenu = useStationRouteMenu();
  useEffect(() => {
    if (opened === null) closeFits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  // opened from a system's menu: AND + "in <that system>" ready in the second box
  useEffect(() => {
    if (opened === null) return;
    setQ(opened.q);
    setOp('and');
    setQ2(opened.sys ? (placesRef.current.find(p => p.id === opened.sys!.id)?.label ?? inSystem(opened.sys)) : '');
  }, [opened]);
  // 6 Dec 2026: the systems the second box's drop-down offers: the one the window was opened from, then every Home
  // on the map, a Home with its Home Name in front (e.g. "in NAME J123456")
  const homes = (systems ?? [])
    .filter(s => isAllianceHome(s.labels, s.status))
    .map(s => {
      const name = s.system_static_info?.solar_system_name ?? s.name ?? '';
      return { id: String(s.id), name, label: `in ${homeNameOf(s.labels)} ${name}`.replace(/\s+/g, ' ') };
    });
  const from = opened?.sys ?? null;
  const places = [
    ...(from ? [homes.find(h => h.id === from.id) ?? { id: from.id, name: from.name, label: inSystem(from) }] : []),
    ...homes.filter(h => h.id !== from?.id),
  ];
  const placesRef = useRef(places);
  placesRef.current = places;
  // the second box holds exactly one of those = that system itself, anything else = words
  const sys = places.find(p => p.label.toLowerCase() === q2.trim().toLowerCase()) ?? null;
  const sysChosen = !!sys;
  const words = q.trim();
  // an empty <> (not filled in yet) counts as an empty box
  const words2 = sysChosen || q2.trim() === '<>' ? '' : q2.trim();
  const sysId = sysChosen ? sys!.id : '';
  const enough = words.length >= 2 || words2.length >= 2 || sysChosen;

  // ask the server (0.4 s after the last key); while characters are still being read from EVE, ask again
  useEffect(() => {
    if (opened === null) return;
    const me = ++run.current;
    if (!enough) {
      setReply(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        for (let n = 0; n < 40; n++) {
          const r = (await outCommand({
            type: OutCommand.searchAllianceAssets,
            data: { query: words, query2: words2, op, system_id: sysId || null },
          })) as SearchReply | undefined;
          if (me !== run.current) return;
          setReply(r ?? { rows: [], more: 0, error: true });
          if (!r?.pending) break;
          await new Promise(res => setTimeout(res, 4000));
          if (me !== run.current) return;
        }
      } catch {
        if (me === run.current) setReply({ rows: [], more: 0, error: true });
      } finally {
        if (me === run.current) setBusy(false);
      }
    }, 400);
    return () => {
      clearTimeout(t);
      run.current++;
    };
  }, [words, words2, op, sysId, enough, opened, outCommand]);

  if (opened === null) return null;

  const goldBox = {
    border: `2px solid ${dark ? '#fbbf24' : '#b7791f'}`,
    background: dark ? '#2e2408' : '#fef3c7',
    color: dark ? '#fde68a' : '#1f2328',
  };

  // the server sends the rows already in order: same system together
  const groups: { id: string | null; name: string; value: number; qty: number; rows: AssetHit[] }[] = [];
  for (const h of reply?.rows ?? []) {
    const last = groups[groups.length - 1];
    if (last && last.id === h.system_id) {
      last.rows.push(h);
      last.value += h.value;
      last.qty += h.qty;
    } else groups.push({ id: h.system_id, name: h.system ?? 'No system', value: h.value, qty: h.qty, rows: [h] });
  }
  for (const g of groups) {
    g.value = reply?.sys_totals?.[g.id ?? 'none'] ?? g.value;
    g.qty = reply?.sys_qty?.[g.id ?? 'none'] ?? g.qty;
  }
  const items = reply?.total_qty ?? groups.reduce((t, g) => t + g.qty, 0);
  const total = reply?.total ?? groups.reduce((t, g) => t + g.value, 0);
  const found = reply?.rows.length ?? 0;

  const header = (
    <span className={classes.Title}>
      <span>Search your assets</span>
      {/* 6 Dec 2026: opened from a system, it is easy to think only that system is searched */}
      {!sysChosen && <span className={classes.Note}>Searching whole universe</span>}
      {found > 0 && (
        <span className={clsx(classes.TitleValue, valClass(total))}>
          Total value: {Math.round(total).toLocaleString('en-US')} ISK
        </span>
      )}
    </span>
  );

  return (
    <>
      <Dialog
        header={header}
        visible
        onHide={closeAssetsSearch}
        modal={false}
        draggable
        resizable
        onResizeStart={pinDialog}
        appendTo={document.body}
        className={classes.GrowWin}
        // 16 Nov 2026: the top stays put while the list grows or shrinks
        position="top"
        // a grey border, so the window doesn't blend into the dark map (was dark orange until 4 Dec 2026)
        style={{
          width: 'calc(960px * var(--al-ui-zoom, 1))',
          maxWidth: '96vw',
          border: `2px solid ${dark ? '#7d8997' : '#6b6b6b'}`,
          borderRadius: 8,
          marginTop: '8vh',
        }}
        contentStyle={{
          maxHeight: 'calc(70vh / var(--al-ui-zoom, 1))',
          overflowY: 'auto',
          zoom: 'var(--al-ui-zoom, 1)',
          fontSize: '16px',
        }}
      >
        {/* at least as tall as the second box's drop-down list (each line about 30 px), so a short result does not cut it off */}
        <div className={classes.Body} style={{ minHeight: 70 + (places.length + KINDS.length + 1) * 30 }}>
          <div className="flex items-center gap-3" style={{ marginBottom: 8 }}>
            <InputText
              autoFocus
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Part of a name…"
              // gold (the window sits outside the map's theme box)
              style={{ ...goldBox, width: 230 }}
              data-al-tip={
                'Type at least 2 letters of a name\n<g>Searches items, ship and container names, systems, stations and characters</g>\n<g>Your own characters only</g>'
              }
            />
            <Dropdown
              value={op}
              options={OPS}
              onChange={e => setOp(e.value)}
              appendTo={document.body}
              style={{ width: 112 }}
              data-al-tip={
                'AND = rows that match both boxes\nOR = rows that match either box\nNOT = rows that match the first box but not the second'
              }
            />
            {/* our own small drop-down: PrimeReact's editable one lost the typed words when the list was redrawn */}
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              <InputText
                ref={box2}
                value={q2}
                onChange={e => setQ2(e.target.value)}
                placeholder="Part of a name…"
                style={{ ...goldBox, width: 250, paddingRight: 30 }}
                data-al-tip={
                  places.length
                    ? `A system from the list: only what is in that system itself\n<ship>, <module>, <implant>, <blueprint>: only that kind of thing\n<g>Any EVE category works when typed, e.g. <subsystem>, <drone></g>\n<g>Or type other words, like the first box</g>`
                    : '<ship>, <module>, <implant>, <blueprint>: only that kind of thing\n<g>Any EVE category works when typed, e.g. <subsystem>, <drone></g>\n<g>Or type other words, like the first box</g>'
                }
              />
              {
                <button
                  type="button"
                  onClick={() => setPickOpen(v => !v)}
                  onBlur={() => setTimeout(() => setPickOpen(false), 150)}
                  style={{
                    position: 'absolute',
                    right: 4,
                    top: 0,
                    bottom: 0,
                    width: 24,
                    color: dark ? '#fde68a' : '#1f2328',
                  }}
                >
                  <span className="pi pi-chevron-down" style={{ fontSize: 12 }} />
                </button>
              }
              {pickOpen && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: '100%',
                    marginTop: 2,
                    zIndex: 5,
                    borderRadius: 4,
                    ...goldBox,
                  }}
                >
                  {[...places.map(p => p.label), ...KINDS, ANY_KIND].map(o => (
                    <div
                      key={o}
                      className={classes.Clickable}
                      style={{ cursor: 'pointer', padding: '5px 10px' }}
                      onMouseDown={e => {
                        e.preventDefault();
                        setQ2(o === ANY_KIND ? '<>' : o);
                        setPickOpen(false);
                        if (o === ANY_KIND)
                          setTimeout(() => {
                            box2.current?.focus();
                            box2.current?.setSelectionRange(1, 1);
                          }, 0);
                      }}
                    >
                      {o}
                    </div>
                  ))}
                </div>
              )}
            </span>
            {!!q2 && (
              <button
                type="button"
                onClick={() => setQ2('')}
                style={{ color: dark ? '#fde68a' : '#1f2328', fontSize: 16, lineHeight: 1, marginLeft: -6 }}
                data-al-tip="Empty the second box"
              >
                ×
              </button>
            )}
            {busy && <span className={classes.Note}>Searching…</span>}
            {!busy && reply && !reply.error && (
              <span className={classes.Note}>
                {`${items.toLocaleString('en-US')} item${items === 1 ? '' : 's'} found`}
              </span>
            )}
          </div>
          {!!reply?.pending && (
            <div className={classes.Note} style={{ color: '#dc2626', opacity: 1 }}>
              Still reading {reply.pending} character{reply.pending === 1 ? '' : 's'} from EVE - more results may appear
            </div>
          )}
          {reply?.error && <div style={{ color: '#dc2626' }}>Could not search - please try again</div>}
          {!enough && <div className={classes.Note}>Type at least 2 letters</div>}
          {reply && !reply.error && !reply.pending && reply.characters === 0 && (
            <div className={classes.Note}>
              None of your characters has &quot;Permission to read character assets&quot; - add them again on the
              Characters page with that tick box ticked
            </div>
          )}
          {reply && !reply.error && !busy && !reply.pending && found === 0 && !!reply.characters && (
            <div className={classes.Note}>Nothing found</div>
          )}
          {groups.map(g => (
            <div key={g.id ?? 'none'} className={classes.Group}>
              <div
                className={clsx(classes.GroupHead, onRegionMap(g.id) && classes.Clickable)}
                onClick={() => onRegionMap(g.id) && openRegionMapPicked(g.id!)}
                data-al-tip={onRegionMap(g.id) ? `Shows ${g.name} on the region map` : undefined}
              >
                <span className={classes.GroupName}>{g.name}</span>
                <span className={classes.Num} style={{ marginLeft: 'auto' }}>
                  {g.qty.toLocaleString('en-US')} item{g.qty === 1 ? '' : 's'},{' '}
                  <span className={valClass(g.value)}>{iskShort(g.value)} ISK</span>
                </span>
              </div>
              <table className={classes.Table}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Fit</th>
                    <th className={classes.Num}>How many</th>
                    <th className={classes.Num}>Value</th>
                    <th>Character</th>
                    <th>Station / structure</th>
                    <th>Inside</th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((h, i) => (
                    <tr
                      key={i}
                      className={clsx(onRegionMap(h.system_id) && classes.Clickable)}
                      onClick={() => onRegionMap(h.system_id) && openRegionMapPicked(h.system_id!)}
                    >
                      <td>{h.item}</td>
                      <td>
                        {h.ship && (
                          <button
                            type="button"
                            className={classes.CopyFit}
                            disabled={!h.ship.fit}
                            data-al-tip={h.ship.fit}
                            onClick={e => {
                              e.stopPropagation();
                              seeFit(h.ship!);
                            }}
                          >
                            See fit
                          </button>
                        )}
                      </td>
                      <td className={classes.Num}>{h.qty.toLocaleString('en-US')}</td>
                      <td
                        className={clsx(classes.Num, valClass(h.ship ? h.ship.value : h.value))}
                        data-al-tip={h.ship ? 'Hull, fit and cargo' : undefined}
                      >
                        {iskShort(h.ship ? h.ship.value : h.value)}
                      </td>
                      <td>{h.character}</td>
                      <td
                        onContextMenu={
                          routable(h)
                            ? e => stationMenu.open(e, { sys: h.system_id!, id: h.place_id!, name: h.place! })
                            : undefined
                        }
                        data-al-tip={routable(h) ? '<g>R click for Route options</g>' : undefined}
                      >
                        {placeText(h)}
                      </td>
                      <td className={classes.Note}>{h.inside ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {!!reply?.more && (
            <div className={classes.Note} style={{ marginTop: 8 }}>
              Not everything found is listed here. Type more to narrow it down.
            </div>
          )}
        </div>
      </Dialog>
      {fitWindows}
      {stationMenu.menu}
    </>
  );
};
