import { expect, type Page } from "@playwright/test";
import { WEB_ORIGIN } from "#e2e/paths.ts";

/*
 * Most checks need an event and are about something else. They make it through the API, as the forms do, so a new look of
 * "New event" or of the quest form only touches the checks of that form.
 */

export type Event = Readonly<{ organizerId: string; eventId: string }>;

type Name = Readonly<{ ar?: string; en?: string }>;

/** One call to the API as the signed-in person, from the dashboard's own origin. */
export async function send(page: Page, method: "POST" | "PUT", path: string, data: object) {
  const response = await page.request.fetch(path, {
    method,
    data,
    headers: { origin: WEB_ORIGIN, "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status(), `${method} ${path}: ${await response.text()}`).toBeLessThan(300);
  return response;
}

async function read<Body>(page: Page, path: string): Promise<Body> {
  const response = await page.request.get(path);
  expect(response.status(), `GET ${path}: ${await response.text()}`).toBe(200);
  return (await response.json()) as Body;
}

const ONE_DAY = { startsAt: "2030-11-01T09:00", endsAt: "2030-11-01T17:00" };

/** A draft event of the organizer the signed-in person belongs to, one day long unless told otherwise; Riyadh time. */
export async function makeEvent(page: Page, name: Name, times = ONE_DAY): Promise<Event> {
  const { memberships } = await read<{ memberships: { organizerId: string }[] }>(
    page,
    "/v1/staff/me",
  );
  const organizerId = memberships[0]?.organizerId ?? "";
  const made = await send(page, "POST", `/v1/organizers/${organizerId}/events`, { name, ...times });
  const { event } = (await made.json()) as { event: { id: string } };
  return { organizerId, eventId: event.id };
}

/** Where the team's calls about an event begin. */
const pathOf = ({ organizerId, eventId }: Event): string =>
  `/v1/organizers/${organizerId}/events/${eventId}`;

/** A quest in the event's first category, done by scanning its QR code; `more` is what else it is given. */
export async function makeQuest(
  page: Page,
  event: Event,
  title: Name,
  more: object = {},
): Promise<void> {
  const quests = `${pathOf(event)}/quests`;
  const { categories } = await read<{ categories: { id: string }[] }>(page, quests);
  const categoryId = categories[0]?.id;
  await send(page, "POST", quests, { categoryId, type: "scan_qr", title, points: 10, ...more });
}

/** One more category after the event's last. */
export async function makeCategory(page: Page, event: Event, name: Name): Promise<void> {
  await send(page, "POST", `${pathOf(event)}/categories`, { name });
}

/** Opens a draft's rehearsal, as its Overview does for whoever looks at it: from then on its team can try every feature. */
export async function openRehearsal(page: Page, event: Event): Promise<void> {
  await read(page, `${pathOf(event)}/rehearsal`);
}

/** The event whose dashboard page is open. */
export function eventOf(page: Page): Event {
  const ids = /\/organizers\/([0-9a-f-]{36})\/events\/([0-9a-f-]{36})/.exec(page.url());
  return { organizerId: ids?.[1] ?? "", eventId: ids?.[2] ?? "" };
}
