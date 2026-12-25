// What players cost the machine: cost.mjs <first> <last>. New players sign in, join, finish a quest and look around, one kind of
// work after the other, and each container's own processor clock is read before and after. Prints milliseconds of processor time per player
// for each kind: what the sizes in docs/SERVER.md are reckoned from. Run it on a quiet site; idle work is taken off.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { notes, phone, playerSignsIn, versionOfCard } from "./visitor.mjs";

const [first, last] = process.argv.slice(2).map(Number);
const PROJECT = process.env.QUESTIFY_PROJECT ?? "qx-ops";
const count = last - first + 1;

const containers = execFileSync(
  "docker",
  [
    "ps",
    "--no-trunc",
    "--filter",
    `label=com.docker.compose.project=${PROJECT}`,
    "--format",
    "{{.ID}} {{.Names}}",
  ],
  { encoding: "utf8" },
)
  .trim()
  .split("\n")
  .map((line) => line.split(" "));

/** Milliseconds each container has used the processors since it started. */
const clocks = () =>
  Object.fromEntries(
    containers.map(([id, name]) => {
      const text = readFileSync(`/sys/fs/cgroup/system.slice/docker-${id}.scope/cpu.stat`, "utf8");
      return [name.slice(PROJECT.length + 1, -2), Number(/usage_usec (\d+)/.exec(text)[1]) / 1000];
    }),
  );

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the containers used while `work` ran, each second. */
async function used(work) {
  const [before, began] = [clocks(), Date.now()];
  await work();
  const seconds = (Date.now() - began) / 1000;
  const after = clocks();
  return {
    seconds,
    ms: Object.fromEntries(Object.keys(before).map((name) => [name, after[name] - before[name]])),
  };
}

const idle = await used(() => wait(20_000));

/** Runs `work` for every player, eight at a time, and prints what one of them cost beyond the idle work. */
async function each(kind, players, work) {
  const left = [...players];
  const { seconds, ms } = await used(async () => {
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (let one = left.shift(); one !== undefined; one = left.shift()) await work(one);
      }),
    );
    await wait(1000);
  });
  const cost = Object.fromEntries(
    Object.entries(ms)
      .map(([name, value]) => [name, (value - (idle.ms[name] / idle.seconds) * seconds) / count])
      .filter(([, value]) => value >= 0.1)
      .map(([name, value]) => [name, Number(value.toFixed(1))]),
  );
  process.stdout.write(
    `${JSON.stringify({ kind, players: count, seconds: Math.round(seconds), msEach: cost })}\n`,
  );
}

const { joinCode, welcome } = notes().event;
const players = Array.from({ length: count }, (_, index) => ({ number: first + index }));
await each("sign in", players, async (player) => {
  const number = `+96650${String(1_000_000 + player.number).slice(-7)}`;
  player.token = (await playerSignsIn(number, `proof_player_${player.number}`)).accessToken;
});
await each("open the event and join", players, async ({ token }) => {
  const cardVersion = await versionOfCard(joinCode);
  await phone.call("POST", "/v1/join", { token, body: { joinCode, via: "code", cardVersion } });
});
await each("finish a quest", players, ({ token }) =>
  phone.call("POST", `/v1/quests/${welcome.questId}/complete`, {
    token,
    body: { proof: { type: "qr", code: welcome.token } },
  }),
);
// The four pages somebody who plays goes round: home, the quests, the ranking and the news.
await each("look at four pages", players, async ({ token }) => {
  const event = `/v1/events/${notes().event.id}`;
  for (const page of ["/home", "/quests", "/ranking", "/announcements"])
    await phone.call("GET", `${event}${page}`, { token });
});
// An open app asks what is live every ten seconds.
await each("have the event open for a minute", players, async ({ token }) => {
  for (let turn = 0; turn < 6; turn += 1)
    await phone.call("GET", `/v1/events/${notes().event.id}/live`, { token });
});
