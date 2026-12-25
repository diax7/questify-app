"use client";

import {
  MAX_EVENT_INTERESTS,
  formatEventTime,
  formatNumber,
  type City,
  type Interest,
  type Language,
} from "@questify/shared";
import type { ComponentType } from "react";
import {
  KindField,
  NameFields,
  PlaceFields,
  TimeField,
  ZoneField,
} from "#src/components/event/BasicFields.tsx";
import { Chips, Segments } from "#src/components/event/Choices.tsx";
import { Fixed } from "#src/components/event/Fixed.tsx";
import { Halves } from "#src/components/event/Halves.tsx";
import styles from "#src/components/event/event.module.css";
import { VenuePin } from "#src/components/event/VenuePin.tsx";
import { NotLoaded } from "#src/components/overview/NotLoaded.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { cityChoices, cityName } from "#src/lib/cities.ts";
import {
  asksPlace,
  joinsWith,
  openedTo,
  type DetailField,
  type DetailProblems,
  type Details,
} from "#src/lib/event-details.ts";
import { eventTimeLocks } from "#src/lib/event-time-locks.ts";
import { ACCESS, JOIN_METHODS, type EventView } from "#src/lib/events.ts";
import { interestChoices, interestName, toggleInterest } from "#src/lib/interests.ts";
import type { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Field, FieldGroup, Select } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Section } from "#src/ui/Section.tsx";

/** One of Questify's own lists, as it was read. */
export type Catalog<Entry> = ReturnType<typeof useConsoleRead<readonly Entry[]>>;

/** What every group of the form is given. */
export type DetailsFieldsProps = Readonly<{
  language: Language;
  /** The event as it is saved: what it has, and what its state has fixed. */
  event: EventView;
  basics: Details;
  problems: DetailProblems;
  disabled: boolean;
  change: (patch: Partial<Details>) => void;
  left: (field: DetailField) => void;
  cities: Catalog<City>;
  interests: Catalog<Interest>;
}>;

const known = <Entry,>({ state }: Catalog<Entry>): readonly Entry[] =>
  state.kind === "ready" ? state.value : [];

/** What it is about, at most three things: who likes one of them sees the event among their own. */
function Interests({
  language,
  basics: { interests: chosen },
  problems,
  disabled,
  change,
  interests,
}: DetailsFieldsProps) {
  const t = useTranslator(language);
  const legend = t("events.field.interests");
  if (interests.state.kind === "failed") {
    return <NotLoaded language={language} what={legend} retry={() => void interests.reload()} />;
  }
  return (
    <Chips
      legend={
        <>
          {legend}{" "}
          <span className={styles.count}>
            {t("studio.countOf", {
              count: formatNumber(chosen.length, language),
              limit: formatNumber(MAX_EVENT_INTERESTS, language),
            })}
          </span>
        </>
      }
      info={infoTip(t, "events.interests.hint")}
      options={interestChoices(known(interests), chosen).map((one) => ({
        value: one.id,
        label: interestName(one, language),
      }))}
      chosen={chosen}
      most={MAX_EVENT_INTERESTS}
      error={problems.interests === undefined ? undefined : t(problems.interests)}
      disabled={disabled}
      change={(id) => change({ interests: toggleInterest(chosen, id) })}
    />
  );
}

/** What it is called, what kind of event it is and what it is about. */
function About(props: DetailsFieldsProps) {
  return (
    <>
      <NameFields {...props} both />
      <KindField {...props} />
      <Interests {...props} />
    </>
  );
}

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clockOf = (hour: number): string => `${String(hour).padStart(2, "0")}:00`;

/** The hour a day of the event starts at: a scan after midnight counts for the evening before. */
function DayStart({
  language,
  event,
  basics: { dayStartHour },
  disabled,
  change,
}: DetailsFieldsProps) {
  const t = useTranslator(language);
  const about = {
    label: t("events.field.dayStartHour"),
    info: infoTip(t, "events.field.dayStartHint"),
  };
  if (eventTimeLocks(event.statusNow).zoneLocked) {
    return <Fixed {...about}>{clockOf(event.dayStartHour)}</Fixed>;
  }
  return (
    <Field {...about}>
      <Select
        value={dayStartHour}
        disabled={disabled}
        onChange={(chosen) => change({ dayStartHour: Number(chosen.currentTarget.value) })}
      >
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {clockOf(hour)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** When it runs. What its state has fixed stands in words, with the zone's name in them. */
function When(props: DetailsFieldsProps) {
  const { language, event } = props;
  const t = useTranslator(language);
  const { zoneLocked, startsAtLocked, endsAtLocked } = eventTimeLocks(event.statusNow);
  const time = (at: "startsAt" | "endsAt", fixed: boolean) =>
    fixed ? (
      <Fixed label={t(`events.field.${at}`)}>
        {formatEventTime(new Date(event[at]), event.timezone, language)}
      </Fixed>
    ) : (
      <TimeField {...props} at={at} />
    );
  return (
    <>
      <FieldGroup layout="columns">
        {time("startsAt", startsAtLocked)}
        {time("endsAt", endsAtLocked)}
      </FieldGroup>
      {zoneLocked ? null : <ZoneField {...props} problem={props.problems.timezone} />}
      <FieldGroup layout="columns">
        <DayStart {...props} />
      </FieldGroup>
    </>
  );
}

/** The city, for the achievements a player collects in different ones. It stays as it is once the event has started. */
function CityField({
  language,
  event,
  basics: { cityId },
  problems,
  disabled,
  change,
  cities,
}: DetailsFieldsProps) {
  const t = useTranslator(language);
  const label = t("events.field.city");
  if (cities.state.kind === "failed") {
    return <NotLoaded language={language} what={label} retry={() => void cities.reload()} />;
  }
  const choices = cityChoices(known(cities), cityId);
  if (eventTimeLocks(event.statusNow).zoneLocked) {
    const city = choices.find(({ id }) => id === event.cityId);
    return (
      <Fixed label={label} info={infoTip(t, "events.city.locked")}>
        {city === undefined ? t("events.city.none") : cityName(city, language)}
      </Fixed>
    );
  }
  return (
    <Field
      label={label}
      info={infoTip(t, "events.city.hint")}
      error={problems.cityId === undefined ? undefined : t(problems.cityId)}
    >
      <Select
        value={cityId ?? ""}
        disabled={disabled}
        onChange={(chosen) => change({ cityId: chosen.currentTarget.value || null })}
      >
        <option value="">{t("events.city.none")}</option>
        {choices.map((city) => (
          <option key={city.id} value={city.id}>
            {cityName(city, language)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Where it is: its place in words, and its city. */
function Where(props: DetailsFieldsProps) {
  return (
    <>
      <PlaceFields {...props} both />
      {props.basics.kind === "virtual" ? null : (
        <FieldGroup layout="columns">
          <CityField {...props} />
        </FieldGroup>
      )}
    </>
  );
}

export const JOIN_WORDS = {
  code: "events.join.code",
  qr: "events.join.qr",
  link: "events.join.link",
  public_list: "events.join.publicList",
} as const;

/** Who finds it and how they come in. The public list is offered for an event that everyone can find. */
function Who({
  language,
  basics: { access, joinMethods },
  problems,
  disabled,
  change,
}: DetailsFieldsProps) {
  const t = useTranslator(language);
  const methods = JOIN_METHODS.filter((one) => one !== "public_list" || access === "public");
  return (
    <>
      <Segments
        legend={t("events.field.access")}
        options={ACCESS.map((value) => ({ value, label: t(`events.access.${value}`) }))}
        value={access}
        disabled={disabled}
        change={(chosen) => change(openedTo(chosen, joinMethods))}
      />
      <Chips
        legend={t("events.field.joinMethods")}
        options={methods.map((value) => ({ value, label: t(JOIN_WORDS[value]) }))}
        chosen={joinMethods}
        error={problems.joinMethods === undefined ? undefined : t(problems.joinMethods)}
        disabled={disabled}
        change={(method, on) => change({ joinMethods: joinsWith(joinMethods, method, on) })}
      />
    </>
  );
}

const GROUPS = {
  identity: About,
  time: When,
  place: Where,
  access: Who,
} as const satisfies Readonly<Record<string, ComponentType<DetailsFieldsProps>>>;

/** One group of the form, as a card under its name. Why its times are fixed is behind the name of theirs. */
function Group({ name, ...fields }: DetailsFieldsProps & Readonly<{ name: keyof typeof GROUPS }>) {
  const t = useTranslator(fields.language);
  const Fields = GROUPS[name];
  const { hintKey } = eventTimeLocks(fields.event.statusNow);
  return (
    <Section
      title={t(`events.section.${name}`)}
      look="sub"
      info={name === "time" && hintKey !== null ? infoTip(t, hintKey) : undefined}
    >
      <Fields {...fields} />
    </Section>
  );
}

/** Everything about the event itself: what it is, when, where, who comes in, and last what few need, its pin on the map. */
export function DetailsGroups(fields: DetailsFieldsProps) {
  const place = asksPlace(fields.basics, fields.event);
  return (
    <Halves
      first={
        <>
          <Group {...fields} name="identity" />
          <Group {...fields} name="time" />
        </>
      }
      second={
        <>
          {place ? <Group {...fields} name="place" /> : null}
          <Group {...fields} name="access" />
          {place ? <VenuePin {...fields} /> : null}
        </>
      }
    />
  );
}
