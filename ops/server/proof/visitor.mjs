// People, for the proof of our own server's kit: they reach Questify only the way real ones do, over HTTPS by name through
// the door, with the proof's certificate company as the only one they trust. Codes and links come from the pretended
// providers' inbox (world.mjs). The event they play is the demo's (scripts/demo), made-up data only.
import { createCipheriv } from "node:crypto";
import dns from "node:dns";
import { readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

/** The demo (scripts/demo) already knows how to talk to the API and what a whole event holds. */
export const demoPart = (name) =>
  import(new URL(`../../../scripts/demo/lib/${name}`, import.meta.url).href);
const { createApi } = await demoPart("http.mjs");

export const FOLDER = process.env.PROOF_FOLDER;
const PORT = process.env.PROOF_PORT ?? "8443";
/** The address the names lead to: this machine. A public one makes the visitors come from outside. */
const ADDRESS = process.env.PROOF_ADDRESS ?? "127.0.0.1";
const origin = (name) => new URL(`https://${name}.example.test:${PORT}`).origin;
export const [WEB, CONSOLE, API] = [origin("play"), origin("console"), origin("api")];

const realLookup = dns.lookup;
dns.lookup = (name, options, done) => {
  const [settings, answer] = typeof options === "function" ? [{}, options] : [options, done];
  if (!name.endsWith(".example.test")) return realLookup(name, settings, answer);
  const family = ADDRESS.includes(":") ? 6 : 4;
  return settings.all
    ? answer(null, [{ address: ADDRESS, family }])
    : answer(null, ADDRESS, family);
};

// Every visitor claims to come from somewhere else. The door has to write down where they really come from.
const reallyFetch = globalThis.fetch;
globalThis.fetch = (url, { headers, ...rest } = {}) =>
  reallyFetch(url, { ...rest, headers: { ...headers, "x-forwarded-for": "203.0.113.9" } });

// An API that has too much to do says "busy", and nothing was done. Then people try again with the same key, as the app does; how
// often that was is said at the end.
let busy = 0;
process.on("exit", () => {
  if (busy) process.stdout.write(`(The API said "busy" ${busy} times, and they tried again.)\n`);
});
async function patiently(ask) {
  const key = { "idempotency-key": crypto.randomUUID() };
  for (let left = 15; ; left -= 1) {
    try {
      return await ask(key);
    } catch (error) {
      if (error.code !== "busy" || left === 0) throw error;
      busy += 1;
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}
const people = (api) => ({
  ...api,
  call: (method, path, { headers, ...options } = {}) =>
    patiently((key) => api.call(method, path, { ...options, headers: { ...key, ...headers } })),
});

/** The dashboard's calls go to the website, which passes them to the API; the phone app's go to the API itself. */
export const website = people(createApi({ api: WEB, origin: WEB }));
export const staffConsole = people(createApi({ api: CONSOLE, origin: CONSOLE }));
export const phone = people(createApi({ api: API, origin: WEB }));

const inbox = () =>
  readFileSync(`${FOLDER}/world/inbox.jsonl`, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

/** Waits for the newest message to somebody that fits, and answers what the pattern catches in it. */
export async function letter(kind, to, pattern, since, seconds = 60) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const found = inbox()
      .filter((one) => one.kind === kind && one.to.includes(to) && Date.parse(one.at) >= since)
      .map((one) => pattern.exec(`${one.subject ?? ""}\n${one.text}`)?.[1])
      .findLast(Boolean);
    if (found) return found;
    if (Date.now() > end) throw new Error(`No ${kind} to ${to} arrived within ${seconds} seconds.`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

const CODE = /\b(\d{6})\b/;
export const NOTES = `${FOLDER}/world/people.json`;
export const notes = () => {
  try {
    return JSON.parse(readFileSync(NOTES, "utf8"));
  } catch {
    return {};
  }
};
export const remember = (facts) =>
  writeFileSync(NOTES, `${JSON.stringify({ ...notes(), ...facts }, null, 2)}\n`);

/** A staff member signs in: password, then the code from the mail. Answers the session. */
export async function staffSignsIn(api, email, password) {
  const since = Date.now() - 1000;
  const { body } = await api.call("POST", "/v1/staff/auth/password", { body: { email, password } });
  const code = await letter("mail", email, CODE, since);
  const { cookie } = await api.call("POST", "/v1/staff/auth/code", {
    body: { challengeToken: body.challengeToken, code },
  });
  return cookie;
}

/** The version of a legal document that is in force now. */
const versionOf = async (id) =>
  (await phone.call("GET", "/v1/legal")).body.documents.find((one) => one.document === id).version;

/** A player signs in on the phone with a code by SMS, making the account the first time. */
export async function playerSignsIn(number, username) {
  const since = Date.now() - 1000;
  const accept = {
    terms: await versionOf("terms_of_use"),
    privacy: await versionOf("privacy_policy"),
  };
  const asked = await phone.call("POST", "/v1/auth/code", {
    body: { channel: "phone", value: number, accept },
    expect: [202],
  });
  const code = await letter("sms", number.replace("+", ""), CODE, since);
  const { body } = await phone.call("POST", "/v1/auth/verify", {
    body: { challengeToken: asked.body.challengeToken, code },
  });
  if (body.accessToken) return body;
  const made = await phone.call("POST", "/v1/auth/signup", {
    body: { signupToken: body.signupToken, username, birthYear: 1995, avatar: "falcon" },
  });
  return made.body;
}

/** Opens an event's card; whoever joins says which version of it they saw. */
export const versionOfCard = async (joinCode) =>
  (await phone.call("GET", `/v1/public/events/${joinCode}`)).body.card.version;

/** A player joins the event; whoever joined before stays in it. */
export async function playerJoins(token, { joinCode }) {
  const cardVersion = await versionOfCard(joinCode);
  await phone.call("POST", "/v1/join", { token, body: { joinCode, via: "code", cardVersion } });
}

/** A player joins the event and scans the welcome desk's code. */
export async function playerPlays(token, event) {
  await playerJoins(token, event);
  await phone.call("POST", `/v1/quests/${event.welcome.questId}/complete`, {
    token,
    body: { proof: { type: "qr", code: event.welcome.token } },
  });
}

const fourBytes = (value) => {
  const four = Buffer.alloc(4);
  four.writeUInt32BE(value);
  return four;
};
/** What the players "photograph": coloured noise, always the same, as a PNG. No format makes it much smaller. */
export const PICTURE = (() => {
  const [width, height] = [640, 360];
  const row = width * 3 + 1;
  const dots = createCipheriv("aes-128-ctr", Buffer.alloc(16), Buffer.alloc(16)).update(
    Buffer.alloc(row * height),
  );
  // Every row begins with the filter it uses: none.
  for (let at = 0; at < dots.length; at += row) dots[at] = 0;
  const part = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    return Buffer.concat([fourBytes(data.length), body, fourBytes(crc32(body))]);
  };
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    // Eight bits for each of red, green and blue.
    part(
      "IHDR",
      Buffer.concat([fourBytes(width), fourBytes(height), Buffer.from([8, 2, 0, 0, 0])]),
    ),
    part("IDAT", deflateSync(dots)),
    part("IEND", Buffer.alloc(0)),
  ]);
})();
/** Player number so-and-so has this phone, and this name. */
export const numberOf = (one) => `+96650${String(1_000_000 + Number(one)).slice(-7)}`;
export const nameOf = (one) => `proof_player_${one}`;

/** What a player does before the first picture; again changes nothing. Answers what was accepted. */
export async function acceptGuidelines(token) {
  const body = { guidelines: await versionOf("community_guidelines") };
  await phone.call("POST", "/v1/me/acceptances", { token, body });
  return body;
}

/** A player accepts the guidelines and sends a picture in. */
export async function playerSendsPhoto(token, questId, photo) {
  await acceptGuidelines(token);
  const { photoId } = await patiently(async (key) => {
    const response = await fetch(`${API}/v1/quests/${questId}/photo`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "image/png", ...key },
      body: photo,
    });
    const said = await response.json().catch(() => ({}));
    if (response.status === 201) return said;
    throw Object.assign(new Error(`The picture was answered ${response.status}.`), {
      code: said.code,
    });
  });
  await phone.call("POST", `/v1/quests/${questId}/submit`, { token, body: { photoId } });
}

/** A player erases the account for good, with a code by SMS. */
export async function playerLeavesForGood(number) {
  const since = Date.now() - 1000;
  const asked = await phone.call("POST", "/v1/deletion/code", {
    body: { channel: "phone", value: number },
    expect: [202],
  });
  const code = await letter("sms", number.replace("+", ""), CODE, since);
  const { body } = await phone.call("POST", "/v1/deletion/verify", {
    body: { challengeToken: asked.body.challengeToken, code },
  });
  await phone.call("POST", "/v1/deletion/confirm", {
    body: { deletionToken: body.deletionToken, forfeit: true },
    expect: [200, 204],
  });
}
