import { z } from "zod";
import { GAME_LEVELS, GAME_NAMES, LEVELS } from "#src/games/levels";
import { ENGINE_VERSIONS, gameTarget } from "#src/games/registry";
import { imageIdSchema } from "#src/images/images";
import type { PreviewAnswers } from "#src/preview/messages";
import {
  doneQuests,
  limitOf,
  questionsOf,
  shownCategories,
  valueOf,
  type FeatureOn,
} from "#src/preview/quests";
import { textOf, type Sample } from "#src/preview/sample";
import type { PreviewCategory, PreviewQuest } from "#src/preview/team";

/**
 * What a quest's own page asks for once it is opened (`GET /v1/quests/{id}/vote` and its like), for the types whose page
 * needs more than the list of quests says. The server decides this in SQL and `apps/api/src/plays`. Everything is taken from
 * a quest's rules by its name: of a quiz only how long it is and its clock, never a question or its right answer.
 */

/** Organizer text as a quest's rules keep it: a language that was not written is not there. */
const words = z
  .object({ ar: z.string().nullish(), en: z.string().nullish() })
  .transform(({ ar, en }) => ({ ar: ar ?? null, en: en ?? null }));
const choice = z.object({ id: z.string(), text: words });
/** A limit that is not set, or is being typed. */
const limit = z.number().nullable().catch(null);

/** All that is read of a type's rules. What stands beside it falls away, at every depth. */
const voteRules = z.object({
  options: z.array(choice.extend({ image: imageIdSchema.optional().catch(undefined) })),
});
const surveyRules = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["choice", "rating", "text"]),
      text: words,
      required: z.boolean().default(true),
      choices: z.array(choice).nullable().default(null),
    }),
  ),
});
const shareRules = z.object({ message: words, link: z.string().nullable().default(null) });
const gameRules = z.object({
  game: z.enum(GAME_NAMES),
  level: z.enum(GAME_LEVELS),
  attempts: limit,
  cooldownMinutes: limit,
});

type Opened = Readonly<{
  quest: PreviewQuest;
  done: boolean;
  /** The dashboard's clock, which a page counts its own time by. */
  now: string;
}>;

/** A player who has voted chose the first option. */
function voteBody({ quest, done }: Opened) {
  const { data } = voteRules.safeParse(quest.config);
  return (
    data && {
      options: data.options,
      mine: done ? data.options.slice(0, 1).map(({ id }) => id) : [],
    }
  );
}

function surveyBody({ quest, done }: Opened) {
  const { data } = surveyRules.safeParse(quest.config);
  return data && { questions: data.questions, answered: done };
}

function shareBody({ quest, done }: Opened) {
  const { data } = shareRules.safeParse(quest.config);
  return data && { ...data, done };
}

/** The quiz before its first question, or behind the player with every answer right. */
const quizBody = ({ quest, done, now }: Opened) => ({
  status: done ? "finished" : "none",
  total: questionsOf(quest),
  pointsEach: quest.points,
  timerSeconds: limitOf(quest, "timerSeconds"),
  rightCount: done ? questionsOf(quest) : 0,
  earned: done ? valueOf(quest) : 0,
  completionId: null,
  serverNow: now,
  current: null,
  answered: [],
});

function passportBody({ quest, done }: Opened) {
  const needed = limitOf(quest, "needed") ?? 0;
  const steps = (quest.steps ?? []).map(({ id, name }, index) => ({
    id,
    name: textOf(name),
    done: done && index < needed,
  }));
  return { needed, steps };
}

function gameBody({ quest, done, now }: Opened) {
  const { data } = gameRules.safeParse(quest.config);
  if (data === undefined) return undefined;
  const { game, level, attempts, cooldownMinutes } = data;
  const params = LEVELS[game][level];
  const used = done ? 1 : 0;
  return {
    game,
    level,
    params,
    target: gameTarget(game, params),
    engineVersion: ENGINE_VERSIONS[game],
    attempts,
    cooldownMinutes,
    used,
    attemptsLeft: attempts === null ? null : attempts - used,
    passed: done,
    done,
    retryAt: null,
    open: null,
    last: null,
    serverNow: now,
  };
}

/** The pages that ask, by the quest's type, which is also the end of the address they ask at. */
const BODIES: Readonly<Record<string, ((opened: Opened) => unknown) | undefined>> = {
  vote: voteBody,
  survey: surveyBody,
  quiz: quizBody,
  passport: passportBody,
  game: gameBody,
  share: shareBody,
};

/** The answers for every quest in the player's list, by their address. Rules that are not whole yet give none. */
export function playBodies(
  categories: readonly PreviewCategory[],
  on: FeatureOn,
  sample: Sample,
  now: Date,
): PreviewAnswers {
  const shown = shownCategories(categories, on, sample);
  const done = doneQuests(shown, sample);
  const answered = shown
    .flatMap((category) => category.quests)
    .map((quest) => {
      const opened = { quest, done: done.has(quest.id), now: now.toISOString() };
      return [`/v1/quests/${quest.id}/${quest.type}`, BODIES[quest.type]?.(opened)] as const;
    })
    .filter(([, body]) => body !== undefined);
  return Object.fromEntries(answered);
}
