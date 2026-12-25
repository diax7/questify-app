import {
  formatLocalDate,
  joinList,
  type EventRecap,
  type Language,
  type ProfileItem,
} from "@questify/shared";
import { IDEA_ART } from "#src/art/meaning.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";
import { keepsakeOf, pictured } from "#src/story/keepsake.ts";
import type { Told } from "#src/story/picture.ts";
import { litSaid, winnersView, type Came } from "#src/story/winners.ts";

export type Souvenir = Readonly<{ item: ProfileItem; name: string; presentedBy: string | null }>;

/** All the words of a player's evening, in the language of the app. */
export type StoryView = Readonly<{
  title: string;
  /** The day, and the city when the event has one. */
  where: string;
  /** "14 lanterns lit": how many quests were done; null for somebody who only came by. */
  lit: string | null;
  /** The final place, or that the results are still to come; null for a member without one. */
  place: Came | null;
  souvenirs: readonly Souvenir[];
  /** What stands on the picture to post. */
  picture: Told;
  /** The same in one line, for a screen reader. */
  summary: string;
}>;

function placeOf({ rank, questsDone }: EventRecap, language: Language, t: Translate): Came | null {
  if (rank.state === "unranked") return null;
  if (rank.state === "final") return winnersView(rank.value, questsDone, language, t);
  const heading = t("passport.rankPending");
  return { middle: "time", art: IDEA_ART.time, number: null, heading, said: heading };
}

const souvenirsOf = (
  { souvenirs }: EventRecap,
  language: Language,
  t: Translate,
): readonly Souvenir[] =>
  souvenirs.map(({ presentedBy, ...item }) => ({
    item,
    name: item.name[language],
    presentedBy:
      presentedBy === null
        ? null
        : t("sponsors.presentedBy", { name: textIn(presentedBy.name, language) }),
  }));

/** Everything a player's story says (FR-752, ADR-339): never a username, a score or a balance. */
export function storyView(recap: EventRecap, language: Language, t: Translate): StoryView {
  const { event, questsDone, rank } = recap;
  const title = textIn(event.name, language);
  const date = formatLocalDate(event.date, language);
  const facts = event.city === null ? [date] : [date, textIn(event.city, language)];
  const where = facts.join(" · ");
  const lit = questsDone === 0 ? null : litSaid(questsDone, language, t);
  // The picture is about the final place, and until there is one about the lanterns.
  const came = winnersView(rank.state === "final" ? rank.value : null, questsDone, language, t);
  const souvenirs = souvenirsOf(recap, language, t);
  const one = keepsakeOf(souvenirs);
  const under = came.number === null && came.art === null ? null : lit;
  const kept = one.map((souvenir) => souvenirSaid(souvenir, language));
  return {
    title,
    where,
    lit,
    place: placeOf(recap, language, t),
    souvenirs,
    picture: { ...came, lit: under, lanterns: questsDone, title, where, souvenir: pictured(one) },
    summary: [title, joinList(facts, language), came.said, under ?? "", joinList(kept, language)]
      .filter((line) => line !== "")
      .join(". "),
  };
}

/** A souvenir as a screen reader says it: its name, and who gave it. */
export const souvenirSaid = ({ name, presentedBy }: Souvenir, language: Language): string =>
  presentedBy === null ? name : joinList([name, presentedBy], language);
