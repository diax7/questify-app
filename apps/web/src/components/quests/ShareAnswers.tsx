"use client";

import { surveyShareStateSchema, type Language } from "@questify/shared";
import { useState } from "react";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation } from "#src/components/useConfirmation.tsx";
import { isRecord } from "#src/lib/is-record.ts";
import { surveyLinkOf } from "#src/lib/survey-links.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge } from "#src/ui/Feedback.tsx";
import { Field, InlineControls, Input } from "#src/ui/Field.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Toolbar } from "#src/ui/Section.tsx";

const sharedOf = (body: unknown): boolean | undefined => {
  const parsed = surveyShareStateSchema.safeParse(body);
  return parsed.success ? parsed.data.shared : undefined;
};

const tokenIn = (body: unknown): string | null =>
  isRecord(body) && typeof body["token"] === "string" ? body["token"] : null;

/**
 * The speaker's link to one survey's answers (FR-1210, ADR-376): made, made anew, or stopped, each asked about first. The
 * link is there once, right after it was made; only a trace of it is kept.
 */
export function ShareAnswers({
  language,
  api,
  questId,
}: Readonly<{ language: Language; api: string; questId: string }>) {
  const t = useTranslator(language);
  const path = `/quests/${questId}/survey-share`;
  const { state } = useEventRead(`${api}${path}`, sharedOf, api);
  const { busy, send, change } = useChange(language, api);
  const { ask, dialog } = useConfirmation(language);
  const copy = useCopy(language);
  const [link, setLink] = useState<string | null>(null);
  if (state.kind !== "ready") {
    return null;
  }
  const shared = state.value;
  const make = async () => {
    const answer = await send({ method: "POST", path, payload: {} });
    const token = answer === null ? null : tokenIn(answer.body);
    setLink(token === null ? null : surveyLinkOf(window.location.origin, language, token));
  };
  const stop = async () => {
    await change({ method: "DELETE", path }, t("surveyResults.share.stopped"));
    setLink(null);
  };
  const makes = t(shared ? "surveyResults.share.replace" : "surveyResults.share.create");
  const askMake = () =>
    ask({
      title: t("surveyResults.share.makeTitle"),
      body: t("surveyResults.share.makeBody"),
      confirmLabel: makes,
      run: make,
    });
  const askStop = () =>
    ask({
      title: t("surveyResults.share.stopTitle"),
      body: t("surveyResults.share.stopBody"),
      confirmLabel: t("surveyResults.share.stop"),
      tone: "danger",
      run: stop,
    });
  return (
    <DrawerPart
      title={t("surveyResults.share.title")}
      info={
        <>
          {infoTip(t, "surveyResults.share.info")}
          {shared ? <Badge tone="success">{t("surveyResults.share.active")}</Badge> : null}
        </>
      }
    >
      {link === null ? null : (
        <Field label={t("surveyResults.share.link")} info={infoTip(t, "surveyResults.share.once")}>
          <InlineControls>
            <Input dir="ltr" readOnly value={link} />
            <Button onClick={() => void copy(link)}>
              <Icon name="copy" />
              {t("surveyResults.share.copy")}
            </Button>
          </InlineControls>
        </Field>
      )}
      <Toolbar>
        <Button disabled={busy} onClick={askMake}>
          <Icon name="share" />
          {makes}
        </Button>
        {shared ? (
          <Button variant="danger" disabled={busy} onClick={askStop}>
            {t("surveyResults.share.stop")}
          </Button>
        ) : null}
      </Toolbar>
      {dialog}
    </DrawerPart>
  );
}
