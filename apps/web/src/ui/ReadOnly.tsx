"use client";

import { createContext, useContext, type ReactNode } from "react";

const ReadOnly = createContext(false);

/** Around pages on which this person can change nothing (`isReadOnly`). What stands around them says why. */
export function ReadOnlyScope({
  readOnly,
  children,
}: Readonly<{ readOnly: boolean; children: ReactNode }>) {
  return <ReadOnly.Provider value={readOnly}>{children}</ReadOnly.Provider>;
}

/**
 * Whether nothing can be changed here. What a change ends in asks for itself: a page's main action, a form in a drawer,
 * the save bar and a switch. So a page only asks for what it draws beside them.
 */
export const useReadOnly = (): boolean => useContext(ReadOnly);
