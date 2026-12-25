import type { Language, OrganizerAlertType } from "@questify/shared";
import { mail, type Half, type MailContent } from "#src/auth/email/shell";

type Wording = Readonly<Record<Language, Readonly<{ subject: string; says: string }>>>;

/**
 * What each alert says (T-503, FR-1727, ADR-360), naming nothing but the kind of thing that happened. No event name,
 * amount, code, player or ticket text: the email goes outside the Kingdom, and the dashboard link it carries shows the
 * detail to someone who is signed in.
 */
const WORDING: Readonly<Record<OrganizerAlertType, Wording>> = {
  activated: {
    ar: { subject: "تفعيل فعالية", says: "فعّلنا إحدى فعالياتك." },
    en: { subject: "An event was activated", says: "One of your events was activated." },
  },
  stock_low: {
    ar: {
      subject: "المخزون على وشك النفاد",
      says: "اقترب مخزون إحدى جوائزك أو هدايا المهام من النفاد.",
    },
    en: {
      subject: "Stock is running low",
      says: "The stock of one of your rewards or quest items is running low.",
    },
  },
  codes_low: {
    ar: {
      subject: "الرموز على وشك النفاد",
      says: "اقتربت الرموز المتاحة لإحدى جوائزك الرقمية من النفاد.",
    },
    en: {
      subject: "Codes are running low",
      says: "The available codes of one of your digital rewards are running low.",
    },
  },
  new_flags: {
    ar: {
      subject: "حالات جديدة تنتظر المراجعة",
      says: "توجد حالات جديدة تنتظر المراجعة في إحدى فعالياتك.",
    },
    en: {
      subject: "New cases to review",
      says: "New cases are waiting for review in one of your events.",
    },
  },
  content_unpublished: {
    ar: { subject: "إلغاء نشر محتوى", says: "أُلغي نشر محتوى في إحدى فعالياتك." },
    en: {
      subject: "Content was unpublished",
      says: "Some content in one of your events was unpublished.",
    },
  },
  support_access: {
    ar: {
      subject: "اطّلع فريق الدعم على فعاليتك",
      says: "اطّلع فريق دعم Questify على طلبات المساعدة في إحدى فعالياتك.",
    },
    en: {
      subject: "Support looked at your event",
      says: "Questify support looked at the help requests of one of your events.",
    },
  },
  size_limit: {
    ar: {
      subject: "حد اللاعبين",
      says: "اقترب عدد اللاعبين في إحدى فعالياتك من الحد المسموح أو بلغه.",
    },
    en: {
      subject: "Player limit",
      says: "The number of players in one of your events is near its limit or has reached it.",
    },
  },
};

const LINKS = {
  ar: { open: "فتح لوحة التحكم", settings: "إعدادات التنبيهات" },
  en: { open: "Open the dashboard", settings: "Alert settings" },
} as const;

export type AlertLinks = Readonly<{ origin: string; organizerId: string; eventId: string | null }>;

/** The alert email for one type, with the dashboard link to the event (or the organizer) and to the alert settings. */
export function organizerAlertEmail(type: OrganizerAlertType, links: AlertLinks): MailContent {
  const eventPath = links.eventId === null ? "" : `/events/${links.eventId}`;
  const half = (language: Language): Half => {
    const { subject, says } = WORDING[type][language];
    const page = `${links.origin}/${language}/organizers/${links.organizerId}`;
    return {
      subject,
      lines: [says],
      action: { label: LINKS[language].open, url: `${page}${eventPath}` },
      second: { label: LINKS[language].settings, url: `${page}/team?view=alerts` },
    };
  };
  return mail({ ar: half("ar"), en: half("en") });
}
