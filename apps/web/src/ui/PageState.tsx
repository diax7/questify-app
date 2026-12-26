"use client";

import { createContext, useContext, type ReactNode } from "react";

const StateContext = createContext<ReactNode>(null);
const TabsContext = createContext<ReactNode>(null);

/** The chip beside a title inside, where the page passes none itself: an event's Overview says that it is not open yet. */
export function PageStateScope({
  state,
  children,
}: Readonly<{ state: ReactNode; children: ReactNode }>) {
  return <StateContext.Provider value={state}>{children}</StateContext.Provider>;
}

/** What the surrounding pages say beside their title; nothing outside such a scope. */
export function PageState() {
  return useContext(StateContext);
}

/** The sister pages of the pages inside, which each of them shows as tabs under its title. */
export function PageTabsScope({
  tabs,
  children,
}: Readonly<{ tabs: ReactNode; children: ReactNode }>) {
  return <TabsContext.Provider value={tabs}>{children}</TabsContext.Provider>;
}

/** The tabs of the surrounding pages: `PageHeader` draws them, and `PageSkeleton` while a page is on its way. */
export function SisterPages() {
  return useContext(TabsContext);
}
