import type { MessageKey } from "@questify/shared";
import type { EventStatus } from "#src/lib/events.ts";
import type { MenuRow } from "#src/lib/menu-rows.ts";
import type { Membership } from "#src/lib/staff-api.ts";

/** The groups of an event's menu, in the order of its life. People learn places, so the order never changes. */
export const EVENT_GROUPS = {
  build: "studio.menu.build",
  invite: "studio.menu.invite",
  run: "studio.menu.run",
  rewards: "nav.rewards",
  reports: "studio.menu.reports",
} as const satisfies Readonly<Record<string, MessageKey>>;
export type EventGroup = keyof typeof EVENT_GROUPS;

/** What a page needs before it is listed, beside being a member of the event's team. */
export type EventPageNeed = "owner" | "invitations" | "bigScreen" | "codes" | "souvenirs";

export type EventPageRow = MenuRow<EventGroup> & Readonly<{ needs?: EventPageNeed }>;

/** Every page of one event. `dashboard-nav.test.ts` fails when a page has no row. */
export const EVENT_PAGES: readonly EventPageRow[] = [
  { slug: "", group: null, icon: "overview", label: "studio.menu.overview" },

  {
    slug: "details",
    group: "build",
    icon: "edit",
    label: "studio.menu.details",
    also: "name dates times place venue city time zone interests delete الاسم التاريخ الوقت المكان الموقع المدينة الاهتمامات حذف",
  },
  {
    slug: "features",
    group: "build",
    icon: "toggles",
    label: "studio.menu.features",
    needs: "owner",
    also: "switch on off add-on streak mini games shop تشغيل إيقاف إضافة سلسلة ألعاب",
  },
  {
    slug: "quests",
    group: "build",
    icon: "compass",
    label: "quests.title",
    also: "quest quiz task challenge category مهمة مهام اختبار تحد فئة",
  },
  {
    slug: "community",
    parent: "quests",
    label: "studio.menu.community",
    also: "together goal milestone هدف جماعي مرحلة",
  },
  {
    slug: "codes",
    parent: "quests",
    label: "studio.menu.codes",
    needs: "codes",
    also: "print poster طباعة ملصق",
  },
  {
    slug: "design",
    group: "build",
    icon: "palette",
    menu: "design.title",
    label: "design.look",
    also: "colour color logo cover style brand preview لون ألوان شعار غلاف نمط هوية معاينة",
  },
  {
    slug: "layout",
    parent: "design",
    label: "design.layout",
    also: "home order bar tabs screen layout الرئيسية ترتيب الشريط تصميم الشاشات",
  },
  {
    slug: "texts",
    parent: "design",
    label: "design.words",
    also: "rename label names currency points name تسمية أسماء إعادة تسمية النقاط",
  },
  {
    slug: "sessions",
    group: "build",
    icon: "calendar",
    label: "sessions.page.title",
    also: "session speaker schedule program جلسة متحدث برنامج مواعيد",
  },
  {
    slug: "maps",
    group: "build",
    icon: "map",
    label: "maps.page.title",
    also: "pin floor plan zone موقع مخطط منطقة",
  },
  {
    slug: "sponsors",
    group: "build",
    icon: "sponsor",
    label: "sponsors.page.title",
    also: "partner logo booth راع شريك جناح",
  },

  {
    slug: "joining",
    group: "invite",
    icon: "userPlus",
    menu: "studio.menu.invite",
    label: "studio.menu.joining",
    also: "share link join code guest list welcome registration مشاركة رابط رمز الانضمام المدعوين ترحيب تسجيل",
  },
  {
    slug: "invitations",
    parent: "joining",
    label: "studio.menu.invitations",
    needs: "invitations",
    also: "sms message campaign رسالة حملة",
  },

  {
    slug: "control",
    group: "run",
    icon: "sliders",
    label: "control.link",
    also: "live online now pause مباشر الآن إيقاف",
  },
  {
    slug: "inbox",
    group: "run",
    icon: "inbox",
    menu: "inbox.title",
    label: "studio.list.all",
    tabOnly: true,
    also: "waiting بانتظارك",
  },
  {
    slug: "help",
    parent: "inbox",
    label: "studio.menu.support",
    also: "ticket request question problem support طلب سؤال مشكلة دعم",
  },
  {
    slug: "flags",
    parent: "inbox",
    label: "studio.menu.flagged",
    also: "cheat abuse case hold غش إساءة حالة تعليق",
  },
  {
    slug: "submissions",
    parent: "inbox",
    label: "submissions.link",
    also: "photo answer review approve صورة مراجعة قبول",
  },
  {
    slug: "players",
    group: "run",
    icon: "users",
    label: "studio.menu.players",
    also: "ban block join request participant attendee حظر طلب انضمام مشارك حضور",
  },
  {
    slug: "awards",
    parent: "players",
    label: "liveOps.given",
    also: "give award manual bonus منح يدوي مكافأة",
  },
  {
    slug: "players",
    view: "excluded",
    parent: "players",
    label: "studio.menu.notRanked",
    also: "exclude ranking staff استبعاد ترتيب",
  },
  {
    slug: "announcements",
    group: "run",
    icon: "megaphone",
    label: "announcements.page.title",
    also: "message push notification رسالة إشعار تنبيه",
  },
  {
    slug: "operators",
    group: "run",
    icon: "tools",
    menu: "studio.menu.onSite",
    label: "operators.link",
    also: "staff crew team helper فريق مشغل",
  },
  {
    slug: "devices",
    parent: "operators",
    label: "devices.link",
    also: "kiosk station tablet pair كشك محطة ربط",
  },
  {
    slug: "big-screen",
    parent: "operators",
    label: "bigScreen.link",
    needs: "bigScreen",
    also: "tv projector scene finale countdown شاشة مشهد ختام عد تنازلي",
  },

  {
    slug: "rewards",
    group: "rewards",
    icon: "gift",
    menu: "rewards.title",
    label: "nav.rewards",
    also: "stock prize desk shop price مخزون مكتب الجوائز متجر سعر",
  },
  {
    slug: "souvenirs",
    parent: "rewards",
    label: "studio.menu.souvenirs",
    needs: "souvenirs",
    also: "souvenir keepsake تذكار",
  },
  {
    slug: "prizes",
    group: "rewards",
    icon: "trophy",
    label: "prizes.link",
    also: "winner confirm reveal rank rules فائز تأكيد إعلان مركز قواعد",
  },
  {
    slug: "boosts",
    group: "rewards",
    icon: "bolt",
    label: "boosts.page.title",
    also: "boost multiplier مضاعفة",
  },

  {
    slug: "analytics",
    group: "reports",
    icon: "chart",
    label: "analytics.link",
    also: "numbers statistics figures أرقام إحصاءات",
  },
  {
    slug: "analytics/report",
    parent: "analytics",
    label: "studio.menu.report",
    also: "pdf export print summary تصدير طباعة ملخص",
  },
  {
    slug: "change-sets",
    group: "reports",
    icon: "clock",
    label: "studio.menu.history",
    also: "changes log who changed تغييرات سجل",
  },

  { slug: "setup", parent: "", away: "search", label: "setup.title", also: "wizard steps خطوات" },
  { slug: "preview", parent: "design", away: "address", label: "preview.title" },
];

/** What decides which rows a person gets. Each stays false until it is known, so a link never opens a refusal. */
export type EventPageGates = Readonly<Record<EventPageNeed, boolean>>;

/**
 * What the server keeps from a Questify admin who visits the event (ADR-407): its souvenirs and invitations, and from one
 * who only looks also the printed codes, which pay points (ADR-524).
 */
export function visitGates(
  { support }: Pick<Membership, "support">,
  eventId: string,
): Pick<EventPageGates, "codes" | "souvenirs" | "invitations"> {
  const member = support === undefined;
  const looks = support?.some((grant) => grant.eventId === eventId && grant.kind === "view");
  return { souvenirs: member, invitations: member, codes: looks !== true };
}

/** The rows this person may open. The server decides again on every one of them. */
export const pagesFor = (gates: EventPageGates): readonly EventPageRow[] =>
  EVENT_PAGES.filter((row) => row.needs === undefined || gates[row.needs]);

/** The groups that stand open before the person has opened or closed any: what matters at this point of the event. */
export const OPEN_GROUPS: Readonly<Record<EventStatus, readonly EventGroup[]>> = {
  draft: ["build", "invite", "rewards"],
  scheduled: ["build", "invite", "rewards"],
  live: ["run"],
  ended: ["rewards", "reports"],
  archived: ["rewards", "reports"],
};

const EVENT_PATH = /^\/organizers\/[^/]+\/events\/([^/]+)(?:\/(.+?))?\/?$/;

/**
 * Where a dashboard path points inside an organizer: the event's id and the event page's whole path after it ("" for
 * its overview, `analytics/report`), or null outside an event (the events list, a new event, the team).
 */
export function eventPlaceIn(path: string): Readonly<{ eventId: string; slug: string }> | null {
  const match = EVENT_PATH.exec(path);
  const eventId = match?.[1];
  if (eventId === undefined || eventId === "new") {
    return null;
  }
  return { eventId, slug: match?.[2] ?? "" };
}
