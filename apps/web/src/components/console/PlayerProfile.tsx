"use client";

import {
  MARKETING_CHANNELS,
  formatNumber,
  type Language,
  type PlayerRecord,
  type RevealedContacts,
} from "@questify/shared";
import { Fragment } from "react";
import { Answer } from "#src/components/console/Answer.tsx";
import { Stamp } from "#src/components/console/Days.tsx";
import { Split } from "#src/components/console/Parts.tsx";
import { PlayerHistory } from "#src/components/console/PlayerHistory.tsx";
import { clockOf, dayOf } from "#src/lib/console-organizers.ts";
import { consentPath, readConsent, tierKey } from "#src/lib/console-players.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { useConsoleRead } from "#src/lib/use-console-read.ts";
import { Button } from "#src/ui/Button.tsx";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { Facts } from "#src/ui/ListRow.tsx";
import { FactList, Row, Rows, Section, Toolbar } from "#src/ui/Section.tsx";

type Props = Readonly<{ language: Language; record: PlayerRecord }>;

const CHANGED = {
  phone: {
    added: "console.player.changed.phone.added",
    replaced: "console.player.changed.phone.replaced",
    returned: "hq.player.changed.phone.returned",
    removed: "hq.player.changed.phone.removed",
  },
  email: {
    added: "console.player.changed.email.added",
    replaced: "console.player.changed.email.replaced",
    returned: "hq.player.changed.email.returned",
    removed: "hq.player.changed.email.removed",
  },
} as const;

/** The words for one change of a contact; a kind a newer API adds reads as a change. */
function changeLine(
  t: Translate,
  change: PlayerRecord["contactChanges"][number],
  language: Language,
): string {
  const words = CHANGED[change.channel === "phone" ? "phone" : "email"];
  const kind = Object.hasOwn(words, change.kind) ? (change.kind as keyof typeof words) : "replaced";
  return t(words[kind], { date: clockOf(change.at, language) });
}

type Shown = Readonly<{
  /** The contacts in full, once an admin gave a reason to see them. */
  shown: RevealedContacts | null;
  /** Asks for that reason. */
  reveal: () => void;
}>;

/**
 * How the player can be reached, masked; in full only right after an admin gave a reason, and until the page is left.
 * Under it the last changes, newest first: support compares their dates with what the person tells.
 */
function Contacts({ language, record, shown, reveal }: Props & Shown) {
  const t = translatorFor(language);
  const { phone, email } = shown ?? record.contacts;
  return (
    <Section title={t("console.player.contacts")} look="sub">
      {/* Read out when the full ones take the place of the masked ones. */}
      <div role="status">
        <FactList
          label={t(shown === null ? "console.player.contacts" : "console.player.reveal.shown")}
        >
          <dt>{t("console.player.phone")}</dt>
          <dd>
            <bdi dir="ltr">{phone ?? t("console.player.noContact")}</bdi>
          </dd>
          <dt>{t("console.player.email")}</dt>
          <dd>
            <bdi dir="ltr">{email ?? t("console.player.noContact")}</bdi>
          </dd>
        </FactList>
      </div>
      {record.contactChanges.length === 0 ? null : (
        <Rows>
          {record.contactChanges.map((change) => (
            <Row
              key={`${change.at} ${change.channel}`}
              main={<Muted as="span">{changeLine(t, change, language)}</Muted>}
            />
          ))}
        </Rows>
      )}
      {shown === null ? (
        <Toolbar>
          <Button onClick={reveal}>{t("console.player.reveal")}</Button>
        </Toolbar>
      ) : null}
    </Section>
  );
}

/** Since when they play, and on how many devices they are signed in now. */
function AccountFacts({ language, record: { player, sessions } }: Props) {
  const t = translatorFor(language);
  const title = t("hq.player.account");
  return (
    <Section title={title} look="sub">
      <FactList label={title}>
        <dt>{t("hq.player.since")}</dt>
        <dd>{dayOf(player.createdAt, language)}</dd>
        <dt>{t("hq.player.devices")}</dt>
        <dd>{formatNumber(sessions, language)}</dd>
      </FactList>
    </Section>
  );
}

/** Whether they agreed to promotional messages, per channel, and since when (T-407's audited read). */
function Consent({ language, playerId }: Readonly<{ language: Language; playerId: string }>) {
  const t = translatorFor(language);
  const read = useConsoleRead(consentPath(playerId), readConsent);
  return (
    <Section title={t("console.player.consent")} look="sub">
      <Answer language={language} read={read}>
        {({ channels }) => (
          <FactList label={t("console.player.consent")}>
            {MARKETING_CHANNELS.map((channel) => {
              const { optedIn, changedAt } = channels[channel];
              return (
                <Fragment key={channel}>
                  <dt>{t(`marketing.channel.${channel}`)}</dt>
                  <dd>
                    {optedIn && changedAt !== null
                      ? t("console.player.consent.on", { date: dayOf(changedAt, language) })
                      : t("console.player.consent.off")}
                  </dd>
                </Fragment>
              );
            })}
          </FactList>
        )}
      </Answer>
    </Section>
  );
}

/** The achievement tiers they earned, each marked when an admin revoked it (T-709c). */
function Achievements({ language, record: { achievements } }: Props) {
  const t = translatorFor(language);
  const title = t("console.player.achievements");
  return (
    <Section title={title} look="sub">
      {achievements.length === 0 ? (
        <Muted>{t("console.player.achievements.none")}</Muted>
      ) : (
        <FactList label={title}>
          {achievements.map((tier) => (
            <Fragment key={tierKey(tier)}>
              <dt>{tier.name[language]}</dt>
              <dd>
                {t(`console.catalog.achievements.${tier.tier}`)}
                {tier.revoked ? (
                  <>
                    {" "}
                    <Badge tone="danger">{t("console.player.achievements.revoked")}</Badge>
                  </>
                ) : null}
              </dd>
            </Fragment>
          ))}
        </FactList>
      )}
    </Section>
  );
}

/** The names they had, newest first; left out for somebody who only ever had one. */
function Usernames({ language, record }: Props) {
  const t = translatorFor(language);
  return record.usernames.length < 2 ? null : (
    <Section title={t("console.player.usernames")} look="sub">
      <Rows>
        {record.usernames.map(({ username, reason, changedAt }) => (
          <Row
            key={`${changedAt} ${username}`}
            main={
              <>
                <span>
                  <bdi>@{username}</bdi>
                </span>
                <Facts
                  facts={[
                    t(`console.player.username.${reason}`),
                    <Stamp key="at" language={language} at={changedAt} />,
                  ]}
                />
              </>
            }
          />
        ))}
      </Rows>
    </Section>
  );
}

/**
 * What belongs to the player and to no single event: how to reach them, what was raised about them and what the team
 * did, their achievements and names, and their account.
 */
export function PlayerProfile({ language, record, shown, reveal }: Props & Shown) {
  return (
    <Split
      side={<Contacts language={language} record={record} shown={shown} reveal={reveal} />}
      under={
        <>
          <AccountFacts language={language} record={record} />
          <Consent language={language} playerId={record.player.id} />
        </>
      }
    >
      <PlayerHistory language={language} record={record} />
      <Achievements language={language} record={record} />
      <Usernames language={language} record={record} />
    </Split>
  );
}
