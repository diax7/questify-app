import { formatNumber, type Language, type LocalizedText, type MessageKey } from "@questify/shared";
import { spanText } from "#src/event/countdown.ts";
import { meetRefusalText } from "#src/event/meet.ts";
import type { PlayFailure } from "#src/event/plays.ts";
import type { CompletionAnswer, NotOpenReason, QuestLock } from "#src/event/quests-api.ts";
import type { Translate } from "#src/i18n/words.ts";

/** An answer that pays nothing, whichever door of a quest it came from. */
export type Refused = Exclude<CompletionAnswer, { kind: "completed" }> | PlayFailure;

/** What it says. `calm` for a pause of play: nothing went wrong, and nobody can do anything until it ends. */
export type Told = Readonly<{ text: string; calm: boolean }>;

export const LOCK_TEXT: Readonly<Record<QuestLock, MessageKey>> = {
  community_locked: "questsTab.notOpen.communityLocked",
  category_not_started: "questsTab.notOpen.categoryNotStarted",
  category_locked: "questsTab.notOpen.categoryLocked",
  order_locked: "questsTab.notOpen.orderLocked",
};

const NOT_OPEN_TEXT: Readonly<Record<NotOpenReason, MessageKey>> = {
  event_not_live: "questsTab.notOpen.eventNotLive",
  hidden: "questsTab.notOpen.hidden",
  paused: "questsTab.notOpen.paused",
  not_started: "questsTab.notOpen.notStarted",
  ended: "questsTab.notOpen.ended",
  not_for_you: "questsTab.notOpen.notForYou",
  ...LOCK_TEXT,
};

const LOCATION_TEXT = {
  no_position: "location.unavailable",
  bad_position: "location.unavailable",
  stale: "location.stale",
  imprecise: "location.imprecise",
} as const;

type Said<K extends Refused["kind"]> = (
  answer: Extract<Refused, { kind: K }>,
  t: Translate,
  language: Language,
) => string | null;

/** The words for a refused check-in: the player's own distance for not_here, when the server gave it. */
const locationText: Said<"location_refused"> = ({ reason, distanceM }, t, language) => {
  if (reason === "not_here") {
    return distanceM === null
      ? t("location.notHereYet")
      : t("location.notHere", { distance: formatNumber(distanceM, language) });
  }
  return t(reason === undefined ? "location.unavailable" : LOCATION_TEXT[reason]);
};

const waitText: Said<"wait"> = ({ seconds }, t, language) => {
  const span = seconds === null ? null : spanText(seconds * 1000, language);
  return span === null ? t("questsTab.waitSoon") : t("questsTab.wait", { span });
};

/** The server's own words come first (R25): they name what this app cannot know. */
const serverText = (
  said: LocalizedText | null | undefined,
  otherwise: MessageKey,
  t: Translate,
  language: Language,
): string => said?.[language] ?? t(otherwise);

/** The words for each answer; one with none (the sheet closes, or sign-in shows) is null. */
const SAID: Readonly<{ [K in Refused["kind"]]: Said<K> }> = {
  wrong_code: ({ problem }, t, language) => serverText(problem, "questsTab.failed", t, language),
  location_refused: locationText,
  location_off: (_answer, t) => t("location.off"),
  meet_refused: (answer, t) => meetRefusalText(answer, t),
  not_open: ({ reason }, t) =>
    t(reason === undefined ? "questsTab.notLive" : NOT_OPEN_TEXT[reason]),
  limit: (_answer, t) => t("questsTab.limit"),
  wait: waitText,
  paused: ({ problem }, t, language) => serverText(problem, "questsTab.notLive", t, language),
  refused: ({ message }, t, language) => serverText(message, "questsTab.failed", t, language),
  failed: ({ problem }, t, language) => serverText(problem, "questsTab.failed", t, language),
  network: (_answer, t) => t("join.network"),
  reload: () => null,
  signed_out: () => null,
};

const isPause = (answer: Refused): boolean =>
  answer.kind === "paused" || (answer.kind === "refused" && answer.code === "maintenance");

/** What the player reads where they were playing, or null when another part of the screen says it. */
export function toldOf(answer: Refused, t: Translate, language: Language): Told | null {
  const said = SAID[answer.kind] as Said<Refused["kind"]>;
  const text = said(answer as never, t, language);
  return text === null ? null : { text, calm: isPause(answer) };
}
