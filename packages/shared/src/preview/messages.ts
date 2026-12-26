import { z } from "zod";
import { apiError } from "#src/errors";

/**
 * What the dashboard and the player app in its frame say to each other (FR-1022). The app in the frame has no session, no
 * storage and no address it may call: everything it draws arrives in `answers`, and all it says back is where it stands.
 * Both sides read a message through this file and drop what it does not know.
 */

/** Every message carries it, so a word from anything else in either window is never taken for one. */
const channel = z.literal("questify.preview.1");
const CHANNEL = channel.value;

/** The language and the preview mark in the frame's address: `/play/event/{id}?preview=1&lang=ar`. */
export const PREVIEW_QUERY = { mark: "preview", on: "1", language: "lang" } as const;

/** The player's screens that the dashboard can bring the phone to. */
export const PREVIEW_SCREENS = [
  "home",
  "quests",
  "map",
  "rewards",
  "ranking",
  "info",
  "agenda",
  "page",
  "sponsor",
  "profile",
] as const;
export type PreviewScreen = (typeof PREVIEW_SCREENS)[number];

const place = z.strictObject({
  screen: z.enum(PREVIEW_SCREENS),
  /** Opens this quest's own sheet over the Quests screen. */
  questId: z.uuid().optional(),
  /** The quests as a list: it alone wears the look chosen for them, and players see the trail first. */
  view: z.literal("list").optional(),
  /** Whose page the sponsor's screen is. */
  sponsorId: z.uuid().optional(),
  /** The map that is shown, and the pin on it whose card is open. */
  mapId: z.uuid().optional(),
  pinId: z.uuid().optional(),
});
export type PreviewPlace = z.infer<typeof place>;

/** An answer of the API by its address, `/v1/me` or `/v1/events/{id}/home`, as the player's app would receive its body. */
const answers = z.record(z.string(), z.unknown());
export type PreviewAnswers = Readonly<Record<string, unknown>>;

const said = <Shape extends z.ZodRawShape>(shape: Shape) => z.strictObject({ channel, ...shape });

const fromPhone = z.discriminatedUnion("type", [
  /** The app has started and waits for its answers. */
  said({ type: z.literal("hello") }),
  /** The first screen is drawn. */
  said({ type: z.literal("ready") }),
  /** The screen the phone shows now; `other` is one the dashboard has no name for. */
  said({ type: z.literal("at"), screen: z.enum([...PREVIEW_SCREENS, "other"]) }),
  /** Somebody changed the language inside the phone: only the frame's owner can start it again in that language. */
  said({ type: z.literal("language"), language: z.enum(["ar", "en"]) }),
]);

const toPhone = z.discriminatedUnion("type", [
  /** Until the first ones come the app asks and waits; after an edit the open screen reads the new ones in place. */
  said({ type: z.literal("answers"), answers }),
  said({ type: z.literal("open"), place }),
  /** Plays the event's celebration once, as a player sees it. */
  said({ type: z.literal("celebrate") }),
]);

type Unmarked<Message> = Message extends unknown ? Omit<Message, "channel"> : never;
export type PhoneMessage = Unmarked<z.infer<typeof fromPhone>>;
export type DashboardMessage = Unmarked<z.infer<typeof toPhone>>;

/** The message as it is sent. */
export const phoneMessage = (message: PhoneMessage) => ({ channel: CHANNEL, ...message });
export const dashboardMessage = (message: DashboardMessage) => ({ channel: CHANNEL, ...message });

/** What the phone said, or undefined for anything that is not one of its messages. */
export function readPhoneMessage(data: unknown): PhoneMessage | undefined {
  const read = fromPhone.safeParse(data);
  return read.success ? read.data : undefined;
}

/** What the dashboard said, or undefined for anything that is not one of its messages. */
export function readDashboardMessage(data: unknown): DashboardMessage | undefined {
  const read = toPhone.safeParse(data);
  return read.success ? read.data : undefined;
}

/** What the app in the frame answers itself for anything but a read: nothing a person does in a preview happens. */
export const PREVIEW_REFUSAL = {
  status: 409,
  body: apiError("preview_only", { ar: "هذه معاينة فقط", en: "This is only a preview" }),
} as const;

/** And for a read of something that is not there: the server's own words. */
export const PREVIEW_MISSING = {
  status: 404,
  body: apiError("not_found", { ar: "لم نجد ما تبحث عنه.", en: "We couldn't find that." }),
} as const;
