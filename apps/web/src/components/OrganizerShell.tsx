import type { Language } from "@questify/shared";
import type { ReactNode } from "react";
import { LegalPendingBanner } from "#src/components/LegalPendingBanner.tsx";
import { EventMenu } from "#src/components/organizer/EventMenu.tsx";
import { EventInBar } from "#src/components/organizer/EventSwitcher.tsx";
import { EventTabs } from "#src/components/organizer/EventTabs.tsx";
import { EventMenuCount, LiveBar } from "#src/components/organizer/LiveBar.tsx";
import { OrganizerMenu } from "#src/components/organizer/OrganizerMenu.tsx";
import { UNKNOWN_ACCOUNT, accountOf } from "#src/lib/account.ts";
import { clockOf } from "#src/lib/console-organizers.ts";
import { webConfig } from "#src/lib/config.ts";
import { consoleHref } from "#src/lib/console-host.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { OrganizerPage } from "#src/lib/organizer-page.ts";
import type { Membership, Suspension } from "#src/lib/staff-api.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { FailedPage } from "#src/ui/FailedPage.tsx";
import { Notice } from "#src/ui/Feedback.tsx";
import { PageTabsScope } from "#src/ui/PageState.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type EventBanner = Readonly<{ id: string; suspension: Suspension | null }>;

/**
 * The frame of the organizer pages: the dashboard shell with the organizer's menu, or inside an event (`EventScope`)
 * that event's menu, the tabs of its pages, and on a phone the event's name in the top bar and the live bar; or the
 * error state when the API is down. It sits in a layout, so it stays while the pages beside it change.
 */
export function OrganizerShell({
  page,
  event,
  children,
}: Readonly<{
  page: OrganizerPage;
  /** Inside an event: its id and Questify's suspension of it, for the banners (T-701). */
  event?: EventBanner;
  children: ReactNode;
}>) {
  const { language } = page;
  if (page.kind === "support_ended") {
    const t = translatorFor(language);
    return (
      <AppShell language={language} account={accountOf(page.me)}>
        <StateView
          size="page"
          art="guide-guard"
          title={t("support.viewEnded")}
          action={
            <ButtonLink variant="primary" href={consoleHref(webConfig(), `/${language}/console`)}>
              {t("support.backToConsole")}
            </ButtonLink>
          }
        />
      </AppShell>
    );
  }
  if (page.kind === "unavailable") {
    return (
      <AppShell language={language} account={UNKNOWN_ACCOUNT}>
        <FailedPage language={language} />
      </AppShell>
    );
  }
  const { organizerId, organizerName } = page.membership;
  const banners = (
    <OrganizerBanners language={language} membership={page.membership} event={event} />
  );
  const account = accountOf(page.me, { organizerId });
  return event === undefined ? (
    <AppShell
      language={language}
      account={account}
      nav={
        <OrganizerMenu
          language={language}
          organizerId={organizerId}
          organizerName={organizerName}
        />
      }
    >
      {banners}
      {children}
    </AppShell>
  ) : (
    <AppShell
      language={language}
      account={account}
      about={<EventInBar />}
      nav={<EventMenu />}
      menuCount={<EventMenuCount />}
      bar={<LiveBar />}
    >
      {banners}
      <PageTabsScope tabs={<EventTabs />}>{children}</PageTabsScope>
    </AppShell>
  );
}

/**
 * What Questify has done here (T-701): a suspension of the organizer or of this event, with the reason Questify wrote
 * (Q-372), and, for a Questify admin on a support grant, until when they are in. The organizer never sees support.
 */
function OrganizerBanners({
  language,
  membership,
  event,
}: Readonly<{ language: Language; membership: Membership; event: EventBanner | undefined }>) {
  const t = translatorFor(language);
  return (
    <>
      <LegalPendingBanner language={language} membership={membership} />
      {membership.suspension === null ? null : (
        <Notice tone="warning" role="note">
          <bdi>{t("suspension.organizerBanner", { reason: membership.suspension.reason })}</bdi>
        </Notice>
      )}
      {event?.suspension === null || event?.suspension === undefined ? null : (
        <Notice tone="warning" role="note">
          <bdi>{t("suspension.eventBanner", { reason: event.suspension.reason })}</bdi>
        </Notice>
      )}
      <SupportBanner
        language={language}
        grant={membership.support?.find((item) => item.eventId === event?.id)}
      />
    </>
  );
}

/** Only the admin on a support grant sees this: until when they are in, and whether they can change anything (T-712). */
function SupportBanner({
  language,
  grant,
}: Readonly<{
  language: Language;
  grant: NonNullable<Membership["support"]>[number] | undefined;
}>) {
  if (grant === undefined) {
    return null;
  }
  const view = grant.kind === "view";
  return (
    <Notice tone={view ? "warning" : "info"} role="note">
      {translatorFor(language)(view ? "support.viewBanner" : "support.banner", {
        time: clockOf(grant.expiresAt, language),
      })}
    </Notice>
  );
}
