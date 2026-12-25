import {
  formatNumber,
  type Language,
  type MessageKey,
  type OperatorActivityRow,
} from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import type { Translate } from "#src/lib/language.ts";
import { textFor, type CategoryView } from "#src/lib/quests.ts";

/** FR-908: the abilities in the API's order (apps/api/src/operators/operators.ts). */
export const ABILITIES = [
  "scan_quests",
  "award",
  "hand_over",
  "review",
  "help_desk",
  "write_nfc",
  "show_rotating_qr",
] as const;
export type Ability = (typeof ABILITIES)[number];

/** FR-1720: the presets an invite carries. */
export const PRESETS = ["full", "scanner", "prize_desk", "moderator"] as const;
export type Preset = (typeof PRESETS)[number];

export type InviteKind = "personal" | "batch" | "email";

/** An operator as the API lists it. */
export type OperatorView = Readonly<{
  id: string;
  playerId: string;
  username: string;
  /** The character they wear. */
  avatar: string;
  /** The frame around it, null when none is worn; an API from before 0256 leaves it out. */
  frame?: string | null;
  abilities: readonly string[];
  canPlay: boolean;
  questIds: readonly string[];
  claimedVia: Readonly<{ inviteId: string; label: string }> | null;
}>;

/** An invite as the API lists it; `url` only for the owner, only while a personal invite is open. */
export type InviteView = Readonly<{
  id: string;
  kind: "personal" | "email";
  label: string;
  email: string | null;
  abilities: readonly string[];
  status: "open" | "claimed" | "revoked" | "expired";
  /** `username` is null for an account deleted since (T-217). */
  claimedBy: Readonly<{ username: string | null }> | null;
  /** The code or invite can be used until then. */
  expiresAt: string;
  url?: string;
}>;

/** The event's operators, and the codes and invites that make somebody one. */
export type Team = Readonly<{
  operators: readonly OperatorView[];
  invites: readonly InviteView[];
}>;

const areRows = (value: unknown): boolean =>
  Array.isArray(value) && value.every((row) => isRecord(row) && typeof row["id"] === "string");

/** `GET …/operators`; undefined when the answer is not that shape. */
export const readTeam = (body: unknown): Team | undefined =>
  isRecord(body) && areRows(body["operators"]) && areRows(body["invites"])
    ? (body as Team)
    : undefined;

/** The ids of the codes the server has just made; none for any other answer. */
export function madeIds(body: unknown): readonly string[] {
  const ids = isRecord(body) ? body["ids"] : undefined;
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

/** A snake_case API value as the camelCase segment message keys use (`scan_quests` → `scanQuests`). */
export function keySegment(value: string): string {
  return value.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
}

export const abilityKey = (ability: string): MessageKey =>
  `operators.ability.${keySegment(ability)}` as MessageKey;

export const presetKey = (preset: Preset): MessageKey =>
  `operators.preset.${keySegment(preset)}` as MessageKey;

/** What a set of abilities is called in a list: all of them, the only one by its name, or how many there are. */
export function permissionsText(
  abilities: readonly string[],
  t: Translate,
  language: Language,
): string {
  const known = ABILITIES.filter((ability) => abilities.includes(ability));
  const [only] = known;
  if (known.length === ABILITIES.length) {
    return t("operators.preset.full");
  }
  return known.length === 1 && only !== undefined
    ? t(abilityKey(only))
    : t("liveOps.permissions", { count: formatNumber(known.length, language) });
}

/** The most characters of a code's name, and the most codes of one batch, as the API takes them. */
export const CODE_NAME_MAX = 56;
export const BATCH_MOST = 100;
export const EMAIL_MAX = 254;

/** Whether a text can be an email address; whether somebody reads it, only the mail knows. */
export const isEmail = (typed: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.trim()) && typed.trim().length <= EMAIL_MAX;

/** The body that creates invites of a kind; the fields the kind does not use are left out. */
export function inviteBody(
  draft: Readonly<{
    kind: InviteKind;
    label: string;
    count: number;
    email: string;
    preset: Preset;
  }>,
  language: Language,
): Record<string, unknown> {
  switch (draft.kind) {
    case "personal":
      return { kind: "personal", label: draft.label.trim(), preset: draft.preset };
    case "batch":
      return { kind: "batch", label: draft.label.trim(), count: draft.count, preset: draft.preset };
    case "email":
      return { kind: "email", email: draft.email.trim(), preset: draft.preset, lang: language };
  }
}

/** A code that can be shown and printed: the owner was given its address. */
export type OpenCode = InviteView & Readonly<{ url: string }>;

export const isOpenCode = (invite: InviteView): invite is OpenCode =>
  invite.status === "open" && invite.url !== undefined;

/** What is copied: the address of one code, or every address of a batch on a line of its own, behind its name. */
export const codesText = (codes: readonly OpenCode[]): string =>
  codes.length === 1
    ? (codes[0]?.url ?? "")
    : codes.map(({ label, url }) => `${label}: ${url}`).join("\n");

/**
 * The name of a code or invite: what the owner called it, or as much of the email as the API shows. The address itself is
 * gone once the invite is over; what is shown of it stays in its label.
 */
export const inviteName = ({ kind, label, email }: InviteView): string =>
  kind === "email" ? (email ?? label) : label;

/** One line of the page: an operator with what they did, or a code or invite nobody is an operator through. */
export type TeamRow =
  | Readonly<{
      kind: "operator";
      id: string;
      operator: OperatorView;
      /** The name of the code or invite they came through; null when it says nothing. */
      through: string | null;
      did: OperatorActivityRow | null;
    }>
  | Readonly<{ kind: "invite"; id: string; invite: InviteView }>;

/** Where a line belongs: people who are in, codes and invites that wait for somebody, and those that are done with. */
export const TEAM_GROUPS = ["joined", "open", "old"] as const;
export type TeamGroup = (typeof TEAM_GROUPS)[number];

export function groupOf(row: TeamRow): TeamGroup {
  if (row.kind === "operator") {
    return "joined";
  }
  return row.invite.status === "open" ? "open" : "old";
}

/** What a line is found by: a person's name, and what their code or invite is called. */
export const wordsOf = (row: TeamRow): readonly (string | null)[] =>
  row.kind === "operator" ? [row.operator.username, row.through] : [inviteName(row.invite)];

/**
 * Everybody at the stations and everything that can bring somebody there, in one list: first the operators, whoever did
 * something last on top (`did` has that order), then what can still be used, then the rest. A code or invite somebody is
 * an operator through is told in their own line.
 */
export function teamRows(
  { operators, invites }: Team,
  did: readonly OperatorActivityRow[],
): readonly TeamRow[] {
  const place = new Map(did.map(({ id }, at) => [id, at]));
  const placeOf = ({ id }: OperatorView): number => place.get(id) ?? did.length;
  const used = new Set(operators.map(({ claimedVia }) => claimedVia?.inviteId));
  const people = operators
    .toSorted((one, other) => placeOf(one) - placeOf(other))
    .map((operator): TeamRow => {
      const invite = invites.find(({ id }) => id === operator.claimedVia?.inviteId);
      return {
        kind: "operator",
        id: operator.id,
        operator,
        through: invite === undefined ? null : inviteName(invite) || null,
        did: did.find(({ id }) => id === operator.id) ?? null,
      };
    });
  const waiting = invites
    .filter(({ id }) => !used.has(id))
    .map((invite): TeamRow => ({ kind: "invite", id: invite.id, invite }));
  return [
    ...people,
    ...TEAM_GROUPS.flatMap((group) => waiting.filter((row) => groupOf(row) === group)),
  ];
}

/** A quest an operator can be limited to. */
export type Station = Readonly<{ id: string; title: string }>;

/** The quests that are done by an operator's scan, in the event's order. */
export const stationsOf = (
  categories: readonly CategoryView[],
  language: Language,
): readonly Station[] =>
  categories.flatMap(({ quests }) =>
    quests
      .filter(({ verification }) => verification.includes("my_qr"))
      .map(({ id, title }) => ({ id, title: textFor(title, language) })),
  );

/** What an operator may do, as the owner's form holds and sends it. No quest chosen means every quest. */
export type Permissions = Readonly<{
  abilities: readonly string[];
  canPlay: boolean;
  questIds: readonly string[];
}>;

const holdsSame = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((item) => other.includes(item));

/** Whether two sets of permissions say the same, in whatever order they were chosen. */
export const samePermissions = (one: Permissions, other: Permissions): boolean =>
  one.canPlay === other.canPlay &&
  holdsSame(one.abilities, other.abilities) &&
  holdsSame(one.questIds, other.questIds);

/** An operator's abilities with one turned on or off, kept in the API's order. */
export function withAbility(
  abilities: readonly string[],
  ability: Ability,
  on: boolean,
): Ability[] {
  return ABILITIES.filter((item) => (item === ability ? on : abilities.includes(item)));
}
