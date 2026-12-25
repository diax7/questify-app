import Ionicons from "@expo/vector-icons/Ionicons";
import {
  EXPEDITION as c,
  formatNumber,
  joinList,
  timeWindowLines,
  type Language,
} from "@questify/shared";
import type { ComponentProps, ReactNode, Ref } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Art } from "#src/art/Art.tsx";
import type { ArtName } from "#src/art/registry.ts";
import { isolatedLtr } from "#src/auth/sign-in-api.ts";
import { AppText } from "#src/components/AppText.tsx";
import type { LineIcon } from "#src/components/Row.tsx";
import { Tag } from "#src/components/Tag.tsx";
import { countdown } from "#src/event/countdown.ts";
import { useI18n, type I18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { CardFace, DoorCard } from "#src/join/door.ts";
import { Fold } from "#src/motion/Fold.tsx";

/** What an event is doing now: on, or how long until it begins. Null when there is nothing to say. */
export function statusOf(
  face: CardFace,
  { t, language }: Pick<I18n, "t" | "language">,
): ComponentProps<typeof Tag> | null {
  if (face.statusNow === "live")
    return { tone: "good", icon: "radio-outline", label: t("home.live") };
  if (face.statusNow !== "scheduled" || face.times === null) return null;
  const { starts, ends } = face.times;
  const times = { statusNow: "scheduled", startsAt: starts, endsAt: ends };
  const left = countdown(times, Date.now(), language);
  if (left === null || left.kind !== "starts") return null;
  const label =
    left.span === null ? t("eventHome.startsSoon") : t("eventHome.startsIn", { span: left.span });
  return { icon: "hourglass-outline", label };
}

function Fact({ lead, children }: Readonly<{ lead: ReactNode; children: ReactNode }>) {
  return (
    <View style={s.fact}>
      <View style={s.lead}>{lead}</View>
      <View style={s.words}>{children}</View>
    </View>
  );
}

const Icon = ({ name }: Readonly<{ name: LineIcon }>) => (
  <Ionicons name={name} size={21} color={c.leather} aria-hidden />
);

/** A line of the facts that leads further, as high as a thumb needs. */
export function FactLink({
  lead,
  title,
  end,
  onPress,
}: Readonly<{ lead: ReactNode; title: string; end?: ReactNode; onPress: () => void }>) {
  const { rtl } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [s.fact, s.link, pressed && s.pressed]}
    >
      <View style={s.lead}>{lead}</View>
      <AppText variant="label" style={s.text}>
        {title}
      </AppText>
      {end}
      <Ionicons
        name={rtl ? "chevron-back" : "chevron-forward"}
        size={18}
        color={c.leather}
        aria-hidden
      />
    </Pressable>
  );
}

/** When it is, in the event's own time: the start over the end, so both are read at a glance. */
function When({ times }: Readonly<{ times: NonNullable<CardFace["times"]> }>) {
  const { language } = useI18n();
  const lines = timeWindowLines(new Date(times.starts), new Date(times.ends), times.zone, language);
  return (
    <Fact lead={<Art name="calendar" size={30} />}>
      <AppText variant="label" style={s.text}>
        {lines.join("\n")}
      </AppText>
    </Fact>
  );
}

/** Domains read left to right inside an Arabic sentence. */
const domainWords = (domain: string) => isolatedLtr(`@${domain}`);

/** Who may join, when the event takes only some: a person sees it before they start. */
function Locks({ rules }: Pick<DoorCard, "rules">) {
  const { t, language } = useI18n();
  const { guestListOnly, emailDomains } = rules;
  return (
    <>
      {guestListOnly ? (
        <Fact lead={<Icon name="mail-outline" />}>
          <AppText style={s.text}>{t("joinCard.inviteOnly")}</AppText>
        </Fact>
      ) : null}
      {emailDomains.length === 0 ? null : (
        <Fact lead={<Icon name="at-outline" />}>
          <AppText style={s.text}>
            {t("joinCard.domains", { domains: joinList(emailDomains.map(domainWords), language) })}
          </AppText>
        </Fact>
      )}
    </>
  );
}

/** The welcome points in the event's own coin, until they are in the purse: they fly from `from`. */
function Welcome({
  points,
  coin,
  from,
  there,
}: Readonly<{ points: number; coin: ArtName; from: Ref<View>; there: boolean }>) {
  const { t, language } = useI18n();
  return (
    <Fold open={there}>
      <Fact
        lead={
          <View ref={from} collapsable={false}>
            <Art name={coin} size={28} />
          </View>
        }
      >
        <AppText variant="label" style={s.text}>
          {t("history.welcome")}
        </AppText>
        <AppText variant="label" style={s.amount}>
          {`\u200e+${formatNumber(points, language)}`}
        </AppText>
      </Fact>
    </Fold>
  );
}

const placeOf = ({ face }: DoorCard, language: Language) =>
  face.venue === null ? "" : textIn(face.venue, language);

/** Whether there is anything to say besides its welcome points and what leads further. */
export const hasFacts = (card: DoorCard): boolean =>
  card.face.times !== null ||
  placeOf(card, "en") !== "" ||
  card.rules.guestListOnly ||
  card.rules.emailDomains.length > 0;

/**
 * When it is, where it is, what a person gets for coming, and who may come: the facts of the card, never a sentence about
 * them (ADR-370).
 */
export function CardFacts({
  card,
  locks,
  welcome,
  from,
}: Readonly<{
  card: DoorCard;
  /** Whether the person still stands outside, where it matters who may come in. */
  locks: boolean;
  /** The points for joining while they are not in the purse yet; null without any. */
  welcome: Readonly<{ points: number; there: boolean }> | null;
  /** Where those points fly from. */
  from: Ref<View>;
}>) {
  const { language } = useI18n();
  const { times, coin } = card.face;
  const place = placeOf(card, language);
  return (
    <View>
      {times === null ? null : <When times={times} />}
      {place === "" ? null : (
        <Fact lead={<Icon name="location-outline" />}>
          <AppText variant="label" style={s.text}>
            {place}
          </AppText>
        </Fact>
      )}
      {locks ? <Locks rules={card.rules} /> : null}
      {welcome === null ? null : <Welcome {...welcome} coin={coin} from={from} />}
    </View>
  );
}

const s = StyleSheet.create({
  fact: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40, paddingVertical: 4 },
  link: { minHeight: c.target },
  pressed: { opacity: 0.6 },
  lead: { width: 32, alignItems: "center" },
  words: { flex: 1, flexDirection: "row", alignItems: "center", columnGap: 10 },
  text: { flexShrink: 1, flexGrow: 1, fontSize: 15, lineHeight: 22 },
  amount: { fontSize: 17, lineHeight: 24, color: c.brassInk },
});
