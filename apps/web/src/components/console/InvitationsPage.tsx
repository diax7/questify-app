"use client";

import type { AdminInvitationCampaign, Language } from "@questify/shared";
import { Answer } from "#src/components/console/Answer.tsx";
import { Asked } from "#src/components/console/Days.tsx";
import { nameIn, underLine } from "#src/lib/console.ts";
import { INVITATIONS_API, isOpen, readQueue } from "#src/lib/console-invitations.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Badge } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { ListToolbar, useListFilter } from "#src/ui/ListToolbar.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { Stack } from "#src/ui/Section.tsx";
import { StateView } from "#src/ui/StateView.tsx";

/** How a request stands; the one that waits for Questify stands out. */
export function InvitationState({
  language,
  campaign: { state },
}: Readonly<{ language: Language; campaign: Pick<AdminInvitationCampaign, "state"> }>) {
  const tone = state === "requested" ? "warning" : state === "sending" ? "info" : "neutral";
  return (
    <Badge tone={tone} data-testid="detail-state">
      {translatorFor(language)(`invCampaign.state.${state}`)}
    </Badge>
  );
}

function CampaignRow({
  language,
  campaign,
}: Readonly<{ language: Language; campaign: AdminInvitationCampaign }>) {
  const t = translatorFor(language);
  const { counts } = campaign;
  return (
    <ListRow
      language={language}
      title={nameIn(campaign.event.name, language)}
      href={`/${language}/console/invitations/${campaign.id}`}
      state={<InvitationState language={language} campaign={campaign} />}
      quote={underLine(language, [campaign.organizer.name])}
      facts={[
        campaign.startedAt === null
          ? t("invCampaign.card.size", { count: campaign.size })
          : t("console.invCampaign.progress", {
              sent: counts.sent + counts.unknown,
              planned: counts.planned,
            }),
      ]}
      figure={<Asked language={language} at={campaign.requestedAt} />}
    />
  );
}

/** What owners ask Questify to send (T-409b, FR-738): the open requests, and on their own the closed ones. */
export function InvitationsPage({ language }: Readonly<{ language: Language }>) {
  const t = translatorFor(language);
  const list = useListFilter();
  const read = useConsoleRead(INVITATIONS_API, readQueue);
  const { state } = read;
  const all = state.kind === "ready" ? state.value : [];
  const open = list.show !== "closed";
  const closed = all.filter((campaign) => !isOpen(campaign));
  return (
    <Stack>
      <PageHeader title={t("console.invCampaign.title")} />
      <ListToolbar
        language={language}
        list={list}
        total={0}
        filters={[
          {
            key: "all",
            label: t("studio.list.open"),
            count: state.kind === "ready" ? all.length - closed.length : undefined,
          },
          { key: "closed", label: t("hq.tickets.closed"), count: closed.length },
        ]}
      />
      <Answer language={language} read={read}>
        {(campaigns) => {
          const shown = campaigns.filter((campaign) => isOpen(campaign) === open);
          return shown.length === 0 ? (
            <StateView art="guide-sleep" title={t("console.invCampaign.empty")} />
          ) : (
            <List label={t("console.invCampaign.title")}>
              {shown.map((campaign) => (
                <CampaignRow key={campaign.id} language={language} campaign={campaign} />
              ))}
            </List>
          );
        }}
      </Answer>
    </Stack>
  );
}
