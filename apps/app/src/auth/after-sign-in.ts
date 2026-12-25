import { parseJoinLink, parseRehearsalCode } from "@questify/shared";
import { viaOf } from "#src/join/door.ts";
import type { Via } from "#src/join/join-api.ts";
import { pendingInviteOf } from "#src/operator/station.ts";

const EVENT = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The card a sign-in was opened from. */
export type CardRoute =
  | Readonly<{ pathname: "/join/[code]"; params: Readonly<{ code: string; via: Via }> }>
  | Readonly<{ pathname: "/invite/[eventId]"; params: Readonly<{ eventId: string }> }>
  | Readonly<{ pathname: "/operator-invite/[token]"; params: Readonly<{ token: string }> }>;

/**
 * What names the card that is open now, for a step that comes in between and leads back to it by `cardAfter`: new terms.
 * Any other page has nothing of the kind.
 */
export function cardOpen(
  segments: readonly string[],
  { code, via, eventId, token }: Readonly<Record<string, unknown>>,
): Readonly<Record<string, string>> {
  const named = {
    join: { code, via },
    invite: { event: eventId },
    "operator-invite": { invite: token },
  };
  const open = Object.entries(named).find(([page]) => page === segments[0])?.[1] ?? {};
  return Object.fromEntries(
    Object.entries(open).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

/**
 * The card a finished sign-in goes back to, from the parameters it was opened with; null for one that was opened by
 * itself. They only name a screen, and anything that is not a code, an event or a token names none. A join tapped before
 * is not among them: it waits in memory (`waiting.ts`).
 */
export function cardAfter(params: Readonly<Record<string, unknown>>): CardRoute | null {
  const token = pendingInviteOf(params);
  if (token !== undefined) return { pathname: "/operator-invite/[token]", params: { token } };
  const { event, code, via } = params;
  if (typeof event === "string" && EVENT.test(event))
    return { pathname: "/invite/[eventId]", params: { eventId: event } };
  const known = typeof code === "string" ? (parseJoinLink(code) ?? parseRehearsalCode(code)) : null;
  return known === null
    ? null
    : { pathname: "/join/[code]", params: { code: known, via: viaOf(via) } };
}
