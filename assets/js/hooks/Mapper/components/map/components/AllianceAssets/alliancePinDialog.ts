import type { SyntheticEvent } from 'react';

// Alliance Map theme (15 Dec 2026): a window made bigger or smaller by its corner keeps its top left corner where it is.
// PrimeReact's Dialog doubles every mouse move while a window has no left / top of its own, because it takes the window
// to be in the middle of the screen and growing both ways: the corner ran ahead of the mouse in the windows near the
// top, and the top edge moved in the ones in the middle. Writing the window's place into its style first stops both
export const pinDialog = (event: SyntheticEvent | Event) => {
  const win = (event.target as HTMLElement | null)?.closest<HTMLElement>('.p-dialog');
  if (!win) return;
  const { left, top } = win.getBoundingClientRect();
  win.style.margin = '0';
  win.style.position = 'fixed';
  // never 0: PrimeReact reads 0 as "has no place of its own"
  win.style.left = `${Math.round(left) || 1}px`;
  win.style.top = `${Math.round(top) || 1}px`;
};
