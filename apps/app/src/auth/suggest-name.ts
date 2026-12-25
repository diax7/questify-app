import { checkUsername, type Avatar, type MessageKey } from "@questify/shared";
import type { SignInEvent } from "#src/auth/sign-in-flow.ts";

/** Each avatar's name in the message table. */
export const AVATAR_NAMES: Readonly<Record<Avatar, MessageKey>> = {
  falcon: "avatar.falcon",
  fox: "avatar.fox",
  camel: "avatar.camel",
  owl: "avatar.owl",
  lantern: "avatar.lantern",
  "explorer-hat": "avatar.explorerHat",
};

/** The word a suggested name starts with: the avatar's own, and for the hat the one who wears it. */
export const NAME_WORDS: Readonly<Record<Avatar, MessageKey>> = {
  ...AVATAR_NAMES,
  "explorer-hat": "arrival.explorer",
};

/** A number of so many digits that never starts with a zero. */
function numberOf(digits: number, random: () => number): number {
  const least = 10 ** (digits - 1);
  return least + Math.floor(random() * 9 * least);
}

/**
 * A player name nobody has to invent: a word and a number, "Falcon_4821" (R12). After a name that was taken the number
 * grows by a digit, so a hall full of falcons never runs out of names. A word that cannot stand in a name, such as one
 * that is too long, leaves its place to `fallback`.
 */
export function suggestName(
  word: string,
  { taken = 0, fallback = word, random = Math.random }: Partial<Suggestion> = {},
): string {
  const number = numberOf(Math.min(4 + taken, 8), random);
  const name = `${word.trim().replace(/\s+/gu, "_")}_${number}`;
  return checkUsername(name).ok ? name : `${fallback}_${number}`;
}

type Suggestion = Readonly<{
  /** How many of our names were taken already. */
  taken: number;
  fallback: string;
  random: () => number;
}>;

/** How often a taken suggestion is replaced without a word, before the person hears of it. */
const QUIET_TRIES = 3;

type Attempt = Readonly<{
  name: string;
  /** The person wrote it, so nobody changes it behind their back. */
  own: boolean;
  /** The word of the chosen avatar. */
  word: string;
  create: (name: string) => Promise<SignInEvent>;
  random?: () => number;
}>;

const isTaken = (event: SignInEvent): boolean =>
  event.type === "refused" && event.nameTaken === true;

/**
 * Creates the account. A suggestion that is taken gives way to the next one by itself. A name the person wrote and that
 * is taken comes back with the server's words and the same name with a number, ready to be sent.
 */
export async function createNamed({
  name,
  own,
  word,
  create,
  random = Math.random,
}: Attempt): Promise<Readonly<{ event: SignInEvent; name: string }>> {
  let sent = name;
  for (let taken = 1; ; taken += 1) {
    const event = await create(sent);
    if (!isTaken(event)) return { event, name: sent };
    const next = suggestName(own ? name : word, { taken: own ? 0 : taken, fallback: word, random });
    if (own || taken > QUIET_TRIES) return { event, name: next };
    sent = next;
  }
}
