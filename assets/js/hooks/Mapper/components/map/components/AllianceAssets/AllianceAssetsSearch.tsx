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
import classes from './AllianceAssetsDetail.module.scss';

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
  system_id: string | null;
  system: string | null;
  inside: string | null;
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

export const AllianceAssetsSearch = () => {
  const opened = useOpenQuery();
  const {
    outCommand,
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

  // opened from a system's menu: AND + "in <that system>" ready in the second box
  useEffect(() => {
    if (opened === null) return;
    setQ(opened.q);
    setOp('and');
    setQ2(opened.sys ? inSystem(opened.sys) : '');
  }, [opened]);
  const sys = opened?.sys ?? null;
  // the second box holds exactly "in <system>" = that system itself, anything else = words
  const sysChosen = !!sys && q2.trim().toLowerCase() === inSystem(sys).toLowerCase();
  const words = q.trim();
  const words2 = sysChosen ? '' : q2.trim();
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
      {found > 0 && (
        <span className={clsx(classes.TitleValue, valClass(total))}>
          Total value: {Math.round(total).toLocaleString('en-US')} ISK
        </span>
      )}
    </span>
  );

  return (
    <Dialog
      header={header}
      visible
      onHide={closeAssetsSearch}
      modal={false}
      draggable
      resizable
      appendTo={document.body}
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
      <div className={classes.Body} style={{ minHeight: 90 }}>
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
              value={q2}
              onChange={e => setQ2(e.target.value)}
              placeholder="Part of a name…"
              style={{ ...goldBox, width: 250, paddingRight: sys ? 30 : undefined }}
              data-al-tip={
                sys
                  ? `"${inSystem(sys)}": only what is in ${sys.name} itself\n<g>Or type other words, like the first box</g>`
                  : 'A second set of words, like the first box'
              }
            />
            {sys && (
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
                data-al-tip={`Choose "${inSystem(sys)}"`}
              >
                <span className="pi pi-chevron-down" style={{ fontSize: 12 }} />
              </button>
            )}
            {sys && pickOpen && (
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '100%',
                  marginTop: 2,
                  zIndex: 5,
                  borderRadius: 4,
                  cursor: 'pointer',
                  padding: '6px 10px',
                  ...goldBox,
                }}
                onMouseDown={e => {
                  e.preventDefault();
                  setQ2(inSystem(sys));
                  setPickOpen(false);
                }}
              >
                {inSystem(sys)}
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
            None of your characters has &quot;Access to character assets&quot; - add them again on the Characters page
            with that tick box ticked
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
                    <td className={classes.Num}>{h.qty.toLocaleString('en-US')}</td>
                    <td className={clsx(classes.Num, valClass(h.value))}>{iskShort(h.value)}</td>
                    <td>{h.character}</td>
                    <td>{placeText(h)}</td>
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
  );
};
