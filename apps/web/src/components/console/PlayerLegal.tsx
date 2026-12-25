"use client";

import {
  DATA_REQUEST_REASONS,
  dataExportFileName,
  formatNumber,
  isCaseReference,
  type Language,
} from "@questify/shared";
import { useId, useRef, useState } from "react";
import { ActionDialog } from "#src/components/console/ActionDialog.tsx";
import { Answer } from "#src/components/console/Answer.tsx";
import type { ActionProps } from "#src/components/console/PlayerActions.tsx";
import { DATA_REASON } from "#src/components/console/PlayerHistory.tsx";
import { useOnce } from "#src/components/console/use-once.ts";
import { useChange } from "#src/components/organizer/use-change.ts";
import {
  dataExportPath,
  erasePath,
  pendingPath,
  readEraseAnswer,
  readPending,
} from "#src/lib/console-players.ts";
import { isolate, translatorFor } from "#src/lib/language.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { Checkbox, Field, Input, Select } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { infoTip } from "#src/ui/info.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** Saves the file in the admin's browser; the page keeps no copy once the link is let go. */
function saveFile(body: unknown): void {
  const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = dataExportFileName(new Date());
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** The case a data request belongs to: why, and its number, which names nobody. */
function useCase(language: Language, busy: boolean) {
  const t = translatorFor(language);
  const [reasonCode, setReasonCode] = useState("");
  const [reference, setReference] = useState("");
  const [sent, setSent] = useState(false);
  const first = useRef<HTMLSelectElement>(null);
  const numbered = isCaseReference(reference);
  const take = () => {
    setSent(true);
    return reasonCode !== "" && numbered ? { reasonCode, reference } : null;
  };
  const fields = (
    <>
      <Field
        label={t("console.player.legal.reason")}
        error={sent && reasonCode === "" ? t("console.player.reason.choose") : undefined}
      >
        <Select
          ref={first}
          value={reasonCode}
          disabled={busy}
          onChange={(chosen) => setReasonCode(chosen.target.value)}
        >
          <option value="">{t("console.player.reason.choose")}</option>
          {DATA_REQUEST_REASONS.map((code) => (
            <option key={code} value={code}>
              {t(DATA_REASON[code])}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label={t("console.player.legal.reference")}
        info={infoTip(t, "console.player.legal.reference.hint")}
        error={sent && !numbered ? t("console.player.legal.reference.hint") : undefined}
      >
        <Input
          dir="ltr"
          autoComplete="off"
          maxLength={64}
          value={reference}
          readOnly={busy}
          onChange={(changed) => setReference(changed.target.value.trim())}
        />
      </Field>
    </>
  );
  return { first, fields, take };
}

/**
 * Everything Questify holds about the player, as a file (T-708, FR-1778, ADR-483). It is handed over outside the system,
 * so once it is saved the dialog says how, and stays until it is closed.
 */
export function ExportDialog({
  language,
  record,
  close,
  reload,
}: Omit<ActionProps, "done"> &
  Readonly<{
    /** The file is there: the record has a new line about it. */
    reload: () => void;
  }>) {
  const t = translatorFor(language);
  const says = useId();
  const [there, setThere] = useState(false);
  const { busy, send } = useOnce(language);
  const legal = useCase(language, busy);
  const act = async (form: HTMLFormElement) => {
    const payload = legal.take();
    if (payload === null) {
      focusFirst(form);
      return;
    }
    const answer = await send(dataExportPath(record.player.id), payload);
    if (answer !== null) {
      saveFile(answer.body);
      setThere(true);
      reload();
    }
  };
  if (there) {
    return (
      <Dialog
        key="there"
        role="dialog"
        title={t("console.player.legal.history.export")}
        describedById={says}
        cancel={close}
        actions={
          <Button variant="primary" onClick={close}>
            {t("common.close")}
          </Button>
        }
      >
        <p id={says}>{t("console.player.legal.export.done")}</p>
      </Dialog>
    );
  }
  return (
    <ActionDialog
      language={language}
      title={t("hq.player.export.title", { name: isolate(`@${record.player.username}`) })}
      body={t("console.player.legal.intro")}
      action={t("console.player.legal.export")}
      busy={busy}
      first={legal.first}
      cancel={close}
      send={(form) => void act(form)}
    >
      {legal.fields}
    </ActionDialog>
  );
}

/** What an erasure needs besides its case: the username typed, and a yes to the prizes that would be given up. */
export function EraseDialog({ language, record, close, done }: ActionProps) {
  const t = translatorFor(language);
  const { id, username } = record.player;
  const [typed, setTyped] = useState("");
  const [forfeit, setForfeit] = useState(false);
  const [sent, setSent] = useState(false);
  const pending = useConsoleRead(pendingPath(id), readPending);
  const { busy, send } = useChange(language, "", (body) => {
    // A prize was reserved since this opened: what the refusal is about comes into sight, with its question.
    if (errorCodeOf(body) === "handover_pending") {
      void pending.refresh();
    }
    return undefined;
  });
  const legal = useCase(language, busy);
  const prizes = pending.state.kind === "ready" ? pending.state.value.length : 0;
  // The page writes the name as @name, so it is taken either way.
  const same = typed.trim().replace(/^@/, "") === username;
  const allowed = same && (prizes === 0 || forfeit);
  const act = async (form: HTMLFormElement) => {
    setSent(true);
    const why = legal.take();
    if (why === null || !allowed) {
      focusFirst(form);
      return;
    }
    const answer = await send({
      method: "POST",
      path: erasePath(id),
      payload: { ...why, username, forfeit },
    });
    if (answer !== null && readEraseAnswer(answer.body) !== undefined) {
      done(t("hq.player.erased"));
    }
  };
  return (
    <ActionDialog
      language={language}
      title={t("hq.player.erase.title", { name: isolate(`@${username}`) })}
      body={t("console.player.legal.erase.intro")}
      action={t("console.player.legal.erase")}
      danger
      busy={busy}
      held={pending.state.kind !== "ready"}
      first={legal.first}
      cancel={close}
      send={(form) => void act(form)}
    >
      <Answer language={language} read={pending} shape="form">
        {() => (
          <>
            {legal.fields}
            {prizes === 0 ? null : (
              <Notice tone="warning" as="div">
                <Stack>
                  <span>
                    {t("console.player.legal.erase.pending", {
                      count: formatNumber(prizes, language),
                    })}
                  </span>
                  <Checkbox
                    label={t("console.player.legal.erase.forfeit")}
                    checked={forfeit}
                    disabled={busy}
                    aria-invalid={sent && !forfeit ? true : undefined}
                    onChange={(changed) => setForfeit(changed.target.checked)}
                  />
                </Stack>
              </Notice>
            )}
            <Field
              label={t("console.player.legal.erase.typed", { name: isolate(`@${username}`) })}
              error={sent && !same ? t("hq.player.notSame") : undefined}
            >
              <Input
                dir="auto"
                autoComplete="off"
                maxLength={32}
                value={typed}
                readOnly={busy}
                onChange={(changed) => setTyped(changed.target.value)}
              />
            </Field>
          </>
        )}
      </Answer>
    </ActionDialog>
  );
}
