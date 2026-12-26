import type { LocalizedText } from "@questify/shared";
import type { Session } from "#src/api/session.ts";
import { randomUuid } from "#src/api/uuid.ts";
import { renewPurse } from "#src/event/purse-read.ts";
import {
  acceptDeskSale,
  acceptHandover,
  declineDeskSale,
  declineHandover,
  type NotDone,
} from "#src/event/shop-api.ts";
import type { Held } from "#src/souk/desk-tickets.ts";

type Asker = Pick<Session, "request">;

/**
 * What became of something the desk held out: the player has it, it went (with the server's words when they had said yes to
 * it), or why nobody can say.
 */
export type Came =
  | Readonly<{ kind: "taken" }>
  | Readonly<{ kind: "gone"; problem?: LocalizedText | null }>
  | NotDone;

type Yes = Readonly<{ key: string; held: Held }> & {
  asking: Promise<Came> | undefined;
  /** The player has said Not now since. */
  takenBack: boolean;
};

/**
 * What the player said yes to and was not told the end of, each with its one key: it may be paid already. So it outlives the
 * page it was pressed on, also when the answer came after that page had gone, and is only ever asked for again with that
 * key: the server says the same once more.
 */
const untold = new Map<string, Yes>();

/** What an earlier visit to the page has left open. */
export const untoldYeses = (): readonly Held[] => [...untold.values()].map(({ held }) => held);
/** The player has seen what came of it. The next yes to the same thing is a new one. */
export const noteTold = (id: string): void => void untold.delete(id);
export const forgetYeses = (): void => untold.clear();

/** The player has paid the desk for something: what they can spend is asked for, whatever page they are on by then. */
export function paidFor(session: Asker, { from, item: { eventId } }: Held): void {
  if (from === "sale" && eventId !== null) renewPurse(session, eventId);
}

/** Sends a yes. Whoever asks while it is on its way gets the same answer, and nothing is paid twice. */
function ask(session: Asker, yes: Yes): Promise<Came> {
  const { from, item } = yes.held;
  const accept = from === "sale" ? acceptDeskSale : acceptHandover;
  yes.asking ??= accept(session, item.id, yes.key).then((answer): Came => {
    yes.asking = undefined;
    if (answer.kind !== "done") return answer;
    paidFor(session, yes.held);
    return { kind: "taken" };
  });
  return yes.asking;
}

/** Accept or Pay. */
export function sayYes(session: Asker, held: Held): Promise<Came> {
  const { id } = held.item;
  const yes = untold.get(id) ?? { key: randomUuid(), held, asking: undefined, takenBack: false };
  yes.takenBack = false;
  untold.set(id, yes);
  return ask(session, yes);
}

/**
 * What came of something the desk holds out no longer. A yes whose end was not told is asked for again: it can take nothing
 * any more, and tells whether it had. That it had not is news only to a player who still wanted it.
 */
export async function cameOf(session: Asker, { item }: Held): Promise<Came> {
  const yes = untold.get(item.id);
  if (yes === undefined) return { kind: "gone" };
  const answer = await ask(session, yes);
  if (answer.kind !== "refused") return answer;
  return yes.takenBack ? { kind: "gone" } : { ...answer, kind: "gone" };
}

/** Not now. The offer is let go before anything else is asked, so nothing is taken against the player's word. */
export async function sayNo(session: Asker, held: Held): Promise<Came> {
  const yes = untold.get(held.item.id);
  if (yes !== undefined) yes.takenBack = true;
  const leave = held.from === "sale" ? declineDeskSale : declineHandover;
  const answer = await leave(session, held.item.id);
  return answer.kind === "done" ? cameOf(session, held) : answer;
}
