"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, useRef, useState } from "react";
import { Ago } from "#src/components/inbox/Ago.tsx";
import { personItem } from "#src/components/inbox/person.ts";
import { actionId } from "#src/components/inbox/use-answered.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useRefusal } from "#src/components/organizer/use-refusal.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { acceptAllInCalls } from "#src/lib/accept-all.ts";
import type { JoinRequest } from "#src/lib/join-requests.ts";
import { handleOf } from "#src/lib/players.ts";
import { requestJson } from "#src/lib/post-json.ts";
import { useFocusBack } from "#src/lib/use-focus-back.ts";
import { Avatar } from "#src/ui/Avatar.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** Lets somebody in, or not. `done` hears which request was answered and what to say about it. */
export function useRequestAnswers(
  language: Language,
  api: string,
  done: (id: string, says: string) => void,
) {
  const t = useTranslator(language);
  const { busy, send } = useChange(language, api);
  const [about, setAbout] = useState<string | null>(null);
  const answer = async ({ id }: Pick<JoinRequest, "id">, accept: boolean) => {
    setAbout(id);
    const taken = await send({
      method: "POST",
      path: `/join-requests/${id}/${accept ? "accept" : "decline"}`,
    });
    setAbout(null);
    if (taken !== null) {
      done(id, t(accept ? "liveOps.accepted" : "liveOps.declined"));
    }
  };
  return { busy, about, answer };
}

export type RequestAnswers = ReturnType<typeof useRequestAnswers>;

/** One join request: Accept in the row, Decline in its menu. A declined one can still be accepted from Players. */
export function RequestRow({
  language,
  pages,
  request,
  rowKey,
  answers,
}: Readonly<{
  language: Language;
  /** The address of the event's pages. */
  pages: string;
  request: JoinRequest;
  /** The request's key in the list it stands in, for the focus after an answer. */
  rowKey: string;
  answers: RequestAnswers;
}>) {
  const t = useTranslator(language);
  const name = handleOf(request.username, language);
  return (
    <ListRow
      language={language}
      picture={
        <Avatar name={request.avatar} frame={request.frame} username={request.username} size={44} />
      }
      title={name}
      state={request.waitlisted ? <Badge>{t("requests.waitlist")}</Badge> : undefined}
      facts={[t("requests.asked")]}
      figure={<Ago iso={request.requestedAt} language={language} />}
      action={
        <Button
          changes
          size="sm"
          id={actionId(rowKey)}
          aria-label={t("liveOps.rowAction", { action: t("requests.accept"), name })}
          disabled={answers.busy}
          aria-busy={answers.about === request.id}
          onClick={() => void answers.answer(request, true)}
        >
          {t("requests.accept")}
        </Button>
      }
      menu={[
        {
          label: t("requests.decline"),
          icon: "close",
          select: () => void answers.answer(request, false),
        },
        personItem(language, pages, { enrollmentId: request.id, username: request.username }),
      ]}
    />
  );
}

/** Whether the page was left: work that still runs checks it before it calls again. */
function useLeft(): () => boolean {
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);
  return () => left.current;
}

/**
 * Accept all (T-218, T-501d): it asks first, then calls as often as the API needs, says how far it is and at the end how
 * many were accepted. Leaving the page stops it. The lists read themselves again after each call, and the button goes with
 * the last request, so the page itself carries this on.
 */
export function useAcceptAll(
  language: Language,
  api: string,
  /** Nobody waits any more: the page says it and puts the focus somewhere that stays. */
  done: (says: string) => void,
) {
  const t = useTranslator(language);
  const { say, failed } = useToast();
  const refuse = useRefusal(language);
  const { ask, dialog } = useConfirmation(language);
  const [busy, setBusy] = useState(false);
  const pressed = useFocusBack(busy);
  const stopped = useLeft();
  const count = (value: number) => formatNumber(value, language);
  const run = async (button: HTMLButtonElement) => {
    pressed(button);
    setBusy(true);
    const outcome = await acceptAllInCalls({
      post: () => requestJson("POST", `${api}/join-requests/accept-all`),
      progress: ({ accepted }) => say(t("requests.acceptingAll", { accepted: count(accepted) })),
      stopped,
    });
    setBusy(false);
    if (outcome.kind === "done") {
      const says = t(outcome.more ? "requests.acceptedSome" : "requests.acceptedAll", {
        accepted: count(outcome.accepted),
        remaining: count(outcome.remaining),
      });
      (outcome.remaining === 0 ? done : say)(says);
    } else if (outcome.kind === "failed" && outcome.accepted > 0) {
      failed(t("requests.acceptedBeforeError", { accepted: count(outcome.accepted) }));
    } else if (outcome.kind === "failed") {
      refuse({ ok: false, body: outcome.body });
    }
  };
  const start = (button: HTMLButtonElement) =>
    ask({
      title: t("requests.acceptAllTitle"),
      body: t("requests.acceptAllBody"),
      confirmLabel: t("requests.acceptAll"),
      // The question closes at once; the work goes on behind it and says how far it is.
      run: () => void run(button),
    });
  return { busy, start, dialog };
}

export type AcceptingAll = Pick<ReturnType<typeof useAcceptAll>, "busy" | "start">;

/** The button for it, beside the heading of the requests. */
export function AcceptAll({
  language,
  all: { busy, start },
}: Readonly<{ language: Language; all: AcceptingAll }>) {
  const t = useTranslator(language);
  return (
    <Button
      changes
      size="sm"
      disabled={busy}
      aria-busy={busy}
      onClick={(press) => start(press.currentTarget)}
    >
      {t("requests.acceptAll")}
    </Button>
  );
}
