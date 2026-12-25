"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { consoleWaits } from "#src/lib/console-nav.ts";
import { readToday, type TodayAnswer } from "#src/lib/console-today.ts";
import type { Waits } from "#src/lib/menu-rows.ts";
import { afterChanges } from "#src/lib/post-json.ts";
import { useConsoleRead, type ConsoleRead } from "#src/lib/use-console-read.ts";
import { useKeptFocus } from "#src/lib/use-kept-focus.ts";

type Overview = Readonly<{
  /** How many things wait on each page, for the menu and the tabs. */
  waits: Waits;
  /** All of it, for the console's first page; null when this server answers another shape. */
  today: TodayAnswer | null;
}>;

const OVERVIEW_API = "/v1/admin/overview";
const EVERY_MS = 60_000;

const readOverview = (body: unknown): Overview => ({
  waits: consoleWaits(body),
  today: readToday(body),
});

const OverviewContext = createContext<
  Readonly<{ state: ConsoleRead<Overview>; reload: () => Promise<void> }>
>({ state: { kind: "loading" }, reload: async () => undefined });

/**
 * The console's overview, read once for the whole console: its menu shows what waits, its first page shows all of it.
 * It is read again every minute while the page is looked at, and right after anything in the console was changed.
 */
export function ConsoleScope({ children }: Readonly<{ children: ReactNode }>) {
  const { state, reload, refresh } = useConsoleRead(OVERVIEW_API, readOverview, EVERY_MS);
  useEffect(() => afterChanges("/v1/admin/", () => void refresh()), [refresh]);
  useKeptFocus();
  return <OverviewContext.Provider value={{ state, reload }}>{children}</OverviewContext.Provider>;
}

/** The overview for a page of the console, and the way to ask for it again. */
export const useOverview = () => useContext(OverviewContext);

const NOTHING: Waits = {};

/** What waits on each page of the console. Nothing is said while it is not known. */
export function useConsoleWaits(): Waits {
  const { state } = useOverview();
  return state.kind === "ready" ? state.value.waits : NOTHING;
}
