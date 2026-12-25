import {
  CHEER_REACTIONS,
  JOIN_CODE,
  SPONSOR_TIERS,
  cheerReactionOf,
  isNameDisplay,
  type CheerReaction,
  type NameDisplay,
  type SponsorTier,
} from "@questify/shared";
import { PHOTO_ADDRESS } from "#src/lib/photo-wall.ts";

/**
 * The scenes the team picks and orders (T-504, FR-631, ADR-855): the live ranking, how to join, the community goal, the
 * live poll, the photo wall (T-504b) and the sponsors.
 */
export const SCENES = ["ranking", "join", "community", "poll", "photo", "sponsors"] as const;
export type Scene = (typeof SCENES)[number];
/**
 * The scenes a screen runs: the picked ones, the finale a set finale adds by itself (T-307b) and the Cheers scene that a
 * live cheers moment runs alone (T-509).
 */
export const RUNNING_SCENES = [...SCENES, "finale", "cheers"] as const;
export type RunningScene = (typeof RUNNING_SCENES)[number];

type Bilingual = Readonly<{ ar: string | null; en: string | null }>;
export type Measure = "points" | "completions" | "players";

/** `score` is null when the event is set to places only (FR-1832): the server leaves it out, and the scene draws the place alone. */
export type RankingRow = Readonly<{
  place: number;
  username: string;
  /** Set only where the event shows full names on the screen and this player was told so (FR-1842, ADR-400). */
  fullName: string | null;
  /** The character they wear, and the frame around it: null when they wear none (0256). */
  avatar: string;
  frame: string | null;
  score: number | null;
}>;
export type Milestone = Readonly<{ threshold: number; isGoal: boolean; reached: boolean }>;
export type CommunityGoal = Readonly<{
  title: Bilingual;
  measure: Measure;
  target: number;
  progress: number;
  status: "running" | "reached" | "missed";
  steps: readonly Milestone[];
}>;
export type FinaleWinner = Readonly<{
  place: number;
  username: string | null;
  fullName: string | null;
  avatar: string;
  frame: string | null;
}>;
/** The finale scene's phase now (T-307b): the countdown, the last push, a wait for the reveal, or the winners. */
export type FinaleView =
  | Readonly<{ phase: "countdown"; startsAt: number }>
  | Readonly<{ phase: "push"; startsAt: number; goal: CommunityGoal }>
  | Readonly<{ phase: "waiting"; startsAt: number }>
  | Readonly<{
      phase: "reveal";
      startsAt: number;
      names: NameDisplay;
      winners: readonly FinaleWinner[];
    }>;
/** One cheer on the wire: a sequence number (newer is larger) and its reaction; never a player. */
export type Cheer = Readonly<{ seq: number; reaction: CheerReaction }>;
/** The Cheers scene (T-509): when the moment ends, each reaction's count, and the newest cheers in order. */
export type CheersView = Readonly<{
  endsAt: number;
  totals: Readonly<Record<CheerReaction, number>>;
  recent: readonly Cheer[];
}>;
export type PollOption = Readonly<{ text: Bilingual; votes: number }>;
export type PollView = Readonly<{
  title: Bilingual;
  closed: boolean;
  voters: number;
  /** The options with their votes when the poll's policy shows them now, else null (the count only, FR-1613). */
  options: readonly PollOption[] | null;
}>;

/** One photo of the wall (T-504b): a short signed read on the photo bucket, keyed by its media id; never a name. */
export type WallPhoto = Readonly<{ mediaId: string; url: string }>;

/** One sponsor on the screen: its name, its tier and a short signed read of its logo, or null when it has none. */
export type ScreenSponsor = Readonly<{ name: Bilingual; tier: SponsorTier; logo: string | null }>;

/** One scene's answer; `shut` is why nothing shows (the event ended, the add-on is off, the ranking is off). */
export type SceneAnswer =
  | Readonly<{
      scene: "ranking";
      shut: string | null;
      names: NameDisplay;
      rows: readonly RankingRow[];
      /** How many were finished in the last ten minutes, one number for the event; null when the answer has none. */
      recent: number | null;
    }>
  /** `code` is the event's join code while someone can join with a QR or a link (ADR-855). */
  | Readonly<{ scene: "join"; shut: string | null; code: string | null }>
  | Readonly<{ scene: "sponsors"; shut: string | null; sponsors: readonly ScreenSponsor[] }>
  | Readonly<{ scene: "community"; shut: string | null; goal: CommunityGoal | null }>
  | Readonly<{ scene: "poll"; shut: string | null; poll: PollView | null }>
  | Readonly<{ scene: "photo"; shut: string | null; photos: readonly WallPhoto[] }>
  /** `clockOffset` is the server's clock minus this page's when the answer arrived, in milliseconds. */
  | Readonly<{
      scene: "finale";
      shut: string | null;
      finale: FinaleView | null;
      clockOffset: number;
    }>
  | Readonly<{
      scene: "cheers";
      shut: string | null;
      cheers: CheersView | null;
      clockOffset: number;
    }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const numberOf = (value: unknown): number => (typeof value === "number" ? value : 0);

const textOf = (value: unknown): Bilingual => {
  const text = isRecord(value) ? value : {};
  return {
    ar: typeof text["ar"] === "string" ? text["ar"] : null,
    en: typeof text["en"] === "string" ? text["en"] : null,
  };
};

/** How the screen names players: the scene's own word, else usernames (an event on usernames sends none). */
const namesOf = (value: unknown): NameDisplay => (isNameDisplay(value) ? value : "username");

const fullNameOf = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value : null;

/** What a player wears; a server from before 0256 sends one of the free avatars and no frame. */
const wornOf = (row: Record<string, unknown>) => ({
  avatar: typeof row["avatar"] === "string" ? row["avatar"] : "",
  frame: typeof row["frame"] === "string" ? row["frame"] : null,
});

const rowsOf = (value: unknown): readonly RankingRow[] =>
  (Array.isArray(value) ? value : []).filter(isRecord).map((row) => ({
    place: numberOf(row["place"]),
    username: typeof row["username"] === "string" ? row["username"] : "",
    fullName: fullNameOf(row["fullName"]),
    ...wornOf(row),
    score: typeof row["score"] === "number" ? row["score"] : null,
  }));

const MEASURES: readonly string[] = ["points", "completions", "players"];
const STATUSES: readonly string[] = ["running", "reached", "missed"];

function goalOf(value: unknown): CommunityGoal | null {
  if (!isRecord(value) || numberOf(value["target"]) < 1) {
    return null;
  }
  const measure = String(value["measure"]);
  const status = String(value["status"]);
  return {
    title: textOf(value["title"]),
    measure: (MEASURES.includes(measure) ? measure : "points") as Measure,
    target: numberOf(value["target"]),
    progress: numberOf(value["progress"]),
    status: (STATUSES.includes(status) ? status : "running") as CommunityGoal["status"],
    steps: (Array.isArray(value["steps"]) ? value["steps"] : []).filter(isRecord).map((step) => ({
      threshold: numberOf(step["threshold"]),
      isGoal: step["isGoal"] === true,
      reached: step["reached"] === true,
    })),
  };
}

function pollOf(value: unknown): PollView | null {
  if (!isRecord(value)) {
    return null;
  }
  const options = value["options"];
  return {
    title: textOf(value["title"]),
    closed: value["closed"] === true,
    voters: numberOf(value["voters"]),
    options: Array.isArray(options)
      ? options
          .filter(isRecord)
          .map((option) => ({ text: textOf(option["text"]), votes: numberOf(option["votes"]) }))
      : null,
  };
}

const winnersOf = (value: unknown): readonly FinaleWinner[] =>
  (Array.isArray(value) ? value : []).filter(isRecord).map((row) => ({
    place: numberOf(row["place"]),
    username: typeof row["username"] === "string" ? row["username"] : null,
    fullName: fullNameOf(row["fullName"]),
    ...wornOf(row),
  }));

/** The finale in a scene answer, or null when none is set or the answer is not one. */
function finaleOf(value: unknown): FinaleView | null {
  if (!isRecord(value)) {
    return null;
  }
  const startsAt =
    typeof value["startsAt"] === "string" ? Date.parse(value["startsAt"]) : Number.NaN;
  return Number.isNaN(startsAt) ? null : phaseOf(value, startsAt);
}

function phaseOf(value: Record<string, unknown>, startsAt: number): FinaleView | null {
  switch (value["phase"]) {
    case "countdown":
      return { phase: "countdown", startsAt };
    case "push": {
      const goal = goalOf(value["goal"]);
      return goal === null ? { phase: "waiting", startsAt } : { phase: "push", startsAt, goal };
    }
    case "waiting":
      return { phase: "waiting", startsAt };
    case "reveal":
      return {
        phase: "reveal",
        startsAt,
        names: namesOf(value["names"]),
        winners: winnersOf(value["winners"]),
      };
    default:
      return null;
  }
}

/** Why nothing shows, as an answer names it (`closed` is the Join scene's own word for it); null when something does. */
const shutOf = (body: Record<string, unknown>): string | null =>
  [body["shut"], body["closed"]].find((reason) => typeof reason === "string") ?? null;

/** A join code as an answer or a paired screen's state gives it; anything that is not shaped like one is no code. */
export const joinCodeOf = (value: unknown): string | null =>
  typeof value === "string" && JOIN_CODE.test(value) ? value.toUpperCase() : null;

/** A picture's address in an answer, or null for one it may not be loaded from. */
const pictureOf = (value: unknown): string | null =>
  typeof value === "string" && PHOTO_ADDRESS.test(value) ? value : null;

/** The sponsors in an answer, in the server's order: one with neither a name nor a logo is left out. */
function sponsorsOf(value: unknown): readonly ScreenSponsor[] {
  return (Array.isArray(value) ? value : [])
    .filter(isRecord)
    .map((one) => ({
      name: textOf(one["name"]),
      tier: SPONSOR_TIERS.find((tier) => tier === one["tier"]) ?? "partner",
      logo: pictureOf(one["logo"]),
    }))
    .filter((one) => one.logo !== null || one.name.ar !== null || one.name.en !== null);
}

/** A count in an answer: a whole number from zero up, else null, so the page leaves its line out. */
const countOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

/** The wall's photos in an answer: only entries with an id and a safe address, at most 20. */
export function wallPhotosOf(value: unknown): readonly WallPhoto[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (one): one is WallPhoto =>
        isRecord(one) && typeof one["mediaId"] === "string" && pictureOf(one["url"]) !== null,
    )
    .slice(0, 20)
    .map((one) => ({ mediaId: one.mediaId, url: one.url }));
}

/**
 * The URLs the screen draws (plan section 7, M2): a photo it already shows keeps the URL it loaded with, so the picture
 * never reloads (T-814: a URL it could not load gives way to the newest one, given `failed`); a new photo takes the
 * answer's URL; a photo missing from the latest answer is dropped at once.
 */
export function keptPhotos(
  shown: readonly WallPhoto[],
  latest: readonly WallPhoto[],
  failed: ReadonlySet<string> = new Set(),
): readonly WallPhoto[] {
  const before = new Map(
    shown.filter((one) => !failed.has(one.url)).map((one) => [one.mediaId, one.url]),
  );
  return latest.map((one) => ({ mediaId: one.mediaId, url: before.get(one.mediaId) ?? one.url }));
}

/** The place in the list of the photo with the turn `count`; one whose link failed gives its turn to the next. -1: none. */
export function photoAt(
  photos: readonly WallPhoto[],
  failed: ReadonlySet<string>,
  count: number,
): number {
  const round = photos.map((_, index) => (count + index) % photos.length);
  return round.find((index) => !failed.has(photos[index]?.url ?? "")) ?? -1;
}

/** The answer of a scene that shows what the event made: how to join, the goal, the poll, the photos or the sponsors. */
function contentAnswer(
  scene: "join" | "community" | "poll" | "photo" | "sponsors",
  shut: string | null,
  body: Record<string, unknown>,
): SceneAnswer {
  switch (scene) {
    case "join":
      return { scene, shut, code: joinCodeOf(body["code"]) };
    case "sponsors":
      return { scene, shut, sponsors: sponsorsOf(body["sponsors"]) };
    case "community":
      return { scene, shut, goal: goalOf(body["goal"]) };
    case "poll":
      return { scene, shut, poll: pollOf(body["poll"]) };
    case "photo":
      return { scene, shut, photos: wallPhotosOf(body["photos"]) };
  }
}

/** A scene's answer, read defensively; undefined when the body is not one. `now` is this page's clock on arrival. */
export function sceneAnswerOf(
  scene: RunningScene,
  body: unknown,
  now: number = Date.now(),
): SceneAnswer | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const shut = shutOf(body);
  switch (scene) {
    case "ranking":
      return {
        scene,
        shut,
        names: namesOf(body["names"]),
        rows: rowsOf(body["rows"]),
        recent: countOf(body["recent"]),
      };
    case "finale":
    case "cheers":
      return timedAnswer(scene, shut, body, now);
    default:
      return contentAnswer(scene, shut, body);
  }
}

/** The finale's or the Cheers scene's answer: its view and the offset of the server's clock from this page's. */
function timedAnswer(
  scene: "finale" | "cheers",
  shut: string | null,
  body: Record<string, unknown>,
  now: number,
): SceneAnswer {
  const clockOffset = offsetOf(body, now);
  return scene === "finale"
    ? { scene, shut, finale: finaleOf(body["finale"]), clockOffset }
    : { scene, shut, cheers: cheersOf(body["cheers"]), clockOffset };
}

/** The server's clock minus this page's when the answer arrived, from the answer's `serverNow`; 0 when it has none. */
function offsetOf(body: Record<string, unknown>, now: number): number {
  const served = typeof body["serverNow"] === "string" ? Date.parse(body["serverNow"]) : Number.NaN;
  return Number.isNaN(served) ? 0 : served - now;
}

/** The Cheers scene in an answer, or null when no moment is live or the answer is not one. */
function cheersOf(value: unknown): CheersView | null {
  if (!isRecord(value) || typeof value["endsAt"] !== "string") {
    return null;
  }
  const endsAt = Date.parse(value["endsAt"]);
  const counts = isRecord(value["totals"]) ? value["totals"] : {};
  const recent = (Array.isArray(value["recent"]) ? value["recent"] : [])
    .filter(isRecord)
    .flatMap((entry): Cheer[] => {
      const reaction = cheerReactionOf(entry["reaction"]);
      return reaction === undefined || typeof entry["seq"] !== "number"
        ? []
        : [{ seq: entry["seq"], reaction }];
    });
  return Number.isNaN(endsAt)
    ? null
    : {
        endsAt,
        totals: Object.fromEntries(
          CHEER_REACTIONS.map((reaction) => [reaction, numberOf(counts[reaction])]),
        ) as Record<CheerReaction, number>,
        recent,
      };
}

/** The cheers newer than `seen`, oldest first: the ones the page has not floated yet. */
export const freshCheers = (recent: readonly Cheer[], seen: number): readonly Cheer[] =>
  recent.filter((cheer) => cheer.seq > seen).toSorted((a, b) => a.seq - b.seq);

/** A reaction floating up the Cheers scene: where across (percent), when it starts after the answer (ms), its key. */
export type Floater = Readonly<{
  key: number;
  reaction: CheerReaction;
  left: number;
  delay: number;
}>;

/**
 * Places fresh cheers for the page: each across the width (5 to 90 percent, from `random`) and its start spread evenly
 * over `spreadMs`, so a read's cheers trickle up instead of rising together.
 */
export function floatersFor(
  fresh: readonly Cheer[],
  spreadMs: number,
  random: () => number = Math.random,
): readonly Floater[] {
  return fresh.map((cheer, index) => ({
    key: cheer.seq,
    reaction: cheer.reaction,
    left: Math.round(5 + random() * 85),
    delay: Math.round((index / Math.max(1, fresh.length)) * spreadMs),
  }));
}

/** The picked scene names in an answer, in order; anything this page cannot pick is left out. */
export function scenesOf(value: unknown): readonly Scene[] {
  const names: readonly unknown[] = Array.isArray(value) ? value : [];
  return names.filter((name): name is Scene => SCENES.includes(name as Scene));
}

/** The scene names a screen runs in a device answer, in order; anything this page cannot run is left out. */
export function runningOf(value: unknown): readonly RunningScene[] {
  const names: readonly unknown[] = Array.isArray(value) ? value : [];
  return names.filter((name): name is RunningScene =>
    RUNNING_SCENES.includes(name as RunningScene),
  );
}

type ListScene = "ranking" | "photo" | "sponsors";

/** The one thing a scene without a list shows, or null when there is none. */
function thingOf(answer: Exclude<SceneAnswer, { scene: ListScene }>): unknown {
  switch (answer.scene) {
    case "join":
      return answer.code;
    case "community":
      return answer.goal;
    case "poll":
      return answer.poll;
    case "finale":
      return answer.finale;
    case "cheers":
      return answer.cheers;
  }
}

/** What a scene shows: its rows, photos or sponsors, or its one thing. */
function contentOf(answer: SceneAnswer): readonly unknown[] {
  switch (answer.scene) {
    case "ranking":
      return answer.rows;
    case "photo":
      return answer.photos;
    case "sponsors":
      return answer.sponsors;
    default:
      return [thingOf(answer)];
  }
}

/**
 * Whether a scene has nothing to show, so the rotation passes it by without a wait (ADR-855): it is shut, or there is no
 * row, code, goal, poll, photo or sponsor in it.
 */
export const isEmpty = (answer: SceneAnswer): boolean =>
  answer.shut !== null || contentOf(answer).every((one) => one === null);

/** Milliseconds left to `startsAt` by the server's clock: this page's `now` moved by the offset read with the answer. */
export const remainingMs = (startsAt: number, clockOffset: number, now: number): number =>
  Math.max(0, startsAt - (now + clockOffset));

/** How long until a countdown shows its next number: until a whole number of seconds is left. */
export const nextSecondIn = (left: number): number => left % 1000 || 1000;

/**
 * The offset of the server's clock after one more reading. An answer was stamped somewhere on its way of `tripMs`, so the
 * truth is `read` or up to that much more: what was `known` stays while it fits, so no slow answer moves a countdown,
 * and a clock that was set moves it at once.
 */
export const steadyOffset = (known: number, read: number, tripMs: number): number =>
  Math.min(Math.max(known, read), read + tripMs);

const two = (value: number): string => String(value).padStart(2, "0");

/** A countdown as hours, minutes and seconds, each of at least two Western digits; the last second rounds up. */
export function clockParts(
  ms: number,
): Readonly<{ hours: string; minutes: string; seconds: string }> {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return {
    hours: two(Math.floor(total / 3600)),
    minutes: two(Math.floor((total % 3600) / 60)),
    seconds: two(total % 60),
  };
}

/** The fill of a bar, 0 to 100 whole percent. */
export function percentOf(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.min(100, Math.max(0, Math.floor((part / whole) * 100)));
}

/** A poll's share for an option out of all the votes cast, in whole percent (rounded, so two of three reads 67). */
export function shareOf(votes: number, options: readonly PollOption[]): number {
  const total = options.reduce((sum, option) => sum + option.votes, 0);
  return total <= 0 ? 0 : Math.round((votes / total) * 100);
}
