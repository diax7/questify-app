import {
  LAYOUT_ORGANIZER,
  consolePage,
  counted,
  titled,
  type LayoutPage,
} from "#e2e/pages/shape.ts";

/**
 * The name of the run's organizer (createEvent): a row of the activation queue has it, because the owner asks for
 * activation while the event is still a draft (startAndFill).
 */
const QUEUED: LayoutPage["ready"] = { en: LAYOUT_ORGANIZER, ar: LAYOUT_ORGANIZER };
/** The run's event, in the reader's language. */
const EVENT_NAME: LayoutPage["ready"] = { en: "Layout Fest", ar: "مهرجان التخطيط" };

/** One tab of a console page, opened by its address. */
const consoleTab = (
  page: string,
  tab: string,
  name: string,
  ready: LayoutPage["ready"],
): LayoutPage => ({ name: `console-${name}`, path: () => `/console/${page}?tab=${tab}`, ready });

/** The Questify console, read as its admin. */
export const CONSOLE_PAGES: readonly LayoutPage[] = [
  { name: "console", path: () => "/console", ready: titled("hq.recent") },
  { name: "console-activation", path: () => "/console/activation", ready: QUEUED },
  {
    name: "console-add-ons",
    path: () => "/console/activation?view=addons",
    ready: titled("hq.queue.features"),
  },
  // Whose clock the times are stands beside the first day: the run's own admin has always done something.
  consolePage("activity", "hq.log", titled("hq.clock")),
  // A row per admin account: the run's own `make-admin` call (startAndFill) provides the one, signed in once.
  consolePage("admins", "console.admins.title", titled("console.admins.sessions")),
  // The first tab lists the achievements; what one of them counts is drawn from its row.
  consolePage(
    "catalog",
    "console.catalog.title",
    titled("console.catalog.achievements.metric.events"),
  ),
  // A week without a challenge has the button: the schedule reaches further than any seed.
  consolePage("content", "console.content.title", titled("console.daily.setChallenge")),
  consoleTab("content", "words", "daily-words", titled("hq.daily.date")),
  {
    name: "console-event",
    path: (ids) => `/console/events/${ids.eventId}`,
    ready: EVENT_NAME,
  },
  consolePage("health", "console.health.title", titled("console.health.tile.database")),
  consolePage("intro", "console.intro.title", titled("onboarding.card1.title")),
  // A row of the home page: the name of its list is read out, not shown.
  consolePage("home", "console.home.title", titled("questifyHome.block.notices")),
  consolePage("legal", "console.legal.title", titled("console.legal.players")),
  // The articles or the picture that says there are none: other checks may have written one, so the title is the wait.
  consoleTab("legal", "faq", "help", titled("console.legal.title")),
  // As above, for the pushes sent before.
  consolePage("messages", "console.messages.title"),
  consoleTab("messages", "contact", "contact", titled("hq.contact.alerts")),
  // The run's own request (startAndFill) is named after its event.
  consolePage("invitations", "console.invCampaign.title", EVENT_NAME),
  consolePage("numbers", "console.numbers.title", titled("console.numbers.group.organizers")),
  // By name, a page at a time: the run's own may stand on a later one, so the title is the wait.
  consolePage("organizers", "console.organizers.title"),
  {
    name: "console-organizer",
    path: (ids) => `/console/organizers/${ids.organizerId}`,
    ready: EVENT_NAME,
  },
  // A search form: it loads nothing, so the title is the whole wait.
  consolePage("players", "console.players.title"),
  consolePage("switches", "console.switches.title", titled("console.switches.feature.agenda")),
  consoleTab("switches", "numbers", "tuning", titled("console.switches.number.readinessDays")),
  consoleTab("switches", "notices", "maintenance", titled("hq.settings.everywhere")),
  // No word is shown or loaded before a search.
  consolePage("word-lists", "console.wordLists.title"),
  // Its first word, from the list every server starts with.
  consolePage("name-allow", "console.nameAllow.title", { en: "anush", ar: "anush" }),
  // The run reports nobody, other checks may: rows or the picture that says there are none.
  consolePage("reports", "console.reports.title"),
  // Made and closed by its own check: whichever of the two it shows, the title is the wait.
  consolePage("review-demo", "console.reviewDemo.title"),
  // A row for the run's event, whose one case is open (startAndFill).
  consolePage("flags", "hq.queue.flags", EVENT_NAME),
  {
    name: "console-player",
    path: (ids) => `/console/players/${ids.playerId}?tab=points`,
    // The points record's own read finishes after the record: its empty line shows only then. The run's player
    // (`help_*`, startAndFill) has no points, so it is the empty line and not rows; give them points and this changes.
    ready: titled("console.player.ledger.none"),
  },
  {
    name: "console-invitation",
    path: (ids) => `/console/invitations/${ids.campaignId}`,
    // How many invitations it asks for stands over the decision, and only the loaded request has it.
    ready: titled("hq.invitation.askedFor"),
  },
  consolePage("questify", "console.questify.title", titled("console.questify.alwaysOn")),
  // A count line ("Needed: 3") exists only inside an event's card. The run's event is listed (scheduled, starts
  // tomorrow: startAndFill checks it), so a card is there whatever else the shared database holds.
  consolePage("readiness", "console.readiness.title", counted("readiness.count.blocking")),
  consolePage("seasons", "console.seasons.title", titled("console.seasons.players")),
  // A row per ticket, with its event's name: the escalated question that startAndFill sends provides it.
  consolePage("tickets", "console.tickets.title", EVENT_NAME),
  // The name of a screen, which only the loaded list brings: on a phone its filters are inside one closed choice.
  consolePage("translations", "console.translations.title", titled("about.title")),
  // A column of the table, which is only there with an organizer in it: the run's own (createEvent) is one.
  consolePage("usage", "console.usage.title", titled("console.usage.invitations")),
  consolePage("feature-usage", "console.featureUsage.title", titled("console.usage.events")),
  {
    name: "console-ticket",
    path: (ids) => `/console/tickets/${ids.ticketId}`,
    // What the event's team wrote when it passed the request on is drawn from the loaded request (startAndFill escalates it).
    ready: titled("hq.ticket.fromTeam"),
  },
];
