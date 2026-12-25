import type { Language } from "@questify/shared";
import { HomeEvents } from "#src/components/overview/HomeEvents.tsx";
import { OrganizerMenu, Organizers } from "#src/components/overview/Organizers.tsx";
import { accountOf } from "#src/lib/account.ts";
import { webConfig } from "#src/lib/config.ts";
import { consoleHref } from "#src/lib/console-host.ts";
import { translatorFor } from "#src/lib/language.ts";
import type { Me } from "#src/lib/staff-api.ts";
import { ButtonLink } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { AppShell } from "#src/ui/Shell.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** The way to the console. Once it has its own host (T-810d), a full page load there; the admin signs in there on its own. */
function ToConsole({ language, main }: Readonly<{ language: Language; main: boolean }>) {
  return (
    <ButtonLink
      variant={main ? "primary" : "secondary"}
      href={consoleHref(webConfig(), `/${language}/console`)}
    >
      <Icon name="shield" />
      {translatorFor(language)("console.title")}
    </ButtonLink>
  );
}

/** The two pages of somebody's only organizer. */
function ToOrganizer({ language, id }: Readonly<{ language: Language; id: string }>) {
  const t = translatorFor(language);
  const pages = `/${language}/organizers/${id}`;
  return (
    <>
      <ButtonLink href={`${pages}/events`}>
        <Icon name="calendar" />
        {t("events.title")}
      </ButtonLink>
      <ButtonLink href={`${pages}/team`}>
        <Icon name="users" />
        {t("staff.team")}
      </ButtonLink>
    </>
  );
}

/**
 * The top of Home. Somebody with one organizer sees for whom they work, as what, and the ways to its events and its
 * team; with several, each has its own row under the events.
 */
function HomeHeader({
  language,
  me: { memberships, isAdmin },
}: Readonly<{ language: Language; me: Me }>) {
  const t = translatorFor(language);
  const none = memberships.length === 0;
  const only = memberships.length === 1 ? memberships[0] : undefined;
  const toConsole = isAdmin ? <ToConsole language={language} main={none} /> : undefined;
  if (none) {
    return <PageHeader title={t("nav.home")} primary={toConsole} />;
  }
  return only === undefined ? (
    <PageHeader title={t("nav.home")} actions={toConsole} />
  ) : (
    <PageHeader
      title={t("nav.home")}
      meta={<Facts facts={[only.organizerName, t(`staff.role.${only.role}`)]} />}
      actions={
        <>
          <ToOrganizer language={language} id={only.organizerId} />
          {toConsole}
        </>
      }
      menu={<OrganizerMenu language={language} organizer={only} />}
    />
  );
}

/**
 * The signed-in home: the events that matter now, whichever organizer they belong to, then, for somebody who works for
 * several, the organizers themselves (T-101, T-820, OD-18, OD-19).
 */
export function StaffHome({ language, me }: Readonly<{ language: Language; me: Me }>) {
  const { memberships, isAdmin } = me;
  const works = memberships.length > 0;
  return (
    <AppShell language={language} account={accountOf(me)}>
      <HomeHeader language={language} me={me} />
      {works ? <HomeEvents language={language} memberships={memberships} /> : null}
      {memberships.length > 1 ? <Organizers language={language} memberships={memberships} /> : null}
      {works || isAdmin ? null : <NoOrganizer language={language} />}
    </AppShell>
  );
}

/** Someone who signed in and belongs to no organizer: they can start one here, or be invited to one. */
function NoOrganizer({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  return (
    <StateView
      art="lantern-unlit"
      title={t("studio.empty.organizers")}
      action={
        <ButtonLink variant="primary" href={`/${language}/organizers/new`}>
          <Icon name="plus" />
          {t("staff.newOrganizer")}
        </ButtonLink>
      }
    />
  );
}
