"use client";

import {
  formatNumber,
  toWesternDigits,
  type AdminInvitationDetail,
  type InvitationApproveBody,
  type Language,
} from "@questify/shared";
import { useState } from "react";
import styles from "#src/components/console/console.module.css";
import { Chips } from "#src/components/event/Choices.tsx";
import { NoteDialog } from "#src/components/organizer/NoteDialog.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import {
  NOTE_MAX,
  approvalBlock,
  approvalBodyOf,
  approvalDraftOf,
  approvalRefusalText,
  invitationPath,
  isRenamed,
  readApproved,
  type ApprovalBlock,
  type ApprovalDraft,
  type ApprovalProblem,
} from "#src/lib/console-invitations.ts";
import {
  NAME_REASON_KEYS,
  NOT_ELIGIBLE_KEYS,
  eventRefusalText,
  riyadhTime,
} from "#src/lib/invitations.ts";
import { nameIn } from "#src/lib/console.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { Button } from "#src/ui/Button.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Field, Form, Input, Textarea } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { Section, Toolbar } from "#src/ui/Section.tsx";
import { TextLink } from "#src/ui/Text.tsx";

export type InvitationProps = Readonly<{
  language: Language;
  detail: AdminInvitationDetail;
  /** It was done: says so and reads the request again. */
  done: (says: string) => void;
  /** Reads the request again and says nothing. */
  refresh: () => Promise<void>;
}>;

/** The event the invitations lead to, as a question names it. */
const eventOf = ({ campaign }: AdminInvitationDetail, language: Language): string =>
  isolate(nameIn(campaign.event.name, language));

/** Ends a request with a note its organizer reads: declines one that waits, or stops one that is being sent. */
export function EndDialog({
  language,
  detail,
  done,
  refresh,
  step,
  close,
}: InvitationProps & Readonly<{ step: "refuse" | "cancel"; close: () => void }>) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "");
  const refuses = step === "refuse";
  const name = eventOf(detail, language);
  const end = async (note: string) => {
    const path = `${invitationPath(detail.campaign.id)}/${step}`;
    if ((await send({ method: "POST", path, payload: { note } })) === null) {
      await refresh();
      return;
    }
    done(t(refuses ? "hq.addon.declined" : "hq.invitation.stopped"));
  };
  return (
    <NoteDialog
      language={language}
      title={t(refuses ? "hq.invitation.refuse.title" : "hq.invitation.stop.title", { name })}
      body={t(refuses ? "hq.invitation.refuse.body" : "hq.invitation.stop.body")}
      label={t("hq.invitation.forOrganizer")}
      missing={t("hq.reject.missing")}
      max={NOTE_MAX}
      action={t(refuses ? "hq.reject" : "hq.invitation.stop")}
      danger
      busy={busy}
      cancel={close}
      send={(note) => void end(note)}
    />
  );
}

/** By which way, how many, when, and a word for the owner. What is wrong stands under its field. */
function Terms({
  language,
  detail,
  draft,
  wrong,
  busy,
  change,
}: Readonly<{
  language: Language;
  detail: AdminInvitationDetail;
  draft: ApprovalDraft;
  wrong: ApprovalProblem | null;
  busy: boolean;
  change: (patch: Partial<ApprovalDraft>) => void;
}>) {
  const t = translatorFor(language);
  const error = (field: ApprovalProblem) =>
    wrong === field ? t(`console.invCampaign.invalid.${field}`) : undefined;
  return (
    <>
      <Chips
        legend={t("console.invCampaign.field.channels")}
        info={infoTip(t, "console.invCampaign.channel.hint")}
        options={detail.availableChannels.map((value) => ({
          value,
          label: t(`console.invCampaign.channel.${value}`),
        }))}
        chosen={(["push", "sms"] as const).filter((channel) => draft[channel])}
        error={error("channels")}
        disabled={busy}
        change={(channel, on) => change({ [channel]: on })}
      />
      <div className={styles.short}>
        <Field label={t("console.invCampaign.field.cap")} error={error("cap")}>
          <Input
            inputMode="numeric"
            dir="ltr"
            value={draft.cap}
            readOnly={busy}
            onChange={(typed) => change({ cap: toWesternDigits(typed.target.value) })}
          />
        </Field>
      </div>
      <div className={styles.short}>
        <Field
          label={t("console.invCampaign.field.sendAt")}
          info={infoTip(t, "console.invCampaign.sendAt.hint")}
          error={error("sendAt")}
        >
          <DateTimeInput
            language={language}
            value={draft.sendAt}
            readOnly={busy}
            onChange={(chosen) => change({ sendAt: chosen.target.value })}
          />
        </Field>
      </div>
      <Field label={t("console.invCampaign.field.note")} error={error("note")}>
        <Textarea
          dir="auto"
          rows={2}
          maxLength={NOTE_MAX}
          value={draft.note}
          readOnly={busy}
          onChange={(typed) => change({ note: typed.target.value })}
        />
      </Field>
    </>
  );
}

/** What the decision weighs: how many invitations they ask for, and how many players there are for them now. */
function Weighed({
  language,
  detail: { campaign, estimate },
}: Readonly<{ language: Language; detail: AdminInvitationDetail }>) {
  const t = translatorFor(language);
  const count = (of: number) => ({ count: formatNumber(of, language) });
  return (
    <p className={styles.weighed}>
      <Facts
        facts={[
          <strong key="asked">{t("hq.invitation.askedFor", count(campaign.size))}</strong>,
          estimate === null ? null : (
            <strong key="match" data-testid="estimate">
              {t("hq.invitation.matchNow", count(estimate))}
            </strong>
          ),
        ]}
      />
    </p>
  );
}

/** Why it cannot be approved now, in one line for each thing that stands in the way. */
function Blocked({
  language,
  detail,
  block,
}: Readonly<{ language: Language; detail: AdminInvitationDetail; block: ApprovalBlock }>) {
  const t = translatorFor(language);
  const { eventIssue, names } = detail;
  const reasons = [
    eventIssue === null ? null : t(NOT_ELIGIBLE_KEYS[eventIssue]),
    ...(["ar", "en"] as const).map((one) => {
      const { issue } = names[one];
      return issue === null
        ? null
        : t(`invCampaign.nameProblem.${one}`, { reason: t(NAME_REASON_KEYS[issue]) });
    }),
    block === "noName" ? t("hq.invitation.noName") : null,
  ].filter((reason) => reason !== null);
  return (
    <Notice tone="warning" as="div" data-testid="block">
      {block === "noChannel" ? (
        <p>
          {t("hq.invitation.noChannel")}{" "}
          <TextLink href={`/${language}/console/health`}>{t("console.health.title")}</TextLink>
        </p>
      ) : null}
      {reasons.map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
    </Notice>
  );
}

/** What is said once it is approved, with the new time where the sending moved out of the quiet hours. */
function approvedText(body: unknown, language: Language): string {
  const t = translatorFor(language);
  const approved = readApproved(body);
  const sendAt = approved?.campaign.sendAt ?? null;
  return approved?.sendAtMoved === true && sendAt !== null
    ? t("console.invCampaign.sendAtMoved", { time: riyadhTime(sendAt, language) })
    : t("console.invCampaign.approved");
}

/**
 * The decision about a request that waits (FR-738): the channels (one message a player, ADR-356 (4)), how many may go
 * out and from when, or declining it. It sends the event's names as this page showed them, so a new name in the
 * meantime is caught by the API and its text read here first.
 */
export function InvitationApprove({ language, detail, done, refresh }: InvitationProps) {
  const t = translatorFor(language);
  const { busy, send } = useChange(language, "", (body) =>
    isRenamed(body)
      ? t("console.invCampaign.renamed")
      : (eventRefusalText(body, t) ?? approvalRefusalText(body, t)),
  );
  const { ask, dialog } = useConfirmation(language);
  const [draft, setDraft] = useState(() =>
    approvalDraftOf(detail.campaign, new Date(), detail.availableChannels),
  );
  const [wrong, setWrong] = useState<ApprovalProblem | null>(null);
  const [refusing, setRefusing] = useState(false);
  const block = approvalBlock(detail);
  const approve = async (payload: InvitationApproveBody) => {
    const path = `${invitationPath(detail.campaign.id)}/approve`;
    const answer = await send({ method: "POST", path, payload });
    if (answer === null) {
      await refresh();
      return;
    }
    done(approvedText(answer.body, language));
  };
  const submit = (form: HTMLFormElement) => {
    const checked = approvalBodyOf(draft, detail);
    if ("problem" in checked) {
      setWrong(checked.problem);
      focusFirst(form);
      return;
    }
    const { cap, sendAt } = checked.body;
    ask({
      title: t("hq.invitation.approve.title", { name: eventOf(detail, language) }),
      body: t("hq.invitation.approve.body", { cap, time: riyadhTime(sendAt, language) }),
      confirmLabel: t("console.invCampaign.approve.button"),
      run: () => approve(checked.body),
    });
  };
  const decline = (
    <Button disabled={busy} onClick={() => setRefusing(true)}>
      {t("hq.reject")}
    </Button>
  );
  return (
    <Section title={t("hq.decision")} look="sub">
      <Weighed language={language} detail={detail} />
      {block === null ? (
        <Form
          noValidate
          onSubmit={(sent) => {
            sent.preventDefault();
            submit(sent.currentTarget);
          }}
        >
          <Terms
            language={language}
            detail={detail}
            draft={draft}
            wrong={wrong}
            busy={busy}
            change={(patch) => {
              setDraft({ ...draft, ...patch });
              setWrong(null);
            }}
          />
          <Toolbar>
            <Button variant="primary" type="submit" disabled={busy} aria-busy={busy}>
              {t("console.invCampaign.approve.button")}
            </Button>
            {decline}
          </Toolbar>
        </Form>
      ) : (
        <>
          <Blocked language={language} detail={detail} block={block} />
          <Toolbar>{decline}</Toolbar>
        </>
      )}
      {dialog}
      {refusing ? (
        <EndDialog
          language={language}
          detail={detail}
          step="refuse"
          close={() => setRefusing(false)}
          done={(says) => {
            setRefusing(false);
            done(says);
          }}
          refresh={refresh}
        />
      ) : null}
    </Section>
  );
}
