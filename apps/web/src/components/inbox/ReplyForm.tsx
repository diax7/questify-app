"use client";

import { TICKET_TEXT_MAX, type Language, type MessageKey } from "@questify/shared";
import { useContext, useId, useState, type RefObject } from "react";
import { DraftGuard } from "#src/components/DraftGuard.tsx";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { canReply } from "#src/lib/tickets.ts";
import { useHeldEdits } from "#src/lib/use-leave-guard.ts";
import { UnsavedHost, useReportUnsaved } from "#src/lib/use-unsaved.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, Form, Textarea } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Toolbar } from "#src/ui/Section.tsx";

/**
 * The answer to an open request: a reply, which closes it, or closing it as solved, which asks first. A reply that is
 * typed and not sent is kept: leaving asks, whether the form is in a drawer or on a page of its own.
 */
export function ReplyForm({
  language,
  api,
  ticketId,
  field,
  textId,
  seenAs = "liveOps.replyInfo",
  done,
}: Readonly<{
  language: Language;
  api: string;
  ticketId: string;
  field: RefObject<HTMLTextAreaElement | null>;
  /** The id of the request's own text, read out with the field that takes the focus. */
  textId: string;
  /** From whom the player sees it: the event's team, unless Questify answers. */
  seenAs?: MessageKey;
  done: (says: string) => void;
}>) {
  const t = useTranslator(language);
  const [reply, setReply] = useState("");
  const [missing, setMissing] = useState(false);
  const { busy, taken, decide } = useDecision(language, api, done);
  const { ask, dialog } = useConfirmation(language);
  const fieldId = useId();
  const drawer = useContext(UnsavedHost);
  const unsent = !taken && reply.trim() !== "";
  useReportUnsaved(drawer, useId(), unsent);
  useHeldEdits(unsent);
  const answer = (payload: object, says: string) =>
    decide({ method: "POST", path: `/tickets/${ticketId}/answer`, payload }, says);
  const send = () => {
    if (!canReply(reply)) {
      setMissing(true);
      field.current?.focus();
      return;
    }
    void answer({ reply: reply.trim() }, t("liveOps.replySent"));
  };
  const solve = () =>
    ask({
      title: t("liveOps.solvedTitle"),
      body: t("liveOps.solvedBody"),
      confirmLabel: t("liveOps.solvedGo"),
      run: () => answer({}, t("liveOps.requestClosed")),
    });
  return (
    <Form
      noValidate
      onSubmit={(sent) => {
        sent.preventDefault();
        send();
      }}
    >
      <Field
        id={fieldId}
        label={t("liveOps.replyLabel")}
        info={infoTip(t, seenAs)}
        error={missing ? t("liveOps.replyMissing") : undefined}
      >
        <Textarea
          ref={field}
          dir="auto"
          rows={4}
          maxLength={TICKET_TEXT_MAX}
          value={reply}
          readOnly={busy}
          aria-describedby={missing ? `${textId} ${fieldId}-error` : textId}
          onChange={(typed) => {
            setReply(typed.target.value);
            setMissing(false);
          }}
        />
      </Field>
      <Toolbar>
        <Button variant="primary" type="submit" disabled={busy} aria-busy={busy}>
          {t("tickets.send")}
        </Button>
        <Button disabled={busy} onClick={solve}>
          {t("liveOps.solved")}
        </Button>
      </Toolbar>
      {dialog}
      {drawer === undefined ? <DraftGuard language={language} dirty={unsent && !busy} /> : null}
    </Form>
  );
}
