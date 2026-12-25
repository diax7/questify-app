"use client";

import { joinList, type Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { JOIN_WORDS } from "#src/components/event/DetailsFields.tsx";
import { GuestList } from "#src/components/joining/GuestList.tsx";
import { InviteCard } from "#src/components/joining/InviteCard.tsx";
import { JoinDrawers } from "#src/components/joining/JoinDrawers.tsx";
import { JoinQuestions } from "#src/components/joining/JoinQuestions.tsx";
import { JoinRules } from "#src/components/joining/JoinRules.tsx";
import { Limits } from "#src/components/joining/Limits.tsx";
import {
  useJoinDrawer,
  useJoinSetup,
  type JoinDrawer,
  type Place,
} from "#src/components/joining/use-joining.ts";
import { useQuestionActions } from "#src/components/joining/use-question-actions.tsx";
import { Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventPages } from "#src/components/organizer/EventScope.tsx";
import { explainItem } from "#src/components/organizer/explain-item.ts";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { useCopy } from "#src/components/organizer/use-copy.ts";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readAudience, type AudienceView } from "#src/lib/audience.ts";
import { readEvent, type EventView } from "#src/lib/events.ts";
import { readGuests } from "#src/lib/guests.ts";
import { inviteIn, type Invite } from "#src/lib/join-invite.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** Who can join and what they are asked, with the drawers of both: a part of the page and a step of the guided setup. */
function JoinChoices({
  place,
  joining: { api, setup, changes },
  drawer,
  view,
  before,
  children,
}: Readonly<{
  place: Place;
  joining: ReturnType<typeof useJoinSetup>;
  drawer: JoinDrawer;
  view?: AudienceView | undefined;
  /** The settings of the event itself that stand over the others. */
  before?: ReactNode;
  /** What comes after them on the page. */
  children?: ReactNode;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const { drawers, shown, done } = drawer;
  const actions = useQuestionActions(language, api, setup, done);
  const hrefOf = changes ? drawers.editHref : undefined;
  return setup === undefined ? null : (
    <>
      <PagePart title={t("joinRules.title")}>
        <JoinRules place={place} setup={setup} hrefOf={hrefOf} before={before} />
      </PagePart>
      <JoinQuestions
        place={place}
        setup={setup}
        hrefOf={hrefOf}
        add={changes ? drawers.add : undefined}
        actions={actions}
      />
      {children}
      {shown ? (
        <JoinDrawers
          language={language}
          api={api}
          setup={setup}
          drawer={drawer}
          view={view}
          actions={actions}
          close={drawers.close}
          done={done}
        />
      ) : null}
      {actions.dialog}
    </>
  );
}

/** Joining inside the guided setup (T-605): who can join and the questions, without what is sent out. */
export function JoinStep(place: Place) {
  const joining = useJoinSetup(place);
  const drawer = useJoinDrawer(joining, undefined, joining.setup !== undefined);
  return (
    <Awaited language={place.language} read={joining.read}>
      <JoinChoices place={place} joining={joining} drawer={drawer} />
    </Awaited>
  );
}

/** Who finds the event and how they come in: set with the event's details, shown here with the rest. */
function Ways({ place, event }: Readonly<{ place: Place; event: EventView }>) {
  const { language } = place;
  const t = useTranslator(language);
  const details = `${eventPages(place)}/details`;
  const methods = event.joinMethods.map((method) => t(JOIN_WORDS[method]));
  const rows = [
    ["eye", "events.field.access", t(`events.access.${event.access}`)],
    ["share", "events.field.joinMethods", joinList(methods, language)],
  ] as const;
  return rows.map(([icon, name, value]) => (
    <ListRow
      key={name}
      language={language}
      icon={icon}
      title={t(name)}
      href={details}
      facts={[value]}
      action={
        <ButtonLink
          size="sm"
          href={details}
          aria-label={t("liveOps.rowAction", { action: t("studio.row.edit"), name: t(name) })}
        >
          {t("studio.row.edit")}
        </ButtonLink>
      }
    />
  ));
}

/** The page's name, the link to copy, and the way to the step of the guided setup that explains it. */
function Head({
  place,
  invite,
  changes,
}: Readonly<{ place: Place; invite: Invite | undefined; changes: boolean }>) {
  const { language } = place;
  const t = useTranslator(language);
  const copy = useCopy(language);
  const title = t("studio.menu.joining");
  return (
    <PageHeader
      title={title}
      primary={
        invite?.byLink === true ? (
          <Button variant="primary" onClick={() => void copy(invite.link)}>
            <Icon name="copy" />
            {t("surveyResults.share.copy")}
          </Button>
        ) : undefined
      }
      menu={
        <RowMenu
          language={language}
          title={title}
          items={[changes && explainItem(place, "joining", t)]}
        />
      }
    />
  );
}

const valueOf = <Value,>(
  state: Readonly<{ kind: "loading" | "failed" }> | Readonly<{ kind: "ready"; value: Value }>,
): Value | undefined => (state.kind === "ready" ? state.value : undefined);

/** Everything the page shows, and the drawer that is open over it. An archived event leads nowhere any more. */
function useJoiningPage(place: Place, spoken: Language, origin: string) {
  const joining = useJoinSetup(place);
  const { api, setup, changes } = joining;
  const event = useEventRead(api, readEvent, api);
  const guests = useEventRead(`${api}/join/guests`, readGuests, api);
  const audience = useEventRead(`${api}/audience`, readAudience, api);
  const seen = valueOf(event.state);
  const view = valueOf(audience.state);
  const drawer = useJoinDrawer(joining, view, setup !== undefined && view !== undefined);
  const invite = seen === undefined || !changes ? undefined : inviteIn(seen, spoken, origin);
  return { joining, event, seen, invite, guests, audience, view, drawer };
}

type Page = ReturnType<typeof useJoiningPage>;

/** Who is invited, and what only some of them see. */
function People({
  place,
  page: { joining, guests, audience, view, drawer },
}: Readonly<{ place: Place; page: Page }>) {
  const { api, changes } = joining;
  const { edit, editHref } = drawer.drawers;
  const opens = (name: string) => (changes ? () => edit(name) : undefined);
  return (
    <>
      <GuestList
        place={place}
        api={api}
        read={guests}
        list={valueOf(guests.state)}
        add={opens("guests")}
        done={drawer.done}
      />
      <Limits
        place={place}
        api={api}
        read={audience}
        view={view}
        hrefOf={changes ? editHref : undefined}
        add={opens("limit")}
      />
    </>
  );
}

/**
 * How people come into the event: the link, the code and the poster first, ready to send; under them who can join and what
 * they are asked (FR-129, FR-134 to FR-136), the guest list (FR-132), and what only a group sees (FR-1708).
 */
export function JoiningPage({ origin, ...place }: Place & Readonly<{ origin: string }>) {
  const { language, organizerId } = place;
  const [spoken, speak] = useState<Language>(language);
  const page = useJoiningPage(place, spoken, origin);
  const { joining, event, seen, invite, view, drawer } = page;
  return (
    <Stack>
      <Head place={place} invite={invite} changes={joining.changes} />
      {joining.changes ? (
        <Awaited language={language} read={event}>
          {seen === undefined || invite === undefined ? null : (
            <InviteCard
              language={language}
              organizerId={organizerId}
              event={seen}
              invitation={invite}
              speak={speak}
            />
          )}
        </Awaited>
      ) : null}
      <Awaited language={language} read={joining.read}>
        <JoinChoices
          place={place}
          joining={joining}
          drawer={drawer}
          view={view}
          before={seen === undefined ? null : <Ways place={place} event={seen} />}
        >
          <People place={place} page={page} />
        </JoinChoices>
      </Awaited>
    </Stack>
  );
}
