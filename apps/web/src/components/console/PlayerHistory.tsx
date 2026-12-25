import {
  formatNumber,
  isDataRequestReason,
  type DataRequestReason,
  type Language,
  type LegalRequest,
  type MessageKey,
  type PlayerRecord,
} from "@questify/shared";
import type { ReactNode } from "react";
import { Stamp } from "#src/components/console/Days.tsx";
import { Renamed } from "#src/components/console/History.tsx";
import { Part } from "#src/components/console/Parts.tsx";
import { nameIn } from "#src/lib/console.ts";
import { dayOf } from "#src/lib/console-organizers.ts";
import { codeLabel } from "#src/lib/console-players.ts";
import { translatorFor, type Translate } from "#src/lib/language.ts";
import { Badge, Muted } from "#src/ui/Feedback.tsx";
import { List, ListRow } from "#src/ui/ListRow.tsx";
import { StateView } from "#src/ui/StateView.tsx";

type Props = Readonly<{ language: Language; record: PlayerRecord }>;

/** Why an admin exported or deleted somebody's data. */
export const DATA_REASON = {
  legal_request: "console.player.legal.reason.legalRequest",
  player_request: "console.player.legal.reason.playerRequest",
} as const satisfies Record<DataRequestReason, MessageKey>;

/** A part of the record that is left out when there is nothing in it. `clock` says whose clock its rows go by. */
function Rows({
  language,
  title,
  clock = false,
  children,
}: Readonly<{
  language: Language;
  title: string;
  clock?: boolean;
  children: readonly ReactNode[];
}>) {
  return children.length === 0 ? null : (
    <Part
      title={title}
      count={formatNumber(children.length, language)}
      action={clock ? <Muted as="span">{translatorFor(language)("hq.clock")}</Muted> : undefined}
    >
      <List>{children}</List>
    </Part>
  );
}

/** The events they joined, the newest first, with the points each brought. */
export function PlayerEvents({ language, record: { events } }: Props) {
  const t = translatorFor(language);
  if (events.length === 0) {
    return <StateView art="guide-sleep" title={t("console.player.noEvents")} />;
  }
  return (
    <List label={t("console.player.events")}>
      {events.map((one) => (
        <ListRow
          key={one.eventId}
          language={language}
          title={nameIn(one.event, language)}
          href={`/${language}/console/events/${one.eventId}`}
          state={
            <>
              {one.status === "active" ? null : (
                <Badge tone={one.status === "banned" ? "danger" : "neutral"}>
                  {codeLabel(t, "console.player.enrollment", one.status)}
                </Badge>
              )}
              {one.excluded ? <Badge tone="danger">{t("console.player.excluded")}</Badge> : null}
            </>
          }
          facts={[
            one.organizer,
            t("console.players.joined", { date: dayOf(one.joinedAt, language) }),
          ]}
          figure={t("console.player.ledger.points", { points: formatNumber(one.score, language) })}
        />
      ))}
    </List>
  );
}

const CASE_TONE = { open: "warning", confirmed: "danger" } as const;

/** What the checks or other players raised about them: the cases of their events, and the reports. */
function Concerns({ language, record }: Props) {
  const t = translatorFor(language);
  const eventName = (id: string) =>
    nameIn(
      record.events.find((one) => one.eventId === id)?.event ?? { ar: null, en: null },
      language,
    );
  return (
    <>
      <Rows clock language={language} title={t("console.player.flags")}>
        {record.flags.map((flag) => (
          <ListRow
            key={flag.id}
            language={language}
            title={codeLabel(t, "console.player.flag", flag.kind)}
            state={
              <Badge
                tone={
                  Object.hasOwn(CASE_TONE, flag.status)
                    ? CASE_TONE[flag.status as keyof typeof CASE_TONE]
                    : "neutral"
                }
              >
                {codeLabel(t, "console.player.flag", flag.status)}
              </Badge>
            }
            facts={[eventName(flag.eventId)]}
            figure={<Stamp language={language} at={flag.raisedAt} />}
          />
        ))}
      </Rows>
      <Rows language={language} title={t("console.player.reports")}>
        {record.reports.map((report) => (
          <ListRow
            key={report.eventId}
            language={language}
            title={eventName(report.eventId)}
            facts={[
              t("operator.total", { count: formatNumber(report.total, language) }),
              report.open === 0
                ? null
                : t("tickets.open", { count: formatNumber(report.open, language) }),
            ]}
          />
        ))}
      </Rows>
    </>
  );
}

/** What the Questify team did with the account: the action, why, and by whom. */
function Actions({ language, record }: Props) {
  const t = translatorFor(language);
  return (
    <Rows clock language={language} title={t("console.player.actions")}>
      {record.actions.map((action) => (
        <ListRow
          key={action.id}
          language={language}
          title={
            action.kind === "give_back_contact"
              ? t("hq.player.action.giveBackContact")
              : codeLabel(t, "console.player.action", action.kind)
          }
          facts={[
            action.fromUsername === null || action.toUsername === null ? null : (
              <Renamed
                language={language}
                from={`@${action.fromUsername}`}
                to={`@${action.toUsername}`}
              />
            ),
            codeLabel(t, "console.player.reason", action.reasonCode),
            action.by,
          ]}
          figure={<Stamp language={language} at={action.at} />}
          quote={action.note ?? undefined}
        />
      ))}
    </Rows>
  );
}

/** Who asked for a data download or a deletion, when it was not an admin on a case. */
function sourceOf(t: Translate, entry: LegalRequest): string | null {
  if (entry.source === "player") {
    return t("console.player.legal.history.player");
  }
  return entry.source === "reapply" ? t("console.player.legal.history.reapply") : null;
}

/** Every download and deletion of the player's data, newest first; shown for a deleted account too. */
export function DataRequests({
  language,
  entries,
}: Readonly<{ language: Language; entries: readonly LegalRequest[] }>) {
  const t = translatorFor(language);
  return (
    <Rows clock language={language} title={t("console.player.legal.history")}>
      {entries.map((entry) => (
        <ListRow
          key={`${entry.at} ${entry.action}`}
          language={language}
          title={t(
            entry.action === "player.delete"
              ? "console.player.legal.history.delete"
              : "console.player.legal.history.export",
          )}
          facts={[
            isDataRequestReason(entry.reasonCode) ? t(DATA_REASON[entry.reasonCode]) : null,
            sourceOf(t, entry),
            entry.reference === null ? null : (
              <>
                {t("console.player.legal.history.case")} <bdi dir="ltr">{entry.reference}</bdi>
              </>
            ),
            entry.by,
          ]}
          figure={<Stamp language={language} at={entry.at} />}
        />
      ))}
    </Rows>
  );
}

/** What was raised about the player and what the team did; every part that has nothing in it is left out. */
export function PlayerHistory({ language, record }: Props) {
  return (
    <>
      <Concerns language={language} record={record} />
      <Actions language={language} record={record} />
      <DataRequests language={language} entries={record.legalRequests} />
    </>
  );
}
