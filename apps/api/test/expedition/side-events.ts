import type { Caller } from "#test/expedition/client";
import { addGuide } from "#test/expedition/desk";
import { historyOf } from "#test/expedition/history";
import type { GuestName } from "#test/expedition/people";
import type { Built, SideEvents } from "#test/expedition/side-build";
import {
  comingEvents,
  CREW_FIELDS,
  CREW_REQUESTS,
  type ComingEventKey,
} from "#test/expedition/side-content";
import { activateEvent, eventUrl, type Stage } from "#test/expedition/stage";

/** The events ahead of the live one: the next open and fill up, the drafts ask. */

const CROWDS: Partial<Record<ComingEventKey, readonly GuestName[]>> = {
  oldTown: ["Rakan", "Hessa", "Abdulaziz", "Aseel", "Yazeed", "Munira"],
  pearl: ["LamaS", "Jood", "Dana_K"],
  riddles: ["Saud_99", "Layan", "Omar_Q", "Ziyad", "Shahad", "Bader21"],
};

type Card = Readonly<{ card: Readonly<{ version: string }> }>;
type Entry = Readonly<{ via: "code" | "link"; answers?: Readonly<Record<string, string>> }>;
/** A player joins by the code, as the app does after showing the event's card. */
async function join(player: Caller, joinCode: string, entry: Entry): Promise<void> {
  const { card } = await player<Card>("GET", `/v1/public/events/${joinCode}`);
  await player("POST", "/v1/join", { joinCode, cardVersion: card.version, ...entry });
}

type Fields = Readonly<{ fields: readonly { id: string; options: { id: string }[] | null }[] }>;
/** The crew's evening asks two questions, and three players wait for an answer to theirs. */
async function askTheCrew(stage: Stage, crew: Built): Promise<void> {
  const team = await stage.staffAs(crew.by);
  const { fields } = await team<Fields>("PUT", `${eventUrl(crew)}/join/fields`, {
    version: 0,
    fields: CREW_FIELDS,
  });
  const [department, job] = fields;
  for (const [name, answer, pick] of CREW_REQUESTS) {
    const answers = { [department!.id]: answer, [job!.id]: job!.options![pick]!.id };
    const { code } = comingEvents(stage.clock).crew;
    await join(await stage.playerAs(name), code, { via: "code", answers });
  }
}

/** Fahad helps at the old town market too, and wrote the first tag for its lane. */
async function writeTag(stage: Stage, market: Built): Promise<void> {
  await addGuide(stage, market, stage.clock.at(-1, "12:15"));
  const guide = await stage.playerAs("Fahad");
  const url = `/v1/operator/events/${market.eventId}/quests/${market.quests["lane"]}/nfc-tags`;
  const tag = await guide<{ url: string; ticket: string }>("POST", `${url}/prepare`, {});
  await guide("POST", url, {
    code: tag.url.split("/").at(-1),
    ticket: tag.ticket,
    uid: "04a1b2c3d4e580",
    label: "First arch · القوس الأول",
    locked: true,
  });
}

/** Opens the events ahead and fills them: early guests, requests to join the crew's evening, and one guest list. */
async function openComingEvents(stage: Stage, { coming }: SideEvents): Promise<void> {
  const { clock } = stage;
  await Promise.all(Object.values(coming).map((event) => activateEvent(stage, event, event.by)));
  for (const [key, names] of Object.entries(CROWDS)) {
    const history = historyOf(stage, coming[key as ComingEventKey], { streak: false });
    for (const [index, name] of names.entries()) {
      await history.join(name, clock.at(-1, `1${index}:20`), "link");
    }
  }
  await join(await stage.playerAs("Noura"), comingEvents(clock).riddles.code, { via: "link" });
  await askTheCrew(stage, coming.crew);
  await writeTag(stage, coming.oldTown);
  const team = await stage.staffAs("coast");
  const url = `${eventUrl(coming.stories)}/join`;
  await team("PUT", `${url}/rules`, { guestListOnly: true });
  await team("POST", `${url}/guests`, {
    lines: ["noura@lantern.test", "munira@lantern.test", "hessa@lantern.test"],
    tag: "Friends of the circle",
  });
}

/** Two drafts ask Questify to open them, and one comes back with a note. */
async function askForActivation(stage: Stage, { drafts }: SideEvents): Promise<void> {
  for (const event of [drafts.kites, drafts.dunes, drafts.camp]) {
    const team = await stage.staffAs(event.by);
    await team("POST", `${eventUrl(event)}/activation`, {});
  }
  const admin = await stage.staffAs("admin");
  await admin("POST", `/v1/admin/events/${drafts.camp.eventId}/reject`, {
    note: "أضف 3 مهام على الأقل ومكان الاستلام ثم أرسل الطلب مرة أخرى. / Add at least 3 quests and the pickup place, then ask again.",
  });
}

export async function runSideEvents(stage: Stage, events: SideEvents): Promise<void> {
  await Promise.all([openComingEvents(stage, events), askForActivation(stage, events)]);
}
