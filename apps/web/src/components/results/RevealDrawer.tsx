"use client";

import { formatNumber, toLocalInput, zoneLabel, type Language } from "@questify/shared";
import { useState } from "react";
import { useDecision } from "#src/components/inbox/use-decision.ts";
import { allOf } from "#src/components/organizer/Awaited.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { FormDrawer } from "#src/components/organizer/FormDrawer.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useEventZone } from "#src/components/organizer/use-event-zone.ts";
import { useTyped } from "#src/components/organizer/use-typed.ts";
import { Podium } from "#src/components/overview/Podium.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { dayTime } from "#src/lib/clock.ts";
import { finaleInTime, finaleReadingOf, type FinaleReading } from "#src/lib/finale.ts";
import type { Results } from "#src/lib/prizes.ts";
import { deadlineFits, momentTyped, offeredDeadline, prizesOut } from "#src/lib/result-steps.ts";
import { readShelf } from "#src/lib/reward-shelf.ts";
import { describeProblem, errorCodeOf } from "#src/lib/sign-in-errors.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { DateTimeInput } from "#src/ui/DateTimeInput.tsx";
import { Field } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { TextLink } from "#src/ui/Text.tsx";

/** The refusals that are about the day the prizes are collected by; the second one is about the desk's hours too. */
const DESK_SHUT = "desk_closed_until_deadline";
const ABOUT_THE_DAY: readonly unknown[] = ["bad_deadline", DESK_SHUT];

/** On the big screen the winners come one after another, once the finale has begun; without a finale nothing happens there. */
function OnScreen({
  language,
  reading,
  pages,
}: Readonly<{ language: Language; reading: FinaleReading; pages: string }>) {
  const t = useTranslator(language);
  const zone = useEventZone();
  const { finale } = reading;
  const now = Date.now();
  const starts = finale === null ? null : new Date(finale.startsAt);
  return (
    <ListRow
      language={language}
      art="kiosk-show"
      title={t("bigScreen.title")}
      facts={
        starts === null
          ? [t("liveOps.noFinale")]
          : [
              starts.getTime() <= now
                ? t("office.rightAway")
                : dayTime(starts, now, zone, language),
              t("office.lastToFirst"),
            ]
      }
      action={
        starts === null && finaleInTime(reading, now) ? (
          <ButtonLink size="sm" href={`${pages}/big-screen?edit=finale`}>
            {t("liveOps.setFinale")}
          </ButtonLink>
        ) : undefined
      }
    />
  );
}

/** What everybody sees the moment the winners are revealed: the players, the winners, the room. */
function WhatHappens({
  language,
  prizes,
  reading,
  pages,
}: Readonly<{ language: Language; prizes: number; reading: FinaleReading; pages: string }>) {
  const t = useTranslator(language);
  return (
    <DrawerPart title={t("office.whatHappens")}>
      <List>
        <ListRow
          language={language}
          art="phone"
          title={t("finale.celebrate.title")}
          facts={[t("office.everyPlace")]}
        />
        {prizes === 0 ? null : (
          <ListRow
            language={language}
            art="guide-gift"
            title={t("office.toWinners", { count: formatNumber(prizes, language) })}
            facts={[t("office.prizeAndDate")]}
          />
        )}
        {reading.enabled ? <OnScreen language={language} reading={reading} pages={pages} /> : null}
      </List>
    </DrawerPart>
  );
}

/** The day the prizes are collected by, before anything is typed: it needs the desk's own hours. */
function useOffered(api: string, { defaultClaimUntil: offered }: Results) {
  const shelf = useEventRead(`${api}/rewards`, readShelf, api);
  const hours = shelf.state.kind === "ready" ? shelf.state.value.shop.desk.hours : null;
  return { shelf, offered: offeredDeadline({ offered, hours }, Date.now()) };
}

/** The last moment to collect a prize, on the event's clock: the one offered until another is typed. */
function useDeadline(offered: Date | null, asked: boolean) {
  const zone = useEventZone();
  const first = offered === null ? "" : toLocalInput(offered, zone);
  const form = useTyped<{ until: string | null }, "until">(
    () => ({ until: null }),
    ({ until }) => {
      const at = momentTyped(until ?? first, zone);
      return !asked || (at !== null && deadlineFits(at, Date.now())) ? [] : ["until"];
    },
  );
  const until = form.typed.until ?? first;
  return { ...form, zone, until, at: momentTyped(until, zone) };
}

/** Until when the prizes wait, and what is wrong with that day; `hours` is the way to the desk's hours when it is those. */
function Deadline({
  language,
  form: { until, zone, set, shows, refusal, leave },
  hours,
  busy,
}: Readonly<{
  language: Language;
  form: ReturnType<typeof useDeadline>;
  hours: string | null;
  busy: boolean;
}>) {
  const t = useTranslator(language);
  const refused = refusal("until");
  const missing = shows("until", until === "") ? t("results.deadlineHint") : undefined;
  return (
    <Field
      label={t("results.deadline")}
      help={zoneLabel(zone, language)}
      error={
        refused === undefined || hours === null ? (
          (refused ?? missing)
        ) : (
          <>
            {refused} <TextLink href={hours}>{t("rewards.desk.title")}</TextLink>
          </>
        )
      }
    >
      <DateTimeInput
        language={language}
        value={until}
        disabled={busy}
        onBlur={leave("until")}
        onChange={({ target }) => set({ until: target.value })}
      />
    </Field>
  );
}

/**
 * The owner reveals the winners (FR-520): the first three once more, what everybody will see at that moment, and until when
 * the prizes wait at the desk. `done` hears when it has happened.
 */
export function RevealDrawer({
  language,
  api,
  pages,
  results,
  close,
  done,
}: Readonly<{
  language: Language;
  api: string;
  /** The address of the event's pages. */
  pages: string;
  results: Results;
  close: () => void;
  done: () => void;
}>) {
  const t = useTranslator(language);
  const finale = useEventRead(`${api}/finale`, finaleReadingOf, api);
  const prizes = prizesOut(results.places).all;
  const { shelf, offered } = useOffered(api, results);
  const form = useDeadline(offered, prizes > 0);
  const { at, right, dirty, refuse, send } = form;
  const [shut, setShut] = useState(false);
  const { busy, taken, decide } = useDecision(language, api, done, "", (body) => {
    if (prizes === 0 || !ABOUT_THE_DAY.includes(errorCodeOf(body))) {
      return undefined;
    }
    setShut(errorCodeOf(body) === DESK_SHUT);
    refuse("until", describeProblem(body, language, t).text);
    return null;
  });
  const reveal = async (sheet: HTMLFormElement) => {
    send();
    const payload = { claimUntil: at?.toISOString() };
    const told = right && (await decide({ method: "POST", path: "/results/reveal", payload }, ""));
    if (!told) {
      focusFirst(sheet);
    }
  };
  return (
    <FormDrawer
      language={language}
      title={t("results.reveal")}
      needs={prizes === 0 ? finale : allOf(finale, shelf)}
      action={t("results.reveal")}
      busy={busy}
      unsaved={dirty && !taken}
      close={close}
      send={(sheet) => void reveal(sheet)}
    >
      {results.places.length === 0 ? null : (
        <Podium language={language} places={results.places.slice(0, 3)} />
      )}
      {finale.state.kind === "ready" ? (
        <WhatHappens
          language={language}
          prizes={prizes}
          reading={finale.state.value}
          pages={pages}
        />
      ) : null}
      {prizes === 0 ? null : (
        <Deadline
          language={language}
          form={form}
          hours={shut ? `${pages}/rewards?edit=desk` : null}
          busy={busy}
        />
      )}
    </FormDrawer>
  );
}
