import { TooltipPosition, WdButton, WdImageSize, WdImgButton } from '@/hooks/Mapper/components/ui-kit';
import { getSystemById } from '@/hooks/Mapper/helpers';
import { useMapRootState } from '@/hooks/Mapper/mapRootProvider';
import { useMapCheckPermissions, useMapGetOption } from '@/hooks/Mapper/mapRootProvider/hooks/api';
import { UserPermission } from '@/hooks/Mapper/types/permissions.ts'; // Alliance Map theme
import { getSystemStaticInfo } from '@/hooks/Mapper/mapRootProvider/hooks/useLoadSystemStatic';
import { OutCommand } from '@/hooks/Mapper/types';
import { LabelsManager } from '@/hooks/Mapper/utils/labelsManager.ts';
import { Dialog } from 'primereact/dialog';
import { IconField } from 'primereact/iconfield';
import { InputText } from 'primereact/inputtext';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MarkdownEditor } from '@/hooks/Mapper/components/mapInterface/components/MarkdownEditor';
import { SYSTEM_CUSTOM_LABEL_MAX_LENGTH } from '@/hooks/Mapper/constants/system.ts';
import { AvailableThemes } from '@/hooks/Mapper/mapRootProvider/types.ts'; // Alliance Map theme
import {
  HOME_LABEL,
  HOME_NAME_MAX,
  homeNameOf,
  isAllianceHome,
  isOldHomeStatus,
  withHomeName,
} from '@/hooks/Mapper/components/map/allianceHome'; // Alliance Map theme
import { STATUSES } from '@/hooks/Mapper/components/map/constants'; // Alliance Map theme
import { noteWriter, withNotes } from '@/hooks/Mapper/components/map/allianceNoteAge'; // Alliance Map theme

interface SystemSettingsDialog {
  systemId: string;
  visible: boolean;
  setVisible: (visible: boolean) => void;
}

export const SystemSettingsDialog = ({ systemId, visible, setVisible }: SystemSettingsDialog) => {
  const {
    data: { systems, systemCustomLabelMaxLength, characters, userCharacters, mainCharacterEveId },
    outCommand,
  } = useMapRootState();
  // Alliance Map theme: who is writing, for the hover on a hand-written name / label (allianceNoteAge.ts)
  const writerRef = useRef('');
  writerRef.current = noteWriter(characters, userCharacters, mainCharacterEveId, systemId);

  const isTempSystemNameEnabled = useMapGetOption('show_temp_system_name') === 'true';

  const system = getSystemById(systems, systemId);
  const systemStaticInfo = getSystemStaticInfo(systemId);

  const [name, setName] = useState('');
  const [label, setLabel] = useState('');
  const [temporaryName, setTemporaryName] = useState('');
  const [description, setDescription] = useState('');
  // Alliance Map theme: "Home system" tick box (allianceHome.ts)
  const [home, setHome] = useState(false);
  const [homeName, setHomeName] = useState(''); // Alliance Map theme — bug 104: custom word instead of "Home"
  const {
    storedSettings: { interfaceSettings },
  } = useMapRootState();
  const isAlliance =
    interfaceSettings.theme === AvailableThemes.alliance || interfaceSettings.theme === AvailableThemes.allianceDark;
  // Alliance Map theme (9 Dec 2026): a Home is set, removed or named only by a role that may lock systems
  const canHome = useMapCheckPermissions([UserPermission.LOCK_SYSTEM]);
  const inputRef = useRef<HTMLInputElement>();

  const ref = useRef({
    name,
    description,
    temporaryName,
    label,
    outCommand,
    systemId,
    system,
    systemStaticInfo,
    home,
    isAlliance,
    homeName, // Alliance Map theme — bug 104
  });
  ref.current = {
    name,
    description,
    label,
    temporaryName,
    outCommand,
    systemId,
    system,
    systemStaticInfo,
    home,
    isAlliance,
    homeName, // Alliance Map theme — bug 104
  };

  const handleSave = useCallback(() => {
    const {
      name,
      description,
      label,
      temporaryName,
      outCommand,
      systemId,
      system,
      systemStaticInfo,
      home,
      isAlliance,
      homeName, // Alliance Map theme — bug 104
    } = ref.current;

    const outLabel = new LabelsManager(system?.labels ?? '');
    const oldLabel = outLabel.customLabel ?? ''; // Alliance Map theme
    outLabel.updateCustomLabel(label);
    // Alliance Map theme: when the name / label was written and by whom (allianceNoteAge.ts)
    const realName = systemStaticInfo?.solar_system_name ?? '';
    const ownName = (s?: string | null) => ((s ?? '').trim() === realName ? '' : (s ?? '').trim());
    const noteTexts = {
      n: { old: ownName(system?.name), now: ownName(name) },
      l: { old: oldLabel, now: label },
    };
    // Alliance Map theme: home marker on/off (only on Alliance themes; other themes leave it as it is)
    if (isAlliance) {
      outLabel.delLabels(['', HOME_LABEL]);
      if (home) outLabel.addLabels([HOME_LABEL]);
      if (!home && isOldHomeStatus(system?.status)) {
        outCommand({ type: OutCommand.updateSystemStatus, data: { system_id: systemId, value: STATUSES.unknown } });
      }
    }

    outCommand({
      type: OutCommand.updateSystemLabels,
      data: {
        system_id: systemId,
        // Alliance Map theme — bug 104 + the notes for the hover on a hand-written text
        value: isAlliance
          ? withNotes(withHomeName(outLabel.toString(), home ? homeName : ''), noteTexts, writerRef.current)
          : outLabel.toString(),
      },
    });

    outCommand({
      type: OutCommand.updateSystemTemporaryName,
      data: {
        system_id: systemId,
        value: temporaryName,
      },
    });

    outCommand({
      type: OutCommand.updateSystemName,
      data: {
        system_id: systemId,
        value: name.trim() || systemStaticInfo?.solar_system_name,
      },
    });

    outCommand({
      type: OutCommand.updateSystemDescription,
      data: {
        system_id: systemId,
        value: description,
      },
    });

    setVisible(false);
  }, [setVisible]);

  const handleResetSystemName = useCallback(() => {
    const { systemStaticInfo } = ref.current;
    if (!systemStaticInfo) {
      return;
    }
    setName(systemStaticInfo.solar_system_name);
  }, []);

  const onShow = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const handleInput = useCallback((e: any) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9\-[\](){}]/g, '');
  }, []);

  // Attention: this effect should be call only on mount.
  useEffect(() => {
    const { system } = ref.current;
    if (!system) {
      return;
    }

    const labels = new LabelsManager(system.labels || '');

    setName(system.name || '');
    setLabel(labels.customLabel);
    setTemporaryName(system.temporary_name || '');
    setDescription(system.description || '');
    setHome(isAllianceHome(system.labels, system.status)); // Alliance Map theme
    setHomeName(homeNameOf(system.labels)); // Alliance Map theme — bug 104
  }, []);

  return (
    <Dialog
      header="System settings"
      visible={visible}
      draggable={true}
      style={{ width: '450px' }}
      onShow={onShow}
      onHide={() => {
        if (!visible) {
          return;
        }

        setVisible(false);
      }}
    >
      <form onSubmit={handleSave}>
        <div className="flex flex-col gap-3 px-2">
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="username">Custom name</label>

              <IconField>
                {name !== systemStaticInfo?.solar_system_name && (
                  <WdImgButton
                    className="pi pi-undo"
                    textSize={WdImageSize.large}
                    tooltip={{
                      content: 'Reset system name',
                      className: 'pi p-input-icon',
                      position: TooltipPosition.top,
                    }}
                    onClick={handleResetSystemName}
                  />
                )}
                <InputText
                  id="name"
                  aria-describedby="name"
                  autoComplete="off"
                  value={name}
                  // @ts-expect-error
                  ref={inputRef}
                  onChange={e => setName(e.target.value)}
                />
              </IconField>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="label">Custom label</label>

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
                    onClick={() => setLabel('')}
                  />
                )}
                <InputText
                  id="label"
                  aria-describedby="label"
                  autoComplete="off"
                  value={label}
                  maxLength={systemCustomLabelMaxLength ?? SYSTEM_CUSTOM_LABEL_MAX_LENGTH}
                  onChange={e => setLabel(e.target.value)}
                  onInput={handleInput}
                />
              </IconField>
            </div>

            {isTempSystemNameEnabled && (
              <div className="flex flex-col gap-1">
                <label htmlFor="username">Temporary Name</label>

                <IconField>
                  {temporaryName !== '' && (
                    <WdImgButton
                      className="pi pi-trash text-red-400"
                      textSize={WdImageSize.large}
                      tooltip={{
                        content: 'Remove temporary name',
                        className: 'pi p-input-icon',
                        position: TooltipPosition.top,
                      }}
                      onClick={() => setTemporaryName('')}
                    />
                  )}
                  <InputText
                    id="temporaryName"
                    aria-describedby="temporaryName"
                    autoComplete="off"
                    value={temporaryName}
                    maxLength={12}
                    onChange={e => setTemporaryName(e.target.value)}
                  />
                </IconField>
              </div>
            )}

            {isAlliance && (
              // Alliance Map theme: home is its own marker, so a home can also have a status (Dangerous…)
              <div className="flex items-center gap-3">
                <label
                  className={
                    canHome
                      ? 'flex items-center gap-2 cursor-pointer whitespace-nowrap'
                      : 'flex items-center gap-2 cursor-not-allowed whitespace-nowrap opacity-40'
                  }
                  title={
                    canHome
                      ? 'Marks this as a home system: bigger, rounded, home colours (Map settings → Appearance → Home system). Shared with everyone on the map. You can still give it a status like Dangerous. Several systems can be home.'
                      : 'Only Managers and Admins can change this'
                  }
                >
                  <input
                    type="checkbox"
                    checked={home}
                    disabled={!canHome}
                    onChange={e => setHome(e.target.checked)}
                    className={canHome ? 'w-4 h-4 accent-sky-500 cursor-pointer' : 'w-4 h-4 accent-sky-500'}
                  />
                  Home system
                </label>
                {/* bug 104 (7 Nov 2026): a custom word shown on the card instead of "Home". Always there (greyed
                    when Home isn't ticked) so nothing moves when the tick box changes */}
                <span className={home && canHome ? 'whitespace-nowrap' : 'whitespace-nowrap opacity-40'}>
                  Home Name:
                </span>
                <InputText
                  className="flex-1 min-w-0"
                  placeholder="Home"
                  value={homeName}
                  maxLength={HOME_NAME_MAX}
                  disabled={!home || !canHome}
                  autoComplete="off"
                  title={
                    canHome
                      ? 'Set a "home name", it helps differentiate homes when multiple homes are used.'
                      : 'Only Managers and Admins can change this'
                  }
                  onChange={e => setHomeName(e.target.value)}
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label htmlFor="username">Description</label>
              <div className="h-[200px]">
                <MarkdownEditor value={description} onChange={e => setDescription(e)} height="180px" />
              </div>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <WdButton onClick={handleSave} outlined size="small" label="Save" type="submit" />
          </div>
        </div>
      </form>
    </Dialog>
  );
};
