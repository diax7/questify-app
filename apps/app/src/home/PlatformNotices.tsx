import type { ComposedConfig, Language } from "@questify/shared";
import { useMemo, type ReactNode } from "react";
import { View } from "react-native";
import { IDEA_ART } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import { Note } from "#src/components/Note.tsx";
import { bannerMessage, maintenanceMessage, switchedOffMessages } from "#src/config/notices.ts";
import { useClock } from "#src/event/use-clock.ts";
import { PlatformContext, useHomeConfig, usePlatform } from "#src/home/use-home-config.ts";
import { useI18n } from "#src/i18n/provider.tsx";

/** Questify's own configuration for the tabs outside an event: one read for the page they show and for what is said on it. */
export function PlatformProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { config, again } = useHomeConfig();
  const read = useMemo(() => ({ config, again }), [config, again]);
  return <PlatformContext.Provider value={read}>{children}</PlatformContext.Provider>;
}

/** `pause`: why nothing can be played now. `news`: all the rest, which changes nothing about what a player can do here. */
type Kind = "pause" | "news";
export type Notice = Readonly<{ kind: Kind; art: ArtName; text: string }>;

/** Why play is paused, Questify's own news while its window is open, and what is switched off; one text only once. */
function noticesOf(
  config: ComposedConfig | undefined,
  language: Language,
  now: number,
): readonly Notice[] {
  const paused = maintenanceMessage(config, language);
  const news = bannerMessage(config, language, now);
  const all: readonly Notice[] = [
    ...(paused === null ? [] : [{ kind: "pause", art: IDEA_ART.time, text: paused } as const]),
    ...(news === null ? [] : [{ kind: "news", art: IDEA_ART.announcement, text: news } as const]),
    ...switchedOffMessages(config, language).map(
      (text) => ({ kind: "news", art: IDEA_ART.shut, text }) as const,
    ),
  ];
  return all.filter(({ text }, at) => all.findIndex((other) => other.text === text) === at);
}

/** What there is to say now: all of it, or only one kind. */
export function useNotices(only?: Kind): readonly Notice[] {
  const { language } = useI18n();
  const all = noticesOf(usePlatform().config, language, useClock());
  return only === undefined ? all : all.filter(({ kind }) => kind === only);
}

/**
 * What Questify says to everybody, in the words of its team (T-703, T-703b, FR-1769, FR-1771, FR-1772): under the header
 * of every page outside an event. On Home a pause stands before the first card, and the news where the platform's order
 * puts it. Nothing at all when there is nothing to say.
 */
export function PlatformNotices({ only }: Readonly<{ only?: Kind }>) {
  const notices = useNotices(only);
  if (notices.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      {notices.map(({ art, text }) => (
        <Note key={text} art={art} text={text} alert />
      ))}
    </View>
  );
}
