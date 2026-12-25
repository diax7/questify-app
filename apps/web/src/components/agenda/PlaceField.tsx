"use client";

import { SESSION_LIMITS, type Language } from "@questify/shared";
import { useState } from "react";
import { nameIn } from "#src/components/agenda/SessionMark.tsx";
import type { SessionForm } from "#src/components/agenda/use-session-form.ts";
import { TwoLanguages } from "#src/components/organizer/TwoLanguages.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { placeKey, samePlace, type PlaceNames } from "#src/lib/agenda-lanes.ts";
import { Field, Select } from "#src/ui/Field.tsx";

/** What stands for a place nobody has named yet, beside the keys of the known ones; `""` is no place. */
const ANOTHER = "+";

/** Which of the choices a session's place is. */
const choiceOf = (own: PlaceNames, known: PlaceNames | undefined): string =>
  known === undefined ? (placeKey(own) === "" ? "" : ANOTHER) : placeKey(known);

/** The places the event knows already, no place at all, and another one that is typed. */
function KnownPlaces({
  language,
  places,
  value,
  error,
  busy,
  choose,
}: Readonly<{
  language: Language;
  places: readonly PlaceNames[];
  value: string;
  error: string | undefined;
  busy: boolean;
  choose: (key: string) => void;
}>) {
  const t = useTranslator(language);
  return (
    <Field label={t("events.section.place")} error={error}>
      <Select value={value} disabled={busy} onChange={({ target }) => choose(target.value)}>
        <option value="">{t("program.agenda.noPlace")}</option>
        {places.map((place) => (
          <option key={placeKey(place)} value={placeKey(place)}>
            {nameIn(place, language)}
          </option>
        ))}
        <option value={ANOTHER}>{t("program.agenda.otherPlace")}</option>
      </Select>
    </Field>
  );
}

/**
 * Where a session is: one of the places the event knows already, by both its names, so that the app finds its pin on the
 * map; or another one, typed.
 */
export function PlaceField({
  language,
  form: { typed, set, problem },
  places,
  busy,
}: Readonly<{
  language: Language;
  form: SessionForm;
  places: readonly PlaceNames[];
  busy: boolean;
}>) {
  const t = useTranslator(language);
  const own: PlaceNames = { ar: typed.placeAr, en: typed.placeEn };
  // The places come a moment later. Once somebody types one, the fields stay, whatever it is called.
  const [chosen, setChosen] = useState<string | null>(null);
  const value =
    chosen ??
    choiceOf(
      own,
      places.find((place) => samePlace(place, own)),
    );
  const typing = places.length === 0 || value === ANOTHER;
  const choose = (key: string) => {
    const place = places.find((one) => placeKey(one) === key) ?? { ar: null, en: null };
    setChosen(key);
    set({ placeAr: place.ar ?? "", placeEn: place.en ?? "" });
  };
  const error = problem("place");
  return (
    <>
      {places.length === 0 ? null : (
        <KnownPlaces
          language={language}
          places={places}
          value={value}
          error={typing ? undefined : error}
          busy={busy}
          choose={choose}
        />
      )}
      {typing ? (
        <TwoLanguages
          language={language}
          labels={{ ar: t("sessions.page.placeAr"), en: t("sessions.page.placeEn") }}
          texts={{ ar: typed.placeAr, en: typed.placeEn }}
          error={error}
          limit={SESSION_LIMITS.place}
          disabled={busy}
          change={(lang, text) => {
            setChosen(ANOTHER);
            set(lang === "ar" ? { placeAr: text } : { placeEn: text });
          }}
        />
      ) : null}
    </>
  );
}
