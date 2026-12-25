import { readEventInvitation, type PublicPrize, type PublicReward } from "@questify/shared";
import type { Session } from "#src/api/session.ts";

/** What an event has to win (R4): the prizes of its ranking, then the first of its rewards. */
export type Winnings = Readonly<{
  prizes: readonly PublicPrize[];
  rewards: readonly PublicReward[];
}>;

const REWARDS_SHOWN = 6;

/** Reads it from the event's public card; null when that has no answer. */
export async function fetchWinnings(
  session: Pick<Session, "request">,
  code: string,
): Promise<Winnings | null> {
  const answer = await session.request({
    method: "GET",
    path: `/v1/public/events/${encodeURIComponent(code)}`,
  });
  if (answer.kind !== "ok") return null;
  const body = answer.body as { event?: unknown } | null;
  const { prizes, rewards } = readEventInvitation(body?.event);
  return {
    prizes: [...prizes].sort((a, b) => a.rankFrom - b.rankFrom),
    rewards: rewards.slice(0, REWARDS_SHOWN),
  };
}
