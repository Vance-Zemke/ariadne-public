// Alliance Map theme: "Appearance" tab of the Signatures settings window — pick a colour per signature group.
import clsx from 'clsx';
import { useState } from 'react';
import { SignatureGroup } from '@/hooks/Mapper/types';
import {
  SIG_COLOUR_GROUPS,
  SIG_PALETTE,
  SigColours,
  isSigColourDefault,
  sigColourOf,
  sigPaletteName,
} from './allianceSigColours';
import classes from './AllianceSigColours.module.scss';

interface Props {
  value: unknown; // saved colours (may be missing / old)
  colorByType: boolean; // "Color Signatures by Type" — colours only show when this is on
  onChange: (next: SigColours) => void;
}

export const AllianceSigColoursTab = ({ value, colorByType, onChange }: Props) => {
  const [open, setOpen] = useState<SignatureGroup | null>(null);

  const current = (): SigColours => (value && typeof value === 'object' ? { ...(value as SigColours) } : {});

  const setColour = (group: SignatureGroup, c: string | null) => {
    const next = current();
    if (c == null) delete next[group];
    else next[group] = c;
    onChange(next);
  };

  return (
    <div className="w-full flex flex-col">
      {!colorByType && (
        <div className={classes.Note}>
          These colours show when “Color Signatures by Type” is on (User Interface tab).
        </div>
      )}

      <div className={classes.List}>
        {SIG_COLOUR_GROUPS.map(({ group, def }) => {
          const col = sigColourOf(value, group);
          const isOpen = open === group;
          const isDef = isSigColourDefault(value, group);
          return (
            <div key={group}>
              <div
                className={clsx(classes.Row, isOpen && classes.Open)}
                onClick={() => setOpen(isOpen ? null : group)}
                data-al-tip="Changes this group's colour"
              >
                <span className={classes.Chip} style={{ background: col }} />
                <span className={classes.Name} style={{ color: col }}>
                  {group}
                </span>
                <span className={classes.ColName}>{sigPaletteName(col)}</span>
                <span
                  className={clsx(classes.Reset, isDef && classes.Hidden)}
                  data-al-tip={`Back to default (${sigPaletteName(def)})`}
                  onClick={e => {
                    e.stopPropagation();
                    setColour(group, null);
                  }}
                >
                  ↺
                </span>
              </div>

              {isOpen && (
                <div className={classes.Palette}>
                  {SIG_PALETTE.map(p => (
                    <span
                      key={p.c}
                      className={clsx(classes.Swatch, p.c.toLowerCase() === col.toLowerCase() && classes.Picked)}
                      style={{ background: p.c }}
                      data-al-tip={p.n}
                      onClick={() => setColour(group, p.c === def ? null : p.c)}
                    />
                  ))}
                  <span className={clsx(classes.Swatch, classes.Custom)} data-al-tip="Custom colour">
                    <input type="color" value={col} onChange={e => setColour(group, e.target.value)} />
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className={classes.Foot}>
        <button className={classes.ResetAll} onClick={() => onChange({})}>
          Reset all to default
        </button>
      </div>
    </div>
  );
};
