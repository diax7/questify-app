import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Row = Record<string, unknown>;
type Sent = {
  submission_id: string;
  status: string;
  points: number;
  completion_id: string | null;
  score: string;
  balance: string;
  replayed: boolean;
};
type Reviewed = {
  submission_id: string;
  status: string;
  points: number;
  replayed: boolean;
  completion_id: string | null;
  player_id: string;
};
type QuestOptions = {
  autoApprove?: boolean;
  resubmit?: boolean;
  repeatCap?: number;
  points?: number;
};

const GUIDELINES = "1.0";

const refusal = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
    return "none";
  } catch (error) {
    const pg = error as { code?: string; detail?: string };
    return pg.detail === undefined || pg.detail === "" ? `${pg.code}` : `${pg.code}:${pg.detail}`;
  }
};

/**
 * Submission quests in the database (T-301, migration 0040, ADR-184, ADR-187 to ADR-189): pending points outside the
 * ledger, one approval paying once at the frozen amount, rejections that add nothing, resubmission and the cap, the
 * auto-approve path, removal through both doors, the approval re-checks and what closes pending ones, the rehearsal
 * wipe, burst flags, the word lists, and the closed doors.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("submission quests (database)", () => {
  let db: TestDatabase;
  let pool: Pool;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let ownerA = "";
  let ownerB = "";
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    pool = new Pool({ connectionString: db.appUrl, max: 6 });
    ids = await seedTwoTenants(db.owner);
    ownerA = await addMember(db.owner, ids.orgA, "owner");
    ownerB = await addMember(db.owner, ids.orgB, "owner");
    await db.owner.query(
      "INSERT INTO username_word (word, match, language) VALUES ('qxbad', 'word', 'en'), ('خبيث', 'part', 'ar')",
    );
  });
  afterAll(async () => {
    await pool.end();
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const query = async <T extends Row>(
    context: RequestContext,
    sql: string,
    values: unknown[] = [],
  ) => {
    const client: PoolClient = await pool.connect();
    try {
      return await withRequestContext(
        client,
        context,
        async () => (await client.query<T>(sql, values)).rows,
      );
    } finally {
      client.release();
    }
  };
  const teamA = (): RequestContext => ({ organizerId: ids.orgA, staffUserId: ownerA });

  const newEvent = async (status = "live"): Promise<string> => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Sub Fest', $3, now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [ids.orgA, `SUBF${counter}`, status],
    );
    return event?.id ?? "";
  };
  const newQuest = async (event: string, options: QuestOptions = {}): Promise<string> => {
    const [category] = await owner<{ id: string }>(
      "INSERT INTO category (event_id, name_en) VALUES ($1, 'General') RETURNING id",
      [event],
    );
    const config = {
      accepts: ["text"],
      autoApprove: options.autoApprove ?? false,
      resubmit: options.resubmit ?? false,
    };
    const [quest] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, type_config)
       VALUES ($1, $2, 'submission', 'Tell us', $3, $4, $5) RETURNING id`,
      [event, category?.id, options.points ?? 150, options.repeatCap ?? 1, JSON.stringify(config)],
    );
    return quest?.id ?? "";
  };
  const newPlayer = async (accepted = true): Promise<string> => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`sub_player_${counter}`],
    );
    if (accepted) {
      await owner(
        `INSERT INTO player_acceptance (player_id, document, version, method)
         VALUES ($1, 'community_guidelines', $2, 'submission')`,
        [player?.id, GUIDELINES],
      );
    }
    return player?.id ?? "";
  };
  const enroll = async (player: string, event: string, via = "code"): Promise<string> => {
    const [made] = await owner<{ id: string }>(
      "INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via) VALUES ($1, $2, $3, $4) RETURNING id",
      [ids.orgA, event, player, via],
    );
    return made?.id ?? "";
  };
  const member = async (event: string) => {
    const player = await newPlayer();
    return { player, enrollment: await enroll(player, event) };
  };
  const send = async (
    player: string,
    quest: string,
    body = "My answer",
    key: string = randomUUID(),
  ) =>
    (
      await query<Sent>({ playerId: player }, "SELECT * FROM submit_quest($1, $2, $3, $4)", [
        quest,
        body,
        GUIDELINES,
        key,
      ])
    )[0] as Sent;
  const review = async (
    event: string,
    submission: string,
    decision: "approve" | "reject",
    reason: string | null = null,
    key = randomUUID(),
    usual: string | null = null,
  ) =>
    (
      await query<Reviewed>(
        teamA(),
        "SELECT * FROM staff_review_submission($1, $2, $3, $4, $5, $6, $7)",
        [event, submission, decision, reason, key, randomUUID(), usual],
      )
    )[0] as Reviewed;
  const standing = async (enrollment: string) =>
    (
      await owner<{ score: string; balance: string }>(
        "SELECT score, balance FROM enrollment WHERE id = $1",
        [enrollment],
      )
    )[0];
  const statusOf = async (submission: string) =>
    (
      await owner<{ status: string; reason: string | null; reason_system: boolean }>(
        "SELECT status, reason, reason_system FROM submission WHERE id = $1",
        [submission],
      )
    )[0];
  /** The quests the caller's own answers hold in an event: whether each waits, and its points. */
  const held = async (player: string, event: string) =>
    (
      await query<{ quest_id: string; points: string; waiting: boolean }>(
        { playerId: player },
        "SELECT * FROM own_held_answers($1)",
        [event],
      )
    ).map((row) => [row.quest_id, row.waiting, row.points]);
  const xpOf = async (player: string) =>
    (await owner<{ xp: string }>("SELECT xp FROM player_xp WHERE player_id = $1", [player]))[0]?.xp;
  const operator = async (event: string, abilities = ["review"]) => {
    const player = await newPlayer();
    await owner(
      `INSERT INTO staff_assignment (organizer_id, event_id, player_id, abilities) VALUES ($1, $2, $3, $4)`,
      [ids.orgA, event, player, abilities],
    );
    return player;
  };

  describe("sending", () => {
    it("holds the points pending: nothing in score, balance, XP or the ledger", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player, enrollment } = await member(event);
      const sent = await send(player, quest, "  Hello  ");
      expect(sent).toMatchObject({
        status: "pending",
        points: 150,
        completion_id: null,
        replayed: false,
      });
      expect(await standing(enrollment)).toEqual({ score: "0", balance: "0" });
      expect(await xpOf(player)).toBe("0");
      expect(
        await owner("SELECT count(*)::int AS n FROM ledger_entry WHERE enrollment_id = $1", [
          enrollment,
        ]),
      ).toEqual([{ n: 0 }]);
      expect(
        await owner("SELECT body FROM submission WHERE id = $1", [sent.submission_id]),
      ).toEqual([{ body: "Hello" }]);
    });

    it("replays a key with the first answer, and refuses it for other text", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      const key = randomUUID();
      const first = await send(player, quest, "One", key);
      expect(await send(player, quest, "One", key)).toMatchObject({
        submission_id: first.submission_id,
        replayed: true,
      });
      expect(await refusal(send(player, quest, "Two", key))).toBe("QK422");
      expect(await refusal(send(player, quest, "One", "sub:1"))).toBe("QK422");
    });

    it("keeps one pending per quest and counts pending against the cap", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { repeatCap: 2 });
      const { player } = await member(event);
      const first = await send(player, quest);
      expect(await refusal(send(player, quest))).toBe("SP409");
      await review(event, first.submission_id, "approve");
      const second = await send(player, quest);
      await review(event, second.submission_id, "approve");
      expect(await refusal(send(player, quest))).toBe("QD409:2");
    });

    it("needs the guidelines accepted, an open submission quest, and clean text", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const fresh = await newPlayer(false);
      await enroll(fresh, event);
      expect(await refusal(send(fresh, quest))).toBe("SG403");
      const { player } = await member(event);
      expect(await refusal(send(player, quest, "   "))).toBe("SV422:empty");
      expect(await refusal(send(player, quest, "x".repeat(1001)))).toBe("SV422:too_long");
      expect(await refusal(send(player, quest, "bad‮word"))).toBe("SV422:characters");
      expect(await refusal(send(player, quest, "bell\u0007"))).toBe("SV422:characters");
      const [code] = await owner<{ id: string }>(
        `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
         SELECT $1, category_id, 'enter_code', 'Code', 10, '{"code": "ABCD"}' FROM quest WHERE id = $2 RETURNING id`,
        [event, quest],
      );
      expect(await refusal(send(player, code?.id ?? ""))).toBe("SQ422");
      await owner(
        "UPDATE quest SET closes_at = now() - interval '1 minute', opens_at = NULL WHERE id = $1",
        [quest],
      );
      expect(await refusal(send(player, quest))).toBe("QN403:ended");
      const stranger = await newPlayer();
      expect(await refusal(send(stranger, quest))).toBe("QC404");
    });

    it("refuses video and unknown kinds in the quest's config, at the database too (0193)", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      for (const accepts of ['["video"]', '["text", "video"]', '["photo", "text"]', "[]"]) {
        await expect(
          owner(
            `UPDATE quest SET type_config = jsonb_build_object('accepts', $2::jsonb) WHERE id = $1`,
            [quest, accepts],
          ),
          accepts,
        ).rejects.toMatchObject({ code: "23514" });
      }
      await owner(`UPDATE quest SET type_config = '{"accepts": ["text", "photo"]}' WHERE id = $1`, [
        quest,
      ]);
    });

    it("marks text with a listed word (whole word or part, Arabic or English) without blocking it", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { repeatCap: 5, autoApprove: true });
      const { player } = await member(event);
      const marked = async (body: string) => {
        const sent = await send(player, quest, body);
        return (
          await owner<{ marked: boolean }>("SELECT marked FROM submission WHERE id = $1", [
            sent.submission_id,
          ])
        )[0]?.marked;
      };
      expect(await marked("hello, QXBAD!")).toBe(true);
      expect(await marked("قالها الخبيثون")).toBe(true);
      expect(await marked("a qxbadge is fine")).toBe(false);
      expect(await marked("كلام طيب")).toBe(false);
    });
  });

  describe("reviewing", () => {
    it("approves once at the frozen amount, with XP and a completion under the fixed key", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player, enrollment } = await member(event);
      const sent = await send(player, quest);
      await owner("UPDATE quest SET points = 999 WHERE id = $1", [quest]);
      const key = randomUUID();
      const approved = await review(event, sent.submission_id, "approve", null, key);
      expect(approved).toMatchObject({
        status: "approved",
        points: 150,
        replayed: false,
        completion_id: expect.any(String),
        player_id: player,
      });
      expect(await review(event, sent.submission_id, "approve", null, key)).toEqual({
        ...approved,
        replayed: true,
      });
      expect(await refusal(review(event, sent.submission_id, "reject", "late", key))).toBe("SK422");
      expect(await refusal(review(event, sent.submission_id, "approve"))).toBe("SR409:approved");
      expect(await standing(enrollment)).toEqual({ score: "150", balance: "150" });
      expect(await xpOf(player)).toBe("100");
      expect(
        await owner(
          "SELECT method, idempotency_key FROM quest_completion WHERE enrollment_id = $1",
          [enrollment],
        ),
      ).toEqual([{ method: "submission", idempotency_key: `sub:${sent.submission_id}` }]);
      expect(
        await owner("SELECT action FROM audit_log WHERE target_id = $1", [sent.submission_id]),
      ).toEqual([{ action: "event.submission_approved" }]);
    });

    it("pays once when two reviewers approve at the same moment", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player, enrollment } = await member(event);
      const sent = await send(player, quest);
      const clients = [
        new Client({ connectionString: db.appUrl }),
        new Client({ connectionString: db.appUrl }),
      ];
      await Promise.all(clients.map((client) => client.connect()));
      try {
        const outcomes = await Promise.all(
          clients.map((client) =>
            refusal(
              withRequestContext(client, teamA(), () =>
                client.query(
                  "SELECT * FROM staff_review_submission($1, $2, 'approve', NULL, $3, $4)",
                  [event, sent.submission_id, randomUUID(), randomUUID()],
                ),
              ),
            ),
          ),
        );
        expect(outcomes.toSorted()).toEqual(["SR409:approved", "none"]);
      } finally {
        await Promise.all(clients.map((client) => client.end()));
      }
      expect(await standing(enrollment)).toEqual({ score: "150", balance: "150" });
    });

    it("rejects only with a reason and adds nothing; resubmit decides what follows", async () => {
      const event = await newEvent();
      const closedQuest = await newQuest(event);
      const openQuest = await newQuest(event, { resubmit: true });
      const { player, enrollment } = await member(event);
      const first = await send(player, closedQuest);
      expect(await refusal(review(event, first.submission_id, "reject", null))).toBe("AR400");
      expect(await refusal(review(event, first.submission_id, "reject", "  "))).toBe("AR400");
      await review(event, first.submission_id, "reject", "Off topic");
      expect(await statusOf(first.submission_id)).toEqual({
        status: "rejected",
        reason: "Off topic",
        reason_system: false,
      });
      expect(await standing(enrollment)).toEqual({ score: "0", balance: "0" });
      expect(await refusal(send(player, closedQuest))).toBe("QD409:closed");
      const again = await send(player, openQuest);
      await review(event, again.submission_id, "reject", "Blurry wording");
      expect(await send(player, openQuest)).toMatchObject({ status: "pending" });
    });

    it("keeps which usual reason a rejection gave, and none for free words or an approval", async () => {
      const event = await newEvent();
      const { player } = await member(event);
      const decided = async (
        decision: "approve" | "reject",
        reason: string | null,
        usual: string | null,
      ) => {
        const sent = await send(player, await newQuest(event));
        await review(event, sent.submission_id, decision, reason, randomUUID(), usual);
        return sent.submission_id;
      };
      const unclear = await decided("reject", "Not clear enough", "unclear");
      const free = await decided("reject", "Show the whole stand", null);
      const paid = await decided("approve", null, "rules");
      const operated = (await send(player, await newQuest(event))).submission_id;
      await query(
        { playerId: await operator(event) },
        "SELECT * FROM operator_review_submission($1, $2, 'reject', 'Against the rules', $3, 'rules')",
        [event, operated, randomUUID()],
      );
      const kept = [
        { id: operated, reason: "Against the rules", reason_key: "rules" },
        { id: paid, reason: null, reason_key: null },
        { id: free, reason: "Show the whole stand", reason_key: null },
        { id: unclear, reason: "Not clear enough", reason_key: "unclear" },
      ];
      expect(
        await query(
          { playerId: player },
          "SELECT id, reason, reason_key FROM own_submissions($1)",
          [event],
        ),
      ).toEqual(kept);
      expect(
        await query(
          teamA(),
          "SELECT id, reason, reason_key FROM event_submissions($1, 'done', NULL, 10)",
          [event],
        ),
      ).toEqual(kept);
      const waits = (await send(player, await newQuest(event))).submission_id;
      await expect(
        review(event, waits, "reject", "So", randomUUID(), "other"),
      ).rejects.toMatchObject({ code: "23514" });
    });

    it("says in both queues whether the quest lets the player send again", async () => {
      const event = await newEvent();
      const { player } = await member(event);
      const final = await send(player, await newQuest(event));
      const again = await send(player, await newQuest(event, { resubmit: true }));
      const waiting = [
        { id: final.submission_id, resubmit: false },
        { id: again.submission_id, resubmit: true },
      ];
      expect(
        await query(
          teamA(),
          "SELECT id, resubmit FROM event_submissions($1, 'pending', NULL, 10)",
          [event],
        ),
      ).toEqual(waiting);
      expect(
        await query(
          { playerId: await operator(event) },
          "SELECT id, resubmit FROM operator_submissions($1, NULL, 10)",
          [event],
        ),
      ).toEqual(waiting);
    });

    it("lets an operator with review approve inside their quests, never their own or with the ability off", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const other = await newQuest(event);
      const { player } = await member(event);
      const sent = await send(player, quest);
      const off = await operator(event, ["award"]);
      const asOperator = (who: string, id: string) =>
        query(
          { playerId: who },
          "SELECT * FROM operator_review_submission($1, $2, 'approve', NULL, $3)",
          [event, id, randomUUID()],
        );
      expect(await refusal(asOperator(off, sent.submission_id))).toBe("OA403");
      expect(await refusal(asOperator(player, sent.submission_id))).toBe("OP403");
      const limited = await operator(event);
      await owner(
        `INSERT INTO staff_assignment_quest (assignment_id, event_id, quest_id)
         SELECT id, event_id, $2 FROM staff_assignment WHERE player_id = $1`,
        [limited, other],
      );
      expect(await refusal(asOperator(limited, sent.submission_id))).toBe("OS403");
      const listed = () =>
        query({ playerId: limited }, "SELECT id FROM operator_submissions($1, NULL, 50)", [event]);
      expect(await listed()).toEqual([]);
      // The limit holds when the one quest in it is deleted.
      await owner("DELETE FROM quest WHERE id = $1", [other]);
      expect(await refusal(asOperator(limited, sent.submission_id))).toBe("OS403");
      expect(await listed()).toEqual([]);
      const reviewer = await operator(event);
      await owner("UPDATE staff_assignment SET can_play = true WHERE player_id = $1", [reviewer]);
      await enroll(reviewer, event);
      const own = await send(reviewer, quest);
      expect(await refusal(asOperator(reviewer, own.submission_id))).toBe("SS403");
      expect(
        (
          await query<{ id: string }>(
            { playerId: reviewer },
            "SELECT id FROM operator_submissions($1, NULL, 50)",
            [event],
          )
        ).map((row) => row.id),
      ).toEqual([sent.submission_id]);
      await expect(asOperator(reviewer, sent.submission_id)).resolves.toHaveLength(1);
      expect(
        await owner("SELECT actor, operator_id FROM ledger_entry WHERE quest_id = $1", [quest]),
      ).toEqual([{ actor: "operator", operator_id: reviewer }]);
    });

    it("keeps another organizer's team out", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      const sent = await send(player, quest);
      const teamB = { organizerId: ids.orgB, staffUserId: ownerB };
      expect(
        await refusal(
          query(teamB, "SELECT * FROM staff_review_submission($1, $2, 'approve', NULL, $3, $4)", [
            event,
            sent.submission_id,
            randomUUID(),
            randomUUID(),
          ]),
        ),
      ).toBe("AN404");
      expect(
        await refusal(
          query(teamB, "SELECT * FROM event_submissions($1, 'pending', NULL, 50)", [event]),
        ),
      ).toBe("AN404");
      expect(await refusal(review(ids.eventA, sent.submission_id, "approve"))).toBe("SN404");
    });
  });

  describe("approval re-checks", () => {
    it.each(["banned", "removed", "left"])(
      "closes pending ones with a system reason when the player becomes %s, and refuses to approve them",
      async (status) => {
        const event = await newEvent();
        const quest = await newQuest(event, { resubmit: false });
        const { player, enrollment } = await member(event);
        const sent = await send(player, quest);
        await owner("UPDATE enrollment SET status = $2 WHERE id = $1", [enrollment, status]);
        expect(await statusOf(sent.submission_id)).toEqual({
          status: "rejected",
          reason: "left_event",
          reason_system: true,
        });
        expect(await refusal(review(event, sent.submission_id, "approve"))).toBe("SR409:rejected");
        await owner("UPDATE enrollment SET status = 'active' WHERE id = $1", [enrollment]);
        expect(await send(player, quest)).toMatchObject({ status: "pending" });
      },
    );

    it("refuses approval while the player is banned from the platform (SE409)", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      const sent = await send(player, quest);
      await owner("UPDATE player SET status = 'banned' WHERE id = $1", [player]);
      expect(await refusal(review(event, sent.submission_id, "approve"))).toBe("SE409");
      expect(await statusOf(sent.submission_id)).toMatchObject({ status: "pending" });
      expect(await review(event, sent.submission_id, "reject", "Banned")).toMatchObject({
        status: "rejected",
        completion_id: null,
      });
    });

    it("refuses approval once the event is archived (SE409), and closes nothing by itself", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      const sent = await send(player, quest);
      await owner("UPDATE event SET status = 'archived' WHERE id = $1", [event]);
      expect(await refusal(review(event, sent.submission_id, "approve"))).toBe("SE409");
      expect(await statusOf(sent.submission_id)).toMatchObject({ status: "pending" });
    });

    it("adds score only once the shop has closed after the event (FR-1710)", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player, enrollment } = await member(event);
      const sent = await send(player, quest);
      await owner(
        `UPDATE event SET status = 'ended', ends_at = now() - interval '5 days', starts_at = now() - interval '6 days',
                          shop_days_after = 1 WHERE id = $1`,
        [event],
      );
      await review(event, sent.submission_id, "approve");
      expect(await standing(enrollment)).toEqual({ score: "150", balance: "0" });
    });

    it("clears the text on account deletion and closes what waits", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { repeatCap: 2, autoApprove: false });
      const { player, enrollment } = await member(event);
      const refused = await send(player, await newQuest(event), "Zero");
      await review(event, refused.submission_id, "reject", "Sent before", randomUUID(), "repeat");
      const done = await send(player, quest, "First");
      await review(event, done.submission_id, "approve");
      const waiting = await send(player, quest, "Second");
      await owner("SELECT erase_rows($1, ARRAY[$2]::uuid[], NULL)", [player, enrollment]);
      expect(
        await owner(
          `SELECT status, body, reason, reason_key, erased_at IS NOT NULL AS erased FROM submission
           WHERE enrollment_id = $1 ORDER BY id`,
          [enrollment],
        ),
      ).toEqual([
        { status: "rejected", body: null, reason: null, reason_key: null, erased: true },
        { status: "approved", body: null, reason: null, reason_key: null, erased: true },
        { status: "rejected", body: null, reason: "left_event", reason_key: null, erased: true },
      ]);
      expect(await statusOf(waiting.submission_id)).toMatchObject({ reason_system: true });
    });
  });

  describe("auto-approve and removal", () => {
    it("pays at once, stays unseen in the queue, and is removable through remove_submission", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { autoApprove: true });
      const { player, enrollment } = await member(event);
      const sent = await send(player, quest);
      expect(sent).toMatchObject({ status: "approved", score: "150", balance: "150" });
      const unseen = await query<{ id: string }>(
        teamA(),
        "SELECT id FROM event_submissions($1, 'unseen', NULL, 50)",
        [event],
      );
      expect(unseen.map((row) => row.id)).toEqual([sent.submission_id]);
      expect(
        await query(teamA(), "SELECT mark_submissions_seen($1, ARRAY[$2]::bigint[]) AS n", [
          event,
          sent.submission_id,
        ]),
      ).toEqual([{ n: 1 }]);
      expect(
        await query(teamA(), "SELECT id FROM event_submissions($1, 'unseen', NULL, 50)", [event]),
      ).toEqual([]);
      const key = randomUUID();
      const remove = () =>
        query(teamA(), "SELECT * FROM remove_submission($1, $2, 'Spam', $3, $4)", [
          event,
          sent.submission_id,
          key,
          randomUUID(),
        ]);
      await remove();
      expect(await remove()).toMatchObject([{ replayed: true }]);
      expect(await statusOf(sent.submission_id)).toEqual({
        status: "removed",
        reason: "Spam",
        reason_system: false,
      });
      expect(await standing(enrollment)).toEqual({ score: "0", balance: "0" });
      expect(await xpOf(player)).toBe("0");
      expect(
        await owner(
          "SELECT kind, score_delta FROM ledger_entry WHERE enrollment_id = $1 ORDER BY id",
          [enrollment],
        ),
      ).toEqual([
        { kind: "quest", score_delta: "150" },
        { kind: "removal", score_delta: "-150" },
      ]);
      expect(
        await refusal(
          query(teamA(), "SELECT * FROM remove_submission($1, $2, 'Again', $3, $4)", [
            event,
            sent.submission_id,
            randomUUID(),
            randomUUID(),
          ]),
        ),
      ).toBe("SR409:removed");
    });

    it("marks the submission removed when its entry is removed through remove_award", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      const sent = await send(player, quest);
      await review(event, sent.submission_id, "approve");
      const [entry] = await owner<{ id: string }>(
        "SELECT l.id FROM ledger_entry l JOIN submission s ON s.completion_id = l.completion_id WHERE s.id = $1",
        [sent.submission_id],
      );
      await query(teamA(), "SELECT * FROM remove_award($1, $2, 'Copied', $3, $4)", [
        event,
        entry?.id,
        randomUUID(),
        randomUUID(),
      ]);
      expect(await statusOf(sent.submission_id)).toMatchObject({
        status: "removed",
        reason: "Copied",
      });
    });

    it("refuses removing a pending submission", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      const sent = await send(player, quest);
      expect(
        await refusal(
          query(teamA(), "SELECT * FROM remove_submission($1, $2, 'No', $3, $4)", [
            event,
            sent.submission_id,
            randomUUID(),
            randomUUID(),
          ]),
        ),
      ).toBe("SR409:pending");
    });
  });

  describe("flags, rehearsal and quests", () => {
    it("raises no burst for fast approvals, but auto-approved bursts still count", async () => {
      const event = await newEvent();
      const reviewed = await newQuest(event, { repeatCap: 12 });
      const auto = await newQuest(event, { repeatCap: 12, autoApprove: true });
      const first = await member(event);
      for (let i = 0; i < 11; i += 1) {
        const sent = await send(first.player, reviewed, `Answer ${i}`);
        await review(event, sent.submission_id, "approve");
      }
      expect(
        await owner("SELECT count(*)::int AS n FROM flag WHERE enrollment_id = $1", [
          first.enrollment,
        ]),
      ).toEqual([{ n: 0 }]);
      const second = await member(event);
      for (let i = 0; i < 10; i += 1) {
        await send(second.player, auto, `Answer ${i}`);
      }
      expect(
        await owner("SELECT kind FROM flag WHERE enrollment_id = $1", [second.enrollment]),
      ).toEqual([{ kind: "burst" }]);
    });

    it("erases a rehearsal account's submissions with the rehearsal", async () => {
      const event = await newEvent("draft");
      await owner(
        "INSERT INTO event_rehearsal (event_id, organizer_id, code) VALUES ($1, $2, 'ABCD-EFGH')",
        [event, ids.orgA],
      );
      const quest = await newQuest(event, { repeatCap: 2 });
      const player = await newPlayer();
      const enrollment = await enroll(player, event, "rehearsal");
      const sent = await send(player, quest);
      await review(event, sent.submission_id, "approve");
      await send(player, quest);
      const [wiped] = await owner<{ counts: Row }>(
        "SELECT wipe_rehearsal($1, 'go_live', $2) AS counts",
        [event, randomUUID()],
      );
      expect(wiped?.counts).toMatchObject({ accounts: 1, completions: 1, submissions: 2 });
      expect(
        await owner("SELECT count(*)::int AS n FROM submission WHERE enrollment_id = $1", [
          enrollment,
        ]),
      ).toEqual([{ n: 0 }]);
    });

    it("keeps a quest with submissions from being deleted", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player } = await member(event);
      await send(player, quest);
      await expect(owner("DELETE FROM quest WHERE id = $1", [quest])).rejects.toMatchObject({
        code: "23503",
        table: "submission",
      });
    });
  });

  describe("reading", () => {
    it("shows a player only their own submissions", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { resubmit: true });
      const me = await member(event);
      const other = await member(event);
      const mine = await send(me.player, quest, "Mine");
      await send(other.player, quest, "Theirs");
      await review(event, mine.submission_id, "reject", "Try again");
      expect(
        await query(
          { playerId: me.player },
          "SELECT id, status, body, reason, resubmit FROM own_submissions($1)",
          [event],
        ),
      ).toEqual([
        {
          id: mine.submission_id,
          status: "rejected",
          body: "Mine",
          reason: "Try again",
          resubmit: true,
        },
      ]);
      expect(
        await query({ playerId: randomUUID() }, "SELECT * FROM own_submissions($1)", [event]),
      ).toEqual([]);
    });

    it("sums every pending submission's points, past the list's 200 rows, and only the caller's", async () => {
      const event = await newEvent();
      const me = await member(event);
      const other = await member(event);
      await send(other.player, await newQuest(event, { points: 7 }));
      await owner(
        `WITH made AS (
           INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
           SELECT $2, (SELECT id FROM category WHERE event_id = $2 LIMIT 1), 'submission', 'Q' || i, 10,
                  '{"accepts": ["text"], "autoApprove": false, "resubmit": false}'
           FROM generate_series(1, 250) AS i RETURNING id)
         INSERT INTO submission (organizer_id, event_id, quest_id, enrollment_id, kind, body, points, status,
                                 idempotency_key)
         SELECT $1, $2, made.id, $3, 'text', 'Hi', 10, 'pending', 'k-' || made.id FROM made`,
        [ids.orgA, event, me.enrollment],
      );
      const pending = async (player: string) =>
        (
          await query<{ points: string }>(
            { playerId: player },
            "SELECT own_pending_points($1) AS points",
            [event],
          )
        )[0]?.points;
      expect(await pending(me.player)).toBe("2500");
      expect(await pending(other.player)).toBe("7");
      expect(await pending(randomUUID())).toBe("0");
    });

    it("names the answers that hold a quest: those in review, then those refused with no second try (0212)", async () => {
      const event = await newEvent();
      const quest = {
        waits: await newQuest(event, { points: 30 }),
        shut: await newQuest(event, { points: 40 }),
        again: await newQuest(event, { resubmit: true }),
        resent: await newQuest(event, { resubmit: true, points: 50 }),
        paid: await newQuest(event),
        byPlatform: await newQuest(event),
      };
      const me = await member(event);
      const other = await member(event);
      const refused = async (target: string) => {
        const sent = await send(me.player, target);
        await review(event, sent.submission_id, "reject", "Off topic");
        return sent.submission_id;
      };
      const waiting = await send(me.player, quest.waits, "Hall 3");
      await refused(quest.shut);
      await refused(quest.again);
      await refused(quest.resent);
      await send(me.player, quest.resent, "Better");
      await review(event, (await send(me.player, quest.paid)).submission_id, "approve");
      const closed = await refused(quest.byPlatform);
      await owner("UPDATE submission SET reason_system = true WHERE id = $1", [closed]);
      await send(other.player, quest.waits, "Theirs");
      expect(await held(me.player, event)).toEqual([
        [quest.resent, true, "50"],
        [quest.waits, true, "30"],
        [quest.shut, false, "40"],
      ]);
      const [row] = await query<Row>(
        { playerId: me.player },
        "SELECT * FROM own_held_answers($1) WHERE quest_id = $2",
        [event, quest.waits],
      );
      expect(row).toEqual({
        submission_id: waiting.submission_id,
        quest_id: quest.waits,
        title_ar: null,
        title_en: "Tell us",
        sent_at: expect.any(Date),
        points: "30",
        waiting: true,
      });
      // the door agrees with each: held, refused for good, open for another try
      expect(await refusal(send(me.player, quest.waits))).toBe("SP409");
      expect(await refusal(send(me.player, quest.shut))).toBe("QD409:closed");
      expect(await send(me.player, quest.again)).toMatchObject({ status: "pending" });
    });

    it("keeps held answers to the caller's own active seat (0212)", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const me = await member(event);
      await send(me.player, quest);
      const elsewhere = await newEvent();
      await enroll(me.player, elsewhere);
      expect(await held(me.player, event)).toHaveLength(1);
      expect(await held(me.player, elsewhere)).toEqual([]);
      expect(await held(randomUUID(), event)).toEqual([]);
      expect(await query(teamA(), "SELECT * FROM own_held_answers($1)", [event])).toEqual([]);
      expect(await query({}, "SELECT * FROM own_held_answers($1)", [event])).toEqual([]);
      // Leaving closes what waits, so the answer is put back: the seat alone must be what shuts the reader.
      const seat = async (status: string) => {
        await owner("UPDATE enrollment SET status = $2 WHERE id = $1", [me.enrollment, status]);
        await owner(
          `UPDATE submission SET status = 'pending', reason = NULL, reason_system = false, reviewed_at = NULL
           WHERE enrollment_id = $1`,
          [me.enrollment],
        );
        return held(me.player, event);
      };
      for (const status of ["pending", "declined", "left", "removed", "banned"]) {
        expect([status, await seat(status)]).toEqual([status, []]);
      }
      expect(await seat("active")).toHaveLength(1);
      await owner("UPDATE player SET status = 'banned' WHERE id = $1", [me.player]);
      expect(await held(me.player, event)).toEqual([]);
    });

    it("adds up to Home's waiting number, a boost and more than 200 answers included (0212)", async () => {
      const event = await newEvent();
      const boosted = await newQuest(event, { points: 40 });
      await owner(
        `INSERT INTO boost (organizer_id, event_id, category_id, multiplier, starts_at, ends_at)
         SELECT $1, $2, category_id, 2, now() - interval '1 minute', now() + interval '1 hour' FROM quest WHERE id = $3`,
        [ids.orgA, event, boosted],
      );
      const me = await member(event);
      await send(me.player, boosted);
      await owner(
        `WITH made AS (
           INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
           SELECT $2, (SELECT id FROM category WHERE event_id = $2 AND id <> (SELECT category_id FROM quest WHERE id = $4)
                       LIMIT 1), 'submission', 'Q' || i, 10,
                  '{"accepts": ["text"], "autoApprove": false, "resubmit": false}'
           FROM generate_series(1, 230) AS i RETURNING id)
         INSERT INTO submission (organizer_id, event_id, quest_id, enrollment_id, kind, body, points, status,
                                 idempotency_key)
         SELECT $1, $2, made.id, $3, 'text', 'Hi', 10, 'pending', 'k-' || made.id FROM made`,
        [ids.orgA, event, me.enrollment, boosted],
      );
      const lines = await held(me.player, event);
      expect(lines).toHaveLength(231);
      expect(lines).toContainEqual([boosted, true, "80"]);
      const [home] = await query<{ points: string }>(
        { playerId: me.player },
        "SELECT own_pending_points($1) AS points",
        [event],
      );
      expect(home?.points).toBe("2380");
      expect(lines.reduce((sum, [, , points]) => sum + Number(points), 0)).toBe(2380);
    });

    it("pages the team's queue: pending oldest first, done newest first", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { repeatCap: 1 });
      const players = [await member(event), await member(event), await member(event)];
      const sent = [];
      for (const one of players) {
        sent.push(await send(one.player, quest));
      }
      const page = await query<{ id: string }>(
        teamA(),
        "SELECT id FROM event_submissions($1, 'pending', NULL, 2)",
        [event],
      );
      expect(page.map((row) => row.id)).toEqual([sent[0]?.submission_id, sent[1]?.submission_id]);
      const next = await query<{ id: string }>(
        teamA(),
        "SELECT id FROM event_submissions($1, 'pending', $2, 2)",
        [event, sent[1]?.submission_id],
      );
      expect(next.map((row) => row.id)).toEqual([sent[2]?.submission_id]);
      await review(event, sent[0]?.submission_id ?? "", "approve");
      await review(event, sent[2]?.submission_id ?? "", "reject", "No");
      const done = await query<{ id: string }>(
        teamA(),
        "SELECT id FROM event_submissions($1, 'done', NULL, 10)",
        [event],
      );
      expect(done.map((row) => row.id)).toEqual([sent[2]?.submission_id, sent[0]?.submission_id]);
    });
  });

  describe("closed doors", () => {
    it("keeps the table and the internal helpers away from the API role", async () => {
      for (const sql of [
        "SELECT * FROM submission",
        "INSERT INTO submission (organizer_id) VALUES (gen_random_uuid())",
        "SELECT text_marked('x')",
        "SELECT clean_submission_text('x')",
        "SELECT reviewer_paid('submission', 'sub:1')",
        "SELECT operator_reviews_quest(gen_random_uuid(), gen_random_uuid(), gen_random_uuid())",
        "SELECT review_operator(gen_random_uuid())",
        "SELECT * FROM queue_rows(gen_random_uuid(), 'pending', NULL, 1, NULL)",
        "SELECT pay_submission(NULL::submission, NULL, NULL)",
      ]) {
        await expect(db.app.query(sql), sql).rejects.toThrow(/permission denied/);
      }
    });
  });
});
