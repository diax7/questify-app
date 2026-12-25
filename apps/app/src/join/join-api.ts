import type { JoinOption, LocalizedText } from "@questify/shared";
import { askPublic, type Api } from "#src/api/ask-public.ts";
import type { ApiResult } from "#src/api/client.ts";
import type { AuthedResult, Session } from "#src/api/session.ts";

type Text = Readonly<{ ar: string | null; en: string | null }>;

/**
 * A join field as the card shows it (FR-130); a kind this build does not know reads as a custom field. A choice field
 * (ADR-171) has options and its answer is one of their ids; null for a free-text answer.
 */
export type JoinField = Readonly<{
  id: string;
  kind: string;
  label: Text;
  required: boolean;
  options: readonly JoinOption[] | null;
}>;

/** What an event asks and checks at the join (T-212). An older API sends none of it: no fields, no locks. */
export type JoinRules = Readonly<{
  fields: readonly JoinField[];
  guestListOnly: boolean;
  emailDomains: readonly string[];
  welcomePoints: number | null;
}>;

export const NO_RULES: JoinRules = {
  fields: [],
  guestListOnly: false,
  emailDomains: [],
  welcomePoints: null,
};

/** An event as its join card shows it (`GET /v1/public/events/{code}`, T-111). */
export type CardEvent = Readonly<{
  id: string;
  joinCode: string;
  name: Text;
  venue: Text;
  startsAt: string;
  endsAt: string;
  timezone: string;
  statusNow: "scheduled" | "live" | "ended";
  access: "public" | "unlisted" | "private";
  join: JoinRules;
}>;

/** An invited event (FR-133): the same card without a join code. */
export type InvitedEvent = Omit<CardEvent, "joinCode">;

/**
 * Who the card says will see the player's full name (FR-1842, ADR-400) and the sentence that says it; the join sends the
 * audience back, and the server refuses a join whose audience is not the event's now. Null when the event shows usernames.
 */
export type NameNotice = Readonly<{ audience: "staff" | "everyone"; text: LocalizedText }>;

export type JoinCard = Readonly<{
  version: string;
  title: LocalizedText;
  receives: readonly LocalizedText[];
  nameNotice: NameNotice | null;
}>;

/** Why a card could not be read. After too many tries the server says how many seconds to wait. */
export type NoCard =
  | Readonly<{ kind: "throttled"; seconds: number }>
  | Readonly<{ kind: "not_found" | "network" }>;

export type CardAnswer = Readonly<{ kind: "card"; event: CardEvent; card: JoinCard }> | NoCard;

/** How long to wait when the server does not say. */
const A_MINUTE = 60;

/** What a refused read of a card means: a 429 is throttled, a 404 no such code, anything else a lost connection. */
export function noCard({
  status,
  details,
}: Pick<Extract<ApiResult, { kind: "error" }>, "status" | "details">): NoCard {
  if (status !== 429) return { kind: status === 404 ? "not_found" : "network" };
  const seconds = details["retryAfterSeconds"];
  return {
    kind: "throttled",
    seconds: typeof seconds === "number" && seconds > 0 ? seconds : A_MINUTE,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isLocalized = (value: unknown): value is LocalizedText =>
  isRecord(value) && typeof value["ar"] === "string" && typeof value["en"] === "string";

const isText = (value: unknown): value is Text =>
  isRecord(value) &&
  (value["ar"] === null || typeof value["ar"] === "string") &&
  (value["en"] === null || typeof value["en"] === "string");

/** The audience a join sends back for the card it showed: nothing when the card said nothing about names (ADR-400). */
export const shownNotice = (card: JoinCard | undefined): NameNotice["audience"] | undefined =>
  card?.nameNotice?.audience;

/** The notice of a card: absent or null is none (an older API); a wrong shape is undefined. */
function readNameNotice(value: unknown): NameNotice | null | undefined {
  if (value === undefined || value === null) {
    return null;
  }
  if (
    !isRecord(value) ||
    (value["audience"] !== "staff" && value["audience"] !== "everyone") ||
    !isLocalized(value["text"])
  ) {
    return undefined;
  }
  return { audience: value["audience"], text: value["text"] };
}

/** The join card's own fields: its version, the title and what the organizer will see, each in both languages. */
export function readJoinCard(card: unknown): JoinCard | undefined {
  if (
    !isRecord(card) ||
    typeof card["version"] !== "string" ||
    !isLocalized(card["title"]) ||
    !Array.isArray(card["receives"]) ||
    !card["receives"].every(isLocalized)
  ) {
    return undefined;
  }
  const nameNotice = readNameNotice(card["nameNotice"]);
  return nameNotice === undefined
    ? undefined
    : {
        version: card["version"],
        title: card["title"],
        receives: card["receives"] as LocalizedText[],
        nameNotice,
      };
}

const isLabel = (value: unknown) =>
  value === undefined || value === null || typeof value === "string";

const isOption = (value: unknown): value is Partial<JoinOption> & { id: string } =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  isLabel(value["ar"]) &&
  isLabel(value["en"]);

const isOptions = (value: unknown) =>
  value === undefined || value === null || (Array.isArray(value) && value.every(isOption));

const isField = (value: unknown): value is Omit<JoinField, "options"> & { options?: unknown } =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  typeof value["kind"] === "string" &&
  isText(value["label"]) &&
  typeof value["required"] === "boolean" &&
  isOptions(value["options"]);

type RulesBody = Record<string, unknown> & {
  fields: Array<Omit<JoinField, "options"> & { options?: unknown }>;
  guestListOnly: boolean;
  emailDomains: string[];
  welcomePoints: number | null;
};

const isRulesBody = (value: unknown): value is RulesBody =>
  isRecord(value) &&
  Array.isArray(value["fields"]) &&
  value["fields"].every(isField) &&
  typeof value["guestListOnly"] === "boolean" &&
  Array.isArray(value["emailDomains"]) &&
  value["emailDomains"].every((domain) => typeof domain === "string") &&
  (value["welcomePoints"] === null || typeof value["welcomePoints"] === "number");

const fieldOf = (field: Omit<JoinField, "options"> & { options?: unknown }): JoinField => ({
  id: field.id,
  kind: field.kind,
  label: field.label,
  required: field.required,
  options: Array.isArray(field.options)
    ? field.options.map((option: Partial<JoinOption> & { id: string }) => ({
        id: option.id,
        ar: option.ar ?? null,
        en: option.en ?? null,
      }))
    : null,
});

/** The event's join rules; absent is none (an older API), a wrong shape is undefined. */
export function readRules(value: unknown): JoinRules | undefined {
  if (value === undefined) {
    return NO_RULES;
  }
  if (!isRulesBody(value)) {
    return undefined;
  }
  return {
    fields: value.fields.map(fieldOf),
    guestListOnly: value.guestListOnly,
    emailDomains: value.emailDomains,
    welcomePoints: value.welcomePoints,
  };
}

const EVENT_STATUSES = ["scheduled", "live", "ended"];
const EVENT_ACCESS = ["public", "unlisted", "private"];

/** Whether the event's strings, name, venue, status and access are of the right kind. */
const isEventBody = (event: Record<string, unknown>, withCode: boolean): boolean => {
  const strings = ["id", "startsAt", "endsAt", "timezone", ...(withCode ? ["joinCode"] : [])];
  return (
    strings.every((key) => typeof event[key] === "string") &&
    isRecord(event["name"]) &&
    isRecord(event["venue"]) &&
    EVENT_STATUSES.includes(String(event["statusNow"])) &&
    EVENT_ACCESS.includes(String(event["access"]))
  );
};

/** An event's own fields, checked; `withCode` for a card read by its code. */
function readEvent(event: unknown, withCode: boolean): CardEvent | InvitedEvent | undefined {
  if (!isRecord(event)) {
    return undefined;
  }
  const join = readRules(event["join"]);
  if (join === undefined || !isEventBody(event, withCode)) {
    return undefined;
  }
  return { ...(event as unknown as CardEvent), join };
}

/** Checks the card's shape, so a changed API shows "can't load" instead of a broken screen. */
export function readCard(
  body: unknown,
): Readonly<{ event: CardEvent; card: JoinCard }> | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const event = readEvent(body["event"], true);
  const card = readJoinCard(body["card"]);
  return event === undefined || card === undefined
    ? undefined
    : { event: event as CardEvent, card };
}

function cardAnswer(answer: ApiResult): CardAnswer {
  if (answer.kind === "network") {
    return { kind: "network" };
  }
  if (answer.kind === "error") {
    return noCard(answer);
  }
  const read = readCard(answer.body);
  return read === undefined ? { kind: "network" } : { kind: "card", ...read };
}

/** The join card by its code, before or after sign-in (FR-121, FR-111). */
export async function askCard(api: Api, code: string): Promise<CardAnswer> {
  return cardAnswer(await askPublic(api, `/v1/public/events/${encodeURIComponent(code)}`));
}

/** How a person came to a card (FR-112): an event says which ways it takes. */
export type Via = "code" | "qr" | "link" | "public_list";

/** What a person agreed to on a card, and what they answered there: all a join needs besides the event. */
export type Consent = Readonly<{
  cardVersion: string;
  /** The audience the card said would see the player's full name (ADR-400); undefined when it said nothing. */
  nameNotice: NameNotice["audience"] | undefined;
  /** The answers typed on the card (FR-130): personal data. */
  answers: Readonly<Record<string, string>>;
  /** A place on the waiting list of a full event (FR-1821). */
  waitlist: boolean;
}>;

export type JoinOutcome =
  | Readonly<{
      kind: "joined";
      eventId: string;
      status: "active" | "pending";
      alreadyMember: boolean;
      /** The welcome points this join granted (FR-136): the coin animation plays once when above 0. */
      welcome: number;
      /** On a full event's waiting list (FR-1821): pending until the organizer lets them in. */
      waitlisted: boolean;
    }>
  /** The card changed (join answers, a new version): show the new one; a new Join tap is the consent. */
  | Readonly<{ kind: "stale"; card: JoinCard }>
  /** A required answer is missing or one is not valid: the field to point at, when the API names it. */
  | Readonly<{ kind: "invalid_answers"; field: string | null; problem: LocalizedText | null }>
  | Readonly<{ kind: "refused"; code: string; problem: LocalizedText | null }>
  | Readonly<{ kind: "signed_out" | "network" }>;

function joinedOutcome(answerBody: unknown): JoinOutcome {
  const body = isRecord(answerBody) ? answerBody : {};
  const status = body["status"] === "pending" ? "pending" : "active";
  const welcome = typeof body["welcome"] === "number" && body["welcome"] > 0 ? body["welcome"] : 0;
  return typeof body["eventId"] === "string"
    ? {
        kind: "joined",
        eventId: body["eventId"],
        status,
        alreadyMember: body["alreadyMember"] === true,
        welcome,
        waitlisted: status === "pending" && body["waitlisted"] === true,
      }
    : { kind: "network" };
}

function joinOutcome(answer: AuthedResult): JoinOutcome {
  if (answer.kind === "signed_out" || answer.kind === "network") {
    return { kind: answer.kind };
  }
  return answer.kind === "ok" ? joinedOutcome(answer.body) : refusedOutcome(answer);
}

function refusedOutcome(answer: Extract<AuthedResult, { kind: "error" }>): JoinOutcome {
  if (answer.code === "invalid_join_answers") {
    const field = answer.details["field"];
    return {
      kind: "invalid_answers",
      field: typeof field === "string" ? field : null,
      problem: answer.message,
    };
  }
  const card =
    answer.code === "card_version_stale" ? readJoinCard(answer.details["card"]) : undefined;
  if (card !== undefined) {
    return { kind: "stale", card };
  }
  return { kind: "refused", code: answer.code, problem: answer.message };
}

/** The consent as the server takes it: nothing in it that the card did not say or ask. */
const consentPart = ({ cardVersion, nameNotice, answers, waitlist }: Consent) => ({
  cardVersion,
  ...(nameNotice === undefined ? {} : { nameNotice }),
  ...(Object.keys(answers).length === 0 ? {} : { answers }),
  ...(waitlist ? { waitlist: true } : {}),
});

/** Joins with the card the person saw (FR-121). Joining twice is one join, so a try after a lost answer is safe. */
export async function joinByCode(
  session: Pick<Session, "request">,
  { code, via }: Readonly<{ code: string; via: Via }>,
  consent: Consent,
): Promise<JoinOutcome> {
  const body = { joinCode: code, via, ...consentPart(consent) };
  return joinOutcome(await session.request({ method: "POST", path: "/v1/join", body }));
}

/** Joins an event the player is invited to, without a code (FR-133). */
export async function joinInvited(
  session: Pick<Session, "request">,
  eventId: string,
  consent: Consent,
): Promise<JoinOutcome> {
  const body = { eventId, via: "invite", ...consentPart(consent) };
  return joinOutcome(await session.request({ method: "POST", path: "/v1/join", body }));
}

export type Invitation = Readonly<{ event: InvitedEvent; card: JoinCard }>;

export type InvitationsAnswer =
  | Readonly<{ kind: "list"; invitations: readonly Invitation[] }>
  | Readonly<{ kind: "signed_out" | "network" }>;

/** Reads the invitations; one of another shape fails the list, so a changed API says "can't load". */
export function readInvitations(body: unknown): Invitation[] | undefined {
  if (!isRecord(body) || !Array.isArray(body["invitations"])) {
    return undefined;
  }
  const read = body["invitations"].map((item: unknown) => {
    if (!isRecord(item)) {
      return undefined;
    }
    const event = readEvent(item["event"], false);
    const card = readJoinCard(item["card"]);
    return event === undefined || card === undefined ? undefined : { event, card };
  });
  return read.every((item) => item !== undefined) ? (read as Invitation[]) : undefined;
}

/** The player's invitations (FR-133): events whose guest list holds their phone or email. */
export async function fetchInvitations(
  session: Pick<Session, "request">,
): Promise<InvitationsAnswer> {
  const answer = await session.request({ method: "GET", path: "/v1/me/invitations" });
  if (answer.kind === "signed_out") {
    return { kind: "signed_out" };
  }
  const invitations = answer.kind === "ok" ? readInvitations(answer.body) : undefined;
  return invitations === undefined ? { kind: "network" } : { kind: "list", invitations };
}
