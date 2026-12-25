import {
  isNameAudience,
  isNameDisplay,
  officialRules,
  type JoinFieldKind,
  type JoinOption,
  type NameAudience,
  type NameDisplay,
  type OfficialRules,
} from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { isEventFull } from "#src/activation/activation";
import { addressBucket } from "#src/auth/normalize";
import type { AuthKeys } from "#src/auth/keys";
import { BUCKETS, record, waitForRoom, type Limit } from "#src/auth/throttle";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { readInvitation, type InvitationParts } from "#src/join/invitation";
import { wordsOf } from "#src/quests/facts";
import { switchedOffTypes, withoutSwitchedOff } from "#src/quests/switched-off";
import { rulesDataOf } from "#src/results/results";
import type { SettingsService } from "#src/settings/service";

export type JoinDeps = Readonly<{ pool: Pool; keys: AuthKeys }>;

type Text = Readonly<{ ar: string | null; en: string | null }>;

/** An event as a public list shows it: no organizer, no settings, nothing about its players. */
export type PublicEvent = Readonly<{
  id: string;
  joinCode: string;
  name: Text;
  venue: Text;
  kind: string;
  timezone: string;
  startsAt: Date;
  endsAt: Date;
  statusNow: "scheduled" | "live" | "ended";
}>;

/** A join field as the card shows it (FR-130): a custom one carries its own label. */
export type JoinFieldView = Readonly<{
  id: string;
  kind: JoinFieldKind;
  label: Text;
  required: boolean;
  /** A choice field's options (ADR-171): the answer is one of their ids. Null for free text. */
  options: readonly JoinOption[] | null;
}>;

/** How an event names its players and who sees a full name (FR-1842): what the join card must tell. */
export type NameSetting = Readonly<{ display: NameDisplay; audience: NameAudience }>;

/** What an event asks and checks at the join (T-212): its fields, its locks, its welcome amount and its names. */
export type JoinRules = Readonly<{
  fields: readonly JoinFieldView[];
  guestListOnly: boolean;
  emailDomains: readonly string[];
  welcomePoints: number | null;
  names: NameSetting;
}>;

/** `banner` is the short mark of the event's public card, null for no banner. */
type Bannered = Readonly<{ banner: string | null }>;

/** An event of the public list, with the pictures its card names. */
export type ListedEvent = PublicEvent &
  Readonly<{ branding: Bannered & Readonly<{ logo: boolean }> }>;

/** The join card's event: also its access type, how it may be joined and its join rules. */
export type CardEvent = PublicEvent &
  Readonly<{
    access: "public" | "unlisted" | "private";
    joinMethods: readonly string[];
    join: JoinRules;
  }>;

/** The public card (ADR-854): the join card's event with the parts of its event page, all in one lookup. */
export type PublicCard = CardEvent & Readonly<InvitationParts>;

/** An invitation (FR-133): an event whose guest list holds the player, with what its card needs. No join code. */
export type Invitation = Omit<PublicEvent, "joinCode"> &
  Readonly<{ access: CardEvent["access"]; join: JoinRules }>;

/** The answers given on the card: field id to text, already trimmed and without blanks. */
export type JoinAnswers = Readonly<Record<string, string>>;

export type PublicQuest = Readonly<{
  id: string;
  title: Text;
  description: Text;
  type: string;
  points: number;
  opensAt: Date | null;
  closesAt: Date | null;
  /** Its place in words and its minutes (0216); null without one, and for a quest that is locked for whoever joins now. */
  placeName: Text | null;
  minutes: number | null;
}>;
export type PublicCategory = Readonly<{ id: string; name: Text; quests: PublicQuest[] }>;

export type JoinVia = "code" | "qr" | "link" | "public_list";

export type JoinOutcome =
  | Readonly<{
      kind: "joined" | "already";
      enrollmentId: string;
      eventId: string;
      status: "active" | "pending";
      /** The welcome points this join granted (FR-136); 0 when none. */
      welcome: number;
      /** On the waiting list of a full event (FR-1821, T-218). */
      waitlisted: boolean;
    }>
  | Readonly<{
      kind:
        | "not_found"
        | "ended"
        | "method_off"
        | "not_allowed"
        | "invite_only"
        | "full"
        /** The organizer declined this player's request (ADR-167). */
        | "declined"
        /** The player holds a rehearsal account in the event (T-211): they join again after it starts. */
        | "rehearsing";
    }>
  | Readonly<{ kind: "domain_required"; domains: readonly string[] }>
  /** The audience the card showed is no longer the event's: the join rolled back; `names` is what the card must say now (ADR-400). */
  | Readonly<{ kind: "notice_changed"; names: NameSetting; withAnswers: boolean }>
  /**
   * An answer is missing or not valid: the field it is, or null when the answers were not an object. `nameRefused` when
   * it is a Full name holding a word from the username lists (ADR-817).
   */
  | Readonly<{ kind: "invalid_answers"; field: string | null; nameRefused: boolean }>;

/** A rehearsal account's event may still be a Draft (T-211); a played one stays listed once archived (T-411). */
export type MyEvent = Omit<PublicEvent, "statusNow"> &
  Readonly<{
    branding: Bannered;
    statusNow: PublicEvent["statusNow"] | "draft" | "archived";
    status: "active" | "pending" | "declined";
    /** On the waiting list of a full event (FR-1821). */
    waitlisted: boolean;
    score: number;
    balance: number;
    /** Its shop is on and has not closed, as the event's own Home says: the balance is there to be spent. */
    shopOpen: boolean;
    /** A rehearsal account (T-211): erased at go-live. */
    rehearsal: boolean;
  }>;

/**
 * Wrong join codes allowed in 10 minutes (T-111, ADR-847). Per address for people who are not signed in: a venue's
 * guests share one address, and a few in a hundred mistype. A code is 6 characters of 31, so 600 guesses in 10 minutes,
 * all day, find one of 100 open unlisted events about once in 100 days. Per player, tight, for the signed-in, and so
 * many in a day: accounts are free to make, and without it a few hundred of them would guess more than an address may.
 */
export const JOIN_CODE_MISSES = {
  perAddress: 600,
  perPlayer: 20,
  windowSeconds: 600,
  perPlayerDay: 100,
} as const;
const DAY_SECONDS = 86_400;

/** Who tries a code: a signed-in player answers for their own wrong codes, anyone else for their address's. */
export type Guesser = Readonly<{ playerId?: string | undefined; address: string }>;

export type Budget = Readonly<{ key: Buffer; limits: readonly Limit[] }>;

type Throttled = Readonly<{ kind: "throttled"; retryAfterSeconds: number }>;

const EVENT_COLUMNS = `id, join_code, name_ar, name_en, venue_ar, venue_en, kind, timezone, starts_at, ends_at,
  status_now`;

type EventRow = Readonly<{
  id: string;
  join_code: string;
  name_ar: string | null;
  name_en: string | null;
  venue_ar: string | null;
  venue_en: string | null;
  kind: string;
  timezone: string;
  starts_at: Date;
  ends_at: Date;
  status_now: PublicEvent["statusNow"];
}>;

const toEvent = (row: EventRow): PublicEvent => ({
  id: row.id,
  joinCode: row.join_code,
  name: { ar: row.name_ar, en: row.name_en },
  venue: { ar: row.venue_ar, en: row.venue_en },
  kind: row.kind,
  timezone: row.timezone,
  startsAt: row.starts_at,
  endsAt: row.ends_at,
  statusNow: row.status_now,
});

/** Runs a read with no request context: the anonymous seat, which reaches events only through the definers. */
const anonymously = <T>(client: PoolClient, work: () => Promise<T>) =>
  withRequestContext(client, {}, work);

export const playerBudget = (deps: JoinDeps, playerId: string): Budget => ({
  key: deps.keys.playerKey(playerId),
  limits: [
    { max: JOIN_CODE_MISSES.perPlayer, windowSeconds: JOIN_CODE_MISSES.windowSeconds },
    { max: JOIN_CODE_MISSES.perPlayerDay, windowSeconds: DAY_SECONDS },
  ],
});

const addressBudget = (deps: JoinDeps, address: string): Budget => ({
  key: deps.keys.addressKey(addressBucket(address)),
  limits: [{ max: JOIN_CODE_MISSES.perAddress, windowSeconds: JOIN_CODE_MISSES.windowSeconds }],
});

const budgetOf = (deps: JoinDeps, { playerId, address }: Guesser): Budget =>
  playerId === undefined ? addressBudget(deps, address) : playerBudget(deps, playerId);

/** Seconds until every limit of a budget has room for one more wrong code, or undefined when they all have it now. */
async function waitOf(client: PoolClient, { key, limits }: Budget): Promise<number | undefined> {
  const waits: number[] = [];
  for (const limit of limits) {
    waits.push((await waitForRoom(client, BUCKETS.joinCodeMiss, key, limit)) ?? 0);
  }
  return Math.max(...waits) || undefined;
}

/**
 * Whether the public list (`public_events`) shows this code to anyone. One statement, so an unlisted event's code is
 * answered like a wrong one.
 */
async function isListed(client: PoolClient, code: string): Promise<boolean> {
  const { rows } = await client.query<{ listed: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM public_event($1) e
                    WHERE e.access = 'public' AND 'public_list' = ANY (e.join_methods)
                      AND e.status_now IN ('scheduled', 'live')) AS listed`,
    [code],
  );
  return rows[0]?.listed === true;
}

/**
 * Looks a code up against a budget of wrong codes (ADR-847). Only the misses already recorded count, and only a code
 * that names nothing is recorded, after the lookup: a right code costs nothing, however many people look it up at the
 * same moment. One connection is held from the count to the record, so a burst of parallel guesses passes the budget by
 * fewer than the pool's size. A lookup that fails (a busy database) is nobody's miss.
 *
 * With the budget used up, `listedCode` (a join code) is still looked up when the public list shows it: it is no
 * secret, and other people's wrong codes must not shut the door on it.
 */
export async function withMissBudget<T>(
  deps: JoinDeps,
  budget: Budget,
  lookup: (client: PoolClient) => Promise<T | null>,
  listedCode?: string,
): Promise<T | null | Throttled> {
  return withConnection(deps.pool, async (client) => {
    const wait = await waitOf(client, budget);
    if (wait !== undefined && !(listedCode !== undefined && (await isListed(client, listedCode)))) {
      return { kind: "throttled", retryAfterSeconds: wait };
    }
    const found = await lookup(client);
    if (found === null) {
      await record(client, BUCKETS.joinCodeMiss, budget.key);
    }
    return found;
  });
}

export const isThrottled = (value: unknown): value is Throttled =>
  typeof value === "object" && value !== null && (value as { kind?: unknown }).kind === "throttled";

/** The public list: public events that list themselves, scheduled or live, soonest first (FR-104). */
export async function listPublicEvents(
  deps: JoinDeps,
  afterId: string | null,
  limit: number,
): Promise<ListedEvent[]> {
  return withConnection(deps.pool, (client) =>
    anonymously(client, async () => {
      const { rows } = await client.query<EventRow & ListedEvent["branding"]>(
        `SELECT ${EVENT_COLUMNS}, banner, logo FROM public_events($1, $2)`,
        [afterId, limit],
      );
      return rows.map((row) => ({
        ...toEvent(row),
        branding: { banner: row.banner, logo: row.logo },
      }));
    }),
  );
}

type FieldJson = Readonly<{
  id: string;
  kind: JoinFieldKind;
  labelAr: string | null;
  labelEn: string | null;
  required: boolean;
  options?: JoinOption[] | null;
}>;

type RulesRow = Readonly<{
  guest_list_only: boolean;
  email_domains: string[];
  welcome_points: number | null;
  fields: FieldJson[];
  name_display: NameDisplay;
  name_audience: NameAudience;
}>;

/** The rules as migration 0028's definers return them (`event_join_fields_json`), with 0109's name setting. */
export const rulesOf = (row: RulesRow): JoinRules => ({
  fields: row.fields.map((field) => ({
    id: field.id,
    kind: field.kind,
    label: { ar: field.labelAr, en: field.labelEn },
    required: field.required,
    options: field.options ?? null,
  })),
  guestListOnly: row.guest_list_only,
  emailDomains: row.email_domains,
  welcomePoints: row.welcome_points,
  names: { display: row.name_display, audience: row.name_audience },
});

async function readRules(client: PoolClient, code: string): Promise<JoinRules | undefined> {
  const { rows } = await client.query<RulesRow>(
    `SELECT guest_list_only, email_domains, welcome_points, fields, name_display, name_audience
     FROM public_event_join_rules($1)`,
    [code],
  );
  const row = rows[0];
  return row === undefined ? undefined : rulesOf(row);
}

async function readCard(client: PoolClient, code: string): Promise<CardEvent | null> {
  const { rows } = await client.query<
    EventRow & { access: CardEvent["access"]; join_methods: string[] }
  >(`SELECT ${EVENT_COLUMNS}, access, join_methods FROM public_event($1)`, [code]);
  const row = rows[0];
  const join = row === undefined ? undefined : await readRules(client, code);
  // Stryker disable next-line ConditionalExpression,LogicalOperator: both definers read the same event by the same code in one transaction
  return row === undefined || join === undefined
    ? null
    : { ...toEvent(row), access: row.access, joinMethods: row.join_methods, join };
}

/** One event by its code for its page and the join card, any access type (FR-105), against the budget of wrong codes. */
export async function findByCode(
  deps: JoinDeps,
  guesser: Guesser,
  code: string,
): Promise<PublicCard | null | Throttled> {
  const read = (client: PoolClient) =>
    anonymously(client, async () => {
      const event = await readCard(client, code);
      const parts = event === null ? null : await readInvitation(client, code);
      return event === null || parts === null ? null : { ...event, ...parts };
    });
  return withMissBudget(deps, budgetOf(deps, guesser), read, code);
}

type QuestRow = Readonly<{
  category_id: string;
  category_name_ar: string | null;
  category_name_en: string | null;
  quest_id: string;
  title_ar: string | null;
  title_en: string | null;
  description_ar: string | null;
  description_en: string | null;
  type: string;
  points: number;
  opens_at: Date | null;
  closes_at: Date | null;
  place_ar: string | null;
  place_en: string | null;
  minutes: number | null;
}>;

function groupQuests(rows: readonly QuestRow[]): PublicCategory[] {
  const categories = new Map<string, { id: string; name: Text; quests: PublicQuest[] }>();
  for (const row of rows) {
    const category = categories.get(row.category_id) ?? {
      id: row.category_id,
      name: { ar: row.category_name_ar, en: row.category_name_en },
      quests: [],
    };
    category.quests.push({
      id: row.quest_id,
      title: { ar: row.title_ar, en: row.title_en },
      description: { ar: row.description_ar, en: row.description_en },
      type: row.type,
      points: row.points,
      opensAt: row.opens_at,
      closesAt: row.closes_at,
      placeName: wordsOf(row.place_ar, row.place_en),
      minutes: row.minutes,
    });
    categories.set(row.category_id, category);
  }
  return [...categories.values()];
}

/**
 * An event's quests before sign-in (FR-111): `private` when the code names a private event (its quests need
 * membership), null when it names no event, against the guesser's budget of wrong codes. A quest type the event's
 * configuration switches off is left out (T-303).
 */
export async function questsByCode(
  deps: JoinDeps & Readonly<{ settings: SettingsService }>,
  guesser: Guesser,
  code: string,
): Promise<PublicCategory[] | "private" | null | Throttled> {
  const read = (client: PoolClient) =>
    anonymously(client, async () => {
      const card = await readCard(client, code);
      if (card === null) {
        return null;
      }
      if (card.access === "private") {
        return "private" as const;
      }
      const { rows } = await client.query<QuestRow>(
        `SELECT category_id, category_name_ar, category_name_en, quest_id, title_ar, title_en, description_ar,
                description_en, type, points, opens_at, closes_at, place_ar, place_en, minutes
         FROM public_event_quests($1)`,
        [code],
      );
      return { eventId: card.id, rows };
    });
  const found = await withMissBudget(deps, budgetOf(deps, guesser), read, code);
  if (found === null || found === "private" || isThrottled(found)) {
    return found;
  }
  const off = await switchedOffTypes(deps.settings, found.eventId, undefined);
  return groupQuests(withoutSwitchedOff(found.rows, off));
}

/**
 * An event's official rules by its code (FR-1707, ADR-165), with the join card's visibility: null when the code names
 * no visible event (a wrong code, counted like the card's), `rules: null` for an event with no prizes and no organizer
 * text.
 */
export async function rulesByCode(
  deps: JoinDeps,
  guesser: Guesser,
  code: string,
): Promise<Readonly<{ rules: OfficialRules | null }> | null | Throttled> {
  const read = (client: PoolClient) =>
    anonymously(client, async () => {
      const { rows } = await client.query<{ rules: Record<string, unknown> | null }>(
        "SELECT public_event_rules($1) AS rules",
        [code],
      );
      const json = rows[0]?.rules ?? null;
      return json === null ? null : { rules: officialRules(rulesDataOf(json)) };
    });
  return withMissBudget(deps, budgetOf(deps, guesser), read, code);
}

type JoinRow = Readonly<{
  outcome:
    | "joined"
    | "already"
    | "not_found"
    | "ended"
    | "method_off"
    | "not_allowed"
    | "invite_only"
    | "domain_required"
    | "full"
    | "declined"
    | "rehearsing";
  enrollment_id: string | null;
  event_id: string | null;
  status: "active" | "pending" | null;
  welcome: number;
  waitlisted: boolean;
}>;

/**
 * The database refused the answers (JA422): its DETAIL names the field (`field:<id>`, or `name:<id>` for a Full name
 * holding a listed word) or says `shape`.
 */
type AnswersRefused = Readonly<{
  outcome: "invalid_answers";
  field: string | null;
  nameRefused: boolean;
}>;

/** The card showed an audience the event no longer has (NN409): `names` is what it must say now. */
type NoticeChanged = Readonly<{
  outcome: "notice_changed";
  names: NameSetting;
  /** Whether the event asks join fields, which the card lists as answers the organizer receives. */
  withAnswers: boolean;
}>;

const FIELD_DETAIL = /^(field|name):(.+)$/;

function answersRefused(error: unknown): AnswersRefused | undefined {
  const pg = error as { code?: unknown; detail?: unknown };
  if (pg.code !== "JA422") {
    return undefined;
  }
  const match = FIELD_DETAIL.exec(String(pg.detail));
  return {
    outcome: "invalid_answers",
    field: match?.[2] ?? null,
    nameRefused: match?.[1] === "name",
  };
}

function noticeChanged(error: unknown): NoticeChanged | undefined {
  const pg = error as { code?: unknown; detail?: unknown };
  if (pg.code !== "NN409") {
    return undefined;
  }
  const [display, audience, answers] = String(pg.detail).split("/");
  const names: NameSetting =
    isNameDisplay(display) && isNameAudience(audience)
      ? { display, audience }
      : { display: "username", audience: "staff" };
  return { outcome: "notice_changed", names, withAnswers: answers === "answers" };
}

/**
 * Runs one join definer for the player and, for a join that made or renewed the enrollment, records the audience the
 * card showed beside it in the same transaction (ADR-400). A refusal of the answers or of the notice rolls the
 * transaction back and comes back as a value, so a code that exists is never counted as a wrong one because of what was
 * typed in a field, and nobody joins on a notice that was not true.
 */
async function runJoin(
  client: PoolClient,
  playerId: string,
  sql: string,
  values: readonly unknown[],
  shown: NameAudience | null,
): Promise<JoinRow | AnswersRefused | NoticeChanged | undefined> {
  try {
    return await withRequestContext(client, { playerId }, async () => {
      const { rows } = await client.query<JoinRow>(sql, [...values]);
      const row = rows[0];
      if (row?.outcome === "joined" && row.enrollment_id !== null) {
        await client.query("SELECT join_name_notice($1, $2)", [row.enrollment_id, shown]);
      }
      return row;
    });
  } catch (error) {
    // A hard player limit that is full refuses the seat inside the definer (migration 0027, T-210).
    if (isEventFull(error)) {
      return {
        outcome: "full",
        enrollment_id: null,
        event_id: null,
        status: null,
        welcome: 0,
        waitlisted: false,
      };
    }
    const refused = answersRefused(error) ?? noticeChanged(error);
    if (refused === undefined) {
      throw error;
    }
    return refused;
  }
}

/** A join that made or kept a member: their enrollment, event and status come with it. */
function memberOutcome(row: JoinRow & Readonly<{ outcome: "joined" | "already" }>): JoinOutcome {
  const { enrollment_id: enrollmentId, event_id: eventId, status } = row;
  // Stryker disable next-line ConditionalExpression,LogicalOperator,BlockStatement: unreachable: join_core returns all three with a member
  if (enrollmentId === null || eventId === null || status === null) {
    throw new Error(`join answered ${row.outcome} without an enrollment; check migration 0028`);
  }
  return {
    kind: row.outcome,
    enrollmentId,
    eventId,
    status,
    welcome: row.welcome,
    waitlisted: row.waitlisted,
  };
}

function outcomeOf(
  row: JoinRow | AnswersRefused | NoticeChanged,
  domains: readonly string[],
): JoinOutcome {
  switch (row.outcome) {
    case "invalid_answers":
      return { kind: "invalid_answers", field: row.field, nameRefused: row.nameRefused };
    case "notice_changed":
      return { kind: "notice_changed", names: row.names, withAnswers: row.withAnswers };
    case "domain_required":
      return { kind: "domain_required", domains };
    case "joined":
    case "already":
      return memberOutcome({ ...row, outcome: row.outcome });
    default:
      return { kind: row.outcome };
  }
}

const JOIN_COLUMNS = "outcome, enrollment_id, event_id, status, welcome, waitlisted";

/**
 * Joins the player to the event with this code (FR-101 to 105, FR-130, FR-134, FR-135), with the card's answers,
 * against their own wrong codes: what others on their network typed is not theirs to pay for.
 */
export async function joinByCode(
  deps: JoinDeps,
  request: Readonly<{
    playerId: string;
    code: string;
    via: JoinVia;
    cardVersion: string;
    answers: JoinAnswers;
    /** The audience the card told the player would see their full name; null when it told them none (ADR-400). */
    nameNotice: NameAudience | null;
    /** Join the waiting list when the event is full (FR-1821). */
    waitlist: boolean;
  }>,
): Promise<JoinOutcome | Throttled> {
  const join = async (client: PoolClient) => {
    const row = await runJoin(
      client,
      request.playerId,
      `SELECT ${JOIN_COLUMNS} FROM join_event($1, $2, $3, $4::jsonb, $5)`,
      [
        request.code,
        request.via,
        request.cardVersion,
        JSON.stringify(request.answers),
        request.waitlist,
      ],
      request.nameNotice,
    );
    return row === undefined || row.outcome === "not_found" ? null : row;
  };
  const budget = playerBudget(deps, request.playerId);
  const result = await withMissBudget(deps, budget, join, request.code);
  if (isThrottled(result)) {
    return result;
  }
  if (result === null) {
    return { kind: "not_found" };
  }
  return outcomeOf(
    result,
    result.outcome === "domain_required" ? await domainsOf(deps, request.code) : [],
  );
}

/** The email domains an event asks for (FR-135), so a refusal can say which. */
async function domainsOf(deps: JoinDeps, code: string): Promise<readonly string[]> {
  const rules = await withConnection(deps.pool, (client) =>
    anonymously(client, () => readRules(client, code)),
  );
  return rules?.emailDomains ?? [];
}

/**
 * Joins an invited player without a code (FR-133): an event whose guest list holds one of their verified identifiers.
 * Any other event is not found, the same answer for every id.
 */
export async function joinInvited(
  deps: JoinDeps,
  request: Readonly<{
    playerId: string;
    eventId: string;
    cardVersion: string;
    answers: JoinAnswers;
    nameNotice: NameAudience | null;
    waitlist: boolean;
  }>,
): Promise<JoinOutcome> {
  const row = await withConnection(deps.pool, (client) =>
    runJoin(
      client,
      request.playerId,
      `SELECT ${JOIN_COLUMNS} FROM join_invited($1, $2, $3::jsonb, $4)`,
      [request.eventId, request.cardVersion, JSON.stringify(request.answers), request.waitlist],
      request.nameNotice,
    ),
  );
  // Stryker disable next-line ConditionalExpression: unreachable: join_invited always returns one row
  if (row === undefined) {
    return { kind: "not_found" };
  }
  return outcomeOf(row, []);
}

type InvitationRow = Omit<EventRow, "join_code"> & RulesRow & { access: CardEvent["access"] };

/**
 * The player's invitations (FR-133), soonest first: what the "You're invited" cards show. A guest passes the guest-list
 * and domain locks (ADR-145), so the cards show neither.
 */
export async function myInvitations(deps: JoinDeps, playerId: string): Promise<Invitation[]> {
  return withConnection(deps.pool, (client) =>
    withRequestContext(client, { playerId }, async () => {
      const { rows } = await client.query<InvitationRow>(
        `SELECT id, name_ar, name_en, venue_ar, venue_en, kind, timezone, starts_at, ends_at, status_now, access,
                false AS guest_list_only, '{}'::text[] AS email_domains, welcome_points, fields, name_display,
                name_audience
         FROM my_invitations()`,
      );
      return rows.map((row) => {
        const { joinCode: _code, ...event } = toEvent({ ...row, join_code: "" });
        return { ...event, access: row.access, join: rulesOf(row) };
      });
    }),
  );
}

/**
 * The player's events for the switcher (FR-122): active, pending and declined (so the decision shows, ADR-167), newest
 * join first, read under their own rules.
 */
export async function myEvents(deps: JoinDeps, playerId: string): Promise<MyEvent[]> {
  return withConnection(deps.pool, (client) =>
    withRequestContext(client, { playerId }, async () => {
      const { rows } = await client.query<
        Omit<EventRow, "status_now"> & {
          status_now: MyEvent["statusNow"];
          status: MyEvent["status"];
          waitlisted: boolean;
          score: string;
          balance: string;
          shop_open: boolean;
          rehearsal: boolean;
          banner: string | null;
        }
      >(
        `SELECT e.id, e.join_code, e.name_ar, e.name_en, e.venue_ar, e.venue_en, e.kind, e.timezone, e.starts_at,
                e.ends_at, event_status_now(e.status, e.starts_at, e.ends_at) AS status_now, n.status, n.waitlisted, n.score,
                n.balance, n.joined_via IS NOT DISTINCT FROM 'rehearsal' AS rehearsal, b.banner,
                s.event_id IS NOT NULL AS shop_open
         FROM enrollment n JOIN event e ON e.id = n.event_id LEFT JOIN own_event_banners() b ON b.event_id = e.id
              LEFT JOIN own_open_shops() s ON s.event_id = e.id
         WHERE n.player_id = $1 AND n.status IN ('active', 'pending', 'declined')
         ORDER BY n.joined_at DESC, n.id`,
        [playerId],
      );
      return rows.map((row) => ({
        ...toEvent({ ...row, status_now: "scheduled" }),
        statusNow: row.status_now,
        status: row.status,
        waitlisted: row.waitlisted,
        score: Number(row.score),
        balance: Number(row.balance),
        shopOpen: row.shop_open,
        rehearsal: row.rehearsal,
        branding: { banner: row.banner },
      }));
    }),
  );
}

export type LeaveOutcome = "left" | "not_found" | "cannot_leave";

/**
 * Leaves an event (FR-1703): an active or pending member becomes `left`, under the player's own rules; leaving again
 * is the same answer. A banned or removed player cannot leave, which would let them join again (T-208).
 */
export async function leaveEvent(
  deps: JoinDeps,
  playerId: string,
  eventId: string,
): Promise<LeaveOutcome> {
  return withConnection(deps.pool, (client) =>
    withRequestContext(client, { playerId }, async () => {
      const left = await client.query(
        `UPDATE enrollment SET status = 'left'
         WHERE event_id = $1 AND player_id = $2 AND status IN ('active', 'pending') RETURNING id`,
        [eventId, playerId],
      );
      // The answer describes what this request did: a ban landing just after it does not turn it into a refusal.
      if (left.rowCount === 1) {
        return "left";
      }
      const { rows } = await client.query<{ status: string }>(
        "SELECT status FROM enrollment WHERE event_id = $1 AND player_id = $2",
        [eventId, playerId],
      );
      const status = rows[0]?.status;
      if (status === undefined) {
        return "not_found";
      }
      return status === "left" ? "left" : "cannot_leave";
    }),
  );
}
