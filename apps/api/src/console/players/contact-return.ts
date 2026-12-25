import { PLAYER_NOTE_MAX, type Language } from "@questify/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { contactReturnEmail, contactReturnSmsText } from "#src/auth/email/contact-return-templates";
import type { EmailSender } from "#src/auth/email/sender";
import {
  accountIsBanned,
  contactChangeTooOld,
  contactLocked,
  contactNotKnown,
  contactPresent,
  contactUsedElsewhere,
  invalidRequest,
  linkNotSent,
  tooManyContactReturns,
  waitRefused,
} from "#src/auth/http-errors";
import { generateToken, type AuthKeys } from "#src/auth/keys";
import { callerOf, parse } from "#src/auth/request";
import { reasonOf as failureOf, say, type Caller } from "#src/auth/sign-in";
import { door, doorOn, type Admin } from "#src/console/doors";
import type { ActionReason } from "#src/console/players/doors";
import { CONSOLE_PLAYER_CHANGE_LIMIT, reasonOf } from "#src/console/players/routes";
import { throttled } from "#src/console/throttle";
import { withConnection } from "#src/db/connection";
import { onlyRow } from "#src/db/rows";
import { contactOf } from "#src/players/sign-in";
import {
  withSendBudget,
  type Channel,
  type Throttled,
  type Unavailable,
} from "#src/players/sign-in-limits";
import type { SmsSender } from "#src/players/sms";
import { refusalThrower } from "#src/refusal-table";

export type ConsoleContactReturnDeps = Readonly<{
  pool: Pool;
  keys: AuthKeys;
  sms: SmsSender;
  email: EmailSender;
  /** Where the link's page is: the public web address. */
  dashboardOrigin: string;
}>;

type Contact = Readonly<{ channel: Channel; value: string }>;

/** Why the way back was not opened (`admin_contact_return_open`, migration 0243). */
type NotOpened = "present" | "banned" | "locked" | "unknown" | "too_late" | "taken" | "too_many";
type Opening =
  | Readonly<{ outcome: "opened"; action_id: string }>
  | Readonly<{ outcome: NotOpened; action_id: null }>;

type Refused = Readonly<{ kind: NotOpened | "not_sent" }> | Throttled | Unavailable;
export type GiveBackResult = Readonly<{ kind: "sent"; actionId: string }> | Refused;

/**
 * The contact the player named, as the account would hold it: an email when it has an "@", else a Saudi mobile.
 *
 * @throws HttpError `invalid_request` for a text that is neither.
 */
export function namedContact(typed: string): Contact {
  const contact = contactOf(typed.includes("@") ? "email" : "phone", typed);
  if ("kind" in contact) {
    throw invalidRequest();
  }
  return contact;
}

/** Sends the link to the contact. False when it certainly did not go; an unknown outcome may still arrive. */
async function sendLink(
  deps: ConsoleContactReturnDeps,
  caller: Caller,
  message: Readonly<{ contact: Contact; token: string; lang: Language }>,
): Promise<boolean> {
  const { contact, token, lang } = message;
  const linkFor = (language: Language) =>
    `${deps.dashboardOrigin}/${language}/account-back#token=${token}`;
  if (contact.channel === "phone") {
    const result = await deps.sms.send({
      to: contact.value,
      text: contactReturnSmsText(linkFor(lang), lang),
    });
    if (result.kind === "refused") {
      say(deps, caller, "player.sms_refused", { gateway: deps.sms.name, reason: result.reason });
      return false;
    }
  } else {
    try {
      await deps.email.send({ to: contact.value, ...contactReturnEmail({ lang, linkFor }) });
    } catch (error) {
      say(deps, caller, "player.email_unavailable", { reason: failureOf(error) });
      return false;
    }
  }
  say(deps, caller, "player.contact_return_sent", { channel: contact.channel });
  return true;
}

/**
 * Opens the way back for an earlier contact of a player and sends that contact its link (ADR-859): one use, 24 hours.
 * Nothing changes on the account until the person confirms on the link's page, and nobody here ever sees the link. The
 * try is on the record whatever its outcome; one whose message did not go is closed again and does not count.
 */
export async function giveBackContact(
  deps: ConsoleContactReturnDeps,
  admin: Admin,
  input: ActionReason & Readonly<{ playerId: string; contact: Contact; lang: Language }>,
  caller: Caller,
): Promise<GiveBackResult> {
  const { contact, lang } = input;
  const { token, hash } = generateToken();
  const opened = await withConnection(deps.pool, (client) =>
    withSendBudget(
      { deps, asker: caller, client, channel: contact.channel },
      () =>
        doorOn(client, admin, async () => {
          const { rows } = await client.query<Opening>(
            `SELECT outcome, action_id
             FROM admin_contact_return_open($1, $2, $3, $4, decode($5, 'hex'), $6, $7, $8)`,
            [
              input.playerId,
              contact.channel,
              contact.value,
              deps.keys.deletionFingerprint(contact.value),
              hash,
              input.reasonCode,
              input.note,
              caller.requestId,
            ],
          );
          return onlyRow(rows, "admin_contact_return_open");
        }),
      (row) => row.outcome === "opened",
    ),
  );
  if ("kind" in opened) {
    return opened;
  }
  if (opened.outcome !== "opened") {
    return { kind: opened.outcome };
  }
  if (await sendLink(deps, caller, { contact, token, lang })) {
    return { kind: "sent", actionId: opened.action_id };
  }
  await door(deps.pool, admin, (client) =>
    client.query("SELECT admin_contact_return_unsent($1, $2)", [
      opened.action_id,
      caller.requestId,
    ]),
  );
  return { kind: "not_sent" };
}

const refuse = refusalThrower<Refused, [reply: FastifyReply]>({
  present: () => contactPresent(),
  banned: () => accountIsBanned(),
  locked: () => contactLocked(),
  unknown: () => contactNotKnown(),
  too_late: () => contactChangeTooOld(),
  taken: () => contactUsedElsewhere(),
  too_many: () => tooManyContactReturns(),
  not_sent: () => linkNotSent(),
  sms_unavailable: () => linkNotSent(),
  email_unavailable: () => linkNotSent(),
  throttled: (result, reply) => waitRefused(reply, result),
});

const playerParams = z.object({ playerId: z.uuid() });
const giveBackBody = z.strictObject({
  contact: z.string().min(1).max(254),
  reasonCode: z.string().max(32),
  note: z.string().max(PLAYER_NOTE_MAX * 4),
  /** The language of the message to the player. */
  lang: z.enum(["ar", "en"]),
});

/**
 * `POST /v1/admin/players/:playerId/give-back-contact` (ADR-859), inside the console scope: support's half of giving an
 * earlier phone number or email back. The answer is the action's id alone: never the link, and never a contact.
 */
export function registerConsoleContactReturnRoutes(
  scope: FastifyInstance,
  deps: ConsoleContactReturnDeps,
): void {
  scope.post(
    "/players/:playerId/give-back-contact",
    { config: { access: "admin", idempotent: true }, bodyLimit: 8192 },
    async (request, reply) => {
      const { playerId } = parse(playerParams, request.params);
      const { contact, lang, reasonCode, note } = parse(giveBackBody, request.body);
      const reason = reasonOf("give_back_contact", { reasonCode, note });
      const named = namedContact(contact);
      const who = await throttled(deps, request, reply, CONSOLE_PLAYER_CHANGE_LIMIT);
      const result = await giveBackContact(
        deps,
        who,
        { ...reason, playerId, contact: named, lang },
        callerOf(request),
      );
      if (result.kind === "sent") {
        return reply.code(202).send({ actionId: result.actionId });
      }
      return refuse(result, reply);
    },
  );
}
