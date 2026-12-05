// Alliance Map theme — bug 99 part 3 (5 Nov 2026): your own characters' assets in the wormhole map's card menu.
// Nothing is read until you click "Show assets" in the card menu (5 Nov 2026: "if they don't click it it won't
// show them") — then, for the rest of this tab, each card menu asks the server's memory. Nothing on the card itself.
import { ReactNode, useCallback, useSyncExternalStore } from 'react';
import clsx from 'clsx';
import { MenuItem } from 'primereact/menuitem';
import { PrimeIcons } from 'primereact/api';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useToast } from '@/hooks/Mapper/ToastProvider';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { CharacterTypeRaw } from '@/hooks/Mapper/types';
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import {
  AssetChar,
  AssetSpot,
  AssetSystem,
  assetsAgeText,
  assetsPerSystem,
  assetTipLines,
  chosenChars,
  iskShort,
  iskTier,
  refreshState,
  useAllianceAssets,
} from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceAssets';
import classes from './AllianceAssetsMenu.module.scss';
import { openAssetsDetail } from './allianceAssetsDetailStore';
import { openAssetsSearch } from './AllianceAssetsSearch';

const isk = (v: number) => (
  <span className={clsx({ [classes.IskB]: iskTier(v) === 'b', [classes.IskM]: iskTier(v) === 'm' })}>
    {iskShort(v)}
  </span>
);

// "Show assets" clicked in this tab (forgotten on reload)
let asked = false;
const askedSubs = new Set<() => void>();
const subscribeAsked = (f: () => void) => {
  askedSubs.add(f);
  return () => {
    askedSubs.delete(f);
  };
};
const getAsked = () => asked;
// bug 112 (6 Nov 2026): after the red "reading" row, open the next side menu by itself so you see where to go.
// 7 Nov 2026 (feedback: it went back to plain "Show assets info" and nothing opened): no longer waits for every character
// to be read (the screen updating while several characters were read could cancel it). Instead the page is watched
// and as soon as the "Show assets info ▸" row appears the side menu is opened once (PrimeReact opens a side menu on
// mouse-enter, so a mouseover is sent to that row). Stops when the menu is closed, or after 3 minutes.
const openSideMenuWhenShown = () => {
  const started = Date.now();
  let done = false;
  const rootRow = () => document.querySelector('[data-al-assets-root]')?.closest('.p-menuitem-content') ?? null;
  const stop = () => {
    done = true;
    obs.disconnect();
  };
  const check = () => {
    if (done) return;
    if (!document.querySelector('.p-contextmenu') || Date.now() - started > 180000) return stop();
    if (!rootRow()) return;
    stop();
    // a short wait so the menu has finished drawing; the row is looked up again in case it was redrawn
    setTimeout(() => {
      const el = rootRow();
      if (el && !el.parentElement?.classList.contains('p-menuitem-active'))
        el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    }, 120);
  };
  const obs = new MutationObserver(check);
  obs.observe(document.body, { childList: true, subtree: true });
  setTimeout(check, 0);
  setTimeout(() => !done && stop(), 180000);
};
const askNow = () => {
  asked = true;
  askedSubs.forEach(f => f());
  openSideMenuWhenShown();
};

type RowOpts = {
  tip?: string;
  arrow?: boolean;
  dim?: boolean;
  icon?: string;
  reading?: boolean;
  onClick?: () => void; // keeps the menu open (the row then turns into "reading from EVE…")
  root?: boolean; // the "Show assets info ▸" row (found again to open its side menu by itself)
  go?: () => void; // 5 Dec 2026: a click on the row does this and closes the menu
  green?: boolean; // the whole row is filled green
};
// one menu row drawn by us (coloured numbers + our hover box), with Wanderer's normal menu row look
const row = (content: ReactNode, o: RowOpts = {}) => ({
  className: o.dim ? classes.RowDim : undefined,
  template: () => (
    <a
      className={clsx('p-menuitem-link flex items-center gap-[6px] w-full', classes.Link, {
        [classes.Dim]: o.dim,
        [classes.Reading]: o.reading,
        [classes.Full]: o.green,
      })}
      data-al-tip={o.tip}
      data-al-assets-root={o.root ? '' : undefined}
      onClick={
        o.go
          ? () => o.go?.()
          : o.onClick
            ? e => {
                e.stopPropagation();
                o.onClick?.();
              }
            : o.arrow
              ? // bug 119 (7 Nov 2026): a second click on a row with a side menu no longer closes it (the
                // menu opens it on mouse-over; PrimeReact's own click would toggle it shut)
                e => e.stopPropagation()
              : undefined
      }
    >
      {o.icon && <span className={clsx('min-w-[20px]', o.icon)} />}
      <span className="whitespace-nowrap">{content}</span>
      {o.arrow && <span className={clsx('pi pi-angle-right ml-auto pl-3', classes.Arrow)} />}
    </a>
  ),
});

const isWh = (systemId: string) => Number(systemId) >= 31000000;

// bug 112: "1,250,000 m³"
const m3 = (v: number) => `${Math.round(v).toLocaleString('en-US')} m³`;

// 5 Dec 2026: "Value by character (summary)" and "Full Assets" — the same rows on the wormhole map and the
// region map (the region map adds its own place rows)
export const assetsInfoItems = (
  systemId: string,
  here: AssetSystem,
  withPerm: AssetChar[],
  noPerm: AssetChar[],
  places: MenuItem[],
): MenuItem[] => {
  // each character with something here, richest first; hover = that character's breakdown (all ship names)
  const charRows: MenuItem[] = withPerm
    .map(c => ({ c, s: assetsPerSystem([c] as AssetChar[]).get(systemId) }))
    .filter(x => x.s)
    .sort((a, b) => (b.s?.total ?? 0) - (a.s?.total ?? 0))
    .map(({ c, s }) =>
      row(
        <>
          <span className={classes.Char}>{c.name}</span> — {isk(s!.total)}
        </>,
        { tip: assetTipLines(s, c.name, true).join('\n') },
      ),
    );

  // bug 112 (6 Nov 2026): total volume here, split into assembled ships and everything else
  const volTip = [
    'Volume leaves out shuttles and capsules',
    '<g>And anything fitted to or inside an assembled ship</g>',
    ...(here.volume_missing ? [`<r>${here.volume_missing} item stacks left out: EVE gave no volume</r>`] : []),
  ].join('\n');
  // 5 Dec 2026: the two windows first ("Full Asset Details", and "Suitcasing" for a wormhole system; a click
  // closes the menu), the short volume summary under them
  const volumeRows: MenuItem[] = [
    row('Full Asset Details', {
      go: () => openAssetsDetail(systemId, 'full'),
    }),
    // "Suitcasing" only for wormhole systems (ids from 31000000)
    ...(Number(systemId) >= 31000000
      ? [
          row('Suitcasing', {
            go: () => openAssetsDetail(systemId, 'suitcase'),
          }),
        ]
      : []),
    { separator: true },
    // 5 Dec 2026: the three summary rows are dim, so they do not look like things to click
    row(<>Total volume — {m3(here.ships_volume + here.other_volume)}</>, { tip: volTip, dim: true }),
    row(<>Assembled/Unpackaged ships — {m3(here.ships_volume)}</>, { tip: volTip, dim: true }),
    row(<>Everything else (packaged ships + all other items) — {m3(here.other_volume)}</>, {
      tip: volTip,
      dim: true,
    }),
  ];

  const permNames = noPerm.map(c => c.name).join(', ');
  const noPermRow: MenuItem[] = noPerm.length
    ? [
        {
          ...row(`${noPerm.length} character${noPerm.length === 1 ? '' : 's'} without asset permission`, {
            dim: true,
            tip: `${permNames}\n<g>Tick "Access to character assets" when adding a character on the Characters page</g>`,
          }),
        },
      ]
    : [];

  return [
    {
      ...row('Value by character (summary)', { arrow: true }),
      items: [
        row(<>All characters — {isk(here.total)}</>, { tip: assetTipLines(here, 'All characters').join('\n') }),
        ...charRows,
        ...noPermRow,
        { separator: true },
        ...places,
      ],
    },
    // 5 Dec 2026: no "Full Assets" side menu any more, its rows sit here
    ...volumeRows,
  ];
};

export const useAllianceAssetsMenu = (systemId: string | undefined, isAlliance: boolean) => {
  const {
    outCommand,
    data: { characters, userCharacters },
  } = useMapRootState();
  const { show } = useToast();
  // asks the server each time a card menu opens (systemId is cleared when the menu closes)
  const wanted = useSyncExternalStore(subscribeAsked, getAsked);
  const { reply, pending, refresh } = useAllianceAssets(outCommand, isAlliance && wanted && !!systemId);

  const send = useCallback(
    (dest: string, label: string, list: CharacterTypeRaw[]) => async () => {
      try {
        await outCommand({
          type: OutCommand.setAutopilotWaypoint,
          data: {
            character_eve_ids: list.map(c => c.eve_id),
            add_to_beginning: false,
            clear_other_waypoints: true,
            destination_id: dest,
          },
        });
        show({
          severity: 'success',
          summary: 'Destination set in EVE',
          detail: `${label} (${list.map(c => c.name).join(', ')})`,
          life: 3000,
        });
      } catch {
        show({ severity: 'error', summary: 'Could not set the destination in EVE', life: 3000 });
      }
    },
    [outCommand, show],
  );

  return useCallback((): MenuItem[] => {
    if (!isAlliance || !systemId) return [];
    // 5 Nov 2026: ONE clickable "Show assets" row; after the red pulsing it becomes "Show assets 46b ▸"
    const one = (label: ReactNode, o: RowOpts = {}, disabled = true): MenuItem[] => [
      { ...row(label, { icon: PrimeIcons.BOX, ...o }), disabled },
    ];
    const readingRow = one('Assets: reading from EVE…', { reading: true });
    if (!wanted)
      return one(
        'Assets in this system', // 5 Dec 2026 (was "Show assets info", before 6 Nov "Show assets")
        { onClick: askNow, tip: "<g>Reads your characters' assets from EVE</g>" },
        false,
      );
    if (!reply) return readingRow;
    if (!reply.enabled) return one('Assets: not set up on this server', { dim: true });
    const wh = isWh(systemId);

    const withPerm = chosenChars(reply, '');
    const noPerm = reply.characters.filter(c => !c.permission);
    if (!withPerm.length)
      return one(
        'Assets: no character with asset permission',
        { dim: true, tip: 'Tick "Access to character assets" when adding a character on the Characters page' },
        false,
      );

    const reading = pending || withPerm.some(c => c.pending);
    const rs = refreshState(reply, '');
    const refreshRow: MenuItem =
      rs.ready.length && !reading
        ? { label: 'Refresh assets', icon: PrimeIcons.REFRESH, command: () => refresh(rs.ready) }
        : {
            label: reading ? 'Refresh assets' : `Next refresh possible at ${rs.nextText}`,
            icon: PrimeIcons.REFRESH,
            disabled: true,
          };
    const ageRow: MenuItem = {
      ...row(assetsAgeText(reply, '', pending), { dim: !reading, reading }),
      disabled: true,
    };
    // bug 163 (16 Nov 2026): the search opens with "in <this system>" ready in its second box
    const searchRow: MenuItem = {
      label: 'Assets search',
      icon: PrimeIcons.SEARCH,
      command: () =>
        openAssetsSearch('', {
          id: systemId,
          name: getSystemStaticInfo(systemId)?.solar_system_name ?? systemId,
        }),
    };
    const here = assetsPerSystem(withPerm).get(systemId);
    if (!here) {
      if (reading) return readingRow;
      // 16 Nov 2026: the search is there on every system, also one with nothing of yours in it
      return [
        {
          ...row('Assets in this system', { arrow: true, icon: PrimeIcons.BOX, root: true }),
          items: [
            searchRow,
            { separator: true },
            { ...row('Assets: none here', { dim: true }), disabled: true },
            { separator: true },
            refreshRow,
            ageRow,
          ],
        },
      ];
    }

    // places: k-space = click to set destination in EVE (the station / structure itself, so EVE takes you to its
    // undock); wormhole space = shown only (EVE can't set a wormhole system as destination)
    const own = (characters ?? []).filter(
      c => (userCharacters ?? []).includes(c.eve_id) && c.online && c.location?.solar_system_id != null,
    );
    const placeLabel = (p: AssetSpot) => (
      <>
        <span className={classes.Place}>{p.name}</span> — {isk(p.total)}
      </>
    );
    const placeRows: MenuItem[] = here.places.map(p => {
      if (wh) return row(placeLabel(p), { tip: "<g>EVE can't set a wormhole system as a destination</g>" });
      const dest = p.kind === 'station' || p.kind === 'structure' ? p.id : systemId;
      if (own.length === 0)
        return row(placeLabel(p), { tip: '<g>None of your characters are online, so no destination can be set</g>' });
      if (own.length === 1) return { ...row(placeLabel(p)), command: send(dest, p.name, own) };
      return {
        ...row(placeLabel(p), { arrow: true }),
        items: [
          { label: 'Set destination for:', disabled: true },
          ...own.map(c => ({ label: c.name, command: send(dest, p.name, [c]) })),
          { label: 'All of them', command: send(dest, p.name, own) },
        ],
      };
    });
    const placeHead: MenuItem = {
      label: wh
        ? 'Places here'
        : own.length
          ? 'Click a place to set it as your destination'
          : 'Set destination: none of your characters are online',
      disabled: true,
    };

    return [
      {
        // bug 112 (6 Nov 2026): no number on this row, so screen sharing doesn't show it on every right-click
        ...row('Assets in this system', { arrow: true, icon: PrimeIcons.BOX, root: true }),
        // bug 112 (6 Nov 2026): no numbers on this level either, so nothing "flashes up" when screen sharing
        items: [
          // bug 150 (13 Nov 2026): the search window
          searchRow,
          { separator: true },
          ...assetsInfoItems(systemId, here, withPerm, noPerm, [placeHead, ...placeRows]),
          { separator: true },
          refreshRow,
          ageRow,
        ],
      },
    ];
  }, [isAlliance, wanted, systemId, reply, pending, characters, userCharacters, send, refresh]);
};
