import type { Session } from "#src/api/session.ts";
import type { Position } from "#src/event/location.ts";
import { isMeetCode, scanMeet } from "#src/event/meet.ts";
import { stampStep } from "#src/event/passport.ts";
import { completeQuest } from "#src/event/quests-api.ts";
import { revealCategory } from "#src/event/reveal.ts";
import type { ReadCode, ScanAnswer } from "#src/event/scan-flow.ts";
import { categoryIdOf, screenQuestIdOf, stepIdOf } from "#src/event/scan.ts";
import { tapTag } from "#src/nfc/nfc-api.ts";
import type { PlatformName } from "#src/platform/capabilities.ts";

/**
 * Asks the server about a code that was read. The code's own layout says what it is for: a passport's step (T-304b), a
 * hidden stage (T-304c), a station's rotating code (T-309), another player's meet code (T-303c), or a quest. The last
 * known position goes along when there is one (T-303b): it never delays the scan, and the server drops a bad one.
 */
export function sendCode(
  session: Pick<Session, "request">,
  platform: PlatformName,
  { id, token, tag }: ReadCode,
  key: string,
  position: Position | null,
): Promise<ScanAnswer> {
  // A tag is read only on a phone, so the tap names the phone's own platform; never a guess.
  if (tag !== undefined && platform !== "web") {
    return tapTag(session, { code: token, uid: tag.uid, platform, position }, key);
  }
  if (isMeetCode(token)) return scanMeet(session, token, key, position);
  if (categoryIdOf(token) !== null) return revealCategory(session, id, token);
  if (stepIdOf(token) !== null) return stampStep(session, id, token, key);
  const type = screenQuestIdOf(token) === null ? "qr" : "screen";
  return completeQuest(
    session,
    id,
    { type, code: token, ...(position === null ? {} : { position }) },
    key,
  );
}
