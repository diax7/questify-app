import { useEffect, useState } from "react";
import { api } from "#src/api/app-session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { questCodeOrigin } from "#src/event/scan.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { stopReading, writeTag, type TagWrite } from "#src/nfc/native.ts";
import { confirmWrite, fetchWritePage, prepareWrite, type WritePage } from "#src/nfc/nfc-api.ts";
import { UNWRITTEN, type Pending, type Step } from "#src/nfc/write-flow.ts";
import { decided } from "#src/operator/answers.ts";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { tagWords } from "#src/operator/results.ts";
import { pageOf, useTool } from "#src/operator/Tool.tsx";
import { useTell, type Say } from "#src/operator/use-answer.tsx";
import { useHere } from "#src/operator/use-every.ts";

const EXTRA_ORIGIN = questCodeOrigin(process.env["EXPO_PUBLIC_QUEST_CODE_ORIGIN"], __DEV__);

const IDLE: Step = { kind: "idle" };

/** What goes on the next tag. The lock is on by itself: a sticker in a hall is within everyone's reach. */
type Form = Readonly<{ questId: string | null; label: string; lock: boolean }>;

/** The only quest there is needs no choosing. */
const questOf = (page: WritePage | null, { questId }: Form) =>
  page?.quests.length === 1 ? page.quests[0] : page?.quests.find(({ id }) => id === questId);

/**
 * Writing tags one after another (FR-312, FR-922): the server signs a link, the phone writes it on the tag held to it,
 * reads it back and locks it, and the server registers the sticker. A tag that is written but not registered yet is sent
 * again under its own key.
 */
export function useNfcWrite(say: Say) {
  const { t, language } = useI18n();
  const { eventId } = useOperator();
  const tell = useTell(say);
  const here = useHere();
  const [form, setForm] = useState<Form>({ questId: null, label: "", lock: true });
  const [step, setStep] = useState<Step>(IDLE);
  const page = useTool((event) => fetchWritePage(api.session, event));
  const quest = questOf(pageOf(page), form);
  // The phone reads one tag at a time: a page that is gone must not keep the next one waiting.
  useEffect(() => () => void stopReading(), []);

  const change = (next: Partial<Form>) => setForm((now) => ({ ...now, ...next }));

  const confirm = async (pending: Pending) => {
    setStep({ kind: "asking" });
    const answer = await confirmWrite(api.session, { ...pending, eventId }, pending.key);
    if (!here.current) return;
    if (answer.kind === "confirmed") {
      setStep(IDLE);
      change({ label: "" });
      page.retry();
      return say(tagWords(pending, answer, { t, language }));
    }
    setStep(decided(answer) ? IDLE : { kind: "unconfirmed", pending });
    tell(answer);
  };

  /** The tag does not hold the link: asked first, given up, or it could not be done and the phone knows why. */
  const unwritten = (kind: Exclude<TagWrite["kind"], "written">) => {
    setStep(kind === "taken" ? { kind: "taken" } : IDLE);
    if (kind !== "taken" && kind !== "cancelled") say({ look: "red", word: t(UNWRITTEN[kind]) });
  };

  const write = async (rewrite = false) => {
    if (quest === undefined) return;
    const { label, lock } = form;
    setStep({ kind: "asking" });
    const prepared = await prepareWrite(api.session, eventId, quest.id);
    if (!here.current) return;
    if (prepared.kind !== "prepared") {
      setStep(IDLE);
      return tell(prepared);
    }
    const { ticket, url } = prepared;
    setStep({ kind: "holding" });
    const alert = t("operator.nfc.hold");
    const written = await writeTag({ url, lock, rewrite, alert, extraOrigin: EXTRA_ORIGIN });
    if (written.kind === "written") {
      const { locked, uid } = written;
      const what = { questId: quest.id, quest: quest.title, label, url, ticket, uid };
      // Also when the page is gone by now: the tag holds its link, so the server has to know it.
      return confirm({ ...what, locked, lockMissed: lock && !locked, key: randomUuid() });
    }
    if (here.current) unwritten(written.kind);
  };

  /** The tag that is waited for, or asked about, is let go. */
  const stop = () => (step.kind === "holding" ? void stopReading() : setStep(IDLE));

  return { page, form, change, quest, step, write, confirm, stop };
}

export type NfcWrite = ReturnType<typeof useNfcWrite>;
