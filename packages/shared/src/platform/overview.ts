import { z } from "zod";
import { HEALTH_STATES, HEALTH_TILES } from "#src/platform/platform";

/**
 * `GET /v1/admin/overview`: the console's first page, "Today" (audit finding CP26). How much waits in each queue, the
 * events that are live, the ones that start soon, the state of each part of the system, and what admins did last. Counts,
 * times and names of events and organizers only. It never says who did something, so reading it writes no audit entry.
 * The objects are open: a page reads an answer that a newer server has added to.
 */

const count = z.number().int().min(0);
const instant = z.string();
/** An event's name as its team wrote it: one of the two may be missing. */
const eventName = z.object({ ar: z.string().nullable(), en: z.string().nullable() });
const organizer = z.object({ id: z.uuid(), name: z.string() });
const event = z.object({ id: z.uuid(), name: eventName });

/** One queue: how many wait and since when the oldest does (null when nothing waits, or when it has no such time). */
const queue = z.object({ count, oldestAt: instant.nullable() });

/** How many rows of each list the overview answers. */
export const OVERVIEW_ROWS = { live: 8, soon: 5, activity: 8 } as const;

/** Everything the overview can say. The server may leave a part out: {@link consoleOverviewAnswerSchema}. */
export const consoleOverviewSchema = z.object({
  at: instant,
  queues: z.object({
    activation: queue,
    features: queue,
    invitations: queue,
    /** `dueAt` is the first time an open report is due by, past while it is overdue; null when none is open. */
    reports: queue.extend({ urgent: count, dueAt: instant.nullable().optional() }),
    flags: queue,
    tickets: queue,
    /** Events that miss something players cannot do without; `nextAt` is the first start among them from now on. */
    readiness: queue.extend({ nextAt: instant.nullable() }),
    /** How many of the challenge, the Arabic word and the English word run out soon: 0 to 3. */
    content: queue,
  }),
  /** The busiest hour first; `limit` is null for an event without one. */
  live: z.array(
    event.extend({
      organizer,
      players: count,
      limit: count.nullable(),
      entriesHour: count,
      endsAt: instant.nullable(),
    }),
  ),
  liveTotal: count,
  /** `open` is how many lines of the event's go-live checklist are not done. */
  soon: z.array(event.extend({ organizer, startsAt: instant, open: count })),
  health: z.array(z.object({ key: z.enum(HEALTH_TILES), state: z.enum(HEALTH_STATES) })),
  activity: z.array(
    z.object({
      id: z.string(),
      at: instant,
      action: z.string(),
      event: event.nullable(),
      organizer: organizer.nullable(),
    }),
  ),
  /**
   * When each part that is read apart from the queues was last read. A part this server has never read is null here, and
   * what it brings is left out of the answer, so that it is never taken for "nothing".
   */
  parts: z
    .object({
      /** `live` and `liveTotal`. */
      live: instant.nullable(),
      /** `soon` and `queues.readiness`. */
      soon: instant.nullable(),
      /** `queues.content`. */
      content: instant.nullable(),
      health: instant.nullable(),
    })
    .optional(),
});
export type ConsoleOverview = z.infer<typeof consoleOverviewSchema>;

const { queues } = consoleOverviewSchema.shape;

/** The overview as the server answers it: each part that `parts` names null is missing. */
export const consoleOverviewAnswerSchema = consoleOverviewSchema
  .partial({ live: true, liveTotal: true, soon: true, health: true })
  .extend({ queues: queues.partial({ readiness: true, content: true }) })
  .required({ parts: true });
export type ConsoleOverviewAnswer = z.infer<typeof consoleOverviewAnswerSchema>;
