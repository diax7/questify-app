"use client";

import { joinList, type Language, type MessageKey } from "@questify/shared";
import { useRef, useState } from "react";
import { ActionDialog, useReason } from "#src/components/console/ActionDialog.tsx";
import styles from "#src/components/console/console.module.css";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { type OwnerEmailChange } from "#src/lib/console-organizers.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { isEmail } from "#src/lib/operators.ts";
import { clockOf } from "#src/lib/saudi-time.ts";
import { Button } from "#src/ui/Button.tsx";
import { Muted, Notice } from "#src/ui/Feedback.tsx";
import { Field, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Toolbar } from "#src/ui/Section.tsx";

const IDENTITY_CHECKS = ["known_phone", "id_document", "contract_contact", "other"] as const;
type IdentityCheck = (typeof IDENTITY_CHECKS)[number];
/** The words of each identity check and each closed state (message keys are camel case, the API's codes snake case). */
const IDENTITY_KEYS = {
  known_phone: "console.ownerEmail.identity.knownPhone",
  id_document: "console.ownerEmail.identity.idDocument",
  contract_contact: "console.ownerEmail.identity.contractContact",
  other: "console.ownerEmail.identity.other",
} as const satisfies Record<IdentityCheck, MessageKey>;
const CLOSED_KEYS: Readonly<Record<string, MessageKey>> = {
  confirmed: "console.ownerEmail.last.confirmed",
  cancelled: "console.ownerEmail.last.cancelled",
  stopped: "console.ownerEmail.last.stopped",
  expired: "console.ownerEmail.last.expired",
  send_failed: "console.ownerEmail.last.sendFailed",
  email_taken: "console.ownerEmail.last.emailTaken",
};
const CHANGES_API = "/v1/admin/owner-email-changes";

/** Whether a change still waits, for the owner's confirmation or for its hold to pass; another cannot start then. */
export const isWaiting = (change: OwnerEmailChange | null): boolean =>
  change?.state === "pending" || change?.state === "held";

/** Whether the old address said no, before the change was made or after it: the team has to call the organizer. */
export const isRefused = ({ state, disputedAt }: Pick<OwnerEmailChange, "state" | "disputedAt">) =>
  state === "stopped" || disputedAt !== null;

/** The words of a closed change. Only a held row has `appliesAt`, so `send_failed` with one failed at the old address's notice. */
export function closedKey(change: Pick<OwnerEmailChange, "state" | "appliesAt">): MessageKey {
  if (change.state === "send_failed" && change.appliesAt !== null) {
    return "console.ownerEmail.last.noticeFailed";
  }
  return CLOSED_KEYS[change.state] ?? "console.ownerEmail.last.cancelled";
}

/** Where a change stands: what it waits for, or how it ended. */
function standing(change: OwnerEmailChange, language: Language): string {
  const t = translatorFor(language);
  const email = isolate(change.newEmail ?? "");
  if (change.state === "pending") {
    return t("console.ownerEmail.pending", { email, time: clockOf(change.expiresAt, language) });
  }
  if (change.state === "held") {
    return t("console.ownerEmail.held", {
      email,
      time: clockOf(change.appliesAt ?? change.expiresAt, language),
    });
  }
  return t(closedKey(change), {
    email,
    time: clockOf(change.closedAt ?? change.expiresAt, language),
  });
}

/**
 * A change of the owner's sign-in email that waits, with Resend and Cancel, and one the old address stopped or disputed,
 * which the team has to follow up (T-701b, FR-1784, ADR-490). Nothing for any other.
 */
export function OwnerEmailNote({
  language,
  change,
  done,
}: Readonly<{
  language: Language;
  change: OwnerEmailChange | null;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const { ask, dialog } = useConfirmation(language);
  const waiting = isWaiting(change);
  if (change === null || (!waiting && !isRefused(change))) {
    return null;
  }
  const act = async (step: "resend" | "cancel", payload: object, says: string) => {
    const path = `${CHANGES_API}/${change.id}/${step}`;
    if ((await send({ method: "POST", path, payload })) !== null) {
      done(says);
    }
  };
  return (
    <>
      <Notice tone={isRefused(change) ? "danger" : "info"} as="div">
        <div className={styles.standing}>
          <p>
            <strong>{t("console.ownerEmail.title")}</strong>
            <span>
              {standing(change, language)}
              {change.disputedAt === null ? null : ` ${t("console.ownerEmail.disputed")}`}
            </span>
          </p>
          {waiting ? (
            <Toolbar>
              {change.state === "pending" ? (
                <Button
                  disabled={busy}
                  onClick={() =>
                    void act("resend", { lang: language }, t("console.ownerEmail.resent"))
                  }
                >
                  {t("console.ownerEmail.resend")}
                </Button>
              ) : null}
              <Button
                disabled={busy}
                onClick={() =>
                  ask({
                    title: t("hq.ownerEmail.drop.title"),
                    body: t("hq.ownerEmail.kept"),
                    confirmLabel: t("hq.ownerEmail.drop"),
                    tone: "danger",
                    run: () => act("cancel", {}, t("console.ownerEmail.cancelled")),
                  })
                }
              >
                {t("hq.ownerEmail.drop")}
              </Button>
            </Toolbar>
          ) : null}
        </div>
      </Notice>
      {dialog}
    </>
  );
}

/**
 * Starts a change of the owner's sign-in email: the new address, how the admin checked who is asking, and why. The owner
 * confirms from the new mailbox, and the admin never sees the code. It names the other organizers the account owns.
 */
export function OwnerEmailDialog({
  language,
  organizer,
  last,
  others,
  close,
  done,
}: Readonly<{
  language: Language;
  organizer: Readonly<{ id: string; name: string }>;
  /** How the last one ended. */
  last: OwnerEmailChange | null;
  others: readonly string[];
  close: () => void;
  done: (says: string) => void;
}>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const field = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [wrong, setWrong] = useState(false);
  const [identityCheck, setIdentityCheck] = useState<IdentityCheck>("known_phone");
  const reason = useReason({ language, busy });
  const start = async (form: HTMLFormElement) => {
    const words = reason.take();
    const usable = isEmail(email);
    setWrong(!usable);
    if (words === null || !usable) {
      focusFirst(form);
      return;
    }
    const answer = await send({
      method: "POST",
      path: `/v1/admin/organizers/${organizer.id}/owner-email`,
      payload: { newEmail: email.trim(), identityCheck, reason: words, lang: language },
    });
    if (answer !== null) {
      done(t("console.ownerEmail.started"));
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.ownerEmail.title", { name: isolate(organizer.name) })}
      body={t("hq.ownerEmail.body")}
      action={t("hq.ownerEmail.send")}
      danger
      busy={busy}
      first={field}
      cancel={close}
      send={(form) => void start(form)}
    >
      {others.length === 0 ? null : (
        <Notice tone="warning">
          {t("hq.ownerEmail.others", { organizers: joinList(others.map(isolate), language) })}
        </Notice>
      )}
      <Field
        label={t("console.ownerEmail.newEmail")}
        error={wrong ? t("liveOps.emailWrong") : undefined}
      >
        <Input
          ref={field}
          type="email"
          dir="ltr"
          autoComplete="off"
          maxLength={254}
          value={email}
          readOnly={busy}
          onChange={(typed) => {
            setEmail(typed.target.value);
            setWrong(false);
          }}
        />
      </Field>
      <Field label={t("console.ownerEmail.identity")}>
        <Select
          value={identityCheck}
          disabled={busy}
          onChange={(chosen) => setIdentityCheck(chosen.target.value as IdentityCheck)}
        >
          {IDENTITY_CHECKS.map((one) => (
            <option key={one} value={one}>
              {t(IDENTITY_KEYS[one])}
            </option>
          ))}
        </Select>
      </Field>
      {reason.field}
      {last === null ? null : <Muted>{standing(last, language)}</Muted>}
    </ActionDialog>
  );
}
