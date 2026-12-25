import { expect, type APIRequestContext } from "@playwright/test";
import { API_ORIGIN, CONTROL_PORT } from "#e2e/paths.ts";

/** What a player writes to the event's team, as the app sends it. */
export type Asked = Readonly<{ kind: string; text: string; reportedUsername?: string }>;

/** A new player of the event, with a token of their own, who sends these requests through the API. */
export async function asksAs(
  request: APIRequestContext,
  eventId: string,
  username: string,
  asked: readonly Asked[],
): Promise<void> {
  const made = await request.post(`http://127.0.0.1:${CONTROL_PORT}/player-token`, {
    data: { eventId, usernames: [username] },
  });
  const { token } = (await made.json()) as { token: string };
  for (const body of asked) {
    const answer = await request.post(`${API_ORIGIN}/v1/events/${eventId}/tickets`, {
      headers: { authorization: `Bearer ${token}`, "idempotency-key": crypto.randomUUID() },
      data: body,
    });
    expect(answer.status(), await answer.text()).toBe(201);
  }
}
