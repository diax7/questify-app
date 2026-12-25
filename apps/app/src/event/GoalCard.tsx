import { formatNumber, type PresentedBySponsor } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Meter } from "#src/components/Meter.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { goalState } from "#src/event/goal.ts";
import type { Goal } from "#src/event/home-api.ts";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import { prizeArt } from "#src/event/prize-art.ts";
import { unlockLine } from "#src/event/unlock.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";

type Props = Readonly<{
  eventId: string;
  goal: Goal;
  zone: string;
  onPress: () => void;
  /** Its drawing where the page knows its kind and its shelf; from the name alone it may be another one. */
  art?: ArtName;
  /** What else the page knows of it, under its name, and who gives it (FR-1303): for a page that shows it nowhere else. */
  facts?: ReactNode;
  sponsor?: PresentedBySponsor | undefined;
  /** It cannot be reserved now, whatever the points say: it opens later, or only the desk sells it. `facts` say which. */
  shut?: boolean;
}>;

const PICTURE = 88;

/** How far it is: the way still to go, what holds it back, or that it is time to reserve it. */
function Progress({
  goal,
  zone,
  onPress,
  shut,
}: Pick<Props, "goal" | "zone" | "onPress"> & Readonly<{ shut: boolean }>) {
  const { t, language } = useI18n();
  const state = goalState(goal);
  if (state === "gone") return <Tag label={t("rewards.soldOut")} />;
  if (state === "locked" && goal.communityLock !== null) {
    const { key, values } = unlockLine(goal.communityLock, language, zone);
    return (
      <AppText muted style={s.small}>
        {t(key, values)}
      </AppText>
    );
  }
  if (state === "ready")
    return shut ? null : (
      <Button
        label={t("market.reserveFor", { cost: formatNumber(goal.price, language) })}
        onPress={onPress}
      />
    );
  const left = t("market.remaining", { count: formatNumber(goal.left, language) });
  return (
    <View style={s.way}>
      <Meter value={goal.price - goal.left} goal={goal.price} label={left} />
      <AppText muted style={s.small}>
        {left}
      </AppText>
    </View>
  );
}

/**
 * The reward a player saves for (FR-803, FR-422): the one they pinned, or the next in reach, with its picture and how far it
 * still is. It shines once it can be reserved.
 */
export function GoalCard({
  eventId,
  goal,
  zone,
  onPress,
  art = prizeArt(goal.name),
  facts,
  sponsor,
  shut = false,
}: Props) {
  const { t, language } = useI18n();
  const name = textIn(goal.name, language);
  const ready = !shut && goalState(goal) === "ready";
  const drawn = <Art name={art} size={PICTURE} dim={goal.soldOut} />;
  return (
    <Section title={t(goal.pinned ? "goal.title" : "goal.next")}>
      <Card
        tone={ready ? "glow" : "ivory"}
        // Its button is the way when there is one; else the card is.
        onPress={ready ? undefined : onPress}
        hint={ready ? undefined : t("goal.open")}
      >
        <View style={s.row}>
          <OrganizerImage
            eventId={eventId}
            imageId={goal.image}
            label={name}
            style={s.picture}
            fallback={drawn}
          />
          <View style={s.words}>
            <AppText variant="title" numberOfLines={2} style={s.name}>
              {name}
            </AppText>
            {facts}
            <Progress goal={goal} zone={zone} onPress={onPress} shut={shut} />
            <PresentedBy small sponsor={sponsor} />
          </View>
        </View>
      </Card>
    </Section>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  picture: { width: PICTURE, height: PICTURE, borderRadius: 16 },
  words: { flex: 1, gap: 8 },
  name: { fontSize: 18, lineHeight: 27 },
  way: { gap: 6 },
  small: { fontSize: 14, lineHeight: 21 },
});
