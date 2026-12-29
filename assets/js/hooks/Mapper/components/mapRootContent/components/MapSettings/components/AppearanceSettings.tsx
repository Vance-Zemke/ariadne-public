// Alliance Map theme — Map settings → Appearance tab.
// Sliders for box size, outline, text, line thickness, foot size and Signatures window text,
// like the Settings window of the earlier EVE Dash Map. Saved in this browser only (interface settings).
import { previewPing } from '@/hooks/Mapper/components/map/alliancePing';
import { useCallback, useMemo, useState } from 'react';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { WdButton } from '@/hooks/Mapper/components/ui-kit';
import {
  ALLIANCE_APPEARANCE_FIELDS,
  AllianceAppearanceField,
  AllianceAppearanceKey,
  resolveAllianceAppearance,
} from '@/hooks/Mapper/components/map/allianceAppearance.ts';
import { ARIADNE_VERSION } from '@/hooks/Mapper/components/map/allianceVersion.ts';
import { saveWhLight, whLightOn } from '@/hooks/Mapper/components/map/allianceWhLightMove.ts';
import {
  MAP_ZOOM_DEFAULT,
  MAP_ZOOM_MAX,
  MAP_ZOOM_MIN,
  requestMapZoom,
  resetMapZoom,
  useMapZoomPercent,
} from '@/hooks/Mapper/components/map/components/AllianceZoom/AllianceZoom.tsx';
import {
  SPEED_DEF,
  SPEED_MAX,
  SPEED_MIN,
  readAnimSpeed,
  readQuick,
  readSmooth,
  saveAnimSpeed,
  saveQuick,
  saveSmooth,
} from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceGateJump.ts';
import { getStormsOn, setStormsOn } from '@/hooks/Mapper/components/map/components/AllianceStorms/allianceStorms.ts';

export const AppearanceSettings = () => {
  const {
    storedSettings: { interfaceSettings, setInterfaceSettings },
  } = useMapRootState();

  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  // Gold headings (17 Oct 2026): much darker gold on Alliance Light so they stay readable.
  const headingClass =
    'text-[13px] uppercase tracking-wide font-bold border-b pb-0.5 mt-2 ' +
    (interfaceSettings.theme === AvailableThemes.alliance
      ? 'text-amber-800 border-amber-800/50'
      : 'text-amber-400 border-amber-700/50');
  const saved = interfaceSettings.allianceAppearance;
  const values = useMemo(() => resolveAllianceAppearance(saved), [saved]);
  const mapZoom = useMapZoomPercent(); // live map zoom in % (not saved here — Wanderer remembers it)
  // the region map's two movement settings (24 Nov 2026: moved here from the region map's top row); kept in
  // this browser under their old keys, so a value somebody already chose stays
  const [smooth, setSmoothState] = useState(readSmooth);
  const [speed, setSpeedState] = useState(readAnimSpeed);
  const setSmooth = (on: boolean | null) => {
    saveSmooth(on);
    setSmoothState(readSmooth());
  };
  // 21 Dec 2026 (trial): the region map moves as a finished picture
  const [quick, setQuickState] = useState(readQuick);
  const setQuick = (on: boolean | null) => {
    saveQuick(on);
    setQuickState(readQuick());
  };
  // 23 Dec 2026 (trial): the wormhole map does less work while it moves
  const [whLight, setWhLightState] = useState(whLightOn);
  const setWhLight = (on: boolean | null) => {
    saveWhLight(on);
    setWhLightState(whLightOn());
  };
  const setSpeed = (v: number | null) => {
    saveAnimSpeed(v);
    setSpeedState(readAnimSpeed());
  };
  const [stormsOn, setStormsState] = useState(getStormsOn);
  const setStorms = (on: boolean) => {
    setStormsOn(on);
    setStormsState(on);
  };
  const groups = useMemo(
    () => [...new Set(ALLIANCE_APPEARANCE_FIELDS.filter(f => !f.fixed && !f.options).map(f => f.group))],
    [],
  );

  // value = null puts that one setting back to its default
  const setValue = useCallback(
    (key: AllianceAppearanceKey, value: number | null) => {
      // the message sound's volume slider plays the sound at the volume it is moved to
      if (key === 'msgSoundVol' && value != null) previewPing(value);
      setInterfaceSettings(prev => {
        const next = { ...(prev.allianceAppearance ?? {}) };
        if (value === null) delete next[key];
        else next[key] = value;
        return { ...prev, allianceAppearance: next };
      });
    },
    [setInterfaceSettings],
  );

  const resetAll = useCallback(() => {
    setInterfaceSettings(prev => ({ ...prev, allianceAppearance: {} }));
    resetMapZoom(); // found 15 Oct 2026: this button never used to touch Map zoom at all
    setSmooth(null);
    setSpeed(null);
    setQuick(null);
    setWhLight(null);
    setStorms(true);
  }, [setInterfaceSettings]);

  // a small tick box with its words, for settings that share a line (27 Nov 2026)
  const renderTick = (f: AllianceAppearanceField) =>
    f.choices ? (
      <label
        key={f.key}
        className="flex items-center gap-1.5 ml-6 text-sm text-stone-300 whitespace-nowrap"
        title={f.help}
      >
        {f.label}
        <select
          value={values[f.key]}
          disabled={!isAlliance}
          onChange={e => setValue(f.key, Number(e.target.value))}
          className="text-sm rounded border border-stone-600 bg-stone-800 text-stone-100 py-0 pl-2 pr-7 cursor-pointer disabled:cursor-not-allowed"
        >
          {f.choices.map((o, i) => (
            <option key={o} value={i}>
              {o}
            </option>
          ))}
        </select>
      </label>
    ) : (
      <label
        key={f.key}
        className={`flex items-center gap-1.5 text-sm text-stone-300 whitespace-nowrap ${
          f.needs && values[f.needs] === 0 ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
        }`}
        title={f.help}
      >
        {/* a tick box that stands for a whole row has its words first, like the other rows; one that sits
            beside its partner's control (short words) keeps the box first */}
        {!f.short && f.label}
        <input
          type="checkbox"
          checked={values[f.key] === 1}
          disabled={!isAlliance || (!!f.needs && values[f.needs] === 0)}
          onChange={e => setValue(f.key, e.target.checked ? 1 : 0)}
          className="w-4 h-4 accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
        />
        {f.short}
      </label>
    );

  const renderRow = (f: AllianceAppearanceField) => {
    const v = values[f.key];
    const changed = v !== f.def;
    // a setting that belongs to a tick box is pale and switched off while that tick box is not ticked
    const off = !!f.needs && values[f.needs] === 0;
    return (
      <div key={f.key}>
        {f.warn && <div className="text-xs text-amber-400">{f.warn}</div>}
        <div
          className={`grid grid-cols-[170px_1fr_64px_24px] items-center gap-2 ${off ? 'opacity-40' : ''}`}
          title={f.help}
        >
          <label htmlFor={`al-app-${f.key}`} className={`text-sm ${f.trial ? 'text-orange-400' : 'text-stone-300'}`}>
            {f.label}
          </label>
          {f.swatches ? (
            // colour squares (Alliance Map: eye colour, home colour)
            <div className="flex flex-wrap items-center gap-[3px]">
              {f.swatches.map((c, i) => (
                <button
                  key={c.n}
                  type="button"
                  title={c.n}
                  disabled={!isAlliance || off}
                  onClick={() => setValue(f.key, i)}
                  className="w-[18px] h-[18px] rounded-sm disabled:cursor-not-allowed"
                  style={{
                    background: c.c,
                    outline: i === Math.round(v) ? '2px solid #fde68a' : '1px solid rgba(0,0,0,0.4)',
                    outlineOffset: i === Math.round(v) ? '1px' : '0',
                  }}
                />
              ))}
              {ALLIANCE_APPEARANCE_FIELDS.filter(x => x.joinTo === f.key && !x.fixed).map(x => (
                <span key={x.key} className="ml-[30px]">
                  {renderTick(x)}
                </span>
              ))}
            </div>
          ) : f.choices ? (
            // 28 Nov 2026: a drop-down has a row of its own, with the reset arrow like every other row
            <select
              id={`al-app-${f.key}`}
              value={v}
              disabled={!isAlliance || off}
              onChange={e => setValue(f.key, Number(e.target.value))}
              className="justify-self-start text-sm rounded border border-stone-600 bg-stone-800 text-stone-100 py-0 pl-2 pr-7 cursor-pointer disabled:cursor-not-allowed"
            >
              {f.choices.map((o, i) => (
                <option key={o} value={i}>
                  {o}
                </option>
              ))}
            </select>
          ) : f.checkbox ? (
            <div className="flex items-center justify-self-start">
              <input
                id={`al-app-${f.key}`}
                type="checkbox"
                checked={v === 1}
                disabled={!isAlliance || off}
                onChange={e => setValue(f.key, e.target.checked ? 1 : 0)}
                className="w-4 h-4 accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
              />
              {ALLIANCE_APPEARANCE_FIELDS.filter(x => x.joinTo === f.key && !x.fixed).map(x => (
                <span key={x.key} className="ml-[30px]">
                  {renderTick(x)}
                </span>
              ))}
            </div>
          ) : (
            <input
              id={`al-app-${f.key}`}
              type="range"
              min={f.min}
              max={f.max}
              step={f.step}
              value={v}
              disabled={!isAlliance || off}
              onChange={e => setValue(f.key, Number(e.target.value))}
              className="w-full accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
          )}
          <span className={changed ? 'text-sm text-right text-sky-300' : 'text-sm text-right text-stone-400'}>
            {f.swatches
              ? (f.swatches[Math.round(v)]?.n ?? '')
              : f.choices
                ? ''
                : f.checkbox
                  ? v === 1
                    ? 'On'
                    : 'Off'
                  : `${v} ${f.unit}`}
          </span>
          <button
            type="button"
            title="Back to default"
            disabled={!changed || !isAlliance || off}
            onClick={() => setValue(f.key, null)}
            className="text-stone-400 hover:text-stone-100 disabled:opacity-20 disabled:cursor-default"
          >
            <span className="pi pi-replay text-xs" />
          </button>
        </div>
      </div>
    );
  };

  // the rows of one block; a `joinTo` tick box is drawn by its partner
  const renderGroup = (g: string) =>
    ALLIANCE_APPEARANCE_FIELDS.filter(f => f.group === g && !f.fixed && !f.joinTo).map(renderRow);

  return (
    <div className="flex flex-col h-full gap-2">
      <div className="text-xs text-stone-400">Ariadne version: {ARIADNE_VERSION}</div>
      {!isAlliance && (
        <div className="text-sm text-amber-400 border border-amber-700/50 bg-amber-950/30 rounded px-2 py-1">
          These settings only work with the Ariadne Light or Ariadne Dark theme (Common → Theme).
        </div>
      )}
      {ALLIANCE_APPEARANCE_FIELDS.filter(f => f.options).map(f => (
        <div key={f.key} className="flex items-center gap-2" title={f.help}>
          <label htmlFor={`al-app-${f.key}`} className="text-sm font-bold text-stone-200">
            {f.label}
          </label>
          <select
            id={`al-app-${f.key}`}
            value={values[f.key]}
            disabled={!isAlliance}
            onChange={e => setValue(f.key, Number(e.target.value))}
            className="text-sm rounded border border-stone-600 bg-stone-800 text-stone-100 py-0.5 pl-2 pr-7 cursor-pointer disabled:cursor-not-allowed"
          >
            {f.options?.map((o, i) => (
              <option key={o} value={i}>
                {o}
              </option>
            ))}
          </select>
          {f.after && <span className="text-xs text-stone-400">{f.after}</span>}
        </div>
      ))}
      {/* the same button as at the bottom (27 Nov 2026) */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs text-stone-500">Saved in this browser only. Hover a setting to see what it does.</div>
        <WdButton
          className="py-[4px]"
          outlined
          size="small"
          label="Reset all to default"
          disabled={!isAlliance}
          onClick={resetAll}
        />
      </div>

      {/* Map zoom — first, for people without a mouse wheel (15 Oct 2026) */}
      <div className="flex flex-col gap-1">
        <div className={headingClass}>Map</div>
        <div
          className="grid grid-cols-[170px_1fr_64px_24px] items-center gap-2"
          title={
            'Zooms the whole map in or out to your preferred level.\nClicking "Reset zoom" button on the wormhole map will zoom to this level.\nRemembered by your browser.'
          }
        >
          <label htmlFor="al-app-mapZoom" className="text-sm text-stone-300">
            Map zoom
          </label>
          <input
            id="al-app-mapZoom"
            type="range"
            min={MAP_ZOOM_MIN}
            max={MAP_ZOOM_MAX}
            step={5}
            value={mapZoom}
            disabled={!isAlliance}
            onChange={e => requestMapZoom(Number(e.target.value))}
            className="w-full accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
          />
          <span
            className={
              mapZoom !== MAP_ZOOM_DEFAULT ? 'text-sm text-right text-sky-300' : 'text-sm text-right text-stone-400'
            }
          >
            {`${mapZoom} %`}
          </span>
          <button
            type="button"
            title="Back to 120%"
            disabled={mapZoom === MAP_ZOOM_DEFAULT || !isAlliance}
            onClick={() => requestMapZoom(MAP_ZOOM_DEFAULT)}
            className="text-stone-400 hover:text-stone-100 disabled:opacity-20 disabled:cursor-default"
          >
            <span className="pi pi-replay text-xs" />
          </button>
        </div>
      </div>

      {groups.map(g => (
        <div key={g} className="flex flex-col gap-1">
          <div className={headingClass}>{g}</div>
          {renderGroup(g)}
        </div>
      ))}

      {/* the region map's settings come last (27 Nov 2026); both on one line */}
      <div className="flex flex-col gap-1">
        <div className={headingClass}>Region map</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label
            className="flex items-center gap-2 text-sm text-stone-300 whitespace-nowrap cursor-pointer"
            title="The region map glides from one view to the next. Not ticked: it goes straight there."
          >
            <input
              type="checkbox"
              checked={smooth}
              disabled={!isAlliance}
              onChange={e => setSmooth(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
            Smooth movement on region map
          </label>
          <label
            className="flex flex-1 items-center gap-2 text-sm text-stone-300 whitespace-nowrap"
            title="How fast the region map glides, zooms and jumps between maps. 1.0x is normal."
          >
            Animation speed on region map
            <input
              type="range"
              min={SPEED_MIN}
              max={SPEED_MAX}
              step={0.1}
              value={speed}
              disabled={!isAlliance}
              onChange={e => setSpeed(Number(e.target.value))}
              className="flex-1 min-w-[70px] accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
            <span
              className={speed !== SPEED_DEF ? 'text-sky-300' : 'text-stone-400'}
              style={{ minWidth: '2.4em', fontVariantNumeric: 'tabular-nums' }}
            >
              {speed.toFixed(1)}x
            </span>
          </label>
          <button
            type="button"
            title="Back to default"
            disabled={(smooth && speed === SPEED_DEF) || !isAlliance}
            onClick={() => {
              setSmooth(null);
              setSpeed(null);
            }}
            className="text-stone-400 hover:text-stone-100 disabled:opacity-20 disabled:cursor-default"
          >
            <span className="pi pi-replay text-xs" />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <label
            className="flex items-center gap-2 text-sm text-stone-300 whitespace-nowrap cursor-pointer"
            title="Shows Metaliminal storms on both maps. Electrical storms stop all cloaking. From EVE Scout, checked every 10 minutes."
          >
            <input
              type="checkbox"
              checked={stormsOn}
              disabled={!isAlliance}
              onChange={e => setStorms(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
            Show storms
          </label>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className={headingClass}>Lighter on your computer (trial)</div>
        {/* 23 Dec 2026 (trial setting, orange like the other trial settings); 29 Dec 2026: in a block of its own */}
        <div className="flex items-center gap-x-4 gap-y-1">
          <label
            className="flex flex-1 items-center gap-2 text-sm text-orange-400 whitespace-nowrap cursor-pointer"
            title={
              'Makes your computer work less while the wormhole map moves or zooms.\n\nLeave it ticked: it is better on every computer, except perhaps an old laptop with no graphics card. If your map moves worse with it ticked, untick it: the map then moves the way it did before.\n\nIt is still here as a trial, until enough people have used it.'
            }
          >
            <input
              type="checkbox"
              checked={whLight}
              disabled={!isAlliance}
              onChange={e => setWhLight(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
            Lighter movement on wormhole map (trial)
          </label>
          <button
            type="button"
            title="Back to default"
            disabled={whLight || !isAlliance}
            onClick={() => setWhLight(null)}
            className="text-stone-400 hover:text-stone-100 disabled:opacity-20 disabled:cursor-default"
          >
            <span className="pi pi-replay text-xs" />
          </button>
        </div>
        {/* 21 Dec 2026 (trial setting, orange like the other trial settings) */}
        <div className="flex items-center gap-x-4 gap-y-1">
          <label
            className="flex flex-1 items-center gap-2 text-sm text-orange-400 whitespace-nowrap cursor-pointer"
            title={
              'While a region map moves, zooms or changes region, your computer moves a finished picture of it instead of drawing it again at every step. The map can look slightly soft until it stops.\n\nLeave it ticked: it is better on every computer, except perhaps an old laptop with no graphics card. If your map moves worse with it ticked, untick it: the map then moves the way it did before.\n\nIt is still here as a trial, until enough people have used it.'
            }
          >
            <input
              type="checkbox"
              checked={quick}
              disabled={!isAlliance}
              onChange={e => setQuick(e.target.checked)}
              className="w-4 h-4 accent-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
            Move region map as a picture (trial)
          </label>
          <button
            type="button"
            title="Back to default"
            disabled={quick || !isAlliance}
            onClick={() => setQuick(null)}
            className="text-stone-400 hover:text-stone-100 disabled:opacity-20 disabled:cursor-default"
          >
            <span className="pi pi-replay text-xs" />
          </button>
        </div>
      </div>

      <div className="flex justify-end mt-3">
        <WdButton
          className="py-[4px]"
          outlined
          size="small"
          label="Reset all to default"
          disabled={!isAlliance}
          onClick={resetAll}
        />
      </div>
    </div>
  );
};
