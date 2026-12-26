import { EXPEDITION as c, toLocalInput } from "@questify/shared";
import { StyleSheet, View } from "react-native";
import { usePull } from "#src/api/use-fresh.ts";
import { Art } from "#src/art/Art.tsx";
import { CURRENCY_ART } from "#src/art/meaning.ts";
import { CurrencyIcon } from "#src/components/Amount.tsx";
import { AppText } from "#src/components/AppText.tsx";
import { Button } from "#src/components/Controls.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Failed, StateView } from "#src/components/StateView.tsx";
import { useRoomBeside } from "#src/components/TextRoom.tsx";
import type { ActivityEntry } from "#src/event/activity-api.ts";
import { amountLabel, amountText, knownIcon } from "#src/event/amount.ts";
import { useEvent, useTerms } from "#src/event/EventContext.tsx";
import { EventPage } from "#src/event/EventScreen.tsx";
import { PurseChip } from "#src/event/PurseChip.tsx";
import { useBalance } from "#src/event/purse.ts";
import { useQuestList } from "#src/event/quest-list.ts";
import { useZone } from "#src/event/use-zone.ts";
import { openWay } from "#src/event/ways.ts";
import { daysText } from "#src/event/when.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { ListSkeleton } from "#src/motion/Skeleton.tsx";
import { sealKind } from "#src/seal/kind.ts";
import {
  daysOf,
  historyArt,
  historyWords,
  isSealed,
  movedBy,
  signed,
  tells,
  waits,
  type Moved,
} from "#src/souk/history.ts";
import { useHistory } from "#src/souk/use-history.ts";

/** What a line moved. The coin stands beside what can be spent, and nowhere in an event without a shop (ADR-873). */
function Sum({ moved: { amount, spendable }, shop }: Readonly<{ moved: Moved; shop: boolean }>) {
  const { t, language } = useI18n();
  const terms = useTerms();
  const shown = signed(amount, language);
  return (
    <View style={s.sum}>
      {spendable && shop ? <CurrencyIcon size={20} /> : null}
      <AppText
        variant="label"
        accessibilityLabel={amountLabel(t, terms, language, shown)}
        style={[s.amount, amount > 0 && s.up]}
      >
        {shown}
      </AppText>
    </View>
  );
}

/** The column of the amounts holds what is booked, and the desk's seal beside a prize that was picked up. */
function booked(entry: ActivityEntry, shop: boolean) {
  if (isSealed(entry)) return <Art name="check" size={22} />;
  const moved = movedBy(entry);
  return moved === null ? null : <Sum moved={moved} shop={shop} />;
}

/** What stands under the name of a line: what it was, and when; or that it waits, and what it may pay. */
function useNote(entry: ActivityEntry, about: string | null): string {
  const { t, language } = useI18n();
  const terms = useTerms();
  const zone = useZone();
  const { points, multiplier } = entry;
  const ranked = movedBy(entry)?.ranked ?? null;
  const parts =
    points === undefined
      ? [
          about,
          multiplier === null ? null : t("activity.boosted"),
          ranked === null ? null : `${t("town.rankPoints")} ${signed(ranked, language)}`,
          toLocalInput(new Date(entry.at), zone).slice(11),
        ]
      : [about, t("town.inReview"), amountText(t, terms, language, points)];
  return parts.filter((part) => part !== null).join(" · ");
}

/** One line of the record: its picture says what kind it is, its name what it was. It stands nowhere else, so it is whole. */
function Entry({
  entry,
  typeOf,
  shop,
}: Readonly<{
  entry: ActivityEntry;
  typeOf: (questId: string) => string | undefined;
  shop: boolean;
}>) {
  const { t, language } = useI18n();
  const { currency } = useTerms();
  const { title, about } = historyWords(entry, t, language);
  const beside = useRoomBeside();
  const moved = booked(entry, shop);
  return (
    <Row
      whole
      art={historyArt(entry, typeOf, CURRENCY_ART[knownIcon(currency.icon)])}
      title={title}
      note={useNote(entry, about)}
      facts={beside ? undefined : moved}
      end={beside ? moved : undefined}
    />
  );
}

/** The record: what waits for review first, then day by day. */
function Record({ entries }: Readonly<{ entries: readonly ActivityEntry[] }>) {
  const { language } = useI18n();
  const { eventId } = useEvent();
  const zone = useZone();
  const shop = useBalance(eventId) !== null;
  const quests = useQuestList(eventId)?.categories.flatMap((category) => category.quests);
  const typeOf = (questId: string) => sealKind(quests?.find(({ id }) => id === questId));
  const lines = (some: readonly ActivityEntry[]) => (
    <Rows>
      {some.map((entry) => (
        <Entry key={entry.id} entry={entry} typeOf={typeOf} shop={shop} />
      ))}
    </Rows>
  );
  const settled = entries.filter((entry) => !waits(entry));
  return (
    <>
      {lines(entries.filter(waits))}
      {daysOf(settled, zone).map(({ day, entries: some }) => (
        <View key={day} style={s.day}>
          <AppText variant="label" accessibilityRole="header" style={s.date}>
            {daysText({ startsAt: some[0]?.at ?? null, endsAt: null, timezone: zone }, language)}
          </AppText>
          {lines(some)}
        </View>
      ))}
    </>
  );
}

type Read = ReturnType<typeof useHistory>;

/** The way further back, or that the last step did not work. */
function Further({ more, further }: Pick<Read, "more" | "further">) {
  const { t } = useI18n();
  if (more === null) return null;
  if (further === "failed") return <Failed onRetry={more} size="section" />;
  return (
    <Button
      kind="quiet"
      label={t("home.more")}
      busy={further === "reads"}
      onPress={() => void more()}
    />
  );
}

function Inside({ record, without, again, ...rest }: Read) {
  const { t } = useI18n();
  const { eventId } = useEvent();
  if (without === "pending") return <StateView pose="wait" title={t("eventHome.pending")} />;
  if (record === null)
    return without === null ? <ListSkeleton rows={6} tall={64} /> : <Failed onRetry={again} />;
  const entries = record.entries.filter(tells);
  if (entries.length === 0 && record.nextCursor === null)
    return (
      <StateView
        art="backpack"
        title={t("history.empty")}
        action={{ label: t("town.start"), onPress: () => openWay("quests", eventId) }}
      />
    );
  return (
    <>
      <Record entries={entries} />
      <Further {...rest} />
    </>
  );
}

/** Every point a player earned, spent, lost or waits for in an event, each with its reason (FR-410). */
export function History({ eventId }: Readonly<{ eventId: string }>) {
  const { t } = useI18n();
  const read = useHistory(eventId);
  const pull = usePull(read.again);
  const balance = useBalance(eventId);
  return (
    <EventPage
      title={t("history.title")}
      scroll
      pull={pull}
      action={balance === null ? undefined : <PurseChip balance={balance} />}
    >
      <Inside {...read} />
    </EventPage>
  );
}

const s = StyleSheet.create({
  day: { gap: 6 },
  date: { fontSize: 14, lineHeight: 21, color: c.brassInk, paddingHorizontal: 4 },
  sum: { flexDirection: "row", alignItems: "center", gap: 5 },
  amount: { fontSize: 16, lineHeight: 24, fontVariant: ["tabular-nums"] },
  up: { color: c.pine },
});
