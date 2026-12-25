import type { Language } from "@questify/shared";
import type { TagTone } from "#src/components/Tag.tsx";
import { countdown, spanText } from "#src/event/countdown.ts";
import { startText } from "#src/event/when.ts";
import type { HomeEvent } from "#src/home/home-reads.ts";
import { phaseOf, type Now } from "#src/home/now.ts";
import { textIn } from "#src/i18n/text.ts";
import type { Translate } from "#src/i18n/words.ts";

/** One short fact under an event's name. `about` says which line icon stands before it: an hourglass for what runs out. */
export type Fact = Readonly<{
  label: string;
  tone: TagTone;
  about?: "when" | "until" | "where";
}>;

/** Under a day the time that is left says more than a date. */
const SOON = 86_400_000;

/** When it begins: "Starts in 5 hours" on the day itself, else its day and time in the event's own zone. */
export function startFact(
  event: Pick<HomeEvent, "startsAt" | "timezone">,
  now: number,
  t: Translate,
  language: Language,
): Fact | null {
  if (event.startsAt === null || event.startsAt === undefined) return null;
  const left = Date.parse(event.startsAt) - now;
  if (left > 0 && left < SOON) {
    const span = spanText(left, language);
    const label = span === null ? t("eventHome.startsSoon") : t("eventHome.startsIn", { span });
    return { label, tone: "hot", about: "when" };
  }
  const time = startText(event.startsAt, event.timezone ?? "Asia/Riyadh", language);
  return { label: t("eventInfo.starts", { time }), tone: "calm", about: "when" };
}

function endFact(event: HomeEvent, now: number, t: Translate, language: Language): Fact | null {
  const { startsAt = null, endsAt = null } = event;
  const left = countdown({ statusNow: "live", startsAt, endsAt }, now, language);
  if (left === null || left.kind === "ended") return null;
  const label =
    left.span === null ? t("eventHome.endsSoon") : t("eventHome.endsIn", { span: left.span });
  return { label, tone: "calm", about: "until" };
}

function placeFact(event: HomeEvent, language: Language): Fact | null {
  const label = textIn(event.venue, language);
  return label === "" ? null : { label, tone: "calm", about: "where" };
}

const FIRST: Readonly<Record<Now["state"], (event: HomeEvent, t: Translate) => Fact | null>> = {
  live: (_, t) => ({ label: t("home.live"), tone: "good" }),
  soon: () => null,
  waiting: ({ waitlisted }, t) => ({
    label: t(waitlisted === true ? "eventHome.waitlistTitle" : "players.status.pending"),
    tone: "hot",
  }),
  over: (_, t) => ({ label: t("eventHome.ended"), tone: "calm" }),
};

/** The time that matters: how long it still is on, or when it begins. */
const TIME = { live: endFact, soon: startFact, over: () => null } as const;

/** What stands under the name of the event at the gate: at most two facts, the one that matters first. */
export function nowFacts(
  { state, event }: Now<HomeEvent>,
  now: number,
  t: Translate,
  language: Language,
): readonly Fact[] {
  const phase = state === "waiting" ? phaseOf(event, now) : state;
  const facts = [
    event.rehearsal ? ({ label: t("rehearsal.badge"), tone: "hot" } as const) : null,
    FIRST[state](event, t),
    TIME[phase](event, now, t, language),
    state === "soon" ? placeFact(event, language) : null,
  ];
  return facts.filter((fact): fact is Fact => fact !== null).slice(0, 2);
}
