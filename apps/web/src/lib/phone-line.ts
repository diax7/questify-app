import {
  PREVIEW_QUERY,
  dashboardMessage,
  hasScreen,
  readPhoneMessage,
  type DashboardMessage,
  type Language,
  type PhoneMessage,
  type PreviewAnswers,
  type PreviewPlace,
  type PreviewScreen,
} from "@questify/shared";

/**
 * What the frame may do: run its own scripts, and nothing else. Without an origin of its own it has no cookie, no storage
 * and no way into this page, and the server refuses it every address (`security-headers.ts`).
 */
export const PHONE_SANDBOX = "allow-scripts";

/** The player app as a live phone, in one language. */
export const phoneAddress = (eventId: string, language: Language): string => {
  const { mark, on, language: spoken } = PREVIEW_QUERY;
  return `/play/event/${eventId}?${new URLSearchParams({ [mark]: on, [spoken]: language })}`;
};

/**
 * How long the app may take from the moment its answers are there: in all, from its page having loaded to its first word,
 * and from that word to its first screen at least, however late it came. A slow connection is not a broken phone; a page
 * that loads and stays silent is one.
 */
export const PATIENCE_MS = { start: 40_000, speak: 10_000, draw: 10_000 } as const;

/** What the phone waits for next: its page, the app's first word, and its first screen. */
type Step = "load" | "speak" | "draw";

/** How long it waits for that, from now. */
function patience(step: Step, since: number): number {
  const left = since + PATIENCE_MS.start - Date.now();
  if (step === "speak") return Math.min(left, PATIENCE_MS.speak);
  return step === "draw" ? Math.max(left, PATIENCE_MS.draw) : left;
}

export type PhoneState = Readonly<{
  line: "starting" | "ready" | "failed";
  /** Where the phone stands; `other` is a screen the dashboard has no name for. */
  screen: PreviewScreen | "other";
}>;
const STARTING: PhoneState = { line: "starting", screen: "home" };

/** The frame's own window, by which alone its messages are known. */
type Frame = Readonly<{
  contentWindow: Readonly<{ postMessage: (data: unknown, origin: string) => void }> | null;
}>;
type Heard = Readonly<{ source: unknown; data: unknown }>;
type Page = Readonly<{
  addEventListener: (name: "message", listener: (event: Heard) => void) => void;
  removeEventListener: (name: "message", listener: (event: Heard) => void) => void;
}>;

/**
 * The dashboard's end of the line to the live phone: it tells the app what a player would be told, brings it to a screen,
 * and knows how it is doing. A page without an origin cannot be told apart by one, so a message is known by the window it
 * comes from and by its shape. For the same reason what is said to it names no origin: this page may frame nothing but
 * itself, so nobody else can be in there.
 */
export function createPhone() {
  const watchers = new Set<() => void>();
  let at = STARTING;
  let frame: Frame | null = null;
  let answers: PreviewAnswers | undefined;
  /** From `draw` on the app has started and can be told. */
  let step: Step = "load";
  /** When this frame had all it needs to start. */
  let since: number | undefined;
  /** The last place it was sent to. */
  let asked: PreviewPlace | undefined;
  /** What the app can do only once it has drawn itself: the last place it was sent to, and the celebration. */
  let waiting: Readonly<{ open?: PreviewPlace; celebrate?: true }> = {};
  let clock: ReturnType<typeof setTimeout> | undefined;

  const move = (next: Partial<PhoneState>) => {
    at = { ...at, ...next };
    for (const watcher of watchers) watcher();
  };
  const say = (message: DashboardMessage) =>
    frame?.contentWindow?.postMessage(dashboardMessage(message), "*");
  /** Its time runs only while the phone has all it needs: a slow read is not the phone's failure. */
  const watch = () => {
    clearTimeout(clock);
    if (frame === null || answers === undefined || at.line !== "starting") return;
    since ??= Date.now();
    clock = setTimeout(() => move({ line: "failed" }), patience(step, since));
  };
  const tell = () => {
    if (step === "draw" && answers !== undefined) say({ type: "answers", answers });
  };
  const start = () => {
    step = "draw";
    move(STARTING);
    watch();
    tell();
  };
  /** A screen that is closed with its feature is no player's, so an edit about it leaves the phone where it is. */
  const send = (place: PreviewPlace) => {
    if (answers !== undefined && hasScreen(answers, place.screen)) say({ type: "open", place });
  };
  const ready = () => {
    clearTimeout(clock);
    move({ line: "ready" });
    const { open, celebrate } = waiting;
    waiting = {};
    if (open !== undefined) send(open);
    if (celebrate) say({ type: "celebrate" });
  };
  const hear = (message: PhoneMessage, spoke: (language: Language) => void) => {
    if (message.type === "hello") start();
    if (message.type === "ready") ready();
    if (message.type === "at") move({ screen: message.screen });
    if (message.type === "language") spoke(message.language);
  };
  /** A phone that starts again comes back to where it stood, unless it is wanted elsewhere by then. */
  const remember = () => {
    const { screen } = at;
    if (screen === "home" || screen === "other") return;
    waiting = { open: asked?.screen === screen ? asked : { screen }, ...waiting };
  };
  return {
    subscribe: (watcher: () => void): (() => void) => {
      watchers.add(watcher);
      return () => void watchers.delete(watcher);
    },
    now: (): PhoneState => at,
    /** Hears the phone, and the language somebody chose in it, until the returned function is called. */
    listen: (page: Page, spoke: (language: Language) => void): (() => void) => {
      const listener = ({ source, data }: Heard) => {
        const phone = frame?.contentWindow;
        const message = source === phone && phone ? readPhoneMessage(data) : undefined;
        if (message !== undefined) hear(message, spoke);
      };
      page.addEventListener("message", listener);
      return () => page.removeEventListener("message", listener);
    },
    /** The phone's frame has come onto the page, or has left it (null). */
    stand: (next: Frame | null): void => {
      if (next === null) remember();
      frame = next;
      since = undefined;
      step = "load";
      move(STARTING);
      watch();
    },
    /** The frame's page has loaded: whether it is the app, only the app itself can say. */
    loaded: (): void => {
      if (step !== "load") return;
      step = "speak";
      watch();
    },
    /** What the player is told from now on. */
    bring: (next: PreviewAnswers | undefined): void => {
      const first = answers === undefined;
      answers = next;
      if (first) watch();
      tell();
    },
    /** Brings the phone to a place, and closes what somebody opened over it. */
    open: (place: PreviewPlace): void => {
      asked = place;
      if (at.line === "ready") send(place);
      else waiting = { ...waiting, open: place };
    },
    celebrate: (): void => {
      if (at.line === "ready") say({ type: "celebrate" });
      else waiting = { ...waiting, celebrate: true };
    },
  };
}

export type Phone = ReturnType<typeof createPhone>;
