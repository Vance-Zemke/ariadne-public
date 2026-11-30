/* eslint-disable @typescript-eslint/no-unused-vars */
// Ariadne - region layouts: the region map draws the layouts of alliance-kspace.json as they are.
export type LayoutPos = Record<string, [number, number]>;
export type LayoutPins = Record<string, [number, number][]>;

const NO_PINS: LayoutPins = {};
const NO_LINES = new Map<string, { x: number; y: number }[]>();

export const useLayoutEditsVersion = () => 0;
export const isLayoutEditing = () => false;
export const isEditsOn = () => false;
export const getEditGateW = () => 2.5;
export const getInfoMaxed = () => false;
export const layoutWithEdits = (base: LayoutPos, _regionId: string): LayoutPos => base;
export const pinsToDraw = (_regionId: string): LayoutPins => NO_PINS;
export const orientedPins = (
  _lines: [string, string][],
  _regionPins: LayoutPins,
  _scale: number,
): Map<string, { x: number; y: number }[]> => NO_LINES;
