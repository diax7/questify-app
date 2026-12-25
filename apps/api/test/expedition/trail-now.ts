import { t } from "#test/expedition/client";
import type { Clock } from "#test/expedition/clock";
import { writePastNews, type PastNews } from "#test/expedition/news";
import type { TrailMembers } from "#test/expedition/trail-past";
import type { GuestName, PlayerName, StaffName } from "#test/expedition/people";
import { pictureOf } from "#test/expedition/pictures";
import { countGoals, deliverMessages, giveOutSouvenirs } from "#test/expedition/rounds";
import { eventUrl, type Stage } from "#test/expedition/stage";
import type { Trail } from "#test/expedition/trail";

/** What is happening in the live event now, done through the app's own routes by the people who would do it. */

type Now = Readonly<{ stage: Stage; trail: Trail; members: TrailMembers }>;
type Votes = Readonly<Record<"gold" | "teal" | "ruby", readonly GuestName[]>>;

const teamOf = async ({ stage, trail }: Now, name: StaffName) => ({
  by: await stage.staffAs(name),
  url: eventUrl(trail),
});
const enrollmentOf = ({ members }: Now, name: PlayerName): string => {
  const member = members.get(name);
  if (member === undefined) throw new Error(`${name} has not joined the trail`);
  return member.enrollment;
};

/** Yesterday evening's poll: sent at 16:15, closed before midnight, its votes already counted. */
async function closeTunePoll({ stage: { owner, clock }, trail }: Now): Promise<void> {
  await owner.query(
    `UPDATE quest SET visible = true, poll_sent_at = $2, opens_at = $2, closes_at = $3 WHERE id = $1`,
    [trail.quests.tune, clock.at(-1, "16:15"), clock.at(-1, "23:45")],
  );
}

const SKY: Votes = {
  gold: ["Rakan", "Hessa", "Layan", "Ziyad", "Reem_RUH"],
  teal: ["Dana_K", "LamaS", "Shahad", "Bader21"],
  ruby: ["Yazeed", "Omar_Q"],
};

async function openSkyPoll(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "editor");
  const quest = now.trail.quests.sky;
  await by("POST", `${url}/quests/${quest}/send`, {});
  for (const [option, names] of Object.entries(SKY)) {
    for (const name of names) {
      const player = await now.stage.playerAs(name);
      await player("POST", `/v1/quests/${quest}/vote`, { optionIds: [option] });
    }
  }
}

/** The answers of one quest, by who sent them, and how the reviewer decides on one. */
async function reviewOf(now: Now, quest: string) {
  const { url } = await teamOf(now, "owner");
  const { rows } = await now.stage.owner.query<{ id: string; username: PlayerName }>(
    `SELECT s.id, p.username FROM submission s JOIN enrollment n ON n.id = s.enrollment_id JOIN player p ON p.id = n.player_id
     WHERE s.quest_id = $1`,
    [quest],
  );
  const idOf = (name: PlayerName) => rows.find(({ username }) => username === name)?.id;
  const review = async (name: PlayerName, decision: object) => {
    const reviewer = await now.stage.staffAs("reviewer");
    await reviewer("POST", `${url}/submissions/${idOf(name)}/review`, decision);
  };
  return { idOf, review };
}

/** The flash quest: four names sent, one approved, Noura's sent back with a reason, two still waiting. */
async function launchFalcon(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "owner");
  const quest = now.trail.quests.falcon;
  await by("POST", `${url}/quests/${quest}/launch`, { minutes: 360 });
  const names = [
    ["Wejdan", "سديم"],
    ["Noura", "الرياض"],
    ["Faisal10", "برق"],
    ["Jood", "Najm · نجم"],
  ] as const;
  for (const [name, text] of names) {
    const player = await now.stage.playerAs(name);
    await player("POST", `/v1/quests/${quest}/submit`, { text });
  }
  const { review } = await reviewOf(now, quest);
  await review("Wejdan", { decision: "approve" });
  await review("Noura", {
    decision: "reject",
    reason:
      "هذا اسم مدينة، اختر اسمًا للصقر. / This is a city’s name. Choose a name for the falcon.",
  });
}

const PHOTOS = [
  { name: "Rakan", file: "player-1.jpg", approved: true },
  { name: "Dana_K", file: "player-3.jpg", approved: true },
  { name: "LamaS", file: "player-6.jpg", approved: true },
  { name: "Faisal10", file: "player-7.jpg", approved: true },
  { name: "Hessa", file: "player-2.jpg", approved: true },
  { name: "Yazeed", file: "player-4.jpg", approved: false },
  { name: "Shahad", file: "player-5.jpg", approved: false },
  { name: "Nasser77", file: "player-8.jpg", approved: false },
] as const;

/** Eight photos sent: five approved and on the photo wall, three still waiting. */
async function showPhotos(now: Now): Promise<void> {
  const quest = now.trail.quests.lens;
  for (const { name, file } of PHOTOS) {
    const player = await now.stage.playerAs(name);
    const { photoId } = await player<{ photoId: string }>(
      "POST",
      `/v1/quests/${quest}/photo`,
      await pictureOf(file),
    );
    await player("POST", `/v1/quests/${quest}/submit`, { photoId, onScreen: true });
  }
  const { idOf, review } = await reviewOf(now, quest);
  const approved = PHOTOS.filter((photo) => photo.approved);
  for (const { name } of approved) await review(name, { decision: "approve" });
  const { by, url } = await teamOf(now, "editor");
  const submissionIds = approved.map(({ name }) => idOf(name));
  const scenes = ["ranking", "photo", "community", "poll", "sponsors", "join"];
  await by("PUT", `${url}/big-screen`, { scenes });
  await by("PUT", `${url}/photo-wall`, { submissionIds });
}

/** Three tickets wait for the team, one is answered and one is with Questify. */
async function askForHelp(now: Now): Promise<void> {
  const { trail, stage } = now;
  const ask = async (name: PlayerName, body: object) => {
    const player = await stage.playerAs(name);
    const { ticket } = await player<{ ticket: { id: string } }>(
      "POST",
      `/v1/events/${trail.eventId}/tickets`,
      body,
    );
    return ticket.id;
  };
  const workshop = await ask("Noura", {
    kind: "question",
    text: "هل يمكنني إحضار أختي معي إلى ورشة الفوانيس؟",
  });
  const account = await ask("Saud_99", {
    kind: "problem",
    text: "My streak shows one day, but I played on both days.",
  });
  await ask("Noura", { kind: "prize", text: "متى يفتح مكتب الجوائز غدًا؟" });
  await ask("Layan", {
    kind: "problem",
    questId: trail.quests.passport,
    text: "The stamp at the pottery corner does not scan.",
  });
  await ask("Nasser77", {
    kind: "question",
    text: "Is the parade route easy for a wheelchair?",
  });
  const { by, url } = await teamOf(now, "editor");
  await by("POST", `${url}/tickets/${workshop}/answer`, {
    reply:
      "نعم، يسعدنا حضورها. المقاعد متاحة من الجدول، ونلقاكما عند جناح الحرف. / Yes, she is welcome. Seats are open in the agenda.",
  });
  await by("POST", `${url}/tickets/${account}/escalate`, {
    note: "Two plays on two days, but the streak card shows 1. Please check.",
  });
}

/** Two awards by hand: one from the dashboard, one from the guide's phone. */
async function awardByHand(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "owner");
  await by("POST", `${url}/players/${enrollmentOf(now, "Omar_Q")}/awards`, {
    points: 20,
    reason: "Carried the lanterns for the parade crew",
  });
  const guide = await now.stage.playerAs("Fahad");
  await guide("POST", "/v1/operator/award", {
    eventId: now.trail.eventId,
    enrollmentId: enrollmentOf(now, "Layan"),
    points: 15,
    reason: "Helped a lost child find their family",
  });
}

/** Noura's own evening: a pin waiting at the desk, a workshop seat, and a tour she saves for. */
async function nouraPlans(now: Now): Promise<void> {
  const { rewards, sessions, eventId } = now.trail;
  const noura = await now.stage.playerAs("Noura");
  await noura("POST", `/v1/rewards/${rewards.pin}/reserve`, {});
  await noura("POST", `/v1/events/${eventId}/sessions/${sessions.lantern}/register`, {});
  await noura("PUT", `/v1/events/${eventId}/goal`, { rewardId: rewards.seats });
  for (const name of ["Hessa", "Layan"] as const) {
    const player = await now.stage.playerAs(name);
    await player("POST", `/v1/rewards/${rewards.wallpaper}/reserve`, {});
  }
}

/**
 * A goal the whole trail works on. The route only starts one from now on; this one started with the event, so its two
 * reached steps are the oldest news anyone has.
 */
async function setGoals(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "owner");
  const { clock, owner } = now.stage;
  const { goal } = await by<{ goal: { id: string } }>("POST", `${url}/community-goals`, {
    title: t("Light 150 lanterns together", "نضيء 150 فانوسًا معًا"),
    measure: "completions",
    target: 150,
    startsAt: clock.ahead(1).toISOString(),
    endsAt: clock.at(1, "23:30").toISOString(),
    paidTo: "contributors",
    reward: { kind: "points", points: 25 },
    milestones: [
      {
        threshold: 50,
        reward: {
          kind: "moment",
          moment: t("50 lanterns are lit. The wadi glows!", "أُضيء 50 فانوسًا. الوادي يتلألأ!"),
        },
      },
      {
        threshold: 100,
        reward: {
          kind: "moment",
          moment: t("100 lanterns! Look up at the gate.", "100 فانوس! انظروا إلى البوابة."),
        },
      },
    ],
  });
  // The trail's last half hour: the big screen counts down to it, shows the goal's last push, then the winners.
  await by("PUT", `${url}/finale`, {
    startsAt: clock.at(1, "23:00").toISOString(),
    goalId: goal.id,
  });
  await owner.query("UPDATE community_goal SET starts_at = $2 WHERE id = $1", [
    goal.id,
    clock.at(-1, "16:00"),
  ]);
  await countGoals(owner);
  await deliverMessages(owner);
}

async function giveSouvenirs(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "owner");
  const wanted = [
    {
      kind: "frame",
      name: t("Lantern Trail frame", "إطار درب الفوانيس"),
      visualKey: "frame-05",
      audience: "joined",
    },
    {
      kind: "title",
      name: t("Keeper of the Gate", "حارس البوابة"),
      visualKey: null,
      audience: "category",
      categoryId: now.trail.stages.gate,
    },
    {
      kind: "frame",
      name: t("Golden lantern frame", "إطار الفانوس الذهبي"),
      visualKey: "frame-11",
      audience: "rank",
      rankFrom: 1,
      rankTo: 3,
    },
  ];
  for (const souvenir of wanted) await by("POST", `${url}/souvenirs`, souvenir);
  await giveOutSouvenirs(by, url);
}

/** The team's three sets of edits: one waiting to be applied in full, one half done, one still open. */
async function draftChanges(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "editor");
  const { quests, rewards, stages } = now.trail;
  const sets = [
    [
      {
        op: "edit",
        target: "quest",
        targetId: quests.palms,
        body: {
          description: t(
            "Follow the seventh lantern past the wadi bridge, then look up.",
            "اتبع الفانوس السابع بعد جسر الوادي ثم انظر إلى الأعلى.",
          ),
        },
      },
      { op: "edit", target: "reward", targetId: rewards.dates, body: { stock: 12 } },
    ],
    [
      {
        op: "add",
        target: "quest",
        body: {
          categoryId: stages.souk,
          type: "enter_code",
          title: t("The weaver’s riddle", "لغز النسّاجة"),
          description: t(
            "Ask the weaver for the word on her loom.",
            "اسأل النسّاجة عن الكلمة المكتوبة على نولها.",
          ),
          points: 25,
          visible: false,
          config: { code: "SADU" },
        },
      },
    ],
    [
      { op: "edit", target: "reward", targetId: rewards.tote, body: { price: 70 } },
      { op: "edit", target: "quest", targetId: quests.share, body: { points: 25 } },
    ],
  ];
  for (const items of sets) await by("POST", `${url}/change-sets`, { items });
}

/** Two bulletins through the route: one going out now, one for tomorrow. */
async function announce(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "editor");
  const { clock } = now.stage;
  await by("POST", `${url}/announcements`, {
    titleAr: "الموكب ينطلق اليوم",
    titleEn: "The parade is today",
    bodyAr: "نلتقي عند بوابة الفوانيس قبل الموكب بربع ساعة. أحضر فانوسك الورقي.",
    bodyEn: "Meet at the lantern gate 15 minutes before the parade. Bring your paper lantern.",
    sendAt: null,
  });
  await by("POST", `${url}/announcements`, {
    titleAr: "الختام الليلة",
    titleEn: "Closing night is tonight",
    bodyAr: "نعلن الفائزين الساعة 23:30 عند البوابة. لا تفوّت اللحظة.",
    bodyEn: "We name the winners at 23:30 by the gate. Don't miss it.",
    sendAt: clock.at(1, "12:00").toISOString(),
  });
}

const pastNews = (clock: Clock): readonly PastNews[] => [
  {
    at: clock.at(-1, "16:05"),
    title: t("Welcome to the trail", "أهلًا بكم في الدرب"),
    body: t(
      "The lantern gate is open. Your first quest is waiting under the big lantern.",
      "فُتحت بوابة الفوانيس. مهمتك الأولى بانتظارك أسفل الفانوس الكبير.",
    ),
  },
  {
    at: clock.at(-1, "20:40"),
    title: t("Drums by the fire", "إيقاعات حول النار"),
    body: t(
      "The drums start at 21:30 by the falcon tent. Take a warm drink with you.",
      "تبدأ الإيقاعات الساعة 21:30 عند خيمة الصقور. خذ معك مشروبًا دافئًا.",
    ),
  },
];

/** A screen of each kind shows its code: the owner takes the stage's in the dashboard, Fahad the two at the gate in the app. */
async function pairScreens(now: Now): Promise<void> {
  const team = await teamOf(now, "owner");
  const guide = {
    by: await now.stage.playerAs("Fahad"),
    url: `/v1/operator/events/${now.trail.eventId}`,
  };
  const { gate } = now.trail.quests;
  const screens = [
    { from: team, kind: "screen", questId: null, label: "Main stage · المسرح" },
    { from: guide, kind: "station", questId: gate, label: "Lantern gate · البوابة" },
    { from: guide, kind: "kiosk", questId: gate, label: "Welcome kiosk · كشك الاستقبال" },
  ];
  for (const { from, ...device } of screens) {
    const { code, page } = await now.stage.openPairing(device.kind);
    await from.by("POST", `${from.url}/devices`, { code, ...device });
    await page("POST", "/v1/device/activate", {});
  }
}

/** Fahad is on duty and briefed; two more guides have a code to scan, and one an email to open. */
async function briefGuides(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "owner");
  const invites = [
    { kind: "batch", label: "Gate guide · مرشد البوابة", count: 2, preset: "scanner" },
    { kind: "email", email: "guide@lantern.test", preset: "prize_desk", lang: "ar" },
  ];
  for (const invite of invites) await by("POST", `${url}/operators/invites`, invite);
  await by("POST", `${url}/operators/briefing`, {
    titleAr: "قبل الموكب",
    titleEn: "Before the parade",
    bodyAr: "كن عند البوابة قبل الموكب بنصف ساعة، ومعك الجوال مشحونًا.",
    bodyEn: "Be at the gate half an hour before the parade, with a charged phone.",
  });
}

const CHEERS = [
  ["Rakan", "fire"],
  ["Dana_K", "heart"],
  ["LamaS", "applause"],
  ["Hessa", "star"],
  ["Jood", "party"],
  ["Shahad", "heart"],
] as const;

/** The last thing before the world opens: cheers and double points in the souk, which would change the plays above. */
async function raiseTheMood(now: Now): Promise<void> {
  const { by, url } = await teamOf(now, "owner");
  await by("POST", `${url}/cheers/start`, { minutes: 30 });
  for (const [name, reaction] of CHEERS) {
    const player = await now.stage.playerAs(name);
    await player("POST", `/v1/events/${now.trail.eventId}/cheers`, { reaction });
  }
  await by("POST", `${url}/boosts`, {
    categoryId: now.trail.stages.souk,
    startsAt: null,
    minutes: 480,
  });
  await by("POST", `${url}/boosts`, {
    categoryId: now.trail.stages.gate,
    startsAt: now.stage.clock.at(1, "18:00").toISOString(),
    minutes: 60,
  });
}

export async function runTrailNow(
  stage: Stage,
  trail: Trail,
  members: TrailMembers,
): Promise<void> {
  const now: Now = { stage, trail, members };
  await closeTunePoll(now);
  await writePastNews(stage, trail, pastNews(stage.clock));
  await setGoals(now);
  await Promise.all([tellPlayers(now), workBehindTheScenes(now)]);
  await raiseTheMood(now);
}

/** Everything that puts a notice in someone's center, one after the other: that is their order there. */
async function tellPlayers(now: Now): Promise<void> {
  await openSkyPoll(now);
  await launchFalcon(now);
  await showPhotos(now);
  await askForHelp(now);
  await announce(now);
  await briefGuides(now);
}

async function workBehindTheScenes(now: Now): Promise<void> {
  await awardByHand(now);
  await nouraPlans(now);
  await giveSouvenirs(now);
  await draftChanges(now);
  await pairScreens(now);
}
