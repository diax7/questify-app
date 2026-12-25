"use client";

import { createContext, useContext } from "react";

/** The sheet that holds the navigation on a narrow window. On a wide one the navigation is a column and never "open". */
export type ShellMenu = Readonly<{
  open: boolean;
  /** Opens it, or closes it when it is open. `from` is the control that asked: the focus returns to it. */
  toggle: (from: HTMLElement) => void;
  /** Goes to the search over the menu, and opens the sheet for it where the search is not in sight. */
  find: () => void;
}>;

export const ShellMenuContext = createContext<ShellMenu>({
  open: false,
  toggle: () => undefined,
  find: () => undefined,
});

/** For what opens the sheet beside the top bar's Menu button: the live event's bar, the search's button and its Ctrl K. */
export const useShellMenu = (): ShellMenu => useContext(ShellMenuContext);
