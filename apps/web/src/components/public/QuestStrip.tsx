import {
  formatNumber,
  isQuestType,
  QUEST_TYPES,
  type EventInvitation,
  type Language,
} from "@questify/shared";
import styles from "#src/components/public/invitation.module.css";
import { QUEST_ART } from "#src/lib/art-meaning.ts";
import { translatorFor } from "#src/lib/language.ts";
import { smallArt } from "#src/lib/site-pictures.ts";
import { ArtImage } from "#src/ui/ArtImage.tsx";

/** One row of pictures beside the number of quests. */
const SHOWN = 6;

/** A picture for each kind of quest, the stops of a trail; one the line has no room for is left out whole. */
function Stops({ kinds, language }: Readonly<{ kinds: readonly string[]; language: Language }>) {
  const t = translatorFor(language);
  const known = kinds.filter(isQuestType).slice(0, SHOWN);
  if (known.length === 0) {
    return (
      <span className={styles.stops}>
        <ArtImage src={smallArt("tab-quests")} width={40} height={40} />
      </span>
    );
  }
  const names = known.map((kind) => t(QUEST_TYPES[kind].label));
  return (
    <span
      className={styles.stops}
      role="img"
      aria-label={new Intl.ListFormat(language).format(names)}
    >
      {known.map((kind) => (
        <ArtImage key={kind} src={smallArt(QUEST_ART[kind])} width={40} height={40} />
      ))}
    </span>
  );
}

/** How much there is to do and what it is: "13 quests", where the trail begins. */
export function QuestStrip({
  quests,
  language,
}: Readonly<{ quests: EventInvitation["quests"]; language: Language }>) {
  if (quests === null || quests.count === 0) return null;
  const { count, kinds } = quests;
  return (
    <p className={styles.quests}>
      <strong>
        {translatorFor(language)(count === 1 ? "visit.questCountOne" : "visit.questCount", {
          count: formatNumber(count, language),
        })}
      </strong>
      <Stops kinds={kinds} language={language} />
    </p>
  );
}
