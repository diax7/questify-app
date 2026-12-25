import { z } from "zod";
import { MAX_PAGE_SIZE } from "#src/pagination";

/**
 * `GET /v1/admin/activity`: the Admin log (ruling R5, C-08), newest first. Who did what, to which thing, when, and the
 * reason they typed; never the values before and after a change. Every read of it is audited, because it names admins.
 */

const event = z.object({
  id: z.uuid(),
  name: z.object({ ar: z.string().nullable(), en: z.string().nullable() }),
});
const organizer = z.object({ id: z.uuid(), name: z.string() });

export const adminLogEntrySchema = z.object({
  id: z.string(),
  at: z.string(),
  /** The account that did it, named by its email (an admin account has no other name); null once the account is gone. */
  admin: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  action: z.string(),
  /** `id` is null when the entry's own id would show a word or a name (the word lists). */
  target: z.object({ type: z.string(), id: z.string().nullable() }),
  organizer: organizer.nullable(),
  event: event.nullable(),
  /** The typed reason of an action on an organizer, an event, an item or a staff session; never one about a player. */
  reason: z.string().nullable(),
  /** The admin did it inside the organizer's event, through a support grant. */
  support: z.boolean(),
});
export type AdminLogEntry = z.infer<typeof adminLogEntrySchema>;

export const adminLogSchema = z.object({
  entries: z.array(adminLogEntrySchema),
  /** The `cursor` of the next page, or null on the last one. */
  next: z.string().nullable(),
});
export type AdminLog = z.infer<typeof adminLogSchema>;

/** A day the log can hold. The database has no year 0, so a day long before Questify is refused here, not there. */
const day = z.iso
  .date()
  .refine((value) => value >= "2000-01-01", { message: "must be 2000 or later" });

/**
 * The Admin log's filters. `from` and `to` are whole days in Riyadh, both included. Entries that only say an admin
 * looked at something are left out unless `views` is `1` or `action` names one.
 */
export const adminLogQuerySchema = z
  .strictObject({
    adminId: z.uuid(),
    organizerId: z.uuid(),
    eventId: z.uuid(),
    action: z
      .string()
      .max(100)
      .regex(/^[a-z][a-z_]*(\.[a-z][a-z_]*)+$/),
    from: day,
    to: day,
    views: z.enum(["0", "1"]),
    /** An entry's id: the page starts after it. */
    cursor: z.string().regex(/^[1-9][0-9]{0,17}$/),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE),
  })
  .partial()
  .refine((query) => query.from === undefined || query.to === undefined || query.from <= query.to, {
    path: ["to"],
    message: "must not be before from",
  });
export type AdminLogQuery = z.infer<typeof adminLogQuerySchema>;
