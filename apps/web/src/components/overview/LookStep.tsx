"use client";

import { BesideThePhone, FirstLook, WayOn } from "#src/components/design/FirstLook.tsx";
import { Steps } from "#src/components/new-event/Steps.tsx";
import { eventPages } from "#src/components/organizer/EventScope.tsx";
import type { Own } from "#src/components/overview/EventHead.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { nameFor } from "#src/lib/events.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";

/**
 * The last step of a new event: its look beside the app that wears it, on the event's own address, because the event is
 * there already. Everything here is saved as it is chosen, and leaving is not a loss: "Open the event" only closes the step.
 */
export function LookStep({ info, facts }: Own) {
  const { language } = info;
  const t = useTranslator(language);
  return (
    <BesideThePhone info={info}>
      <Stack as="section" aria-labelledby="event-title">
        <PageHeader
          titleId="event-title"
          title={<bdi>{nameFor(facts, language)}</bdi>}
          primaryReads
          primary={
            <WayOn>
              <ButtonLink variant="primary" href={eventPages(info)}>
                {t("studio.new.open")}
              </ButtonLink>
            </WayOn>
          }
        />
        <Steps language={language} step="look" />
        <FirstLook />
        <p>
          <ButtonLink href={`${eventPages(info)}/setup`}>{t("setup.title")}</ButtonLink>
        </p>
      </Stack>
    </BesideThePhone>
  );
}
