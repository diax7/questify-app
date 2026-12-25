"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { Needed } from "#src/components/organizer/Awaited.tsx";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import styles from "#src/components/onsite/onsite.module.css";
import { InviteStatus } from "#src/components/onsite/InviteStatus.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { startBeat } from "#src/lib/beat.ts";
import {
  codesText,
  inviteName,
  isOpenCode,
  type InviteView,
  type OpenCode,
} from "#src/lib/operators.ts";
import { Button } from "#src/ui/Button.tsx";
import { Dialog } from "#src/ui/Dialog.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { QrImage } from "#src/ui/QrImage.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** While a code is on the screen somebody is about to scan it: who took it is there a moment later. */
const LOOK_MS = 5000;

/** One code: its picture while it can be used, then who used it. */
function CodeFace({
  language,
  code,
  large = false,
}: Readonly<{ language: Language; code: InviteView; large?: boolean }>) {
  const t = useTranslator(language);
  return isOpenCode(code) ? (
    <QrImage
      text={code.url}
      label={t("operators.printCard", { label: code.label })}
      size={large ? "large" : "md"}
    />
  ) : (
    <InviteStatus language={language} invite={code} />
  );
}

/** The codes on paper, one card for each person: only the printer sees them. */
function PrintSheet({
  language,
  codes,
}: Readonly<{ language: Language; codes: readonly OpenCode[] }>) {
  const t = useTranslator(language);
  return createPortal(
    <div className={styles.sheet}>
      {codes.map((code) => (
        <article key={code.id} className={styles.card}>
          <QrImage
            text={code.url}
            label={t("operators.printCard", { label: code.label })}
            size="large"
          />
          <strong>
            <bdi>{code.label}</bdi>
          </strong>
          <p>{t("operators.printHint")}</p>
        </article>
      ))}
    </div>,
    document.body,
  );
}

/** The codes themselves: one large, or a batch side by side; their shape while they are on the way. */
function Shown({
  language,
  read,
  codes,
}: Readonly<{ language: Language; read: Needed; codes: readonly InviteView[] }>) {
  const t = useTranslator(language);
  const { state, reload } = read;
  const [only, ...others] = codes;
  if (only === undefined) {
    return state.kind === "failed" || (state.kind === "ready" && state.late === true) ? (
      <Failed language={language} retry={() => void reload()} />
    ) : (
      <Skeleton label={t("common.loading")} shape="form" />
    );
  }
  if (others.length === 0) {
    return (
      <div className={styles.code} role="status">
        <CodeFace language={language} code={only} large />
      </div>
    );
  }
  return (
    <ul className={styles.codes} tabIndex={0} aria-label={t("operators.invitesTitle")}>
      {codes.map((code) => (
        <li key={code.id}>
          <CodeFace language={language} code={code} />
          <bdi>{code.label}</bdi>
        </li>
      ))}
    </ul>
  );
}

/**
 * The codes that make somebody an operator, as soon as they exist and whenever they are asked for again: to be scanned
 * from the screen, copied, or printed one card for each person (FR-902). A code that is used while it is shown says who
 * took it. The API gives their addresses to the owner alone, with the list of the team: `read` is that list.
 */
export function CodesDialog({
  language,
  shown,
  invites,
  read,
  look,
  close,
}: Readonly<{
  language: Language;
  /** The ids of the codes, in the order they are shown. Those just made are not in the list yet. */
  shown: readonly string[];
  invites: readonly InviteView[];
  read: Needed;
  /** Reads the list again, quietly. */
  look: () => unknown;
  close: () => void;
}>) {
  const t = useTranslator(language);
  const copy = useCopy(language);
  useEffect(() => startBeat(() => void look(), LOOK_MS), [look]);
  const codes = shown.flatMap((id) => invites.find((invite) => invite.id === id) ?? []);
  const usable = codes.filter(isOpenCode);
  const [first] = codes;
  const one = shown.length === 1;
  return (
    <Dialog
      role="dialog"
      title={
        one && first !== undefined ? (
          <bdi>{inviteName(first)}</bdi>
        ) : (
          t("liveOps.codes", { count: formatNumber(shown.length, language) })
        )
      }
      cancel={close}
      actions={
        <>
          <Button onClick={close}>{t("common.close")}</Button>
          <Button disabled={usable.length === 0} onClick={() => void copy(codesText(usable))}>
            <Icon name="copy" />
            {t(one ? "surveyResults.share.copy" : "studio.row.copy")}
          </Button>
          <Button variant="primary" disabled={usable.length === 0} onClick={() => window.print()}>
            {t("operators.print")}
          </Button>
        </>
      }
    >
      <Shown language={language} read={read} codes={codes} />
      <PrintSheet language={language} codes={usable} />
    </Dialog>
  );
}
