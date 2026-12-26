import { eventImagePath, passportLogoPath, type ImageSize } from "@questify/shared";
import type { AuthedResult } from "#src/api/session.ts";

/** How long before its end a signed URL is read again: an image that starts loading keeps a working link. */
const MARGIN_MS = 30_000;
const MOST_KEPT = 200;

/**
 * Stands in place of an image id for the logo of an event the player has a stamp of (FR-709): it has a door of its own, which
 * stays open to them after the event has ended and after they have left it.
 */
export const PASSPORT_LOGO = "passport-logo";

/** The small copy of a picture is made for a place up to this wide (`IMAGE_SIZES`). */
const SMALL_UP_TO = 200;

/** The size to ask for in a place this wide; undefined for the picture itself. An event's banner has a `medium` one too. */
export const sizeFor = (width: number): ImageSize | undefined =>
  width > SMALL_UP_TO ? undefined : "small";

/** The address of the picture itself, by that of one of its copies. */
export const wholePicture = (path: string): string => path.split("?")[0] ?? path;

const pathOf = (eventId: string, imageId: string, size?: ImageSize): string =>
  imageId === PASSPORT_LOGO ? passportLogoPath(eventId) : eventImagePath(eventId, imageId, size);

const keyOf = (eventId: string, imageId: string, size?: ImageSize): string =>
  `${eventId}/${imageId}/${size ?? "whole"}`;

export type SignedImage = Readonly<{ url: string; expiresAt: number }>;

type Request = (request: Readonly<{ method: "GET"; path: string }>) => Promise<AuthedResult>;

/** Over https; or, in a browser, from the very site the app itself came from, which a computer in development has. */
function isTrusted(url: string): boolean {
  const { location } = globalThis as { location?: Readonly<{ origin?: string }> };
  return (
    url.startsWith("https://") || (!!location?.origin && url.startsWith(`${location.origin}/`))
  );
}

const answerOf = (result: AuthedResult): SignedImage | null => {
  if (result.kind !== "ok") return null;
  const body = result.body as { url?: unknown; expiresAt?: unknown } | undefined;
  const expiresAt = typeof body?.expiresAt === "string" ? Date.parse(body.expiresAt) : Number.NaN;
  return typeof body?.url === "string" && isTrusted(body.url) && !Number.isNaN(expiresAt)
    ? { url: body.url, expiresAt }
    : null;
};

/**
 * The signed URLs of organizer images (ADR-829), one read per image and size while its URL lasts: the app asks the event's image
 * door for JSON (never following a redirect with its token) and draws the bucket's URL itself. A refusal, no bucket or
 * no network gives null, and the caller draws Questify's own art.
 */
export function createImageUrls(request: Request, now: () => number = Date.now) {
  const get = (path: string) => request({ method: "GET", path });
  /** A server from before a size answers 404 to it: then the whole picture is asked for. */
  const ask = async (path: string): Promise<SignedImage | null> => {
    const result = await get(path);
    const whole = wholePicture(path);
    const unknown = whole !== path && result.kind === "error" && result.status === 404;
    return answerOf(unknown ? await get(whole) : result);
  };
  const kept = new Map<string, SignedImage>();
  const pending = new Map<string, Promise<SignedImage | null>>();
  const drawn = new Set<string>();
  const fresh = (key: string): SignedImage | undefined => {
    const found = kept.get(key);
    return found !== undefined && found.expiresAt - MARGIN_MS > now() ? found : undefined;
  };
  return {
    /** A URL still good now, without asking: what a screen draws at once on a second visit. */
    known: (eventId: string, imageId: string, size?: ImageSize): SignedImage | undefined =>
      fresh(keyOf(eventId, imageId, size)),
    /** The picture at this URL is on the screen: the phone holds it now, and draws it at once the next time. */
    drew: (url: string): void => {
      if (drawn.size >= MOST_KEPT) drawn.clear();
      drawn.add(url);
    },
    wasDrawn: (url: string): boolean => drawn.has(url),
    read: (eventId: string, imageId: string, size?: ImageSize): Promise<SignedImage | null> => {
      const key = keyOf(eventId, imageId, size);
      const found = fresh(key);
      if (found !== undefined) return Promise.resolve(found);
      const waiting = pending.get(key);
      if (waiting !== undefined) return waiting;
      const asked = ask(pathOf(eventId, imageId, size))
        .catch(() => null)
        .then((answer) => {
          pending.delete(key);
          if (answer !== null) {
            if (kept.size >= MOST_KEPT) kept.clear();
            kept.set(key, answer);
          }
          return answer;
        });
      pending.set(key, asked);
      return asked;
    },
  };
}
