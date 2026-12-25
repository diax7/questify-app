import { router } from "expo-router";
import { api } from "#src/api/app-session.ts";
import type { DeskInfo } from "#src/operator/desk.ts";
import { fetchDesk } from "#src/operator/operator-api.ts";
import { useAbility, useOperator } from "#src/operator/OperatorContext.tsx";
import { useRead, type Read } from "#src/questify/use-read.ts";

/** The prize desk as it is now: its place, its hours, and how a handover is confirmed (FR-1716). */
export function useDesk(): Read<DeskInfo> {
  const { eventId, removed } = useOperator();
  const allowed = useAbility()("hand_over");
  return useRead(async () => {
    if (!allowed) return null;
    const answer = await fetchDesk(api.session, eventId);
    if (answer.kind === "removed") removed();
    if (answer.kind === "signed_out") router.replace("/home");
    return answer.kind === "desk" ? answer.desk : null;
  }, [eventId, allowed]);
}
