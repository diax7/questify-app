import { t, type Caller } from "#test/expedition/client";
import { ALWAYS_ON, HELP, NEXT_BANNER, SPRING, WINTER } from "#test/expedition/questify-content";
import { eventUrl, type EventRef, type Stage } from "#test/expedition/stage";
import type { SideEvents } from "#test/expedition/side-build";
import type { Trail } from "#test/expedition/trail";

/** Questify's own side: what its console publishes, and what waits in its queues. */

const QUESTIFY = "/v1/admin/questify";
type Season = typeof WINTER | typeof SPRING;

async function addSeason(admin: Caller, season: Season, startsAt: Date, endsAt: Date) {
  const { campaign } = await admin<{ campaign: { id: string } }>("POST", `${QUESTIFY}/campaigns`, {
    name: season.name,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
  });
  for (const [index, quest] of season.quests.entries()) {
    await admin("POST", `${QUESTIFY}/quests`, {
      ...quest,
      campaignId: campaign.id,
      position: index + 1,
      status: "active",
    });
  }
  return campaign.id;
}

/** The quests every player has, this winter's season, and a spring season still being written. */
export async function publishQuests({ owner, clock, staffAs }: Stage): Promise<void> {
  const admin = await staffAs("admin");
  const { alwaysOn } = await admin<{ alwaysOn: { id: string; metric: string }[] }>("GET", QUESTIFY);
  for (const { id, metric } of alwaysOn) {
    if (metric !== "interests_set") await admin("POST", `${QUESTIFY}/quests/${id}/retire`, {});
  }
  for (const [index, quest] of ALWAYS_ON.entries()) {
    const place = { campaignId: null, position: index + 1, status: "active" };
    await admin("POST", `${QUESTIFY}/quests`, { ...quest, ...place });
  }
  await addSeason(admin, SPRING, clock.at(70, "04:00"), clock.at(120, "04:00"));
  const winter = await addSeason(admin, WINTER, clock.ahead(5), clock.at(40, "04:00"));
  await admin("POST", `${QUESTIFY}/campaigns/${winter}/publish`, {});
  // A season is published before it starts; this one was, three weeks ago.
  await owner.query("UPDATE questify_campaign SET starts_at = $2 WHERE id = $1", [
    winter,
    clock.at(-21, "04:00"),
  ]);
}

/** The help pages and where to write to, and a banner that waits for next week. */
export async function publishHelp({ clock, staffAs }: Stage): Promise<void> {
  const admin = await staffAs("admin");
  for (const [index, [id, article]] of Object.entries(HELP).entries()) {
    await admin("PUT", `/v1/admin/help/${id}`, { ...article, position: index + 1 });
  }
  await admin("PUT", "/v1/admin/support-contact", {
    email: "help@lantern.test",
    phone: null,
    whatsapp: null,
  });
  await admin("PUT", "/v1/admin/switches/banner", {
    message: NEXT_BANNER,
    startsAt: clock.at(7, "09:00").toISOString(),
    endsAt: clock.at(9, "23:00").toISOString(),
  });
}

const PHONE = { appVersion: "1.0.0", platform: "ios", osVersion: "19.1", model: "iPhone 17" };
const ANDROID = { appVersion: "1.0.0", platform: "android", osVersion: "16", model: "Pixel 10" };

/** What players wrote to Questify: two problems and an idea wait, one was answered. */
async function writeToQuestify({ playerAs, staffAs }: Stage): Promise<void> {
  const ask = async (name: Parameters<Stage["playerAs"]>[0], body: object) => {
    const player = await playerAs(name);
    const { ticket } = await player<{ ticket: { id: string } }>("POST", "/v1/me/tickets", body);
    return ticket.id;
  };
  const sound = await ask("Munira", {
    kind: "app_problem",
    text: "كيف أوقف صوت الإشعارات؟",
    device: PHONE,
  });
  await ask("Khalid_M", {
    kind: "app_problem",
    text: "The map goes blank when I turn my phone on its side.",
    device: ANDROID,
  });
  await ask("Abdulaziz", {
    kind: "app_problem",
    text: "لا يصلني تنبيه عند جاهزية الجائزة.",
    device: PHONE,
  });
  await ask("Dana_K", {
    kind: "suggestion",
    text: "Let me see my friends’ stamps on the passport page.",
  });
  const admin = await staffAs("admin");
  await admin("POST", `/v1/admin/tickets/${sound}/answer`, {
    reply: "من ملفك الشخصي، افتح الإشعارات وأوقف ما لا تريده. / Open Notifications in your profile.",
  });
}

/** Three reports in the console's queue: a player, a reward and an event page. */
async function reportThings({ playerAs }: Stage, trail: Trail, { coming }: SideEvents) {
  const reports = [
    [
      "Layan",
      {
        kind: "username",
        username: "Meshal08",
        reason: "spam",
        note: "Asks everyone at the gate for their meet code.",
      },
    ],
    [
      "Reem_RUH",
      {
        kind: "reward",
        targetId: trail.rewards.camp,
        reason: "misleading",
        note: "لا أحد يستطيع جمع 1500 نقطة في 3 أيام.",
      },
    ],
    [
      "LamaS",
      {
        kind: "event",
        targetId: coming.pearl.eventId,
        reason: "misleading",
        note: "The poster says three days, the page says two.",
      },
    ],
  ] as const;
  for (const [name, report] of reports) {
    const player = await playerAs(name);
    await player("POST", "/v1/reports", report);
  }
}

/** An organizer asks Questify to invite players to an event. */
async function askForInvitations(team: Caller, event: EventRef, body: object): Promise<string> {
  const { campaign } = await team<{ campaign: { id: string } }>(
    "POST",
    `${eventUrl(event)}/invitation-campaigns`,
    { history: "none", ...body },
  );
  return campaign.id;
}

/**
 * What organizers ask of Questify: a big screen, and invitations to two events. The second asked for too many at first:
 * that request came back with a note, and a smaller one waits.
 */
async function askQuestify({ staffAs }: Stage, { coming }: SideEvents): Promise<void> {
  const [owner, coast, admin] = await Promise.all([
    staffAs("owner"),
    staffAs("coast"),
    staffAs("admin"),
  ]);
  await coast("POST", `${eventUrl(coming.pearl)}/feature-requests`, { feature: "bigScreen" });
  await askForInvitations(owner, coming.oldTown, { interests: ["culture"], size: 500 });
  const refused = await askForInvitations(coast, coming.pearl, {
    cityId: "sa-jeddah",
    size: 5000,
  });
  await admin("POST", `/v1/admin/invitation-campaigns/${refused}/refuse`, {
    note: "ابدأ بـ 300 لاعب في جدة ثم اطلب المزيد. / Start with 300 players in Jeddah, then ask for more.",
  });
  await askForInvitations(coast, coming.pearl, { cityId: "sa-jeddah", size: 300 });
}

export async function fillQueues(stage: Stage, trail: Trail, events: SideEvents): Promise<void> {
  await Promise.all([
    writeToQuestify(stage),
    reportThings(stage, trail, events),
    askQuestify(stage, events),
  ]);
}

/** A name that advertised was changed, so it is on the list of names nobody can take. */
export async function renameSpammer({ owner, players, staffAs }: Stage): Promise<void> {
  const support = await staffAs("support");
  const username = "Meshal08";
  await owner.query("UPDATE player SET username = 'Free_Prizes' WHERE id = $1", [
    players[username],
  ]);
  await support("POST", `/v1/admin/players/${players[username]}/username`, {
    username,
    reasonCode: "spam",
    note: "The name offered free prizes.",
  });
}

/** Questify's support looked into the live event because of the streak ticket, and left again. */
export async function visitTrail({ staffAs }: Stage, { eventId }: Trail): Promise<void> {
  const support = await staffAs("support");
  const { grant } = await support<{ grant: { grantId: string } }>(
    "POST",
    `/v1/admin/events/${eventId}/support`,
    { kind: "view", reason: "The streak ticket from the trail's team" },
  );
  await support("POST", `/v1/admin/support/${grant.grantId}/close`, {});
}

/** A message to the players in Jeddah who want news from Questify. */
export async function writeToJeddah({ staffAs }: Stage): Promise<void> {
  const admin = await staffAs("admin");
  await admin("POST", "/v1/admin/group-pushes", {
    audience: { kind: "promo", cityId: "sa-jeddah", interests: [] },
    title: t("Pearl Coast Days", "أيام ساحل اللؤلؤ"),
    body: t(
      "Two days by the sea in Jeddah. Join from the events page.",
      "يومان على البحر في جدة. انضم من صفحة الفعاليات.",
    ),
  });
}
