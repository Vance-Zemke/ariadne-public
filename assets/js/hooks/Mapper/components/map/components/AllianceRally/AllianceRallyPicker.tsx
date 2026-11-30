// Alliance Map theme — "Rally at" list in the Ping: RALLY window (14 Oct 2026):
//   1. Whole system (as before)
//   2. every connection of the system: "C3 J123456 Wormhole", class in its own colour for quick picking
//   3. every signature: "ABC-123 Frontier Barracks" / "ABC-123 Cosmic Signature"
//   4. every structure in the system: letter box (like on the map) + type + name
// Shown by Wanderer's SystemPingDialog.tsx (marked "Alliance Map theme") on the Alliance themes only.
import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { getSystemClassStyles } from '@/hooks/Mapper/components/map/helpers';
import { structureKind, useSystemStructuresOnMap } from '../AllianceStructures/allianceStructures';
import { OutCommand } from '@/hooks/Mapper/types/mapHandlers';
import { SignatureGroup, SystemSignature } from '@/hooks/Mapper/types/signatures';
import { SETTINGS_KEYS } from '@/hooks/Mapper/constants/signatures';
import { sigColourOf } from '@/hooks/Mapper/components/mapInterface/widgets/SystemSignatures/AllianceSigColours/allianceSigColours';
import { RallyChoice, RallySigChoice, rallyConnChoices, rallySigChoices } from './allianceRally';
import classes from './AllianceRally.module.scss';

export type { RallyChoice };

type Props = { systemId: string; value: RallyChoice; onChange: (v: RallyChoice) => void };

export const AllianceRallyPicker = ({ systemId, value, onChange }: Props) => {
  const {
    data: { connections },
    outCommand,
    storedSettings: { settingsSignatures },
  } = useMapRootState();
  // signature text in the same colours as the Signatures window (its cog → Appearance; unknown = Cosmic colour)
  const colourBy = settingsSignatures?.[SETTINGS_KEYS.COLOR_BY_TYPE] !== false;
  const sigColours = settingsSignatures?.[SETTINGS_KEYS.ALLIANCE_SIG_COLOURS];
  const conns = useMemo(() => rallyConnChoices(systemId, connections), [systemId, connections]);
  // the signatures: asked from the server, like the Signatures window does (the map only has some of them)
  const [sigs, setSigs] = useState<RallySigChoice[]>([]);
  useEffect(() => {
    let live = true;
    Promise.resolve(outCommand({ type: OutCommand.getSignatures, data: { system_id: systemId } }))
      .then(resp => {
        const list = (resp as { signatures?: SystemSignature[] } | undefined)?.signatures;
        if (live) setSigs(rallySigChoices(list));
      })
      .catch(() => live && setSigs([]));
    return () => {
      live = false;
    };
  }, [systemId, outCommand]);
  const structs = useSystemStructuresOnMap(systemId);

  // disabled: a signature that hasn't been scanned down yet, so nobody can warp to it (15 Oct 2026)
  const row = (key: string, on: boolean, pick: () => void, body: JSX.Element, disabled?: boolean) => (
    <button
      key={key}
      type="button"
      className={clsx(classes.PickRow, on && classes.PickRowOn, disabled && classes.PickRowDisabled)}
      onClick={disabled ? undefined : pick}
      disabled={disabled}
      title={disabled ? "Not scanned down yet \u2014 nobody can warp here" : undefined}
    >
      <span className={clsx(classes.PickDot, on && classes.PickDotOn)} />
      {body}
    </button>
  );

  return (
    <div className="flex flex-col gap-1 flex-1 min-h-0">
      <label className="text-[11px]">Rally at</label>
      <div className={classes.PickList}>
        {row('whole', value == null, () => onChange(null), <span>Whole system</span>)}

        {conns.length > 0 && <div className={classes.PickHead}>Connections</div>}
        {conns.map(c =>
          row(
            `c-${c.id}`,
            value?.k === 'c' && value.id === c.id,
            () => onChange({ k: 'c', id: c.id }),
            <span className="flex gap-1.5 items-baseline">
              <span
                className={clsx(
                  'font-bold',
                  getSystemClassStyles({ systemClass: c.systemClass ?? 0, security: c.security ?? '0' }),
                )}
              >
                {c.classTitle}
              </span>
              <span className="text-gray-200">{c.name}</span>
              <span className="text-stone-400">{c.kind}</span>
            </span>,
          ),
        )}

        {sigs.length > 0 && <div className={classes.PickHead}>Signatures</div>}
        {sigs.map(g =>
          row(
            `g-${g.id}`,
            value?.k === 'g' && value.id === g.id,
            () => onChange({ k: 'g', id: g.id, t: g.text, ln: g.linkedId }),
            <span
              className="flex gap-1.5 items-baseline"
              style={colourBy && g.warpable ? { color: sigColourOf(sigColours, g.group as SignatureGroup) } : undefined}
            >
              <span className={clsx('font-bold', !(colourBy && g.warpable) && 'text-gray-200')}>{g.id}</span>
              <span className={clsx(!(colourBy && g.warpable) && 'text-stone-400')}>{g.text}</span>
            </span>,
            !g.warpable,
          ),
        )}

        {structs.length > 0 && <div className={classes.PickHead}>Structures</div>}
        {structs.map(st =>
          row(
            `s-${st.id}`,
            value?.k === 's' && value.id === st.id,
            () => onChange({ k: 's', id: st.id }),
            <span className="flex gap-1.5 items-center">
              <span className={classes.PickLetter}>{structureKind(st.structure_type)[1]}</span>
              <span className="text-stone-400">{st.structure_type || 'Structure'}</span>
              {st.name && <span className="text-gray-200">{st.name}</span>}
            </span>,
          ),
        )}
      </div>
    </div>
  );
};
