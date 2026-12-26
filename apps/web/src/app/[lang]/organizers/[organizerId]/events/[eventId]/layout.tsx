import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { EventScope, type EventInfo } from "#src/components/organizer/EventScope.tsx";
import { TitleState } from "#src/components/organizer/EventState.tsx";
import { OrganizerShell } from "#src/components/OrganizerShell.tsx";
import { webConfig } from "#src/lib/config.ts";
import { visitGates } from "#src/lib/dashboard-nav.ts";
import { fetchEventFrame, type EventFrame } from "#src/lib/event-frame.ts";
import { organizerPage, type OrganizerPage } from "#src/lib/organizer-page.ts";
import { SESSION_COOKIE } from "#src/lib/staff-api.ts";
import { PageStateScope } from "#src/ui/PageState.tsx";

type Props = Readonly<{
  children: ReactNode;
  params: Promise<{ lang: string; organizerId: string; eventId: string }>;
}>;

/**
 * The frame of every page of one event: the top bar, the event's menu and the tabs stay on screen while the page beside
 * them changes, and all of them show the event's own words (FR-942), its state and what waits in it. The event is read
 * once here, with the organizer's session; `EventScope` asks for it again when a page has changed it. Each page still
 * checks the session and the membership itself, since a layout does not run again when a page changes.
 */
export default async function EventLayout({ children, params }: Props) {
  const { lang, organizerId, eventId } = await params;
  const [jar, incoming] = await Promise.all([cookies(), headers()]);
  const [page, frame] = await Promise.all([
    organizerPage(lang, organizerId),
    fetchEventFrame({
      apiOrigin: webConfig().apiOrigin,
      organizerId,
      eventId,
      sessionToken: jar.get(SESSION_COOKIE)?.value,
      forwardedFor: incoming.get("x-forwarded-for"),
    }),
  ]);
  const shell = (
    <OrganizerShell page={page} event={{ id: eventId, suspension: frame.suspension }}>
      <PageStateScope state={<TitleState language={page.language} />}>{children}</PageStateScope>
    </OrganizerShell>
  );
  return page.kind === "member" ? (
    <EventScope info={infoOf(page, eventId, frame)}>{shell}</EventScope>
  ) : (
    shell
  );
}

function infoOf(
  { language, membership }: Extract<OrganizerPage, { kind: "member" }>,
  eventId: string,
  { facts, activation, bigScreen, invitations, suspension, terms, photos }: EventFrame,
): EventInfo {
  const owner = membership.role === "owner";
  const visit = visitGates(membership, eventId);
  return {
    language,
    organizerId: membership.organizerId,
    eventId,
    owner,
    canCreate: membership.eventScope === null,
    suspended: (suspension ?? membership.suspension) !== null,
    facts,
    activation,
    gates: { ...visit, owner, bigScreen, invitations: visit.invitations && invitations },
    terms,
    photos,
  };
}
