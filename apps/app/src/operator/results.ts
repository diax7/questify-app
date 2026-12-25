import { formatNumber, termFor, type EventTerms, type Language } from "@questify/shared";
import type { useI18n } from "#src/i18n/provider.tsx";
import { textIn } from "#src/i18n/text.ts";
import type { Confirmed } from "#src/nfc/nfc-api.ts";
import type { Pending } from "#src/nfc/write-flow.ts";
import type { AwardDraft, AwardForm } from "#src/operator/award.ts";
import type { DeskInfo, Found } from "#src/operator/desk.ts";
import type { ScanAnswer } from "#src/operator/operator-api.ts";
import type { Result } from "#src/operator/ResultCover.tsx";
import type { DoorResult } from "#src/operator/session-door.ts";
import type { ScannedPlayer } from "#src/operator/station.ts";

type Speech = Readonly<{ t: ReturnType<typeof useI18n>["t"]; language: Language }>;
type Scanned = Extract<ScanAnswer, { kind: "result" }>;

/** What a practice scan adds: the bonus it would also have earned (T-313), and that nothing was saved (FR-929). */
function practiceLines({ result, practice }: Scanned, { t, language }: Speech): readonly string[] {
  if (!practice) return [];
  const bonus = result.color === "green" ? result.bonusPoints : null;
  const points = bonus === null ? null : formatNumber(bonus, language);
  return [
    ...(points === null ? [] : [t("operator.practice.firstBonus", { points })]),
    t("operator.practice.result"),
  ];
}

/** The station's three answers (FR-924): the points, "Already completed", or the reason for the red. */
export function stationWords(answer: Scanned, station: string, speech: Speech): Result {
  const { result } = answer;
  const { t, language } = speech;
  const about = {
    look: result.color,
    player: result.player,
    lines: [station, ...practiceLines(answer, speech)],
  };
  if (result.color === "green") {
    const points = formatNumber(result.points, language);
    return { ...about, word: t("operator.green", { points }), digits: true };
  }
  return { ...about, word: t(result.color === "orange" ? "operator.orange" : result.reason) };
}

/** The door's three answers (FR-1791): in, in before, or why not. The points a session pays stand under its name. */
export function doorWords(
  { color, message, player, points }: DoorResult,
  session: string,
  { t, language }: Speech,
  { currency }: EventTerms,
): Result {
  const paid =
    color === "green" && points > 0
      ? [
          t("door.points", {
            points: formatNumber(points, language),
            currency: termFor(currency, language, points),
          }),
        ]
      : [];
  return { look: color, word: t(message), player, lines: [session, ...paid] };
}

/**
 * What the desk says at once about a player it has nothing for, so the next one can be scanned without a tap. Null when
 * there is something to hand over or to sell, or the desk is not read yet: their page opens.
 */
export function deskWords(
  { active, items, player }: Found,
  desk: Pick<DeskInfo, "sells"> | null,
  { t }: Speech,
): Result | null {
  if (items.length > 0) return null;
  if (!active) return { look: "red", word: t("operator.desk.inactive"), player };
  if (desk === null || desk.sells) return null;
  return { look: "orange", word: t("crew.noPrize"), player };
}

/** Points given by hand (FR-308): how many, to whom, for which quest and why. */
export function awardWords(
  { points }: Readonly<{ points: number }>,
  { mode, questId, reason }: AwardDraft,
  { form, player }: Readonly<{ form: AwardForm | null; player: ScannedPlayer }>,
  { t, language }: Speech,
): Result {
  const quest = mode === "quest" ? form?.quests.find(({ id }) => id === questId) : undefined;
  return {
    look: "green",
    word: t("operator.green", { points: formatNumber(points, language) }),
    digits: true,
    player,
    lines: [...(quest === undefined ? [] : [textIn(quest.title, language)]), reason.trim()],
  };
}

/** A tag that is written and known to the server (FR-312). One that did not take its lock is to be written again. */
export function tagWords(
  { lockMissed, quest }: Pick<Pending, "lockMissed" | "quest">,
  { replaced }: Pick<Confirmed, "replaced">,
  { t, language }: Speech,
): Result {
  const before = (tag: NonNullable<Confirmed["replaced"]>) =>
    t("operator.nfc.replaced", {
      label: tag.label === "" ? t("tags.unnamed") : tag.label,
      quest: textIn(tag.quest, language),
    });
  return {
    look: lockMissed ? "orange" : "green",
    word: t("operator.nfc.done", { quest: textIn(quest, language) }),
    lines: [
      ...(lockMissed ? [t("operator.nfc.notLocked")] : []),
      ...(replaced === null ? [] : [before(replaced)]),
    ],
  };
}
