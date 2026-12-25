"use client";

import type { City, Interest, Language } from "@questify/shared";
import { DetailsGroups, type Catalog } from "#src/components/event/DetailsFields.tsx";
import { useDetails } from "#src/components/event/use-details.ts";
import { ConfirmDialog } from "#src/components/ConfirmDialog.tsx";
import { eventApi, useEventInfo, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readCities } from "#src/lib/cities.ts";
import type { SaveQuestion } from "#src/lib/event-form-rules.ts";
import { readEvent, type EventView } from "#src/lib/events.ts";
import { readInterests } from "#src/lib/interests.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Failed } from "#src/ui/Failed.tsx";
import { Form } from "#src/ui/Field.tsx";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { SaveBar } from "#src/ui/SaveBar.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";

/** The question before a save that changes who can join (FR-1820) or when the event runs (FR-1031). */
function Question({
  language,
  about,
  access,
  cancel,
  confirm,
}: Readonly<{
  language: Language;
  about: SaveQuestion;
  access: EventView["access"];
  cancel: () => void;
  confirm: () => void;
}>) {
  const t = useTranslator(language);
  const asked =
    about === "access"
      ? {
          title: t("events.accessTitle", { access: t(`events.access.${access}`) }),
          body: t(`events.accessEffect.${access}`),
          confirmLabel: t("events.accessConfirm"),
        }
      : {
          title: t("events.dates.title"),
          body: t("events.dates.body"),
          confirmLabel: t("events.dates.confirm"),
        };
  return (
    <ConfirmDialog
      language={language}
      {...asked}
      noteLabel={null}
      busy={false}
      cancel={cancel}
      confirm={confirm}
    >
      {about === "access" ? <p>{t("events.accessKeeps")}</p> : null}
    </ConfirmDialog>
  );
}

function Edit({
  info,
  read,
  again,
  ...catalogs
}: Readonly<{
  info: EventInfo;
  read: EventView;
  again: () => Promise<void>;
  cities: Catalog<City>;
  interests: Catalog<Interest>;
}>) {
  const { language } = info;
  const form = useDetails(info, read, again);
  const readOnly = useReadOnly();
  const { event, details, saving, asking } = form;
  return (
    <Form
      noValidate
      onSubmit={(submitted) => {
        submitted.preventDefault();
        form.submit(submitted.currentTarget);
      }}
    >
      <DetailsGroups
        {...catalogs}
        language={language}
        event={event}
        basics={details}
        problems={form.problems}
        disabled={saving || readOnly}
        change={form.change}
        left={form.left}
      />
      <SaveBar
        language={language}
        unsaved={form.unsaved}
        saving={saving}
        savedAt={form.savedAt}
        live={event.statusNow === "live"}
        discard={form.discard}
      />
      {asking === null ? null : (
        <Question
          key={asking}
          language={language}
          about={asking}
          access={details.access}
          cancel={form.cancel}
          confirm={form.confirm}
        />
      )}
    </Form>
  );
}

function Loaded({ info }: Readonly<{ info: EventInfo }>) {
  const { language } = info;
  const t = useTranslator(language);
  const event = useConsoleRead(eventApi(info), readEvent);
  const cities = useConsoleRead<readonly City[]>("/v1/cities", readCities);
  const interests = useConsoleRead<readonly Interest[]>("/v1/interests", readInterests);
  if ([event, cities, interests].some(({ state }) => state.kind === "loading")) {
    return <Skeleton label={t("common.loading")} shape="form" />;
  }
  return event.state.kind === "ready" ? (
    <Edit
      info={info}
      read={event.state.value}
      again={event.refresh}
      cities={cities}
      interests={interests}
    />
  ) : (
    <Failed language={language} retry={() => void event.reload()} />
  );
}

/**
 * The event itself: its name, times, place and who comes in (FR-1001 to FR-1003, FR-1820). On its own page, and as the
 * first step of the guided setup.
 */
export function DetailsForm() {
  const info = useEventInfo();
  return info === null ? null : <Loaded key={info.eventId} info={info} />;
}
