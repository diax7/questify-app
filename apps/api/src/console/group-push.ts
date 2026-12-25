import {
  groupPushPreviewSchema,
  groupPushViewSchema,
  type GroupPushBody,
  type GroupPushPreview,
  type GroupPushView,
} from "@questify/shared";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { door, type Admin } from "#src/console/doors";

async function answerOf(client: PoolClient, sql: string, values: unknown[] = []): Promise<unknown> {
  const { rows } = await client.query<{ r: unknown }>(sql, values);
  return rows[0]?.r;
}

/**
 * Who a send would reach, before it is sent (migration 0138, `admin_group_push_preview`): the event named by a join code
 * with its status, or the count of opted-in players not yet told this week. Read only; the database checks the admin
 * and the whole draft again.
 */
export function previewGroupPush(
  pool: Pool,
  admin: Admin,
  body: GroupPushBody,
): Promise<GroupPushPreview> {
  return door(pool, admin, async (client) =>
    groupPushPreviewSchema.parse(
      await answerOf(client, "SELECT admin_group_push_preview($1) AS r", [body]),
    ),
  );
}

const lastPushes = async (client: PoolClient): Promise<GroupPushView[]> =>
  z.array(groupPushViewSchema).parse(await answerOf(client, "SELECT admin_group_push_list() AS r"));

/** The same words to the same people this soon after a push are that push sent again, not another one. */
const REPEAT_MS = 2 * 60_000;

type People = { joinCode: string } | { cityId: string | null; interests: readonly string[] };

/** What makes two pushes the same one: whom they go to and what they say. */
function contentOf(people: People, { title, body }: Pick<GroupPushView, "title" | "body">): string {
  const to =
    "joinCode" in people
      ? people.joinCode.toLowerCase()
      : [people.cityId, people.interests.toSorted()];
  return JSON.stringify([to, title.ar, title.en, body.ar, body.en]);
}

/**
 * Sends the push (`admin_group_push_send`): the database refuses a draft that breaks a rule, an audience of nobody and
 * the 21st send in an hour, writes the record and audits it. An event's push is one notice the push store fans out; a
 * promotional push is written a page of players at a time by the push worker.
 *
 * An admin whose answer was lost on its way sends again, under another key, so a repeat is known by its content: it
 * answers with the push already sent. The send's own lock is taken first, so two at the same moment see each other.
 */
export function sendGroupPush(
  pool: Pool,
  admin: Admin,
  { body, requestId }: Readonly<{ body: GroupPushBody; requestId: string }>,
): Promise<GroupPushView> {
  return door(pool, admin, async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('group_push_send', 0))");
    const wanted = contentOf(body.audience, body);
    const since = Date.now() - REPEAT_MS;
    const sent = (await lastPushes(client)).find(
      (push) =>
        Date.parse(push.createdAt) > since && contentOf(push.event ?? push, push) === wanted,
    );
    return (
      sent ??
      groupPushViewSchema.parse(
        await answerOf(client, "SELECT admin_group_push_send($1, $2) AS r", [body, requestId]),
      )
    );
  });
}

/** The last 50 sends, newest first, with how far each has got. */
export const listGroupPushes = (pool: Pool, admin: Admin): Promise<GroupPushView[]> =>
  door(pool, admin, lastPushes);
