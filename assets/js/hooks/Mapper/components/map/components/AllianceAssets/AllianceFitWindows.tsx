// Alliance Map theme — the small "See fit" windows (5 Dec 2026), in a file of their own since 6 Dec 2026 so the
// "Full Asset Details" window and the "Search your assets" window open the same ones.
import { CSSProperties, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Dialog } from 'primereact/dialog';
import { iskShort, iskTier } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceAssets';
import { DetailHull, hullLabel } from './allianceAssetsDetailStore';
import { pinDialog } from './alliancePinDialog';
import classes from './AllianceAssetsDetail.module.scss';

// 13 Nov 2026: the value is shown on every row and heading too (not only on hover)
export const isk = (v: number) => (
  <span className={iskTier(v) === 'b' ? classes.ValB : iskTier(v) === 'm' ? classes.ValM : undefined}>
    {iskShort(v)}
  </span>
);

// 5 Dec 2026: every row of a fit window starts with a small square. A module's kind gives it the colour of EVE's
// own little tag (tech 2: an orange corner); everything else has a plain dark one. The words stay one grey.
const META_CLASS: Record<string, string> = {
  t2: classes.MetaT2,
  storyline: classes.MetaFaction,
  faction: classes.MetaFaction,
  deadspace: classes.MetaDeadspace,
  officer: classes.MetaOfficer,
  abyssal: classes.MetaAbyssal,
};
// the rollover of a coloured square: what kind of module it is
const META_NAME: Record<string, string> = {
  t2: 'Tech 2',
  storyline: 'Storyline',
  faction: 'Faction',
  deadspace: 'Deadspace',
  officer: 'Officer',
  abyssal: 'Abyssal',
};

// how far forward the window in front is (PrimeReact gives every window it opens a higher number than the last, so
// it is not a fixed number): the fit windows are placed in front of that
const baseZ = () => {
  let top = 0;
  document.querySelectorAll('.p-dialog-mask').forEach(el => {
    if (el.classList.contains(classes.FitMask)) return;
    const z = parseInt(getComputedStyle(el).zIndex, 10);
    if (!isNaN(z) && z > top) top = z;
  });
  return top || 1200;
};

// seeFit(ship) opens that ship's fit window; windows = the open ones, to be drawn by the window that uses this;
// closeAll() closes them (when the window that opened them closes)
export const useFitWindows = () => {
  // 5 Dec 2026 "Copy fit": the ship whose fit was copied last gets a tick beside its button for 2 seconds
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  // 5 Dec 2026 "See fit": each ship's fit opens in its own small window, so two fits can be compared. slot = the
  // place a window opens at (each new one a little down and to the right of the last); a closed window frees its slot
  // z = how far to the front it is: a new window, and one that is clicked or dragged, goes in front of the others
  const [fits, setFits] = useState<{ h: DetailHull; slot: number; z: number }[]>([]);
  const frontZ = (list: { z: number }[]) => list.reduce((m, f) => Math.max(m, f.z), 0) + 1;
  const toFront = (id: string) =>
    setFits(old => {
      const top = frontZ(old) - 1;
      return old.some(f => f.h.id === id && f.z < top) ? old.map(f => (f.h.id === id ? { ...f, z: top + 1 } : f)) : old;
    });
  const seeFit = (h: DetailHull) => {
    if (fits.some(f => f.h.id === h.id)) return toFront(h.id);
    setFits(old => {
      if (old.some(f => f.h.id === h.id)) return old;
      let slot = 0;
      while (old.some(f => f.slot === slot)) slot++;
      return [...old, { h, slot, z: frontZ(old) }];
    });
  };
  const copyFit = (h: DetailHull) => {
    navigator.clipboard
      ?.writeText(h.fit ?? '')
      .then(() => setCopied(h.id))
      .catch(() => setCopied(null));
  };

  const windows = (
    <>
      {fits.map(({ h: f, slot, z }) => (
        <Dialog
          key={f.id}
          maskStyle={{ '--al-fit-z': baseZ() + z } as CSSProperties}
          onClick={() => toFront(f.id)}
          onDragStart={() => toFront(f.id)}
          header={`${hullLabel(f)}${f.owner ? `, ${f.owner}` : ''}`}
          visible
          onHide={() => setFits(old => old.filter(x => x.h.id !== f.id))}
          modal={false}
          draggable
          onResizeStart={pinDialog}
          position="top"
          appendTo={document.body}
          className={clsx(classes.FitWin, classes.GrowWin, {
            [classes.FitDark]: !!document.querySelector('.alliance-dark-theme'),
          })}
          maskClassName={clsx(classes.FitMask, classes[`FitMask${slot % 6}`])}
          style={{ width: 'calc(460px * var(--al-ui-zoom, 1))', maxWidth: '96vw' }}
          contentStyle={{
            maxHeight: 'calc(60vh / var(--al-ui-zoom, 1))',
            overflowY: 'auto',
            zoom: 'var(--al-ui-zoom, 1)',
            fontSize: '16px',
          }}
        >
          <div className={classes.FitBox}>
            <span className={classes.CopyCell}>
              <button
                type="button"
                className={classes.CopyFit}
                data-al-tip={"Copies this fit for pyfa or EVE's fitting window\n<g>From the last assets read</g>"}
                onClick={() => copyFit(f)}
              >
                Copy fit
              </button>
              <span className={classes.Copied} style={{ visibility: copied === f.id ? 'visible' : 'hidden' }}>
                Copied
              </span>
            </span>
            <div className={classes.FitTotal}>
              <span>Total value (hull, fit and cargo)</span>
              <span className={classes.Num}>{isk(f.value)}</span>
            </div>
            {f.fit_rows ? (
              f.fit_rows.map((rows, i) => (
                <div key={i} className={classes.FitSec}>
                  {rows.map((r, j) => (
                    <div key={j} className={classes.FitRow}>
                      <span>
                        <span
                          className={clsx(classes.MetaTag, r.m ? META_CLASS[r.m] : undefined)}
                          data-al-tip={r.m ? META_NAME[r.m] : undefined}
                        />
                        {r.n}
                      </span>
                      <span className={classes.Num}>{isk(r.v)}</span>
                    </div>
                  ))}
                </div>
              ))
            ) : (
              <pre className={classes.FitText}>{f.fit}</pre>
            )}
          </div>
        </Dialog>
      ))}
    </>
  );

  const closeAll = () => setFits(old => (old.length ? [] : old));

  return { seeFit, windows, closeAll };
};
