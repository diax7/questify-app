import type { ConsoleOverview, MessageKey } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { MenuRow, Waits } from "#src/lib/menu-rows.ts";

/** The groups of the console's menu: what waits today first, how the platform itself is doing last. */
export const CONSOLE_GROUPS = {
  today: "hq.group.today",
  organizers: "hq.group.organizers",
  players: "hq.group.players",
  app: "hq.group.app",
  texts: "hq.group.texts",
  system: "hq.group.system",
} as const satisfies Readonly<Record<string, MessageKey>>;
export type ConsoleGroup = keyof typeof CONSOLE_GROUPS;

/**
 * Every page of the console, named as the folders in `app/[lang]/console` are. A page about one thing (a player, a
 * ticket) is a row that only its address opens; it lights the link it belongs to. `console-nav.test.ts` fails when a
 * page has no row.
 */
export const CONSOLE_PAGES: readonly MenuRow<ConsoleGroup>[] = [
  {
    slug: "",
    group: "today",
    icon: "overview",
    label: "studio.menu.overview",
    also: "today start home waiting live اليوم البداية الرئيسية بانتظارك",
  },
  {
    slug: "activation",
    group: "today",
    icon: "inbox",
    menu: "console.queue",
    label: "events.title",
    tabOnly: true,
    also: "approve reject limit open event review موافقة رفض حد فتح مراجعة",
  },
  {
    slug: "activation",
    view: "addons",
    parent: "activation",
    label: "hq.tab.addons",
    also: "add-on feature unlock allow إضافة ميزة فتح سماح",
  },
  {
    slug: "readiness",
    group: "today",
    icon: "check",
    label: "console.readiness.title",
    also: "checklist ready missing soon قائمة جاهزة ناقص قريبا",
  },
  {
    slug: "invitations",
    group: "today",
    icon: "userPlus",
    label: "console.invCampaign.title",
    also: "sms message campaign رسالة رسائل حملة",
  },
  {
    slug: "invitations/[campaignId]",
    parent: "invitations",
    away: "address",
    label: "console.invCampaign.title",
  },

  {
    slug: "organizers",
    group: "organizers",
    icon: "office",
    label: "console.organizers.title",
    also: "company owner team suspend support شركة مالك فريق إيقاف دعم منظم",
  },
  {
    slug: "organizers/[organizerId]",
    parent: "organizers",
    away: "address",
    label: "console.organizers.title",
  },
  { slug: "events/[eventId]", parent: "organizers", away: "address", label: "events.title" },
  {
    slug: "usage",
    group: "organizers",
    icon: "chart",
    menu: "console.usage.title",
    label: "events.title",
    tabOnly: true,
    also: "counts figures statistics أعداد أرقام إحصاءات",
  },
  {
    slug: "feature-usage",
    parent: "usage",
    label: "hq.tab.features",
    also: "adoption used مستخدمة",
  },

  {
    slug: "players",
    group: "players",
    icon: "users",
    label: "console.players.title",
    also: "player username phone email ban find لاعب اسم جوال بريد حظر بحث",
  },
  {
    slug: "players/[playerId]",
    parent: "players",
    away: "address",
    label: "console.players.title",
  },
  {
    slug: "reports",
    group: "players",
    icon: "alert",
    label: "console.reports.title",
    also: "moderation content offensive takedown محتوى مسيء إخفاء",
  },
  {
    slug: "reports/[kind]/[targetId]",
    parent: "reports",
    away: "address",
    label: "console.reports.title",
  },
  {
    slug: "flags",
    group: "players",
    icon: "flag",
    label: "hq.queue.flags",
    also: "flag anti-cheat abuse fraud إشارة غش إساءة احتيال",
  },
  {
    slug: "tickets",
    group: "players",
    icon: "ticket",
    label: "console.tickets.title",
    also: "ticket support question problem تذكرة دعم سؤال مشكلة",
  },
  {
    slug: "tickets/[ticketId]",
    parent: "tickets",
    away: "address",
    label: "console.tickets.title",
  },
  {
    slug: "word-lists",
    group: "players",
    icon: "blocked",
    menu: "hq.tab.words",
    label: "hq.tab.blocked",
    also: "word list banned offensive username retired قائمة ممنوعة مسيئة أسماء",
  },
  {
    slug: "name-allow",
    parent: "word-lists",
    label: "hq.tab.allowed",
    also: "allow full name سماح الاسم الكامل",
  },

  {
    slug: "content",
    group: "app",
    icon: "calendar",
    label: "console.content.title",
    also: "daily challenge word question schedule يومي تحدي كلمة سؤال جدول",
  },
  {
    slug: "questify",
    group: "app",
    icon: "compass",
    label: "console.questify.title",
    also: "campaign quest حملة مهمة",
  },
  {
    slug: "seasons",
    group: "app",
    icon: "sun",
    label: "console.seasons.title",
    also: "leaderboard month top لوحة شهر الأوائل",
  },
  {
    slug: "home",
    group: "app",
    icon: "layout",
    label: "console.home.title",
    also: "layout order banner block ترتيب لافتة",
  },
  {
    slug: "intro",
    group: "app",
    icon: "star",
    label: "console.intro.title",
    also: "onboarding welcome first open ترحيب أول",
  },
  {
    slug: "catalog",
    group: "app",
    icon: "award",
    label: "console.catalog.title",
    also: "template achievement level xp item shop amount قالب إنجاز مستوى عنصر متجر خبرة",
  },

  {
    slug: "translations",
    group: "texts",
    icon: "globe",
    label: "console.translations.title",
    also: "translation wording label ترجمة تسمية عبارة",
  },
  {
    slug: "messages",
    group: "texts",
    icon: "mail",
    label: "console.messages.title",
    also: "template sms push notification support قالب إشعار رسالة دعم",
  },
  {
    slug: "legal",
    group: "texts",
    icon: "file",
    label: "console.legal.title",
    also: "terms privacy policy faq article شروط خصوصية سياسة سؤال مقال",
  },

  {
    slug: "health",
    group: "system",
    icon: "heart",
    label: "console.health.title",
    also: "status down queue error sms delivery أعطال عطل خطأ الإرسال",
  },
  {
    slug: "numbers",
    parent: "health",
    label: "hq.tab.numbers",
    also: "platform totals statistics growth المنصة إجمالي إحصاءات نمو",
  },
  {
    slug: "switches",
    group: "system",
    icon: "sliders",
    label: "console.switches.title",
    also: "switch feature maintenance limit notice on off مفتاح ميزة صيانة حد تشغيل إيقاف",
  },
  {
    slug: "admins",
    group: "system",
    icon: "shield",
    label: "console.admins.title",
    also: "admin session sign out مشرف جلسة خروج",
  },
  {
    slug: "activity",
    group: "system",
    icon: "clock",
    label: "hq.log",
    also: "audit history actions who تدقيق إجراءات من",
  },
  {
    slug: "review-demo",
    group: "system",
    icon: "eye",
    label: "console.reviewDemo.title",
    also: "apple store reviewer متجر مراجع",
  },
];

/** The open page's row for the console path after `/{lang}/console`: `/players/4f…` is `players/[playerId]`. */
export function consolePageAt(path: string): string {
  const open = path.replace(/^\/|\/$/g, "").split("/");
  const row = CONSOLE_PAGES.find(({ slug }) => {
    const parts = slug.split("/");
    return (
      parts.length === open.length &&
      parts.every((part, at) => part.startsWith("[") || part === open[at])
    );
  });
  return row?.slug ?? open.join("/");
}

/** Where each queue of the overview is worked through, after `/console/`. */
export const QUEUE_PLACES: Readonly<Record<keyof ConsoleOverview["queues"], string>> = {
  activation: "activation",
  features: "activation?view=addons",
  readiness: "readiness",
  invitations: "invitations",
  reports: "reports",
  flags: "flags",
  tickets: "tickets",
  content: "content",
};

/**
 * How many things wait on each console page, from the body of `GET /v1/admin/overview`. It takes the numbers it knows
 * and leaves the rest, so an answer that gains a queue, or loses one, never empties the menu.
 */
export function consoleWaits(body: unknown): Waits {
  const queues = isRecord(body) && isRecord(body["queues"]) ? body["queues"] : {};
  return Object.fromEntries(
    Object.entries(QUEUE_PLACES).flatMap(([queue, place]) => {
      const asked = queues[queue];
      const count = isRecord(asked) ? asked["count"] : undefined;
      return typeof count === "number" && count > 0 ? [[place, Math.floor(count)]] : [];
    }),
  );
}
