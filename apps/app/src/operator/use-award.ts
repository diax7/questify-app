import { router } from "expo-router";
import { useRef, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { decided } from "#src/operator/answers.ts";
import {
  awardBody,
  EMPTY_DRAFT,
  fitting,
  refusalSaid,
  savedSince,
  type AwardDraft,
  type AwardForm,
} from "#src/operator/award.ts";
import type { Chosen } from "#src/operator/AwardWho.tsx";
import { fetchAwardForm, sendAward } from "#src/operator/operator-api.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import type { Result } from "#src/operator/ResultCover.tsx";
import { awardWords } from "#src/operator/results.ts";
import { pageOf, useTool } from "#src/operator/Tool.tsx";
import { useTrouble, type Say } from "#src/operator/use-answer.tsx";
import { useEvery, useHere } from "#src/operator/use-every.ts";

/** The form with the limits in force (FR-310). */
const useForm = () =>
  useTool<AwardForm>(async (eventId) => {
    const answer = await fetchAwardForm(api.session, eventId);
    return answer.kind === "form" ? { kind: "page", page: answer.form } : answer;
  });

/** What an award starts from: nothing, or the station the operator came from, whose code would not scan. */
const draftFor = (quest: string | undefined, reason: string): AwardDraft =>
  quest === undefined ? EMPTY_DRAFT : { ...EMPTY_DRAFT, mode: "quest", questId: quest, reason };

type Sent = Awaited<ReturnType<typeof sendAward>>;

/** How often the desk looks whether an award that got no answer was saved. */
const UNSURE_MS = 2_000;

/** An award that got no answer, with the form as it was before. */
type Unsure = Readonly<{ what: string; draft: AwardDraft; chosen: Chosen; form: AwardForm | null }>;

/** The answer to an award in words. Null when the operator leaves operator mode with it. */
function useAwardWords(form: AwardForm | null) {
  const { t, language } = useI18n();
  const trouble = useTrouble();
  return (answer: Sent, draft: AwardDraft, { player }: Chosen): Result | null => {
    if (answer.kind === "awarded")
      return awardWords(answer, draft, { form, player }, { t, language });
    if (answer.kind !== "refused") return trouble(answer);
    if (answer.code === "already_completed")
      return { look: "orange", word: t("operator.orange"), player };
    const said = refusalSaid(answer.code, "details" in answer ? answer.details : {});
    return said === undefined ? trouble(answer) : { look: "red", word: t(said.key, said.params) };
  };
}

/**
 * An award that got no answer: the same one can be sent again under its key, but anything else first waits until the
 * operator's own total says whether it was saved. Otherwise a changed amount would come on top of it.
 */
function useUnsure(onSaved: (award: Unsure, points: number) => void) {
  const { eventId } = useOperator();
  const here = useHere();
  const [award, setAward] = useState<Unsure | null>(null);
  const latest = useRef({ award, onSaved });
  latest.current.onSaved = onSaved;
  const become = (next: Unsure | null) => {
    latest.current.award = next;
    setAward(next);
  };
  useEvery(award === null ? null : UNSURE_MS, async () => {
    const answer = await fetchAwardForm(api.session, eventId);
    // Meanwhile it may have been sent again, and answered.
    if (!here.current || answer.kind !== "form" || latest.current.award !== award) return;
    become(null);
    if (award === null || award.form === null) return;
    const points = savedSince(award.form, answer.form);
    if (points > 0) latest.current.onSaved(award, points);
  });
  return { award, become };
}

/**
 * An award by hand from the first tap to the answer (FR-308 to FR-310). `quest` is the station the operator came from: the
 * camera there is where they want to be next.
 */
export function useAward(quest: string | undefined, say: Say) {
  const { t } = useI18n();
  const { eventId, keys } = useOperator();
  const here = useHere();
  const page = useForm();
  const form = pageOf(page);
  const words = useAwardWords(form);
  const start = draftFor(quest, t("crew.awardScan"));
  const [typed, setDraft] = useState(start);
  const draft = form === null ? typed : fitting(typed, form);
  const [who, setWho] = useState<Chosen | null>(null);
  const [busy, setBusy] = useState(false);
  const change = (next: Partial<AwardDraft>) => setDraft((now) => ({ ...now, ...next }));
  const whatIs = (chosen: Chosen) => JSON.stringify(awardBody(eventId, chosen.found, draft));

  const next = () => {
    if (quest !== undefined && router.canGoBack()) return router.back();
    setDraft(start);
    setWho(null);
  };

  const unsure = useUnsure(({ what, draft: sent, chosen }, points) => {
    page.retry();
    const result = words({ kind: "awarded", points }, sent, chosen);
    // What was typed for someone else by now stays.
    const same = who !== null && whatIs(who) === what;
    if (result === null) return;
    say(result, () => {
      // Its key goes with the answer: until that has been seen, the same award once more is the same award.
      keys.answered(what, { kind: "awarded" });
      if (same) next();
    });
  });

  /** Resolves when the server has answered, or nobody has. */
  const award = async (chosen: Chosen) => {
    const what = whatIs(chosen);
    const before = unsure.award?.what === what ? unsure.award : { what, draft, chosen, form };
    unsure.become(null);
    setBusy(true);
    const answer = await sendAward(
      api.session,
      awardBody(eventId, chosen.found, draft),
      keys.of(what),
    );
    keys.answered(what, answer);
    if (!here.current) return;
    setBusy(false);
    if (!decided(answer)) unsure.become(before);
    const result = words(answer, draft, chosen);
    if (result === null) return;
    if (answer.kind !== "awarded") return say(result);
    page.retry();
    say(result, next);
  };
  /** Another award waits until it is known what became of the unanswered one. */
  const waits = unsure.award !== null && (who === null || whatIs(who) !== unsure.award.what);
  return { page, form, draft, change, who, setWho, busy, waits, award };
}
