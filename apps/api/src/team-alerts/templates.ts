import {
  DEFAULT_TERMS,
  MESSAGES,
  createTranslator,
  wordParams,
  type Language,
  type ReportKind,
  type ReportReason,
} from "@questify/shared";
import {
  line,
  mail,
  type Half,
  type Item,
  type Line,
  type MailContent,
} from "#src/auth/email/shell";
import { riyadhTime } from "#src/auth/email/words";

/** One line of the digest, as `team_alert_claim` answers it: ids, names, counts and codes, never personal data. */
export type AlertLine =
  | Readonly<{
      kind: "urgent_report";
      targetKind: ReportKind;
      targetId: string;
      reports: number;
      reasons: readonly ReportReason[];
      dueAt: string;
      event: Readonly<{ ar?: string; en?: string }> | null;
      organizer: string | null;
    }>
  | Readonly<{ kind: "email_change_dispute"; organizerId: string; organizer: string | null }>;

/** At most this many alerts are written out in one digest; the rest are counted. */
export const DIGEST_LINES = 20;

const translate = createTranslator(MESSAGES);

/** The digest's own words; the kinds, the reasons and the due time are the console's. */
const WORDS = {
  ar: {
    subject: (count: number) => `تنبيهات عاجلة للفريق: ${count}`,
    disputed: "اعتراض على تغيير بريد الدخول",
    more: (count: number) => `تنبيهات أخرى: ${count}`,
    all: "كل البلاغات",
    riyadh: " بتوقيت الرياض",
    comma: "، ",
  },
  en: {
    subject: (count: number) => `Questify team alerts: ${count}`,
    disputed: "Sign-in email change disputed",
    more: (count: number) => `More alerts: ${count}`,
    all: "All reports",
    riyadh: ", Riyadh time",
    comma: ", ",
  },
} as const;

type Input = Readonly<{ origin: string; now: Date }>;

/** "Due in 35 min" or "Overdue by 2 h", as the console's queue says it. */
function dueWords(due: Date, now: Date, language: Language): string {
  const minutes = Math.round((due.getTime() - now.getTime()) / 60_000);
  const size = Math.abs(minutes);
  const time =
    size >= 120
      ? translate("console.reports.hours", language, { count: Math.round(size / 60) })
      : translate("console.reports.minutes", language, { count: size });
  return translate(minutes < 0 ? "console.reports.overdueBy" : "console.reports.dueIn", language, {
    time,
  });
}

/** The event and the organizer, each when there is one: names their owners wrote, so values and never our words. */
function whose(event: string | undefined, organizer: string | null): Line[] {
  if (event !== undefined && organizer !== null) return [line`${event} · ${organizer}`];
  const name = event ?? organizer;
  return name === null ? [] : [line`${name}`];
}

function itemOf(alert: AlertLine, input: Input, language: Language): Item {
  const words = WORDS[language];
  const console = `${input.origin}/${language}/console`;
  if (alert.kind === "email_change_dispute") {
    return {
      title: words.disputed,
      lines: whose(undefined, alert.organizer),
      url: `${console}/organizers/${alert.organizerId}`,
    };
  }
  const kind = translate(
    `reports.kind.${alert.targetKind}`,
    language,
    wordParams(DEFAULT_TERMS, language),
  );
  const count = translate("console.reports.count", language, { count: alert.reports });
  const reasons = alert.reasons.map((reason) => translate(`reports.reason.${reason}`, language));
  const due = new Date(alert.dueAt);
  const other = language === "ar" ? "en" : "ar";
  return {
    title: `${kind} · ${count}`,
    lines: [
      reasons.join(words.comma),
      ...whose(alert.event?.[language] ?? alert.event?.[other], alert.organizer),
      line`${dueWords(due, input.now, language)} · ${riyadhTime(due, language)}${words.riyadh}`,
    ],
    url: `${console}/reports/${alert.targetKind}/${alert.targetId}`,
  };
}

/**
 * The team's digest (T-701b, ADR-494) in the console's own words: up to 20 alerts, each with the page that handles it
 * in the reader's language, then how many more there are. It names events, organizers, kinds, counts, reasons and due
 * times; never a reporter, a note, reported text or a username.
 */
export function teamAlertDigest(alerts: readonly AlertLine[], input: Input): MailContent {
  const shown = alerts.slice(0, DIGEST_LINES);
  const more = alerts.length - shown.length;
  const half = (language: Language): Half => {
    const words = WORDS[language];
    return {
      subject: words.subject(alerts.length),
      items: shown.map((alert) => itemOf(alert, input, language)),
      action: { label: words.all, url: `${input.origin}/${language}/console/reports` },
      notes: more > 0 ? [words.more(more)] : [],
    };
  };
  return mail({ ar: half("ar"), en: half("en") });
}
