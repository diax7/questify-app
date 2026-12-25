import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { createOverviewReader } from "#src/console/overview";

const TRANSPORTS = {
  sms: true,
  promoSms: true,
  emailBackup: true,
  alertEmail: true,
  pushIos: true,
  pushAndroid: true,
} as const;
const none = { count: 0, oldestAt: null };
const queue = { queued: 0, stuck: 0, failedDay: 0, oldestSeconds: null };
const covered = { warn: false, coveredDays: 7, coveredPeriods: 7 };

/** What the overview's doors answer on a platform where nothing waits. */
const ANSWERS: Readonly<Record<string, unknown>> = {
  console_queues: {
    activation: none,
    features: none,
    invitations: none,
    reports: { ...none, urgent: 0, dueAt: null },
    flags: none,
    tickets: none,
  },
  readiness_soon: { events: [] },
  daily_console: {
    status: {
      challenge: { ...covered, next: null, cadence: "daily" },
      word: { ar: covered, en: covered, next: null, cadence: "daily" },
    },
  },
  console_health: {
    events: { live: 0, scheduled: 0, suspended: 0, overdue: 0, busiest: [] },
    push: queue,
    alerts: queue,
    fanOut: { waiting: 0, failing: 0, oldestSeconds: null },
    souvenirs: { waiting: 0, failing: 0, stuck: 0, held: 0 },
    invitations: { sending: 0, stuck: 0, sentWeek: 0, failedWeek: 0, unknownWeek: 0 },
    holds: [],
  },
};

/** Answers every read at once, but never says who is live. */
const query = (sql: string): Promise<unknown> => {
  if (sql.includes("console_live")) {
    return new Promise(() => undefined);
  }
  const door = Object.keys(ANSWERS).find((name) => sql.includes(name));
  return Promise.resolve({ rows: door === undefined ? [] : [{ r: ANSWERS[door] }] });
};
const POOL = {
  connect: () => Promise.resolve({ query, release: () => undefined }),
} as unknown as Pool;

describe("the console's first page while one part is slow", () => {
  it("goes without the live events only: the other three are as new as the page", async () => {
    const at = Date.parse("2026-12-25T18:00:00.000Z");
    const unread = vi.fn();
    const reader = createOverviewReader({ pool: POOL, transports: TRANSPORTS }, () => at, {
      waitMs: 50,
      firstMs: 50,
    });
    const answer = await reader.read({ id: "00000000-0000-4000-8000-0000000000aa" }, unread);
    const now = new Date(at).toISOString();
    expect(answer.parts).toEqual({ live: null, soon: now, content: now, health: now });
    expect(answer).not.toHaveProperty("live");
    expect(answer).not.toHaveProperty("liveTotal");
    expect(answer).toMatchObject({ soon: [], queues: { content: { count: 0 } } });
    // Slow is not failed: the read goes on, and the next page has it.
    expect(unread).not.toHaveBeenCalled();
  });
});
