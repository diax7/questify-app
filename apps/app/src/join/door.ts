import {
  isQuestType,
  parseRehearsalCode,
  publicPicturePath,
  readEventInvitation,
} from "@questify/shared";
import type { Api } from "#src/api/ask-public.ts";
import { CURRENCY_ART, questArt } from "#src/art/meaning.ts";
import type { ArtName } from "#src/art/registry.ts";
import type { MyEvent } from "#src/event/launch.ts";
import type { Bilingual } from "#src/i18n/text.ts";
import {
  NO_RULES,
  askCard,
  fetchInvitations,
  joinByCode,
  joinInvited,
  type CardEvent,
  type Consent,
  type Invitation,
  type InvitedEvent,
  type JoinCard,
  type JoinOutcome,
  type JoinRules,
  type NoCard,
  type Via,
} from "#src/join/join-api.ts";
import { fetchRehearsal, joinRehearsal, type RehearsalEvent } from "#src/join/rehearsal-api.ts";
import { winsOf, type Win } from "#src/join/wins.ts";

/** What a card says about its event. The ways in know more or less of it. */
export type CardFace = Readonly<{
  id: string;
  name: Bilingual;
  venue: Bilingual | null;
  statusNow: string;
  /** Null for a rehearsal, which runs before the event has begun, and for an event without dates. */
  times: Readonly<{ starts: string; ends: string; zone: string }> | null;
  /** Where the event's own picture can be read; null without one. */
  banner: string | null;
  /** The event's own coin; Questify's where nobody says which one it has. */
  coin: ArtName;
}>;

/** An event a person can join, or is in. */
export type DoorCard = Readonly<{
  kind: "card";
  face: CardFace;
  /** What the organizer will see; null for somebody who is in already and has nothing left to agree to. */
  card: JoinCard | null;
  rules: JoinRules;
  /** The organizer answers each request (FR-1818). */
  asks: boolean;
  /** What can be read before joining; null where nothing can. */
  more: Readonly<{
    code: string;
    rules: boolean;
    /** What one does there, as pictures; null when there is no list of quests to open. */
    quests: readonly ArtName[] | null;
    wins: readonly Win[];
  }> | null;
}>;

export type DoorAnswer = DoorCard | NoCard | Readonly<{ kind: "gone" | "signed_out" }>;

/** One way to an event: a join code, an invitation, or the code of a rehearsal. They share one card. */
export type Door = Readonly<{
  kind: "code" | "invite" | "rehearsal";
  /** The card's own name while its join waits for a sign-in (`waiting.ts`). */
  place: string;
  /** The way back here for a sign-in (`after-sign-in.ts`). */
  back: Readonly<Record<string, string>>;
  /** The event, where the way itself names it. */
  eventId: string | null;
  read: (api: Api) => Promise<DoorAnswer>;
  join: (session: Api["session"], consent: Consent) => Promise<JoinOutcome>;
}>;

/** As many kinds of quests as fit beside the word on the smallest phone. */
const KINDS = 3;

/** The pictures of an event's first kinds of quests; a kind this app does not know has none. */
const kindsOf = (kinds: readonly string[]): readonly ArtName[] =>
  kinds
    .filter(isQuestType)
    .slice(0, KINDS)
    .map((kind) => questArt(kind).icon);

const faceOf = (event: CardEvent | InvitedEvent): CardFace => ({
  id: event.id,
  name: event.name,
  venue: event.venue,
  statusNow: event.statusNow,
  times: { starts: event.startsAt, ends: event.endsAt, zone: event.timezone },
  banner: null,
  coin: CURRENCY_ART.coin,
});

function openCard(event: CardEvent, card: JoinCard): DoorCard {
  const { joinCode: code } = event;
  const { branding, currency, hasRules, quests, ...shop } = readEventInvitation(event);
  const banner = branding.banner === null ? null : publicPicturePath(code, "banner", "medium");
  return {
    kind: "card",
    face: { ...faceOf(event), banner, coin: CURRENCY_ART[currency.icon] },
    card,
    rules: event.join,
    asks: event.access === "private",
    more: {
      code,
      rules: hasRules,
      quests: quests === null || quests.count === 0 ? null : kindsOf(quests.kinds),
      wins: winsOf(code, shop),
    },
  };
}

/** An invited player passes the event's locks and waits for nobody (FR-1819), so their card names neither. */
const invitedCard = ({ event, card }: Invitation): DoorCard => ({
  kind: "card",
  face: faceOf(event),
  card,
  rules: { ...event.join, guestListOnly: false, emailDomains: [] },
  asks: false,
  more: null,
});

const rehearsalCard = (event: RehearsalEvent, card: JoinCard): DoorCard => ({
  kind: "card",
  face: { ...event, times: null, banner: null, coin: CURRENCY_ART.coin },
  card,
  rules: NO_RULES,
  asks: false,
  more: null,
});

/** The card of an event the player is in, from their own list: an invitation is no longer listed once it was taken. */
const ownCard = ({ id, name, statusNow, startsAt, endsAt, timezone }: MyEvent): DoorCard => ({
  kind: "card",
  face: {
    id,
    name,
    venue: null,
    statusNow,
    times:
      typeof startsAt === "string" && typeof endsAt === "string" && timezone !== undefined
        ? { starts: startsAt, ends: endsAt, zone: timezone }
        : null,
    banner: null,
    coin: CURRENCY_ART.coin,
  },
  card: null,
  rules: NO_RULES,
  asks: false,
  more: null,
});

/** The card by an event's join code (FR-121, FR-111): anybody can read it. */
export const codeDoor = (code: string, via: Via): Door => ({
  kind: "code",
  place: `code:${code}`,
  back: { code, via },
  eventId: null,
  read: async (api) => {
    const answer = await askCard(api, code);
    return answer.kind === "card" ? openCard(answer.event, answer.card) : answer;
  },
  join: (session, consent) => joinByCode(session, { code, via }, consent),
});

/** An event whose guest list holds the player's phone or email (FR-133), joined without a code. */
export const inviteDoor = (eventId: string): Door => ({
  kind: "invite",
  place: `invite:${eventId}`,
  back: { event: eventId },
  eventId,
  read: async ({ session }) => {
    const answer = await fetchInvitations(session);
    if (answer.kind !== "list") return answer;
    const found = answer.invitations.find(({ event }) => event.id === eventId);
    return found === undefined ? { kind: "gone" } : invitedCard(found);
  },
  join: (session, consent) => joinInvited(session, eventId, consent),
});

/** The rehearsal of an event for its own team (FR-1721, T-211). */
export const rehearsalDoor = (code: string): Door => ({
  kind: "rehearsal",
  place: `rehearsal:${code}`,
  back: { code },
  eventId: null,
  read: async ({ session }) => {
    const answer = await fetchRehearsal(session, code);
    return answer.kind === "card" ? rehearsalCard(answer.event, answer.card) : answer;
  },
  join: async (session, consent) => {
    const answer = await joinRehearsal(session, code, consent.cardVersion);
    return answer.kind === "joined"
      ? { ...answer, status: "active", welcome: 0, waitlisted: false }
      : answer;
  },
});

const VIAS: readonly string[] = ["code", "qr", "link", "public_list"] satisfies readonly Via[];

/** How a person came, from an address: anything else counts as a typed code. */
export const viaOf = (value: unknown): Via =>
  typeof value === "string" && VIAS.includes(value) ? (value as Via) : "code";

/** The door behind `/join/CODE`: a rehearsal's code is written XXXX-XXXX, an event's has no dash. */
export function doorAt(code: string, via: unknown): Door {
  const rehearsal = parseRehearsalCode(code);
  return rehearsal === null ? codeDoor(code.toUpperCase(), viaOf(via)) : rehearsalDoor(rehearsal);
}

/** How a person stands with the event before any tap. */
export type Standing = "guest" | "member" | "waiting" | "queued" | "declined";

function standingOf(event: MyEvent | undefined): Standing {
  if (event === undefined) return "guest";
  if (event.status === "pending") return event.waitlisted === true ? "queued" : "waiting";
  return event.status === "active" ? "member" : "declined";
}

export type Seen = Readonly<{ answer: DoorAnswer; standing: Standing }>;

/**
 * What the door said, with what the player's own events say about it (PG-16): who is in goes to the event and joins
 * nothing twice. An invitation that is not listed any more was taken by this player when the event is theirs.
 */
export function seenBy(mine: readonly MyEvent[], door: Door, answer: DoorAnswer): Seen {
  if (answer.kind === "card") {
    const own = mine.find((event) => event.id === answer.face.id);
    return { answer, standing: standingOf(own) };
  }
  const taken = answer.kind === "gone" ? mine.find(({ id }) => id === door.eventId) : undefined;
  return taken === undefined
    ? { answer, standing: "guest" }
    : { answer: ownCard(taken), standing: standingOf(taken) };
}
