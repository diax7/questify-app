import { joinList, type Language, type MessageKey } from "@questify/shared";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Section } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { QuestFacts } from "#src/event/QuestFacts.tsx";
import { useI18n } from "#src/i18n/provider.tsx";
import type { Translate } from "#src/i18n/words.ts";
import { Sign } from "#src/places/Pin.tsx";
import { QuestLead } from "#src/places/SpotCard.tsx";
import type { Spot } from "#src/places/spots.ts";
import { Worth } from "#src/trail/Stop.tsx";

/** So many are drawn at first; a venue may have hundreds. */
const FIRST = 30;

type Choosing = Readonly<{ chosen: string | undefined; onChoose: (spot: Spot) => void }>;

/** What a quest gives and where it is; how long it takes is on its card. */
const Facts = ({ quest }: Pick<Spot, "quest">) =>
  quest === null ? null : (
    <View style={s.facts}>
      <Worth view={quest.view} />
      {quest.facts === null ? null : (
        <QuestFacts quest={{ placeName: quest.facts.placeName, minutes: null }} whole />
      )}
    </View>
  );

/** The player was scanned there last. */
function Here({ here }: Pick<Spot, "here">) {
  const { t } = useI18n();
  return here ? <Tag label={t("mapsView.here")} tone="good" /> : null;
}

/** The name of a quest's row, with all that stands on it. A place is called what can be read. */
function saidOf({ quest, here }: Spot, t: Translate, language: Language): string | undefined {
  if (quest === null) return undefined;
  return joinList([quest.view.said, ...(here ? [t("mapsView.here")] : [])], language);
}

/** Everything that is on the map, by name. A tap lifts its pin, as a tap on the pin does. */
export function SpotRows({
  spots,
  chosen,
  onChoose,
}: Choosing & Readonly<{ spots: readonly Spot[] }>) {
  const { t, language } = useI18n();
  return (
    <Rows>
      {spots.map((spot) => (
        <Row
          key={spot.id}
          lead={
            spot.quest === null ? (
              <Sign face={spot.face} size={44} />
            ) : (
              <QuestLead quest={spot.quest} size={44} />
            )
          }
          title={spot.name}
          note={spot.quest === null ? spot.details : undefined}
          facts={<Facts quest={spot.quest} />}
          label={saidOf(spot, t, language)}
          end={<Here here={spot.here} />}
          selected={spot.id === chosen}
          onPress={() => onChoose(spot)}
        />
      ))}
    </Rows>
  );
}

const KINDS = [
  ["quest", "nav.quests"],
  ["place", "places.places"],
  ["service", "places.services"],
] as const satisfies readonly (readonly [Spot["kind"], MessageKey])[];

function Kind({
  title,
  spots,
  ...choosing
}: Choosing & Readonly<{ title: string; spots: readonly Spot[] }>) {
  const { t } = useI18n();
  const [shown, setShown] = useState(FIRST);
  if (spots.length === 0) return null;
  return (
    <Section title={title}>
      <SpotRows spots={spots.slice(0, shown)} {...choosing} />
      {spots.length > shown ? (
        <Button kind="quiet" label={t("places.more")} onPress={() => setShown(shown + FIRST * 2)} />
      ) : null}
    </Section>
  );
}

/** The quests of a map, then its places, then its services. */
export function SpotList({ spots, ...choosing }: Choosing & Readonly<{ spots: readonly Spot[] }>) {
  const { t } = useI18n();
  return (
    <View style={s.list}>
      {KINDS.map(([kind, title]) => (
        <Kind
          key={kind}
          title={t(title)}
          spots={spots.filter((spot) => spot.kind === kind)}
          {...choosing}
        />
      ))}
    </View>
  );
}

const s = StyleSheet.create({ list: { gap: 14 }, facts: { gap: 1, paddingTop: 2 } });
