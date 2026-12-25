import { api } from "#src/api/app-session.ts";
import { useI18n } from "#src/i18n/provider.tsx";
import { useOperator } from "#src/operator/OperatorContext.tsx";
import { fetchDoorSessions, type DoorSession } from "#src/operator/session-door.ts";
import { useTrouble } from "#src/operator/use-answer.tsx";
import { useRead, type Read } from "#src/questify/use-read.ts";

/** The sessions whose door is open now, or in words why there is none for this operator. */
export type Doors = Readonly<{ off: string | null; sessions: readonly DoorSession[] }>;

const NONE: Doors = { off: null, sessions: [] };

/**
 * `atDoors` keeps the read away from staff who stand at no door; `passed` is a reason to read again. The sessions are kept
 * for the page that is opened next, which then has its name and its camera at once.
 */
export function useDoors(atDoors = true, passed = 0): Read<Doors> {
  const { t } = useI18n();
  const { doors, eventId } = useOperator();
  const trouble = useTrouble();
  return useRead<Doors>(async () => {
    if (!atDoors) return NONE;
    const answer = await fetchDoorSessions(api.session, eventId);
    if (answer.kind === "sessions") {
      doors.current = answer.sessions;
      return { off: null, sessions: answer.sessions };
    }
    if (answer.kind === "refused" && answer.code === "feature_off")
      return { off: t("door.off"), sessions: [] };
    const said = trouble(answer);
    return said?.look === "red" ? { off: said.word, sessions: [] } : null;
  }, [eventId, atDoors, passed]);
}
