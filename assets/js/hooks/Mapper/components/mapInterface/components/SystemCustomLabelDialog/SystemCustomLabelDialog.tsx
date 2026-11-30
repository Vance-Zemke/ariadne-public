import { TooltipPosition, WdButton, WdImageSize, WdImgButton } from '@/hooks/Mapper/components/ui-kit';
import { getSystemById } from '@/hooks/Mapper/helpers';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { OutCommand } from '@/hooks/Mapper/types';
import { LabelsManager } from '@/hooks/Mapper/utils/labelsManager.ts';
import { Dialog } from 'primereact/dialog';
import { IconField } from 'primereact/iconfield';
import { InputText } from 'primereact/inputtext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SYSTEM_CUSTOM_LABEL_MAX_LENGTH } from '@/hooks/Mapper/constants/system.ts';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts'; // Alliance Map theme
import { noteWriter, withNotes } from '@/hooks/Mapper/components/map/allianceNoteAge'; // Alliance Map theme

interface SystemCustomLabelDialog {
  systemId: string;
  visible: boolean;
  setVisible: (visible: boolean) => void;
}

export const SystemCustomLabelDialog = ({ systemId, visible, setVisible }: SystemCustomLabelDialog) => {
  const {
    data: { systems, systemCustomLabelMaxLength, characters, userCharacters, mainCharacterEveId },
    storedSettings: { interfaceSettings },
    outCommand,
  } = useMapRootState();
  // Alliance Map theme: when the label was written and by whom, for its hover (allianceNoteAge.ts)
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  const noteRef = useRef({ isAlliance, writer: '' });
  noteRef.current = { isAlliance, writer: noteWriter(characters, userCharacters, mainCharacterEveId, systemId) };

  const system = getSystemById(systems, systemId);

  const [label, setLabel] = useState('');

  useEffect(() => {
    if (!system) {
      return;
    }

    const leb = new LabelsManager(system.labels || '');

    setLabel(leb.customLabel);
  }, [system]);

  const ref = useRef({ label, outCommand, systemId, system });
  ref.current = { label, outCommand, systemId, system };

  const handleSave = useCallback(() => {
    const { label, outCommand, system } = ref.current;

    if (!system) {
      return;
    }

    const outLabel = new LabelsManager(system.labels ?? '');
    const oldLabel = outLabel.customLabel ?? ''; // Alliance Map theme
    outLabel.updateCustomLabel(label);

    outCommand({
      type: OutCommand.updateSystemLabels,
      data: {
        system_id: system.id,
        value: noteRef.current.isAlliance
          ? withNotes(outLabel.toString(), { l: { old: oldLabel, now: label } }, noteRef.current.writer) // Alliance Map theme
          : outLabel.toString(),
      },
    });

    setVisible(false);
  }, [setVisible]);

  const inputRef = useRef<HTMLInputElement>();

  const handleReset = useCallback(() => {
    setLabel('');
  }, []);

  const onShow = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const onHide = useCallback(() => {
    if (!visible) {
      return;
    }

    setVisible(false);
  }, [setVisible, visible]);

  // @ts-ignore
  const handleInput = useCallback(e => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9\-[\](){}]/g, '');
  }, []);

  return (
    <Dialog
      header="Edit label"
      visible={visible}
      draggable={true}
      style={{ width: '250px' }}
      onHide={onHide}
      onShow={onShow}
    >
      <form onSubmit={handleSave}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="username">Custom label</label>

              <IconField>
                {label !== '' && (
                  <WdImgButton
                    className="pi pi-trash text-red-400"
                    textSize={WdImageSize.large}
                    tooltip={{
                      content: 'Remove custom label',
                      className: 'pi p-input-icon',
                      position: TooltipPosition.top,
                    }}
                    onClick={handleReset}
                  />
                )}
                <InputText
                  id="username"
                  aria-describedby="username-help"
                  autoComplete="off"
                  value={label}
                  maxLength={systemCustomLabelMaxLength ?? SYSTEM_CUSTOM_LABEL_MAX_LENGTH}
                  onChange={e => setLabel(e.target.value)}
                  // @ts-expect-error
                  ref={inputRef}
                  onInput={handleInput}
                />
              </IconField>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <WdButton type="submit" onClick={handleSave} outlined size="small" label="Save"></WdButton>
          </div>
        </div>
      </form>
    </Dialog>
  );
};
