import { t } from "#test/expedition/client";
import { addGuide, writePrize, writeThumbs } from "#test/expedition/desk";
import { historyOf, type Member } from "#test/expedition/history";
import { writePastNews } from "#test/expedition/news";
import {
  ONE_PHONE,
  pastEvents,
  SOUK_PRIZES,
  soukNews,
  VISITS,
  type PastEventKey,
} from "#test/expedition/past-content";
import type { PlayerName } from "#test/expedition/people";
import { giveOutSouvenirs } from "#test/expedition/rounds";
import type { Built, SideEvents } from "#test/expedition/side-build";
import { activateEvent, eventUrl, type Stage } from "#test/expedition/stage";

/** The three events that ended: the visits as written history, then their closing through the routes. */

type Moment = Readonly<{ share: number; write: (at: Date) => Promise<unknown> }>;
const isKey = (key: string): key is PastEventKey => key in VISITS;
const found = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(`The past events have no ${what}`);
  return value;
};

/** Oldest event first; part of the written history. */
export async function writePastVisits(stage: Stage, { past }: SideEvents): Promise<void> {
  const { clock } = stage;
  await addGuide(stage, past.stars, clock.at(-6, "10:30"));
  for (const key of Object.keys(past).filter(isKey)) await writeVisits(stage, key, past[key]);
  await writeThumbs(stage, past.stars);
  await writePastNews(stage, past.stars, soukNews(clock));
}

async function writeVisits(stage: Stage, key: PastEventKey, built: Built): Promise<void> {
  const { startsAt, endsAt, quests } = pastEvents(stage.clock)[key];
  const words: Readonly<Record<string, Readonly<{ points: number; code?: string }>>> = quests;
  const at = (share: number) =>
    new Date(startsAt.getTime() + share * (endsAt.getTime() - startsAt.getTime()));
  const history = historyOf(stage, built, { streak: false });
  const members = new Map<PlayerName, Member>();
  for (const [name, [, first]] of VISITS[key]) {
    members.set(name, await history.join(name, at(first - 0.01), "qr"));
  }
  const memberOf = (name: PlayerName) => found(members.get(name), name);
  const counts = new Map<string, number>();
  const play = async (name: PlayerName, quest: string, when: Date) => {
    const { points, code } = found(words[quest], quest);
    const occurrence = (counts.get(`${name}:${quest}`) ?? 0) + 1;
    counts.set(`${name}:${quest}`, occurrence);
    const shared = key === ONE_PHONE.event && ONE_PHONE.players.some((one) => one === name);
    await history.play({
      at: when,
      member: memberOf(name),
      quest: found(built.quests[quest], quest),
      points,
      method: code === undefined ? "qr" : "code",
      occurrence,
      device: shared ? ONE_PHONE.device : undefined,
    });
  };
  const moments: Moment[] = VISITS[key].flatMap(([name, ...plays]) =>
    plays.map(([quest, share]) => ({ share, write: (when) => play(name, quest, when) })),
  );
  for (const [name, prize, share, outcome] of key === "stars" ? SOUK_PRIZES : []) {
    const reward = found(built.rewards[prize], prize);
    const member = memberOf(name);
    moments.push({
      share,
      write: (when) => writePrize(stage, { member, reward, at: when, outcome }),
    });
  }
  for (const { share, write } of moments.toSorted((a, b) => a.share - b.share)) {
    await write(at(share));
  }
}

/** What the souk adds before it closes: a prize for the first three, a frame to keep, and thumbs for its quests. */
async function finishSouk(stage: Stage, souk: Built): Promise<void> {
  const team = await stage.staffAs(souk.by);
  const url = eventUrl(souk);
  await team("POST", `${url}/rank-prizes`, {
    kind: "item",
    rankFrom: 1,
    rankTo: 3,
    name: t("Hand-drawn star map", "خريطة نجوم مرسومة يدويًا"),
  });
  await team("PUT", `${url}/quest-ratings`, { enabled: true });
  await team("POST", `${url}/souvenirs`, {
    kind: "frame",
    name: t("Souk of Stars frame", "إطار سوق النجوم"),
    visualKey: "frame-08",
    audience: "joined",
  });
}

type Results = Readonly<{ places: readonly { enrollmentId: string }[] }>;
const MINUTE = 60_000;

/** The event opens, its clock runs out, and its team confirms the places and shows them that same night. */
async function closePastEvent(stage: Stage, event: Built, ended: Date): Promise<void> {
  const { owner, clock } = stage;
  const team = await stage.staffAs(event.by);
  await activateEvent(stage, event, event.by);
  await giveOutSouvenirs(team, eventUrl(event));
  await owner.query("UPDATE event SET ends_at = $2 WHERE id = $1", [event.eventId, ended]);
  await owner.query("SELECT advance_event_lifecycle()");
  const url = `${eventUrl(event)}/results`;
  const { places } = await team<Results>("GET", url);
  await team("POST", `${url}/confirm`, { expected: places.map((place) => place.enrollmentId) });
  await team("POST", `${url}/reveal`, { claimUntil: clock.at(14, "20:00").toISOString() });
  await owner.query(
    "UPDATE event_result SET confirmed_at = $2, revealed_at = $3 WHERE event_id = $1",
    [
      event.eventId,
      new Date(ended.getTime() + 20 * MINUTE),
      new Date(ended.getTime() + 35 * MINUTE),
    ],
  );
}

/** One after the other, the oldest first and before any event ahead: Questify's log lists them in that order. */
export async function closePastEvents(stage: Stage, { past }: SideEvents): Promise<void> {
  const ends = pastEvents(stage.clock);
  await finishSouk(stage, past.stars);
  for (const key of Object.keys(past).filter(isKey)) {
    await closePastEvent(stage, past[key], ends[key].endsAt);
  }
}
