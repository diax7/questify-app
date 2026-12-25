import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { Pool } from "pg";
import { buildApp } from "#src/app";
import { createAuthKeys } from "#src/auth/keys";
import type { EmailMessage, EmailSender } from "#src/auth/email/sender";
import { MemoryIdempotencyStore } from "#src/idempotency-store";
import { createFakeProvider } from "#src/push/fake";
import { PUSH_TARGETS } from "#src/push/provider";
import { createStaff, testConfig } from "#test/support/auth-app";
import { seedAnalytics } from "#test/support/analytics-seed";
import { seedBigScreen } from "#test/support/big-screen";
import { seedOperators, type SeededOperator } from "#test/support/operator-seed";
import { seedPlayedQuest } from "#test/support/played-seed";
import { createTestDatabase, seedTwoTenants } from "#test/support/test-db";

/**
 * The real API for the web app's browser tests (apps/web/e2e), on a throw-away database. Test code only: it is
 * bundled and started by Playwright, never part of the product. Sign-in codes are written to a file the tests read,
 * so the product needs no test endpoint.
 *
 * Settings: TEST_DATABASE_URL, E2E_API_PORT, E2E_WEB_ORIGIN (the browser's origin), E2E_CODES_FILE, E2E_CONTROL_PORT,
 * and E2E_CONSOLE_ORIGIN (optional, T-810d): the console's own host, for the second server pair that runs
 * `console-host.spec.ts`; it also seeds one platform admin per browser size (`console.<size>@questify.test`).
 */
const required = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === "") {
    throw new Error(`${name} must be set for the e2e API server.`);
  }
  return value;
};

/** The password the e2e breach list knows (e2e/paths.ts has the same text). */
const E2E_BREACHED_PASSWORD = "this one was in a breach 2019";

/** Keeps the last sign-in code and the last private link sent to each address in a JSON file. */
class FileEmailSender implements EmailSender {
  readonly name = "e2e-file";
  private readonly mail: { codes: Record<string, string>; links: Record<string, string> } = {
    codes: {},
    links: {},
  };

  constructor(private readonly file: string) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(this.mail));
  }

  send(message: EmailMessage): Promise<void> {
    const link =
      /https?:\/\/\S+\/(?:reset-password|invite|email-change(?:\/stop)?|account-back)#token=[A-Za-z0-9_-]+/.exec(
        message.text,
      )?.[0];
    // The owner email change's code email carries both its link and its code (T-701b).
    const code =
      /Confirmation code: ([0-9]{6})/.exec(message.text)?.[1] ??
      (link === undefined ? /(?<![0-9])[0-9]{6}(?![0-9])/.exec(message.text)?.[0] : undefined);
    if (link !== undefined) {
      this.mail.links[message.to] = link;
    }
    if (code !== undefined) {
      this.mail.codes[message.to] = code;
    }
    writeFileSync(this.file, JSON.stringify(this.mail));
    return Promise.resolve();
  }
}

/** The account of this username had the first email, and a confirmed change put the second in its place yesterday. */
async function seedChangedEmail(
  owner: Awaited<ReturnType<typeof createTestDatabase>>["owner"],
  username: string,
  emails: readonly string[],
): Promise<void> {
  const keys = createAuthKeys(testConfig().auth.secret);
  const { rowCount } = await owner.query(
    `WITH who AS (SELECT id FROM player WHERE username = $1),
          held AS (INSERT INTO player_contact (player_id, email) SELECT id, $2 FROM who),
          marks AS (INSERT INTO player_fingerprint (player_id, fingerprint)
                    SELECT who.id, mark FROM who, unnest($3::bytea[]) AS mark)
     INSERT INTO audit_log (at, actor_type, action, target_type, target_id, after)
     SELECT now() - interval '1 day', 'system', 'player.contact_change', 'player', id::text,
            '{"channel": "email", "kind": "replaced"}' FROM who`,
    [username, emails[1], emails.map((email) => keys.deletionFingerprint(email))],
  );
  if (rowCount !== 1) {
    throw new Error("no such player");
  }
}

async function main(): Promise<void> {
  const port = Number(required("E2E_API_PORT"));
  const db = await createTestDatabase();
  const ids = await seedTwoTenants(db.owner);
  // One editor account per test and browser size (an organizer has one owner), so the per-account limits (5 codes an hour) never cross tests.
  for (const size of ["desktop", "phone"]) {
    for (const name of ["ar", "en", "keys", "resend", "reset", "change", "creator", "invite"]) {
      const id = await createStaff(db.owner, { email: `${name}.${size}@najd.test` });
      await db.owner.query(
        "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
        [ids.orgA, id],
      );
    }
    await createStaff(db.owner, { email: `new.${size}@najd.test` });
  }
  // What every running Questify has: a way to reach support and a common question. Without them the contact page and the
  // help page say that they are empty, and which file of tests ran first would decide what the public pages show.
  await db.owner.query("UPDATE support_contact SET whatsapp = '+966500000001'");
  await db.owner.query(
    `INSERT INTO help_article (id, position, question_ar, question_en, answer_ar, answer_en, published)
     VALUES ('join', 1, 'كيف أنضم إلى فعالية؟', 'How do I join an event?', 'اكتب رمز الفعالية.', 'Type the event code.', true)`,
  );
  const consoleSetting = process.env["E2E_CONSOLE_ORIGIN"];
  const consoleOrigin = consoleSetting === "" ? undefined : consoleSetting;
  if (consoleOrigin !== undefined) {
    for (const size of ["desktop", "phone"]) {
      await createStaff(db.owner, { email: `console.${size}@questify.test`, admin: true });
    }
  }
  const pool = new Pool({ connectionString: db.appUrl, max: 8 });
  const config = {
    ...testConfig(db.appUrl, { dashboardOrigin: required("E2E_WEB_ORIGIN"), consoleOrigin }),
    port,
  };
  const pushPool = new Pool({ connectionString: db.appUrl, max: 3 });
  const app = buildApp({
    config,
    idempotencyStore: new MemoryIdempotencyStore(),
    pool,
    emailSender: new FileEmailSender(required("E2E_CODES_FILE")),
    breachCheck: (password) => Promise.resolve(password === E2E_BREACHED_PASSWORD),
    // The promotional sender exists (so the console can approve SMS) but nothing sends: the invitation tick is off here.
    promoSmsSender: { name: "e2e-promo", send: () => Promise.resolve({ kind: "sent" }) },
    // The push worker on the fake provider (ADR-344): the center fills as in production and nothing leaves the machine.
    push: { pool: pushPool, providers: PUSH_TARGETS.map((target) => createFakeProvider(target)) },
    logger: process.env["E2E_API_LOG"] === "1" ? { level: "error" } : false,
  });
  const stop = async (): Promise<void> => {
    await app.close();
    await pool.end();
    await pushPool.end();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  await app.listen({ host: "127.0.0.1", port });
  startControl(Number(required("E2E_CONTROL_PORT")), db);
}

/** The event and quests the player web build's browser test plays (T-803 P3); `key` is its join code and name. */
async function seedPlayWebEvent(
  owner: Awaited<ReturnType<typeof createTestDatabase>>["owner"],
  key: string,
): Promise<void> {
  const event = await owner.query<{ id: string }>(
    `INSERT INTO event (organizer_id, join_code, name_en, name_ar, status, starts_at, ends_at)
     SELECT id, $1, $2, $3, 'live', now() - interval '1 hour', now() + interval '30 days'
     FROM organizer WHERE slug = 'najd' RETURNING id`,
    [key, `Web Fest ${key}`, `مهرجان الويب ${key}`],
  );
  const eventId = event.rows[0]?.id;
  if (eventId === undefined) {
    throw new Error("no organizer to seed the play-web event");
  }
  await owner.query(
    `INSERT INTO quest (event_id, category_id, type, title_en, title_ar, points, repeat_cap, visible, type_config, verification)
     SELECT $1, c.id, q.type, q.title_en, q.title_ar, q.points, 1, true, q.config::jsonb, q.verification
     FROM (SELECT id FROM category WHERE event_id = $1 LIMIT 1) c,
          (VALUES ('enter_code', 'Secret word', 'الكلمة السرية', 25, '{"code":"PLAY42"}', ARRAY[]::text[]),
                  ('scan_qr', 'Tap the tag', 'المس العلامة', 10, '{}', ARRAY['quest_qr', 'nfc']::text[]),
                  ('game', 'Match the cards', 'طابق البطاقات', 35, '{"game":"memory_match","level":"easy","attempts":null,"cooldownMinutes":1}', ARRAY[]::text[]))
          AS q (type, title_en, title_ar, points, config, verification)`,
    [eventId],
  );
}

/**
 * Two players with an open location case each (T-303b): `usernames[0]` scanned once 2.4 km from the venue with a fake
 * location reported (far from the venue); `usernames[1]` scanned two placed quests 910 m apart, edge to edge, 40
 * seconds apart (impossible speed). The cases are written directly, as the completion trigger would.
 */
async function seedLocationFlags(
  db: Awaited<ReturnType<typeof createTestDatabase>>,
  eventId: string,
  usernames: readonly string[],
): Promise<void> {
  const [far, fast] = usernames;
  if (far === undefined || fast === undefined) {
    throw new Error("usernames must hold two names");
  }
  const run = async (sql: string, values: unknown[]) => (await db.owner.query(sql, values)).rows;
  const enroll = async (username: string) => {
    const [row] = await run(
      `WITH made AS (INSERT INTO player (username) VALUES ($2) RETURNING id)
       INSERT INTO enrollment (organizer_id, event_id, player_id)
       SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1
       RETURNING id, organizer_id`,
      [eventId, username],
    );
    return row as { id: string; organizer_id: string };
  };
  const spot = async (en: string, ar: string, lat: number) => {
    const [row] = await run(
      `INSERT INTO quest (event_id, category_id, type, title_en, title_ar, points, place_lat, place_lng, place_radius_m)
       SELECT $1, c.id, 'scan_qr', $2, $3, 10, $4, 46.6753, 100
       FROM (SELECT id FROM category WHERE event_id = $1 LIMIT 1) c
       RETURNING id`,
      [eventId, en, ar, lat],
    );
    return (row as { id: string }).id;
  };
  const complete = async (
    who: { id: string; organizer_id: string },
    quest: string,
    ago: number,
  ) => {
    const [row] = await run(
      `INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method,
                                     idempotency_key, created_at)
       VALUES ($1, $2, $3, $4, 1, 'qr', gen_random_uuid()::text, now() - make_interval(secs => $5))
       RETURNING id`,
      [who.organizer_id, eventId, who.id, quest, ago],
    );
    return (row as { id: string }).id;
  };
  const raise = (who: { id: string; organizer_id: string }, kind: string, completions: string[]) =>
    run(
      `INSERT INTO flag (organizer_id, event_id, enrollment_id, kind, evidence)
       VALUES ($1, $2, $3, $4, jsonb_build_object('completions', $5::jsonb)) ON CONFLICT DO NOTHING`,
      [who.organizer_id, eventId, who.id, kind, JSON.stringify(completions.map(Number))],
    );
  const gateA = await spot("Gate A", "البوابة أ", 24.7136);
  const hallC = await spot("Hall C", "القاعة ج", 24.7236);
  const farPlayer = await enroll(far);
  const farScan = await complete(farPlayer, gateA, 0);
  await run(
    `INSERT INTO completion_position (completion_id, organizer_id, event_id, enrollment_id, accuracy_m, mocked,
                                      venue_distance_m)
     VALUES ($1, $2, $3, $4, 30, true, 2400)`,
    [farScan, farPlayer.organizer_id, eventId, farPlayer.id],
  );
  await raise(farPlayer, "far_from_venue", [farScan]);
  const fastPlayer = await enroll(fast);
  const first = await complete(fastPlayer, gateA, 40);
  const second = await complete(fastPlayer, hallC, 0);
  await raise(fastPlayer, "impossible_speed", [first, second]);
}

type InvitationControlBody = {
  eventId?: string;
  campaignId?: string;
  sent?: number;
  opened?: number;
  joined?: number;
  nameAr?: string;
  nameEn?: string;
  days?: number;
};

/**
 * Test-only writes for the invitation pages (T-409b): the switch, a campaign that has started (with the published
 * counts the daily settle would copy), a recipient whose link the landing page can open, and an event that is
 * renamed or scheduled for longer.
 */
async function invitationControl(
  db: Awaited<ReturnType<typeof createTestDatabase>>,
  url: string,
  body: InvitationControlBody,
): Promise<object | undefined> {
  if (url === "/invitations-switch") {
    await db.owner.query(
      `INSERT INTO platform_setting (key, value)
       VALUES ('features', jsonb_build_object('invitationCampaigns', jsonb_build_object('enabled', true)))
       ON CONFLICT (key) DO UPDATE SET value = platform_setting.value || excluded.value`,
    );
    return undefined;
  }
  if (url === "/invitation-started") {
    const update = await db.owner.query(
      `UPDATE invitation_campaign
       SET state = 'sending', started_at = now(), planned = coalesce($2::int, 0), sent = coalesce($2::int, 0),
           published_sent = $2::int, published_opened = $3::int, published_joined = $4::int,
           published_at = CASE WHEN $2::int IS NULL THEN NULL ELSE now() END
       WHERE id = $1 AND state = 'approved'`,
      [body.campaignId, body.sent ?? null, body.opened ?? null, body.joined ?? null],
    );
    if (update.rowCount !== 1) throw new Error("no approved campaign to start");
    return undefined;
  }
  if (url === "/invitation-link") {
    const made = await db.owner.query<{ token: string }>(
      `WITH who AS (INSERT INTO player (username) VALUES ('inv_' || substr(md5(random()::text), 1, 12)) RETURNING id),
            made AS (INSERT INTO invitation_recipient (campaign_id, player_id, channel, state, sent_at)
                     SELECT $1, who.id, 'sms', 'sent', now() FROM who RETURNING link)
       SELECT translate(encode(decode(replace(link::text, '-', ''), 'hex'), 'base64'), '+/=', '-_') AS token
       FROM made`,
      [body.campaignId],
    );
    return { token: made.rows[0]?.token };
  }
  const changed = await db.owner.query(
    `UPDATE event SET name_ar = coalesce($2, name_ar), name_en = coalesce($3, name_en),
       status = CASE WHEN $4::int IS NULL THEN status ELSE 'scheduled' END,
       starts_at = CASE WHEN $4::int IS NULL THEN starts_at ELSE now() + interval '1 day' END,
       ends_at = CASE WHEN $4::int IS NULL THEN ends_at ELSE now() + make_interval(days => $4::int) END
     WHERE id = $1`,
    [body.eventId, body.nameAr ?? null, body.nameEn ?? null, body.days ?? null],
  );
  if (changed.rowCount !== 1) throw new Error("no such event");
  return undefined;
}

/** Adds an editor account for each email to the organizer that owns the event. */
async function addEditors(
  db: Awaited<ReturnType<typeof createTestDatabase>>,
  eventId: string,
  emails: readonly string[],
): Promise<void> {
  const found = await db.owner.query<{ organizer_id: string }>(
    "SELECT organizer_id FROM event WHERE id = $1",
    [eventId],
  );
  const organizerId = found.rows[0]?.organizer_id;
  if (organizerId === undefined) {
    throw new Error("no such event");
  }
  for (const email of emails) {
    const id = await createStaff(db.owner, { email });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
      [organizerId, id],
    );
  }
}

/**
 * Test-only control on its own local port: `POST /event-status {eventId, status, endedDaysAgo?}` moves an event the way
 * Questify's activation will (T-210), so a browser test can work on a live event. Never part of the API.
 */
function startControl(port: number, db: Awaited<ReturnType<typeof createTestDatabase>>): void {
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk: Buffer) => {
      raw += chunk.toString();
    });
    request.on("end", () => {
      let body: {
        eventId?: string;
        status?: string;
        usernames?: string[];
        username?: string;
        achievementId?: string;
        tier?: string;
        points?: number[];
        flagged?: string[];
        email?: string;
        emails?: string[];
        texts?: string[];
        monthsAgo?: number;
        campaignId?: string;
        sent?: number;
        opened?: number;
        joined?: number;
        nameAr?: string;
        nameEn?: string;
        days?: number;
        endedDaysAgo?: number;
        step?: string;
        reactions?: string[];
        feature?: string;
        key?: string;
        ar?: string;
        en?: string;
        operators?: SeededOperator[];
      };
      try {
        body = JSON.parse(raw || "{}") as typeof body;
      } catch (error) {
        response.writeHead(400).end(String(error));
        return;
      }
      // /flagged: enrolls new players and gives each ten scans of new quests at once, which opens a burst case (T-209).
      if (request.url === "/flagged") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username) SELECT unnest($2::text[]) RETURNING id),
                  joined AS (INSERT INTO enrollment (organizer_id, event_id, player_id)
                             SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1
                             RETURNING id, organizer_id, event_id),
                  quests AS (INSERT INTO quest (event_id, category_id, type, title_en, title_ar, points)
                             SELECT $1, c.id, 'scan_qr', 'Lion ' || n, 'الأسد ' || n, 10
                             FROM (SELECT id FROM category WHERE event_id = $1 LIMIT 1) c, generate_series(1, 10) n
                             RETURNING id)
             INSERT INTO quest_completion (organizer_id, event_id, enrollment_id, quest_id, occurrence, method,
                                           idempotency_key)
             SELECT j.organizer_id, j.event_id, j.id, q.id, 1, 'qr', gen_random_uuid()::text FROM joined j, quests q`,
            [body.eventId, body.usernames ?? []],
          )
          .then((result) => {
            response
              .writeHead(result.rowCount === (body.usernames ?? []).length * 10 ? 204 : 404)
              .end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /reported: a new visible quest titled `nameEn` in the event, reported by a new member (T-705b): the console's
      // queue then lists it.
      if (request.url === "/reported") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username) VALUES ($3) RETURNING id),
                  joined AS (INSERT INTO enrollment (organizer_id, event_id, player_id)
                             SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1),
                  quest AS (INSERT INTO quest (event_id, category_id, type, title_en, title_ar, points, visible)
                            SELECT $1, c.id, 'scan_qr', $2, $2, 10, true
                            FROM (SELECT id FROM category WHERE event_id = $1 LIMIT 1) c RETURNING id)
             INSERT INTO content_report (reporter_id, event_id, target_kind, target_id, snapshot, reason, note)
             SELECT made.id, $1, 'quest', quest.id,
                    jsonb_build_object('title', jsonb_build_object('en', $2, 'ar', $2)), 'offensive', 'Rude words.'
             FROM made, quest`,
            [body.eventId, body.nameEn ?? "Reported quest", body.usernames?.[0] ?? null],
          )
          .then((result) => {
            response.writeHead(result.rowCount === 1 ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /analytics-seed: ten players, two categories of quests with their completions and two rewards with three
      // redemptions, for the analytics page (T-607).
      if (request.url === "/analytics-seed") {
        seedAnalytics(db.owner, body.eventId ?? "")
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /operator-seed: operators of the event, each with station scans at these minutes ago, for the Operators page's
      // activity (T-617).
      if (request.url === "/operator-seed") {
        seedOperators(db, body.eventId ?? "", body.operators ?? [])
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /played: new players, one per username, each having completed the event's quest titled `ar` once and been paid
      // its points, so the builder asks about the real completions when its points change or it is deleted (T-604).
      if (request.url === "/played") {
        seedPlayedQuest(db, body.eventId ?? "", body.ar ?? "", body.usernames ?? [])
          .then((seeded) => {
            response
              .writeHead(seeded === (body.usernames ?? []).length && seeded > 0 ? 204 : 404)
              .end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /location-flagged: two new players, [0] far from the venue (one scan, 2.4 km away, a fake location) and [1]
      // too fast between two placed quests (910 m in 40 s), each with an open case (T-303b).
      if (request.url === "/location-flagged") {
        seedLocationFlags(db, body.eventId ?? "", body.usernames ?? [])
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /scored: enrolls new players with these usernames, each holding its points (in order) as a staff award, and
      // opens a burst case on the `flagged` ones (the results page, T-214).
      if (request.url === "/scored") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username)
                           SELECT unnest($2::text[]) RETURNING id, username),
                  joined AS (INSERT INTO enrollment (organizer_id, event_id, player_id)
                             SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1
                             RETURNING id, organizer_id, event_id, player_id),
                  scored AS (
                    INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta,
                                              balance_delta, actor, staff_user_id)
                    SELECT j.organizer_id, j.event_id, j.id, 'award', p.points, p.points, 'staff',
                           (SELECT m.staff_user_id FROM organizer_member m WHERE m.organizer_id = j.organizer_id LIMIT 1)
                    FROM joined j JOIN made m ON m.id = j.player_id
                    JOIN unnest($2::text[], $3::int[]) AS p(username, points) ON p.username = m.username
                    RETURNING enrollment_id)
             INSERT INTO flag (organizer_id, event_id, enrollment_id, kind)
             SELECT j.organizer_id, j.event_id, j.id, 'burst' FROM joined j JOIN made m ON m.id = j.player_id
             WHERE m.username = ANY ($4::text[]) AND EXISTS (SELECT 1 FROM scored)`,
            [body.eventId, body.usernames ?? [], body.points ?? [], body.flagged ?? []],
          )
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /submitted: a text submission quest worth 150, and one pending submission per username with its text, in order
      // (the dashboard's submissions page, T-301).
      if (request.url === "/submitted") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username)
                           SELECT unnest($2::text[]) RETURNING id, username),
                  joined AS (INSERT INTO enrollment (organizer_id, event_id, player_id)
                             SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1
                             RETURNING id, organizer_id, event_id, player_id),
                  quest AS (INSERT INTO quest (event_id, category_id, type, title_en, title_ar, points, type_config)
                            SELECT $1, c.id, 'submission', 'Tell us', 'أخبرنا', 150,
                                   '{"accepts": ["text"], "autoApprove": false, "resubmit": false}'
                            FROM (SELECT id FROM category WHERE event_id = $1 LIMIT 1) c
                            RETURNING id)
             INSERT INTO submission (organizer_id, event_id, enrollment_id, quest_id, kind, body, points, status,
                                     idempotency_key)
             SELECT j.organizer_id, j.event_id, j.id, q.id, 'text', p.body, 150, 'pending', gen_random_uuid()::text
             FROM joined j JOIN made m ON m.id = j.player_id
             JOIN unnest($2::text[], $3::text[]) AS p(username, body) ON p.username = m.username, quest q`,
            [body.eventId, body.usernames ?? [], body.texts ?? []],
          )
          .then((result) => {
            response.writeHead(result.rowCount === (body.usernames ?? []).length ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /invitations-switch: turns the platform switch for Questify invitations on (T-409b); it stays on for the run.
      // /invitation-started, /invitation-link and /invitation-event: the parts of a campaign's life the sender tick
      // would write (started, a recipient's link, the daily published counts), and an owner's rename or a longer event.
      if (request.url?.startsWith("/invitation") === true) {
        invitationControl(db, request.url, body)
          .then((answer) => {
            response.writeHead(answer === undefined ? 204 : 200, {
              "content-type": "application/json",
            });
            response.end(answer === undefined ? undefined : JSON.stringify(answer));
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /team: adds editors with these emails to the event's organizer, so the dashboard's team page shows a full list
      // (the layout check, T-599b).
      if (request.url === "/team") {
        addEditors(db, body.eventId ?? "", body.emails ?? [])
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /event-soon: moves a draft event's start `days` (default 1) days ahead for one day, so the console's Readiness
      // list (events starting within 14 days, T-618) shows it.
      if (request.url === "/event-soon") {
        db.owner
          .query(
            `UPDATE event SET starts_at = now() + make_interval(days => $2),
                              ends_at = now() + make_interval(days => $2 + 1) WHERE id = $1`,
            [body.eventId, body.days ?? 1],
          )
          .then((result) => {
            response.writeHead(result.rowCount === 1 ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /make-admin: makes the owner of the event's organizer an active platform admin too (the console's Tickets,
      // T-312), so one browser session holds both the dashboard and the console.
      if (request.url === "/make-admin") {
        db.owner
          .query(
            `UPDATE staff_user s SET platform_role = 'admin'
             FROM organizer_member m JOIN event e ON e.organizer_id = m.organizer_id
             WHERE e.id = $1 AND m.role = 'owner' AND s.id = m.staff_user_id`,
            [body.eventId],
          )
          .then((result) => {
            response.writeHead(result.rowCount === 1 ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /season-board: new players with these usernames, each with its points (in order) on the Questify month board
      // `monthsAgo` months back (0: this month), and as lifetime XP with its level; answers that month and the levels
      // in order (the console's Ranking seasons, T-408c).
      if (request.url === "/season-board") {
        db.owner
          .query(
            `WITH month AS (SELECT questify_month(now() - make_interval(months => $3::int)) AS board),
                  made AS (INSERT INTO player (username) SELECT unnest($1::text[]) RETURNING id, username),
                  placed AS (
                    INSERT INTO xp_board (board, player_id, xp, xp_version)
                    SELECT month.board, made.id, p.points, 1
                    FROM made JOIN unnest($1::text[], $2::int[]) AS p(username, points) ON p.username = made.username
                    CROSS JOIN month
                    RETURNING board)
             SELECT DISTINCT board FROM placed`,
            [body.usernames ?? [], body.points ?? [], body.monthsAgo ?? 0],
          )
          .then(async (placed) => {
            const lifetime = await db.owner.query(
              `UPDATE player_xp x SET xp = p.points, level = xp_level_of(p.points)
               FROM player pl
               JOIN unnest($1::text[], $2::int[]) WITH ORDINALITY AS p(username, points, position)
                 ON p.username = pl.username
               WHERE x.player_id = pl.id
               RETURNING p.position, x.level`,
              [body.usernames ?? [], body.points ?? []],
            );
            const levels = (lifetime.rows as { position: string; level: number }[])
              .toSorted((a, b) => Number(a.position) - Number(b.position))
              .map((row) => row.level);
            response.writeHead(200, { "content-type": "application/json" });
            response.end(
              JSON.stringify({ month: (placed.rows[0] as { board: string }).board, levels }),
            );
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /account: makes a player account with this username and email (the deletion page, T-217).
      if (request.url === "/account") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username) VALUES ($1) RETURNING id)
             INSERT INTO player_contact (player_id, email) SELECT id, $2 FROM made`,
            [body.usernames?.[0] ?? null, body.email ?? null],
          )
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /addon: unlocks an add-on for the event the way Questify's admin does at activation (T-605).
      if (request.url === "/addon") {
        db.owner
          .query(
            `INSERT INTO event_entitlement (event_id, organizer_id, feature)
             SELECT id, organizer_id, $2 FROM event WHERE id = $1 ON CONFLICT DO NOTHING`,
            [body.eventId, body.feature],
          )
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /translation: the text a Questify admin saved for a key in the translation store, in either language (T-605);
      // the admin screen for it is the translation matrix (T-702).
      if (request.url === "/translation") {
        db.owner
          .query(
            `INSERT INTO translation (key, ar, en) VALUES ($1, $2, $3)
             ON CONFLICT (key) DO UPDATE SET ar = EXCLUDED.ar, en = EXCLUDED.en`,
            [body.key, body.ar ?? null, body.en ?? null],
          )
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /big-screen-seed: unlocks the big-screen add-on for the event and gives it a running community goal and a live
      // poll with three votes (T-504).
      if (request.url === "/big-screen-seed") {
        seedBigScreen(db.owner, body.eventId ?? "")
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /cheered: a new player enrolled in the event who sent these reactions (in order) in its current cheers moment, for the
      // Cheers scene's browser test (T-509); the real door is tested in test/db/cheers.
      if (request.url === "/cheered") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username) VALUES ($2) RETURNING id),
                  joined AS (INSERT INTO enrollment (organizer_id, event_id, player_id)
                             SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1
                             RETURNING id, organizer_id, event_id)
             INSERT INTO cheer (organizer_id, event_id, enrollment_id, reaction)
             SELECT j.organizer_id, j.event_id, j.id, r.reaction
             FROM joined j, unnest($3::text[]) WITH ORDINALITY AS r(reaction, position) ORDER BY r.position`,
            [body.eventId, `cheerer_${Date.now() % 1e6}`, body.reactions ?? []],
          )
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /finale-step: moves an event's finale along for a browser test (T-307b): `start` makes its time come, `finish-goal`
      // ends the community goal as missed (the results can only be confirmed once every goal is final).
      if (request.url === "/finale-step") {
        db.owner
          .query(
            body.step === "start"
              ? "UPDATE finale SET starts_at = now() - interval '1 minute' WHERE event_id = $1"
              : "UPDATE community_goal SET status = 'missed', final_at = now(), progress_at = now() WHERE event_id = $1",
            [body.eventId],
          )
          .then((result) => {
            response.writeHead(result.rowCount === 1 ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /player-token: enrolls a new player with this username and answers a bearer token of theirs, so a browser test
      // can scan a station's code as that player through the API (T-309).
      if (request.url === "/player-token") {
        const token = randomBytes(32).toString("base64url");
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username) VALUES ($2) RETURNING id),
                  joined AS (INSERT INTO enrollment (organizer_id, event_id, player_id)
                             SELECT e.organizer_id, e.id, made.id FROM event e, made WHERE e.id = $1)
             INSERT INTO player_session (player_id, token_hash, expires_at)
             SELECT id, $3, now() + interval '1 hour' FROM made`,
            [
              body.eventId,
              body.usernames?.[0] ?? null,
              createHash("sha256").update(token).digest(),
            ],
          )
          .then(() => {
            response.writeHead(200, { "content-type": "application/json" });
            response.end(JSON.stringify({ token }));
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /earned-tier: the player with this username has earned this achievement tier (the
      // console's tier revoke, T-709c).
      if (request.url === "/earned-tier") {
        db.owner
          .query(
            `WITH who AS (SELECT id FROM player WHERE username = $1),
             xp AS (INSERT INTO player_xp (player_id) SELECT id FROM who ON CONFLICT DO NOTHING)
             INSERT INTO achievement_earned (player_id, achievement_id, tier) SELECT id, $2, $3 FROM who`,
            [body.username, body.achievementId, body.tier],
          )
          .then((result) => {
            response.writeHead(result.rowCount === 1 ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /changed-email: the player with this username had `emails[0]`, replaced yesterday by `emails[1]` (the way back to
      // an earlier contact, ADR-859).
      if (request.url === "/changed-email") {
        seedChangedEmail(db.owner, body.username ?? "", body.emails ?? [])
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /player-access-expired: every access token of the player with this email ends now, so the next player call is a
      // 401 and the web session must refresh (T-803 P2); answers how many `player.refresh_reuse` audit rows they have.
      // /player-refresh-aged: the player's used refresh tokens were used two minutes ago, past the API's 60-second grace,
      // so presenting one again reads as reuse.
      if (request.url === "/player-refresh-aged") {
        db.owner
          .query(
            `UPDATE player_refresh SET used_at = used_at - interval '2 minutes' WHERE used_at IS NOT NULL
               AND player_id IN (SELECT player_id FROM player_contact WHERE email = $1)`,
            [body.email],
          )
          .then((result) => {
            response.writeHead(result.rowCount === 0 ? 404 : 204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      if (request.url === "/player-access-expired" || request.url === "/player-reuse") {
        const expire = request.url === "/player-access-expired";
        const who = "SELECT player_id FROM player_contact WHERE email = $1";
        db.owner
          .query(
            expire
              ? `UPDATE player_session SET expires_at = now() - interval '1 second' WHERE player_id IN (${who})`
              : `SELECT (SELECT count(*)::int FROM audit_log WHERE action = 'player.refresh_reuse'
                         AND target_id IN (SELECT player_id::text FROM player_contact WHERE email = $1)) AS n,
                        (SELECT count(*)::int FROM player_refresh WHERE player_id IN (${who})) AS issued`,
            [body.email],
          )
          .then((result) => {
            response.writeHead(200, { "content-type": "application/json" });
            response.end(
              JSON.stringify(
                expire
                  ? { expired: result.rowCount }
                  : {
                      reuse: Number(result.rows[0]?.n),
                      refreshTokens: Number(result.rows[0]?.issued),
                    },
              ),
            );
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /play-web-seed: a new live public event of the first organizer with the join code `key`, holding an enter-code
      // quest (code PLAY42, 25 points) and a scan quest that offers an NFC tag with its QR code, for the player web build's browser
      // test (T-803 P3). Its own event, so no other spec's quests change.
      if (request.url === "/play-web-seed") {
        seedPlayWebEvent(db.owner, body.key ?? "")
          .then(() => {
            response.writeHead(204).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // /players: enrolls new players with these usernames in the event (the dashboard's players page, T-208), active
      // unless `status` says otherwise (`pending`: join requests, T-218).
      if (request.url === "/players") {
        db.owner
          .query(
            `WITH made AS (INSERT INTO player (username) SELECT unnest($2::text[]) RETURNING id)
             INSERT INTO enrollment (organizer_id, event_id, player_id, status)
             SELECT e.organizer_id, e.id, made.id, coalesce($3, 'active') FROM event e, made WHERE e.id = $1`,
            [body.eventId, body.usernames ?? [], body.status ?? null],
          )
          .then((result) => {
            response.writeHead(result.rowCount === (body.usernames ?? []).length ? 204 : 404).end();
          })
          .catch((error: unknown) => {
            response.writeHead(400).end(String(error));
          });
        return;
      }
      // `ended` ended a day ago, or `endedDaysAgo` days ago (the shop window's open and closed cases, T-410b).
      const endedAgo = Math.trunc(body.endedDaysAgo ?? 1);
      const times =
        body.status === "live"
          ? ["-1 hour", "1 day"]
          : body.status === "ended"
            ? [`-${endedAgo + 1} days`, `-${endedAgo} days`]
            : ["1 day", "2 days"];
      db.owner
        .query(
          "UPDATE event SET status = $2, starts_at = now() + $3::interval, ends_at = now() + $4::interval WHERE id = $1",
          [body.eventId, body.status, times[0], times[1]],
        )
        .then((result) => {
          response.writeHead(result.rowCount === 1 ? 204 : 404).end();
        })
        .catch((error: unknown) => {
          response.writeHead(400).end(String(error));
        });
    });
  });
  // Node closes an idle connection after 5 seconds; a test that asks again at that very moment got "socket hang up".
  server.keepAliveTimeout = 10 * 60_000;
  server.listen(port, "127.0.0.1");
}

void main().catch((error: unknown) => {
  process.stderr.write(`e2e API server failed: ${String(error)}\n`);
  process.exit(1);
});
