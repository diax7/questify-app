"use client";

import { eventPages } from "#src/components/organizer/EventScope.tsx";
import {
  EventHead,
  StepButton,
  useEventMenu,
  type Own,
} from "#src/components/overview/EventHead.tsx";
import { LaunchBoard, useLaunch } from "#src/components/overview/LaunchBoard.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { launchStep } from "#src/lib/overview.ts";
import { useReadOnly } from "#src/ui/ReadOnly.tsx";
import { Stack } from "#src/ui/Section.tsx";

/**
 * The event's page before it starts: what is still missing, line by line, with the first of it as the page's one main
 * button, and the code to try the event on a phone.
 */
export function BeforeLaunch({ info, facts }: Own) {
  const t = useTranslator(info.language);
  const readOnly = useReadOnly();
  const launch = useLaunch(info);
  const { items, dialog } = useEventMenu({ info, facts });
  const { checklist, here, standing } = launch;
  const step = checklist === null ? null : launchStep(checklist, facts.statusNow);
  return (
    <Stack as="section" aria-labelledby="event-title">
      <EventHead
        info={info}
        facts={facts}
        primary={
          step === null ? undefined : (
            <StepButton
              info={info}
              step={step}
              here={here}
              busy={standing.busy}
              variant="primary"
            />
          )
        }
        menu={
          readOnly
            ? items
            : [
                { label: t("setup.title"), icon: "list", href: `${eventPages(info)}/setup` },
                ...items,
              ]
        }
      />
      <LaunchBoard info={info} launch={launch} />
      {dialog}
    </Stack>
  );
}
