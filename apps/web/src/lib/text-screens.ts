import type { Language, MatrixRow, MessageKey } from "@questify/shared";
import type { Place } from "#src/lib/console-texts.ts";
import type { Translate } from "#src/lib/language.ts";

/** A screen by the text the product writes over it, and how the keys of the texts on it begin. */
type Screens = Readonly<Partial<Record<MessageKey, readonly string[]>>>;

const APP: Screens = {
  "about.title": ["about.", "me.version"],
  "account.title": ["account.", "addEmail.", "me.privacySection", "me.signInSection"],
  "achievements.title": ["achievements."],
  "agenda.title": ["agenda."],
  "announcements.title": ["announcements."],
  "ban.title": ["ban."],
  "block.list": ["block."],
  "community.title": ["community."],
  "daily.challenge.title": ["daily.challenge.", "me.challengeWeek", "me.nextChallenge"],
  "daily.word.title": ["daily.word.", "me.nextWord", "me.wordWeek"],
  "dataExport.title": ["dataExport.", "me.fileHolds"],
  "deletion.title": ["deletion."],
  "eventHistory.title": ["eventHistory."],
  "eventHome.info": ["customPage.", "eventInfo."],
  "explore.ranking.title": ["explore.ranking."],
  "goal.title": ["goal."],
  "help.title": [
    "contact.",
    "faq.",
    "help.",
    "me.eventTeam",
    "me.helpOther",
    "me.newReply",
    "me.requestsClosed",
  ],
  "history.title": ["activity.", "history."],
  "interests.title": ["interests."],
  "invitePage.title": ["invitePage."],
  "joinScan.title": ["joinScan."],
  "locker.title": ["avatar.", "locker.", "me.wear"],
  "marketing.title": ["marketing."],
  "myDevices.title": ["me.device", "myDevices."],
  "myQr.title": ["myQr."],
  "nav.explore": ["explore.", "forYou.", "me.inCity", "me.moreEvents"],
  "nav.home": [
    "cheers.",
    "event.",
    "eventHome.",
    "eventPill.",
    "happening.",
    "home.",
    "invitations.",
    "live.",
    "me.leave",
    "town.",
  ],
  "nav.journey": ["journey.", "level.", "me.levels", "me.reached", "me.toGo"],
  "nav.map": ["maps.", "mapsView.", "places."],
  "nav.profile": [
    "me.nameFrom",
    "me.signOutFailed",
    "me.stamps",
    "profile.",
    "settings.",
    "signOut.",
  ],
  "nav.quests": [
    "completion.",
    "moment.",
    "play.",
    "quest.",
    "quests.",
    "questsTab.",
    "rating.",
    "trail.",
  ],
  "nav.ranking": ["board.", "ranking."],
  "nav.rewards": [
    "heldPrizes.",
    "market.",
    "prizes.",
    "rewards.",
    "shop.",
    "shopWindow.",
    "souk.",
    "win.",
  ],
  "nav.scan": ["me.camera", "me.light", "scanner."],
  "notifications.title": ["notifications.", "push."],
  "onboarding.replay": ["arrival.pause", "arrival.play", "onboarding."],
  "passport.title": ["passport."],
  "photoWall.title": ["photoWall."],
  "poll.live": ["poll."],
  "pushSettings.title": ["me.onThisDevice", "pushSettings.", "pushTopic"],
  "questifyQuests.title": ["me.oneLeft", "questifyQuests."],
  "quests.type.game": ["games.", "image.", "play.game."],
  "quests.type.location": ["location."],
  "quests.type.meet": ["meet."],
  "quests.type.passport": ["play.passport."],
  "quests.type.quiz": ["play.quiz."],
  "quests.type.share": ["play.share."],
  "quests.type.submission": ["photo.", "submission."],
  "quests.type.survey": ["play.survey."],
  "quests.type.vote": ["play.vote."],
  "recap.title": ["finale.", "recap."],
  "rules.title": ["info.", "rules."],
  "signIn.start": ["arrival.", "me.codeOver", "me.sendCodeTo", "me.signIn", "signIn."],
  "sponsors.strip.title": ["sponsors."],
  "streak.title": ["streak."],
  "trail.passport": [
    "arrival.backSoon",
    "arrival.fullName",
    "arrival.goIn",
    "arrival.inside",
    "arrival.invite",
    "arrival.tooMany",
    "arrival.tryIn",
    "arrival.typeCode",
    "join.",
    "joinCard.",
    "joinField.",
  ],
  "trail.report": ["contentReport.", "reports."],
};

const OPERATOR: Screens = {
  "door.title": ["door."],
  "invitePage.title": [
    "operator.badge",
    "operator.claim",
    "operator.confirm",
    "operator.emailHint",
    "operator.notNow",
  ],
  "operator.award.title": ["awards.", "crew.award", "operator.award."],
  "operator.desk": ["crew.noPrize", "crew.scanPlayer", "operator.desk"],
  "operator.devices.mine": [
    "crew.typeCode",
    "crew.wrongPair",
    "device.",
    "devices.",
    "operator.devices.",
  ],
  "operator.home": [
    "crew.askOrganizer",
    "crew.noStations",
    "operator.noStations",
    "operator.pickStation",
    "operator.stationToday.",
    "operator.today",
    "operator.total",
    "shift.",
    "station.",
  ],
  "operator.inbox": [
    "crew.approved",
    "crew.decided",
    "crew.onHold",
    "crew.photo",
    "crew.reject",
    "operator.inbox",
    "operator.review.",
    "submissions.",
  ],
  "operator.nfc.write": ["operator.nfc.", "tags."],
  "operator.practice.title": ["operator.practice."],
  "operator.rotating": ["operator.rotating"],
  "operator.scan": [
    "crew.checking",
    "crew.notCounted",
    "operator.green",
    "operator.orange",
    "operator.red.",
    "operator.scan",
  ],
  "operator.ticket.title": ["operator.ticket.", "tickets."],
};

const EVENT: Screens = {
  "contact.title": ["contact."],
  "device.kind.kiosk": ["kiosk."],
  "device.kind.screen": ["screen."],
  "emailChange.title": ["emailChange."],
  "emailStop.title": ["emailStop."],
  "faq.title": ["faq."],
  "invCampaignPage.title": ["invCampaignPage."],
  "invitePage.title": ["invitePage."],
  "operator.devices.pair": ["device.", "pair."],
  "optOut.title": ["optOut."],
  "surveyShared.title": ["surveyShared."],
};

/** The screens of each place. The dashboard's texts stand under the area of their key: its pages share most of them. */
export const SCREENS: Readonly<Record<Place, Screens>> = {
  app: APP,
  operator: OPERATOR,
  event: EVENT,
  dashboard: {},
};

type Beginning = readonly [start: string, screen: MessageKey];

/** The beginnings of a place's keys, the longest first: a text on a screen of its own is not its area's. */
const beginningsOf = (screens: Screens): readonly Beginning[] =>
  Object.entries(screens)
    .flatMap(([screen, starts]) =>
      starts.map((start): Beginning => [start, screen as keyof typeof screens]),
    )
    .toSorted(([one], [other]) => other.length - one.length);

const BEGINNINGS: Readonly<Record<Place, readonly Beginning[]>> = {
  app: beginningsOf(APP),
  operator: beginningsOf(OPERATOR),
  event: beginningsOf(EVENT),
  dashboard: [],
};

/** The screen a text of a place stands on; null when it belongs to no one screen. */
export const screenOf = (place: Place, key: string): MessageKey | null =>
  BEGINNINGS[place].find(([start]) => key.startsWith(start))?.[1] ?? null;

/** The texts of one screen. Without a screen of their own they stand under the area of their keys, which is their `id`. */
export type Part = Readonly<{
  id: string;
  screen: MessageKey | null;
  rows: readonly MatrixRow[];
}>;

/** What a part is called: its screen as the product calls it, or the area as the code does. */
export const nameOf = (t: Translate, { id, screen }: Omit<Part, "rows">): string =>
  screen === null ? id : t(screen);

/** The texts of a place by the screen they stand on; a screen stands where its first text does. */
export function partsOf(place: Place, rows: readonly MatrixRow[]): readonly Part[] {
  const parts = new Map<string, Readonly<{ screen: MessageKey | null; rows: MatrixRow[] }>>();
  for (const row of rows) {
    const screen = screenOf(place, row.key);
    const id = screen ?? row.area;
    const part = parts.get(id) ?? { screen, rows: [] };
    part.rows.push(row);
    parts.set(id, part);
  }
  return [...parts].map(([id, part]) => ({ id, ...part }));
}

/** The parts in the order of their names, as a page of this language is looked through; what has no screen comes last. */
export function byName(language: Language, t: Translate, parts: readonly Part[]): readonly Part[] {
  const { compare } = new Intl.Collator(language);
  return parts.toSorted(
    (one, other) =>
      Number(one.screen === null) - Number(other.screen === null) ||
      compare(nameOf(t, one), nameOf(t, other)),
  );
}
