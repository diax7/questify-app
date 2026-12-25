import { accountBackSchema, type AccountBack } from "@questify/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { Deferred } from "#src/auth/deferred";
import { accountLinkInvalid, contactInUse } from "#src/auth/http-errors";
import { hashToken } from "#src/auth/keys";
import { PERSONAL_LINKS_PER_ADDRESS } from "#src/auth/limits";
import { addressBucket } from "#src/auth/normalize";
import { parse } from "#src/auth/request";
import { say } from "#src/auth/sign-in";
import { BUCKETS } from "#src/auth/throttle";
import { withConnection } from "#src/db/connection";
import { withRequestContext } from "#src/db/context";
import { onlyRow } from "#src/db/rows";
import { holdBack } from "#src/devices/limits";
import { sendContactNotice } from "#src/players/contact-notices";
import { askerOf } from "#src/players/routes";
import type { Asker, Lang, PlayerSignInDeps } from "#src/players/sign-in";
import { clearContactLimits, type Channel } from "#src/players/sign-in-limits";

export type ContactReturnDeps = PlayerSignInDeps & Readonly<{ deferred: Deferred }>;

/** Links that open nothing, per address. A person's own link always opens, whatever others sent on their Wi-Fi. */
const UNKNOWN_LINKS = {
  bucket: BUCKETS.accountBackAddress,
  ...PERSONAL_LINKS_PER_ADDRESS,
} as const;

const TOKEN = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const viewBody = z.strictObject({ token: TOKEN });
const confirmBody = z.strictObject({ token: TOKEN, lang: z.enum(["ar", "en"]).default("ar") });

/** A row of `contact_return_confirm` (migration 0243): only a returned one names contacts. */
type Confirmed =
  | Readonly<{ outcome: "returned"; channel: Channel; contact: string; others: string[] }>
  | Readonly<{ outcome: "done" | "taken" | "closed" }>;

const tokenHash = (token: string): Buffer => Buffer.from(hashToken(token), "hex");

/** The person is nobody yet: the link's token is the whole proof. */
const asNobody = <T>(deps: ContactReturnDeps, work: (client: PoolClient) => Promise<T>) =>
  withConnection(deps.pool, (client) => withRequestContext(client, {}, () => work(client)));

/** What the link opens; undefined for one that is unknown, over or closed. */
function readLink(deps: ContactReturnDeps, token: string): Promise<AccountBack | undefined> {
  return asNobody(deps, async (client) => {
    const { rows } = await client.query(
      "SELECT state, channel, masked AS contact FROM contact_return_view($1)",
      [tokenHash(token)],
    );
    return rows[0] === undefined ? undefined : accountBackSchema.parse(rows[0]);
  });
}

/**
 * Gives the contact back (ADR-859). The person signs in with it next, so what was counted for it is cleared with the
 * change; the contacts that left, and one that stayed, are told once the answer has gone. These notices take nothing
 * from the platform's send budget, so a spent one never keeps a return quiet; support's own limits bound them.
 */
async function confirmReturn(
  deps: ContactReturnDeps,
  input: Readonly<{ token: string; lang: Lang; requestId: string }>,
  asker: Asker,
): Promise<Confirmed["outcome"]> {
  const answer = await asNobody(deps, async (client) => {
    const { rows } = await client.query<Confirmed>(
      "SELECT outcome, channel, contact, others FROM contact_return_confirm($1, $2)",
      [tokenHash(input.token), input.requestId],
    );
    const row = onlyRow(rows, "contact_return_confirm");
    if (row.outcome === "returned") {
      await clearContactLimits(client, deps.keys, [row.contact]);
    }
    return row;
  });
  if (answer.outcome === "returned") {
    say(deps, asker, "player.contact_returned", { channel: answer.channel });
    const change = { channel: answer.channel, kind: "returned", lang: input.lang } as const;
    for (const to of answer.others) {
      deps.deferred.defer(() => sendContactNotice(deps, asker, to, change));
    }
  }
  return answer.outcome;
}

/** @throws HttpError always: that the link no longer works, or `too_many_attempts` for an address that sent many. */
async function refuseLink(
  deps: ContactReturnDeps,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<never> {
  const key = deps.keys.addressKey(addressBucket(request.ip));
  await holdBack(deps.pool, [{ limit: UNKNOWN_LINKS, key }], true, reply, false, true);
  throw accountLinkInvalid();
}

/**
 * The page a person's link opens after support opened the way back to their account (ADR-859): what the link gives back,
 * and the one button that does it. Public: the token in the body is the proof, and looking changes nothing, so a mail
 * scanner that opens the link cannot use it up. Every answer is `no-store`.
 */
export function registerContactReturnRoutes(app: FastifyInstance, deps: ContactReturnDeps): void {
  const open = { config: { access: "public" }, bodyLimit: 512 } as const;

  app.post("/v1/account-back/view", open, async (request, reply) => {
    reply.header("cache-control", "no-store");
    const { token } = parse(viewBody, request.body);
    return (await readLink(deps, token)) ?? refuseLink(deps, request, reply);
  });

  app.post("/v1/account-back/confirm", open, async (request, reply) => {
    reply.header("cache-control", "no-store");
    const { token, lang } = parse(confirmBody, request.body);
    const outcome = await confirmReturn(
      deps,
      { token, lang, requestId: request.id },
      askerOf(request),
    );
    switch (outcome) {
      case "returned":
      case "done":
        return reply.code(204).send();
      case "taken":
        throw contactInUse();
      case "closed":
        return refuseLink(deps, request, reply);
    }
  });
}
