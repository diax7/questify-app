"use client";

import { CHEER_MINUTES_KEYS, type Language } from "@questify/shared";
import { useState } from "react";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useChange } from "#src/components/organizer/use-change.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useFlip } from "#src/components/organizer/use-flip.ts";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useStopCheers } from "#src/components/run/use-stop-cheers.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { useConfirmation, type Confirmation } from "#src/components/useConfirmation.tsx";
import {
  DEFAULT_MOMENT_MINUTES,
  MOMENT_CHOICES,
  cheersReadingOf,
  cheersReady,
  runsUntil,
  type CheersReading,
} from "#src/lib/cheers.ts";
import { shortTime } from "#src/lib/clock.ts";
import { useNow } from "#src/lib/use-now.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Notice, ScreenReaderOnly } from "#src/ui/Feedback.tsx";
import { Field, Select, Switch } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Changes } from "#src/ui/ReadOnly.tsx";
import { Section, Toolbar } from "#src/ui/Section.tsx";

type Props = Readonly<{ language: Language; organizerId: string; eventId: string; owner: boolean }>;
type Ask = (question: Confirmation) => void;

/** A moment ends by itself, so what stands here is never older than this. */
const EVERY_MS = 30_000;

const cheersPayload = (enabled: boolean) => ({ enabled });

/** Whether the app has a cheer button at all: the owner switches it, an editor reads how it stands. */
function CheersSwitch({
  language,
  api,
  reading,
  owner,
  ask,
}: Readonly<{
  language: Language;
  api: string;
  reading: CheersReading;
  owner: boolean;
  ask: Ask;
}>) {
  const t = useTranslator(language);
  const { stage } = useStage();
  const { on, busy, flip } = useFlip(language, api, {
    path: "/cheers",
    on: reading.switchOn,
    payload: cheersPayload,
  });
  if (!owner) {
    return (
      <>
        <Badge tone={on ? "success" : "neutral"}>
          {t(on ? "studio.state.on" : "studio.state.off")}
        </Badge>
        <Badge>{t("studio.state.ownerOnly")}</Badge>
      </>
    );
  }
  /** While players are in, they lose the button at once, so that is asked first. */
  const turn = (next: boolean) =>
    next || stage !== "live"
      ? void flip(next)
      : ask({
          title: t("events.switchOff.title", { feature: t("events.cheers.title") }),
          body: t("events.switchOff.body"),
          confirmLabel: t("events.switchOff.confirm"),
          tone: "danger",
          run: () => flip(false, true),
        });
  return (
    <Switch
      label={<ScreenReaderOnly>{t("events.cheers.label")}</ScreenReaderOnly>}
      checked={on}
      disabled={busy}
      aria-busy={busy}
      onChange={(pressed) => turn(pressed.currentTarget.checked)}
    />
  );
}

/** How long the moment lasts, and its start. */
function StartMoment({ language, api }: Readonly<{ language: Language; api: string }>) {
  const t = useTranslator(language);
  const [minutes, setMinutes] = useState(DEFAULT_MOMENT_MINUTES);
  const { busy, change } = useChange(language, api);
  const start = () =>
    change({ method: "POST", path: "/cheers/start", payload: { minutes } }, t("cheers.started"));
  return (
    <>
      <Field label={t("cheers.minutes")}>
        <Select
          value={String(minutes)}
          disabled={busy}
          onChange={(picked) =>
            setMinutes(
              MOMENT_CHOICES.find((choice) => String(choice) === picked.target.value) ??
                DEFAULT_MOMENT_MINUTES,
            )
          }
        >
          {MOMENT_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {t(CHEER_MINUTES_KEYS[choice])}
            </option>
          ))}
        </Select>
      </Field>
      <Toolbar>
        <Button disabled={busy} aria-busy={busy} onClick={() => void start()}>
          {t("cheers.start")}
        </Button>
      </Toolbar>
    </>
  );
}

type Stopping = Pick<ReturnType<typeof useStopCheers>, "busy" | "stop">;

/** The moment that runs: until when, and its end. */
function LiveMoment({
  language,
  until,
  owner,
  stopping: { busy, stop },
}: Readonly<{ language: Language; until: string; owner: boolean; stopping: Stopping }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  return (
    <Toolbar>
      <Badge tone="success">
        {t("cheers.live", { time: shortTime(new Date(until), Date.now(), zone, language) })}
      </Badge>
      {owner ? (
        <Button changes variant="danger" disabled={busy} onClick={stop}>
          {t("cheers.stop")}
        </Button>
      ) : null}
    </Toolbar>
  );
}

/** The cheers moment: the one that runs with its end, or the way to start one while that can work. */
function Moment({
  language,
  api,
  reading,
  owner,
  stopping,
}: Readonly<{
  language: Language;
  api: string;
  reading: CheersReading;
  owner: boolean;
  stopping: Stopping;
}>) {
  const t = useTranslator(language);
  const until = runsUntil(reading, useNow());
  const live = useStage().stage === "live";
  if (!reading.platformOn) {
    return <Notice>{t("cheers.platformOff")}</Notice>;
  }
  if (until !== null) {
    return <LiveMoment language={language} until={until} owner={owner} stopping={stopping} />;
  }
  return owner && live && cheersReady(reading) ? (
    <Changes>
      <StartMoment language={language} api={api} />
    </Changes>
  ) : null;
}

/**
 * The Cheers part of the Big screen page (T-509, FR-1841): the event's Cheers switch, and the owner's start and stop for a
 * cheers moment of 1 to 30 minutes. While a moment is live the app shows its cheer button and the big screen runs the
 * Cheers scene alone.
 */
export function CheersPanel({ owner, ...place }: Props) {
  const { language } = place;
  const t = useTranslator(language);
  const api = eventApi(place);
  const read = useEventRead(`${api}/cheers`, cheersReadingOf, api, EVERY_MS);
  const { ask, dialog } = useConfirmation(language);
  const stopping = useStopCheers(language, api);
  const reading = read.state.kind === "ready" ? read.state.value : null;
  const part = { language, api, owner };
  return (
    <Section
      title={t("events.cheers.title")}
      info={infoTip(t, "events.cheers.label")}
      actions={
        reading?.platformOn === true ? <CheersSwitch {...part} reading={reading} ask={ask} /> : null
      }
    >
      <Awaited language={language} read={read} shape="form">
        {reading === null ? null : <Moment {...part} reading={reading} stopping={stopping} />}
      </Awaited>
      {dialog}
      {stopping.dialog}
    </Section>
  );
}
