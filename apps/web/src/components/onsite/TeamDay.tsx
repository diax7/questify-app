"use client";

import {
  formatNumber,
  type Language,
  type OperatorActivity,
  type OperatorRecent,
  type StaffBriefingView,
} from "@questify/shared";
import { Moment, ShortMoment } from "#src/components/inbox/Ago.tsx";
import { PagePart } from "#src/components/organizer/PagePart.tsx";
import { BothLanguages } from "#src/components/run/BothLanguages.tsx";
import { NumberStrip } from "#src/components/run/NumberStrip.tsx";
import { useTranslator } from "#src/components/TermsScope.tsx";
import { inLanguage } from "#src/lib/announcements.ts";
import { actSays, nextRecent, summaryOf } from "#src/lib/operator-activity.ts";
import { handleOf } from "#src/lib/players.ts";
import { useDrawerAddress } from "#src/ui/address.tsx";
import { Button } from "#src/ui/Button.tsx";
import { Drawer } from "#src/ui/Drawer.tsx";
import { Facts, List, ListRow } from "#src/ui/ListRow.tsx";
import { Columns } from "#src/ui/Section.tsx";

/** What the stations did today, in five numbers. Before and after the event they are only there when they say something. */
export function TeamNumbers({
  language,
  today: { operators, asOf },
  live,
}: Readonly<{ language: Language; today: OperatorActivity; live: boolean }>) {
  const t = useTranslator(language);
  const { active, scansHour, scans, awards, handOvers } = summaryOf(operators, asOf);
  const numbers = [
    { label: t("operatorActivity.tile.active"), value: active },
    { label: t("operatorActivity.tile.scansHour"), value: scansHour },
    { label: t("operatorActivity.tile.scans"), value: scans },
    { label: t("operatorActivity.tile.awards"), value: awards },
    { label: t("operatorActivity.tile.handOvers"), value: handOvers },
  ];
  return operators.length === 0 || (!live && numbers.every(({ value }) => value === 0)) ? null : (
    <NumberStrip
      label={t("operatorActivity.title")}
      numbers={numbers.map(({ label, value }) => ({ label, value: formatNumber(value, language) }))}
    />
  );
}

/** What the operators did last and for whom, the newest first, with the time of day it happened. */
function LatestActs({
  language,
  recent,
  limit,
  more,
}: Readonly<{
  language: Language;
  recent: readonly OperatorRecent[];
  limit: number;
  more: (next: number) => void;
}>) {
  const t = useTranslator(language);
  const next = nextRecent(limit);
  return recent.length === 0 ? null : (
    <PagePart title={t("operatorActivity.recent.title")}>
      <List>
        {recent.map((act) => (
          <ListRow
            key={`${act.operatorId}-${act.at}-${act.action}-${act.questId ?? act.player ?? ""}`}
            language={language}
            title={handleOf(act.username, language)}
            facts={[actSays(act, language, t)]}
            figure={<ShortMoment iso={act.at} language={language} />}
          />
        ))}
      </List>
      {next === null || recent.length < limit ? null : (
        <Button onClick={() => more(next)}>{t("operatorActivity.viewMore")}</Button>
      )}
    </PagePart>
  );
}

/** When a message went out, and how many operators it reached. `whole` gives the time with its date. */
function useSentFacts(language: Language, whole = false) {
  const t = useTranslator(language);
  const At = whole ? Moment : ShortMoment;
  return ({ sentAt, recipients }: StaffBriefingView) => [
    <At key="at" iso={sentAt} language={language} />,
    t("briefing.told", { count: formatNumber(recipients, language) }),
  ];
}

/** A message that went to the operators, in both languages. */
export function SentMessage({
  language,
  message,
  close,
}: Readonly<{ language: Language; message: StaffBriefingView; close: () => void }>) {
  const facts = useSentFacts(language, true);
  return (
    <Drawer
      language={language}
      title={<bdi>{inLanguage(message, language).title}</bdi>}
      close={close}
      about={message.id}
    >
      <Facts facts={facts(message)} />
      <BothLanguages language={language} message={message} />
    </Drawer>
  );
}

/** The messages that went to the operators, the newest first. */
function SentMessages({
  language,
  messages,
}: Readonly<{ language: Language; messages: readonly StaffBriefingView[] }>) {
  const t = useTranslator(language);
  const facts = useSentFacts(language);
  const { editHref } = useDrawerAddress();
  return messages.length === 0 ? null : (
    <PagePart title={t("liveOps.messagesSent")}>
      <List>
        {messages.map((message) => (
          <ListRow
            key={message.id}
            language={language}
            icon="megaphone"
            title={inLanguage(message, language).title}
            href={editHref(message.id)}
            facts={facts(message)}
          />
        ))}
      </List>
    </PagePart>
  );
}

/** Under the team: what happened last, and what was written to everybody. */
export function TeamDay({
  language,
  today: { recent, briefings },
  limit,
  more,
}: Readonly<{
  language: Language;
  today: OperatorActivity;
  /** How many of the latest actions were asked for. */
  limit: number;
  more: (next: number) => void;
}>) {
  return recent.length === 0 && briefings.length === 0 ? null : (
    <Columns>
      <LatestActs language={language} recent={recent} limit={limit} more={more} />
      <SentMessages language={language} messages={briefings} />
    </Columns>
  );
}
