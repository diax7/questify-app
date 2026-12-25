import { router } from "expo-router";
import type { ReactNode } from "react";
import { useWindowDimensions } from "react-native";
import { useSignal } from "#src/api/signal.ts";
import type { Pull } from "#src/api/use-fresh.ts";
import { IDEA_ART } from "#src/art/meaning.ts";
import { Screen } from "#src/components/Screen.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { gameTitle, type GameKind } from "#src/daily/daily-lines.ts";
import type { DailyRead } from "#src/daily/use-daily.ts";
import { NightPlace, OnSand } from "#src/home/NightPlace.tsx";
import { useI18n } from "#src/i18n/provider.tsx";

type Period = Readonly<{ startsOn: string; endsOn: string }>;

/** The frame of both daily games: their place by night, the way back, and the game's name, today's or this week's (CW-19). */
export function GamePage({
  kind,
  period,
  ...page
}: Readonly<{
  kind: GameKind;
  period?: Period | undefined;
  action?: ReactNode;
  scroll?: boolean;
  /** For a page that scrolls. The word's board stands still under the thumbs: it is read again by itself. */
  pull?: Pull;
  footer?: ReactNode;
  children: ReactNode;
}>) {
  const { t } = useI18n();
  const title = gameTitle(kind, period, t);
  // On the smallest phones a long name shares its line with the switch of the word's language.
  const tight = useWindowDimensions().width < 360 && page.action !== undefined && title.length > 12;
  return (
    <Screen
      {...page}
      tone="night"
      backdrop={<NightPlace corner={kind === "word" ? "well" : "pond"} />}
      back="/home"
      title={title}
      fine={tight}
    />
  );
}

/** What stands in the game's place: its outline while it is on its way, a failed read, or that there is none today. */
export function NoGame({
  kind,
  read,
  outline,
}: Readonly<{ kind: GameKind; read: DailyRead; outline: ReactNode }>) {
  const { t } = useI18n();
  // With no connection a first read has nothing to wait for.
  const lost = useSignal() === "lost";
  if (read.daily === null && !read.failed && !lost) return <>{outline}</>;
  return (
    <OnSand>
      {read.daily === null ? (
        <Failed onRetry={read.load} />
      ) : (
        <StateView
          art={kind === "word" ? IDEA_ART.dailyWord : IDEA_ART.dailyChallenge}
          title={t(kind === "word" ? "daily.word.none" : "daily.challenge.none")}
          action={{
            label: t("questifyQuests.title"),
            onPress: () => router.replace("/questify-quests"),
          }}
        />
      )}
    </OnSand>
  );
}
