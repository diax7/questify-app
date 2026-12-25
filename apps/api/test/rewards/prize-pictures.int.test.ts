import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withRequestContext, type RequestContext } from "#src/db/context";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  addMember,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

type Reward = { id: string; price: number; image: string | null };
type Shop = {
  rewards: { id: string; image: string | null }[];
  redemptions: { rewardId: string | null; image: string | null }[];
};
type Item = { id: string; state: string; diff: unknown; problem: { code: string } | null };

const refusal = (work: Promise<unknown>) =>
  work.then(
    () => "none",
    (error: { code?: string }) => `${error.code}`,
  );

/**
 * A prize's picture (migration 0210, coverage C-03): the save names a stored `picture` of its own event or nothing is
 * saved, the shop, the goal and the pickup pass show it, and the daily clean-up keeps it while a prize names it.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("prize pictures (0210)", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let cookie = "";
  let staff = "";
  let staffB = "";
  let base = "";
  let otherEvent = "";

  const owner = async <T extends Record<string, unknown>>(sql: string, values: unknown[] = []) =>
    (await db.owner.query<T>(sql, values)).rows;
  const seat = async <T extends Record<string, unknown>>(
    context: RequestContext,
    sql: string,
    values: unknown[] = [],
  ) => (await withRequestContext(db.app, context, () => db.app.query<T>(sql, values))).rows;
  const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: object) =>
    test.app.inject({
      method,
      url: `${base}${url}`,
      headers: withSession(cookie, method === "POST" ? { "idempotency-key": randomUUID() } : {}),
      ...(payload === undefined ? {} : { payload }),
    });

  /** An image row of an event, as an upload leaves it: stored, or still only reserved. */
  const image = async (event: string, purpose = "picture", state = "stored") => {
    const id = randomUUID();
    const [row] = await owner<{ org: string }>(
      "SELECT organizer_id AS org FROM event WHERE id = $1",
      [event],
    );
    const png = purpose === "logo";
    const stored = state === "stored";
    await owner(
      `INSERT INTO media_object (id, organizer_id, event_id, purpose, format, key, state, bytes, width, height,
                                 stored_at, uploaded_by_staff, uploaded_by_player, request_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $8, CASE WHEN $7 = 'stored' THEN now() END, $9, $10, $11)`,
      [
        id,
        row?.org,
        event,
        purpose,
        png ? "png" : "jpeg",
        `o/${row?.org}/e/${event}/${purpose}/${id}.${png ? "png" : "jpg"}`,
        state,
        stored ? 100 : null,
        purpose === "submission" ? null : staff,
        purpose === "submission" ? ids.playerA : null,
        id,
      ],
    );
    return id;
  };
  const add = (fields: object = {}) =>
    call("POST", "/rewards", {
      kind: "experience",
      name: { ar: "جولة", en: "Tour" },
      price: 20,
      stock: 5,
      ...fields,
    });
  const newReward = async (fields: object = {}): Promise<Reward> => {
    const made = await add(fields);
    expect(made.statusCode, made.body).toBe(201);
    return made.json<{ reward: Reward }>().reward;
  };
  const patch = (id: string, fields: object) => call("PATCH", `/rewards/${id}`, fields);
  const named = async (id: string) =>
    (await owner<{ image: string | null }>("SELECT image FROM reward WHERE id = $1", [id]))[0]
      ?.image;
  const count = async () =>
    (
      await owner<{ n: number }>("SELECT count(*)::int AS n FROM reward WHERE event_id = $1", [
        ids.eventA,
      ])
    )[0]?.n;

  /** A member with a session and `points` in the event. */
  const newMember = async (points: number) => {
    const token = randomBytes(32).toString("base64url");
    const [player] = await owner<{ id: string }>(
      "INSERT INTO player (username) VALUES ($1) RETURNING id",
      [`picture_${token.slice(0, 8).toLowerCase().replaceAll("-", "_")}`],
    );
    await owner(
      "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
      [player?.id, createHash("sha256").update(token).digest()],
    );
    await owner(
      "INSERT INTO enrollment (organizer_id, event_id, player_id, score, balance) VALUES ($1, $2, $3, $4, $4)",
      [ids.orgA, ids.eventA, player?.id, points],
    );
    const ask = async <T>(method: "GET" | "POST", url: string) => {
      const response = await test.app.inject({
        method,
        url,
        headers: {
          authorization: `Bearer ${token}`,
          ...(method === "POST" ? { "idempotency-key": randomUUID() } : {}),
        },
      });
      expect(response.statusCode, response.body).toBeLessThan(300);
      return response.json<T>();
    };
    return {
      id: player?.id ?? "",
      ask,
      shop: () => ask<Shop>("GET", `/v1/events/${ids.eventA}/shop`),
    };
  };

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = await seedTwoTenants(db.owner);
    test = await startApp(db);
    staff = await createStaff(db.owner, { email: "owner@pictures.test" });
    await owner(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [ids.orgA, staff],
    );
    staffB = await addMember(db.owner, ids.orgB, "owner");
    cookie = await signInFully(test, "owner@pictures.test");
    base = `/v1/organizers/${ids.orgA}/events/${ids.eventA}`;
    const [made] = await owner<{ id: string }>(
      `INSERT INTO event (organizer_id, join_code, name_en, status, starts_at, ends_at)
       VALUES ($1, 'PRIZE2', 'Other', 'live', now() - interval '1 hour', now() + interval '1 day') RETURNING id`,
      [ids.orgA],
    );
    otherEvent = made?.id ?? "";
  });
  afterAll(async () => {
    await test?.close();
    await db?.close();
  });

  describe("the dashboard", () => {
    it("takes a picture with a new prize, keeps it when left out, changes it and clears it, all audited", async () => {
      const [first, second] = [await image(ids.eventA), await image(ids.eventA)];
      const made = await newReward({ image: first });
      expect(made.image).toBe(first);
      const listed = (await call("GET", "/rewards")).json<{ rewards: Reward[] }>().rewards;
      expect(listed.find((row) => row.id === made.id)?.image).toBe(first);
      const kept = await patch(made.id, { price: 30 });
      expect(kept.json()).toMatchObject({ reward: { price: 30, image: first } });
      const changed = await patch(made.id, { image: second.toUpperCase() });
      expect(changed.json()).toMatchObject({ reward: { image: second } });
      expect((await patch(made.id, { image: null })).json()).toMatchObject({
        reward: { image: null },
      });
      expect(
        await owner(
          `SELECT action, before ->> 'image' AS before, after ->> 'image' AS after FROM audit_log
           WHERE target_id = $1 ORDER BY id`,
          [made.id],
        ),
      ).toEqual([
        { action: "reward.create", before: null, after: first },
        { action: "reward.update", before: null, after: null },
        { action: "reward.update", before: first, after: second },
        { action: "reward.update", before: second, after: null },
      ]);
      const [used] = await owner<{ used: boolean }>(
        "SELECT used_at IS NOT NULL AS used FROM media_object WHERE id = $1",
        [second],
      );
      expect(used?.used).toBe(true);
    });

    it.each<[string, () => Promise<string>]>([
      ["another event's picture", () => image(otherEvent)],
      ["another organizer's picture", () => image(ids.eventB)],
      ["the event's logo", () => image(ids.eventA, "logo")],
      ["a picture that never arrived", () => image(ids.eventA, "picture", "reserved")],
      ["a player's photo", () => image(ids.eventA, "submission")],
      ["no image at all", () => Promise.resolve(randomUUID())],
    ])("refuses %s and saves nothing", async (_name, make) => {
      const wrong = await make();
      const reward = await newReward();
      const before = await count();
      const problem = { code: "image_unknown", details: { field: "image" } };
      const added = await add({ image: wrong });
      expect(added.statusCode).toBe(422);
      expect(added.json()).toMatchObject(problem);
      const edited = await patch(reward.id, { price: 99, image: wrong });
      expect(edited.statusCode).toBe(422);
      expect(edited.json()).toMatchObject(problem);
      expect(await count()).toBe(before);
      expect(await owner("SELECT price, image FROM reward WHERE id = $1", [reward.id])).toEqual([
        { price: 20, image: null },
      ]);
    });

    it("answers 400 for a text that is no image id", async () => {
      expect((await add({ image: "https://elsewhere.test/a.png" })).statusCode).toBe(400);
    });

    it("shows a change set's picture in its difference, and its problem on the item alone", async () => {
      const reward = await newReward();
      const [good, foreign] = [await image(ids.eventA), await image(ids.eventB)];
      const made = await call("POST", "/change-sets", {
        items: [
          { op: "edit", target: "reward", targetId: reward.id, body: { image: foreign } },
          { op: "edit", target: "reward", targetId: reward.id, body: { image: good } },
        ],
      });
      expect(made.statusCode, made.body).toBe(201);
      const set = made.json<{ changeSet: { id: string } }>().changeSet.id;
      const open = async () =>
        (await call("GET", `/change-sets/${set}`)).json<{ changeSet: { items: Item[] } }>()
          .changeSet.items;
      const [bad, fine] = await open();
      expect(fine?.diff).toEqual({ before: { image: null }, after: { image: good } });
      const applied = await call("POST", `/change-sets/${set}/apply`, {
        itemIds: [bad?.id, fine?.id],
      });
      expect(applied.statusCode, applied.body).toBe(200);
      const [failed, done] = await open();
      expect(failed).toMatchObject({ state: "failed", problem: { code: "image_unknown" } });
      expect(done?.state).toBe("applied");
      expect(await named(reward.id)).toBe(good);
    });
  });

  describe("what a player sees", () => {
    it("shows the picture in the shop, on Home's goal and on the pickup pass, also after the prize left the shop", async () => {
      const picture = await image(ids.eventA);
      const plain = await newReward({ price: 10 });
      const prize = await newReward({ price: 60, image: picture });
      const dear = await newReward({ price: 1000, image: picture });
      const member = await newMember(100);
      const before = await member.shop();
      expect(before.rewards.find((row) => row.id === prize.id)?.image).toBe(picture);
      expect(before.rewards.find((row) => row.id === plain.id)?.image).toBeNull();
      await member.ask("POST", `/v1/rewards/${prize.id}/reserve`);
      await member.ask("POST", `/v1/rewards/${plain.id}/reserve`);
      expect((await call("DELETE", `/rewards/${prize.id}`)).statusCode).toBe(204);
      const after = await member.shop();
      expect(after.rewards.some((row) => row.id === prize.id)).toBe(false);
      expect(after.redemptions.find((row) => row.rewardId === prize.id)?.image).toBe(picture);
      expect(after.redemptions.find((row) => row.rewardId === plain.id)?.image).toBeNull();
      await owner("UPDATE enrollment SET goal_reward_id = $2 WHERE player_id = $1", [
        member.id,
        dear.id,
      ]);
      const home = await member.ask<{ goal: unknown }>("GET", `/v1/events/${ids.eventA}/home`);
      expect(home.goal).toMatchObject({ rewardId: dear.id, image: picture });
    });

    it("shows no picture of a prize held for review, not on the pass either", async () => {
      const prize = await newReward({ image: await image(ids.eventA) });
      const member = await newMember(100);
      await member.ask("POST", `/v1/rewards/${prize.id}/reserve`);
      await owner("UPDATE reward SET held_at = now() WHERE id = $1", [prize.id]);
      const shop = await member.shop();
      expect(shop.rewards.some((row) => row.id === prize.id)).toBe(false);
      expect(shop.redemptions).toMatchObject([{ rewardId: prize.id, image: null }]);
    });

    it("shows nothing for a row that names a player's photo or a picture that never arrived", async () => {
      const member = await newMember(0);
      for (const wrong of [
        await image(ids.eventA, "submission"),
        await image(ids.eventA, "picture", "reserved"),
      ]) {
        const prize = await newReward();
        await owner("UPDATE reward SET image = $2 WHERE id = $1", [prize.id, wrong]);
        const shop = await member.shop();
        expect(shop.rewards.find((row) => row.id === prize.id)?.image).toBeNull();
      }
    });
  });

  describe("the database's own walls", () => {
    it("lets nobody name another event's picture, not even with a direct write", async () => {
      const reward = await newReward();
      const team: RequestContext = { organizerId: ids.orgA, staffUserId: staff };
      const write = "UPDATE reward SET image = $2 WHERE id = $1 RETURNING id";
      expect(await refusal(seat(team, write, [reward.id, await image(otherEvent)]))).toBe("23503");
      expect(await refusal(seat(team, write, [reward.id, await image(ids.eventB)]))).toBe("23503");
    });

    it("gives another organizer's team and a player no way to write a prize's picture", async () => {
      const reward = await newReward();
      const picture = await image(ids.eventA);
      const write = "UPDATE reward SET image = $2 WHERE id = $1 RETURNING id";
      const teamB: RequestContext = { organizerId: ids.orgB, staffUserId: staffB };
      expect(await seat(teamB, write, [reward.id, picture])).toEqual([]);
      expect(await seat({ playerId: ids.playerA }, write, [reward.id, picture])).toEqual([]);
      expect(await named(reward.id)).toBeNull();
    });

    it("keeps a named picture through the daily clean-up, also of a removed prize, and deletes one no longer named", async () => {
      const [kept, removed, cleared] = [
        await image(ids.eventA),
        await image(ids.eventA),
        await image(ids.eventA),
      ];
      await newReward({ image: kept });
      const gone = await newReward({ image: removed });
      await call("DELETE", `/rewards/${gone.id}`);
      const bare = await newReward({ image: cleared });
      await patch(bare.id, { image: null });
      await owner(
        "UPDATE media_object SET used_at = now() - interval '25 hours', stored_at = now() - interval '26 hours' WHERE id = ANY ($1)",
        [[kept, removed, cleared]],
      );
      await seat({}, "SELECT media_sweep_images(500)");
      const left = await owner<{ id: string }>("SELECT id FROM media_object WHERE id = ANY ($1)", [
        [kept, removed, cleared],
      ]);
      expect(left.map((row) => row.id).toSorted()).toEqual([kept, removed].toSorted());
    });

    it("clears the name when the image row goes", async () => {
      const picture = await image(ids.eventA);
      const reward = await newReward({ image: picture });
      await owner("DELETE FROM media_object WHERE id = $1", [picture]);
      expect(await named(reward.id)).toBeNull();
    });
  });
});
