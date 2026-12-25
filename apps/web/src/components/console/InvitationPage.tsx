"use client";

import {
  formatNumber,
  joinList,
  type AdminInvitationCampaign,
  type AdminInvitationDetail,
  type Language,
} from "@questify/shared";
import { useState, type ReactNode } from "react";
import { OnePage } from "#src/components/console/Answer.tsx";
import {
  EndDialog,
  InvitationApprove,
  type InvitationProps,
} from "#src/components/console/InvitationApprove.tsx";
import { InvitationState } from "#src/components/console/InvitationsPage.tsx";
import { Split } from "#src/components/console/Parts.tsx";
import { cityName } from "#src/lib/cities.ts";
import { nameIn } from "#src/lib/console.ts";
import { invitationPath, isOpen, readDetail } from "#src/lib/console-invitations.ts";
import { interestName } from "#src/lib/interests.ts";
import { END_REASON_KEYS, riyadhTime } from "#src/lib/invitations.ts";
import { translatorFor } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { useInvitationCatalogs } from "#src/lib/use-invitation-catalogs.ts";
import { Muted, Notice } from "#src/ui/Feedback.tsx";
import { infoTip } from "#src/ui/info.tsx";
import { PageHeader } from "#src/ui/PageHeader.tsx";
import { RowMenu } from "#src/ui/RowMenu.tsx";
import { Columns, FactList, Section, Stack, SubHeading } from "#src/ui/Section.tsx";
import { Prose, TextLink } from "#src/ui/Text.tsx";
import { useToast } from "#src/ui/Toast.tsx";

type About = Readonly<{ language: Language; detail: AdminInvitationDetail }>;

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

/**
 * Who should get one: the city, the interests and the events they went to. How many it asks for stands with the
 * decision while that waits.
 */
function Asked({ language, detail: { campaign } }: About) {
  const t = translatorFor(language);
  const { cities, interests } = useInvitationCatalogs();
  const city = cities.find((one) => one.id === campaign.cityId);
  const liked = campaign.interests.map((id) => {
    const known = interests.find((one) => one.id === id);
    return known === undefined ? id : interestName(known, language);
  });
  return (
    <>
      {campaign.state === "requested" ? null : (
        <Fact name={t("hq.invitation.size")}>{formatNumber(campaign.size, language)}</Fact>
      )}
      <Fact name={t("invCampaign.field.city")}>
        {city === undefined ? campaign.cityId : cityName(city, language)}
      </Fact>
      <Fact name={t("hq.invitation.interests")}>
        {liked.length === 0 ? null : joinList(liked, language)}
      </Fact>
      <Fact name={t("invCampaign.field.history")}>
        {t(`invCampaign.history.${campaign.history}`)}
      </Fact>
      <Fact name={t("hq.invitation.notBefore")}>
        {campaign.sendAfter === null ? null : riyadhTime(campaign.sendAfter, language)}
      </Fact>
    </>
  );
}

/** What was decided: how many at most and from when, why it ended, and the words the organizer read with it. */
function Decided({
  language,
  campaign,
}: Readonly<{ language: Language; campaign: AdminInvitationCampaign }>) {
  const t = translatorFor(language);
  const { cap, channels, endReason, note, sendAt } = campaign;
  return (
    <>
      <Fact name={t("console.invCampaign.field.cap")} testId="approved-cap">
        {cap === null ? null : formatNumber(cap, language)}
      </Fact>
      <Fact name={t("hq.invitation.from")} testId="approved-from">
        {sendAt === null ? null : riyadhTime(sendAt, language)}
      </Fact>
      <Fact name={t("console.invCampaign.field.channels")}>
        {channels === null
          ? null
          : joinList(
              channels.map((one) => t(`console.invCampaign.channel.${one}`)),
              language,
            )}
      </Fact>
      <Fact name={t("hq.invitation.ended")}>
        {endReason === null ? null : t(END_REASON_KEYS[endReason])}
      </Fact>
      <Fact name={t("hq.invitation.forOrganizer")}>{note === null ? null : <bdi>{note}</bdi>}</Fact>
    </>
  );
}

/** Whose request it is, for which event (and in which language it has no name), whom it should reach and what was decided. */
function InvitationFacts({ language, detail }: About) {
  const t = translatorFor(language);
  const { campaign, names } = detail;
  const title = t("hq.ticket.details");
  return (
    <Section title={title} look="sub">
      <FactList label={title}>
        <Fact name={t("hq.organizer")}>
          <TextLink href={`/${language}/console/organizers/${campaign.organizer.id}`}>
            <bdi>{campaign.organizer.name}</bdi>
          </TextLink>
        </Fact>
        <Fact name={t("console.player.ledger.event")}>
          <TextLink href={`/${language}/console/events/${campaign.event.id}`}>
            <bdi>{nameIn(campaign.event.name, language)}</bdi>
          </TextLink>
        </Fact>
        {(["ar", "en"] as const).map((one) => (
          <Fact key={one} name={t(`hq.invitation.name.${one}`)} testId={`name-${one}`}>
            {(names[one].name ?? "").trim() === "" ? t("console.invCampaign.nameNone") : null}
          </Fact>
        ))}
        <Fact name={t("hq.invitation.asked")}>{riyadhTime(campaign.requestedAt, language)}</Fact>
        <Asked language={language} detail={detail} />
        <Decided language={language} campaign={campaign} />
      </FactList>
    </Section>
  );
}

/** One message word for word, under the way it goes out. */
function Message({
  way,
  language,
  testId,
  children,
}: Readonly<{ way: string; language: Language; testId: string; children: ReactNode }>) {
  return (
    <div>
      <Muted>{way}</Muted>
      <Prose dir="auto" lang={language} data-testid={testId}>
        {children}
      </Prose>
    </div>
  );
}

/** What players get, in each language. It does not change any more once the request is approved. */
function Messages({ language, detail: { campaign, messages, pushMessages } }: About) {
  const t = translatorFor(language);
  const waits = campaign.state === "requested";
  const shown = (["ar", "en"] as const).filter((one) => messages[one] !== null);
  return shown.length === 0 ? null : (
    <Section
      title={t(`console.invCampaign.messages.${waits ? "toApprove" : "approved"}`)}
      info={waits ? undefined : infoTip(t, "console.invCampaign.messages.hintFrozen")}
      look="sub"
    >
      <Columns>
        {shown.map((one) => {
          const push = pushMessages[one];
          return (
            <Stack key={one} data-testid={`message-${one}`}>
              <SubHeading>{t(`invCampaign.language.${one}`)}</SubHeading>
              {push === null ? null : (
                <Message
                  way={t("console.invCampaign.channel.push")}
                  language={one}
                  testId={`push-text-${one}`}
                >
                  <strong>{push.title}</strong> {push.body}
                </Message>
              )}
              <Message
                way={t("hq.invitation.sms", { parts: messages[one]?.parts ?? 0 })}
                language={one}
                testId={`message-text-${one}`}
              >
                {messages[one]?.text}
              </Message>
            </Stack>
          );
        })}
      </Columns>
    </Section>
  );
}

/** How the sending goes: exact numbers, which only the Questify team sees. */
function Progress({ language, detail: { campaign, queued } }: About) {
  const t = translatorFor(language);
  const { counts } = campaign;
  const title = t("console.invCampaign.counters");
  const rows = [
    ["planned", counts.planned],
    ["queued", queued],
    ["sent", counts.sent],
    ["unknown", counts.unknown],
    ["failed", counts.failed],
    ["skipped", counts.skipped],
    ["cancelled", counts.cancelled],
    ["opened", counts.opened],
    ["joined", counts.joined],
  ] as const;
  return (
    <Section title={title} look="sub">
      <FactList label={title}>
        {rows.map(([name, value]) => (
          <Fact
            key={name}
            name={t(`console.invCampaign.counter.${name}`)}
            testId={`counter-${name}`}
          >
            {formatNumber(value, language)}
          </Fact>
        ))}
      </FactList>
    </Section>
  );
}

/** That the SMS channel is paused, while this request may still send. */
function Hold({ language, detail: { hold } }: About) {
  return hold === null ? null : (
    <Notice tone="warning" data-testid="hold">
      {translatorFor(language)("console.invCampaign.hold", {
        time: riyadhTime(hold.holdUntil, language),
        code: hold.code,
      })}
    </Notice>
  );
}

/**
 * The request, how the sending goes and the texts, and the decision: under the request where the texts stand beside it,
 * else beside it. A declined one has nothing beside it.
 */
function Contents({ language, detail, decision }: About & Readonly<{ decision: ReactNode }>) {
  const { campaign, messages } = detail;
  const facts = <InvitationFacts language={language} detail={detail} />;
  if (campaign.startedAt === null && messages.ar === null && messages.en === null) {
    return decision === null ? facts : <Split side={facts}>{decision}</Split>;
  }
  return (
    <Split side={facts} under={decision}>
      {campaign.startedAt === null ? null : <Progress language={language} detail={detail} />}
      <Messages language={language} detail={detail} />
    </Split>
  );
}

function Invitation({
  language,
  detail,
  done,
  refresh,
  back,
}: InvitationProps & Readonly<{ back: Readonly<{ href: string; label: string }> }>) {
  const t = translatorFor(language);
  const [stopping, setStopping] = useState(false);
  const { campaign } = detail;
  const name = nameIn(campaign.event.name, language);
  const waits = campaign.state === "requested";
  const sends = isOpen(campaign) && !waits;
  const stop = {
    label: t("hq.invitation.stop"),
    icon: "blocked",
    danger: true,
    select: () => setStopping(true),
  } as const;
  return (
    <>
      <PageHeader
        title={<bdi>{name}</bdi>}
        back={back}
        state={<InvitationState language={language} campaign={campaign} />}
        menu={sends ? <RowMenu language={language} title={name} items={[stop]} /> : undefined}
      />
      {waits || sends ? <Hold language={language} detail={detail} /> : null}
      <Contents
        language={language}
        detail={detail}
        decision={
          waits ? (
            <InvitationApprove language={language} detail={detail} done={done} refresh={refresh} />
          ) : null
        }
      />
      {stopping ? (
        <EndDialog
          language={language}
          detail={detail}
          step="cancel"
          close={() => setStopping(false)}
          done={(says) => {
            setStopping(false);
            done(says);
          }}
          refresh={refresh}
        />
      ) : null}
    </>
  );
}

/**
 * One request for invitations (T-409b, FR-738): what is asked for, the exact text players would get, and the decision.
 * Once it is approved the text is frozen and the page shows how the sending goes.
 */
export function InvitationPage({
  language,
  campaignId,
}: Readonly<{ language: Language; campaignId: string }>) {
  const { say } = useToast();
  const read = useConsoleRead(invitationPath(campaignId), readDetail);
  const title = translatorFor(language)("console.invCampaign.title");
  const back = { href: `/${language}/console/invitations`, label: title };
  return (
    <OnePage language={language} read={read} title={title} back={back}>
      {(detail) => (
        <Invitation
          language={language}
          detail={detail}
          back={back}
          done={(says) => {
            say(says);
            void read.reload();
          }}
          refresh={read.refresh}
        />
      )}
    </OnePage>
  );
}
