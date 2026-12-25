"use client";

import { joinList, type Language } from "@questify/shared";
import { useState, type ReactNode } from "react";
import { JOIN_WORDS } from "#src/components/event/DetailsFields.tsx";
import { GuestList } from "#src/components/joining/GuestList.tsx";
import { GuestsOnly } from "#src/components/joining/GuestsOnly.tsx";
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
import { guestsFirst } from "#src/lib/joining.ts";
import { Button, ButtonLink } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { ListRow } from "#src/ui/ListRow.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Stack } from "#src/ui/Section.tsx";

/** The guest list with the row of the rule that uses it. */
type WithRule = (rule: ReactNode) => ReactNode;

/** Where that rule stands: over the guest list, or with the other settings where the list is not shown. */
const placeOf = (rule: ReactNode, guests: WithRule | undefined) =>
  guests === undefined ? { inRules: rule, list: null } : { inRules: null, list: guests(rule) };

/** Who can join and what they are asked, with the drawers of both: a part of the page and a step of the guided setup. */
function JoinChoices({
  place,
  joining: { api, setup, changes },
  drawer,
  view,
  before,
  guests,
  children,
}: Readonly<{
  place: Place;
  joining: ReturnType<typeof useJoinSetup>;
  drawer: JoinDrawer;
  view?: AudienceView | undefined;
  /** The settings of the event itself that stand over the others. */
  before?: ReactNode;
  /** The guest list, which only the page itself shows. */
  guests?: WithRule;
  /** What comes after them on the page. */
  children?: ReactNode;
}>) {
  const { language } = place;
  const t = useTranslator(language);
  const { drawers, shown, done } = drawer;
  const actions = useQuestionActions(language, api, setup, done);
  if (setup === undefined) {
    return null;
  }
  const forms = changes ? drawers : undefined;
  const add = forms && (() => forms.edit("guests"));
  const { inRules, list } = placeOf(<GuestsOnly place={place} setup={setup} add={add} />, guests);
  return (
    <>
      <PagePart title={t("joinRules.title")}>
        <JoinRules language={language} setup={setup} forms={forms} before={before}>
          {inRules}
        </JoinRules>
      </PagePart>
      {list}
      <JoinQuestions
        place={place}
        setup={setup}
        hrefOf={forms?.editHref}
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
      primaryReads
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

/** Who is invited, and over them the rule that lets in nobody else. */
function Guests({
  language,
  page: { joining, guests, drawer },
  rule,
}: Readonly<{ language: Language; page: Page; rule: ReactNode }>) {
  const { api, setup, changes } = joining;
  return (
    <GuestList
      language={language}
      api={api}
      read={guests}
      list={valueOf(guests.state)}
      rule={rule}
      first={setup !== undefined && guestsFirst(setup)}
      add={changes ? () => drawer.drawers.edit("guests") : undefined}
      done={drawer.done}
    />
  );
}

/**
 * How people come into the event: the link, the code and the poster first, ready to send; under them who can join, the
 * guest list with its rule (FR-132), what people are asked (FR-129, FR-134 to FR-136), and what only a group sees (FR-1708).
 */
export function JoiningPage({ origin, ...place }: Place & Readonly<{ origin: string }>) {
  const { language, organizerId } = place;
  const [spoken, speak] = useState<Language>(language);
  const page = useJoiningPage(place, spoken, origin);
  const { joining, event, seen, invite, audience, view, drawer } = page;
  const { edit, editHref } = drawer.drawers;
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
          guests={(rule) => <Guests language={language} page={page} rule={rule} />}
        >
          <Limits
            place={place}
            api={joining.api}
            read={audience}
            view={view}
            hrefOf={joining.changes ? editHref : undefined}
            add={joining.changes ? () => edit("limit") : undefined}
          />
        </JoinChoices>
      </Awaited>
    </Stack>
  );
}
