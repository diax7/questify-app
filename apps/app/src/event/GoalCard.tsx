import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, formatNumber, type PresentedBySponsor } from "@questify/shared";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { Button } from "#src/components/Controls.tsx";
import { useSmallPhone } from "#src/components/small-phone.ts";
import { Tag } from "#src/components/Tag.tsx";
import { goalState } from "#src/event/goal.ts";
import type { Goal } from "#src/event/home-api.ts";
import { OrganizerImage } from "#src/event/OrganizerImage.tsx";
import { PresentedBy } from "#src/event/PresentedBy.tsx";
import { prizeArt } from "#src/event/prize-art.ts";
import { ToGo } from "#src/event/ToGo.tsx";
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
  /** Its title stands on the card, for a page where every line counts; else over it, as over every part of a page. */
  inside?: boolean;
}>;

/** What the prize is to the player. */
const titleOf = ({ pinned }: Goal) => (pinned ? "goal.title" : "goal.next");

/** The title where it stands on the card itself, with the flag a prize is pinned by on its sheet. */
function Title({ goal, spoken }: Readonly<{ goal: Goal; spoken: boolean }>) {
  const { t } = useI18n();
  return (
    <View style={s.title}>
      <Ionicons name={goal.pinned ? "flag" : "flag-outline"} size={15} color={c.pine} aria-hidden />
      <AppText
        muted
        variant="label"
        accessibilityRole={spoken ? "header" : undefined}
        style={s.small}
      >
        {t(titleOf(goal))}
      </AppText>
    </View>
  );
}

/** How far it is: the way still to go, what holds it back, or that it is time to reserve it. */
function Progress({
  goal,
  zone,
  onPress,
  shut,
  small,
}: Pick<Props, "goal" | "zone" | "onPress"> & Readonly<Record<"shut" | "small", boolean>>) {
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
      <View style={!small && s.beside}>
        <Button
          label={t("market.reserveFor", { cost: formatNumber(goal.price, language) })}
          onPress={onPress}
        />
      </View>
    );
  return <ToGo price={goal.price} missing={goal.left} />;
}

/** The prize with its picture and what there is to say of it; the `way` to it lies under both on a small phone. */
function About({
  eventId,
  goal,
  art = prizeArt(goal.name),
  facts,
  sponsor,
  title,
  way,
  small,
}: Pick<Props, "eventId" | "goal" | "art" | "facts" | "sponsor"> &
  Readonly<{ title: ReactNode; way: ReactNode; small: boolean }>) {
  const { language } = useI18n();
  const name = textIn(goal.name, language);
  const size = small ? PICTURE.small : PICTURE.usual;
  return (
    <>
      <View style={s.row}>
        <OrganizerImage
          eventId={eventId}
          imageId={goal.image}
          label={name}
          size="small"
          style={[s.picture, { width: size, height: size }]}
          fallback={<Art name={art} size={size} dim={goal.soldOut} />}
        />
        <View style={[s.words, small && s.close]}>
          {title}
          <AppText variant="title" numberOfLines={2} style={small ? s.less : s.name}>
            {name}
          </AppText>
          {facts}
          {small ? null : way}
          <PresentedBy small sponsor={sponsor} />
        </View>
      </View>
      {small ? way : null}
    </>
  );
}

/**
 * The reward a player saves for (FR-803, FR-422): the one they pinned, or the next in reach, with its picture and how far it
 * still is. It shines once it can be reserved.
 */
export function GoalCard({ zone, onPress, shut = false, inside, ...prize }: Props) {
  const { t } = useI18n();
  const small = useSmallPhone() && inside === true;
  const { goal } = prize;
  const ready = !shut && goalState(goal) === "ready";
  // Its button is the way when there is one; else the card is.
  const look = ready
    ? ({ tone: "glow" } as const)
    : ({ tone: "ivory", onPress, hint: t("goal.open") } as const);
  const card = (
    <Card {...look} style={small && s.tight}>
      <About
        {...prize}
        small={small}
        title={inside === true ? <Title goal={goal} spoken={ready} /> : null}
        way={<Progress goal={goal} zone={zone} onPress={onPress} shut={shut} small={small} />}
      />
    </Card>
  );
  return inside === true ? card : <Section title={t(titleOf(goal))}>{card}</Section>;
}

const PICTURE = { usual: 88, small: 72 } as const;

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  picture: { borderRadius: 16 },
  tight: { gap: 8, padding: 11 },
  words: { flex: 1, gap: 8 },
  close: { gap: 4 },
  title: { flexDirection: "row", alignItems: "center", gap: 5 },
  // Beside the picture the button is no wider than a hand needs, however wide the page is.
  beside: { maxWidth: 240 },
  name: { fontSize: 18, lineHeight: 27 },
  less: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 21 },
});
