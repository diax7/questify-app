import type { Bilingual, Caller } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";
import { createEvent, eventUrl, type EventRef, type Stage } from "#test/expedition/stage";
import {
  CUP,
  layoutOf,
  questsOf,
  RANK_PRIZES,
  rewardsOf,
  RULES,
  SHOP,
  SPONSORS,
  STAGES,
  TRAIL,
  WALLPAPER_CODES,
  type QuestKey,
  type RewardKey,
  type StageKey,
} from "#test/expedition/trail-content";
import { upload } from "#test/expedition/pictures";
import { mapsOf, sessionsOf, type SessionKey } from "#test/expedition/trail-places";

type Ids<Key extends string> = Readonly<Record<Key, string>>;
const idsOf = <Key extends string>(entries: readonly (readonly [string, string])[]) =>
  Object.fromEntries(entries) as Ids<Key>;

export type Trail = EventRef &
  Readonly<{
    stages: Ids<StageKey>;
    quests: Ids<QuestKey>;
    rewards: Ids<RewardKey>;
    sessions: Ids<SessionKey>;
  }>;

const named = (words: Bilingual) => ({ nameEn: words.en, nameAr: words.ar });

async function addStages(by: Caller, url: string): Promise<Ids<StageKey>> {
  // Every event starts with one stage of its own.
  const { categories } = await by<{ categories: { id: string }[] }>("GET", `${url}/quests`);
  const made: [string, string][] = [];
  for (const [key, stage] of Object.entries(STAGES)) {
    const first = made.length === 0 ? categories[0]?.id : undefined;
    const id =
      first ??
      (await by<{ category: { id: string } }>("POST", `${url}/categories`, { name: stage.name }))
        .category.id;
    const rules = {
      ...(first === undefined ? {} : { name: stage.name }),
      ...("rules" in stage ? stage.rules : {}),
    };
    if (Object.keys(rules).length > 0) await by("PATCH", `${url}/categories/${id}`, rules);
    made.push([key, id]);
  }
  return idsOf(made);
}

async function addQuests(by: Caller, url: string, clock: Clock, stages: Ids<StageKey>) {
  const made: [string, string][] = [];
  for (const [key, { stage, ...quest }] of Object.entries(questsOf(clock))) {
    const { quest: created } = await by<{ quest: { id: string } }>("POST", `${url}/quests`, {
      ...quest,
      categoryId: stages[stage],
    });
    made.push([key, created.id]);
  }
  return idsOf<QuestKey>(made);
}

async function openShop(by: Caller, event: EventRef, clock: Clock) {
  const url = eventUrl(event);
  const place = { en: "Prize desk, beside the falcon tent", ar: "مكتب الجوائز بجانب خيمة الصقور" };
  await by("PUT", `${url}/shop`, {
    ...SHOP,
    desk: { location: place, pin: TRAIL.pin, hours: null },
  });
  const made: [string, string][] = [];
  for (const [key, reward] of Object.entries(rewardsOf(clock))) {
    const { reward: created } = await by<{ reward: { id: string } }>("POST", `${url}/rewards`, {
      ...reward,
      image: await upload(by, event, "picture", `prize-${key}.jpg`),
    });
    made.push([key, created.id]);
  }
  const rewards = idsOf<RewardKey>(made);
  await by("POST", `${url}/rewards/${rewards.wallpaper}/codes`, { codes: WALLPAPER_CODES });
  return rewards;
}

async function addAgenda(by: Caller, url: string, clock: Clock) {
  const made = await Promise.all(
    Object.entries(sessionsOf(clock)).map(
      async ([key, { title, description, place, startsAt, minutes, ...session }]) => {
        const { id } = await by<{ id: string }>("POST", `${url}/sessions`, {
          ...session,
          titleEn: title.en,
          titleAr: title.ar,
          descriptionEn: description.en,
          descriptionAr: description.ar,
          placeEn: place.en,
          placeAr: place.ar,
          startsAt: startsAt.toISOString(),
          endsAt: new Date(startsAt.getTime() + minutes * 60_000).toISOString(),
        });
        return [key, id] as const;
      },
    ),
  );
  return idsOf<SessionKey>(made);
}

async function drawMaps(by: Caller, event: EventRef, quests: Ids<QuestKey>) {
  const url = eventUrl(event);
  for (const { name, picture, pins } of mapsOf()) {
    const { id } = await by<{ id: string }>("POST", `${url}/maps`, {
      ...named(name),
      ...(picture === undefined ? {} : { image: await upload(by, event, "map", picture) }),
    });
    for (const { quest, name: pinName, details, ...pin } of pins) {
      await by("POST", `${url}/maps/${id}/pins`, {
        ...pin,
        ...(quest === undefined ? {} : { questId: quests[quest] }),
        ...(pinName === undefined ? {} : named(pinName)),
        ...(details === undefined ? {} : { detailsEn: details.en, detailsAr: details.ar }),
      });
    }
  }
}

async function addSponsors(by: Caller, event: EventRef, targets: Readonly<Record<string, string>>) {
  const url = eventUrl(event);
  for (const { tag, logo, ...sponsor } of SPONSORS) {
    const { id } = await by<{ id: string }>("POST", `${url}/sponsors`, {
      ...sponsor,
      logo: await upload(by, event, "logo", logo),
    });
    await by("PUT", `${url}/sponsor-tags`, {
      kind: tag.kind,
      targetId: targets[`${tag.kind}:${tag.target}`],
      sponsorId: id,
    });
  }
}

async function giveCup(by: Caller, url: string, quest: string) {
  const { item } = await by<{ item: { id: string } }>("POST", `${url}/quest-items`, CUP);
  await by("PATCH", `${url}/quests/${quest}`, { itemId: item.id });
}

async function addRankPrizes(by: Caller, url: string) {
  for (const { from, to, name } of RANK_PRIZES) {
    await by("POST", `${url}/rank-prizes`, { kind: "item", rankFrom: from, rankTo: to, name });
  }
  await by("PUT", `${url}/rank-prizes`, { rankPrizes: true, rules: RULES });
  // The team's own crew play for fun: their addresses stay off the boards.
  await by("POST", `${url}/exclusions`, { kind: "email_domain", value: "crew.lantern.test" });
}

/** The event's own look: its logo, its banner and the pictures of Home's two slides. */
async function dressUp(by: Caller, event: EventRef, clock: Clock, quests: Ids<QuestKey>) {
  const url = eventUrl(event);
  await by("PUT", `${url}/branding`, {
    accent: null,
    logo: await upload(by, event, "logo", "logo-event.png"),
    banner: await upload(by, event, "banner", "banner-event.jpg"),
  });
  const pictures = {
    parade: await upload(by, event, "banner", "banner-parade.jpg"),
    souk: await upload(by, event, "banner", "banner-souk.jpg"),
  };
  await by("PUT", `${url}/layout`, layoutOf(clock, quests, pictures));
}

const STREAK = { enabled: true, bonusPoints: 10, closedWeekdays: [], closedDays: [] };
const keyed = (kind: string, ids: Readonly<Record<string, string>>) =>
  Object.fromEntries(Object.entries(ids).map(([key, id]) => [`${kind}:${key}`, id]));

/** The live event as its organizer builds it, still a draft: its past plays are written before it opens. */
export async function buildTrail(stage: Stage, orgId: string): Promise<Trail> {
  const { clock } = stage;
  const by = await stage.staffAs("owner");
  const event = await createEvent(stage, orgId, by, {
    name: TRAIL.name,
    venue: TRAIL.venue,
    venuePin: TRAIL.pin,
    code: "LANTERN",
    startsAt: clock.at(-1, "16:00"),
    endsAt: clock.at(1, "23:30"),
    cityId: "sa-riyadh",
    interests: ["culture", "art", "family"],
  });
  const url = eventUrl(event);
  const stages = await addStages(by, url);
  const [quests, rewards, sessions] = await Promise.all([
    addQuests(by, url, clock, stages),
    openShop(by, event, clock),
    addAgenda(by, url, clock),
  ]);
  const targets = {
    ...keyed("category", stages),
    ...keyed("quest", quests),
    ...keyed("reward", rewards),
  };
  await Promise.all([
    giveCup(by, url, quests.coffee),
    drawMaps(by, event, quests),
    addSponsors(by, event, targets),
    addRankPrizes(by, url),
    dressUp(by, event, clock, quests),
    by("PUT", `${url}/streak`, STREAK),
    by("PUT", `${url}/quest-ratings`, { enabled: true }),
  ]);
  return { ...event, stages, quests, rewards, sessions };
}
