import { formatNumber, joinList, type Language } from "@questify/shared";
import { nameFor, type EventView } from "#src/lib/events.ts";
import { isRecord } from "#src/lib/is-record.ts";
import type { Translate } from "#src/lib/language.ts";
import { isEmail } from "#src/lib/operators.ts";
import { visibleScope } from "#src/lib/visible-scope.ts";

/** The two seats of a team (FR-1013). */
export type Seat = "owner" | "editor";

/** The events somebody may open (FR-1724): null is every one, also those still to come. */
export type EventScope = readonly string[] | null;

type Person = Readonly<{ email: string; role: Seat; eventScope: EventScope }>;
export type Member = Person & Readonly<{ id: string }>;
export type Invite = Person & Readonly<{ id: string; expiresAt: string | null }>;
export type Team = Readonly<{ members: readonly Member[]; invites: readonly Invite[] }>;

function readPerson(row: Record<string, unknown>): Person | undefined {
  const { email, role, eventScope } = row;
  if (typeof email !== "string" || (role !== "owner" && role !== "editor")) {
    return undefined;
  }
  const scope = Array.isArray(eventScope)
    ? eventScope.filter((id): id is string => typeof id === "string")
    : null;
  return { email, role, eventScope: scope };
}

const readRows = <Row>(
  rows: unknown,
  id: string,
  read: (row: Record<string, unknown>, person: Person, id: string) => Row,
): readonly Row[] | undefined =>
  Array.isArray(rows)
    ? rows.flatMap((row: unknown) => {
        const person = isRecord(row) ? readPerson(row) : undefined;
        const key = isRecord(row) ? row[id] : undefined;
        return isRecord(row) && person !== undefined && typeof key === "string"
          ? [read(row, person, key)]
          : [];
      })
    : undefined;

/** The team of `GET …/members`, its owner first; undefined for anything else. */
export function readTeam(body: unknown): Team | undefined {
  const view = isRecord(body) ? body : {};
  const members = readRows(view["members"], "staffUserId", (_, person, id) => ({ ...person, id }));
  const invites = readRows(view["invites"], "id", ({ expiresAt }, person, id) => ({
    ...person,
    id,
    expiresAt: typeof expiresAt === "string" ? expiresAt : null,
  }));
  return members === undefined || invites === undefined
    ? undefined
    : {
        members: [
          ...members.filter(({ role }) => role === "owner"),
          ...members.filter(({ role }) => role !== "owner"),
        ],
        invites,
      };
}

/** The events somebody may open, in words: all of them, one or two by name, more of them by their number. */
export function scopeWords(
  scope: EventScope,
  events: readonly EventView[],
  language: Language,
  t: Translate,
): string {
  if (scope === null) {
    return t("staff.allEvents");
  }
  const theirs = events.filter(({ id }) => scope.includes(id));
  if (theirs.length === 0) {
    return t("staff.chosenEvents");
  }
  return theirs.length > 2
    ? t("office.eventsCount", { count: formatNumber(theirs.length, language) })
    : joinList(
        theirs.map((event) => nameFor(event, language)),
        language,
      );
}

/** The events to choose from; two of the same name are told apart by their join code. */
export function eventChoices(
  events: readonly EventView[],
  language: Language,
): readonly Readonly<{ value: string; label: string }>[] {
  const names = events.map((event) => nameFor(event, language));
  return events.map(({ id, joinCode }, at) => {
    const name = names[at] ?? "";
    const alone = names.indexOf(name) === names.lastIndexOf(name);
    return { value: id, label: alone ? name : `${name} (${joinCode})` };
  });
}

/** The most events the API takes for one person. */
export const SCOPE_MOST = 200;

export type InviteTyped = Readonly<{ email: string; scope: EventScope }>;
export type InviteField = "email" | "scope";

/** Whether somebody could open something: an empty choice is never the much wider "all events". */
export const opensSomething = (scope: EventScope, events: readonly EventView[]): boolean =>
  scope === null || visibleScope(scope, events).length > 0;

/** What of an invite cannot be sent as it is. */
export const inviteProblems = (
  { email, scope }: InviteTyped,
  events: readonly EventView[],
): readonly InviteField[] => [
  ...(isEmail(email) ? [] : (["email"] as const)),
  ...(opensSomething(scope, events) ? [] : (["scope"] as const)),
];

/** The events as they are sent: the ones that are still there. */
export const scopeBody = (scope: EventScope, events: readonly EventView[]): EventScope =>
  scope === null ? null : visibleScope(scope, events);

/** An invite as the API takes it: it says nothing about events when it is for all of them. */
export function inviteBody(
  { email, scope }: InviteTyped,
  events: readonly EventView[],
  language: Language,
): Readonly<{ email: string; lang: Language; eventScope?: readonly string[] }> {
  const chosen = scopeBody(scope, events);
  const invite = { email: email.trim(), lang: language };
  return chosen === null ? invite : { ...invite, eventScope: chosen };
}
