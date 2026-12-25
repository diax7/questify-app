// Does over and over what visitors' phones and browsers do, and counts every answer that was not the right one:
// loop.mjs <seconds> <requests each second> [<number of the first of four players>]. With players, every tenth request writes something,
// and every eight seconds somebody begins to send a picture over a connection so slow that it takes 40 seconds. Prints one line of JSON at
// the end, or when it is told to stop. `pictures` counts those the API said it has: they must be there. `busy` counts how often the API
// itself said "busy, try again", because its database had too much to do; then they do so, like the app. `again` counts how often the door
// closed a connection nobody was using just as the next request left on it, which it does whenever it reads its settings; then they ask once
// more on a new one, as browsers and phones do by themselves for whatever only reads, and Node does not (`closed` says when that was). The
// writes ask once more too: in the app the player presses again, and the key is the same.
import { createHash } from "node:crypto";
import { connect } from "node:http2";
import {
  acceptGuidelines,
  API,
  CONSOLE,
  nameOf,
  notes,
  numberOf,
  PICTURE,
  playerJoins,
  playerSignsIn,
  WEB,
} from "./visitor.mjs";

const [seconds = "60", rate = "20", firstPlayer] = process.argv.slice(2);
const get = (url) => ({ url });
const VISITS = [
  get(`${API}/readyz`),
  get(`${API}/v1/config`),
  get(`${API}/v1/cities`),
  get(`${WEB}/en/sign-in`),
  get(`${WEB}/v1/config`),
  get(`${CONSOLE}/en/sign-in`),
];
const PIECES = 40;
const result = {
  asked: 0,
  wrote: 0,
  failed: 0,
  busy: 0,
  again: 0,
  slowestMs: 0,
  over2s: 0,
  failures: {},
  closed: {},
};
const kept = new Set();
const versions = new Map();

function note(list, moment, what) {
  const at = new Date(moment).toISOString().slice(11, 19);
  list[what] = [...(list[what] ?? []), at].slice(0, 5);
}

function failed(began, what) {
  result.failed += 1;
  note(result.failures, began, what);
}

/**
 * Tries again after "busy": nothing was done, and the key is the same. Only when it was the API that said so: its answers carry a number of
 * their own. The door says the very same words when the API is gone, and that is a failure.
 */
async function patiently(once) {
  for (let left = 3; ; left -= 1) {
    const answer = await once();
    const busy = answer.status === 503 && answer.text.includes('"code":"busy"');
    if (left === 0 || !busy || !answer.fromApi) return answer;
    result.busy += 1;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

/** Asks a second time, and no more, when the connection was closed before the answer began. All that is asked here may come twice. */
async function onceMore(url, init) {
  // A browser would wait longer still.
  const once = () => fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  try {
    return await once();
  } catch (error) {
    const code = error.cause?.code;
    if (!["UND_ERR_SOCKET", "ECONNRESET", "EPIPE"].includes(code)) throw error;
    result.again += 1;
    note(result.closed, Date.now(), `${new URL(url).pathname} ${code}`);
    return once();
  }
}

async function ask({ url, ...init }) {
  const began = Date.now();
  const path = new URL(url).pathname;
  result.asked += 1;
  if (init.method) result.wrote += 1;
  let failure;
  try {
    const { status } = await patiently(async () => {
      const response = await onceMore(url, init);
      const fromApi = response.headers.has("x-request-id");
      return { status: response.status, text: await response.text(), fromApi };
    });
    if (status !== 200) failure = `${path} answered ${status}`;
  } catch (error) {
    failure = `${path} ${error.cause?.code ?? error.name}`;
  }
  const took = Date.now() - began;
  result.slowestMs = Math.max(result.slowestMs, took);
  if (took > 2000) result.over2s += 1;
  if (failure) failed(began, failure);
}

/** One request over HTTP/2, as phones make it, whose body leaves in small pieces, one a second. */
const slowly = (path, headers, body) =>
  new Promise((resolve, reject) => {
    const session = connect(API);
    const request = session.request({ ":method": "POST", ":path": path, ...headers });
    let status;
    let fromApi = false;
    let text = "";
    let sent = 0;
    const piece = Math.ceil(body.length / PIECES);
    const sending = setInterval(() => {
      if (sent < body.length) request.write(body.subarray(sent, (sent += piece)));
      else request.end();
    }, 1000);
    const over = (settle, value) => {
      clearInterval(sending);
      session.destroy();
      settle(value);
    };
    session.on("error", (error) => over(reject, error));
    request.on("error", (error) => over(reject, error));
    request.setTimeout(150_000, () => over(reject, new Error("no answer")));
    request.on("response", (head) => {
      status = head[":status"];
      fromApi = head["x-request-id"] !== undefined;
    });
    request.setEncoding("utf8");
    request.on("data", (words) => (text += words));
    request.on("end", () => over(resolve, { status, text, fromApi }));
    request.on("close", () => over(reject, new Error("closed without an answer")));
  });

/** Sends one picture. The same player and turn always mean the same picture, as when a phone tries again. */
async function sendPicture({ number, token }, turn) {
  const began = Date.now();
  const hash = createHash("sha256").update(`${number} ${turn}`).digest("hex");
  const key = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  try {
    const headers = {
      authorization: `Bearer ${token}`,
      "content-type": "image/png",
      "content-length": PICTURE.length,
      "idempotency-key": key,
    };
    const { status, text } = await patiently(() =>
      slowly(`/v1/quests/${notes().event.photoQuestId}/photo`, headers, PICTURE),
    );
    if (status === 201) kept.add(JSON.parse(text).photoId);
    else failed(began, `a slow picture was answered ${status}`);
  } catch (error) {
    failed(began, `a slow picture: ${error.code ?? error.message}`);
  }
}

/** Which version answers, once a second: the moment of a switch. */
async function lookAtVersion() {
  const { release } = await fetch(`${API}/healthz`).then(
    (response) => response.json(),
    () => ({}),
  );
  if (release && !versions.has(release))
    versions.set(release, new Date().toISOString().slice(11, 19));
}

const players = [];
if (firstPlayer !== undefined) {
  for (let number = Number(firstPlayer); players.length < 4; number += 1) {
    const { accessToken: token } = await playerSignsIn(numberOf(number), nameOf(number));
    await playerJoins(token, notes().event);
    const accepted = await acceptGuidelines(token);
    players.push({ number, token, accepted });
  }
}
/** A write that may come twice without harm; it goes through the API into the database all the same. */
const write = ({ token, accepted }) => ({
  url: `${API}/v1/me/acceptances`,
  method: "POST",
  headers: {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
    "idempotency-key": crypto.randomUUID(),
  },
  body: JSON.stringify(accepted),
});

let end = Date.now() + Number(seconds) * 1000;
process.on("SIGTERM", () => (end = 0));
/** Everything that is on its way, and what it is. */
const running = new Map();
const start = (what, work) => {
  const one = work.finally(() => running.delete(one));
  running.set(one, what);
};
const looking = setInterval(lookAtVersion, 1000);
let nextPicture = Date.now();
let pictures = 0;
for (let turn = 0; Date.now() < end; turn += 1) {
  const player = players[Math.floor(turn / 10) % players.length];
  const visit = player && turn % 10 === 9 ? write(player) : VISITS[turn % VISITS.length];
  start(new URL(visit.url).pathname, ask(visit));
  if (players.length > 0 && Date.now() >= nextPicture) {
    // Five for each player, then the same ones again: more would wait for a submission (migration 0192).
    start(
      "a slow picture",
      sendPicture(players[pictures % players.length], Math.floor(pictures / 4) % 5),
    );
    pictures += 1;
    nextPicture += 8000;
  }
  await new Promise((resolve) => setTimeout(resolve, 1000 / Number(rate)));
}
clearInterval(looking);
// Every request has a limit of its own. But when a connection goes without a word, Node may forget the request with it, and with nothing left
// to wait for it would end this program before the last line. Whoever has no answer after all this time never got one.
await Promise.race([
  Promise.all(running.keys()),
  new Promise((resolve) => setTimeout(resolve, 400_000)),
]);
for (const what of running.values()) failed(Date.now(), `${what} was never answered`);
const facts = { ...result, slowPictures: pictures, pictures: kept.size };
process.stdout.write(
  `${JSON.stringify({ ...facts, versions: Object.fromEntries(versions) })}\n`,
  () => process.exit(),
);
