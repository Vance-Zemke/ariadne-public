// Alliance Map theme (7 Dec 2026): right-click a station or structure in "Assets search" or "Full Asset Details":
// "Show route here" / "Set route now", the same rows as on the maps; the route ends at that station or structure
// (in a wormhole system the parts to the system are sent to EVE, and the route strip ends with "Dock at …")
import { MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ContextMenu } from 'primereact/contextmenu';
import { MenuItem } from 'primereact/menuitem';
import { useAllianceWhRouteMenu } from '@/hooks/Mapper/components/map/components/AllianceRegionMap/allianceWhRouteMenu';
import type { EndStation } from '@/hooks/Mapper/components/map/allianceDockDest.ts';
import routeClasses from '@/hooks/Mapper/components/map/components/AllianceRegionMap/AllianceRegionMap.module.scss';

export const useStationRouteMenu = () => {
  const ref = useRef<ContextMenu>(null);
  const [target, setTarget] = useState<{ st: EndStation; e: ReactMouseEvent } | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const getItems = useAllianceWhRouteMenu(target?.st.sys, !!target, target?.st);
  useEffect(() => {
    if (!target) return;
    setItems(getItems());
    ref.current?.show(target.e);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  const open = (e: ReactMouseEvent, st: EndStation) => {
    e.preventDefault();
    e.stopPropagation();
    setTarget({ st, e });
  };
  const menu = (
    <ContextMenu
      className={clsx('min-w-[200px]', routeClasses.Menu)}
      model={items}
      ref={ref}
      appendTo={document.body}
      autoZIndex
      baseZIndex={2000}
    />
  );
  return { open, menu };
};
