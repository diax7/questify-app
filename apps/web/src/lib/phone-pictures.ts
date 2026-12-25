import { teamImagePath, type PreviewPicture, type PreviewTeam } from "@questify/shared";
import { isRecord } from "#src/lib/is-record.ts";
import { FROM_A_TIMER, isTransientFailure, requestJson } from "#src/lib/post-json.ts";

/** How many are asked for side by side: an event with fifty prizes must not use up the team's reads at once. */
const AT_ONCE = 4;
/** A link is asked for again this long before it ends, so the phone never holds a dead one. */
const MARGIN_MS = 90_000;

/** On a slow line the logo is not kept back until the last prize has its link. */
const TOLD_AFTER_MS = 500;

const TOO_MANY = 429;

/**
 * The signed link of one picture from the team's own door, which gives it to a caller that asks for JSON: null when it
 * cannot be had, undefined when nobody answered for now. Never from the browser's store: the logo and the cover stand on
 * the page as well, at this same address, and the browser would answer with the picture it kept instead of its link.
 */
export async function askForPicture(
  { organizerId, eventId }: Readonly<{ organizerId: string; eventId: string }>,
  imageId: string,
): Promise<PreviewPicture | null | undefined> {
  const path = teamImagePath(organizerId, eventId, imageId);
  const headers = { accept: "application/json", ...FROM_A_TIMER };
  const answer = await requestJson("GET", path, undefined, headers, { cache: "no-store" });
  if (isTransientFailure(answer) || answer.status === TOO_MANY) return undefined;
  if (!answer.ok || !isRecord(answer.body)) return null;
  const { url, expiresAt } = answer.body;
  return typeof url === "string" && typeof expiresAt === "string" ? { url, expiresAt } : null;
}

/**
 * The links of the pictures on the phone. `want` names every picture it shows now; one that is new is asked for, in that
 * order. They are told together, once the last answer of a round is in, and on the way if that takes long: with each telling
 * the phone reads its screens again. A picture that was refused is told as none and not asked for twice; one that got no
 * answer is asked for again with the next `renew`.
 */
export function pictureBook(
  ask: (imageId: string) => Promise<PreviewPicture | null | undefined>,
  tell: (pictures: PreviewTeam["pictures"]) => void,
  now: () => number = Date.now,
) {
  const known = new Map<string, PreviewPicture | null>();
  const asked = new Set<string>();
  const missed = new Set<string>();
  const queue: string[] = [];
  let running = 0;
  let toldAt = 0;
  const endsSoon = ({ expiresAt }: PreviewPicture) => Date.parse(expiresAt) - MARGIN_MS <= now();
  const next = (): void => {
    while (running < AT_ONCE && queue.length > 0) {
      const id = queue.shift() as string;
      running += 1;
      void ask(id).then((picture) => {
        running -= 1;
        if (picture === undefined) missed.add(id);
        else known.set(id, picture);
        next();
        if (running > 0 && now() - toldAt < TOLD_AFTER_MS) return;
        toldAt = now();
        tell(Object.fromEntries(known));
      });
    }
  };
  const add = (ids: readonly string[]): void => {
    if (ids.length === 0) return;
    if (running === 0) toldAt = now();
    queue.push(...ids);
    next();
  };
  return {
    want: (ids: readonly string[]): void => {
      const fresh = ids.filter((id) => !asked.has(id));
      for (const id of fresh) asked.add(id);
      add(fresh);
    },
    /** Asks again for the links that end soon and for those that got no answer. */
    renew: (): void => {
      const ending = [...known].filter(([, picture]) => picture !== null && endsSoon(picture));
      const again = new Set([...ending.map(([id]) => id), ...missed]);
      missed.clear();
      add([...again].filter((id) => !queue.includes(id)));
    },
  };
}
