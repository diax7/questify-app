"use client";

import type { Language } from "@questify/shared";
import { useSearchParams } from "next/navigation";
import { DraftGuard } from "#src/components/DraftGuard.tsx";
import { BasicsStep } from "#src/components/new-event/BasicsStep.tsx";
import { CopyStep } from "#src/components/new-event/CopyStep.tsx";
import { StartStep } from "#src/components/new-event/StartStep.tsx";
import { Steps } from "#src/components/new-event/Steps.tsx";
import { useTyped, type Typed } from "#src/components/new-event/use-typed.ts";
import { readEvents, type EventView } from "#src/lib/events.ts";
import { translatorFor } from "#src/lib/language.ts";
import { copyOf, startOf, type Source } from "#src/lib/new-event.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useNow } from "#src/lib/use-now.ts";
import { useStepFocus } from "#src/lib/use-step-focus.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Failed } from "#src/ui/Failed.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { Skeleton } from "#src/ui/Skeleton.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type FlowProps = Readonly<{ language: Language; organizerId: string }>;

/** What was typed for each start so far. */
type Asks = Readonly<{ typedFor: (source: Source) => Typed }>;

/** The five fields, once the page knows the time: the event is proposed for tomorrow. */
function Basics({ source, typedFor, ...flow }: FlowProps & Asks & Readonly<{ source: Source }>) {
  const now = useNow();
  return now === null ? (
    <Skeleton label={translatorFor(flow.language)("common.loading")} shape="form" />
  ) : (
    <BasicsStep {...flow} {...typedFor(source)} source={source} now={now} />
  );
}

type Events = ReturnType<typeof useConsoleRead<readonly EventView[]>>;

/** A copy waits for the organizer's events: to choose one, or for the name and the hours of the one that was chosen. */
function Copying({ events, typedFor, ...flow }: FlowProps & Asks & Readonly<{ events: Events }>) {
  const { language } = flow;
  const asked = useSearchParams();
  const { state, reload } = events;
  if (state.kind === "failed") {
    return <Failed language={language} retry={() => void reload()} />;
  }
  if (state.kind === "loading") {
    return <Skeleton label={translatorFor(language)("common.loading")} />;
  }
  const source = copyOf(asked.get("copy"), state.value);
  return source === undefined ? (
    <CopyStep {...flow} events={state.value} />
  ) : (
    <Basics {...flow} typedFor={typedFor} source={source} />
  );
}

/** Whether there is an event to copy; null until that is known. */
const canCopy = ({ state }: Events): boolean | null =>
  state.kind === "loading" ? null : state.kind === "ready" && state.value.length > 0;

/** The step the address asks for: `?step=basics` with `template=` or `copy=`, `?step=copy` to choose which, or the start. */
function Step({ step, typedFor, ...flow }: FlowProps & Asks & Readonly<{ step: string }>) {
  const asked = useSearchParams();
  const events = useConsoleRead(`/v1/organizers/${flow.organizerId}/events`, readEvents);
  if (step === "copy" || asked.has("copy")) {
    return <Copying {...flow} typedFor={typedFor} events={events} />;
  }
  return step === "basics" ? (
    <Basics {...flow} typedFor={typedFor} source={startOf(asked.get("template"))} />
  ) : (
    <StartStep {...flow} copies={canCopy(events)} />
  );
}

/** The steps, and what was typed in them: step 2 asks before it is left, and the others on its behalf. */
function Making(flow: FlowProps) {
  const step = useSearchParams().get("step") ?? "start";
  const { typedFor, unsaved } = useTyped();
  useStepFocus(step);
  return (
    <>
      <Steps language={flow.language} step={step === "basics" ? "basics" : "start"} />
      <Step {...flow} step={step} typedFor={typedFor} />
      <DraftGuard language={flow.language} dirty={unsaved && step !== "basics"} />
    </>
  );
}

/** For someone who works at chosen events only: the API refuses them a new one, so the page says who can make it. */
function NotYours({ language, all }: Readonly<{ language: Language; all: string }>) {
  const t = translatorFor(language);
  return (
    <StateView
      art="guide-guard"
      title={t("studio.new.askOwner")}
      action={
        <ButtonLink variant="primary" href={all}>
          {t("events.all")}
        </ButtonLink>
      }
    />
  );
}

/**
 * A new event in one press and five fields (OD-22, FR-1001, FR-1015, FR-1016): what it starts from, its basics, then its
 * look, which is on the new event's own address. The step is in this page's address, so Back goes one step back.
 */
export function NewEventFlow({
  language,
  organizerId,
  canCreate,
}: FlowProps & Readonly<{ canCreate: boolean }>) {
  const t = translatorFor(language);
  const asked = useSearchParams();
  const all = `/${language}/organizers/${organizerId}/events`;
  const first = !asked.has("step");
  return (
    <Stack>
      <PageHeader
        title={t("events.new")}
        back={
          first || !canCreate
            ? { href: all, label: t("events.all") }
            : { href: `${all}/new`, label: t("studio.new.start") }
        }
      />
      {canCreate ? (
        <Making language={language} organizerId={organizerId} />
      ) : (
        <NotYours language={language} all={all} />
      )}
    </Stack>
  );
}
