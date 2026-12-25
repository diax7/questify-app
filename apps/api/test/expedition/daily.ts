import type { PlayerName } from "#test/expedition/people";
import { DAILY_SPONSOR, QUESTIONS, WORDS } from "#test/expedition/questify-content";
import { one, type Stage } from "#test/expedition/stage";

/** The daily word and the weekly challenge: what the console planned, and who already played. */

/** The last day the console has planned, counted from today. */
const PLANNED = 14;
const DAY_OF = "public.questify_day(timestamptz)";

/**
 * This week's challenge, a word for every day, and the two weeks after. The console only takes a period that has not
 * started, and the database holds that line, so the plan is made as its admin made it: on the day before this week began.
 * The Questify day stands there for this one transaction, which puts the function back before anyone else can see it; the
 * content goes through the console's own functions, with every check on.
 */
export async function planDailyContent({ owner, clock, staff }: Stage): Promise<void> {
  const weekday = new Date(clock.date(0)).getUTCDay();
  const planned = PLANNED + weekday + 1;
  const kept = await one<string>(owner, "SELECT pg_get_functiondef($1::regprocedure)", [DAY_OF]);
  await owner.query("BEGIN");
  try {
    await owner.query(
      `CREATE OR REPLACE FUNCTION ${DAY_OF.replace("(", "(at ")} RETURNS date LANGUAGE sql STABLE
       RETURN ((at AT TIME ZONE 'Asia/Riyadh') - interval '4 hours' - interval '${weekday + 1} days')::date`,
    );
    await owner.query(
      "SELECT set_config('app.is_admin', 'on', true), set_config('app.staff_user_id', $1, true)",
      [staff.admin],
    );
    await owner.query("SELECT daily_cadence_set('word', 'daily', NULL)");
    const questions: string[] = [];
    for (const question of QUESTIONS) {
      const { id } = await one<{ id: string }>(
        owner,
        "SELECT daily_question_save(NULL, $1::jsonb, NULL)",
        [JSON.stringify(question)],
      );
      questions.push(id);
    }
    for (const week of [0, 1, 2]) {
      await owner.query("SELECT daily_challenge_set($1::date, $2::uuid[], $3::jsonb, NULL)", [
        clock.date(week * 7 - weekday),
        questions.slice(week * 3, week * 3 + 3),
        week === 1 ? JSON.stringify(DAILY_SPONSOR) : null,
      ]);
    }
    for (const [language, words] of Object.entries(WORDS)) {
      for (const [index, word] of words.slice(0, planned).entries()) {
        const day = clock.date(index - weekday);
        await owner.query("SELECT daily_word_set($1, $2::date, $3, NULL)", [language, day, word]);
      }
    }
    await owner.query(kept);
    await owner.query("COMMIT");
  } catch (error) {
    await owner.query("ROLLBACK");
    throw error;
  }
}

type Finisher = Readonly<{
  name: PlayerName;
  /** Their picks for the challenge's three questions. */
  picks: readonly number[];
  language: keyof typeof WORDS;
  /** The try that found the word. */
  tries: number;
}>;
const FINISHERS: readonly Finisher[] = [
  { name: "Rakan", picks: [2, 1, 3], language: "ar", tries: 3 },
  { name: "LamaS", picks: [2, 1, 2], language: "ar", tries: 4 },
  { name: "Dana_K", picks: [2, 1, 3], language: "en", tries: 2 },
  { name: "Yazeed", picks: [2, 3, 3], language: "ar", tries: 5 },
  { name: "Jood", picks: [1, 1, 3], language: "en", tries: 4 },
  { name: "Shahad", picks: [2, 1, 1], language: "ar", tries: 3 },
];

type Today = Readonly<{
  word: Readonly<{ words: readonly { id: number; language: string }[] }>;
  challenge: Readonly<{ id: number; questions: readonly { id: string }[] }>;
}>;

/** A few players finished this week's challenge and today's word in the app. Noura still has both ahead of her. */
export async function playDaily({ clock, playerAs }: Stage): Promise<void> {
  const weekday = new Date(clock.date(0)).getUTCDay();
  const finish = async ({ name, picks, language, tries }: Finisher) => {
    const player = await playerAs(name);
    const { word, challenge } = await player<Today>("GET", "/v1/me/daily");
    for (const [index, choice] of picks.entries()) {
      await player("POST", "/v1/me/daily/challenge/answers", {
        challengeId: challenge.id,
        questionId: challenge.questions[index]?.id,
        position: index + 1,
        choice,
      });
    }
    const wordId = word.words.find((entry) => entry.language === language)?.id;
    for (let attempt = 1; attempt <= tries; attempt += 1) {
      // Every guess is a planned word, since those are on the word list; the last one is today's.
      const guess = WORDS[language][(weekday + (tries - attempt) * 4) % PLANNED];
      await player("POST", "/v1/me/daily/word/guesses", { wordId, attempt, guess });
    }
  };
  await Promise.all(FINISHERS.map(finish));
}
