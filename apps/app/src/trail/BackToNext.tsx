import { Art } from "#src/art/Art.tsx";
import { pictureKind, questArt } from "#src/art/meaning.ts";
import { BackPill } from "#src/components/BackPill.tsx";
import type { Quest } from "#src/event/quests-api.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Away } from "#src/trail/trail-view.ts";

/** The way back to the next stop for a player who has gone up or down the road. It is there only while that stop is not. */
export function BackToNext({
  quest,
  away,
  onPress,
}: Readonly<{
  quest: Pick<Quest, "type" | "title" | "submission"> | null;
  away: Away;
  onPress: () => void;
}>) {
  const { t, language } = useI18n();
  const word = t("eventHome.upNext");
  const way =
    away === null || quest === null
      ? null
      : {
          art: <Art name={questArt(pictureKind(quest)).icon} size={32} />,
          word,
          said: `${word}: ${textIn(quest.title, language)}`,
          away,
        };
  return <BackPill way={way} onPress={onPress} />;
}
