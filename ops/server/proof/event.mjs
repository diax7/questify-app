// A made-up event with players, through the door: event.mjs build   makes the demo's event with everything in it;
// event.mjs players <first> <last> [photo]   lets players number first to last sign in by SMS code, join, scan and (with
// `photo`) send in a picture; event.mjs erase <number>   lets one of them erase the account for good.
import {
  demoPart,
  staffConsole,
  nameOf,
  notes,
  numberOf,
  phone,
  PICTURE,
  playerLeavesForGood,
  playerPlays,
  playerSendsPhoto,
  playerSignsIn,
  remember,
  website,
} from "./visitor.mjs";

const { acceptance } = await demoPart("auth.mjs");
const { buildDemo } = await demoPart("run.mjs");

const [step, first, last, extra] = process.argv.slice(2);
const say = (text) => process.stdout.write(`${text}\n`);

/** Staff pages answer on two names: the platform's own calls only on the console's. */
const staff = {
  ...website,
  call: (method, path, options) =>
    (path.startsWith("/v1/admin/") ? staffConsole : website).call(method, path, options),
};

/** The demo's own quests take text only; this one takes a picture, so that the second database holds something too. */
const PHOTO_QUEST = {
  type: "submission",
  title: { en: "Show us the hall", ar: "أرنا القاعة" },
  description: { en: "Send a picture.", ar: "أرسل صورة." },
  points: 5,
  config: { accepts: ["photo"], autoApprove: true, resubmit: false },
};

async function photoQuest(demo) {
  const base = `/v1/organizers/${demo.organizerId}/events/${demo.eventId}`;
  const cookie = notes().owner.cookie;
  const { categories } = (await website.call("GET", `${base}/quests`, { cookie })).body;
  const there = categories
    .flatMap((one) => one.quests ?? [])
    .find((one) => one.title.en === PHOTO_QUEST.title.en);
  if (there) return there.id;
  const body = { categoryId: categories[0].id, ...PHOTO_QUEST };
  return (await website.call("POST", `${base}/quests`, { cookie, body })).body.quest.id;
}

/** The demo's event begins two minutes after it is made, and nobody can play it before. */
async function untilLive(joinCode) {
  const end = Date.now() + 240_000;
  for (;;) {
    const { event } = (await phone.call("GET", `/v1/public/events/${joinCode}`)).body;
    if (event.statusNow === "live") return;
    if (Date.now() > end) throw new Error("The event did not begin within four minutes.");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

async function build() {
  const { cookie, consoleCookie } = notes().owner;
  const demo = await buildDemo({
    api: staff,
    ownerCookie: cookie,
    adminCookie: consoleCookie,
    accept: await acceptance(website, "organizer"),
  });
  const welcome = demo.codes.codes.find(
    (one) => one.stepId === null && one.title.en === "Welcome desk",
  );
  remember({
    event: {
      id: demo.eventId,
      joinCode: demo.joinCode,
      welcome: {
        questId: welcome.questId,
        token: welcome.url.slice(welcome.url.indexOf("/q/") + 3),
      },
      photoQuestId: await photoQuest(demo),
    },
  });
  for (const line of demo.log) say(`- ${line}`);
  await untilLive(demo.joinCode);
  say(`The event ${demo.joinCode} is live.`);
}

async function player(one, photo) {
  const { accessToken } = await playerSignsIn(numberOf(one), nameOf(one));
  const { event } = notes();
  await playerPlays(accessToken, event);
  if (photo) await playerSendsPhoto(accessToken, event.photoQuestId, photo);
}

if (step === "build") await build();
if (step === "players") {
  // A part of the proof that is run again goes on with whoever has not played yet.
  const played = new Set(notes().played);
  const wanted = Array.from(
    { length: last - first + 1 },
    (_, index) => Number(first) + index,
  ).filter((one) => !played.has(one));
  const earlier = last - first + 1 - wanted.length;
  const photo = extra === "photo" ? PICTURE : undefined;
  // Five phones at a time.
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let one = wanted.shift(); one !== undefined; one = wanted.shift()) {
        await player(one, photo);
        remember({ played: [...played.add(one)] });
      }
    }),
  );
  say(
    `Players ${first} to ${last} played${photo ? " and sent a picture" : ""}${earlier ? `, ${earlier} of them earlier` : ""}.`,
  );
}
if (step === "erase") {
  await playerLeavesForGood(numberOf(first));
  say(`Player ${first} erased the account.`);
}
