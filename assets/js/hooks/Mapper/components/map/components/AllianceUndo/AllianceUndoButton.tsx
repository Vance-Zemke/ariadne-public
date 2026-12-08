// Alliance Map theme — the ↶ Undo / ↷ Redo buttons at the top of the map, plus
// Ctrl+Z (undo) and Ctrl+Y / Ctrl+Shift+Z (redo).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useToast } from '@/hooks/Mapper/ToastProvider';
import { getSystemById } from '@/hooks/Mapper/helpers/getSystemById';
import { runRedo, runUndo, StepDone, UndoEntry, useUndoLists } from './allianceUndoStore';
import { isUndoRestoredPair, setUndoMapState } from './allianceUndoMap';
import { AllianceRegionMapButton } from '../AllianceRegionMap/AllianceRegionMapButton'; // bug 24
import { AllianceSoundToggle } from '../../AllianceSoundToggle';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { backToMyMapZoom, useMapZoomPercent, useMyMapZoom } from '../AllianceZoom/AllianceZoom';

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLInputElement ||
  t instanceof HTMLTextAreaElement ||
  t instanceof HTMLSelectElement ||
  (t instanceof HTMLElement && t.isContentEditable);

const BTN = 'flex items-center gap-1.5 h-7 px-2.5 border border-stone-600 bg-stone-900/80 text-stone-200 text-[13px] ';
const ON = 'hover:bg-stone-800 cursor-pointer';
const OFF = 'opacity-40 cursor-default';

export const AllianceUndoButton = () => {
  const lists = useUndoLists();
  const { show } = useToast();
  const {
    data: { systems, connections, linkSignatureToSystem },
    update,
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  // the Map zoom slider only exists on the Alliance themes, so its reset button does too
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  const zoomPct = useMapZoomPercent();
  const myZoom = useMyMapZoom();
  const zoomOff = zoomPct === myZoom;

  // Wanderer's "select signature to link" window pops up when a connection is added; for connections
  // Undo is putting back it is not wanted (Undo links their signatures itself), so close it straight away
  useEffect(() => {
    const l = linkSignatureToSystem;
    if (l && isUndoRestoredPair(l.solar_system_source, l.solar_system_target))
      update({ linkSignatureToSystem: null }, true);
  }, [linkSignatureToSystem, update]);

  const systemsRef = useRef(systems);
  systemsRef.current = systems;

  // map undo reads "how it was before" from here, and waits on it to see its own changes arrive
  useLayoutEffect(() => setUndoMapState(systems, connections), [systems, connections]);

  const describe = useCallback((e: UndoEntry) => {
    const s = e.systemId ? getSystemById(systemsRef.current, e.systemId) : undefined;
    const name = s ? s.temporary_name || s.name || s.system_static_info?.solar_system_name : null;
    return name ? `${e.label} in ${name}` : e.label;
  }, []);

  const report = useCallback(
    (done: StepDone | null, kind: 'undo' | 'redo') => {
      if (!done) {
        show({ severity: 'info', summary: kind === 'undo' ? 'Nothing to undo' : 'Nothing to redo', life: 2500 });
        return;
      }
      const { result, entry } = done;
      const word = kind === 'undo' ? 'Undone' : 'Redone';
      show({
        severity: result.skipped ? 'warn' : 'success',
        summary: result.skipped ? (result.applied ? `${word} in part` : 'Skipped') : word,
        detail: result.skipped ? result.message : describe(entry),
        life: result.skipped ? 6000 : 3500,
      });
    },
    [show, describe],
  );

  const doUndo = useCallback(async () => report(await runUndo(), 'undo'), [report]);
  const doRedo = useCallback(async () => report(await runRedo(), 'redo'), [report]);

  const actionsRef = useRef({ doUndo, doRedo });
  actionsRef.current = { doUndo, doRedo };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const k = event.key.toLowerCase();
      const isRedo = k === 'y' || (k === 'z' && event.shiftKey);
      const isUndo = k === 'z' && !event.shiftKey;
      if (!isRedo && !isUndo) return;
      if (isTyping(event.target)) return; // normal text undo/redo while typing
      event.preventDefault();
      // wait until every other listener has run: Wanderer's own 10-second signature undo
      // marks the event when it handles it, and then we stay out
      setTimeout(() => {
        if ((event as KeyboardEvent & { __alWandererUndo?: boolean }).__alWandererUndo) return;
        if (isRedo) actionsRef.current.doRedo();
        else actionsRef.current.doUndo();
      }, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const topUndo = lists.undo[lists.undo.length - 1];
  const topRedo = lists.redo[lists.redo.length - 1];

  // the small explainer (16 Oct 2026): what Undo covers, how Redo behaves, and what is left out
  const ABOUT =
    "\n<g>Ctrl+Z works too</g>\n<g>Your own last 30 changes in this tab. Not rally pings, bubbles or 'eyes'.</g>";
  const undoTip = topUndo ? `Undo: ${describe(topUndo)}${ABOUT}` : `Nothing to undo${ABOUT}`;
  const redoTip = topRedo ? `Redo: ${describe(topRedo)}\n<g>Ctrl+Y works too</g>` : 'Nothing to redo';

  // 5 Dec 2026: with little room (browser zoom 100%, many characters) the row ran under "Follow character" in the
  // top bar: the row moves left by as much as it would overlap; it also follows "Interface size"
  const rowRef = useRef<HTMLDivElement>(null);
  const shiftRef = useRef(0);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const calc = () => {
      const el = rowRef.current;
      if (!el) return;
      const f = document.querySelector('[data-al-follow]');
      const last = el.querySelector('[data-al-row-end]') ?? el;
      const right = last.getBoundingClientRect().right + shiftRef.current;
      const s = f ? Math.max(0, Math.round(right - (f.getBoundingClientRect().left - 12))) : 0;
      if (s !== shiftRef.current) {
        shiftRef.current = s;
        setShift(s);
      }
    };
    calc();
    const t = setInterval(calc, 1000);
    window.addEventListener('resize', calc);
    return () => {
      clearInterval(t);
      window.removeEventListener('resize', calc);
    };
  }, []);

  return (
    <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[50] pointer-events-auto" style={{ marginLeft: -shift }}>
      <div ref={rowRef} className="relative flex">
        {/* 8 Dec 2026: "Sounds", one system's width to the left of "Region map"; placed outside the row's own
            width, so the row's buttons stay where they are */}
        <span className="absolute right-full top-0 mr-[110px]">
          <AllianceSoundToggle place="row" />
        </span>
        <AllianceRegionMapButton /> {/* bug 24: "Region map" button, left of Undo, Alliance themes only */}
        <button
          type="button"
          aria-disabled={!topUndo}
          data-al-tip={undoTip}
          onClick={doUndo}
          className={BTN + 'rounded-l ' + (topUndo ? ON : OFF)}
        >
          <i className="pi pi-undo text-[12px]" />
          <span>Undo</span>
          {lists.undo.length > 0 && <span className="text-stone-400">{lists.undo.length}</span>}
        </button>
        <button
          type="button"
          aria-disabled={!topRedo}
          data-al-tip={redoTip}
          onClick={doRedo}
          className={BTN + 'rounded-r border-l-0 ' + (topRedo ? ON : OFF)}
        >
          <i className="pi pi-undo text-[12px] -scale-x-100" />
          <span>Redo</span>
          {lists.redo.length > 0 && <span className="text-stone-400">{lists.redo.length}</span>}
        </button>
        {isAlliance && (
          // hangs to the right of the row without taking room in it, so the other buttons stay where they were
          <button
            type="button"
            aria-disabled={zoomOff}
            data-al-row-end
            data-al-tip={`Map zoom back to ${myZoom}%`}
            onClick={backToMyMapZoom}
            style={{
              position: 'absolute',
              left: 'calc(100% + 16px)',
              top: 0,
              borderColor: zoomOff ? undefined : '#4ade80', // bright green border while it has something to do
            }}
            className={BTN + 'rounded whitespace-nowrap ' + (zoomOff ? OFF : ON)}
          >
            <i className="pi pi-search-minus text-[12px]" />
            <span>Reset zoom</span>
          </button>
        )}
      </div>
    </div>
  );
};
