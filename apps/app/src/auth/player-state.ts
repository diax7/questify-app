import type { DailyStreak, Equipment, MarketingSummary, ProfilePatch } from "@questify/shared";
import type { AuthedResult, Session } from "#src/api/session.ts";
import { equipmentOf, saveProfile } from "#src/questify/profile-api.ts";
import { levelOf, type QuestifyLevel } from "#src/questify/level.ts";
import { dailyStreakOf } from "#src/streaks/daily-streak.ts";

/** Owner-only profile data stays in memory and belongs to the current load generation. */
export type Me = Readonly<{
  id: string;
  username: string;
  avatar: string;
  equipment?: Equipment;
  /** `days`: how long a new name stays before the next one; absent from an older API. */
  usernameChange?: { allowed: boolean; nextChangeAt: string | null; days?: number };
  legal: Readonly<{ toAccept: readonly string[]; guidelinesAccepted: boolean }>;
  identifiers: Readonly<{ phone: string | null; email: string | null }>;
  questify: QuestifyLevel | undefined;
  /** The Questify daily streak (T-405b); null while the platform switch is off, absent from an older API. */
  dailyStreak?: DailyStreak | null;
  /** Whether the one-time marketing step was answered, and whether the player may opt in (T-407); absent from an older API. */
  marketing?: MarketingSummary;
  help?: Readonly<{ unread: number }> | undefined;
  /** The notification center's unread count, up to 100 (T-501); absent from an older API. */
  notifications?: Readonly<{ unread: number }> | undefined;
}>;

export type PlayerState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "signed_out"; ended: boolean }>
  /** `waiting`: the profile is on its way for the first time. Without it, a missing profile is one that did not load. */
  | Readonly<{ status: "signed_in"; me: Me | undefined; waiting?: true }>;

const isMe = (value: unknown): value is Me =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Me).id === "string" &&
  typeof (value as Me).username === "string" &&
  typeof (value as Me).legal === "object" &&
  Array.isArray((value as Me).legal?.toAccept);

/** The profile in a `/v1/me` answer, its level, equipment and streak read; undefined for any other answer. */
export const meOf = (answer: AuthedResult): Me | undefined =>
  answer.kind === "ok" && isMe(answer.body)
    ? {
        ...answer.body,
        questify: levelOf(answer.body.questify),
        equipment: equipmentOf(answer.body.equipment),
        dailyStreak: dailyStreakOf(answer.body.dailyStreak),
      }
    : undefined;

/** How long a sign-out waits for this phone's push device to be removed; the call goes on without it. */
export const RELEASE_WAIT_MS = 3000;

/** The release, or nothing once the wait is over (the timer is always stopped, so it never outlives the answer). */
async function releaseWithin(release: () => Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  try {
    await Promise.race([release().catch(() => undefined), limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the phone keeps for one player besides the secure store: emptied for the next one, and marked as this one's. */
export type PlayerThings = Readonly<{
  clear: () => Promise<void>;
  /** Called with every profile that loads: somebody else's things go before this player's screens can read them. */
  claim: (playerId: string) => Promise<void>;
}>;

/** What came of a change of the profile. */
export type Changed = Readonly<{
  answer: AuthedResult;
  /** The profile on screen is no older than the change. While it is not, nobody can say whether a lost answer was a yes. */
  settled: boolean;
}>;

/** The server has said no. After any other failure the change may have arrived all the same. */
export const isRefused = (answer: AuthedResult): boolean =>
  answer.kind === "error" && answer.status < 500;

type Profile = Readonly<{
  known: () => Me | undefined;
  /** How often it was read or taken so far: the same number twice means that nothing else was heard in between. */
  heard: () => number;
  /** Shows the one that an answer holds. */
  take: (me: Me) => void;
  reload: () => Promise<void>;
}>;

/**
 * Sends a change and shows the profile its answer holds; a read that began before knows less and is dropped. Where
 * something else was read since the change was sent, nobody knows which of the two is newer, and where the answer got
 * lost, nobody knows what came of it: then the profile is read once more. For a player who has gone since nothing is read.
 */
const changing =
  (session: Pick<Session, "request">, { known, heard, take, reload }: Profile) =>
  async (patch: ProfilePatch): Promise<Changed> => {
    const [owner, since] = [known()?.id, heard()];
    const answer = await saveProfile(session, patch);
    if (answer.kind === "signed_out" || isRefused(answer)) return { answer, settled: true };
    const before = known();
    if (before?.id !== owner) return { answer, settled: false };
    const me = heard() === since ? meOf(answer) : undefined;
    if (me !== undefined) take(me);
    else await reload();
    return { answer, settled: known() !== before };
  };

/** The provider's loader, separated from React so delayed account responses are exercised behaviorally. */
export function createPlayerLoader(
  session: Pick<Session, "signedIn" | "request" | "signOut" | "onEnded" | "onLegalHold">,
  publish: (state: PlayerState) => void,
  things: PlayerThings,
  release: () => Promise<unknown> = () => Promise.resolve(),
) {
  let generation = 0;
  /** The sign-out on its way; whoever asks for another meanwhile gets that one. */
  let leaving: Promise<boolean> | undefined;
  let disposed = false;
  let shown: PlayerState | undefined;

  const show = (state: PlayerState) => {
    shown = state;
    publish(state);
  };
  /** The profile on screen, which a read that failed keeps. `arrive` and every sign-out drop it. */
  const known = () => (shown?.status === "signed_in" ? shown.me : undefined);

  /** Nobody is signed in: the phone keeps nothing of the player who was. */
  const leave = (ended: boolean) => {
    void things.clear();
    show({ status: "signed_out", ended });
  };

  /** The profile, for the load that asked for it: once another load began, `wanted` is false and nothing is shown. */
  const readProfile = async (wanted: () => boolean) => {
    const answer = await session.request({ method: "GET", path: "/v1/me" });
    if (!wanted()) return;
    if (answer.kind === "signed_out") return leave(true);
    const me = meOf(answer);
    if (me !== undefined) await things.claim(me.id);
    // Offline: still signed in; the current account's profile comes on its next reload.
    if (wanted()) show({ status: "signed_in", me: me ?? known() });
  };

  const reload = async () => {
    if (leaving !== undefined || disposed) return;
    const current = ++generation;
    const wanted = () => current === generation;
    const signedIn = await session.signedIn();
    if (!wanted()) return;
    if (!signedIn) {
      leave(false);
      return;
    }
    // The screens need not wait for the profile: they open now and draw it when it comes.
    if (shown?.status !== "signed_in") {
      show({ status: "signed_in", me: undefined, waiting: true });
    }
    await readProfile(wanted);
  };

  const take = (me: Me) => {
    generation += 1;
    show({ status: "signed_in", me });
  };
  const change = changing(session, { known, heard: () => generation, take, reload });

  /** The connection is back: a profile that could not be read comes now, and the one on screen is made fresh. */
  const comeBack = () => {
    if (shown?.status === "signed_in" && shown.waiting !== true) void reload();
  };

  /** After a new sign-in: nothing of an account that was here before stays on screen while the new profile loads. */
  const arrive = async () => {
    generation += 1;
    shown = undefined;
    await things.clear();
    await reload();
  };

  /** The player is signed in as before: the profile is back on screen, and is read again. */
  const stay = (before: PlayerState | undefined) => {
    if (before?.status === "signed_in") show(before);
    void reload();
  };

  const leaveNow = async (gone: boolean): Promise<boolean> => {
    const before = shown;
    const current = ++generation;
    let out = gone;
    // Drop private data immediately; wait for logout before offering another sign-in.
    show({ status: "loading" });
    try {
      // This phone stops receiving this account's pushes first; a failure, or a call that hangs, never holds sign-out.
      await releaseWithin(release, RELEASE_WAIT_MS);
      // A secure store that throws did not go through either: the caller gets an answer, never a rejection.
      out = (await session.signOut().catch(() => false)) || gone;
      if (out) await things.clear();
    } finally {
      leaving = undefined;
      if (current === generation) {
        if (out) show({ status: "signed_out", ended: false });
        else stay(before);
      }
    }
    return out;
  };

  /**
   * True once nobody is signed in here; false when it did not go through (a browser without a connection), and then the
   * player stays signed in. `gone`: the account no longer exists, so nothing of it stays here whatever the answer.
   */
  const signOut = async (gone = false): Promise<boolean> => {
    if (disposed) return false;
    leaving ??= leaveNow(gone);
    return leaving;
  };

  const watch = () => {
    disposed = false;
    const stop = session.onEnded(() => {
      generation += 1;
      leave(true);
    });
    const stopHold = session.onLegalHold(() => void reload());
    return () => {
      disposed = true;
      generation += 1;
      shown = undefined;
      stop();
      stopHold();
    };
  };
  return { reload, known, change, comeBack, arrive, signOut, watch };
}
