import {
  DEFAULT_COMPOSED_LAYOUT,
  DEFAULT_TERMS,
  NO_EVENT_TEXTS,
  type AccentKey,
  type ComposedConfig,
  type ComposedLayout,
  type LocalizedText,
  type EventTerms,
  type EventTexts,
} from "@questify/shared";
import { useCallback, useEffect, useState } from "react";
import { api, keyValueStore } from "#src/api/app-session.ts";
import { useReturn } from "#src/api/use-fresh.ts";
import { helpDeskOn, loadEventConfig, locationQuestsOn, nfcTagsOn } from "#src/config/remote.ts";
import { livePollSecondsOf } from "#src/event/polls.ts";

/** The event's logo and banner (T-602b): organizer image ids, null for Questify's own art. */
export type EventImages = Readonly<{ logo: string | null; banner: string | null }>;

const imagesOf = (branding: ComposedConfig["branding"] | undefined): EventImages => ({
  logo: branding?.logo ?? null,
  banner: branding?.banner ?? null,
});

export type EventSettings = Readonly<{
  terms: EventTerms;
  /** The labels the event renamed (FR-1843, T-614), per language; none until the configuration says so. */
  texts: EventTexts;
  locationOn: boolean;
  nfcOn: boolean;
  helpOn: boolean;
  livePollSeconds: number;
  /** Whether an event feature is on: until the configuration says off, so nothing flashes away while it loads. */
  featureOn: (feature: string) => boolean;
  /** The event's accent colour (T-602, FR-1023), or null for Questify green. */
  accent: AccentKey | null;
  /** The event's logo and banner image ids (T-602b), null for Questify's own art. */
  images: EventImages;
  /** The event's bar and Home blocks to show, in order (T-606); Questify's own until the configuration says otherwise. */
  layout: ComposedLayout;
  /** Why play is paused in this event (T-703b, FR-1771), in both languages; null while it runs. */
  maintenance: LocalizedText | null;
}>;

/**
 * The event's configuration for the screens (its words, FR-404, FR-940; its switches; its accent): the event's cached copy
 * first, so nothing flashes, then the fresh one, read again when the app is in front again or the connection is back.
 * With neither, the screens keep Questify's defaults (every switch read as off where off is the safe side, such as location).
 */
export function useEventConfig(eventId: string): EventSettings {
  const [terms, setTerms] = useState<EventTerms>(DEFAULT_TERMS);
  const [locationOn, setLocationOn] = useState(false);
  const [nfcOn, setNfcOn] = useState(true);
  const [helpOn, setHelpOn] = useState(true);
  const [livePollSeconds, setLivePollSeconds] = useState(() => livePollSecondsOf(undefined));
  const [config, setConfig] = useState<ComposedConfig | undefined>(undefined);
  const [maintenance, setMaintenance] = useState<LocalizedText | null>(null);
  const [reads, setReads] = useState(0);
  useReturn(() => setReads((count) => count + 1));
  useEffect(() => {
    // Another event never keeps the last one's words, even for the moment before its own load.
    setTerms(DEFAULT_TERMS);
    setLocationOn(false);
    setConfig(undefined);
    setMaintenance(null);
  }, [eventId]);
  useEffect(() => {
    let current = true;
    void loadEventConfig({ client: api.session, store: keyValueStore }, eventId, (loaded) => {
      if (current) {
        setTerms(loaded.terms);
        setConfig(loaded);
        setMaintenance(loaded.maintenance);
        setLocationOn(locationQuestsOn(loaded));
        setNfcOn(nfcTagsOn(loaded));
        setHelpOn(helpDeskOn(loaded));
        setLivePollSeconds(livePollSecondsOf(loaded));
      }
    });
    return () => {
      current = false;
    };
  }, [eventId, reads]);
  const featureOn = useCallback(
    (feature: string) => config?.features[feature]?.enabled !== false,
    [config],
  );
  return {
    terms,
    texts: config?.texts ?? NO_EVENT_TEXTS,
    locationOn,
    nfcOn,
    helpOn,
    livePollSeconds,
    featureOn,
    accent: config?.branding.accent ?? null,
    images: imagesOf(config?.branding),
    layout: config?.layout ?? DEFAULT_COMPOSED_LAYOUT,
    maintenance,
  };
}
