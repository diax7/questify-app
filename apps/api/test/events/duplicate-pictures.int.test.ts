import { createHash, randomBytes, randomUUID } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { withRequestContext } from "#src/db/context";
import { StorageError, type ObjectStore } from "#src/storage/client";
import { startMediaFixture, type MediaFixture } from "#test/storage/media-test-store";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import { TEST_DATABASE_URL, createTestDatabase, type TestDatabase } from "#test/support/test-db";

type Row = Record<string, unknown>;
type Branding = { accent: string; logo?: string; banner?: string };
type MediaRow = { id: string; key: string; state: string; used: boolean; staff: string | null };

const COPY = {
  name: { ar: "نسخة", en: "A copy" },
  startsAt: "2031-11-01T09:00",
  endsAt: "2031-11-01T17:00",
};
const uuid = z.uuid();

const refusal = (call: Promise<unknown>): Promise<string> =>
  call.then(
    () => "allowed",
    (error: { code?: string; detail?: string }) => `${error.code}:${error.detail ?? ""}`,
  );

/**
 * A duplicated event over HTTP on both databases (FR-1016, FR-1208; plan docs/plans/2026-12-24-player-server.md section 8,
 * migration 0215): it keeps its logo, its banner and its prize pictures as its own images, nothing stops the event itself
 * from being made, and every quest and reward in it opens by its id.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)(
  "the pictures and ids of a duplicated event",
  () => {
    let db: TestDatabase;
    let media: MediaFixture;
    let test: TestApp;
    let org = "";
    let staff = "";
    let cookie = "";
    let counter = 0;
    /** What the store does now; each test may break it. */
    let broken: Partial<Pick<ObjectStore, "get" | "put">> = {};
    const picture: Record<"logo" | "banner" | "one" | "two" | "gone", Buffer> = {
      logo: Buffer.alloc(0),
      banner: Buffer.alloc(0),
      one: Buffer.alloc(0),
      two: Buffer.alloc(0),
      gone: Buffer.alloc(0),
    };

    const owner = async <T extends Row>(sql: string, values: unknown[] = []) =>
      (await db.owner.query<T>(sql, values)).rows;
    const one = async (sql: string, values: unknown[] = []) =>
      (await owner<{ id: string }>(sql, values))[0]?.id ?? "";
    const teamOf = (staffUserId = staff, organizerId = org) => ({ organizerId, staffUserId });
    const asTeam = async <T extends Row>(sql: string, values: unknown[], seat = teamOf()) =>
      (await withRequestContext(db.app, seat, async () => db.app.query<T>(sql, values))).rows;

    const newMember = async (
      organizer: string,
      role: "owner" | "editor",
      scope: string[] | null,
    ) => {
      counter += 1;
      const email = `copy${counter}@pictures.test`;
      const id = await createStaff(db.owner, { email });
      await owner(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role, event_scope) VALUES ($1, $2, $3, $4)",
        [organizer, id, role, scope],
      );
      return { id, email };
    };

    beforeAll(async () => {
      db = await createTestDatabase();
      media = await startMediaFixture();
      const storage: ObjectStore = {
        ...media.store,
        get: (key) => (broken.get ?? media.store.get)(key),
        put: (key, body) => (broken.put ?? media.store.put)(key, body),
      };
      test = await startApp(db, false, {}, { storage });
      org = await one(
        "INSERT INTO organizer (name, slug) VALUES ('Copies', 'copies') RETURNING id",
      );
      const member = await newMember(org, "owner", null);
      staff = member.id;
      cookie = await signInFully(test, member.email);
      for (const [index, name] of (Object.keys(picture) as (keyof typeof picture)[]).entries()) {
        const drawn = sharp({
          create: {
            width: 40,
            height: 30,
            channels: 3,
            background: { r: 40 * index, g: 90, b: 9 },
          },
        });
        picture[name] = await (name === "logo" ? drawn.png() : drawn.jpeg()).toBuffer();
      }
    });
    beforeEach(async () => {
      broken = {};
      // Each test starts with its maker's thirty uploads unused.
      await owner("UPDATE media_object SET created_at = created_at - interval '1 hour'");
    });
    afterAll(async () => {
      await test.close();
      await media.close();
      await db.close();
    });

    const call = (method: "GET" | "POST" | "PATCH", path: string, payload?: object) =>
      test.app.inject({
        method,
        url: `/v1/organizers/${org}${path}`,
        headers: withSession(cookie, { "idempotency-key": randomUUID() }),
        ...(payload === undefined ? {} : { payload }),
      });
    const upload = async (event: string, purpose: string, body: Buffer): Promise<string> => {
      const sent = await test.app.inject({
        method: "POST",
        url: `/v1/organizers/${org}/events/${event}/images?purpose=${purpose}`,
        headers: withSession(cookie, {
          "idempotency-key": randomUUID(),
          "content-type": purpose === "logo" ? "image/png" : "image/jpeg",
        }),
        payload: body,
      });
      expect(sent.statusCode).toBe(201);
      return sent.json<{ imageId: string }>().imageId;
    };
    const mediaOf = (event: string) =>
      owner<MediaRow>(
        `SELECT id, key, state, used_at IS NOT NULL AS used, uploaded_by_staff AS staff FROM media_object
       WHERE event_id = $1 ORDER BY key`,
        [event],
      );
    /** What counts against the maker's thirty uploads in ten minutes. */
    const uploads = () =>
      owner("SELECT id FROM media_object WHERE uploaded_by_staff = $1 ORDER BY id", [staff]);
    const newDraft = async (organizer = org): Promise<string> => {
      counter += 1;
      const event = await one(
        `INSERT INTO event (organizer_id, join_code, name_en, starts_at, ends_at, desk_location_en)
       VALUES ($1, $2, 'Source', now() + interval '10 days', now() + interval '11 days', 'Hall B') RETURNING id`,
        [organizer, `CPIC${counter}`],
      );
      return event;
    };
    const brand = (event: string, images: object) =>
      owner(
        "UPDATE event SET config = config || jsonb_build_object('branding', $2::jsonb) WHERE id = $1",
        [event, JSON.stringify(images)],
      );
    const newReward = (event: string, name: string, image: string | null, status = "active") =>
      one(
        `INSERT INTO reward (event_id, kind, name_en, price, stock_total, position, image, status)
       SELECT $1, 'item', $2, 10, 5, count(*), $3, $4 FROM reward WHERE event_id = $1 RETURNING id`,
        [event, name, image, status],
      );

    /** An event with a logo, a banner, three prizes on two pictures, a prize without one and a removed one with its own. */
    const branded = async () => {
      const event = await newDraft();
      const logo = await upload(event, "logo", picture.logo);
      const banner = await upload(event, "banner", picture.banner);
      const first = await upload(event, "picture", picture.one);
      const second = await upload(event, "picture", picture.two);
      const third = await upload(event, "picture", picture.gone);
      await brand(event, { accent: "sky", logo, banner });
      await newReward(event, "Cap", first);
      await newReward(event, "Shirt", second);
      await newReward(event, "Second cap", first);
      await newReward(event, "Sticker", null);
      await newReward(event, "Gone", third, "removed");
      return { event, logo, banner, first, second, third };
    };
    const duplicate = async (event: string) => {
      const response = await call("POST", `/events/${event}/duplicate`, COPY);
      expect(response.statusCode).toBe(201);
      return response.json<{ event: { id: string; status: string; branding: Branding } }>().event;
    };
    const imagesByName = async (event: string) =>
      Object.fromEntries(
        (
          await owner<{ name_en: string; image: string | null }>(
            "SELECT name_en, image FROM reward WHERE event_id = $1 ORDER BY position",
            [event],
          )
        ).map((row) => [row.name_en, row.image]),
      );
    const keyOf = async (image: string | null | undefined) =>
      (await owner<{ key: string }>("SELECT key FROM media_object WHERE id = $1", [image]))[0]
        ?.key ?? "";
    const bytesOf = async (image: string | null | undefined) =>
      (await media.row(await keyOf(image)))?.body;
    /** The stored copies of a banner, the small one and the medium one. */
    const copiesOf = async (image: string | null | undefined) => {
      const key = await keyOf(image);
      const keys = ["bannersmall", "bannermedium"].map((kind) =>
        key.replace("/banner/", `/${kind}/`),
      );
      return Promise.all(keys.map(async (copy) => (await media.row(copy))?.body));
    };

    it("shows the logo, the banner and the prize pictures of the source as images of its own", async () => {
      const source = await branded();
      const before = await mediaOf(source.event);
      const made = await duplicate(source.event);
      expect(made.status).toBe("draft");
      expect(made.branding.accent).toBe("sky");
      const images = await imagesByName(made.id);
      expect(Object.keys(images)).toEqual(["Cap", "Shirt", "Second cap", "Sticker"]);
      expect(images["Sticker"]).toBeNull();
      expect(images["Second cap"]).toBe(images["Cap"]);
      // Every byte is the source's, under the copy's own keys.
      for (const [copied, original] of [
        [made.branding.logo, source.logo],
        [made.branding.banner, source.banner],
        [images["Cap"], source.first],
        [images["Shirt"], source.second],
      ] as const) {
        expect(copied).not.toBe(original);
        expect(uuid.safeParse(copied).success).toBe(true);
        expect(await keyOf(copied)).toMatch(new RegExp(`^o/${org}/e/${made.id}/`));
        expect(await bytesOf(copied)).toEqual(await bytesOf(original));
      }
      // Four rows for five places, nobody's upload, all in use; the source is as it was.
      const rows = await mediaOf(made.id);
      expect(rows).toHaveLength(4);
      expect(rows.every((row) => row.state === "stored" && row.used && row.staff === null)).toBe(
        true,
      );
      expect(await mediaOf(source.event)).toEqual(before);

      // The copy stands alone: it still shows its logo after the source and its images are gone.
      await owner("DELETE FROM event WHERE id = $1", [source.event]);
      const shown = await call("GET", `/events/${made.id}/images/${made.branding.logo}`);
      expect(shown.statusCode).toBe(302);
      // The clean-up a month later finds every row named.
      await owner(
        "UPDATE media_object SET used_at = now() - interval '30 days', stored_at = now() - interval '30 days' WHERE event_id = $1",
        [made.id],
      );
      await withRequestContext(db.app, {}, async () =>
        db.app.query("SELECT media_sweep_images(500)"),
      );
      expect(await mediaOf(made.id)).toHaveLength(4);
    });

    it("takes both copies of a wide banner along", async () => {
      const event = await newDraft();
      const wide = sharp({ create: { width: 1400, height: 300, channels: 3, background: "#2a6" } });
      const banner = await upload(event, "banner", await wide.jpeg().toBuffer());
      await brand(event, { accent: "sky", banner });
      const made = await duplicate(event);
      const copies = await copiesOf(banner);
      expect(copies.map((copy) => copy?.length ?? 0).every((bytes) => bytes > 0)).toBe(true);
      expect(await copiesOf(made.branding.banner)).toEqual(copies);
    });

    it("leaves its maker all thirty uploads", async () => {
      const source = await branded();
      const before = await uploads();
      const made = await duplicate(source.event);
      expect(await mediaOf(made.id)).toHaveLength(4);
      expect(await uploads()).toEqual(before);
    });

    it.each<[string, () => Partial<Pick<ObjectStore, "get" | "put">>]>([
      [
        "cannot be read",
        () => ({ get: () => Promise.reject(new StorageError("get", "unavailable")) }),
      ],
      [
        "cannot be written",
        () => ({ put: () => Promise.reject(new StorageError("put", "timeout")) }),
      ],
    ])("makes the event without pictures while the store %s", async (_why, parts) => {
      const source = await branded();
      broken = parts();
      const made = await duplicate(source.event);
      expect(made.branding).toEqual({ accent: "sky" });
      expect(Object.values(await imagesByName(made.id))).toEqual([null, null, null, null]);
      expect((await mediaOf(made.id)).map((row) => row.state)).toEqual(Array(4).fill("reserved"));
    });

    it("names the pictures that made it when one is missing from the store", async () => {
      const source = await branded();
      const lost = await keyOf(source.first);
      broken = { get: async (key) => (key === lost ? undefined : media.store.get(key)) };
      const made = await duplicate(source.event);
      expect(await bytesOf(made.branding.logo)).toEqual(await bytesOf(source.logo));
      const images = await imagesByName(made.id);
      expect([images["Cap"], images["Second cap"]]).toEqual([null, null]);
      expect(images["Shirt"]).not.toBeNull();
    });

    it("gives every copied row an id the API accepts: its quests and rewards open, and players complete them", async () => {
      const source = await newDraft();
      const general = await one("SELECT id FROM category WHERE event_id = $1", [source]);
      for (let n = 1; n <= 8; n += 1) {
        await owner(
          `INSERT INTO quest (event_id, category_id, type, title_en, points, type_config, position)
         VALUES ($1, $2, 'enter_code', $3, 10, jsonb_build_object('code', $4::text), $5)`,
          [source, general, `Quest ${n}`, `WORD${n}X`, n],
        );
        await newReward(source, `Reward ${n}`, null);
      }
      const made = await duplicate(source);
      const quests = await owner<{ id: string; category_id: string; code: string }>(
        "SELECT id, category_id, type_config ->> 'code' AS code FROM quest WHERE event_id = $1 ORDER BY position",
        [made.id],
      );
      const rewards = await owner<{ id: string }>("SELECT id FROM reward WHERE event_id = $1", [
        made.id,
      ]);
      expect([quests.length, rewards.length]).toEqual([8, 8]);
      const ids = [
        ...quests.flatMap((row) => [row.id, row.category_id]),
        ...rewards.map((r) => r.id),
      ];
      expect(ids.filter((id) => !uuid.safeParse(id).success)).toEqual([]);
      const opened = await Promise.all([
        ...quests.map((row) =>
          call("PATCH", `/events/${made.id}/quests/${row.id}`, { title: { en: "Renamed" } }),
        ),
        ...rewards.map((row) =>
          call("PATCH", `/events/${made.id}/rewards/${row.id}`, { name: { en: "Renamed" } }),
        ),
      ]);
      expect(opened.map((response) => response.statusCode)).toEqual(Array(16).fill(200));

      await owner(
        "UPDATE event SET status = 'live', starts_at = now() - interval '1 hour', ends_at = now() + interval '1 day' WHERE id = $1",
        [made.id],
      );
      const player = await one("INSERT INTO player (username) VALUES ('copy_player') RETURNING id");
      const token = randomBytes(32).toString("base64url");
      await owner(
        "INSERT INTO player_session (player_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 hour')",
        [player, createHash("sha256").update(token).digest()],
      );
      await owner(
        "INSERT INTO enrollment (organizer_id, event_id, player_id) VALUES ($1, $2, $3)",
        [org, made.id, player],
      );
      for (const quest of quests.slice(0, 4)) {
        const done = await test.app.inject({
          method: "POST",
          url: `/v1/quests/${quest.id}/complete`,
          headers: { authorization: `Bearer ${token}`, "idempotency-key": randomUUID() },
          payload: { proof: { type: "code", code: quest.code } },
        });
        expect(done.statusCode, done.body).toBe(200);
      }
    });

    /** Reserves and names in the database alone, as the server does around its bytes. */
    const reserve = (from: string, to: string, seat = teamOf()) =>
      asTeam<{ image: string; source_key: string; target_key: string }>(
        "SELECT * FROM event_copy_pictures($1, $2)",
        [from, to],
        seat,
      );
    const finish = async (from: string, to: string, written: string[], seat = teamOf()) =>
      (
        await asTeam<{ n: number }>(
          "SELECT event_copy_pictures_done($1, $2, $3) AS n",
          [from, to, written],
          seat,
        )
      )[0]?.n;
    /** A copy whose pictures did not come along: the store was down. */
    const bare = async () => {
      const source = await branded();
      broken = { get: async () => undefined };
      const made = await duplicate(source.event);
      broken = {};
      return { source, made: made.id };
    };
    const brandingOf = async (event: string) =>
      (
        await owner<{ branding: Partial<Branding> }>(
          "SELECT config -> 'branding' AS branding FROM event WHERE id = $1",
          [event],
        )
      )[0]?.branding;

    describe("the two doors", () => {
      it("reserves nothing new when asked again, and names only what was written", async () => {
        const { source, made } = await bare();
        const rows = await mediaOf(made);
        const slots = await reserve(source.event, made);
        expect(slots.map((slot) => slot.source_key)).toEqual([
          await keyOf(source.logo),
          await keyOf(source.banner),
          await keyOf(source.first),
          await keyOf(source.second),
        ]);
        expect(await mediaOf(made)).toEqual(rows);
        expect(slots.map((slot) => slot.target_key).toSorted()).toEqual(rows.map((row) => row.key));
        const [logo, , first] = slots.map((slot) => slot.image);
        expect(await finish(source.event, made, [])).toBe(0);
        // the logo, and the one picture two prizes share
        expect(await finish(source.event, made, [logo ?? "", first ?? ""])).toBe(3);
        expect(await brandingOf(made)).toEqual({ accent: "sky", logo });
        expect(await finish(source.event, made, [logo ?? "", first ?? ""])).toBe(0);
      });

      it("lets a picture somebody uploaded meanwhile win", async () => {
        const { source, made } = await bare();
        const slots = await reserve(source.event, made);
        const theirs = await upload(made, "logo", picture.logo);
        const prize = await upload(made, "picture", picture.two);
        await brand(made, { accent: "ember", logo: theirs });
        await owner("UPDATE reward SET image = $2 WHERE event_id = $1 AND name_en = 'Cap'", [
          made,
          prize,
        ]);
        await finish(
          source.event,
          made,
          slots.map((slot) => slot.image),
        );
        expect(await brandingOf(made)).toEqual({
          accent: "ember",
          logo: theirs,
          banner: slots[1]?.image,
        });
        const images = await imagesByName(made);
        expect(images["Cap"]).toBe(prize);
        expect(images["Second cap"]).toBe(slots[2]?.image);
      });

      it("takes nothing from a suspended event, a held prize or an image that is not stored", async () => {
        const { source, made } = await bare();
        await owner(
          "UPDATE media_object SET state = 'reserved', bytes = NULL, width = NULL, height = NULL, stored_at = NULL, used_at = NULL WHERE id = $1",
          [source.banner],
        );
        await owner("DELETE FROM media_object WHERE event_id = $1", [made]);
        const keys = async () => (await reserve(source.event, made)).map((slot) => slot.source_key);
        expect(await keys()).toEqual([
          await keyOf(source.logo),
          await keyOf(source.first),
          await keyOf(source.second),
        ]);
        await owner(
          "UPDATE event SET suspended_at = now(), suspension_reason = 'checking a report' WHERE id = $1",
          [source.event],
        );
        await owner("DELETE FROM media_object WHERE event_id = $1", [made]);
        expect(await keys()).toEqual([]);
        expect(await mediaOf(made)).toEqual([]);
      });

      it("opens only between two events of the caller's own organizer and scope, into a draft", async () => {
        const { source, made } = await bare();
        const other = await one(
          "INSERT INTO organizer (name, slug) VALUES ('Others', $1) RETURNING id",
          [`others-${randomUUID().slice(0, 8)}`],
        );
        const theirs = await newDraft(other);
        const stranger = teamOf((await newMember(other, "owner", null)).id, other);
        const scoped = teamOf((await newMember(org, "editor", [made])).id);
        const slots = await reserve(source.event, made);
        const images = slots.map((slot) => slot.image);
        for (const attempt of [
          () => reserve(source.event, made, stranger),
          () => reserve(source.event, theirs, stranger),
          () => reserve(source.event, theirs),
          () => reserve(source.event, made, scoped),
          () => finish(source.event, made, images, stranger),
          () => finish(source.event, theirs, images),
          () => finish(source.event, made, images, scoped),
        ]) {
          expect(await refusal(attempt())).toBe("AN404:");
        }
        // An event that is no copy of the source gets its branding at most, never a prize picture.
        const plain = await newDraft();
        await newReward(plain, "Cap", null);
        expect(await reserve(source.event, plain)).toHaveLength(2);
        await owner("UPDATE event SET status = 'scheduled' WHERE id = $1", [made]);
        expect(await refusal(reserve(source.event, made))).toBe("ED409:target_not_draft");
        expect(await refusal(finish(source.event, made, images))).toBe("ED409:target_not_draft");
        expect((await brandingOf(made))?.logo).toBeUndefined();
      });
    });
  },
);
