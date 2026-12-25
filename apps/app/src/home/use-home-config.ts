import type { ComposedConfig, LocalizedText } from "@questify/shared";
import { createContext, useCallback, useContext, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useFresh } from "#src/api/use-fresh.ts";
import { loadPlatformConfig } from "#src/config/remote.ts";

export type PlatformRead = Readonly<{
  /** Undefined until a copy exists, so Home draws its default order. */
  config: ComposedConfig | undefined;
  /** Reads it again, never two at once: a page that shows it does so with its own parts. */
  again: () => Promise<void>;
}>;

/**
 * The platform's configuration for the pages outside an event: the last working copy at once, then the fresh one, and
 * again whenever the page is looked at (`useFresh`), so nobody reads of a pause that is over.
 */
export function useHomeConfig(): PlatformRead {
  const [config, setConfig] = useState<ComposedConfig | undefined>(undefined);
  const read = useCallback(
    () => loadPlatformConfig({ client: api.client, store: keyValueStore }, setConfig),
    [],
  );
  return { config, again: useFresh(read) };
}

/** Why nothing can be played now, in the words of Questify's team, for a game's own page; null while play runs. */
export const usePause = (): LocalizedText | null => useHomeConfig().config?.maintenance ?? null;

/** One read for all the tabs outside an event: `PlatformProvider` holds it. */
export const PlatformContext = createContext<PlatformRead>({
  config: undefined,
  again: async () => undefined,
});

export const usePlatform = (): PlatformRead => useContext(PlatformContext);
