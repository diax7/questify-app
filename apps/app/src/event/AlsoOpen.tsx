import { router } from "expo-router";
import { pictureKind, questArt } from "#src/art/meaning.ts";
import { Section } from "#src/components/Card.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { LARGE_WORDS, useWordScale } from "#src/components/TextRoom.tsx";
import { alsoOpen } from "#src/event/also-open.ts";
import { useQuestList } from "#src/event/quest-list.ts";
import { QuestFacts } from "#src/event/QuestFacts.tsx";
import { QuestValue } from "#src/event/QuestValue.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

/** What else a player could do now, with the way to all of it. */
export function AlsoOpen({
  eventId,
  named,
}: Readonly<{ eventId: string; named: readonly string[] }>) {
  const { t, language } = useI18n();
  const quests = alsoOpen(useQuestList(eventId), named);
  // Large words need the whole row: what it is worth then stands under the name with the rest.
  const large = useWordScale() >= LARGE_WORDS;
  if (quests.length === 0) return null;
  const open = (quest?: string) => () =>
    router.navigate({
      pathname: "/event/[eventId]/quests",
      params: { eventId, ...(quest === undefined ? {} : { quest }) },
    });
  return (
    <Section title={t("town.also")} action={{ label: t("journal.see"), onPress: open() }}>
      <Rows>
        {quests.map((quest) => (
          <Row
            key={quest.id}
            art={questArt(pictureKind(quest)).icon}
            title={textIn(quest.title, language)}
            facts={
              <QuestFacts quest={quest} whole>
                {large ? <QuestValue quest={quest} /> : null}
              </QuestFacts>
            }
            end={large ? undefined : <QuestValue quest={quest} />}
            onPress={open(quest.id)}
          />
        ))}
      </Rows>
    </Section>
  );
}
