"use client";

import { formatNumber, type InvitationCampaign, type Language } from "@questify/shared";
import type { ReactNode } from "react";
import type { Known } from "#src/components/invitations/RequestDrawer.tsx";
import { StateBadge } from "#src/components/invitations/StateBadge.tsx";
import { DrawerPart } from "#src/components/organizer/DrawerPart.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { countText, END_REASON_KEYS, invitedWords, riyadhTime } from "#src/lib/invitations.ts";
import { Drawer } from "#src/ui/Drawer.tsx";
import type { MenuItems } from "#src/ui/Menu.tsx";
import { FactList } from "#src/ui/Section.tsx";
import { InfoTip } from "#src/ui/InfoTip.tsx";

type About = Readonly<{ language: Language; campaign: InvitationCampaign }>;

/** One line of the facts; nothing when there is nothing to say. */
function Fact({
  name,
  testId,
  children,
}: Readonly<{ name: string; testId?: string; children: ReactNode }>) {
  return children === null ? null : (
    <>
      <dt>{name}</dt>
      <dd data-testid={testId}>{children}</dd>
    </>
  );
}

/** What came of it (FR-739): rounded, never exact and never who, and of which day the numbers are. */
function Results({ language, campaign: { counts, publishedAt } }: About) {
  const t = useTranslator(language);
  const title = t("office.outcome");
  return (
    <DrawerPart
      title={title}
      info={
        <InfoTip label={t("common.info")}>
          {publishedAt === null
            ? t("invCampaign.card.daily")
            : t("invCampaign.card.published", { time: riyadhTime(publishedAt, language) })}
        </InfoTip>
      }
    >
      <FactList label={title}>
        {(["sent", "opened", "joined"] as const).map((name) => (
          <Fact key={name} name={t(`invCampaign.count.${name}`)} testId={`count-${name}`}>
            {countText(counts[name], language, t)}
          </Fact>
        ))}
      </FactList>
    </DrawerPart>
  );
}

/** What was asked for. */
function Asked({ language, campaign }: About) {
  const t = useTranslator(language);
  const { size, history, requestedAt, sendAfter } = campaign;
  return (
    <DrawerPart title={t("office.request")}>
      <FactList label={t("office.request")}>
        <Fact name={t("invCampaign.field.size")}>{formatNumber(size, language)}</Fact>
        <Fact name={t("invCampaign.field.history")}>{t(`invCampaign.history.${history}`)}</Fact>
        <Fact name={t("hq.invitation.notBefore")}>
          {sendAfter === null ? null : riyadhTime(sendAfter, language)}
        </Fact>
        <Fact name={t("hq.invitation.asked")}>{riyadhTime(requestedAt, language)}</Fact>
      </FactList>
    </DrawerPart>
  );
}

/** What Questify decided: how many at most and from when, why it ended, and what it wrote about it. */
function Decided({ language, campaign: { cap, sendAt, endReason, note } }: About) {
  const t = useTranslator(language);
  return [cap, sendAt, endReason, note].every((one) => one === null) ? null : (
    <DrawerPart title={t("office.decision")}>
      <FactList label={t("office.decision")}>
        <Fact name={t("office.approvedCount")} testId="approved-cap">
          {cap === null ? null : formatNumber(cap, language)}
        </Fact>
        <Fact name={t("hq.invitation.from")}>
          {sendAt === null ? null : riyadhTime(sendAt, language)}
        </Fact>
        <Fact name={t("hq.invitation.ended")}>
          {endReason === null ? null : t(END_REASON_KEYS[endReason])}
        </Fact>
        <Fact name={t("office.fromQuestify")}>
          {note === null ? null : <bdi dir="auto">{note}</bdi>}
        </Fact>
      </FactList>
    </DrawerPart>
  );
}

/** One request with everything about it. Nothing here is a form: a request is taken back, never changed. */
export function InvitationDrawer({
  language,
  campaign,
  known,
  menu,
  close,
}: About & Readonly<{ known: Known; menu: MenuItems; close: () => void }>) {
  const t = useTranslator(language);
  return (
    <Drawer
      language={language}
      title={invitedWords(campaign, known, language, t)}
      state={<StateBadge language={language} state={campaign.state} />}
      menu={menu}
      close={close}
    >
      {campaign.startedAt === null ? null : <Results language={language} campaign={campaign} />}
      <Decided language={language} campaign={campaign} />
      <Asked language={language} campaign={campaign} />
    </Drawer>
  );
}
