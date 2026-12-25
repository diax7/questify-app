// The join-door burst of a driver (ADR-851): a hall scans one code. Every guest comes from one client address, as phones
// on a venue's Wi-Fi do, opens the event's card and joins it. Split from driver.mjs so a test can run it with a client it
// controls.
import { performance } from "node:perf_hooks";
import { openStream } from "./schedule.mjs";
import { addCall, newCalls } from "./stats.mjs";

/** The venue's one address, outside the sign-in rush's 10.0.x.y, so neither burst spends the other's limits. */
export const VENUE_ADDRESS = "10.250.0.1";

/**
 * Whether guest `index` types a wrong code first: an even `share` (0 to 1) of all guests, the same ones on every run.
 *
 * @param {number} index from 0
 * @param {number} share
 */
export const mistypes = (index, share) =>
  Math.floor((index + 1) * share) > Math.floor(index * share);

/** A code of the right shape that names no event: the seeded events' codes start with LOAD. */
const wrongCodeOf = (/** @type {number} */ index) => `ZZ${String(index % 10_000).padStart(4, "0")}`;

/**
 * One guest: a wrong code first when they mistype, then the event's card, then the join with their own session and the
 * card they saw, as the app sends them. A guest without a session (a visitor on the web page) only opens the card.
 * Every latency is counted from the moment the guest was due, so the join's is the time from the scan to being in.
 *
 * @param {{ send: Function }} client
 * @param {{ code: string; tokens: readonly string[]; typos: number }} join
 * @param {{ card: ReturnType<typeof newCalls>; join: ReturnType<typeof newCalls>; wrong: ReturnType<typeof newCalls> }} calls
 * @param {number} index
 * @param {number} intendedMs
 */
export async function visit(client, join, calls, index, intendedMs) {
  const from = { "x-forwarded-for": VENUE_ADDRESS };
  const open = (/** @type {string} */ code) =>
    client.send("GET", `/v1/public/events/${code}`, from);
  const since = () => performance.now() - intendedMs;
  if (mistypes(index, join.typos)) {
    const wrong = await open(wrongCodeOf(index));
    addCall(calls.wrong, wrong.status, since());
  }
  const card = await open(join.code);
  addCall(calls.card, card.status, since());
  const token = join.tokens[index];
  if (card.status !== "200" || token === undefined) return;
  const shown = JSON.parse(card.body).card;
  const joined = await client.send(
    "POST",
    "/v1/join",
    { ...from, authorization: `Bearer ${token}` },
    {
      joinCode: join.code,
      via: "qr",
      cardVersion: shown.version,
      nameNotice: shown.nameNotice?.audience ?? null,
    },
  );
  addCall(calls.join, joined.status, since());
}

/**
 * The job's steps one after another, each `seconds` of guests at `ratePerSecond` on an open schedule, spread over the
 * API instances. No guest comes twice.
 */
export async function joinBurst(job, clients, result) {
  let first = 0;
  for (const step of job.join.steps) {
    const total = Math.round(step.ratePerSecond * step.seconds);
    const calls = { card: newCalls(), join: newCalls(), wrong: newCalls() };
    const measured = { ratePerSecond: step.ratePerSecond, guests: total, unsent: 0, ...calls };
    const before = first;
    await openStream(
      { ratePerSecond: step.ratePerSecond, total, maxInFlight: job.maxInFlight },
      (offset, intendedMs) => {
        const index = before + offset;
        return visit(clients[index % clients.length], job.join, calls, index, intendedMs);
      },
      () => {
        measured.unsent += 1;
      },
    );
    result.join.push(measured);
    first += total;
  }
}
