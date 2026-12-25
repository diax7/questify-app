"use client";

import { formatNumber, type Language } from "@questify/shared";
import { useEffect, useRef, useState, type ChangeEvent, type FocusEvent } from "react";
import type { DetailsFieldsProps } from "#src/components/event/DetailsFields.tsx";
import styles from "#src/components/event/event.module.css";
import { movedOn } from "#src/components/organizer/use-checked.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { pinInWork, pinTypedAt, type PinField } from "#src/lib/event-details.ts";
import type { EventView } from "#src/lib/events.ts";
import { Button } from "#src/ui/Button.tsx";
import { Field, Input } from "#src/ui/Field.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { Section } from "#src/ui/Section.tsx";

/** What each field of the pin is given: its text, and what is wrong with it once it is left. */
const typing = ({ basics, disabled, change, left }: DetailsFieldsProps, at: PinField) => ({
  autoComplete: "off",
  value: basics[at],
  disabled,
  onChange: (typed: ChangeEvent<HTMLInputElement>) =>
    change(pinTypedAt(at, typed.currentTarget.value, basics)),
  onBlur: (blur: FocusEvent<HTMLInputElement>) => {
    if (movedOn(blur)) {
      left(at);
    }
  },
});

/** The pin as people have it, a map link, and the numbers it fills. The press that opened them leads into the first. */
function PinFields(props: DetailsFieldsProps) {
  const { language, problems } = props;
  const t = useTranslator(language);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const wrong = (at: PinField) => {
    const problem = problems[at];
    return problem === undefined ? undefined : t(problem);
  };
  const radius = t("studio.pin.radius");
  const unit = t("studio.pin.unit");
  return (
    <>
      <Field label={t("studio.details.mapLink")} error={wrong("venueLink")}>
        <Input
          {...typing(props, "venueLink")}
          ref={first}
          inputMode="url"
          spellCheck={false}
          dir="ltr"
        />
      </Field>
      <div className={styles.pinNumbers}>
        <Field label={t("events.venuePin.lat")} error={wrong("venueLat")}>
          <Input {...typing(props, "venueLat")} inputMode="decimal" dir="ltr" />
        </Field>
        <Field label={t("events.venuePin.lng")} error={wrong("venueLng")}>
          <Input {...typing(props, "venueLng")} inputMode="decimal" dir="ltr" />
        </Field>
        <Field label={radius} error={wrong("venueRadius")}>
          <span className={styles.withUnit}>
            <Input
              {...typing(props, "venueRadius")}
              inputMode="numeric"
              aria-label={`${radius} (${unit})`}
            />
            <span aria-hidden="true">{unit}</span>
          </span>
        </Field>
      </div>
    </>
  );
}

/** The pin that is saved, in one line; nothing while there is none. */
function SavedPin({
  language,
  event: { venuePin, venueRadiusM },
}: Readonly<{ language: Language; event: EventView }>) {
  const t = useTranslator(language);
  return venuePin === null ? null : (
    <Facts
      facts={[
        <span key="at" dir="ltr">{`${venuePin.lat}, ${venuePin.lng}`}</span>,
        `${formatNumber(venueRadiusM, language)} ${t("studio.pin.unit")}`,
      ]}
    />
  );
}

/**
 * The exact spot on the map, for the few events that need it: one line with the pin that is saved and how far around it
 * is still the venue. A press opens its fields, and once they are saved it is one line again.
 */
export function VenuePin(props: DetailsFieldsProps) {
  const { language, event, basics, problems, disabled } = props;
  const t = useTranslator(language);
  /** The event the fields were opened for. A save brings another one, and they close. */
  const [openedFor, setOpenedFor] = useState<EventView | null>(null);
  const open = openedFor === event || pinInWork(basics, event, problems);
  const title = t("studio.pin.title");
  const action = t(event.venuePin === null ? "studio.row.add" : "studio.row.edit");
  return (
    <Section title={title} look="sub" info={infoTip(t, "events.venuePin.help")}>
      {open ? (
        <PinFields {...props} />
      ) : (
        <div className={styles.pinLine}>
          <SavedPin language={language} event={event} />
          <Button
            size="sm"
            disabled={disabled}
            aria-label={t("liveOps.rowAction", { action, name: title })}
            onClick={() => setOpenedFor(event)}
          >
            {action}
          </Button>
        </div>
      )}
    </Section>
  );
}
