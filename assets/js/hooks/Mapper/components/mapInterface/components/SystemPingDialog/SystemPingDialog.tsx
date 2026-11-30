import { SystemView, WdButton } from '@/hooks/Mapper/components/ui-kit';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types';
import { PingType } from '@/hooks/Mapper/types/ping.ts';
import clsx from 'clsx';
import { Dialog } from 'primereact/dialog';
import { InputTextarea } from 'primereact/inputtextarea';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types'; // Alliance Map theme
import {
  AllianceRallyPicker,
  RallyChoice,
} from '@/hooks/Mapper/components/map/components/AllianceRally/AllianceRallyPicker'; // Alliance Map theme
import {
  placeDialogAwayFromSystem,
  saveRallyTarget,
} from '@/hooks/Mapper/components/map/components/AllianceRally/allianceRally'; // Alliance Map theme

const PING_TITLES = {
  [PingType.Rally]: 'RALLY',
  [PingType.Alert]: 'ALERT',
};

interface SystemPingDialogProps {
  systemId: string;
  type: PingType;
  visible: boolean;
  setVisible: (visible: boolean) => void;
}

export const SystemPingDialog = ({ systemId, type, visible, setVisible }: SystemPingDialogProps) => {
  const {
    outCommand,
    data: { systems },
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  // Alliance Map theme: rally on one wormhole / structure of the system (AllianceRallyPicker.tsx)
  const showRallyPicker =
    type === PingType.Rally &&
    (interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark);
  const [rallyChoice, setRallyChoice] = useState<RallyChoice>(null);

  const [message, setMessage] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>();
  const dialogRef = useRef<Dialog>(null); // Alliance Map theme

  const ref = useRef({ message, outCommand, systemId, type, systems, showRallyPicker, rallyChoice });
  ref.current = { message, outCommand, systemId, type, systems, showRallyPicker, rallyChoice };

  // Alliance Map theme: the window used to flash up in the middle of the screen for ~0.3s before
  // jumping to its real spot beside the system, because the move only happened once it had fully
  // finished appearing. Instead, check every animation frame from the moment it opens, and move it
  // the instant its element exists — so it is already in the right place before it is ever shown (15 Oct 2026).
  useLayoutEffect(() => {
    if (!visible || !ref.current.showRallyPicker) return;
    let raf = 0;
    const tryPlace = () => {
      const el = dialogRef.current?.getElement();
      if (el) {
        placeDialogAwayFromSystem(el, ref.current.systemId);
      } else {
        raf = requestAnimationFrame(tryPlace);
      }
    };
    raf = requestAnimationFrame(tryPlace);
    return () => cancelAnimationFrame(raf);
  }, [visible]);

  const handleSave = useCallback(() => {
    const { message, outCommand, systemId, type } = ref.current;

    // Alliance Map theme: save the chosen wormhole / structure first ("Whole system" takes an old one off)
    if (ref.current.showRallyPicker) {
      const labels = ref.current.systems.find(x => x.id === systemId)?.labels;
      saveRallyTarget(outCommand, systemId, labels, ref.current.rallyChoice);
    }

    outCommand({
      type: OutCommand.addPing,
      data: {
        solar_system_id: systemId,
        type,
        message,
      },
    });
    setVisible(false);
  }, [setVisible]);

  const onShow = useCallback(() => {
    // Alliance Map theme: open beside the system, so it and its holes / structures stay in view
    if (ref.current.showRallyPicker) placeDialogAwayFromSystem(dialogRef.current?.getElement(), ref.current.systemId);
    inputRef.current?.focus();
  }, []);

  return (
    <Dialog
      ref={dialogRef} // Alliance Map theme
      header={
        <div className="flex gap-1 text-[13px] items-center text-stone-300">
          <div>Ping:{` `}</div>
          <div
            className={clsx({
              ['text-cyan-400']: type === PingType.Rally,
            })}
          >
            {PING_TITLES[type]}
          </div>
          <div className="text-[11px]">in</div> <SystemView systemId={systemId} className="relative top-[1px]" />
        </div>
      }
      visible={visible}
      draggable={true}
      // Alliance Map theme: with the "Rally at" list the window is taller and can be resized
      style={
        showRallyPicker
          ? { width: '480px', height: 'min(78vh, 720px)', minWidth: '360px', minHeight: '320px' }
          : { width: '450px' }
      }
      resizable={showRallyPicker}
      contentClassName={showRallyPicker ? 'flex flex-col' : undefined}
      onShow={onShow}
      onHide={() => {
        if (!visible) {
          return;
        }

        setVisible(false);
      }}
    >
      <form onSubmit={handleSave} className={showRallyPicker ? 'flex flex-col flex-1 min-h-0' : undefined}>
        <div className={clsx('flex flex-col gap-3 px-2', showRallyPicker && 'flex-1 min-h-0')}>
          {showRallyPicker && ( // Alliance Map theme
            <AllianceRallyPicker systemId={systemId} value={rallyChoice} onChange={setRallyChoice} />
          )}

          <div className="flex flex-col gap-1">
            <label className="text-[11px]" htmlFor="username">
              Message
            </label>
            <InputTextarea
              // @ts-ignore
              ref={inputRef}
              autoResize
              rows={3}
              cols={30}
              value={message}
              onChange={e => setMessage(e.target.value)}
            />
          </div>

          <div className="flex gap-2 justify-end">
            <WdButton type="submit" onClick={handleSave} size="small" severity="danger" label="Ping!" />
          </div>
        </div>
      </form>
    </Dialog>
  );
};
