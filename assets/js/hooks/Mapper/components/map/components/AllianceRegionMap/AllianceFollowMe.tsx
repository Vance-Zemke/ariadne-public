// Alliance Map theme — bug 63 (2 Nov 2026, chose A): "Follow me" on the WORMHOLE map, in Wanderer's top bar
// just left of the pilot portraits. Bug 65: shown on BOTH maps (the region map's own copy is gone); while the region
// map is open it also shows the "Focus crosshair" tick box, and the region map does the following itself.
// On the wormhole map, the followed pilot jumping:
//   wormhole → wormhole: a crosshair on the new system (the map only slides if it's off screen, never zooms);
//   wormhole → k-space: the region map opens on his system (zoom-in, or straight with Smooth movement off).
// Ticking it, or picking a pilot, goes to that pilot now. The picked pilot logging off unticks it (bug 58).
import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Dropdown } from 'primereact/dropdown';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts';
import { getSystemStaticInfo, loadSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import {
  pickPilotAlliance,
  requestWhPing,
  setOutlineOn,
  useOutlineOn,
  setFollowOn,
  setFollowWhoId,
  startRegionJump,
  useFollowState,
  useRegionMapSystem,
} from './allianceRegionStore';
import { useAllianceAppearance } from '../../allianceAppearance';
import { useJumpRangeFollowsJump } from './allianceJumpRange';

const inKspace = (id: string | null | undefined) => id != null && Number(id) < 31000000;

export const AllianceFollowMe = () => {
  const {
    data: { characters, userCharacters, mainCharacterEveId, systems },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  const followAlways = useAllianceAppearance().followAlways === 1;
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  const regionOpen = useRegionMapSystem() != null;
  const { on, who } = useFollowState();
  const outline = useOutlineOn();
  useJumpRangeFollowsJump();

  const myOnline = useMemo(() => {
    const mine = (characters ?? []).filter(c => (userCharacters ?? []).includes(c.eve_id) && c.online);
    return [...mine].sort((a, b) =>
      a.eve_id === mainCharacterEveId ? -1 : b.eve_id === mainCharacterEveId ? 1 : a.name.localeCompare(b.name),
    );
  }, [characters, userCharacters, mainCharacterEveId]);
  // 18 Nov 2026: a picked character that is offline is WAITED for (after a server restart, or when it logs off
  // and comes back): Follow character stays ticked and nobody else is followed meanwhile
  const waiting = !!who && !myOnline.some(c => c.eve_id === who);
  const waitName = waiting ? ((characters ?? []).find(c => c.eve_id === who)?.name ?? 'your character') : '';
  const pilot = who
    ? (myOnline.find(c => c.eve_id === who) ?? null)
    : (myOnline.find(c => c.eve_id === mainCharacterEveId) ?? myOnline[0] ?? null);
  const pilotId = pilot?.eve_id ?? null;
  const sys = pilot?.location?.solar_system_id != null ? String(pilot.location.solar_system_id) : null;

  // bug 130 (9 Nov 2026): the drop-down showed a system NUMBER for a character in a system nobody had loaded
  // the name of yet (Wanderer only keeps names it has asked the server for) — ask the server for the missing ones
  const [names, setNames] = useState<Record<string, string>>({});
  const sysKey = [...new Set(myOnline.map(c => c.location?.solar_system_id).filter(x => x != null))].join(',');
  useEffect(() => {
    const missing = sysKey
      .split(',')
      .filter(id => id && !getSystemStaticInfo(id) && !names[id])
      .map(Number);
    if (!missing.length) return;
    loadSystemStaticInfo(outCommand, missing)
      .then(list =>
        setNames(n => {
          const out = { ...n };
          (list ?? []).forEach(s => (out[String(s.solar_system_id)] = s.solar_system_name));
          return out;
        }),
      )
      .catch(() => {
        // no names: the numbers stay
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sysKey]);

  // go to a system now: k-space = open the region map on it; wormhole = crosshair here
  const goTo = (id: string | null) => {
    if (!id) return;
    if (inKspace(id)) startRegionJump(id);
    else requestWhPing(id);
  };

  // the followed pilot jumping while we're on the wormhole map
  const prev = useRef<{ who: string; sys: string } | null>(null);
  // the last k-space system of the followed character that is on the wormhole map (20 Nov 2026)
  const onMap = (id: string) => (systems ?? []).some(s => String(s.id) === id);
  const lastOnMap = useRef<string | null>(null);
  if (sys && inKspace(sys) && onMap(sys)) lastOnMap.current = sys;
  else if (sys && !inKspace(sys)) lastOnMap.current = null;
  useEffect(() => {
    const p = prev.current;
    prev.current = pilotId && sys ? { who: pilotId, sys } : null;
    if (!isAlliance || regionOpen || !on || !p || !pilotId || !sys) return;
    if (p.who !== pilotId || p.sys === sys) return;
    // k-space → anywhere while you chose to look at the wormhole map: leave it, unless "Always refocus on the
    // followed character when they change system" is ticked (20 Nov 2026)
    if (inKspace(p.sys) && !followAlways) return;
    // a k-space system that is not on the wormhole map: zoom in on the last k-space system of his that IS on it
    // (where he came out of the chain), then the region map opens on his new system
    if (inKspace(sys) && !onMap(sys) && lastOnMap.current) startRegionJump(sys, lastOnMap.current);
    else goTo(sys);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pilotId, sys, regionOpen, on, isAlliance]);

  if (!isAlliance) return null;

  const sysName = (id: string) => getSystemStaticInfo(id)?.solar_system_name ?? names[id] ?? id;
  return (
    <div className="flex items-center gap-2 mr-3 text-[12px] text-stone-200" data-al-follow>
      <label
        className="flex items-center gap-1 cursor-pointer select-none"
        data-al-tip={
          // first line = the agreed words (2 Nov 2026)
          'Good for Roams and Travel.\n<g>If ticked the region map loads when you jump out of wormhole space. Enabling seamless travel information.</g>\n<g>For just scanning, leave it unticked.</g>'
        }
      >
        <input
          type="checkbox"
          checked={on}
          onChange={e => {
            setFollowOn(e.target.checked);
            if (e.target.checked && !regionOpen) goTo(sys); // the region map moves by itself when ticked
          }}
        />
        Follow character
      </label>
      {/* 18 Nov 2026: one tick box "with crosshair" straight after "Follow character", the same on both maps */}
      <label
        className={clsx('flex items-center gap-1 select-none', on ? 'cursor-pointer' : 'opacity-50 cursor-default')}
        data-al-tip={"A crosshair marks the followed character's system on both maps"}
      >
        <input type="checkbox" checked={outline} disabled={!on} onChange={e => setOutlineOn(e.target.checked)} />
        with crosshair
      </label>
      <span data-al-tip={'The character to follow\n<g>If it logs off, the map waits for it to come back</g>'}>
        <Dropdown
          value={on ? pilotId : null}
          options={myOnline.map(c => ({
            label:
              c.location?.solar_system_id != null
                ? `${c.name} (${sysName(String(c.location.solar_system_id))})`
                : c.name,
            value: c.eve_id,
          }))}
          onChange={e => {
            const id = String(e.value);
            const c = myOnline.find(x => x.eve_id === id);
            const at = c?.location?.solar_system_id != null ? String(c.location.solar_system_id) : null;
            // region map open + Follow me ticked: the same as clicking that pilot's portrait (bug 59)
            if (on && regionOpen && at && pickPilotAlliance(id, at)) return;
            setFollowWhoId(id);
            if (on) goTo(at);
          }}
          placeholder={on ? (waiting ? `Waiting for ${waitName}` : 'No pilot online') : 'None'}
          disabled={!on || !myOnline.length} // bug 67: greyed out while Follow character is unticked
          appendTo={document.body}
          className="max-w-[240px] [&_span]:!text-[12px] [&_span]:!py-1"
        />
      </span>
    </div>
  );
};
