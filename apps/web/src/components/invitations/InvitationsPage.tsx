"use client";

import { formatNumber, type InvitationCampaign, type Language } from "@questify/shared";
import { useAnswered } from "#src/components/inbox/use-answered.ts";
import { useDropDeadLink, useOpened } from "#src/components/inbox/use-opened.ts";
import { InvitationDrawer } from "#src/components/invitations/InvitationDrawer.tsx";
import { RequestDrawer, type Known } from "#src/components/invitations/RequestDrawer.tsx";
import { StateBadge } from "#src/components/invitations/StateBadge.tsx";
import { allOf, Awaited } from "#src/components/organizer/Awaited.tsx";
import { eventApi } from "#src/components/organizer/EventScope.tsx";
import { useEventRead } from "#src/components/organizer/use-event-read.ts";
import { useRemoval } from "#src/components/organizer/use-removal.tsx";
import { useStage } from "#src/components/organizer/use-stage.ts";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { readCities } from "#src/lib/cities.ts";
import { readInterests } from "#src/lib/interests.ts";
import {
  CAMPAIGNS,
  canAsk,
  countText,
  invitedWords,
  readCampaigns,
  riyadhTime,
  waits,
} from "#src/lib/invitations.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Icon } from "#src/ui/Icon.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { FirstAction } from "#src/ui/MainAction.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type Place = Readonly<{ language: Language; organizerId: string; eventId: string }>;

const CITIES = "/v1/cities";
const INTERESTS = "/v1/interests";

const NONE: readonly InvitationCampaign[] = [];

/** The names of the cities and interests a request speaks of. */
function useNames() {
  const cities = useEventRead(CITIES, readCities, CITIES);
  const interests = useEventRead(INTERESTS, readInterests, INTERESTS);
  const known: Known = {
    cities: cities.state.kind === "ready" ? cities.state.value : [],
    interests: interests.state.kind === "ready" ? interests.state.value : [],
  };
  return { known, read: allOf(cities, interests) };
}

/** The event's requests, and what can be done with them now. */
function useRequests(place: Place) {
  const api = eventApi(place);
  const list = useEventRead(`${api}${CAMPAIGNS}`, readCampaigns, api);
  const names = useNames();
  const { owner } = useStage();
  const shown = list.state.kind === "ready" ? list.state.value : undefined;
  return {
    api,
    read: allOf(list, names.read),
    known: names.known,
    owner,
    open: shown?.enabled === true,
    campaigns: shown?.campaigns ?? NONE,
    asks: owner && shown !== undefined && canAsk(shown),
  };
}

type Requests = ReturnType<typeof useRequests>;

/** What a row says beside its state: how many are asked for and from when; once it runs, what came of it. */
function useFacts(language: Language) {
  const t = useTranslator(language);
  return ({ startedAt, sendAt, cap, size, counts }: InvitationCampaign): readonly string[] => {
    if (startedAt !== null) {
      const sent = countText(counts.sent, language, t);
      return counts.joined === null
        ? [t("office.sent", { count: sent })]
        : [
            t("office.sent", { count: sent }),
            t("office.joinedCount", { count: countText(counts.joined, language, t) }),
          ];
    }
    const count = t("office.invitedCount", { count: formatNumber(cap ?? size, language) });
    return sendAt === null ? [count] : [count, riyadhTime(sendAt, language)];
  };
}

/** One row for each request, the newest first. */
function Rows({
  language,
  requests: { campaigns, known },
  hrefOf,
  menuOf,
}: Readonly<{
  language: Language;
  requests: Requests;
  hrefOf: (id: string) => string;
  menuOf: (campaign: InvitationCampaign) => MenuItems;
}>) {
  const t = useTranslator(language);
  const factsOf = useFacts(language);
  return (
    <List label={t("studio.menu.invitations")}>
      {campaigns.map((campaign) => (
        <ListRow
          key={campaign.id}
          language={language}
          icon="mail"
          title={invitedWords(campaign, known, language, t)}
          href={hrefOf(campaign.id)}
          state={<StateBadge language={language} state={campaign.state} />}
          facts={factsOf(campaign)}
          quote={campaign.note ?? undefined}
          menu={menuOf(campaign)}
        />
      ))}
    </List>
  );
}

/** Nothing to list: Questify does not offer invitations yet, or nobody has asked for one. */
function Nothing({
  language,
  requests: { open, asks },
  add,
}: Readonly<{ language: Language; requests: Requests; add: () => void }>) {
  const t = useTranslator(language);
  return open ? (
    <StateView
      art="invitation"
      title={t("studio.empty.invitations")}
      action={
        <FirstAction onClick={asks ? add : undefined}>
          {t("studio.empty.invitations.action")}
        </FirstAction>
      }
    />
  ) : (
    <StateView art="guide-wait" title={t("office.notOpenYet")} />
  );
}

/** The drawer the address opens, and the way a request is taken back from its row and from its drawer. */
function useRequestActions(language: Language, requests: Requests) {
  const { api, read, known, campaigns, owner, asks } = requests;
  const t = useTranslator(language);
  const drawers = useDrawerAddress();
  const { editing, adding, close } = drawers;
  const { say } = useToast();
  const opened = useOpened(campaigns, editing);
  const asking = adding && asks;
  const open = asking || opened !== null;
  const answered = useAnswered(open, close);
  useDropDeadLink(read.state.kind === "ready" && (adding || editing !== null) && !open, close);
  const done = (says: string) => (open ? answered({ says, settled: true }) : say(says));
  const { remove, dialog } = useRemoval(language, api, done);
  const menuOf = (campaign: InvitationCampaign): MenuItems => [
    owner &&
      waits(campaign) && {
        label: t("invCampaign.withdraw"),
        icon: "undo",
        danger: true,
        select: () =>
          remove({
            name: invitedWords(campaign, known, language, t),
            title: t("office.withdraw"),
            body: t("office.askAgain"),
            action: t("invCampaign.withdraw"),
            path: `${CAMPAIGNS}/${campaign.id}`,
            says: t("office.withdrawn"),
          }),
      },
  ];
  return { drawers, opened, asking, done, menuOf, dialog };
}

/**
 * An event's Questify invitations (T-409b, FR-738, FR-739): the owner asks Questify to invite chosen players, Questify
 * agrees the price outside the platform and approves in the console, and each request shows where it stands and what came
 * of it, rounded and once a day. Editors read; the owner asks and takes back.
 */
export function InvitationsPage(place: Place) {
  const { language } = place;
  const t = useTranslator(language);
  const requests = useRequests(place);
  const { api, read, known, campaigns, asks } = requests;
  const actions = useRequestActions(language, requests);
  const { drawers, opened, asking, done, menuOf, dialog } = actions;
  return (
    <Stack>
      <PageHeader
        title={t("studio.menu.invitations")}
        info={infoTip(t, "invCampaign.intro")}
        primary={
          asks ? (
            <Button variant="primary" onClick={drawers.add}>
              <Icon name="plus" />
              {t("studio.empty.invitations.action")}
            </Button>
          ) : undefined
        }
      />
      <Awaited language={language} read={read}>
        {campaigns.length === 0 ? (
          <Nothing language={language} requests={requests} add={drawers.add} />
        ) : (
          <Rows language={language} requests={requests} hrefOf={drawers.editHref} menuOf={menuOf} />
        )}
      </Awaited>
      {asking ? (
        <RequestDrawer
          language={language}
          api={api}
          known={known}
          close={drawers.close}
          done={done}
        />
      ) : null}
      {opened === null ? null : (
        <InvitationDrawer
          language={language}
          campaign={opened}
          known={known}
          menu={menuOf(opened)}
          close={drawers.close}
        />
      )}
      {dialog}
    </Stack>
  );
}
