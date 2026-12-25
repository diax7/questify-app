import type { Owner } from "#test/expedition/client";
import { ENGINE_VERSIONS, LEVELS } from "@questify/shared";
import type { EventHistory, Member, PastPlay } from "#test/expedition/history";
import { one, type Stage } from "#test/expedition/stage";
import type { Trail } from "#test/expedition/trail";
import { questsOf, type QuestKey } from "#test/expedition/trail-content";
import type { Step } from "#test/expedition/trail-diary";
import { PHONES } from "#test/expedition/trail-flags";

/** The rows each kind of quest keeps beside its completion, written the way its own route writes them. */

const MINUTE = 60_000;
const before = (at: Date, minutes: number): Date => new Date(at.getTime() - minutes * MINUTE);

type Play = Readonly<{ at: Date; member: Member; step: Step }>;
type Table = Readonly<{
  stage: Stage;
  trail: Trail;
  history: EventHistory;
  points: Readonly<Record<QuestKey, number>>;
  /** The passport's steps, in order. */
  stamps: readonly string[];
}>;
type Done = Awaited<ReturnType<EventHistory["play"]>>;

const METHODS: Partial<Record<QuestKey, string>> = {
  gate: "screen_qr",
  password: "code",
  share: "share",
  palms: "location",
};

/** `INSERT INTO <table> (its enrollment's organizer, event and id, the quest, then these) … RETURNING id`. */
async function insertPlayRow(
  owner: Owner,
  table: string,
  { member, quest }: Readonly<{ member: Member; quest: string }>,
  values: Readonly<Record<string, unknown>>,
  returning = "enrollment_id",
): Promise<string> {
  const columns = Object.keys(values);
  return one<string>(
    owner,
    `INSERT INTO ${table} (organizer_id, event_id, enrollment_id, quest_id, ${columns.join(", ")})
     SELECT n.organizer_id, n.event_id, n.id, $2, ${columns.map((_, index) => `$${index + 3}`).join(", ")}
     FROM enrollment n WHERE n.id = $1 RETURNING ${returning}`,
    [member.enrollment, quest, ...Object.values(values)],
  );
}

const past = (table: Table, { at, member, step }: Play, more: Partial<PastPlay>) =>
  table.history.play({
    at,
    member,
    quest: table.trail.quests[step.quest],
    points: table.points[step.quest],
    method: METHODS[step.quest] ?? step.quest,
    device: PHONES[member.name],
    ...more,
  });

const ANSWERS = [
  { question: "q1", right: "b", wrong: "a" },
  { question: "q2", right: "a", wrong: "b" },
  { question: "q3", right: "b", wrong: "a" },
] as const;

async function playQuiz(table: Table, play: Play, right: number): Promise<Done> {
  const { owner } = table.stage;
  const quest = table.trail.quests.starlight;
  const attempt = await insertPlayRow(
    owner,
    "quiz_attempt",
    { member: play.member, quest },
    {
      points_each: table.points.starlight,
      question_count: ANSWERS.length,
      timer_seconds: 30,
      right_count: right,
      started_at: before(play.at, 2),
    },
    "id",
  );
  await owner.query(
    `INSERT INTO quiz_answer (attempt_id, position, question_id, choice_id, correct, served_at, answered_at)
     SELECT $1, a.position, a.question, a.choice, a.correct, $3::timestamptz + a.position * interval '30 seconds',
            $3::timestamptz + a.position * interval '30 seconds' + interval '12 seconds'
     FROM jsonb_to_recordset($2::jsonb) AS a(position int, question text, choice text, correct boolean)`,
    [
      attempt,
      JSON.stringify(
        ANSWERS.map((answer, index) => ({
          position: index + 1,
          question: answer.question,
          choice: index < right ? answer.right : answer.wrong,
          correct: index < right,
        })),
      ),
      before(play.at, 2),
    ],
  );
  const done = await past(table, play, {
    method: "quiz",
    points: right * table.points.starlight,
    key: `quiz:${attempt}`,
  });
  await owner.query(
    "UPDATE quiz_attempt SET status = 'finished', completion_id = $2, finished_at = $3 WHERE id = $1",
    [attempt, done.completion, play.at],
  );
  return done;
}

async function playGame(table: Table, play: Play): Promise<Done> {
  const { owner } = table.stage;
  const quest = table.trail.quests.souk;
  const key = `past:${play.member.name}`;
  const round = await insertPlayRow(
    owner,
    "game_round",
    { member: play.member, quest },
    {
      game: "memory_match",
      level: "easy",
      seed: 7,
      params: LEVELS.memory_match.easy,
      points: table.points.souk,
      issue_key: key,
      engine_version: ENGINE_VERSIONS.memory_match,
      issued_at: before(play.at, 1),
      deadline_at: new Date(play.at.getTime() + 2 * MINUTE),
    },
    "id",
  );
  const done = await past(table, play, { method: "game", key: `game:${round}` });
  await owner.query(
    `UPDATE game_round SET status = 'passed', finished_at = $2, result_key = $3, completion_id = $4,
                           result = '{"pairs": 6, "moves": 11, "ms": 52000, "lucky": 1}' WHERE id = $1`,
    [round, play.at, key, done.completion],
  );
  return done;
}

async function stampPassport(table: Table, play: Play, count: number): Promise<Done | undefined> {
  const { owner } = table.stage;
  const quest = table.trail.quests.passport;
  const full = count >= 3;
  const done = full
    ? await past(table, play, { method: "passport", key: `pass:${quest}` })
    : undefined;
  for (const [index, step] of table.stamps.slice(0, count).entries()) {
    await insertPlayRow(
      owner,
      "passport_stamp",
      { member: play.member, quest },
      {
        step_id: step,
        idempotency_key: `past:${step}`,
        completion_id: full && index === count - 1 ? done?.completion : null,
        created_at: before(play.at, (count - 1 - index) * 4),
      },
    );
  }
  if (done !== undefined) {
    await table.history.bonus(done, play.member, play.at, { quest, points: 40 });
  }
  return done;
}

async function sendWish(table: Table, play: Play, step: Step): Promise<Done | undefined> {
  const { owner, staff } = table.stage;
  const submission = await insertPlayRow(
    owner,
    "submission",
    { member: play.member, quest: table.trail.quests[step.quest] },
    {
      kind: "text",
      body: step.text,
      points: table.points[step.quest],
      status: "pending",
      idempotency_key: `past:${step.quest}`,
      created_at: step.waiting === true ? play.at : before(play.at, 8),
    },
    "id",
  );
  if (step.waiting === true) return undefined;
  const done = await past(table, play, { method: "submission", key: `sub:${submission}` });
  await owner.query(
    `UPDATE submission SET status = 'approved', reviewed_by_staff = $2, reviewed_at = $3, completion_id = $4,
                           review_key = $5 WHERE id = $1`,
    [submission, staff.editor, play.at, done.completion, `past:${submission}`],
  );
  return done;
}

async function playPlain(table: Table, play: Play): Promise<Done> {
  const { owner, players } = table.stage;
  const { member, step } = play;
  const quest = table.trail.quests[step.quest];
  const done = await past(table, play, {
    ...(step.guided === true ? { method: "my_qr", operator: players.Fahad } : {}),
    ...(step.vote === undefined ? {} : { method: "vote" }),
  });
  const row = { completion_id: done.completion, created_at: play.at };
  if (step.vote !== undefined) {
    await insertPlayRow(owner, "quest_vote", { member, quest }, { ...row, option_id: step.vote });
  }
  if (step.survey !== undefined) {
    await insertPlayRow(
      owner,
      "survey_response",
      { member, quest },
      { ...row, answers: step.survey },
    );
  }
  return done;
}

const writeStep = (table: Table, play: Play): Promise<Done | undefined> => {
  const { step } = play;
  if (step.right !== undefined) return playQuiz(table, play, step.right);
  if (step.stamps !== undefined) return stampPassport(table, play, step.stamps);
  if (step.text !== undefined) return sendWish(table, play, step);
  return step.quest === "souk" ? playGame(table, play) : playPlain(table, play);
};

/** Two travelers met: one pass shown, one scan, both paid. */
export async function writeMeeting(
  table: Table,
  at: Date,
  scanner: Member,
  shown: Member,
  counts: Map<string, number>,
): Promise<void> {
  const { owner } = table.stage;
  const quest = table.trail.quests.friend;
  const pass = await insertPlayRow(
    owner,
    "meet_pass",
    { member: shown, quest },
    {
      token_hash: Buffer.from(`${shown.name}:${scanner.name}`.padEnd(32).slice(0, 32)),
      created_at: before(at, 0.5),
      expires_at: before(at, -0.5),
      ended_at: at,
    },
    "id",
  );
  const pay = (member: Member, method: string) => {
    const occurrence = (counts.get(member.name) ?? 0) + 1;
    counts.set(member.name, occurrence);
    return past(
      table,
      { at, member, step: { quest: "friend" } },
      { method, key: `meet:${pass}`, occurrence },
    );
  };
  const shownDone = await pay(shown, "meet_shown");
  const scanned = await pay(scanner, "meet_scan");
  await owner.query(
    `INSERT INTO meeting (organizer_id, event_id, quest_id, scanner_enrollment, shown_enrollment, pass_id, request_key,
                          scanner_completion, shown_completion, created_at)
     SELECT organizer_id, event_id, quest_id, $2, enrollment_id, id, $3, $4, $5, $6 FROM meet_pass WHERE id = $1`,
    [pass, scanner.enrollment, `past:${pass}`, scanned.completion, shownDone.completion, at],
  );
}

/** The oasis pays its own bonus once its three quests are done. */
const OASIS: readonly QuestKey[] = ["starlight", "wish", "share"];

/** Writes one step of a player's diary, and the stage bonus when it was the stage's last quest. */
export async function writePlay(table: Table, play: Play, finished: Set<QuestKey>): Promise<void> {
  const done = await writeStep(table, play);
  if (done === undefined) return;
  finished.add(play.step.quest);
  if (OASIS.includes(play.step.quest) && OASIS.every((quest) => finished.has(quest))) {
    await table.history.bonus(done, play.member, play.at, {
      stage: table.trail.stages.oasis,
      points: 50,
    });
  }
}

export async function openTable(stage: Stage, trail: Trail, history: EventHistory): Promise<Table> {
  const { rows } = await stage.owner.query<{ id: string }>(
    "SELECT id FROM passport_step WHERE quest_id = $1 ORDER BY position",
    [trail.quests.passport],
  );
  const points = Object.fromEntries(
    Object.entries(questsOf(stage.clock)).map(([key, quest]) => [key, quest.points]),
  ) as Record<QuestKey, number>;
  return { stage, trail, history, points, stamps: rows.map((row) => row.id) };
}
export type PlayTable = Table;
