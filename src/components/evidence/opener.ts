// The control that opened the evidence drawer, so closing the drawer can hand focus back to it.
// Kept outside React because the control and the drawer are rendered by different server
// components and only meet in the browser.
let opener: HTMLElement | null = null;

export const rememberOpener = (el: HTMLElement | null) => {
  opener = el;
};

export function restoreOpener(): boolean {
  const el = opener;
  opener = null;
  if (el && el.isConnected) {
    el.focus();
    return true;
  }
  return false;
}
