import {
  nameNoticeOf,
  playerNameDisplay,
  type JoinFieldKind,
  type JoinOption,
  type NameAudience,
  type NameDisplay,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";

type Texts = Readonly<{ ar: string | null; en: string | null }>;

/** A question people answer when they join, as `GET …/events/{eventId}/join` answers it. */
export type JoinField = Readonly<{
  id: string;
  kind: JoinFieldKind;
  label: Texts;
  required: boolean;
  /** What the answer is chosen from (ADR-171); null when it is written. */
  options: readonly JoinOption[] | null;
}>;

export type JoinRules = Readonly<{
  guestListOnly: boolean;
  emailDomains: readonly string[];
  welcomePoints: number | null;
}>;

/** How the event names its players, and who sees a full name (FR-1842). */
export type NamesSetting = Readonly<{ display: NameDisplay; audience: NameAudience }>;

export type JoinSetup = Readonly<{
  /** What a change of the questions is made against. */
  version: number;
  fields: readonly JoinField[];
  rules: JoinRules;
  /** `locked`: players who were not told that everyone sees their name are in, so it can only be shown to fewer. */
  names: NamesSetting & Readonly<{ locked: boolean }>;
  /** Somebody has joined or the event has started: the welcome bonus stays as it is. */
  welcomeLocked: boolean;
  /** How many are on the guest list. */
  guests: number;
}>;

/** Nobody is on the guest list yet, and the rule that lets in nobody else is off: first come the guests, then the rule. */
export const guestsFirst = ({ rules, guests }: JoinSetup): boolean =>
  guests === 0 && !rules.guestListOnly;

/** What the server knows about joining an event; undefined for anything else. */
export function readJoinSetup(body: unknown): JoinSetup | undefined {
  return isRecord(body) &&
    Array.isArray(body["fields"]) &&
    isRecord(body["rules"]) &&
    isRecord(body["names"])
    ? (body as unknown as JoinSetup)
    : undefined;
}

/** At most this many email domains an event (API.md). */
export const MOST_DOMAINS = 10;

/** The server's own rule for a domain: labels of letters, digits and dashes, and an ending of letters. */
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/** The domains typed, one in each line; commas and spaces part them too, and an "@" before one is let go. */
export const domainsOf = (text: string): readonly string[] =>
  text
    .split(/[\s,،]+/)
    .map((line) => line.replace(/^@/, "").toLowerCase())
    .filter((line) => line !== "");

/** The first thing typed that is no domain. */
export const wrongDomain = (text: string): string | undefined =>
  domainsOf(text).find((domain) => !DOMAIN.test(domain));

/** The welcome bonus is a whole number up to this, or there is none: an empty box. */
export const MOST_WELCOME = 100_000;
export const isWelcome = (points: number): boolean =>
  Number.isNaN(points) || (Number.isInteger(points) && points >= 1 && points <= MOST_WELCOME);

export const hasFullName = (fields: readonly JoinField[]): boolean =>
  fields.some(({ kind }) => kind === "full_name");

/** Whether every player sees a full name, which only those who were told so may be shown by. */
export const namesEveryone = ({ display, audience }: NamesSetting): boolean =>
  nameNoticeOf(display, audience) === "everyone";

/** How a player is named for the event's other players, and for its team. */
export const namedFor = ({ display, audience }: NamesSetting, viewer: "players" | "staff") =>
  viewer === "staff" ? display : playerNameDisplay(display, audience);
