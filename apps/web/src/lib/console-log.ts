import {
  adminLogQuerySchema,
  adminLogSchema,
  type AdminLogEntry,
  type AdminLogQuery,
} from "@questify/shared";
import type { RowsPage } from "#src/lib/use-console-pages.ts";

/** What Questify's admins did (C-08, ruling R5). The API audits every read of it, since it names people. */
const LOG_API = "/v1/admin/activity";

/** What narrows the log, by the name it has in the page's address, with the name it has in the API's. */
const QUERY_NAMES = {
  admin: "adminId",
  organizer: "organizerId",
  event: "eventId",
  action: "action",
  from: "from",
  to: "to",
  views: "views",
} as const satisfies Readonly<Record<string, keyof AdminLogQuery>>;

export type LogFilter = keyof typeof QUERY_NAMES;
export type LogFilters = Readonly<Partial<Record<LogFilter, string | undefined>>>;

export const LOG_FILTERS = Object.keys(QUERY_NAMES) as readonly LogFilter[];

const taken = (query: object): boolean => adminLogQuerySchema.safeParse(query).success;

/** Whether the last day does not come before the first one; either may be left out. */
export const daysInOrder = ({ from, to }: Pick<LogFilters, "from" | "to">): boolean =>
  from === undefined || to === undefined || from <= to;

/** The filters an address holds. What the API would refuse is left out, so a broken link still shows the log. */
export function filtersIn(address: Readonly<{ get: (name: string) => string | null }>): LogFilters {
  const filters: LogFilters = Object.fromEntries(
    LOG_FILTERS.map((name) => [name, address.get(name)] as const).filter(
      ([name, value]) => value !== null && taken({ [QUERY_NAMES[name]]: value }),
    ),
  );
  const { to: _late, ...rest } = filters;
  return daysInOrder(filters) ? filters : rest;
}

/** The filters as the changes they make to an address: one that is not set leaves it. */
export const addressOf = (filters: LogFilters): Readonly<Record<LogFilter, string | null>> =>
  Object.fromEntries(LOG_FILTERS.map((name) => [name, filters[name] ?? null])) as Record<
    LogFilter,
    string | null
  >;

/** Where a page of the log is read: the first one, or the one after the entry `after`. */
export function logPath(filters: LogFilters, after: string | null): string {
  const query = new URLSearchParams();
  for (const name of LOG_FILTERS) {
    const value = filters[name];
    if (value !== undefined) {
      query.set(QUERY_NAMES[name], value);
    }
  }
  if (after !== null) {
    query.set("cursor", after);
  }
  const text = query.toString();
  return text === "" ? LOG_API : `${LOG_API}?${text}`;
}

export function readLog(body: unknown): RowsPage<AdminLogEntry, string> | undefined {
  const parsed = adminLogSchema.safeParse(body);
  return parsed.success ? { rows: parsed.data.entries, next: parsed.data.next } : undefined;
}
