import type { Feeling } from "#src/operator/feel.ts";
import {
  admit,
  DOUBLE_TAP_MS,
  forget,
  HOLD_MS,
  keyFor,
  LOST_HOLD_MS,
  same,
  settled,
  type Scan,
  type ScanMemory,
} from "#src/operator/station-flow.ts";

/** How an answer looks, sounds and feels: one of the three, or none at all. */
export type Look = Exclude<Feeling, "read">;

/**
 * What the scanner shows: the picture, a code that is being checked, or an answer over it all. Both at once is a scan that
 * nobody answered and that has gone out again: its word stands until the server has spoken.
 */
export type Scene<Shown> = Readonly<{ checking: boolean; shown: Shown | null }>;

/**
 * What the server made of a code: an answer to show; none (`lost`), so the scan may yet count and goes out again under
 * its key; a no to the call itself (`refused`), with its reason when it gave one; or something the page takes over
 * (`taken`), such as the player's prizes at the desk, or the way out for an operator who was removed.
 */
export type Reply<Shown> =
  /** `after` is what follows from the answer, such as today's count: never before the answer itself is on the screen. */
  | Readonly<{ kind: "shown"; shown: Shown; after?: () => void }>
  /** `open` when nobody had looked at the scan yet: one that was sent before may have counted, so its key stays. */
  | Readonly<{ kind: "refused"; why?: string | undefined; open?: boolean }>
  | Readonly<{ kind: "lost" | "taken" }>;

export type ScannerDeps<Shown> = Readonly<{
  memory: { current: ScanMemory };
  /** `again`: this scan went out before and nobody answered, so the server may have counted it then. */
  send: (code: string, key: string, again: boolean) => Promise<Reply<Shown>>;
  /** What to show for something that is no player's code. */
  stray: () => Shown;
  /** What to show when the scan did not count, with the reason if the server gave one. */
  lost: (why?: string) => Shown;
  publish: (scene: Scene<Shown>) => void;
  feel: (feeling: Feeling) => void;
  now: () => number;
  fresh: () => string;
}>;

/**
 * The scanner's run (FR-923, FR-924): one code at a time, a key for each until the server has answered, and a result that
 * stays until a different code or a tap. The old result is gone the moment a new code is read, so a green one can never
 * be taken for the next person's. Only "not counted" stays while the same code is tried again: the picture in between
 * would look as if all was well.
 */
export function createScanner<Shown extends Readonly<{ look: Look }>>(
  deps: () => ScannerDeps<Shown>,
  /** The page opens with an answer on it, which is held like any other. */
  answered = false,
) {
  let asking = false;
  /** Since when the answer on the screen stands there. */
  let since = answered ? deps().now() : Number.NEGATIVE_INFINITY;
  /** How long nothing takes its place. */
  let hold = HOLD_MS;
  /** The scan the server turned away: the phone that is still held up does not ask it over and over, but a tap does. */
  let turnedAway: Scan | null = null;
  /** The scan nobody answered, with the word that stands on the screen for it. */
  let standing: Readonly<{ scan: Scan; shown: Shown }> | null = null;
  let here = true;

  const show = (shown: Shown) => {
    const { feel, now, publish } = deps();
    since = now();
    hold = shown.look === "lost" ? LOST_HOLD_MS : HOLD_MS;
    standing = null;
    publish({ checking: false, shown });
    feel(shown.look);
  };

  /** Puts the server's answer on the screen. No answer again leaves the word that `stood` there, the very same one. */
  const settle = (scan: Scan, reply: Reply<Shown>, stood: Shown | null) => {
    const { lost, publish } = deps();
    if (reply.kind === "taken") {
      standing = null;
      publish({ checking: false, shown: null });
    } else if (reply.kind === "shown") show(reply.shown);
    else if (reply.kind === "refused") show(lost(reply.why));
    else {
      const shown = stood ?? lost();
      show(shown);
      standing = { scan, shown };
    }
  };

  /**
   * What stays in mind of a scan: one that nobody answered goes out again at once, under its key; one that is still `open`
   * does so after a tap; any other is done.
   */
  const remember = (scan: Scan, reply: Reply<Shown>, practice: boolean) => {
    const { memory } = deps();
    const refused = reply.kind === "refused";
    if (reply.kind === "lost") memory.current = forget(memory.current, scan);
    else if (!practice && !(refused && reply.open)) memory.current = settled(memory.current, scan);
    turnedAway = refused ? scan : null;
  };

  const ask = async (scan: Scan, practice: boolean) => {
    const { feel, fresh, memory, now, publish, send } = deps();
    const sent = keyFor(memory.current, scan, now(), fresh);
    memory.current = sent.memory;
    asking = true;
    const stood = standing !== null && same(standing.scan, scan) ? standing.shown : null;
    publish({ checking: true, shown: stood });
    feel("read");
    const reply = await send(scan.code, sent.key, sent.again).catch((): Reply<Shown> => ({
      kind: "lost",
    }));
    asking = false;
    // Kept up to date also when the page is gone: the memory outlives it, and so does today's count.
    remember(scan, reply, practice);
    if (here) settle(scan, reply, stood);
    if (reply.kind === "shown") reply.after?.();
  };

  return {
    /** Every code the camera sees comes here, many times a second. */
    read(raw: string, place: string, practice: boolean): Promise<void> {
      const { memory, now, stray } = deps();
      const scan = { code: raw.trim(), place };
      const busy = asking || now() - since < hold;
      const { memory: next, action } = admit(memory.current, {
        ...scan,
        practice,
        now: now(),
        busy,
      });
      memory.current = next;
      if (action === "invalid") show(stray());
      return action === "send" ? ask(scan, practice) : Promise.resolve();
    },
    /** A tap: the picture is free again at once. Not by the second half of a double tap: this answer was never seen. */
    clear() {
      const { memory, now, publish } = deps();
      if (now() - since < DOUBLE_TAP_MS) return;
      since = Number.NEGATIVE_INFINITY;
      if (turnedAway !== null) memory.current = forget(memory.current, turnedAway);
      turnedAway = null;
      standing = null;
      publish({ checking: asking, shown: null });
    },
    /** The page comes and goes; an answer that finds it gone is not shown, heard or felt. */
    enter() {
      here = true;
      return () => {
        here = false;
      };
    },
  };
}
