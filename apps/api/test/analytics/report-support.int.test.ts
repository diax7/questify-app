import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createStaff,
  signInFully,
  startApp,
  withSession,
  type TestApp,
} from "#test/support/auth-app";
import {
  TEST_DATABASE_URL,
  createTestDatabase,
  seedTwoTenants,
  type TestDatabase,
} from "#test/support/test-db";

/** What the page of the report reads, taken from its own file: a new read is covered without editing this one. */
const PAGE = readFileSync(
  join(import.meta.dirname, "../../../web/src/components/report/use-paper.ts"),
  "utf8",
);
/** The one list support does not see (migration 0064); the page takes its "not found" for none. */
const SOUVENIRS = "/souvenirs";
const READS = [...PAGE.matchAll(/`\$\{api\}(\/[a-z/-]+|\$\{SOUVENIRS\})`/g)].map(([, path = ""]) =>
  path === "${SOUVENIRS}" ? SOUVENIRS : path,
);

/**
 * The report is there as a whole or not at all (ADR-887 (5)), so one read that Questify's support may not make would
 * close it for them: on a visit, to look or to help, every other one has to answer.
 */
describe.skipIf(TEST_DATABASE_URL === undefined)("the report during a support visit", () => {
  let db: TestDatabase;
  let test: TestApp;
  let ids: Awaited<ReturnType<typeof seedTwoTenants>>;
  let ownerCookie: string;
  let adminCookie: string;

  beforeAll(async () => {
    db = await createTestDatabase();
    test = await startApp(db);
    ids = await seedTwoTenants(db.owner);
    const owner = await createStaff(db.owner, { email: "owner@report.test" });
    await db.owner.query(
      "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'owner')",
      [ids.orgA, owner],
    );
    await createStaff(db.owner, { email: "support@report.test", admin: true });
    ownerCookie = await signInFully(test, "owner@report.test");
    adminCookie = await signInFully(test, "support@report.test");
  });
  afterAll(async () => {
    await test.close();
    await db.close();
  });

  /** What each read of the page answers to somebody. */
  const answers = async (cookie: string) => {
    const all: [string, number][] = [];
    for (const path of READS) {
      const { statusCode } = await test.app.inject({
        method: "GET",
        url: `/v1/organizers/${ids.orgA}/events/${ids.eventA}${path}`,
        headers: withSession(cookie),
      });
      all.push([path, statusCode]);
    }
    return all;
  };

  it("finds the reads of the page", () => {
    expect(READS).toEqual(expect.arrayContaining(["/report", "/analytics/economy", SOUVENIRS]));
    expect(READS).toHaveLength(PAGE.match(/useConsoleRead\(/g)?.length ?? 0);
  });

  it("answers the event's own team everything", async () => {
    expect(await answers(ownerCookie)).toEqual(READS.map((path) => [path, 200]));
  });

  it.each(["view", "edit"])("answers a visit to %s everything but the souvenirs", async (kind) => {
    const opened = await test.app.inject({
      method: "POST",
      url: `/v1/admin/events/${ids.eventA}/support`,
      headers: withSession(adminCookie, { "idempotency-key": randomUUID() }),
      payload: { kind, reason: "Organizer asked for help with the report" },
    });
    expect(opened.statusCode, opened.body).toBe(201);
    expect(await answers(adminCookie)).toEqual(
      READS.map((path) => [path, path === SOUVENIRS ? 404 : 200]),
    );
  });
});
