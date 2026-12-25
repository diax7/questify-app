import { apiError } from "#src/errors";
import { PREVIEW_MISSING, type PreviewAnswers, type PreviewScreen } from "#src/preview/messages";

/**
 * What of an event is closed to its players because a feature is off. `previewBodies` has no answer for such a read: the
 * phone then says what the server says, and the dashboard sends it to no screen that stands on one.
 */

const FEATURE_OFF = {
  status: 403,
  body: apiError("feature_off", {
    ar: "أوقف المنظِّم هذه الميزة في الفعالية.",
    en: "The organizer turned this off for the event.",
  }),
} as const;

/** The reads under the event's address that a feature can close, each with the server's own refusal. */
const CLOSED = {
  ranking: {
    status: 404,
    body: apiError("ranking_off", {
      ar: "الترتيب مخفي في هذه الفعالية.",
      en: "The ranking is hidden for this event.",
    }),
  },
  shop: FEATURE_OFF,
  maps: FEATURE_OFF,
  sessions: FEATURE_OFF,
} as const;
type Closable = keyof typeof CLOSED;

const isClosable = (part: string | undefined): part is Closable =>
  part !== undefined && Object.hasOwn(CLOSED, part);

/** Which of them an address is, if it is one. */
function closableAt(path: string): Closable | undefined {
  const part = /^\/v1\/events\/[^/]+\/([a-z]+)$/.exec(path)?.[1];
  return isClosable(part) ? part : undefined;
}

/**
 * What the app in the frame answers to a read the dashboard gave no answer to. The app reads the reason: a ranking that is
 * hidden is a word on its page, where an event that is not there sends the player out of it.
 */
export function previewRefusalOf(path: string): Readonly<{ status: number; body: unknown }> {
  const closed = closableAt(path);
  return closed === undefined ? PREVIEW_MISSING : CLOSED[closed];
}

/** The read that a screen stands on, where a feature can close it. */
const READ_OF: Readonly<Partial<Record<PreviewScreen, Closable>>> = {
  ranking: "ranking",
  rewards: "shop",
  map: "maps",
  agenda: "sessions",
};

/** Whether the event has this screen for its players. */
export function hasScreen(answers: PreviewAnswers, screen: PreviewScreen): boolean {
  const read = READ_OF[screen];
  return read === undefined || Object.keys(answers).some((path) => closableAt(path) === read);
}
