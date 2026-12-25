import type { Caller } from "#test/expedition/client";
import { pastEvents, type PastEventKey } from "#test/expedition/past-content";
import type { StaffName } from "#test/expedition/people";
import {
  comingEvents,
  draftEvents,
  type ComingEventKey,
  type DraftEventKey,
  type SideEvent,
} from "#test/expedition/side-content";
import { createEvent, eventUrl, type EventRef, type Stage } from "#test/expedition/stage";

/** Every event but the live one: three that ended, five ahead and four drafts, across three organizers. */

type Ids = Readonly<Record<string, string>>;
export type Organizers = Readonly<Record<"owner" | "coast" | "dunes", string>>;
export type Built = EventRef & Readonly<{ by: StaffName; quests: Ids; rewards: Ids }>;
export type SideEvents = Readonly<{
  past: Readonly<Record<PastEventKey, Built>>;
  coming: Readonly<Record<ComingEventKey, Built>>;
  drafts: Readonly<Record<DraftEventKey, Built>>;
}>;

async function addQuests(team: Caller, url: string, quests: SideEvent["quests"]): Promise<Ids> {
  const { categories } = await team<{ categories: { id: string }[] }>("GET", `${url}/quests`);
  const made: [string, string][] = [];
  for (const [key, { code, days, tags, ...words }] of Object.entries(quests)) {
    const { quest } = await team<{ quest: { id: string } }>("POST", `${url}/quests`, {
      ...words,
      categoryId: categories[0]?.id,
      type: code === undefined ? "scan_qr" : "enter_code",
      ...(code === undefined ? {} : { config: { code } }),
      ...(days === undefined ? {} : { repeatCap: days }),
      ...(tags === true ? { verification: ["quest_qr", "nfc"] } : {}),
    });
    made.push([key, quest.id]);
  }
  return Object.fromEntries(made);
}

async function openShop(team: Caller, url: string, shop: SideEvent["shop"]): Promise<Ids> {
  if (shop === undefined) return {};
  // Five days to collect: an ended market's desk is then never in its last day, which would send everyone a notice.
  await team("PUT", `${url}/shop`, {
    desk: { location: shop.desk, pin: null, hours: null },
    daysAfter: 5,
  });
  const made: [string, string][] = [];
  for (const [key, words] of Object.entries(shop.rewards)) {
    const { reward } = await team<{ reward: { id: string } }>("POST", `${url}/rewards`, words);
    made.push([key, reward.id]);
  }
  return Object.fromEntries(made);
}

/** An event as its team makes it: the event, its quests in order, then its shop. */
async function build(
  stage: Stage,
  organizers: Organizers,
  { by, quests, shop, ...words }: SideEvent,
  endsAt = words.endsAt,
): Promise<Built> {
  const team = await stage.staffAs(by);
  const orgId = organizers[by as keyof Organizers];
  const event = await createEvent(stage, orgId, team, { ...words, endsAt });
  const url = eventUrl(event);
  return {
    ...event,
    by,
    quests: await addQuests(team, url, quests),
    rewards: await openShop(team, url, shop),
  };
}

async function buildAll<Key extends string>(
  stage: Stage,
  organizers: Organizers,
  events: Readonly<Record<Key, SideEvent>>,
  endsAt?: Date,
): Promise<Readonly<Record<Key, Built>>> {
  const made = await Promise.all(
    Object.entries<SideEvent>(events).map(async ([key, event]) => [
      key,
      await build(stage, organizers, event, endsAt),
    ]),
  );
  return Object.fromEntries(made) as Record<Key, Built>;
}

export async function buildSideEvents(stage: Stage, organizers: Organizers): Promise<SideEvents> {
  const { clock } = stage;
  // A past event is made with an end ahead: Questify only opens an event that has not ended yet.
  const [past, coming, drafts] = await Promise.all([
    buildAll(stage, organizers, pastEvents(clock), clock.at(1, "12:00")),
    buildAll(stage, organizers, comingEvents(clock)),
    buildAll(stage, organizers, draftEvents(clock)),
  ]);
  return { past, coming, drafts };
}
