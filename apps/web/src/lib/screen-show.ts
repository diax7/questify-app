import {
  isEmpty,
  sceneAnswerOf,
  steadyOffset,
  type RunningScene,
  type SceneAnswer,
} from "#src/lib/big-screen.ts";
import type { PostResult } from "#src/lib/post-json.ts";
import { nextBoard, type Board } from "#src/lib/screen-board.ts";
import { mayReload } from "#src/lib/screen-life.ts";
import { revealStart } from "#src/lib/screen-reveal.ts";
import { errorCodeOf } from "#src/lib/sign-in-errors.ts";

/** How long one scene stays up before the next (fixed, ADR-365), and how often the screen reads. */
export const SCENE_MS = 15_000;
export const SCENE_POLL_MS = 3000;
/** One photo, or one page of sponsors, stays up for this long: a third of a turn and the read that ends it. */
export const TURN_PART_MS = 5200;
/** A rate-limited screen waits this long before its next read. */
export const SLOWED_MS = 6000;
/** A scene with nothing to show, or one that could not be read, is looked at again after this long. */
export const ASIDE_MS = 20_000;
/** Never two reads closer together than this, whatever is left of a turn. */
const MIN_WAIT_MS = 250;

/** A scene's last good answer, and when it arrived on this page's clock. */
export type Kept = Readonly<{ answer: SceneAnswer; at: number }>;
type PerScene<T> = Readonly<Partial<Record<RunningScene, T>>>;

/** All that a running big screen shows. It is above the scenes, so a scene that comes back knows what it last showed. */
export type Show = Readonly<{
  /** The scene that is up, or none while no scene has anything to show. */
  open: RunningScene | undefined;
  /** Goes up by one at every change of scene, and every 15 seconds for a scene that stays. */
  turn: number;
  kept: PerScene<Kept>;
  board: Board | null;
  /** When the winners' reveal started here, or null when the list shows whole. */
  revealedAt: number | null;
  /** When what is on the screen was last confirmed by an answer; null while there is nothing to confirm. */
  freshAt: number | null;
}>;

export const FIRST_SHOW: Show = {
  open: undefined,
  turn: 0,
  kept: {},
  board: null,
  revealedAt: null,
  freshAt: null,
};

export type ShowDeps = Readonly<{
  read: (scene: RunningScene) => Promise<PostResult>;
  now: () => number;
  /** Runs `act` after `ms` milliseconds; the function it returns takes that back. */
  later: (act: () => void, ms: number) => () => void;
  onShow: (show: Show) => void;
  /** The device is no longer paired. */
  onUnpaired: () => void;
  /** Loads the page again (`mayReload`). */
  reload: () => void;
}>;

/** What one read found: something to show, nothing to show, no answer, a request to slow down, or no pairing. */
type Found = "full" | "empty" | "failed" | "slowed" | "gone";

/** Whether a scene may be looked at again. One set aside for longer than ever happens: the device's clock was put back. */
const isReady = (until: number, now: number): boolean => until <= now || until > now + ASIDE_MS;

/**
 * The scenes to look at for the next turn, in the picked order after the open one. One found empty a moment ago is left
 * out. With no scene up, the one that has waited longest is looked at, so the screen always knows within seconds.
 */
export function aheadOf(
  scenes: readonly RunningScene[],
  open: RunningScene | undefined,
  aside: PerScene<number>,
  now: number,
): readonly RunningScene[] {
  const start = open === undefined ? -1 : scenes.indexOf(open);
  const others = [...scenes.slice(start + 1), ...scenes.slice(0, Math.max(start, 0))];
  const ready = others.filter((scene) => isReady(aside[scene] ?? 0, now));
  if (ready.length > 0 || open !== undefined) {
    return ready;
  }
  return others.toSorted((a, b) => (aside[a] ?? 0) - (aside[b] ?? 0)).slice(0, 1);
}

/** The server heard the question and will not answer it for this event (an older one does not know a new scene). */
const refused = (result: PostResult): boolean =>
  !result.ok && result.status !== undefined && result.status >= 400 && result.status < 500;

/** When the screen was last confirmed, after an answer about `scene`: only the scene that is up confirms what is up. */
const freshAfter = (show: Show, scene: RunningScene, now: number): number | null =>
  show.open === undefined || show.open === scene ? now : show.freshAt;

/** The finale and Cheers run on the server's clock: an answer keeps the offset known before it (`steadyOffset`). */
function onOneClock(answer: SceneAnswer, before: SceneAnswer | undefined, tripMs: number) {
  if (answer.scene !== "finale" && answer.scene !== "cheers") {
    return answer;
  }
  const known = before !== undefined && "clockOffset" in before ? before : answer;
  return { ...answer, clockOffset: steadyOffset(known.clockOffset, answer.clockOffset, tripMs) };
}

/**
 * An answer folded into the show: the board and the reveal are worked out from it and the one before. It was asked for at
 * `asked` and came at `now`.
 */
function foldAnswer(show: Show, read: SceneAnswer, asked: number, now: number): Show {
  const answer = onOneClock(read, show.kept[read.scene]?.answer, now - asked);
  const kept = { ...show.kept, [answer.scene]: { answer, at: now } };
  const next = { ...show, kept, freshAt: freshAfter(show, answer.scene, now) };
  if (answer.scene === "ranking" && answer.shut === null) {
    return { ...next, board: nextBoard(show.board, answer.rows, now) };
  }
  if (answer.scene === "finale") {
    const before = show.kept.finale;
    const seen =
      before?.answer.scene === "finale"
        ? { finale: before.answer.finale, at: before.at }
        : undefined;
    return { ...next, revealedAt: revealStart(seen, answer.finale, now, show.revealedAt) };
  }
  return next;
}

/** A refusal folded into the show: what the scene showed is no longer true, and the screen is in touch all the same. */
function foldRefusal(show: Show, scene: RunningScene, now: number): Show {
  const { [scene]: _gone, ...kept } = show.kept;
  return { ...show, kept, freshAt: freshAfter(show, scene, now) };
}

/** The answers of the scenes on the list; one that left the list is forgotten. */
function keepOnly(kept: Show["kept"], scenes: readonly RunningScene[]): Show["kept"] {
  const left: Partial<Record<RunningScene, Kept>> = {};
  for (const scene of scenes) {
    const one = kept[scene];
    if (one !== undefined) {
      left[scene] = one;
    }
  }
  return left;
}

/**
 * Runs the big screen (T-504, ADR-855): one loop, one read every 3 seconds. While a scene's turn lasts, the read is the
 * open scene's. When the turn ends, the read is the next scene's, and that scene goes up with its answer already here; one
 * with nothing to show is passed by at once. A scene that cannot be read is set aside and the open one stays, so a lost
 * connection never clears the screen. `run` may be called again with a new list at any time.
 */
export class ShowRunner {
  readonly #deps: ShowDeps;
  readonly #startedAt: number;
  #show = FIRST_SHOW;
  #scenes: readonly RunningScene[] = [];
  #aside: PerScene<number> = {};
  /** When the open scene's turn began. */
  #since: number;
  #busy = false;
  /** The list changed under a read: look again at once. */
  #hurry = false;
  #stopped = false;
  #cancel: () => void = () => undefined;

  constructor(deps: ShowDeps) {
    this.#deps = deps;
    this.#startedAt = deps.now();
    this.#since = this.#startedAt;
  }

  /** Runs these scenes from now on. The open one stays up while it is still on the list. */
  run(scenes: readonly RunningScene[]): void {
    const idle = this.#scenes.length === 0;
    this.#scenes = scenes;
    this.#aside = {};
    if (scenes.length === 0) {
      this.#cancel();
      this.#set({ ...FIRST_SHOW, turn: this.#show.turn + 1 });
      return;
    }
    if (idle) {
      this.#set({ ...this.#show, freshAt: this.#deps.now() });
    }
    const outdated = this.#show.open === undefined || !scenes.includes(this.#show.open);
    this.#hurry = this.#busy && outdated;
    if (!this.#busy && outdated) {
      this.#cancel();
      void this.#step();
    }
  }

  stop(): void {
    this.#stopped = true;
    this.#cancel();
  }

  #set(next: Show): void {
    this.#show = next;
    this.#deps.onShow(next);
  }

  /** Reads one scene and keeps what it answered. One that is not on the list, or left it meanwhile, has nothing to show. */
  async #look(scene: RunningScene): Promise<Found> {
    if (!this.#scenes.includes(scene)) {
      return "empty";
    }
    const asked = this.#deps.now();
    const result = await this.#deps.read(scene);
    const code = errorCodeOf(result.body);
    if (this.#stopped || code === "device_unpaired") {
      return "gone";
    }
    if (code === "too_many_attempts") {
      return "slowed";
    }
    if (!this.#scenes.includes(scene)) {
      return "empty";
    }
    const found = this.#keep(scene, result, asked);
    this.#aside = {
      ...this.#aside,
      [scene]: found === "full" ? 0 : this.#deps.now() + ASIDE_MS,
    };
    return found;
  }

  #keep(scene: RunningScene, result: PostResult, asked: number): "full" | "empty" | "failed" {
    const now = this.#deps.now();
    const answer = result.ok ? sceneAnswerOf(scene, result.body, now) : undefined;
    if (answer !== undefined) {
      this.#set(foldAnswer(this.#show, answer, asked, now));
      return isEmpty(answer) ? "empty" : "full";
    }
    if (!refused(result)) {
      return "failed";
    }
    this.#set(foldRefusal(this.#show, scene, now));
    return "empty";
  }

  /** Puts a scene up, or lets the open one stay for another turn; the page may load itself again here. */
  #begin(scene: RunningScene): void {
    const now = this.#deps.now();
    const at = this.#show.kept[scene]?.at ?? now;
    const from = this.#show.open;
    this.#since = now;
    this.#set({
      ...this.#show,
      open: scene,
      turn: this.#show.turn + 1,
      kept: keepOnly(this.#show.kept, this.#scenes),
      freshAt: at,
    });
    if (mayReload({ upMs: now - this.#startedAt, ageMs: now - at, from, to: scene })) {
      this.stop();
      this.#deps.reload();
    }
  }

  /**
   * Ends a turn: the next scene with something to show goes up, else the open one stays, else none is up. With a new list
   * given under a read, the next step decides, and until then what is up stays up.
   */
  async #turn(): Promise<Found> {
    const { open } = this.#show;
    for (const scene of aheadOf(this.#scenes, open, this.#aside, this.#deps.now())) {
      const found = await this.#look(scene);
      if (found === "full") {
        this.#begin(scene);
      }
      if (found !== "empty") {
        return found;
      }
    }
    return open === undefined || this.#hurry ? "empty" : this.#stay(open);
  }

  /** No other scene has anything to show: the open one is read again and stays, or goes when it is empty too. */
  async #stay(open: RunningScene): Promise<Found> {
    const found = await this.#look(open);
    if (found === "full") {
      this.#begin(open);
    } else if (found === "empty") {
      this.#set({
        ...this.#show,
        open: undefined,
        turn: this.#show.turn + 1,
        kept: keepOnly(this.#show.kept, this.#scenes),
      });
    }
    return found;
  }

  async #next(): Promise<Found> {
    const { open } = this.#show;
    const up = this.#deps.now() - this.#since;
    // Up for less than no time: the device's clock was put back, by hours perhaps, and the turn would last as long.
    const over = open === undefined || up < 0 || up >= SCENE_MS;
    const found = over ? "empty" : await this.#look(open);
    return found === "empty" ? this.#turn() : found;
  }

  async #step(): Promise<void> {
    this.#busy = true;
    const found = await this.#next();
    this.#busy = false;
    if (found === "gone") {
      if (!this.#stopped) {
        this.stop();
        this.#deps.onUnpaired();
      }
      return;
    }
    if (!this.#stopped && this.#scenes.length > 0) {
      this.#cancel = this.#deps.later(() => void this.#step(), this.#wait(found));
    }
    this.#hurry = false;
  }

  /** How long until the next read: at once for a new list, else 3 seconds or what is left of the turn. */
  #wait(found: Found): number {
    if (this.#hurry) {
      return 0;
    }
    if (found === "slowed") {
      return SLOWED_MS;
    }
    const left = this.#since + SCENE_MS - this.#deps.now();
    const turnEnds = this.#show.open !== undefined && left > 0 && left < SCENE_POLL_MS;
    return turnEnds ? Math.max(MIN_WAIT_MS, left) : SCENE_POLL_MS;
  }
}
