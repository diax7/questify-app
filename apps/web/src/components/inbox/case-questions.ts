import type { Decision } from "#src/components/inbox/use-decision.ts";
import {
  banQuestion,
  pauseQuestion,
  type StandingQuestion,
} from "#src/components/players/standing-questions.ts";
import type { FlagDetail } from "#src/lib/flags.ts";
import type { Translate } from "#src/lib/language.ts";

/** What the team can do about an open case. The last two are the owner's. */
export type CaseAction = "clear" | "close" | "pause" | "ban";

export type CaseQuestion = Readonly<{
  title: string;
  body: string;
  /** The word on its button. */
  go: string;
  /** It takes something from the person: the button is red and the focus starts on Cancel. */
  tone?: "danger";
  /** Whether a few words may go with it, for the team's own record. */
  note: boolean;
  /** What is asked of the API; `note` is what was written, if anything. */
  call: (note: string) => Decision;
  /** What is said once it is done. */
  says: string;
}>;

type About = Readonly<{
  flag: Pick<FlagDetail, "id" | "paused" | "player">;
  /** Whoever it is about, as the page writes them. */
  name: string;
  t: Translate;
}>;

const resolved =
  ({ flag }: About, resolution: "cleared" | "points_removed") =>
  (note: string): Decision => ({
    method: "POST",
    path: `/flags/${flag.id}/resolve`,
    payload: { resolution, note: note === "" ? null : note },
  });

/** The owner's own question about whoever the case is about: no note goes with it, the server would not keep one. */
const ownerAsks = (question: StandingQuestion): CaseQuestion => ({
  ...question,
  note: false,
  call: () => question.call,
});

const whoOf = ({ flag, name }: About) => ({ id: flag.player.enrollmentId, name });

const QUESTIONS: Readonly<Record<CaseAction, (about: About) => CaseQuestion>> = {
  clear: (about) => ({
    title: about.t("flags.clearTitle"),
    body: about.t("flags.clearBody", { name: about.name }),
    go: about.t("flags.clear"),
    note: true,
    call: resolved(about, "cleared"),
    says: about.t("liveOps.caseClosed"),
  }),
  close: (about) => ({
    title: about.t("flags.closeRemovedTitle"),
    body: about.t("flags.closeRemovedBody"),
    go: about.t("liveOps.closeCase"),
    note: true,
    call: resolved(about, "points_removed"),
    says: about.t("liveOps.caseClosed"),
  }),
  pause: (about) => ownerAsks(pauseQuestion(whoOf(about), !about.flag.paused, about.t)),
  ban: (about) => ownerAsks(banQuestion(whoOf(about), true, about.t)),
};

/** The question before each action on a case (FR-336): it names who it is about and what happens. */
export const caseQuestion = (action: CaseAction, about: About): CaseQuestion =>
  QUESTIONS[action](about);
