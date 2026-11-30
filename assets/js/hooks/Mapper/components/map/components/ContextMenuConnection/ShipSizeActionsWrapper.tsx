import { ShipSizeStatus } from '@/hooks/Mapper/types';
import { LayoutEventBlocker } from '@/hooks/Mapper/components/ui-kit';
import { WdShipSizeSelector, WdShipSizeSelectorProps } from '@/hooks/Mapper/components/ui-kit/WdShipSizeSelector.tsx';

export const ShipSizeActionsWrapper = (props: WdShipSizeSelectorProps) => {
  return (
    <LayoutEventBlocker className="flex flex-col gap-1 w-[100%] h-full px-2 pt-[4px]">
      <div className="text-[12px] text-stone-500 font-semibold">Ship size:</div>

      {/* Alliance Map theme: click the picked size again to go back to the default (L) */}
      <WdShipSizeSelector deselectValue={ShipSizeStatus.large} {...props} />
    </LayoutEventBlocker>
  );
};
