import { randomBytes, randomUUID } from "node:crypto";
import { Client } from "pg";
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

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => undefined,
    (error: { code?: string; detail?: string }) => ({ code: error.code, detail: error.detail }),
  );

/**
 * Operators in the database (T-204, T-205, migration 0026): invites and their single claim, the owner's management,
 * the station scan through the one completion engine, removal at once, operators who may not play, operators off the
 * boards, quest verification methods and the My QR version.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("operators (database)", () => {
  let db: TestDatabase;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let ownerA: string;
  let editorA: string;
  let ownerB: string;
  let counter = 0;

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = await seedTwoTenants(db.owner);
    ownerA = await addMember(db.owner, ids.orgA, "owner");
    editorA = await addMember(db.owner, ids.orgA, "editor");
    ownerB = await addMember(db.owner, ids.orgB, "owner");
  });
  afterAll(async () => {
    await db.close();
  });

  const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const as = async <T extends Row>(
    context: RequestContext,
    sql: string,
    values: unknown[] = [],
    client: Client = db.app,
  ) => withRequestContext(client, context, async () => (await client.query<T>(sql, values)).rows);
  const seatA = () => ({ organizerId: ids.orgA, staffUserId: ownerA });
  const editorSeat = () => ({ organizerId: ids.orgA, staffUserId: editorA });
  const seatB = () => ({ organizerId: ids.orgB, staffUserId: ownerB });
  const newEvent = async (fields: { status?: string; ends?: string } = {}): Promise<string> => {
    counter += 1;
    const [event] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, $2, 'Op Fest', $3, now() - interval '1 hour', now() + $4::interval) RETURNING id`,
      [ids.orgA, `OPS${counter}`, fields.status ?? "live", fields.ends ?? "1 day"],
    );
    await owner("INSERT INTO category (event_id, name_en, position) VALUES ($1, 'General', 0)", [
      event?.id,
    ]);
    return event?.id ?? "";
  };

  const newPlayer = async (email?: string): Promise<string> => {
    counter += 1;
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`op_player_${counter}`],
    );
    await owner("INSERT INTO player_contact (player_id, email) VALUES ($1, $2)", [
      player?.id,
      email ?? `op${counter}@najd.sa`,
    ]);
    return player?.id ?? "";
  };

  const enroll = async (event: string, player: string, status = "active"): Promise<string> => {
    const [row] = await owner<{ id: string }>(
      "INSERT INTO enrollment (organizer_id, event_id, player_id, status) VALUES ($1, $2, $3, $4) RETURNING id",
      [ids.orgA, event, player, status],
    );
    return row?.id ?? "";
  };

  const newQuest = async (
    event: string,
    fields: { verification?: string[]; repeatCap?: number; type?: string } = {},
  ): Promise<string> => {
    const [category] = await owner<{ id: string }>("SELECT id FROM category WHERE event_id = $1", [
      event,
    ]);
    const [quest] = await owner<{ id: string }>(
      `INSERT INTO quest (event_id, category_id, type, title_en, points, repeat_cap, visible, type_config, verification)
       VALUES ($1, $2, $3, 'Station', 10, $4, true, $5, $6) RETURNING id`,
      [
        event,
        category?.id,
        fields.type ?? "scan_qr",
        fields.repeatCap ?? 1,
        fields.type === "enter_code" ? '{"code":"OPEN"}' : "{}",
        fields.verification ?? ["quest_qr", "my_qr"],
      ],
    );
    return quest?.id ?? "";
  };

  const invite = async (
    event: string,
    fields: { kind?: string; email?: string | null; abilities?: string[]; count?: number } = {},
    seat: RequestContext = seatA(),
  ) =>
    as<{ id: string }>(
      seat,
      "SELECT id FROM create_operator_invites($1, $2, $3, $4, $5, $6, $7) AS id",
      [
        event,
        fields.kind ?? "personal",
        "Gate crew",
        fields.email ?? null,
        fields.abilities ?? ["scan_quests"],
        fields.count ?? 1,
        randomUUID(),
      ],
    );

  const claim = async (player: string, inviteId: string, client: Client = db.app) =>
    (
      await as<{ outcome: string; event_id: string | null }>(
        { playerId: player },
        "SELECT * FROM claim_operator_invite($1, $2)",
        [inviteId, randomUUID()],
        client,
      )
    )[0];

  /** An operator of the event, through a real invite and claim. */
  const newOperator = async (
    event: string,
    abilities: string[] = ["scan_quests"],
  ): Promise<{ player: string; assignment: string }> => {
    const player = await newPlayer();
    const [made] = await invite(event, { abilities });
    await claim(player, made?.id ?? "");
    const [row] = await owner<{ id: string }>(
      "SELECT id FROM staff_assignment WHERE event_id = $1 AND player_id = $2",
      [event, player],
    );
    return { player, assignment: row?.id ?? "" };
  };

  const scan = (
    operator: string,
    quest: string,
    scanned: string,
    fields: { version?: number; key?: string } = {},
  ) =>
    as<{ completion_id: string; points: string; occurrence: number; replayed: boolean }>(
      { playerId: operator },
      "SELECT * FROM operator_complete_quest($1, $2, $3, $4)",
      [quest, scanned, fields.version ?? 1, fields.key ?? randomUUID()],
    );

  const setOperator = (
    event: string,
    assignment: string,
    fields: { abilities?: string[]; canPlay?: boolean; quests?: string[] },
    seat: RequestContext = seatA(),
  ) =>
    as<{ outcome: string }>(seat, "SELECT set_operator($1, $2, $3, $4, $5, $6) AS outcome", [
      event,
      assignment,
      fields.abilities ?? ["scan_quests"],
      fields.canPlay ?? false,
      fields.quests ?? [],
      randomUUID(),
    ]).then((rows) => rows[0]?.outcome);

  describe("invites", () => {
    it("lets the owner create personal, batch and email invites, and nobody else", async () => {
      const event = await newEvent();
      const [one] = await invite(event);
      expect(one?.id).toMatch(/^[0-9a-f-]{36}$/);
      const batch = await invite(event, { count: 3 });
      expect(batch).toHaveLength(3);
      const labels = await owner<{ label: string; batch_id: string | null }>(
        "SELECT label, batch_id FROM operator_invite WHERE id = ANY ($1) ORDER BY label",
        [batch.map((row) => row.id)],
      );
      expect(labels.map((row) => row.label)).toEqual(["Gate crew 1", "Gate crew 2", "Gate crew 3"]);
      expect(new Set(labels.map((row) => row.batch_id)).size).toBe(1);
      const [email] = await invite(event, { kind: "email", email: "crew@najd.sa" });
      const [stored] = await owner<{ expires_at: Date; label: string }>(
        "SELECT expires_at, label FROM operator_invite WHERE id = $1",
        [email?.id],
      );
      // Whatever name the caller gives it, an emailed invite goes by its masked address.
      expect(stored?.label).toBe("c•••@najd.sa");
      const [long] = await invite(event, {
        kind: "email",
        email: `crew@${"najd-".repeat(15)}events.sa`,
      });
      expect(
        await owner("SELECT length(label) AS letters FROM operator_invite WHERE id = $1", [
          long?.id,
        ]),
      ).toEqual([{ letters: 60 }]);
      expect(stored?.expires_at.getTime()).toBeLessThanOrEqual(Date.now() + 7 * 86_400_000);

      expect(await failure(invite(event, {}, editorSeat()))).toMatchObject({ code: "OO403" });
      expect(await failure(invite(event, {}, seatB()))).toMatchObject({ code: "ON404" });
      expect(await failure(invite(event, {}, { playerId: ids.playerA }))).toMatchObject({
        code: "ON404",
      });
      expect(
        await failure(invite(event, { kind: "email", count: 2, email: "a@b.sa" })),
      ).toMatchObject({ code: "22023" });
      expect(await failure(invite(event, { abilities: ["fly"] }))).toMatchObject({ code: "23514" });
      expect(await failure(invite(event, { kind: "email" }))).toMatchObject({ code: "22023" });
      expect(await failure(invite(event, { email: "a@b.sa" }))).toMatchObject({ code: "22023" });
    });

    it("refuses invites for an ended event and above 500 open ones", async () => {
      const ended = await newEvent({ status: "ended", ends: "-1 minute" });
      expect(await failure(invite(ended))).toMatchObject({ code: "OE409" });
      const event = await newEvent();
      for (let round = 0; round < 5; round += 1) {
        await invite(event, { count: 100 });
      }
      expect(await failure(invite(event))).toMatchObject({ code: "OI409" });
    });

    it("previews without writing, then claims once; a second claim sees it used", async () => {
      const event = await newEvent();
      const [made] = await invite(event, { abilities: ["scan_quests", "hand_over"] });
      const player = await newPlayer();
      const [preview] = await as<{ outcome: string; name_en: string; abilities: string[] }>(
        { playerId: player },
        "SELECT * FROM preview_operator_invite($1)",
        [made?.id],
      );
      expect(preview).toMatchObject({
        outcome: "ok",
        name_en: "Op Fest",
        abilities: ["scan_quests", "hand_over"],
      });
      expect(
        await owner("SELECT 1 FROM staff_assignment WHERE player_id = $1", [player]),
      ).toHaveLength(0);

      expect(await claim(player, made?.id ?? "")).toEqual({ outcome: "claimed", event_id: event });
      const [assignment] = await owner<{
        abilities: string[];
        can_play: boolean;
        invite_id: string;
      }>("SELECT abilities, can_play, invite_id FROM staff_assignment WHERE player_id = $1", [
        player,
      ]);
      expect(assignment).toEqual({
        abilities: ["scan_quests", "hand_over"],
        can_play: false,
        invite_id: made?.id,
      });
      const other = await newPlayer();
      expect(await claim(other, made?.id ?? "")).toEqual({ outcome: "used", event_id: null });
    });

    it("gives one invite to one of two people claiming at the same moment", async () => {
      const event = await newEvent();
      const [made] = await invite(event);
      const players = [await newPlayer(), await newPlayer()];
      const clients = await Promise.all(
        players.map(async () => {
          const client = new Client({ connectionString: db.appUrl });
          await client.connect();
          return client;
        }),
      );
      try {
        const outcomes = await Promise.all(
          players.map((player, index) => claim(player, made?.id ?? "", clients[index])),
        );
        expect(outcomes.map((row) => row?.outcome).toSorted()).toEqual(["claimed", "used"]);
      } finally {
        await Promise.all(clients.map((client) => client.end()));
      }
      expect(
        await owner("SELECT 1 FROM staff_assignment WHERE event_id = $1", [event]),
      ).toHaveLength(1);
    });

    it("makes one assignment when one person claims two invites of an event at once", async () => {
      const event = await newEvent();
      const made = await invite(event, { count: 2 });
      const player = await newPlayer();
      const clients = await Promise.all(
        made.map(async () => {
          const client = new Client({ connectionString: db.appUrl });
          await client.connect();
          return client;
        }),
      );
      try {
        const outcomes = await Promise.all(
          made.map((row, index) => claim(player, row.id, clients[index])),
        );
        expect(outcomes.map((row) => row?.outcome).toSorted()).toEqual([
          "already_operator",
          "claimed",
        ]);
      } finally {
        await Promise.all(clients.map((client) => client.end()));
      }
      const open = await owner(
        "SELECT 1 FROM operator_invite WHERE event_id = $1 AND claimed_at IS NULL",
        [event],
      );
      expect(open).toHaveLength(1);
    });

    it("answers not_found for revoked or unknown invites and expired for an ended event", async () => {
      const event = await newEvent();
      const [made] = await invite(event);
      const [revoked] = await as<{ outcome: string }>(
        seatA(),
        "SELECT revoke_operator_invite($1, $2, $3) AS outcome",
        [event, made?.id, randomUUID()],
      );
      expect(revoked?.outcome).toBe("revoked");
      const player = await newPlayer();
      expect(await claim(player, made?.id ?? "")).toMatchObject({ outcome: "not_found" });
      expect(await claim(player, randomUUID())).toMatchObject({ outcome: "not_found" });
      const [again] = await as<{ outcome: string }>(
        seatA(),
        "SELECT revoke_operator_invite($1, $2, $3) AS outcome",
        [event, made?.id, randomUUID()],
      );
      expect(again?.outcome).toBe("not_open");

      const [open] = await invite(event);
      const [byEditor] = await as<{ outcome: string }>(
        editorSeat(),
        "SELECT revoke_operator_invite($1, $2, $3) AS outcome",
        [event, open?.id, randomUUID()],
      );
      expect(byEditor?.outcome).toBe("not_owner");
      await owner(
        "UPDATE event SET status = 'ended', ends_at = now() - interval '1 minute' WHERE id = $1",
        [event],
      );
      expect(await claim(player, open?.id ?? "")).toMatchObject({ outcome: "expired" });
    });

    it("binds an email invite to that address and clears the email once claimed", async () => {
      const event = await newEvent();
      const [made] = await invite(event, { kind: "email", email: "lead@najd.sa" });
      const stranger = await newPlayer();
      expect(await claim(stranger, made?.id ?? "")).toEqual({
        outcome: "email_mismatch",
        event_id: event,
      });
      const lead = await newPlayer("lead@najd.sa");
      expect(await claim(lead, made?.id ?? "")).toMatchObject({ outcome: "claimed" });
      const [row] = await owner<{ email: string | null }>(
        "SELECT email FROM operator_invite WHERE id = $1",
        [made?.id],
      );
      expect(row?.email).toBeNull();
    });

    it("leaves the invite open when the claimer already staffs the event", async () => {
      const event = await newEvent();
      const { player } = await newOperator(event);
      const [second] = await invite(event);
      expect(await claim(player, second?.id ?? "")).toEqual({
        outcome: "already_operator",
        event_id: event,
      });
      const [row] = await owner<{ claimed_at: Date | null }>(
        "SELECT claimed_at FROM operator_invite WHERE id = $1",
        [second?.id],
      );
      expect(row?.claimed_at).toBeNull();
    });

    it("sweeps the email off expired invites", async () => {
      const event = await newEvent();
      const [made] = await invite(event, { kind: "email", email: "late@najd.sa" });
      await owner(
        "UPDATE operator_invite SET expires_at = now() - interval '1 second' WHERE id = $1",
        [made?.id],
      );
      await as({}, "SELECT sweep_operator_invites()");
      const [row] = await owner<{ email: string | null }>(
        "SELECT email FROM operator_invite WHERE id = $1",
        [made?.id],
      );
      expect(row?.email).toBeNull();
    });
  });

  describe("the station scan", () => {
    it("pays the scanned player, records the operator and no device", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player: operator } = await newOperator(event);
      const player = await newPlayer();
      const enrollment = await enroll(event, player);
      const [done] = await scan(operator, quest, player);
      expect(done).toMatchObject({ points: "10", occurrence: 1, replayed: false });
      const [entry] = await owner<{ actor: string; operator_id: string; score: string }>(
        `SELECT l.actor, l.operator_id, e.score FROM ledger_entry l JOIN enrollment e ON e.id = l.enrollment_id
         WHERE l.enrollment_id = $1`,
        [enrollment],
      );
      expect(entry).toEqual({ actor: "operator", operator_id: operator, score: "10" });
      const [completion] = await owner<{ method: string; device_id: string | null }>(
        "SELECT method, device_id FROM quest_completion WHERE enrollment_id = $1",
        [enrollment],
      );
      expect(completion).toEqual({ method: "my_qr", device_id: null });
    });

    it("refuses a removed operator at once, an ability turned off, a quest outside the limit and their own code", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const other = await newQuest(event);
      const { player: operator, assignment } = await newOperator(event);
      const player = await newPlayer();
      await enroll(event, player);

      expect(await setOperator(event, assignment, { abilities: ["award"] })).toBe("changed");
      expect(await failure(scan(operator, quest, player))).toMatchObject({ code: "OA403" });
      expect(
        await setOperator(event, assignment, { abilities: ["scan_quests"], quests: [other] }),
      ).toBe("changed");
      expect(await failure(scan(operator, quest, player))).toMatchObject({ code: "OS403" });
      expect(await scan(operator, other, player)).toHaveLength(1);
      expect(await failure(scan(operator, other, operator))).toMatchObject({ code: "OY409" });

      const [removed] = await as<{ outcome: string }>(
        seatA(),
        "SELECT remove_operator($1, $2, $3) AS outcome",
        [event, assignment, randomUUID()],
      );
      expect(removed?.outcome).toBe("removed");
      expect(await failure(scan(operator, quest, player))).toMatchObject({ code: "OP403" });
      const stranger = await newPlayer();
      expect(await failure(scan(stranger, quest, player))).toMatchObject({ code: "OP403" });
    });

    it.each(["quest", "stage"])(
      "keeps an operator to the limit when its %s is deleted, until the owner chooses another",
      async (gone) => {
        const event = await newEvent();
        const other = await newQuest(event);
        const [stage] = await owner<{ id: string }>(
          "INSERT INTO category (event_id, name_en, position) VALUES ($1, 'Its own', 1) RETURNING id",
          [event],
        );
        const own = await newQuest(event);
        await owner("UPDATE quest SET category_id = $2 WHERE id = $1", [own, stage?.id]);
        const { player: operator, assignment } = await newOperator(event);
        const abilities = ["award", "scan_quests"];
        expect(await setOperator(event, assignment, { abilities, quests: [own] })).toBe("changed");
        const player = await newPlayer();
        const enrollment = await enroll(event, player);

        // As the builder deletes them: the quests of a stage first, then the stage.
        await as(seatA(), "DELETE FROM quest WHERE category_id = $1", [stage?.id]);
        if (gone === "stage") {
          await as(seatA(), "DELETE FROM category WHERE id = $1", [stage?.id]);
        }

        const limitOf = async () =>
          (
            await as<{ id: string; quest_ids: string[] }>(
              seatA(),
              "SELECT id, quest_ids FROM event_operators($1)",
              [event],
            )
          ).find((row) => row.id === assignment)?.quest_ids;
        const award = () =>
          as(
            { playerId: operator },
            "SELECT * FROM operator_award($1, $2, $3, NULL, 'Helped', $4)",
            [event, enrollment, other, randomUUID()],
          );
        // The team still reads the limit, and it holds: at the scan, at the points by hand and in the operator's lists.
        const holds = async () => {
          expect(await limitOf()).toEqual([own]);
          expect(await failure(scan(operator, other, player))).toMatchObject({ code: "OS403" });
          expect(await failure(award())).toMatchObject({ code: "OS403" });
          for (const list of ["operator_stations", "operator_award_quests"]) {
            expect(await as({ playerId: operator }, `SELECT * FROM ${list}($1)`, [event])).toEqual(
              [],
            );
          }
        };
        await holds();
        // Another right is saved together with the limit as the page holds it.
        const saved = { abilities, canPlay: true, quests: [own] };
        expect(await setOperator(event, assignment, saved)).toBe("changed");
        await holds();
        expect(await setOperator(event, assignment, saved)).toBe("unchanged");

        expect(await setOperator(event, assignment, { ...saved, quests: [own, other] })).toBe(
          "changed",
        );
        expect(await limitOf()).toEqual([own, other].toSorted());
        expect(await scan(operator, other, player)).toHaveLength(1);
        expect(await setOperator(event, assignment, { ...saved, quests: [] })).toBe("changed");
        expect(await limitOf()).toEqual([]);
      },
    );

    it("takes into a limit only the event's own quests and what stands in it already", async () => {
      const event = await newEvent();
      const own = await newQuest(event);
      const foreign = await newQuest(await newEvent());
      const { assignment } = await newOperator(event);
      const { assignment: colleague } = await newOperator(event);
      expect(await setOperator(event, assignment, { quests: [own] })).toBe("changed");
      await as(seatA(), "DELETE FROM quest WHERE id = $1", [own]);
      expect(await setOperator(event, colleague, { quests: [own] })).toBe("bad_quest");
      for (const wrong of [randomUUID(), foreign]) {
        expect(await setOperator(event, assignment, { quests: [own, wrong] })).toBe("bad_quest");
      }
      // Once it has left the limit it does not come back.
      const next = await newQuest(event);
      expect(await setOperator(event, assignment, { quests: [next] })).toBe("changed");
      expect(await setOperator(event, assignment, { quests: [own, next] })).toBe("bad_quest");
    });

    it("lets a limit go with its operator and with its event, also when its quest went before", async () => {
      const limits = async (event: string) =>
        (await owner("SELECT 1 FROM staff_assignment_quest WHERE event_id = $1", [event])).length;
      const limited = async (status: string) => {
        const event = await newEvent({ status });
        const own = await newQuest(event);
        const [assignment] = await owner<{ id: string }>(
          "INSERT INTO staff_assignment (organizer_id, event_id, player_id) VALUES ($1, $2, $3) RETURNING id",
          [ids.orgA, event, await newPlayer()],
        );
        await setOperator(event, assignment?.id ?? "", { quests: [own] });
        await owner("DELETE FROM quest WHERE id = $1", [own]);
        expect(await limits(event)).toBe(1);
        return { event, assignment: assignment?.id };
      };
      const running = await limited("live");
      await as(seatA(), "SELECT remove_operator($1, $2, $3)", [
        running.event,
        running.assignment,
        randomUUID(),
      ]);
      expect(await limits(running.event)).toBe(0);
      const { event } = await limited("draft");
      await owner("DELETE FROM event WHERE id = $1", [event]);
      expect(await limits(event)).toBe(0);
    });

    it("refuses an earlier My QR version, a player not in the event and a quest without My QR", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const printedOnly = await newQuest(event, { verification: ["quest_qr"] });
      const { player: operator } = await newOperator(event);
      const player = await newPlayer();
      await enroll(event, player);
      expect(await as({ playerId: player }, "SELECT reset_my_qr($1) AS v", [randomUUID()])).toEqual(
        [{ v: 2 }],
      );
      expect(await failure(scan(operator, quest, player, { version: 1 }))).toMatchObject({
        code: "OM422",
      });
      expect(await scan(operator, quest, player, { version: 2 })).toHaveLength(1);
      expect(await failure(scan(operator, printedOnly, player, { version: 2 }))).toMatchObject({
        code: "QV422",
        detail: "wrong_method",
      });
      const outsider = await newPlayer();
      expect(await failure(scan(operator, quest, outsider))).toMatchObject({ code: "QC404" });
      expect(await failure(scan(operator, quest, randomUUID()))).toMatchObject({ code: "QC404" });
    });

    it("pays once for a code held up twice within seconds, even on a repeatable quest", async () => {
      const event = await newEvent();
      const quest = await newQuest(event, { repeatCap: 3 });
      const { player: operator } = await newOperator(event);
      const player = await newPlayer();
      await enroll(event, player);
      expect(await scan(operator, quest, player)).toHaveLength(1);
      expect(await failure(scan(operator, quest, player))).toMatchObject({
        code: "QD409",
        detail: "3",
      });
      await owner("ALTER TABLE ledger_entry DISABLE TRIGGER ledger_no_update_or_delete");
      try {
        await owner(
          "UPDATE ledger_entry SET created_at = created_at - interval '11 seconds' WHERE operator_id = $1",
          [operator],
        );
      } finally {
        await owner("ALTER TABLE ledger_entry ENABLE ALWAYS TRIGGER ledger_no_update_or_delete");
      }
      expect(await scan(operator, quest, player)).toMatchObject([{ occurrence: 2 }]);
    });

    it("replays the same key for the same operator and refuses it for another", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player: first } = await newOperator(event);
      const { player: second } = await newOperator(event);
      const player = await newPlayer();
      await enroll(event, player);
      const key = randomUUID();
      const [done] = await scan(first, quest, player, { key });
      expect(await scan(first, quest, player, { key })).toMatchObject([
        { completion_id: done?.completion_id, replayed: true },
      ]);
      expect(await failure(scan(second, quest, player, { key }))).toMatchObject({ code: "QK422" });
    });

    it("keeps the player's own scan on its methods: never My QR, never a quest without its printed code", async () => {
      const event = await newEvent();
      const staffOnly = await newQuest(event, { verification: ["my_qr"] });
      const player = await newPlayer();
      await enroll(event, player);
      const self = (method: string) =>
        as({ playerId: player }, "SELECT * FROM complete_quest($1, $2, 1, NULL, $3, NULL)", [
          staffOnly,
          method,
          randomUUID(),
        ]);
      expect(await failure(self("qr"))).toMatchObject({ code: "QV422", detail: "wrong_method" });
      expect(await failure(self("my_qr"))).toMatchObject({ code: "QV422", detail: "wrong_method" });
    });

    it("counts the station's completions today and in all, for the operator's stations only", async () => {
      const event = await newEvent();
      const station = await newQuest(event);
      await newQuest(event, { verification: ["quest_qr"] });
      const limited = await newQuest(event);
      const { player: operator, assignment } = await newOperator(event);
      await setOperator(event, assignment, { quests: [station] });
      const player = await newPlayer();
      await enroll(event, player);
      await scan(operator, station, player);
      const stations = await as<{ quest_id: string; done_today: string; done_total: string }>(
        { playerId: operator },
        "SELECT quest_id, done_today, done_total FROM operator_stations($1)",
        [event],
      );
      expect(stations).toEqual([{ quest_id: station, done_today: "1", done_total: "1" }]);
      expect(stations.map((row) => row.quest_id)).not.toContain(limited);
      expect(
        await failure(as({ playerId: player }, "SELECT * FROM operator_stations($1)", [event])),
      ).toMatchObject({ code: "OP403" });
    });

    it("leaves out a quest its organizer deleted, played or not, and keeps a hidden one", async () => {
      const event = await newEvent();
      const [kept, played, fresh, hidden] = [
        await newQuest(event),
        await newQuest(event),
        await newQuest(event),
        await newQuest(event),
      ];
      const { player: operator } = await newOperator(event);
      const player = await newPlayer();
      await enroll(event, player);
      await scan(operator, played, player);
      await owner("UPDATE quest SET visible = false WHERE id = $1", [hidden]);
      const stations = async () =>
        (
          await as<{ quest_id: string }>(
            { playerId: operator },
            "SELECT quest_id FROM operator_stations($1)",
            [event],
          )
        ).map((row) => row.quest_id);
      expect((await stations()).toSorted()).toEqual([kept, played, fresh, hidden].toSorted());
      for (const quest of [played, fresh]) {
        await as(seatA(), "SELECT * FROM delete_played_quest($1, $2, false, NULL, $3)", [
          event,
          quest,
          randomUUID(),
        ]);
      }
      expect((await stations()).toSorted()).toEqual([kept, hidden].toSorted());
    });

    it("says when a station opens and closes, and a scan judges by the same times", async () => {
      const event = await newEvent();
      const { player: operator } = await newOperator(event);
      const player = await newPlayer();
      await enroll(event, player);
      const now = Date.now();
      const at = (minutes: number | null) =>
        minutes === null ? null : new Date(now + minutes * 60_000);
      // The quest's opening, its category's and the quest's closing, in minutes from now; when the station opens, and
      // what a scan says now.
      const cases = [
        { quest: null, category: null, closes: null, opens: null, said: undefined },
        { quest: 10, category: null, closes: null, opens: 10, said: "not_started" },
        { quest: null, category: 10, closes: null, opens: 10, said: "category_not_started" },
        { quest: -10, category: 10, closes: null, opens: 10, said: "category_not_started" },
        { quest: 10, category: -10, closes: 20, opens: 10, said: "not_started" },
        { quest: -20, category: -10, closes: 10, opens: -10, said: undefined },
        { quest: -20, category: null, closes: -10, opens: -20, said: "ended" },
      ];
      const quests: string[] = [];
      for (const [place, one] of cases.entries()) {
        const [category] = await owner<{ id: string }>(
          "INSERT INTO category (event_id, name_en, position, opens_at) VALUES ($1, 'Later', $2, $3) RETURNING id",
          [event, place + 1, at(one.category)],
        );
        const [quest] = await owner<{ id: string }>(
          `INSERT INTO quest (event_id, category_id, type, title_en, points, opens_at, closes_at, verification)
           VALUES ($1, $2, 'scan_qr', 'Station', 10, $3, $4, '{my_qr}') RETURNING id`,
          [event, category?.id, at(one.quest), at(one.closes)],
        );
        quests.push(quest?.id ?? "");
      }
      expect(
        await as(
          { playerId: operator },
          "SELECT quest_id, opens_at, closes_at FROM operator_stations($1)",
          [event],
        ),
      ).toEqual(
        cases.map((one, place) => ({
          quest_id: quests[place],
          opens_at: at(one.opens),
          closes_at: at(one.closes),
        })),
      );
      for (const [place, one] of cases.entries()) {
        const refused = await failure(scan(operator, quests[place] ?? "", player));
        expect(refused?.detail, JSON.stringify(one)).toBe(one.said);
      }
    });
  });

  describe("operators and playing", () => {
    it("lets an operator play only when the owner allows it, whoever scans", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player: colleague } = await newOperator(event);
      const { player: operator, assignment } = await newOperator(event);
      await enroll(event, operator);
      const ownScan = () =>
        as({ playerId: operator }, "SELECT * FROM complete_quest($1, 'qr', 1, NULL, $2, NULL)", [
          quest,
          randomUUID(),
        ]);
      expect(await failure(ownScan())).toMatchObject({ code: "QP403" });
      expect(await failure(scan(colleague, quest, operator))).toMatchObject({ code: "QP403" });
      expect(await setOperator(event, assignment, { canPlay: true })).toBe("changed");
      expect(await ownScan()).toHaveLength(1);
    });

    it("enrolls an allowed operator whatever the access type, and nobody else", async () => {
      const event = await newEvent();
      await owner("UPDATE event SET access = 'private' WHERE id = $1", [event]);
      const { player: operator, assignment } = await newOperator(event);
      const join = (who: string) =>
        as<{ outcome: string }>({ playerId: who }, "SELECT * FROM enroll_operator($1, '1')", [
          event,
        ]).then((rows) => rows[0]?.outcome);
      expect(await join(operator)).toBe("not_allowed");
      await setOperator(event, assignment, { canPlay: true });
      expect(await join(operator)).toBe("joined");
      expect(await join(operator)).toBe("already");
      const [row] = await owner<{ status: string; joined_via: string }>(
        "SELECT status, joined_via FROM enrollment WHERE event_id = $1 AND player_id = $2",
        [event, operator],
      );
      expect(row).toEqual({ status: "active", joined_via: "operator" });
      expect(await join(await newPlayer())).toBe("not_allowed");
    });

    it("waits for a change of the event before enrolling an operator (one welcome amount)", async () => {
      const event = await newEvent();
      const { player: operator, assignment } = await newOperator(event);
      await setOperator(event, assignment, { canPlay: true });
      await db.owner.query("BEGIN");
      try {
        await db.owner.query("UPDATE event SET welcome_points = 10 WHERE id = $1", [event]);
        const enrolling = withRequestContext(db.app, { playerId: operator }, async () => {
          await db.app.query("SET LOCAL lock_timeout = '300ms'");
          return db.app.query("SELECT * FROM enroll_operator($1, '1')", [event]);
        });
        expect(await failure(enrolling)).toMatchObject({ code: "55P03" });
      } finally {
        await db.owner.query("ROLLBACK");
      }
    });

    it("keeps operators off both forms of the ranking and marks the event when the team changes", async () => {
      const event = await newEvent();
      const quest = await newQuest(event);
      const { player: operator, assignment } = await newOperator(event);
      await setOperator(event, assignment, { canPlay: true });
      const enrollment = await enroll(event, operator);
      await as(
        { playerId: operator },
        "SELECT * FROM complete_quest($1, 'qr', 1, NULL, $2, NULL)",
        [quest, randomUUID()],
      );
      const [ranked] = await owner<{ ranked: boolean }>(
        "SELECT ranked FROM ranked_enrollments($1) WHERE id = $2",
        [event, enrollment],
      );
      expect(ranked?.ranked).toBe(false);
      const [eligible] = await owner<{ ok: boolean }>(
        "SELECT ranking_eligible(e) AS ok FROM enrollment e WHERE e.id = $1",
        [enrollment],
      );
      expect(eligible?.ok).toBe(false);

      await owner("DELETE FROM ranking_repair WHERE event_id = $1", [event]);
      await as(seatA(), "SELECT remove_operator($1, $2, $3)", [event, assignment, randomUUID()]);
      expect(await owner("SELECT 1 FROM ranking_repair WHERE event_id = $1", [event])).toHaveLength(
        1,
      );
      const [after] = await owner<{ ranked: boolean }>(
        "SELECT ranked FROM ranked_enrollments($1) WHERE id = $2",
        [event, enrollment],
      );
      expect(after?.ranked).toBe(true);
    });
  });

  describe("quest verification and My QR", () => {
    it("defaults by type and refuses an empty scan quest or a code quest with methods", async () => {
      const event = await newEvent();
      const [category] = await owner<{ id: string }>(
        "SELECT id FROM category WHERE event_id = $1",
        [event],
      );
      const made = await as<{ verification: string[] }>(
        seatA(),
        `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config)
         VALUES ($1, $2, 'scan_qr', 'Default', 5, '{}') RETURNING verification`,
        [event, category?.id],
      );
      expect(made[0]?.verification).toEqual(["quest_qr"]);
      expect(await failure(newQuest(event, { verification: [] }))).toMatchObject({ code: "23514" });
      expect(
        await failure(newQuest(event, { type: "enter_code", verification: ["my_qr"] })),
      ).toMatchObject({ code: "23514" });
      expect(await newQuest(event, { type: "enter_code", verification: [] })).toMatch(/-/);
    });

    it("limits resets to 5 a day and reads only the caller's version", async () => {
      const player = await newPlayer();
      for (let round = 2; round <= 6; round += 1) {
        expect(
          await as({ playerId: player }, "SELECT reset_my_qr($1) AS v", [randomUUID()]),
        ).toEqual([{ v: round }]);
      }
      expect(await as({ playerId: player }, "SELECT reset_my_qr($1) AS v", [randomUUID()])).toEqual(
        [{ v: null }],
      );
      expect(await as({ playerId: player }, "SELECT my_qr_version() AS v")).toEqual([{ v: 6 }]);
      expect(await as({}, "SELECT my_qr_version() AS v")).toEqual([{ v: null }]);
    });
  });

  describe("who sees what", () => {
    it("shows the team its operators and invites, an operator their own row, and nobody else anything", async () => {
      const event = await newEvent();
      const { player: operator } = await newOperator(event);
      await invite(event);
      expect(await as(editorSeat(), "SELECT * FROM event_operators($1)", [event])).toHaveLength(1);
      expect(
        await as(editorSeat(), "SELECT * FROM event_operator_invites($1)", [event]),
      ).toHaveLength(2);
      expect(await as(seatB(), "SELECT * FROM event_operators($1)", [event])).toHaveLength(0);
      expect(
        await as(seatB(), "SELECT * FROM operator_invite WHERE event_id = $1", [event]),
      ).toHaveLength(0);
      expect(
        await as({ playerId: operator }, "SELECT * FROM staff_assignment WHERE event_id = $1", [
          event,
        ]),
      ).toHaveLength(1);
      expect(
        await as({ playerId: ids.playerA }, "SELECT * FROM staff_assignment WHERE event_id = $1", [
          event,
        ]),
      ).toHaveLength(0);
      expect(await as({ playerId: operator }, "SELECT * FROM operator_invite")).toHaveLength(0);
      expect(await as({ playerId: operator }, "SELECT * FROM operator_events()")).toHaveLength(1);
    });

    it("gives the API role no writes and the outsider nothing", async () => {
      const event = await newEvent();
      expect(
        await failure(
          as(
            seatA(),
            "INSERT INTO staff_assignment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
            [ids.orgA, event, ids.playerA],
          ),
        ),
      ).toMatchObject({ code: "42501" });
      expect(
        await failure(as(seatA(), "UPDATE operator_invite SET claimed_at = now()")),
      ).toMatchObject({ code: "42501" });
      expect(
        await failure(
          as(
            seatA(),
            "SELECT * FROM record_completion(NULL, NULL, 'qr', 1, NULL, 'k', NULL, NULL, NULL, NULL, NULL)",
          ),
        ),
      ).toMatchObject({ code: "42501" });
      for (const sql of [
        "SELECT * FROM public.staff_assignment",
        "SELECT * FROM public.operator_invite",
        "SELECT * FROM public.staff_assignment_quest",
        "SELECT * FROM public.operator_events()",
        "SELECT public.my_qr_version()",
        `SELECT * FROM public.claim_operator_invite('${randomUUID()}', '${randomUUID()}')`,
        `SELECT * FROM public.operator_complete_quest('${randomUUID()}', '${randomUUID()}', 1, 'k')`,
      ]) {
        expect(await failure(db.outsider.query(sql))).toMatchObject({ code: "42501" });
      }
    });
  });

  const actors = async (event: string) =>
    (
      await owner<{ action: string; actor_type: string }>(
        "SELECT action, actor_type FROM audit_log WHERE event_id = $1 AND action <> 'operator.claim' ORDER BY id",
        [event],
      )
    ).map((row) => `${row.action}:${row.actor_type}`);
  const newAdmin = async () => {
    counter += 1;
    const [made] = await owner<{ id: string }>(
      `INSERT INTO staff_user (email, password_hash, platform_role) VALUES ($1, 'unused', 'admin') RETURNING id`,
      [`admin${counter}@ops.test`],
    );
    return made?.id ?? "";
  };
  const digitalReward = async (event: string) =>
    (
      await owner<{ id: string }>(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total) VALUES ($1, 'digital', 'Code', 5, 0)
         RETURNING id`,
        [event],
      )
    )[0]?.id ?? "";
  const addCodes = (seat: RequestContext, reward: string) =>
    as(seat, "SELECT * FROM add_reward_codes($1, $2, $3)", [
      reward,
      [randomBytes(40)],
      [randomBytes(32)],
    ]);
  const endEarly = (seat: RequestContext, event: string) =>
    as(seat, "SELECT end_event_early($1, NULL)", [event]);
  const outcome = (seat: RequestContext, sql: string, values: unknown[]) =>
    as<{ outcome: string }>(seat, sql, values).then((rows) => rows[0]?.outcome);
  const revoke = "SELECT revoke_operator_invite($1, $2, $3) AS outcome";
  const remove = "SELECT remove_operator($1, $2, $3) AS outcome";

  describe("the admin flag alone (0189)", () => {
    it("opens none of the definers to the flag without an active admin account behind it", async () => {
      const event = await newEvent();
      const reward = await digitalReward(event);
      const { assignment } = await newOperator(event);
      const [open] = await invite(event);
      for (const forged of [{ isAdmin: true, staffUserId: ownerB }, { isAdmin: true }]) {
        const label = JSON.stringify(forged);
        expect(await failure(endEarly(forged, event)), label).toMatchObject({ code: "QE403" });
        expect(await failure(addCodes(forged, reward)), label).toMatchObject({ code: "RN404" });
        expect(await failure(invite(event, {}, forged)), label).toMatchObject({ code: "ON404" });
        expect(await outcome(forged, revoke, [event, open?.id, randomUUID()]), label).toBe(
          "not_found",
        );
        expect(await setOperator(event, assignment, { canPlay: true }, forged), label).toBe(
          "not_found",
        );
        expect(await outcome(forged, remove, [event, assignment, randomUUID()]), label).toBe(
          "not_found",
        );
        expect(await as(forged, "SELECT * FROM event_operators($1)", [event]), label).toEqual([]);
      }
      // A staff id with no organizer and no flag: the gate's NULL is a refusal too (guards the coalesce mutant).
      expect(await failure(addCodes({ staffUserId: ownerB }, reward))).toMatchObject({
        code: "RN404",
      });
      // An owner by membership with no organizer in the context: end_event_early's gate is NULL, a refusal too.
      expect(await failure(endEarly({ staffUserId: ownerA }, event))).toMatchObject({
        code: "QE403",
      });
      expect(await owner("SELECT stock_total FROM reward WHERE id = $1", [reward])).toEqual([
        { stock_total: 0 },
      ]);
      expect(await owner("SELECT status FROM event WHERE id = $1", [event])).toEqual([
        { status: "live" },
      ]);
    });

    it("keeps an editor carrying the flag out of the owner's operator powers", async () => {
      const event = await newEvent();
      const { assignment } = await newOperator(event);
      const [open] = await invite(event);
      const flagged = { ...editorSeat(), isAdmin: true };
      expect(await failure(invite(event, {}, flagged))).toMatchObject({ code: "OO403" });
      expect(await outcome(flagged, revoke, [event, open?.id, randomUUID()])).toBe("not_owner");
      expect(await setOperator(event, assignment, { canPlay: true }, flagged)).toBe("not_owner");
      expect(await outcome(flagged, remove, [event, assignment, randomUUID()])).toBe("not_owner");
    });

    it("still lets a real admin through, audited as an admin, and audits an owner carrying the flag as staff", async () => {
      const adminSeat = { isAdmin: true, staffUserId: await newAdmin() };
      const ownerFlagged = { ...seatA(), isAdmin: true };
      const byAdmin = await newEvent();
      await addCodes(adminSeat, await digitalReward(byAdmin));
      expect(await invite(byAdmin, {}, adminSeat)).toHaveLength(1);
      await endEarly(adminSeat, byAdmin);
      expect(await actors(byAdmin)).toEqual(["operator.invite:admin", "event.end:admin"]);

      const byOwner = await newEvent();
      const { assignment } = await newOperator(byOwner);
      const [open] = await invite(byOwner, {}, ownerFlagged);
      expect(await outcome(ownerFlagged, revoke, [byOwner, open?.id, randomUUID()])).toBe(
        "revoked",
      );
      expect(await setOperator(byOwner, assignment, { canPlay: true }, ownerFlagged)).toBe(
        "changed",
      );
      expect(await outcome(ownerFlagged, remove, [byOwner, assignment, randomUUID()])).toBe(
        "removed",
      );
      await endEarly(ownerFlagged, byOwner);
      expect(await actors(byOwner)).toEqual([
        "operator.invite:staff",
        "operator.invite:staff",
        "operator.invite_revoke:staff",
        "operator.update:staff",
        "operator.remove:staff",
        "event.end:staff",
      ]);
    });
  });
});
