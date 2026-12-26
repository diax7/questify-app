import Ionicons from "@expo/vector-icons/Ionicons";
import { EXPEDITION as c, type MemberSponsor } from "@questify/shared";
import { memo, useCallback, useMemo, useState, type ReactNode } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import type { Pull } from "#src/api/use-fresh.ts";
import { Art } from "#src/art/Art.tsx";
import { pictureKind, questArt } from "#src/art/meaning.ts";
import { AppText } from "#src/components/AppText.tsx";
import { Card, Section } from "#src/components/Card.tsx";
import { pullControl } from "#src/components/pull-control.tsx";
import { Row, Rows } from "#src/components/Row.tsx";
import { Segmented } from "#src/components/Segmented.tsx";
import { StateView } from "#src/components/StateView.tsx";
import { PresentedBy, SponsorBanner } from "#src/event/PresentedBy.tsx";
import { Fact, QuestFacts } from "#src/event/QuestFacts.tsx";
import { FILTERS, filterQuests, type Selection } from "#src/event/quest-filter.ts";
import type { Category, Quest } from "#src/event/quests-api.ts";
import type { SponsorLookup } from "#src/event/sponsors.ts";
import { PAGE } from "#src/event/stage.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { isNamed, stageOf, type StageView } from "#src/trail/stage-state.ts";
import { PrizeTag } from "#src/trail/StageSign.tsx";
import { stopOf, type Speech, type StopView } from "#src/trail/stop-state.ts";
import { Worth } from "#src/trail/Stop.tsx";

const LABELS = {
  all: "trail.allFilter",
  open: "trail.availableFilter",
  done: "trail.completeFilter",
} as const;

type Shown = Readonly<{
  quest: Quest;
  view: StopView;
  sponsor: MemberSponsor | undefined;
  onOpen: (questId: string) => void;
}>;

/** The quest's picture: its seal once it is done, faint while it cannot be played. */
function Picture({
  quest,
  view,
  size,
}: Pick<Shown, "quest" | "view"> & Readonly<{ size: number }>) {
  const { icon, seal } = questArt(pictureKind(quest));
  const done = view.look === "done";
  return <Art name={done ? seal : icon} size={size} dim={!done && view.look !== "open"} />;
}

/** What a quest gives, where it is and who presents it, under its name. */
function Under({ quest, view, sponsor }: Omit<Shown, "onOpen">) {
  return (
    <>
      <Worth view={view} />
      <QuestFacts quest={quest} />
      <PresentedBy small sponsor={sponsor} />
    </>
  );
}

function QuestRow({ onOpen, ...shown }: Shown) {
  return (
    <Row
      lead={<Picture {...shown} size={44} />}
      title={shown.view.title}
      label={shown.view.said}
      facts={<Under {...shown} />}
      onPress={() => onOpen(shown.quest.id)}
    />
  );
}

/** The same as one of two cards in a row, for an organizer who chose the grid (FR-1833). */
function QuestCard({ onOpen, ...shown }: Shown) {
  return (
    <Card label={shown.view.said} onPress={() => onOpen(shown.quest.id)} style={s.tile}>
      <Picture {...shown} size={64} />
      <AppText variant="label" numberOfLines={2} style={s.title}>
        {shown.view.title}
      </AppText>
      <View aria-hidden style={s.under}>
        <Under {...shown} />
      </View>
    </Card>
  );
}

/** How far the player is in a stage, or why it is locked, and what finishing it pays. */
function Told({ shut, summary, prize }: Pick<StageView, "shut" | "summary" | "prize">) {
  return (
    <View style={s.told}>
      <View style={s.standing}>
        {shut === null ? null : (
          <Ionicons name="lock-closed" size={16} color={c.leather} style={s.lock} aria-hidden />
        )}
        <AppText muted style={s.words}>
          {shut ?? summary}
        </AppText>
      </View>
      {prize === null ? null : (
        <View accessible accessibilityRole="image" accessibilityLabel={prize.said}>
          <PrizeTag prize={prize} />
        </View>
      )}
    </View>
  );
}

/** What a stage's name has under it: the same as its sign on the road. */
function Head({ view, sponsor }: Readonly<{ view: StageView }> & Pick<Shown, "sponsor">) {
  return (
    <>
      <SponsorBanner sponsor={sponsor} />
      <View style={[s.facts, sponsor?.banner == null && s.close]}>
        <Told {...view} />
        {view.facts.length === 0 ? null : (
          <View style={s.gifts}>
            {view.facts.map((fact) => (
              <Fact key={fact.said} {...fact} gives />
            ))}
          </View>
        )}
        <PresentedBy small sponsor={sponsor} />
      </View>
    </>
  );
}

type Stages = Readonly<{
  speech: Speech;
  sponsors: SponsorLookup;
  /** The organizer's look for the quests. */
  grid: boolean;
  onOpen: (questId: string) => void;
}>;

/** Drawn anew only when something in it has changed, not each time a quest's page opens over a long list. */
const Stage = memo(function Stage({
  category,
  quests,
  among,
  speech,
  sponsors,
  grid,
  onOpen,
}: Stages & Readonly<{ category: Category; quests: readonly Quest[]; among: number }>) {
  const sponsor = sponsors.of("category", category.id);
  const view = stageOf(category, speech, sponsor);
  const shown = quests.map((quest) => {
    const own = sponsors.of("quest", quest.id);
    const one = { quest, view: stopOf(quest, speech, own), sponsor: own, onOpen };
    return grid ? <QuestCard key={quest.id} {...one} /> : <QuestRow key={quest.id} {...one} />;
  });
  const list = grid ? <View style={s.grid}>{shown}</View> : <Rows>{shown}</Rows>;
  if (!isNamed(view, among)) return list;
  return (
    <Section title={view.name}>
      <Head view={view} sponsor={sponsor} />
      {list}
    </Section>
  );
});

/** Every quest as a list, for a player who would rather read than walk: by stage, with a choice of what is shown. */
export function QuestRows({
  categories,
  head,
  pull,
  ...stages
}: Stages & Readonly<{ categories: readonly Category[]; head: ReactNode; pull: Pull }>) {
  const { t } = useI18n();
  const [choice, setChoice] = useState<Selection>("all");
  const shown = useMemo(
    () =>
      categories
        .map((category) => ({ category, quests: filterQuests(category.quests, choice) }))
        .filter(({ quests }) => quests.length > 0),
    [categories, choice],
  );
  const { speech, sponsors, grid, onOpen } = stages;
  const among = categories.length;
  const renderItem = useCallback(
    ({ item }: Readonly<{ item: (typeof shown)[number] }>) => (
      <Stage
        {...item}
        among={among}
        speech={speech}
        sponsors={sponsors}
        grid={grid}
        onOpen={onOpen}
      />
    ),
    [among, speech, sponsors, grid, onOpen],
  );
  return (
    <FlatList
      data={shown}
      renderItem={renderItem}
      keyExtractor={({ category }) => category.id}
      ListHeaderComponent={
        <View style={s.head}>
          {head}
          <Segmented
            label={t("nav.quests")}
            choices={FILTERS.map((id) => ({ id, label: t(LABELS[id]) }))}
            chosen={choice}
            onChoose={setChoice}
          />
        </View>
      }
      ListEmptyComponent={<StateView size="section" pose="search" title={t("trail.emptyFilter")} />}
      contentContainerStyle={s.list}
      initialNumToRender={2}
      windowSize={5}
      {...pullControl(pull)}
    />
  );
}

const s = StyleSheet.create({
  list: { paddingHorizontal: PAGE, paddingBottom: 28, gap: 18, flexGrow: 1 },
  head: { gap: 14 },
  facts: { gap: 4 },
  /** Right under the name, unless a sponsor's picture stands between. */
  close: { marginTop: -12 },
  told: { flexDirection: "row", alignItems: "center", gap: 10 },
  standing: { flex: 1, flexDirection: "row", gap: 6 },
  /** One beside the other while the line has room. */
  gifts: { flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 4 },
  /** In the middle of the first line. */
  lock: { marginTop: 2 },
  words: { flex: 1, fontSize: 14, lineHeight: 21 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { flexGrow: 1, flexBasis: "46%", maxWidth: "50%", padding: 12, gap: 6 },
  title: { fontSize: 16, lineHeight: 24 },
  under: { gap: 6 },
});
