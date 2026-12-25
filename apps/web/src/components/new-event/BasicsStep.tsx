"use client";

import type { Language } from "@questify/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  KindField,
  NAME_ID,
  NameFields,
  OTHER_NAME_ID,
  PlaceFields,
  TimeField,
  ZoneField,
} from "#src/components/event/BasicFields.tsx";
import styles from "#src/components/new-event/new-event.module.css";
import type { Typed } from "#src/components/new-event/use-typed.ts";
import { refusedField } from "#src/lib/event-form-rules.ts";
import type { EventView } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import {
  CHECKED,
  createCallOf,
  freshBasics,
  isTyped,
  problemsOf,
  writtenIn,
  type Basics,
  type Checked,
  type Problems,
  type Source,
} from "#src/lib/new-event.ts";
import { isTransientFailure, type PostResult } from "#src/lib/post-json.ts";
import { saysEnded } from "#src/lib/session-ended.ts";
import { shownProblems } from "#src/lib/shown-problems.ts";
import { describeProblem } from "#src/lib/sign-in-errors.ts";
import { keyedRequest, lastingKey } from "#src/lib/use-request-key.ts";
import { Button } from "#src/ui/Button.tsx";
import { FieldGroup, Form } from "#src/ui/Field.tsx";
import { focusFirst } from "#src/ui/focus-first.ts";
import { Icon } from "#src/ui/Icon.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { useToast } from "#src/ui/Toast.tsx";

/** The new event's id, once there is one. */
const madeIn = ({ ok, body }: PostResult): string | undefined =>
  ok ? (body as { event?: Pick<EventView, "id"> } | undefined)?.event?.id : undefined;

/** Makes the event and opens it in place of this form, so Back leads to the event's list and never to a second one. */
function useCreate(language: Language, organizerId: string, source: Source) {
  const t = translatorFor(language);
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const create = async (basics: Basics): Promise<Problems> => {
    const { path, body } = createCallOf(`/v1/organizers/${organizerId}/events`, source, basics);
    setBusy(true);
    // A try after a lost answer makes the same event and not another, also from a form that was opened again.
    const call = { method: "POST", path, payload: body } as const;
    const result = await keyedRequest(lastingKey(path), JSON.stringify(body), call);
    const id = madeIn(result);
    if (id !== undefined) {
      // A copy has the look of its source; a new event is asked for its look next.
      const then = source.kind === "copy" ? "" : "?made=1";
      router.replace(`/${language}/organizers/${organizerId}/events/${id}${then}`);
      return {};
    }
    setBusy(false);
    const refused = refusedField(result.body, CHECKED);
    if (refused === undefined && !saysEnded(result.status ?? 0, result.body)) {
      toast.failed(
        isTransientFailure(result)
          ? t("studio.new.failed")
          : describeProblem(result.body, language, t).text,
      );
    }
    return refused ?? {};
  };
  return { busy, create };
}

const OTHER = { ar: "en", en: "ar" } as const;

/**
 * The fields of the other language: there from the start when something is written in it, or once they are asked for. The
 * focus goes to where the person types first: this step takes the place of the card that was pressed, and those fields
 * the place of their button.
 */
function useBoth(written: boolean) {
  const [there] = useState(written);
  const [added, setAdded] = useState(false);
  useEffect(() => {
    const field = document.getElementById(added ? OTHER_NAME_ID : NAME_ID);
    field?.focus({ preventScroll: !added });
  }, [added]);
  return { both: there || added, add: () => setAdded(true) };
}

const ALL: ReadonlySet<Checked> = new Set(CHECKED);
const NONE: ReadonlySet<Checked> = new Set();

/** Adds the fields of the other language. */
function OtherLanguage({ language, add }: Readonly<{ language: Language; add: () => void }>) {
  return (
    <div className={styles.languages}>
      <Button size="sm" onClick={add}>
        <Icon name="plus" />
        {translatorFor(language)(
          language === "ar" ? "studio.new.addEnglish" : "studio.new.addArabic",
        )}
      </Button>
    </div>
  );
}

/**
 * Step 2 of a new event (OD-22, OD-23): its name, its times, its kind and its place. A field is checked when it is left
 * and when Create is pressed; then the first one that is wrong gets the focus, the name before all others. What was typed
 * is asked about before the page is left, and is still there after a look at the other starts.
 */
export function BasicsStep({
  language,
  organizerId,
  source,
  now,
  typed,
  type,
}: Typed & Readonly<{ language: Language; organizerId: string; source: Source; now: number }>) {
  const [first] = useState(() => freshBasics(source, now));
  const basics = typed ?? first;
  const [seen, setSeen] = useState(NONE);
  const [refused, setRefused] = useState<Problems>({});
  const { both, add } = useBoth(writtenIn(basics, OTHER[language], source));
  const { busy, create } = useCreate(language, organizerId, source);
  const copy = source.kind === "copy";

  const submit = async (submitted: FormEvent<HTMLFormElement>) => {
    submitted.preventDefault();
    const form = submitted.currentTarget;
    setSeen(ALL);
    const found = problemsOf(basics);
    const problems = Object.keys(found).length > 0 ? found : await create(basics);
    setRefused(problems);
    if (Object.keys(problems).length > 0) {
      focusFirst(form);
    }
  };
  const fields = {
    language,
    basics,
    problems: { ...refused, ...shownProblems(problemsOf(basics), seen) },
    disabled: busy,
    change: (patch: Partial<Basics>) => {
      type((before = first) => ({ ...before, ...patch }));
      setRefused({});
    },
    left: (field: Checked) => setSeen((before) => new Set([...before, field])),
  };
  return (
    <Form noValidate className={styles.form} onSubmit={(submitted) => void submit(submitted)}>
      <NameFields {...fields} both={both} />
      <FieldGroup layout="columns">
        <TimeField {...fields} at="startsAt" />
        <TimeField {...fields} at="endsAt" />
      </FieldGroup>
      {copy ? null : <ZoneField {...fields} />}
      {copy ? null : (
        <FieldGroup>
          <KindField {...fields} />
        </FieldGroup>
      )}
      {copy || basics.kind === "virtual" ? null : <PlaceFields {...fields} both={both} />}
      {both ? null : <OtherLanguage language={language} add={add} />}
      <SaveBar
        always
        language={language}
        unsaved={isTyped(basics, first)}
        saving={busy}
        label={translatorFor(language)("events.create")}
      />
    </Form>
  );
}
