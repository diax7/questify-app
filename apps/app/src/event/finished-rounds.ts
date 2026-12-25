import { windowOpen, type PendingResult, type ResultAnswer } from "#src/event/games.ts";
import type { Refused } from "#src/event/outcome-text.ts";

/** A finished round whose result the server has not counted yet. */
export type FinishedRound = Readonly<{
  result: PendingResult;
  /** Its result is on the way right now. */
  sending: boolean;
  /** Why it has not been counted; null until the first try was answered. */
  held: Refused | null;
  triedAt: number;
}>;

/** How a round came to its end. After every other answer its result waits and goes out again (Q-180). */
export type RoundEnd = Exclude<ResultAnswer, { kind: "waits" }> &
  Readonly<{
    /** Nobody looked when it came, so it is told later. */
    late?: boolean;
  }>;

/** A round that was paid while nobody looked at its quest: its seal waits for a calm screen. */
export type PaidRound = Readonly<{
  result: PendingResult;
  answer: Extract<RoundEnd, { kind: "passed" }>;
}>;

/** The same of a round that has just been counted; null for one that paid nothing. */
const paidLater = (result: PendingResult, answer: RoundEnd): PaidRound | null =>
  answer.kind === "passed" ? { result, answer: { ...answer, late: true } } : null;

/** How long until a result goes out again by itself. The server takes 20 from one player in ten minutes. */
const AGAIN_MS = 60_000;
/** Signs that a try is worth it come together: the app is in front again and the connection is back. */
const SOON_MS = 5_000;
const LOOK_MS = 15_000;

/** What a try that never came back says. */
const LOST: ResultAnswer = { kind: "waits", why: { kind: "network" } };

/** Where the results wait while the app is closed. */
type Kept = Readonly<{
  read: () => Promise<readonly PendingResult[]>;
  write: (results: readonly PendingResult[]) => void;
}>;

type Deps = Readonly<{
  send: (result: PendingResult) => Promise<ResultAnswer>;
  /** Tells when another try is worth it at once; its answer stops that. */
  onReturn: (again: () => void) => () => void;
  kept: Kept;
}>;

const untried = (result: PendingResult): FinishedRound => ({
  result,
  sending: false,
  held: null,
  triedAt: 0,
});

/** The rounds whose end their player has not seen, for every screen at once and, in `kept`, for the next start. */
function createShelf(kept: Kept) {
  let rounds: ReadonlyMap<string, FinishedRound> = new Map();
  let paid: readonly PaidRound[] = [];
  /** Nothing is written before what stands there was read: it would be lost. */
  let known = false;
  const listeners = new Set<() => void>();

  const tell = () => {
    for (const listener of listeners) listener();
  };
  const write = () => {
    if (known) kept.write([...rounds.values(), ...paid].map(({ result }) => result));
  };
  const without = (questId: string) => new Map([...rounds].filter(([id]) => id !== questId));

  return {
    rounds: () => rounds,
    paid: () => paid,
    /** What is written of a round is its result alone, so a try and its answer write nothing. */
    put: (round: FinishedRound) => {
      const { questId } = round.result;
      const before = rounds.get(questId)?.result;
      rounds = new Map([...rounds, [questId, round]]);
      if (before !== round.result) write();
      tell();
    },
    /** What waited when the app was closed, beside anything newer. */
    fill: (results: readonly PendingResult[]) => {
      known = true;
      rounds = new Map([
        ...results.map((result) => [result.questId, untried(result)] as const),
        ...rounds,
      ]);
      write();
      tell();
    },
    drop: (questId: string, unseen: PaidRound | null) => {
      rounds = without(questId);
      if (unseen !== null) paid = [...paid, unseen];
      write();
      tell();
    },
    seen: (round: PaidRound) => {
      paid = paid.filter((other) => other !== round);
      write();
      tell();
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    empty: () => {
      known = false;
      rounds = new Map();
      paid = [];
      tell();
    },
  };
}

/**
 * The results of finished rounds until the server has counted them (ADR-881). Each is sent at once and then again and
 * again for as long as its round can count, wherever the player is in the app and after its next start too: a lost
 * connection, a pause, a quest that waits for a community goal and a membership that rests take no round away. One
 * result is never on its way twice, and always has the same key.
 */
export function createFinishedRounds({ send, onReturn, kept }: Deps) {
  const shelf = createShelf(kept);
  let rest: (() => void) | null = null;
  /** Counts the players of this phone: what is read for one never reaches the next. */
  let player = 0;
  let recalled = false;
  const watchers = new Map<string, (end: RoundEnd) => void>();
  /** How rounds that paid nothing ended while nobody looked at their quest: told when its page is opened. */
  const missed = new Map<string, RoundEnd>();

  const settle = (result: PendingResult, answer: RoundEnd) => {
    const { questId } = result;
    const tell = watchers.get(questId);
    const paid = tell === undefined ? paidLater(result, answer) : null;
    if (tell === undefined && paid === null) missed.set(questId, { ...answer, late: true });
    shelf.drop(questId, paid);
    tell?.(answer);
  };
  const deliver = async (questId: string) => {
    const round = shelf.rounds().get(questId);
    if (round === undefined || round.sending) return;
    const { result } = round;
    const triedAt = Date.now();
    if (!windowOpen(result, triedAt)) {
      settle(result, { kind: "expired" });
      return;
    }
    shelf.put({ ...round, sending: true, triedAt });
    const answer = await send(result).catch(() => LOST);
    // Emptied at sign-out, or another round took its place: this answer is nobody's any more.
    if (shelf.rounds().get(questId)?.result !== result) return;
    if (answer.kind === "waits") shelf.put({ result, sending: false, held: answer.why, triedAt });
    else settle(result, answer);
  };
  const retry = ({ result, triedAt }: FinishedRound, waited: number) => {
    if (Date.now() - triedAt >= waited) void deliver(result.questId);
  };
  /** What nobody has heard yet of a round that is over. */
  const newsOf = (questId: string): RoundEnd | undefined => {
    const paid = shelf.paid().find(({ result }) => result.questId === questId);
    if (paid !== undefined) shelf.seen(paid);
    const lost = missed.get(questId);
    missed.delete(questId);
    return paid?.answer ?? lost;
  };
  const again = (waited: number) => {
    for (const round of shelf.rounds().values()) retry(round, waited);
    if (shelf.rounds().size > 0) return;
    rest?.();
    rest = null;
  };
  const work = () => {
    if (rest !== null) return;
    const clock = setInterval(() => again(AGAIN_MS), LOOK_MS);
    const stop = onReturn(() => again(SOON_MS));
    rest = () => {
      clearInterval(clock);
      stop();
    };
  };
  const recall = async (): Promise<void> => {
    if (recalled) return;
    recalled = true;
    const reader = player;
    const results = await kept.read();
    // Signed out while it was read: these were the last player's.
    if (reader !== player) return;
    shelf.fill(results.filter((result) => windowOpen(result, Date.now())));
    work();
    again(SOON_MS);
  };

  return {
    /** Keeps the result of a round that has just been played to its end, and sends it. */
    keep: (result: PendingResult) => {
      missed.delete(result.questId);
      shelf.put(untried(result));
      work();
      void deliver(result.questId);
      void recall();
    },
    /** Sends what waited when the app was closed. The phone is asked once for each sign-in: from then on this is newer. */
    recall,
    /** Another try now, because a person asked for it. */
    again: (questId: string) => void deliver(questId),
    /**
     * Tells how the round of a quest ended, for as long as its page or its game is in front: also of one that ended
     * before, while nobody looked. One that still waits goes out again, because somebody looks now. The last one to ask
     * is told; the answer stops it.
     */
    watch: (questId: string, tell: (end: RoundEnd) => void): (() => void) => {
      watchers.set(questId, tell);
      const news = newsOf(questId);
      if (news !== undefined) tell(news);
      const waiting = shelf.rounds().get(questId);
      if (waiting !== undefined) retry(waiting, SOON_MS);
      return () => {
        if (watchers.get(questId) === tell) watchers.delete(questId);
      };
    },
    of: (questId: string): FinishedRound | undefined => shelf.rounds().get(questId),
    paid: shelf.paid,
    /** Takes a paid round off the list, because its seal is shown now. */
    shown: shelf.seen,
    subscribe: shelf.subscribe,
    /** At sign-out: what is left belongs to the person who played it, and nobody else may send it. */
    empty: () => {
      player += 1;
      recalled = false;
      missed.clear();
      shelf.empty();
      again(0);
    },
  };
}
